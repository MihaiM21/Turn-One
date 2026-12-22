using Domain;
using Domain.Enums;
using Domain.Telemetry;
using FluentAssertions;

namespace Tests.Domain;

public class PlanFeaturesTests
{
    [Fact]
    public void Basic_Plan_Gates_Only_What_D5_Lists()
    {
        var features = PlanFeatures.SimRacing(PlanType.BASIC);

        features.CompareOthers.Should().BeFalse();
        features.CoachingTips.Should().BeFalse();
        features.CoachingChat.Should().BeFalse();
        features.OverlayTokens.Should().BeFalse();
        features.SpectatePublic.Should().BeFalse();
        features.MaxOverlayLaps.Should().Be(2, "a free driver overlays any two of their own laps");
    }

    [Fact]
    public void Pro_Plan_Compares_With_Others_Up_To_Eight_Laps()
    {
        var features = PlanFeatures.SimRacing(PlanType.PRO);

        features.CompareOthers.Should().BeTrue();
        features.MaxOverlayLaps.Should().Be(8);
        features.CoachingChat.Should().BeFalse();
    }

    [Fact]
    public void Elite_Plan_Has_Coaching_Chat()
    {
        PlanFeatures.SimRacing(PlanType.ELITE).CoachingChat.Should().BeTrue();
    }

    [Theory]
    [InlineData(PlanType.BASIC)]
    [InlineData(PlanType.PRO)]
    [InlineData(PlanType.ELITE)]
    public void Owners_Read_Every_Channel_On_Any_Plan(PlanType plan)
    {
        var readable = ChannelRegistry.V2AllowedFor(PlanFeatures.ChannelPlan(plan, ownsLap: true));

        readable.Should().BeEquivalentTo(ChannelRegistry.V2.Select(c => c.Key));
    }

    [Fact]
    public void A_Plan_Still_Limits_Other_Drivers_Laps()
    {
        PlanFeatures.ChannelPlan(PlanType.BASIC, ownsLap: false).Should().Be(PlanType.BASIC);
    }
}
