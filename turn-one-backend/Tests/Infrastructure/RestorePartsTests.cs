using Domain.Entities;
using Domain.Enums;
using FluentAssertions;
using Infrastructure;
using Infrastructure.Services.Restore;
using Microsoft.EntityFrameworkCore;
using Tests.Fixtures;

namespace Tests.Infrastructure;

public class PgRestoreTests
{
    private const string Timeout =
        "pg_restore: error: could not execute query: ERROR:  unrecognized configuration parameter \"transaction_timeout\"\n" +
        "Command was: SET transaction_timeout = 0;\n\n\n";
    private const string Real =
        "pg_restore: error: could not execute query: ERROR:  relation \"Users\" already exists\n" +
        "Command was: CREATE TABLE public.\"Users\" ();\n";

    [Theory]
    [InlineData(0, "", true)]
    [InlineData(1, "", false)]
    [InlineData(1, Timeout + "pg_restore: warning: errors ignored on restore: 1\n", true)]
    [InlineData(1, Timeout + Real + "pg_restore: warning: errors ignored on restore: 2\n", false)]
    [InlineData(1, Real + "pg_restore: warning: errors ignored on restore: 1\n", false)]
    // More errors than are still in the output.
    [InlineData(1, Timeout + "pg_restore: warning: errors ignored on restore: 5\n", false)]
    [InlineData(1, "pg_restore: error: could not read from input file: end of file\n", false)]
    [InlineData(1, Timeout, false)]
    public void Only_The_One_Harmless_Error_Is_Let_Through(int exit, string error, bool succeeded) =>
        PgRestore.Succeeded(exit, error).Should().Be(succeeded);

    [Fact]
    public void The_Reason_Is_The_First_Real_Error_And_No_Row_Is_Quoted()
    {
        var error = Timeout + Real + "DETAIL:  Key (Email)=(someone@example.com) already exists.\npg_restore: warning: errors ignored on restore: 2\n";

        PgRestore.Reason(error).Should().Be("relation \"Users\" already exists");
        PgRestore.WithoutRows(error).Should().NotContain("someone@example.com");
    }

    [Fact]
    public void Windows_Line_Ends_Read_The_Same() =>
        PgRestore.Succeeded(1, (Timeout + "pg_restore: warning: errors ignored on restore: 1\n").Replace("\n", "\r\n")).Should().BeTrue();

    [Fact]
    public void The_Public_Schema_Is_Left_Out_Of_The_List()
    {
        var list = PgRestore.UseList(
            ";\r\n; Archive created\r\n6; 2615 2200 SCHEMA - public pg_database_owner\r\n" +
            "7; 0 0 COMMENT - SCHEMA public owner\r\n9; 1259 1 TABLE public Users owner\r\n");

        list.Should().Be("9; 1259 1 TABLE public Users owner\n");
    }

    [Theory]
    [InlineData("6; 2615 1 SCHEMA - other owner\n")]
    [InlineData("6; 3466 1 EVENT TRIGGER - spy owner\n")]
    [InlineData("6; 0 1 SUBSCRIPTION - away owner\n")]
    [InlineData("; only comments\n")]
    public void What_A_Turn_One_Database_Does_Not_Have_Is_Refused(string toc)
    {
        var list = () => PgRestore.UseList(toc);
        list.Should().Throw<RestoreRefusedException>();
    }
}

public class UploadNameTests
{
    [Theory]
    [InlineData("uploads/a.png", "a.png")]
    [InlineData("uploads/folder/b.JPEG", "folder/b.JPEG")]
    [InlineData("uploads/../a.png", null)]
    [InlineData("uploads/x/../../a.png", null)]
    [InlineData("uploads//etc/a.png", null)]
    [InlineData("uploads/c:/a.png", null)]
    [InlineData("uploads/..\\a.png", null)]
    [InlineData("uploads/.restore-1/a.png", null)]
    [InlineData("uploads/a.svg", null)]
    [InlineData("uploads/a.html", null)]
    [InlineData("uploads/a.png/", null)]
    [InlineData("influx/a.png", null)]
    public void Only_Plain_Image_Names_Are_Taken(string entry, string? expected) =>
        UploadsSwap.SafeName(entry).Should().Be(expected);
}

public class AdminKeeperTests
{
    private readonly TurnOneDbContext _db = new(new DbContextOptionsBuilder<TurnOneDbContext>()
        .UseInMemoryDatabase("keeper-" + Guid.NewGuid()).Options);

    private readonly User _admin = new()
    {
        Id = Guid.NewGuid(),
        Email = "admin@example.com",
        Username = "admin",
        Password = "hash-now",
        Role = Role.ADMIN,
        PasswordResetToken = "reset",
    };

    private async Task<User> Add(string email, string username, Guid? id = null)
    {
        var user = new User { Id = id ?? Guid.NewGuid(), Email = email, Username = username, Password = "hash-then" };
        _db.Users.Add(user);
        await _db.SaveChangesAsync();
        _db.ChangeTracker.Clear();
        return user;
    }

    [Fact]
    public async Task The_Same_Email_Gets_Their_Password_And_Is_Admin()
    {
        var there = await Add("Admin@example.com", "someone");

        await AdminKeeper.KeepAsync(_db, _admin, default);

        var user = await _db.Users.AsNoTracking().SingleAsync();
        user.Id.Should().Be(there.Id);
        user.Username.Should().Be("someone");
        user.Email.Should().Be("admin@example.com");
        user.Password.Should().Be("hash-now");
        user.Role.Should().Be(Role.ADMIN);
        user.IsEmailConfirmed.Should().BeTrue();
        user.PasswordResetToken.Should().BeNull();
    }

    [Fact]
    public async Task Someone_Who_Is_Not_There_Is_Added_With_Their_Id()
    {
        var id = _admin.Id;

        await AdminKeeper.KeepAsync(_db, _admin, default);

        var user = await _db.Users.AsNoTracking().SingleAsync();
        user.Id.Should().Be(id);
        user.Username.Should().Be("admin");
    }

    [Fact]
    public async Task A_Taken_Username_And_Id_Are_Left_To_Their_Owner()
    {
        var id = _admin.Id;
        await Add("other@example.com", "admin", id);
        await Add("third@example.com", "admin-2");

        await AdminKeeper.KeepAsync(_db, _admin, default);

        var user = await _db.Users.AsNoTracking().SingleAsync(u => u.Email == "admin@example.com");
        user.Id.Should().NotBe(id);
        user.Username.Should().Be("admin-3");
        (await _db.Users.AsNoTracking().SingleAsync(u => u.Id == id)).Password.Should().Be("hash-then");
    }
}

public class UploadsSwapTests : IDisposable
{
    private readonly string _root = Path.Combine(Path.GetTempPath(), "swap-" + Guid.NewGuid().ToString("N"));
    private readonly UploadsSwap _swap;

    public UploadsSwapTests()
    {
        _swap = new UploadsSwap(_root);
        Write("old.png");
        Write("sub/old.png");
        Write(".gitkeep");
        Write(".restore-ab/new/new.png");
    }

    public void Dispose() => Directory.Delete(_root, recursive: true);

    private void Write(string name)
    {
        var path = Path.Combine(_root, name);
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        File.WriteAllText(path, name);
    }

    private IEnumerable<string> Served() => Directory.EnumerateFiles(_root, "*", SearchOption.AllDirectories)
        .Select(p => Path.GetRelativePath(_root, p).Replace('\\', '/'))
        .Where(p => !p.StartsWith('.'));

    [Fact]
    public void Switching_And_Going_Back()
    {
        _swap.Switch("ab");
        Served().Should().Equal("new.png");

        _swap.Undo("ab");
        _swap.Undo("ab");
        Served().Should().BeEquivalentTo("old.png", "sub/old.png");
        File.Exists(Path.Combine(_root, ".gitkeep")).Should().BeTrue();

        _swap.Remove("ab");
        _swap.Leftovers().Should().BeEmpty();
    }
}

public class InfluxSwapTests
{
    private const string Id = "0123abcd";
    private readonly RestoreHarness.FakeBuckets _buckets = new();

    public InfluxSwapTests() => _buckets.Contents[$"telemetry__new_{Id}"] = "restored";

    [Theory]
    [InlineData(1)]
    [InlineData(2)]
    public async Task A_Switch_Cut_Anywhere_Can_Be_Put_Back(int changes)
    {
        _buckets.DiesAfter = changes;
        try { await InfluxSwap.SwitchAsync(_buckets, Id, new[] { "telemetry" }, default); }
        catch (HttpRequestException) { }
        _buckets.Down = false;
        _buckets.DiesAfter = null;

        await InfluxSwap.UndoAsync(_buckets, Id, Array.Empty<string>(), default);

        _buckets.Contents["telemetry"].Should().Be("current");
        _buckets.Contents[$"telemetry__new_{Id}"].Should().Be("restored");
    }

    [Fact]
    public async Task A_Cut_Switch_Gets_Its_Name_Back_And_A_Copy_Is_Removed()
    {
        _buckets.Contents.Remove("telemetry");
        _buckets.Contents[$"telemetry__old_{Id}"] = "current";
        _buckets.Contents["kept__old_ffffffff"] = "older";

        var left = await InfluxSwap.CleanUpAsync(_buckets, default);

        _buckets.Contents.Keys.Should().BeEquivalentTo("telemetry", "kept", "kept__old_ffffffff");
        left.Should().Equal("kept__old_ffffffff");
    }
}
