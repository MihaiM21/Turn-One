using System.Net;
using System.Security.Claims;
using System.Threading.RateLimiting;
using API.Controllers;
using API.Security;
using Application.DTOs;
using Domain.Entities;
using Domain.Enums;
using FluentAssertions;
using Infrastructure;
using Infrastructure.Services;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;

namespace Tests.API;

/// <summary>A backup download trusts the admin's password, so the ways around it are narrowed.</summary>
public class AdminAccountGuardTests
{
    private static async Task<(TurnOneDbContext Db, User User)> SeedAsync(Role role)
    {
        var db = new TurnOneDbContext(new DbContextOptionsBuilder<TurnOneDbContext>()
            .UseInMemoryDatabase("guard-" + Guid.NewGuid()).Options);
        var user = new User { Id = Guid.NewGuid(), Email = "owner@example.com", Username = "owner", Password = "x", Role = role };
        db.Users.Add(user);
        await db.SaveChangesAsync();
        return (db, user);
    }

    private static Task<ActionResult> UpdateAsync(TurnOneDbContext db, User user, string email, string username = "renamed")
    {
        var identity = new ClaimsIdentity(new[] { new Claim(ClaimTypes.NameIdentifier, user.Id.ToString()) }, "test");
        var controller = new UserController(new UserService(db), db)
        {
            ControllerContext = new ControllerContext { HttpContext = new DefaultHttpContext { User = new ClaimsPrincipal(identity) } },
        };
        return controller.UpdateUsername(new UpdatedUserDto { username = username, email = email, avatarUrl = "/a.png" });
    }

    [Fact]
    public async Task An_Admins_Email_Cannot_Be_Changed_From_The_Profile()
    {
        var (db, user) = await SeedAsync(Role.ADMIN);

        var result = await UpdateAsync(db, user, "someone-else@example.com");

        var refused = result.Should().BeOfType<BadRequestObjectResult>().Subject;
        refused.Value!.ToString().Should().Contain("An admin's email address can't be changed here.");
        var stored = await db.Users.AsNoTracking().SingleAsync();
        stored.Email.Should().Be("owner@example.com");
        stored.Username.Should().Be("owner");
    }

    [Theory]
    [InlineData("owner@example.com")]
    [InlineData("  Owner@Example.COM ")]
    public async Task An_Admin_Can_Still_Change_The_Rest_Of_The_Profile(string sameEmail)
    {
        var (db, user) = await SeedAsync(Role.ADMIN);

        (await UpdateAsync(db, user, sameEmail)).Should().BeOfType<NoContentResult>();

        var stored = await db.Users.AsNoTracking().SingleAsync();
        stored.Username.Should().Be("renamed");
        stored.AvatarUrl.Should().Be("/a.png");
        stored.Email.Should().Be("owner@example.com");
    }

    [Fact]
    public async Task Anyone_Else_Can_Change_Their_Email()
    {
        var (db, user) = await SeedAsync(Role.USER);

        (await UpdateAsync(db, user, "new@example.com")).Should().BeOfType<NoContentResult>();

        (await db.Users.AsNoTracking().SingleAsync()).Email.Should().Be("new@example.com");
    }

    private static HttpContext Request(string method, string path, string userId, string ip)
    {
        var context = new DefaultHttpContext
        {
            User = new ClaimsPrincipal(new ClaimsIdentity(new[] { new Claim(ClaimTypes.NameIdentifier, userId) }, "test")),
        };
        context.Request.Method = method;
        context.Request.Path = path;
        context.Connection.RemoteIpAddress = IPAddress.Parse(ip);
        return context;
    }

    [Fact]
    public void Download_Passwords_Are_Limited_Per_Admin_Account_Whatever_The_Address()
    {
        using var services = new ServiceCollection().AddLogging().AddTurnOneRateLimits().BuildServiceProvider();
        var limiter = services.GetRequiredService<IOptions<RateLimiterOptions>>().Value.GlobalLimiter!;
        bool Try(string method, string path, string user, int ip) =>
            limiter.AttemptAcquire(Request(method, path, user, $"10.0.0.{ip}")).IsAcquired;
        const string download = "/api/admin/backups/20261223-141502-3fa9/download";

        for (var i = 1; i <= 10; i++) Try("POST", download, "admin-1", i).Should().BeTrue();

        Try("POST", download, "admin-1", 11).Should().BeFalse();
        Try("POST", "/API/Admin/Backups/x/Download/", "admin-1", 12).Should().BeFalse();
        Try("POST", download, "admin-2", 11).Should().BeTrue();
        Try("GET", "/api/admin/backups/download", "admin-1", 11).Should().BeTrue();
        Try("POST", "/api/admin/backups", "admin-1", 11).Should().BeTrue();
    }
}
