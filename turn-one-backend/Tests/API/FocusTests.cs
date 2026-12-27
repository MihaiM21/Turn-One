using System.Security.Claims;
using API.Controllers;
using Application.DTOs;
using Domain.Entities;
using Domain.Enums;
using FluentAssertions;
using Infrastructure;
using Infrastructure.Services;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Tests.Fixtures;

namespace Tests.API;

/// <summary>What somebody wants to see first: asked when the account is made, changed in the settings.</summary>
public class FocusTests
{
    private static TurnOneDbContext Db() => new(new DbContextOptionsBuilder<TurnOneDbContext>().UseInMemoryDatabase("focus-" + Guid.NewGuid()).Options);

    [Theory]
    [InlineData("sim", Focus.Sim)]
    [InlineData("f1", Focus.F1)]
    [InlineData("BOTH", Focus.Both)]
    [InlineData("7", null)]
    [InlineData("racing", null)]
    [InlineData(null, null)]
    public async Task Is_Kept_With_The_New_Account(string? said, Focus? kept)
    {
        using var db = Db();

        var joined = await Accounts.Auth(db).Register(new RegisterDto { Email = "a@example.com", Username = "driver", Password = "a-long-password", ConfirmPassword = "a-long-password", Focus = said });

        joined.Success.Should().BeTrue();
        (await db.Users.SingleAsync()).Focus.Should().Be(kept);
    }

    [Theory]
    [InlineData("f1", true)]
    [InlineData("9", false)]
    [InlineData(null, false)]
    public async Task Can_Be_Changed(string? to, bool isTaken)
    {
        using var db = Db();
        var user = new User { Id = Guid.NewGuid(), Email = "a@example.com", Username = "driver", Password = "x", Focus = Focus.Sim };
        db.Users.Add(user);
        await db.SaveChangesAsync();
        var identity = new ClaimsIdentity(new[] { new Claim(ClaimTypes.NameIdentifier, user.Id.ToString()) }, "test");
        var controller = new UserController(new UserService(db), Accounts.Auth(db), db)
        {
            ControllerContext = new ControllerContext { HttpContext = new DefaultHttpContext { User = new ClaimsPrincipal(identity) } },
        };

        var answer = await controller.SetFocus(new UserController.FocusRequest(to));

        answer.Should().BeAssignableTo(isTaken ? typeof(NoContentResult) : typeof(BadRequestObjectResult));
        (await db.Users.AsNoTracking().SingleAsync()).Focus.Should().Be(isTaken ? Focus.F1 : Focus.Sim);
    }
}
