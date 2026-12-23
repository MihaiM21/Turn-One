using System.Reflection;
using System.Security.Claims;
using API.Controllers;
using API.Security;
using API.Services;
using Application.DTOs;
using Domain.Entities;
using Domain.Enums;
using FluentAssertions;
using Infrastructure;
using Infrastructure.Services.Backups;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Infrastructure;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Logging.Abstractions;
using Tests.Fixtures;

namespace Tests.API;

public class AdminBackupsControllerTests : IDisposable
{
    private const string Password = "correct horse battery";

    private readonly BackupHarness _h = new();
    private readonly BackupTickets _tickets;
    private readonly TurnOneDbContext _db;
    private readonly User _admin;

    public AdminBackupsControllerTests()
    {
        _tickets = new BackupTickets(_h.Time);
        _db = new TurnOneDbContext(new DbContextOptionsBuilder<TurnOneDbContext>()
            .UseInMemoryDatabase("backups-" + Guid.NewGuid()).Options);
        _admin = new User
        {
            Id = Guid.NewGuid(),
            Email = "admin@example.com",
            Username = "admin",
            Password = BCrypt.Net.BCrypt.HashPassword(Password, workFactor: 4),
            Role = Role.ADMIN,
        };
        _db.Users.Add(_admin);
        _db.SaveChanges();
    }

    public void Dispose()
    {
        _db.Dispose();
        _h.Dispose();
    }

    private AdminBackupsController Controller(Guid? userId = null)
    {
        var identity = new ClaimsIdentity(new[]
        {
            new Claim(ClaimTypes.NameIdentifier, (userId ?? _admin.Id).ToString()),
            new Claim(ClaimTypes.Role, "ADMIN"),
        }, "test");
        return new AdminBackupsController(_h.Service, _tickets, _db, NullLogger<AdminBackupsController>.Instance)
        {
            ControllerContext = new ControllerContext { HttpContext = new DefaultHttpContext { User = new ClaimsPrincipal(identity) } },
        };
    }

    private static int? Status(IActionResult result) => (result as IStatusCodeActionResult)?.StatusCode;

    private static string TicketOf(IActionResult result) =>
        ((BackupDownloadLinkDto)((OkObjectResult)result).Value!).Url.Split("ticket=")[1];

    private Task<IActionResult> Ask(string id, string? password = Password) =>
        Controller().Download(id, new BackupDownloadRequest { Password = password }, default);

    [Fact]
    public async Task The_Right_Password_Gives_A_Link_That_Works_Once()
    {
        var backup = await _h.MakeAsync();

        var ticket = TicketOf(await Ask(backup.Id));
        var controller = Controller();
        var file = controller.DownloadWithTicket(ticket).Should().BeOfType<FileStreamResult>().Subject;

        file.ContentType.Should().Be("application/zip");
        file.FileDownloadName.Should().Be($"turn-one-backup-{backup.Id}.zip");
        controller.Response.Headers.CacheControl.ToString().Should().Be("no-store");
        file.FileStream.Length.Should().Be(backup.SizeBytes);
        await file.FileStream.DisposeAsync();

        Status(Controller().DownloadWithTicket(ticket)).Should().Be(404);
    }

    [Fact]
    public async Task An_Expired_Ticket_Or_One_For_A_Deleted_Backup_Gives_Nothing()
    {
        var first = await _h.MakeAsync();
        var second = await _h.MakeAsync();
        var forFirst = TicketOf(await Ask(first.Id));
        var late = TicketOf(await Ask(second.Id));

        _h.Service.Delete(first.Id);
        Status(Controller().DownloadWithTicket(forFirst)).Should().Be(404);

        _h.Time.Now += TimeSpan.FromSeconds(61);
        Status(Controller().DownloadWithTicket(late)).Should().Be(404);
    }

    [Theory]
    [InlineData("wrong")]
    [InlineData("")]
    [InlineData(null)]
    public async Task A_Wrong_Password_Is_Forbidden_Never_Unauthorized(string? password)
    {
        var backup = await _h.MakeAsync();

        Status(await Ask(backup.Id, password)).Should().Be(403);
    }

    [Fact]
    public async Task Someone_No_Longer_Admin_In_The_Database_Is_Forbidden()
    {
        var backup = await _h.MakeAsync();
        _admin.Role = Role.USER;
        await _db.SaveChangesAsync();

        Status(await Ask(backup.Id)).Should().Be(403);
        Status(await Controller().Create(null, default)).Should().Be(403);
        Status(await Controller().Delete(backup.Id, default)).Should().Be(403);
        Status(await Controller(Guid.NewGuid()).Create(null, default)).Should().Be(403);
        _h.Service.Find(backup.Id).Should().NotBeNull();
    }

    [Fact]
    public async Task Creating_Answers_202_Then_409_While_It_Runs()
    {
        var accepted = (await Controller().Create(null, default)).Should().BeOfType<AcceptedResult>().Subject;
        var backup = (BackupDto)accepted.Value!;

        backup.State.Should().Be("running");
        backup.CreatedBy.Should().Be("admin");
        Status(await Controller().Create(null, default)).Should().Be(409);
        Status(await Ask(backup.Id)).Should().Be(409);
        Status(await Controller().Delete(backup.Id, default)).Should().Be(409);
    }

    [Fact]
    public async Task No_Room_Answers_409_With_The_Numbers_And_Starts_Nothing()
    {
        _h.FreeBytes = 1L << 20;

        var result = await Controller().Create(null, default);

        Status(result).Should().Be(409);
        ((ObjectResult)result).Value!.ToString().Should().Contain("the server has 1 MB free");
        _h.Store.List().Should().BeEmpty();
    }

    [Theory]
    [InlineData()]
    [InlineData("mongo")]
    [InlineData("postgres", null)]
    public async Task An_Empty_Or_Unknown_Part_List_Is_Refused(params string?[] parts)
    {
        var result = await Controller().Create(new CreateBackupRequest { Parts = parts.ToList() }, default);

        Status(result).Should().Be(400);
    }

    [Theory]
    [InlineData("../../appsettings")]
    [InlineData("20261223-141502-zzzz")]
    [InlineData("20261223-141502-3fa9")]
    public async Task An_Id_That_Names_No_Backup_Is_Not_Found(string id)
    {
        Status(await Ask(id)).Should().Be(404);
        Status(await Controller().Delete(id, default)).Should().Be(404);
    }

    [Fact]
    public void Only_The_Ticket_Download_Is_Open_And_The_Password_Check_Is_Rate_Limited()
    {
        var type = typeof(AdminBackupsController);
        type.GetCustomAttribute<AuthorizeAttribute>()!.Roles.Should().Be("ADMIN");
        type.GetMethods().Where(m => m.GetCustomAttribute<AllowAnonymousAttribute>() != null).Select(m => m.Name)
            .Should().Equal(nameof(AdminBackupsController.DownloadWithTicket));
        type.GetMethod(nameof(AdminBackupsController.Download))!.GetCustomAttribute<EnableRateLimitingAttribute>()!
            .PolicyName.Should().Be(RateLimits.Auth);
    }

    [Theory]
    [InlineData(null, "backups")]
    [InlineData("kept", "kept")]
    [InlineData("wwwroot/backups", "backups")]
    [InlineData("wwwroot", "backups")]
    public void Backups_Are_Never_Written_Under_WwwRoot(string? configured, string expected)
    {
        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?> { ["Backup:Directory"] = configured, ["Backup:Keep"] = "0" })
            .Build();

        var options = BackupRegistration.Options(config, new Host(_h.Base), NullLogger.Instance);

        options.Directory.Should().Be(Path.Combine(_h.Base, expected));
        options.UploadsDirectory.Should().Be(Path.Combine(_h.Base, "wwwroot", "uploads"));
        options.Keep.Should().Be(1);
    }

    private sealed class Host : IWebHostEnvironment
    {
        public Host(string root) => ContentRootPath = root;
        public string ContentRootPath { get; set; }
        public string WebRootPath { get; set; } = null!;
        public string EnvironmentName { get; set; } = "Test";
        public string ApplicationName { get; set; } = "Tests";
        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
        public IFileProvider WebRootFileProvider { get; set; } = new NullFileProvider();
    }
}
