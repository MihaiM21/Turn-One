using Application.DTOs;
using Application.Interfaces;
using Application.Telemetry;
using Domain.Entities;
using Domain.Enums;
using Domain.Telemetry;
using FluentAssertions;
using Infrastructure;
using Infrastructure.Services;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Tests.Fixtures;

namespace Tests.Infrastructure;

/// <summary>One circuit has one profile per sim, however the sim or Link spells its id.</summary>
public class TrackProfileMergeTests
{
    private static TurnOneDbContext NewDb() =>
        new(new DbContextOptionsBuilder<TurnOneDbContext>().UseInMemoryDatabase(Guid.NewGuid().ToString()).Options);

    private static async Task<User> AddDriverAsync(TurnOneDbContext db)
    {
        var user = new User { Id = Guid.NewGuid(), Email = "t@t.t", Username = "tester", Password = "x", Plan = PlanType.PRO };
        db.Users.Add(user);
        db.SimUsers.Add(new SimUser { Id = Guid.NewGuid(), UserId = user.Id });
        await db.SaveChangesAsync();
        return user;
    }

    private static StartSessionV2Request Start(User user, string? trackId, SimSource source = SimSource.Acc, string? name = "Synth Ring") => new()
    {
        SessionId = Guid.NewGuid(), UserId = user.Id, Plan = PlanType.PRO, Mode = TelemetryMode.Normal,
        Source = source, TrackId = trackId, TrackName = name, TrackLengthM = 4000f, SectorCount = 3,
        CarId = "ferrari_296_gt3", CarName = "Ferrari 296 GT3", SessionTypeRaw = "practice", Driver = "T", StartedAt = DateTime.UtcNow,
    };

    private static LapJob JobFor(TelemetrySession s, int lap, string? trackId = null) => new()
    {
        Track = new LapTrackContext
        {
            SessionId = s.Id, UserId = s.UserId, Source = s.Source,
            TrackId = trackId ?? s.TrackId, TrackName = s.Track, TrackLengthM = s.TrackLengthM, SectorCount = s.SectorCount, CarId = s.CarModel
        },
        LapNumber = lap,
        Ticks = new SyntheticLap { LapNumber = lap }.Generate(),
        LapStartedAt = DateTime.UtcNow,
    };

    /// <summary>What an older build left behind: a session with laps, filed under its own spelling of the id.</summary>
    private static async Task<(TelemetrySession session, TrackProfile profile)> OldSessionAsync(TurnOneDbContext db, User user, string trackId, int laps)
    {
        var profile = new TrackProfile { Id = Guid.NewGuid(), Source = SimSource.Acc, TrackId = trackId, DisplayName = "Synth Ring", LengthM = 4000f };
        var session = new TelemetrySession
        {
            Id = Guid.NewGuid(), UserId = user.Id, CarModel = "ferrari_296_gt3", Track = "Synth Ring", DriverName = "T", SessionType = "practice",
            Source = SimSource.Acc, TrackId = trackId, TrackLengthM = 4000f, SectorCount = 3, SchemaVersion = 2, TrackProfileId = profile.Id, TrackProfile = profile,
        };
        db.TrackProfiles.Add(profile);
        db.TelemetrySessions.Add(session);
        await db.SaveChangesAsync();

        var processor = new LapProcessor(db, NullLogger<LapProcessor>.Instance);
        for (var lap = 1; lap <= laps; lap++) await processor.ProcessAsync(JobFor(session, lap));
        return (session, profile);
    }

    // ------------------------------------------------------------------------------ finding a profile

    [Theory]
    [InlineData("Paul_Ricard", "paul_ricard")]
    [InlineData(" Paul_Ricard ", "paul_ricard")]
    [InlineData("341:Grand Prix", "341:grand prix")]
    [InlineData("  ", null)]
    [InlineData(null, null)]
    public void An_Id_Is_Compared_Trimmed_And_In_Lower_Case(string? id, string? expected) =>
        SimIds.Normalize(id).Should().Be(expected);

    [Fact]
    public async Task Two_Spellings_Start_Sessions_On_One_Profile()
    {
        await using var db = NewDb();
        var user = await AddDriverAsync(db);
        var service = new TelemetrySessionService(db);

        var first = await service.StartOrUpsertSessionV2Async(Start(user, "Paul_Ricard"));
        var second = await service.StartOrUpsertSessionV2Async(Start(user, "paul_ricard"));

        var profile = await db.TrackProfiles.SingleAsync();
        profile.TrackId.Should().Be("paul_ricard");
        first.TrackProfileId.Should().Be(profile.Id);
        second.TrackProfileId.Should().Be(profile.Id);
        first.TrackId.Should().Be("Paul_Ricard", "the session keeps what the sim sent");
    }

    [Fact]
    public async Task A_Lap_Finds_The_Profile_Whatever_The_Spelling()
    {
        await using var db = NewDb();
        var user = await AddDriverAsync(db);
        var session = await new TelemetrySessionService(db).StartOrUpsertSessionV2Async(Start(user, "synth"));
        session.TrackProfileId = null;
        session.TrackProfile = null;
        await db.SaveChangesAsync();

        await new LapProcessor(db, NullLogger<LapProcessor>.Instance).ProcessAsync(JobFor(session, 1, "SYNTH"));

        session.TrackProfileId.Should().Be((await db.TrackProfiles.SingleAsync()).Id);
    }

    [Fact]
    public async Task Different_Layouts_And_Different_Sims_Stay_Apart()
    {
        await using var db = NewDb();
        var user = await AddDriverAsync(db);
        var service = new TelemetrySessionService(db);

        await service.StartOrUpsertSessionV2Async(Start(user, "341:Grand Prix", SimSource.IRacing));
        await service.StartOrUpsertSessionV2Async(Start(user, "341:National", SimSource.IRacing));
        await service.StartOrUpsertSessionV2Async(Start(user, "ks_brands_hatch/gp", SimSource.Ac));
        await service.StartOrUpsertSessionV2Async(Start(user, "ks_brands_hatch/indy", SimSource.Ac));
        await service.StartOrUpsertSessionV2Async(Start(user, "monza", SimSource.Ac));
        await service.StartOrUpsertSessionV2Async(Start(user, "monza"));

        (await db.TrackProfiles.CountAsync()).Should().Be(6);
        (await TrackProfileMerger.RunAsync(db)).Should().BeEmpty();
        (await db.TrackProfiles.CountAsync()).Should().Be(6);
    }

    [Fact]
    public async Task A_Blank_Id_Makes_No_Profile()
    {
        await using var db = NewDb();
        var user = await AddDriverAsync(db);

        var session = await new TelemetrySessionService(db).StartOrUpsertSessionV2Async(Start(user, "  "));

        session.TrackProfileId.Should().BeNull();
        (await db.TrackProfiles.AnyAsync()).Should().BeFalse();
    }

    [Fact]
    public async Task A_Profile_Can_Be_Asked_For_In_Any_Spelling()
    {
        await using var db = NewDb();
        var user = await AddDriverAsync(db);
        await new TelemetrySessionService(db).StartOrUpsertSessionV2Async(Start(user, "paul_ricard"));

        var found = await new LapTelemetryQueryService(db).GetTrackProfileAsync("acc", "Paul_Ricard");

        found.Value!.TrackId.Should().Be("paul_ricard");
    }

    // --------------------------------------------------------------------------- merging what is stored

    [Fact]
    public async Task Merging_Keeps_Every_Session_Lap_And_Corner()
    {
        await using var db = NewDb();
        var user = await AddDriverAsync(db);
        var (older, olderProfile) = await OldSessionAsync(db, user, "Synth", 2);
        var (newer, newerProfile) = await OldSessionAsync(db, user, "synth", 3);
        var corners = await db.LapCorners.CountAsync();

        var result = (await TrackProfileMerger.RunAsync(db)).Should().ContainSingle().Subject;

        result.KeptId.Should().Be(newerProfile.Id, "it has learned from more laps");
        result.ProfilesMerged.Should().Be(1);
        result.SessionsMoved.Should().Be(1);
        result.CornersMoved.Should().Be(16);

        db.ChangeTracker.Clear();
        var profile = await db.TrackProfiles.SingleAsync();
        profile.Id.Should().Be(newerProfile.Id).And.NotBe(olderProfile.Id);
        profile.TrackId.Should().Be("synth");
        profile.LapSampleCount.Should().Be(5);
        TrackProfileBuilder.ParseSamples(profile.CornerSamples).Laps.Should().HaveCount(5, "both halves teach the corners");

        (await db.TelemetrySessions.Select(s => s.Id).ToListAsync()).Should().BeEquivalentTo([older.Id, newer.Id]);
        (await db.TelemetrySessions.AllAsync(s => s.TrackProfileId == profile.Id)).Should().BeTrue();
        (await db.TelemetryLaps.CountAsync()).Should().Be(5);
        (await db.LapTelemetries.CountAsync()).Should().Be(5);
        (await db.LapCorners.CountAsync()).Should().Be(corners);
        (await db.LapCorners.AllAsync(c => c.TrackProfileId == profile.Id)).Should().BeTrue();

        var mine = (await new LapTelemetryQueryService(db).GetMyTracksAsync(user.Id)).Should().ContainSingle().Subject;
        mine.SessionCount.Should().Be(2);
        mine.LapCount.Should().Be(5);
    }

    [Fact]
    public async Task Moved_Corners_Take_The_Numbers_Of_The_Profile_That_Stays()
    {
        await using var db = NewDb();
        var user = await AddDriverAsync(db);
        var (_, older) = await OldSessionAsync(db, user, "Synth", 1);
        var (_, newer) = await OldSessionAsync(db, user, "synth", 2);
        // The profile that stays has never seen the first corner, so everything after it counts one lower.
        var known = TrackProfileBuilder.ParseReference(newer.ReferenceCorners).Skip(1).ToList();
        for (var i = 0; i < known.Count; i++) known[i].Index = i;
        newer.ReferenceCorners = TrackProfileBuilder.SerializeReference(known);
        newer.Version = 4;
        await db.SaveChangesAsync();
        var moved = await db.LapCorners.Where(c => c.TrackProfileId == older.Id).Select(c => c.Id).ToListAsync();

        await TrackProfileMerger.RunAsync(db);

        var corners = await db.LapCorners.Where(c => moved.Contains(c.Id)).OrderBy(c => c.CornerIndex).ToListAsync();
        corners.Select(c => (int?)c.RefCornerIndex).Should().Equal(null, 0, 1, 2, 3, 4, 5, 6);
        corners.Should().OnlyContain(c => c.ProfileVersion == 4);
    }

    [Fact]
    public async Task A_Profile_With_Learned_Corners_Stays_Over_A_Busier_One_Without()
    {
        await using var db = NewDb();
        var user = await AddDriverAsync(db);
        var (_, learned) = await OldSessionAsync(db, user, "Synth", 1);
        var (_, empty) = await OldSessionAsync(db, user, "synth", 0);
        empty.LapSampleCount = 9;
        learned.LengthM = 0;
        learned.DisplayName = "Synth";
        await db.SaveChangesAsync();

        await TrackProfileMerger.RunAsync(db);

        var profile = await db.TrackProfiles.SingleAsync();
        profile.Id.Should().Be(learned.Id);
        profile.TrackId.Should().Be("synth");
        profile.LengthM.Should().Be(4000f, "it takes what it was missing");
        profile.DisplayName.Should().Be("Synth Ring");
    }

    [Fact]
    public async Task A_Stable_Profile_Stays_And_Keeps_Its_Corners()
    {
        await using var db = NewDb();
        var user = await AddDriverAsync(db);
        var (_, stable) = await OldSessionAsync(db, user, "Synth", 10);
        await OldSessionAsync(db, user, "synth", 1);
        stable.Status.Should().Be(TrackProfileStatus.Stable);
        var (reference, version) = (stable.ReferenceCorners, stable.Version);

        await TrackProfileMerger.RunAsync(db);

        var profile = await db.TrackProfiles.SingleAsync();
        profile.Id.Should().Be(stable.Id);
        profile.ReferenceCorners.Should().Be(reference);
        profile.Version.Should().Be(version);
        profile.CornerSamples.Should().BeNull();
        profile.LapSampleCount.Should().Be(11);
    }

    [Fact]
    public async Task Laps_Measured_Against_Another_Length_Do_Not_Teach_The_Corners()
    {
        await using var db = NewDb();
        var user = await AddDriverAsync(db);
        var (_, off) = await OldSessionAsync(db, user, "Synth", 1);
        await OldSessionAsync(db, user, "synth", 2);
        off.LengthM = 4400f;
        await db.SaveChangesAsync();

        await TrackProfileMerger.RunAsync(db);

        var profile = await db.TrackProfiles.SingleAsync();
        profile.LengthM.Should().Be(4000f);
        profile.LapSampleCount.Should().Be(2);
        TrackProfileBuilder.ParseSamples(profile.CornerSamples).Laps.Should().HaveCount(2);
    }

    [Fact]
    public async Task A_Lone_Profile_Is_Renamed_So_The_Next_Session_Finds_It()
    {
        await using var db = NewDb();
        var user = await AddDriverAsync(db);
        var (_, old) = await OldSessionAsync(db, user, "Paul_Ricard", 1);

        var result = (await TrackProfileMerger.RunAsync(db)).Should().ContainSingle().Subject;
        var next = await new TelemetrySessionService(db).StartOrUpsertSessionV2Async(Start(user, "paul_ricard"));

        result.KeptTrackId.Should().Be("Paul_Ricard");
        result.ProfilesMerged.Should().Be(0);
        next.TrackProfileId.Should().Be(old.Id);
        (await db.TrackProfiles.SingleAsync()).TrackId.Should().Be("paul_ricard");
    }

    [Fact]
    public async Task A_Second_Run_Changes_Nothing()
    {
        await using var db = NewDb();
        var user = await AddDriverAsync(db);
        await OldSessionAsync(db, user, "Synth", 1);
        await OldSessionAsync(db, user, "synth", 1);
        await OldSessionAsync(db, user, "SYNTH", 1);

        (await TrackProfileMerger.RunAsync(db)).Should().ContainSingle().Which.ProfilesMerged.Should().Be(2);
        var after = (await db.TrackProfiles.SingleAsync()).UpdatedAt;

        (await TrackProfileMerger.RunAsync(db)).Should().BeEmpty();
        (await db.TrackProfiles.SingleAsync()).UpdatedAt.Should().Be(after);
    }
}
