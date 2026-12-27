using System.IdentityModel.Tokens.Jwt;
using System.Net;
using System.Net.Http.Headers;
using System.Security.Claims;
using System.Text;
using API.Controllers;
using API.Security;
using Application.DTOs;
using Application.Interfaces;
using Domain.Entities;
using Domain.Enums;
using FluentAssertions;
using Infrastructure;
using Infrastructure.Services;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.IdentityModel.Tokens;
using Tests.Fixtures;

namespace Tests.API;

/// <summary>A change of role, password or account holds from the next request on. Real requests to a small server.</summary>
public sealed class SessionsTests : IAsyncLifetime
{
    private const string Password = "a-long-test-password";
    private const string Next = "another-long-password";
    private static readonly SymmetricSecurityKey Key = new(Encoding.UTF8.GetBytes(Accounts.Config["JWT:Key"]!));

    private readonly User _driver = new()
    {
        Id = Guid.NewGuid(), Email = "driver@example.com", Username = "driver", Password = BCrypt.Net.BCrypt.HashPassword(Password, 4), Role = Role.ADMIN, IsEmailConfirmed = true,
    };
    private readonly InMemoryDatabaseRoot _database = new();
    private WebApplication _app = null!;
    private HttpClient _http = null!;

    public async Task InitializeAsync()
    {
        var builder = WebApplication.CreateSlimBuilder();
        builder.Logging.ClearProviders();
        builder.WebHost.UseUrls("http://127.0.0.1:0");
        builder.Services.AddDbContext<TurnOneDbContext>((services, o) => o.UseInMemoryDatabase("sessions", _database).AddInterceptors(services.GetRequiredService<AccountChanges>()));
        builder.Services.AddMemoryCache();
        builder.Services.AddSingleton(Accounts.NoRestores());
        builder.Services.AddSingleton<AccountLookup>();
        builder.Services.AddScoped<AccountChanges>();
        builder.Services.AddScoped<IClaimsTransformation, AccountClaimsTransformation>();
        builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme).AddJwtBearer(o =>
        {
            o.TokenValidationParameters = new TokenValidationParameters { IssuerSigningKey = Key, ValidIssuer = "test", ValidAudience = "test", ClockSkew = TimeSpan.Zero };
            o.Events = new JwtBearerEvents { OnTokenValidated = Sessions.CheckAsync };
        });
        builder.Services.AddAuthorization();

        _app = builder.Build();
        _app.UseAuthentication();
        _app.UseAuthorization();
        _app.MapGet("/admin", () => "ok").RequireAuthorization(p => p.RequireRole("ADMIN"));
        _app.MapGet("/mine", () => "ok").RequireAuthorization();
        _app.MapGet("/api/auth/me", () => "ok").RequireAuthorization();
        _app.MapGet("/api/hubs/simtelemetry", () => "ok").RequireAuthorization();
        _app.MapGet("/api/setups/admin", () => "ok").RequireAuthorization(p => p.RequireRole("ADMIN"));
        await _app.StartAsync();
        _http = new HttpClient { BaseAddress = new Uri(_app.Urls.Single()) };

        await InDatabase(async db =>
        {
            db.Users.Add(_driver);
            await db.SaveChangesAsync();
        });
    }

    public async Task DisposeAsync()
    {
        _http.Dispose();
        await _app.DisposeAsync();
    }

    private async Task InDatabase(Func<TurnOneDbContext, Task> work)
    {
        await using var scope = _app.Services.CreateAsyncScope();
        await work(scope.ServiceProvider.GetRequiredService<TurnOneDbContext>());
    }

    private async Task<HttpStatusCode> Get(string path, string token)
    {
        using var request = new HttpRequestMessage(HttpMethod.Get, path) { Headers = { Authorization = new AuthenticationHeaderValue("Bearer", token) } };
        return (await _http.SendAsync(request)).StatusCode;
    }

    private async Task<string> SignIn(string password = Password)
    {
        var token = "";
        await InDatabase(async db => token = (await Accounts.Auth(db).Login(new LoginDto { Email = _driver.Email, Password = password })).Token);
        return token;
    }

    /// <summary>Changes the password the way the site does, and gives back the token it answers with.</summary>
    private async Task<string> ChangePassword()
    {
        var token = "";
        await InDatabase(async db =>
        {
            var identity = new ClaimsIdentity(new[] { new Claim(ClaimTypes.NameIdentifier, _driver.Id.ToString()) }, "test");
            var controller = new UserController(new UserService(db), Accounts.Auth(db), db)
            {
                ControllerContext = new ControllerContext { HttpContext = new DefaultHttpContext { User = new ClaimsPrincipal(identity) } },
            };
            var answer = await controller.ChangePassword(new ChangePasswordDto { CurrentPassword = Password, NewPassword = Next, ConfirmPassword = Next });
            var value = answer.Should().BeOfType<OkObjectResult>().Subject.Value!;
            token = (string)value.GetType().GetProperty("Token")!.GetValue(value)!;
        });
        return token;
    }

    /// <summary>A token by hand: one from an earlier version, or one with a scope.</summary>
    private string Token(params Claim[] claims) => new JwtSecurityTokenHandler().WriteToken(new JwtSecurityToken(
        "test", "test", claims.Append(new Claim(ClaimTypes.NameIdentifier, _driver.Id.ToString())),
        DateTime.UtcNow.AddSeconds(-5), DateTime.UtcNow.AddMinutes(5), new SigningCredentials(Key, SecurityAlgorithms.HmacSha256)));

    [Fact]
    public async Task A_New_Role_Holds_From_The_Next_Request_And_Signs_Nobody_Out()
    {
        var token = await SignIn();
        (await Get("/admin", token)).Should().Be(HttpStatusCode.OK);

        await InDatabase(db => new AdminService(db).UpdateUserRoleAsync(_driver.Id, Role.USER));
        (await Get("/admin", token)).Should().Be(HttpStatusCode.Forbidden);
        (await Get("/mine", token)).Should().Be(HttpStatusCode.OK);

        await InDatabase(db => new AdminService(db).UpdateUserRoleAsync(_driver.Id, Role.ADMIN));
        (await Get("/admin", token)).Should().Be(HttpStatusCode.OK, "a role you are given doesn't wait for the next sign-in either");
    }

    [Fact]
    public async Task A_New_Password_Ends_Every_Other_Sign_In()
    {
        var elsewhere = await SignIn();
        (await Get("/mine", elsewhere)).Should().Be(HttpStatusCode.OK);

        var here = await ChangePassword();

        (await Get("/mine", elsewhere)).Should().Be(HttpStatusCode.Unauthorized);
        (await Get("/mine", here)).Should().Be(HttpStatusCode.OK);
        (await Get("/mine", await SignIn(Next))).Should().Be(HttpStatusCode.OK);
    }

    [Fact]
    public async Task A_Password_From_The_Email_Link_Ends_Them_Too()
    {
        var token = await SignIn();
        (await Get("/mine", token)).Should().Be(HttpStatusCode.OK);

        await InDatabase(async db =>
        {
            var user = await db.Users.SingleAsync();
            user.PasswordResetToken = "from-the-email";
            user.PasswordResetTokenExpires = DateTime.UtcNow.AddMinutes(5);
            await db.SaveChangesAsync();
            (await Accounts.Auth(db).ResetPasswordAsync("from-the-email", Next)).Should().BeTrue();
        });

        (await Get("/mine", token)).Should().Be(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task A_Token_From_Before_The_Session_Number_Works_Until_The_Password_Changes()
    {
        var old = Token(new Claim(ClaimTypes.Role, "ADMIN"));
        (await Get("/admin", old)).Should().Be(HttpStatusCode.OK);

        await ChangePassword();

        (await Get("/mine", old)).Should().Be(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task Overlays_And_Link_Go_On_After_A_New_Password()
    {
        var overlay = Token(new Claim("Scope", "overlay"));
        var link = Token(new Claim("Scope", "link"));

        await ChangePassword();

        (await Get("/api/hubs/simtelemetry", overlay)).Should().Be(HttpStatusCode.OK);
        (await Get("/api/auth/me", link)).Should().Be(HttpStatusCode.OK);
        (await Get("/mine", link)).Should().Be(HttpStatusCode.Unauthorized, "its scope doesn't reach this");
    }

    [Fact]
    public async Task An_Admins_Link_Is_No_Admin()
    {
        (await Get("/api/setups/admin", Token(new Claim("Scope", "link")))).Should().Be(HttpStatusCode.Forbidden);
    }

    [Fact]
    public async Task A_Deleted_Account_Is_Closed_To_Everything_That_Had_It()
    {
        var token = await SignIn();
        var overlay = Token(new Claim("Scope", "overlay"));
        (await Get("/mine", token)).Should().Be(HttpStatusCode.OK);
        (await Get("/api/hubs/simtelemetry", overlay)).Should().Be(HttpStatusCode.OK);

        await InDatabase(db => new AdminService(db).DeleteUserAsync(_driver.Id));

        (await Get("/mine", token)).Should().Be(HttpStatusCode.Unauthorized);
        (await Get("/api/hubs/simtelemetry", overlay)).Should().Be(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task Requests_In_Between_Dont_Ask_The_Database_Again()
    {
        var token = await SignIn();
        (await Get("/admin", token)).Should().Be(HttpStatusCode.OK);

        // Behind the server's back: a context of its own, without AccountChanges.
        await using (var outside = new TurnOneDbContext(new DbContextOptionsBuilder<TurnOneDbContext>().UseInMemoryDatabase("sessions", _database).Options))
        {
            (await outside.Users.SingleAsync()).Role = Role.USER;
            await outside.SaveChangesAsync();
        }

        (await Get("/admin", token)).Should().Be(HttpStatusCode.OK, "it is remembered for a minute");
    }
}
