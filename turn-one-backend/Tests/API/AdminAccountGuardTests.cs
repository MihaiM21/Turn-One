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
using Tests.Fixtures;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;

namespace Tests.API;

/// <summary>A backup download trusts the admin's password, so the ways around it are narrowed.</summary>
public class AdminAccountGuardTests
{
    private const string Password = "a-long-test-password";
    private static readonly string Hash = BCrypt.Net.BCrypt.HashPassword(Password, 4);

    private static async Task<(TurnOneDbContext Db, User User)> SeedAsync(Role role)
    {
        var db = new TurnOneDbContext(new DbContextOptionsBuilder<TurnOneDbContext>()
            .UseInMemoryDatabase("guard-" + Guid.NewGuid()).Options);
        var user = new User { Id = Guid.NewGuid(), Email = "owner@example.com", Username = "owner", Password = Hash, Role = role };
        db.Users.Add(user);
        await db.SaveChangesAsync();
        return (db, user);
    }

    private static Task<ActionResult> UpdateAsync(TurnOneDbContext db, User user, string email, string username = "renamed", string? password = null)
    {
        var identity = new ClaimsIdentity(new[] { new Claim(ClaimTypes.NameIdentifier, user.Id.ToString()) }, "test");
        var controller = new UserController(new UserService(db), Accounts.Auth(db), db)
        {
            ControllerContext = new ControllerContext { HttpContext = new DefaultHttpContext { User = new ClaimsPrincipal(identity) } },
        };
        return controller.UpdateUsername(new UpdatedUserDto { username = username, email = email, avatarUrl = "/a.png", currentPassword = password });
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
    public async Task A_New_Email_Needs_The_Password()
    {
        var (db, user) = await SeedAsync(Role.USER);
        user.PasswordResetToken = "sent to the old address";
        await db.SaveChangesAsync();

        (await UpdateAsync(db, user, "new@example.com", password: Password)).Should().BeOfType<NoContentResult>();

        var stored = await db.Users.AsNoTracking().SingleAsync();
        stored.Email.Should().Be("new@example.com");
        stored.Username.Should().Be("renamed");
        stored.PasswordResetToken.Should().BeNull();
    }

    [Theory]
    [InlineData("new@example.com", null, "Type your password to change your email address.")]
    [InlineData("new@example.com", "", "Type your password to change your email address.")]
    [InlineData("new@example.com", "not-the-password", "That password isn't right.")]
    [InlineData("not an address", Password, "That isn't an email address.")]
    [InlineData("Taken@example.com", Password, "That email address already has an account.")]
    // Without the password nobody finds out which addresses have one.
    [InlineData("taken@example.com", "not-the-password", "That password isn't right.")]
    public async Task A_Refused_Email_Changes_Nothing_And_Says_Why(string email, string? password, string why)
    {
        var (db, user) = await SeedAsync(Role.USER);
        db.Users.Add(new User { Id = Guid.NewGuid(), Email = "taken@example.com", Username = "somebody", Password = "x" });
        await db.SaveChangesAsync();

        var result = await UpdateAsync(db, user, email, password: password);

        result.Should().BeOfType<BadRequestObjectResult>().Subject.Value!.ToString().Should().Contain(why);
        var stored = await db.Users.AsNoTracking().SingleAsync(u => u.Id == user.Id);
        stored.Email.Should().Be("owner@example.com");
        stored.Username.Should().Be("owner");
    }

    [Theory]
    [InlineData("owner@example.com")]
    [InlineData(" OWNER@example.com ")]
    [InlineData("")]
    public async Task The_Rest_Of_The_Profile_Needs_No_Password(string sameEmail)
    {
        var (db, user) = await SeedAsync(Role.USER);

        (await UpdateAsync(db, user, sameEmail)).Should().BeOfType<NoContentResult>();

        var stored = await db.Users.AsNoTracking().SingleAsync();
        stored.Username.Should().Be("renamed");
        stored.Email.Should().Be("owner@example.com");
    }

    private static Task<ActionResult> ChangeAsync(TurnOneDbContext db, User user, string? current, string? next, string? again)
    {
        var identity = new ClaimsIdentity(new[] { new Claim(ClaimTypes.NameIdentifier, user.Id.ToString()) }, "test");
        var controller = new UserController(new UserService(db), Accounts.Auth(db), db)
        {
            ControllerContext = new ControllerContext { HttpContext = new DefaultHttpContext { User = new ClaimsPrincipal(identity) } },
        };
        return controller.ChangePassword(new ChangePasswordDto { CurrentPassword = current, NewPassword = next, ConfirmPassword = again });
    }

    [Theory]
    [InlineData(Role.USER)]
    [InlineData(Role.ADMIN)]
    public async Task A_Password_Can_Be_Changed_With_The_One_There_Is(Role role)
    {
        var (db, user) = await SeedAsync(role);
        user.PasswordResetToken = "still open";
        await db.SaveChangesAsync();

        (await ChangeAsync(db, user, Password, "another-password", "another-password")).Should().BeOfType<OkObjectResult>();

        var stored = await db.Users.AsNoTracking().SingleAsync();
        BCrypt.Net.BCrypt.Verify("another-password", stored.Password).Should().BeTrue();
        BCrypt.Net.BCrypt.Verify(Password, stored.Password).Should().BeFalse();
        stored.PasswordResetToken.Should().BeNull();
    }

    [Theory]
    [InlineData("not-the-password", "another-password", "another-password", "That password isn't right.")]
    [InlineData(null, "another-password", "another-password", "Type your current password.")]
    [InlineData("", "another-password", "another-password", "Type your current password.")]
    [InlineData(Password, "short", "short", "The new password needs at least 6 characters.")]
    [InlineData(Password, null, null, "The new password needs at least 6 characters.")]
    [InlineData(Password, "another-password", "another-passwort", "The new passwords don't match.")]
    [InlineData(Password, Password, Password, "That is the password you already have.")]
    public async Task A_Refused_Password_Stays_As_It_Was(string? current, string? next, string? again, string why)
    {
        var (db, user) = await SeedAsync(Role.USER);

        var result = await ChangeAsync(db, user, current, next, again);

        result.Should().BeOfType<BadRequestObjectResult>().Subject.Value!.ToString().Should().Contain(why);
        var stored = await db.Users.AsNoTracking().SingleAsync();
        stored.Password.Should().Be(Hash);
        stored.SessionVersion.Should().Be(0, "nobody is signed out by it");
    }

    [Theory]
    [InlineData(nameof(UserController.UpdateUsername))]
    [InlineData(nameof(UserController.ChangePassword))]
    public void Profile_Passwords_Are_Limited(string action)
    {
        var limits = typeof(UserController).GetMethod(action)!
            .GetCustomAttributes(typeof(EnableRateLimitingAttribute), false).Cast<EnableRateLimitingAttribute>();
        limits.Should().ContainSingle().Which.PolicyName.Should().Be(RateLimits.Profile);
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
