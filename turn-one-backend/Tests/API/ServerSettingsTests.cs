using API.Startup;
using Microsoft.Extensions.Configuration;

namespace Tests.API;

public class ServerSettingsTests
{
    private static ConfigurationManager Apply(
        Dictionary<string, string?>? environment = null, Dictionary<string, string?>? others = null)
    {
        var configuration = new ConfigurationManager();
        configuration.AddInMemoryCollection(others ?? []);
        ServerSettings.Apply(configuration, name => environment?.GetValueOrDefault(name));
        return configuration;
    }

    [Fact]
    public void A_short_name_wins_over_the_long_one()
    {
        var settings = Apply(
            new() { ["DATABASE_URL"] = "Host=new", ["INFLUXDB_URL"] = "http://influx" },
            new() { ["ConnectionStrings:DefaultConnection"] = "Host=old", ["InfluxDB:Url"] = "http://old" });

        Assert.Equal("Host=new", settings.GetConnectionString("DefaultConnection"));
        Assert.Equal("http://influx", settings["InfluxDB:Url"]);
    }

    [Theory]
    [InlineData("")]
    [InlineData(" ")]
    [InlineData(null)]
    public void An_empty_short_name_changes_nothing(string? value)
    {
        var settings = Apply(new() { ["BACKUP_KEEP"] = value }, new() { ["Backup:Keep"] = "9" });

        Assert.Equal("9", settings["Backup:Keep"]);
    }

    [Fact]
    public void What_is_the_same_everywhere_has_a_value_and_can_be_changed()
    {
        Assert.Equal("TurnOneAPI", Apply()["JWT:Issuer"]);
        Assert.Equal("TurnOneClient", Apply()["JWT:Audience"]);
        Assert.Equal("Other", Apply(others: new() { ["JWT:Issuer"] = "Other" })["JWT:Issuer"]);
    }

    [Fact]
    public void The_website_is_told_on_its_public_address_unless_another_is_given()
    {
        Assert.Equal("https://site.test", Apply(new() { ["APP_BASE_URL"] = "https://site.test" })["Revalidation:FrontendUrl"]);
        Assert.Equal("http://client:3000", Apply(new()
        {
            ["APP_BASE_URL"] = "https://site.test",
            ["REVALIDATION_FRONTEND_URL"] = "http://client:3000",
        })["Revalidation:FrontendUrl"]);
    }
}
