using System.Reflection;
using System.Security.Claims;
using API.Controllers;
using API.Security;
using Application.DTOs;
using Domain.Entities;
using Domain.Enums;
using FluentAssertions;
using Infrastructure;
using Infrastructure.Services.Backups;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Infrastructure;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Tests.Fixtures;

namespace Tests.API;

public class AdminBackupUploadsTests : IDisposable
{
    private readonly BackupHarness _h = new();
    private readonly TurnOneDbContext _db = new(new DbContextOptionsBuilder<TurnOneDbContext>()
        .UseInMemoryDatabase("uploads-" + Guid.NewGuid()).Options);
    private readonly User _admin = new()
    {
        Id = Guid.NewGuid(), Email = "admin@example.com", Username = "admin", Role = Role.ADMIN,
        Password = BCrypt.Net.BCrypt.HashPassword("right password", workFactor: 4),
    };

    public AdminBackupUploadsTests()
    {
        _db.Users.Add(_admin);
        _db.SaveChanges();
    }

    public void Dispose()
    {
        _db.Dispose();
        _h.Dispose();
    }

    private AdminBackupUploadsController Controller(byte[]? body = null)
    {
        var identity = new ClaimsIdentity(new[] { new Claim(ClaimTypes.NameIdentifier, _admin.Id.ToString()) }, "test");
        var http = new DefaultHttpContext { User = new ClaimsPrincipal(identity) };
        if (body != null) http.Request.Body = new MemoryStream(body);
        return new AdminBackupUploadsController(_h.Service, _h.Uploading, _db, NullLogger<AdminBackupUploadsController>.Instance)
        {
            ControllerContext = new ControllerContext { HttpContext = http },
        };
    }

    private static int? Status(IActionResult result) => (result as IStatusCodeActionResult)?.StatusCode;

    private Task<IActionResult> Start(string name, long? size) =>
        Controller().Start(new StartUploadRequest { FileName = name, SizeBytes = size }, default);

    [Fact]
    public async Task A_File_Goes_In_Piece_By_Piece()
    {
        var created = (await Start("C:\\Users\\x\\backup.ZIP", 10)).Should().BeOfType<ObjectResult>().Subject;
        created.StatusCode.Should().Be(201);
        var started = (StartedUploadDto)created.Value!;
        started.ChunkBytes.Should().Be(16 * 1024 * 1024);

        Status(await Controller().Finish(started.Id, default)).Should().Be(409);
        Status(await Controller(new byte[6]).Append(started.Id, 0, default)).Should().Be(200);
        var again = (await Controller(new byte[6]).Append(started.Id, 0, default)).Should().BeOfType<ConflictObjectResult>().Subject;
        again.Value!.ToString().Should().Contain("receivedBytes = 6");
        Status(await Controller(new byte[5]).Append(started.Id, 6, default)).Should().Be(413);
        Status(await Controller(new byte[4]).Append(started.Id, 6, default)).Should().Be(200);

        var accepted = (await Controller().Finish(started.Id, default)).Should().BeOfType<AcceptedResult>().Subject;
        var backup = (BackupDto)accepted.Value!;
        backup.State.Should().Be("checking");
        backup.Origin.Should().Be("uploaded");
        backup.OriginDetail.Should().Be("backup.ZIP");
        Status(await Start("next.zip", 10)).Should().Be(409, "it is being checked");
    }

    [Theory]
    [InlineData("a.exe", 10L)]
    [InlineData("", 10L)]
    [InlineData("a.zip", 0L)]
    [InlineData("a.zip", null)]
    [InlineData("a.zip", 214748364801L)]
    public async Task A_Wrong_Name_Or_Size_Is_Refused(string name, long? size)
    {
        Status(await Start(name, size)).Should().Be(400);
    }

    [Fact]
    public async Task No_Room_Unknown_Ids_And_Cancelling()
    {
        _h.FreeBytes = 1 << 20;
        Status(await Start("a.zip", 10)).Should().Be(409);
        _h.FreeBytes = null;

        Status(await Controller(new byte[1]).Append("../x", 0, default)).Should().Be(404);
        Status(await Controller(new byte[1]).Append("20261223-141502-3fa9", 0, default)).Should().Be(404);
        var id = ((StartedUploadDto)((ObjectResult)await Start("a.zip", 10)).Value!).Id;
        Status(await Controller().Cancel(id, default)).Should().Be(204);
        Status(await Controller().Cancel(id, default)).Should().Be(404);
    }

    [Fact]
    public async Task A_Copy_Needs_The_Password_And_Nobody_Who_Stopped_Being_Admin_Can_Bring_Anything_In()
    {
        CopyBackupRequest Request(string password) => new()
        {
            Password = password,
            Postgres = new CopyPostgresDto { Host = "db.test", Database = "turnone", Username = "u", Password = "p" },
        };

        Status(await Controller().Copy(Request("wrong"), default)).Should().Be(403);
        Status(await Controller().Copy(new CopyBackupRequest { Password = "right password" }, default)).Should().Be(400);
        Status(await Controller().Copy(Request("right password"), default)).Should().Be(202);
        Status(await Controller().Copy(Request("right password"), default)).Should().Be(409);

        _admin.Role = Role.USER;
        await _db.SaveChangesAsync();
        Status(await Start("a.zip", 10)).Should().Be(403);
        Status(await Controller().Copy(Request("right password"), default)).Should().Be(403);
        Status(await Controller().Finish("20261223-141502-3fa9", default)).Should().Be(403);
    }

    [Fact]
    public void Nothing_Is_Anonymous_And_The_Password_Endpoints_Share_One_Budget()
    {
        var type = typeof(AdminBackupUploadsController);
        type.GetCustomAttribute<AuthorizeAttribute>()!.Roles.Should().Be("ADMIN");
        type.GetMethods().Should().NotContain(m => m.GetCustomAttribute<AllowAnonymousAttribute>() != null);
        type.GetMethod(nameof(AdminBackupUploadsController.Copy))!.GetCustomAttribute<EnableRateLimitingAttribute>()!
            .PolicyName.Should().Be(RateLimits.Auth);
        type.GetMethod(nameof(AdminBackupUploadsController.Append))!.GetCustomAttribute<RequestSizeLimitAttribute>().Should().NotBeNull();

        using var services = new ServiceCollection().AddLogging().AddTurnOneRateLimits().BuildServiceProvider();
        var limiter = services.GetRequiredService<IOptions<RateLimiterOptions>>().Value.GlobalLimiter!;
        bool Try(string path)
        {
            var context = new DefaultHttpContext
            {
                User = new ClaimsPrincipal(new ClaimsIdentity(new[] { new Claim(ClaimTypes.NameIdentifier, "a") }, "test")),
            };
            context.Request.Method = "POST";
            context.Request.Path = "/api/admin/backups/" + path;
            return limiter.AttemptAcquire(context).IsAcquired;
        }

        for (var i = 0; i < 10; i++) Try(i % 2 == 0 ? "copy" : "20261223-141502-3fa9/restore").Should().BeTrue();
        Try("copy").Should().BeFalse();
        Try("20261223-141502-3fa9/download").Should().BeFalse();
        Try("uploads").Should().BeTrue();
    }
}
