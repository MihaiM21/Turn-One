using API.Controllers;
using Microsoft.Extensions.Configuration;

namespace Tests.API;

public class DevicesControllerTests
{
    [Theory]
    [InlineData("https://dev.site.test", "https://dev.site.test/link")]
    [InlineData("https://dev.site.test/", "https://dev.site.test/link")]
    [InlineData("", "https://turnonehub.com/link")]
    [InlineData(null, "https://turnonehub.com/link")]
    public void A_pairing_code_is_approved_on_this_servers_own_website(string? baseUrl, string expected)
    {
        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?> { ["AppSettings:BaseUrl"] = baseUrl })
            .Build();

        Assert.Equal(expected, DevicesController.VerifyUrl(config));
    }
}
