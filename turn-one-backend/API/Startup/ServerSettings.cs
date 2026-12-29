using Microsoft.Extensions.Configuration.Memory;

namespace API.Startup;

/// <summary>
/// The settings a server gets under short names, and the values that are the same on every server. With these the image
/// starts from its environment alone, whether Docker Compose or something else runs it.
/// </summary>
public static class ServerSettings
{
    /// <summary>Environment variable → setting. Any other setting can be given as <c>Section__Name</c>.</summary>
    private static readonly Dictionary<string, string> Names = new()
    {
        ["APP_BASE_URL"] = "AppSettings:BaseUrl",
        ["DATABASE_URL"] = "ConnectionStrings:DefaultConnection",
        ["INFLUXDB_URL"] = "InfluxDB:Url",
        ["INFLUXDB_TOKEN"] = "InfluxDB:Token",
        ["INFLUXDB_ORG"] = "InfluxDB:Org",
        ["INFLUXDB_BUCKET"] = "InfluxDB:Bucket",
        ["F1_LIVETIMING_URL"] = "F1:LiveTimingUrl",
        ["REVALIDATE_SECRET"] = "Revalidation:Secret",
        ["REVALIDATION_FRONTEND_URL"] = "Revalidation:FrontendUrl",
        ["ADMIN_BOOTSTRAP_EMAIL"] = "Admin:BootstrapEmail",
        ["ADMIN_BOOTSTRAP_PASSWORD"] = "Admin:BootstrapPassword",
        ["BACKUP_KEEP"] = "Backup:Keep",
    };

    /// <summary>Used when nothing else sets them. Changing the issuer or the audience signs everybody out.</summary>
    private static readonly Dictionary<string, string?> Defaults = new()
    {
        ["JWT:Issuer"] = "TurnOneAPI",
        ["JWT:Audience"] = "TurnOneClient",
        ["SmtpSettings:Port"] = "465",
    };

    /// <summary>A short name wins over every other source, unless it is empty.</summary>
    public static void Apply(ConfigurationManager configuration, Func<string, string?> environment)
    {
        ((IConfigurationBuilder)configuration).Sources.Insert(0, new MemoryConfigurationSource { InitialData = Defaults });

        foreach (var (name, setting) in Names)
        {
            var value = environment(name);
            if (!string.IsNullOrWhiteSpace(value)) configuration[setting] = value;
        }

        // The website is told about new F1 sessions on its public address when it has no other.
        if (string.IsNullOrWhiteSpace(configuration["Revalidation:FrontendUrl"]))
            configuration["Revalidation:FrontendUrl"] = configuration["AppSettings:BaseUrl"];
    }
}
