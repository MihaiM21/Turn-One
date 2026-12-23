using API.Controllers;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;

namespace Tests.API;

public class F1LiveTimingControllerTests
{
    private sealed class NoHttp : IHttpClientFactory
    {
        public HttpClient CreateClient(string name) => throw new InvalidOperationException("nothing may be called");
    }

    [Fact]
    public async Task Without_an_address_it_is_off_and_calls_nobody()
    {
        var controller = new F1LiveTimingController(
            new NoHttp(), NullLogger<F1LiveTimingController>.Instance, new ConfigurationBuilder().Build());

        Assert.Equal(503, Assert.IsType<ObjectResult>(await controller.ProxyNegotiate()).StatusCode);
        Assert.Contains("available = False", Assert.IsType<OkObjectResult>(await controller.CheckF1Status()).Value!.ToString());
    }
}
