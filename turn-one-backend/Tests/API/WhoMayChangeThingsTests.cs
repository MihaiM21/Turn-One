using System.Reflection;
using API.Controllers;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Routing;

namespace Tests.API;

/// <summary>Everything that changes something and doesn't ask for an admin is named here, so that a new one is a decision.</summary>
public class WhoMayChangeThingsTests
{
    /// <summary>What a signed-in account does with its own things, and what works before signing in.</summary>
    private const string Listed =
        """
        AiConsent.Put
        ApiWishlist.SubscribeToWishlist (anybody)
        Auth.ForgotPassword (anybody)
        Auth.Login (anybody)
        Auth.Register (anybody)
        Auth.ResetPassword (anybody)
        Beta.PutMine
        Coaching.Chat
        Contact.SendContactForm (anybody)
        DailyGift.ClaimDailyGift
        Devices.Approve
        Devices.Poll (anybody)
        Devices.Refresh (anybody)
        Devices.Revoke
        Devices.Start (anybody)
        LapTelemetry.ReprocessLap
        LapTelemetry.ReprocessSession
        Notification.MarkAllAsRead
        Notification.MarkAsRead
        Overlay.Create
        Overlay.Exchange (anybody)
        Overlay.Revoke
        Prediction.CreatePrediction
        SimLeaderboards.SetVisibility
        Subscription.ConsumeToken
        Subscription.ConsumeTokens
        Subscription.RefillTokens
        Telemetry.DeleteSession
        Telemetry.UpdateVisibility
        TelemetryUsage.Log
        Token.ClaimStarterPack
        Token.PurchaseTokens
        Trivia.SubmitAttempt
        Uploads.EndSession
        Uploads.UploadLap
        User.ChangePassword
        User.SetFocus
        User.UpdateUsername
        """;

    [Fact]
    public void Nothing_changes_things_without_an_admin_unless_it_is_listed()
    {
        var found = typeof(ImageController).Assembly.GetTypes()
            .Where(type => typeof(ControllerBase).IsAssignableFrom(type) && !type.IsAbstract)
            .SelectMany(type => type.GetMethods(BindingFlags.Public | BindingFlags.Instance))
            .Where(action => action.GetCustomAttributes<HttpMethodAttribute>().Any(http => http.HttpMethods.Any(m => m is not ("GET" or "HEAD" or "OPTIONS"))))
            .Where(action => !AsksForAdmin(action))
            .Select(action => $"{action.ReflectedType!.Name.Replace("Controller", "")}.{action.Name}{(IsOpen(action) ? " (anybody)" : "")}")
            .Distinct().OrderBy(name => name, StringComparer.Ordinal);

        Assert.Equal(Listed.ReplaceLineEndings("\n"), string.Join("\n", found));
    }

    private static bool AsksForAdmin(MethodInfo action) =>
        action.GetCustomAttributes<AuthorizeAttribute>(true).Concat(action.ReflectedType!.GetCustomAttributes<AuthorizeAttribute>(true))
            .Any(rule => rule.Roles == "ADMIN");

    private static bool IsOpen(MethodInfo action) =>
        action.GetCustomAttribute<AllowAnonymousAttribute>(true) != null
        || !action.GetCustomAttributes<AuthorizeAttribute>(true).Concat(action.ReflectedType!.GetCustomAttributes<AuthorizeAttribute>(true)).Any();
}
