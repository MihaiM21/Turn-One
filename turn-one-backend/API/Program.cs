using System.Text;
using Application.DTOs;
using Application.Interfaces;
using Application.Telemetry;
using Infrastructure;
using Infrastructure.Services;
using Infrastructure.Services.Laps;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using Domain.Entities;
using Domain.Enums;
using API.Services;
using API.Middleware;
using API.Hubs;
using API.Security;
using Serilog;
using Serilog.Events;

// Configure Serilog
Log.Logger = new LoggerConfiguration()
    .MinimumLevel.Information()
    .MinimumLevel.Override("Microsoft", LogEventLevel.Warning)
    .MinimumLevel.Override("Microsoft.AspNetCore", LogEventLevel.Warning)
    .MinimumLevel.Override("System", LogEventLevel.Warning)
    // LOG_EF_COMMANDS=true echoes every SQL statement — for diagnosing persistence issues locally.
    .MinimumLevel.Override("Microsoft.EntityFrameworkCore.Database.Command",
        string.Equals(Environment.GetEnvironmentVariable("LOG_EF_COMMANDS"), "true", StringComparison.OrdinalIgnoreCase)
            ? LogEventLevel.Information : LogEventLevel.Warning)
    .Enrich.FromLogContext()
    .Enrich.WithThreadId()
    .Enrich.WithProperty("Application", "TurnOne-API")
    .WriteTo.Console(outputTemplate: "[{Timestamp:HH:mm:ss} {Level:u3}] {Message:lj} {Properties:j}{NewLine}{Exception}")
    .WriteTo.File(
        path: "logs/turnone-.log",
        rollingInterval: RollingInterval.Day,
        retainedFileCountLimit: 30,
        outputTemplate: "{Timestamp:yyyy-MM-dd HH:mm:ss.fff zzz} [{Level:u3}] {Message:lj} {Properties:j}{NewLine}{Exception}")
    .CreateLogger();

try
{
    Log.Information("Starting Turn One API application...");

var builder = WebApplication.CreateBuilder(args);

// Use Serilog for logging
builder.Host.UseSerilog();

// Add configuration from environment variables
builder.Configuration.AddEnvironmentVariables();

// Override AppSettings:BaseUrl from environment variable if present
if (!string.IsNullOrEmpty(Environment.GetEnvironmentVariable("APP_BASE_URL")))
{
    builder.Configuration["AppSettings:BaseUrl"] = Environment.GetEnvironmentVariable("APP_BASE_URL");
}

// Override database connection string from environment variable if present
if (!string.IsNullOrEmpty(Environment.GetEnvironmentVariable("DATABASE_URL")))
{
    builder.Configuration["ConnectionStrings:DefaultConnection"] = Environment.GetEnvironmentVariable("DATABASE_URL");
}

var f1LiveTimingUrlEnv = Environment.GetEnvironmentVariable("F1_LIVETIMING_URL");
if (!string.IsNullOrEmpty(f1LiveTimingUrlEnv))
    builder.Configuration["F1:LiveTimingUrl"] = f1LiveTimingUrlEnv;

// Override JWT settings from environment variables if present
if (!string.IsNullOrEmpty(Environment.GetEnvironmentVariable("JWT__Key")))
{
    builder.Configuration["JWT:Key"] = Environment.GetEnvironmentVariable("JWT__Key");
}

// HS256 needs a 256-bit key; refuse to start outside Development with a short or missing one.
if (!builder.Environment.IsDevelopment() && (builder.Configuration["JWT:Key"]?.Length ?? 0) < 32)
{
    throw new InvalidOperationException("JWT:Key must be set (JWT__Key) and at least 32 characters outside Development.");
}

// Override SMTP settings from environment variables if present
if (!string.IsNullOrEmpty(Environment.GetEnvironmentVariable("SmtpSettings__Password")))
{
    builder.Configuration["SmtpSettings:Password"] = Environment.GetEnvironmentVariable("SmtpSettings__Password");
}
if (!string.IsNullOrEmpty(Environment.GetEnvironmentVariable("SmtpSettings__Username")))
{
    builder.Configuration["SmtpSettings:Username"] = Environment.GetEnvironmentVariable("SmtpSettings__Username");
}

// Add services to the container
builder.Services.AddControllers()
    .AddJsonOptions(options =>
    {
        options.JsonSerializerOptions.PropertyNameCaseInsensitive = true;
    });
builder.Services.AddOpenApi();
builder.Services.AddEndpointsApiExplorer();

// Compress JSON responses (lap telemetry payloads are large channel arrays).
builder.Services.AddResponseCompression(o =>
{
    o.EnableForHttps = true;
    o.Providers.Add<Microsoft.AspNetCore.ResponseCompression.BrotliCompressionProvider>();
});

// Add SignalR
builder.Services.AddSignalR();

// Configure Swagger with JWT authentication
builder.Services.AddSwaggerGen(options =>
{
    options.SwaggerDoc("v1", new Microsoft.OpenApi.Models.OpenApiInfo
    {
        Title = "Turn One API",
        Version = "v1",
        Description = "API for Formula One Turn One application"
    });

    // Define the security scheme for JWT Bearer authentication
    options.AddSecurityDefinition("Bearer", new Microsoft.OpenApi.Models.OpenApiSecurityScheme
    {
        Description = "JWT Authorization header. Just paste your token below WITHOUT the 'Bearer' prefix. Swagger will add the Bearer prefix for you.",
        Name = "Authorization",
        In = Microsoft.OpenApi.Models.ParameterLocation.Header,
        Type = Microsoft.OpenApi.Models.SecuritySchemeType.ApiKey,
        Scheme = "Bearer"
    });

    // Add the security requirement for JWT Bearer
    options.AddSecurityRequirement(new Microsoft.OpenApi.Models.OpenApiSecurityRequirement
    {
        {
            new Microsoft.OpenApi.Models.OpenApiSecurityScheme
            {
                Reference = new Microsoft.OpenApi.Models.OpenApiReference
                {
                    Type = Microsoft.OpenApi.Models.ReferenceType.SecurityScheme,
                    Id = "Bearer"
                }
            },
            Array.Empty<string>()
        }
    });
});

// Get allowed origins from environment variable or use defaults
var allowedOrigins = Environment.GetEnvironmentVariable("CORS_ALLOWED_ORIGINS")?.Split(',')
    ?? new[] 
    {
        "http://localhost:3000", 
        "https://localhost:3000", 
        "http://localhost:3001", 
        "https://localhost:3001",
        "https://dev.turnonehub.com", 
        "https://t1f1.com", 
        "https://turnonehub.com",
        "https://www.t1f1.com",
        "https://www.turnonehub.com"
    };

// Add CORS
builder.Services.AddCors(options =>
{
    options.AddPolicy("AllowSpecificOrigin",
        policy =>
        {
            policy.WithOrigins(allowedOrigins)
                  .AllowAnyHeader()
                  .AllowAnyMethod()
                  .WithExposedHeaders("Authorization", "X-F1-Cookies")
                  .AllowCredentials();
        });
});

// Add SignalR CORS policy  
builder.Services.AddCors(options =>
{
    options.AddPolicy("SignalRCorsPolicy", policy =>
    {
        policy.WithOrigins(allowedOrigins)
              .AllowAnyHeader()
              .AllowAnyMethod()
              .AllowCredentials()
              .WithExposedHeaders("Authorization", "X-F1-Cookies");
    });
});

// Add DbContext configuration for PostgreSQL
builder.Services.AddDbContext<TurnOneDbContext>(options =>
    options.UseNpgsql(builder.Configuration.GetConnectionString("DefaultConnection")));

// Add health checks
builder.Services.AddHealthChecks()
    .AddDbContextCheck<TurnOneDbContext>(
        name: "database",
        failureStatus: Microsoft.Extensions.Diagnostics.HealthChecks.HealthStatus.Unhealthy,
        tags: new[] { "db", "postgresql" });

// Register services
builder.Services.AddScoped<IAuthService, AuthService>();
builder.Services.AddScoped<IUserService, UserService>();
builder.Services.AddScoped<ISubscriptionService, SubscriptionService>();
builder.Services.AddScoped<IAdminService, AdminService>();
builder.Services.AddScoped<IPageStatusService, PageStatusService>();
builder.Services.AddSingleton<IVersionService, VersionService>();
builder.Services.AddScoped<ILevelSystemService, LevelSystemService>();
builder.Services.AddScoped<IDailyGiftService, DailyGiftService>();

// Register game hub services
builder.Services.AddScoped<ICoinService, CoinService>();
builder.Services.AddScoped<ITokenService, TokenService>();
builder.Services.AddScoped<IPredictionService, PredictionService>();
builder.Services.AddScoped<ITriviaService, TriviaService>();
builder.Services.AddScoped<ILeaderboardService, LeaderboardService>();
builder.Services.AddScoped<INotificationService, NotificationService>();
builder.Services.AddScoped<IExportPresetService, ExportPresetService>();
builder.Services.AddScoped<IEmailService, EmailService>(sp =>
{
    var config = builder.Configuration.GetSection("SmtpSettings");
    var logger = sp.GetRequiredService<ILogger<EmailService>>();
    var sendInDev = bool.TryParse(config["SendInDevelopment"], out var sif) ? sif : false;

    return new EmailService(
        config["Host"] ?? throw new InvalidOperationException("SMTP Host not configured"),
        int.Parse(config["Port"] ?? "587"),
        config["FromEmail"] ?? throw new InvalidOperationException("From Email not configured"),
        config["FromName"] ?? "Turn One",
        config["Username"] ?? string.Empty,
        config["Password"] ?? string.Empty,
        sendInDev,
        logger
    );
});

// Add F1 services
builder.Services.AddSingleton<F1LiveTimingService>();
builder.Services.AddSingleton<F1WebSocketService>();

// Add background services
builder.Services.AddHostedService<TokenRefillBackgroundService>();

// Publishes finished F1 sessions to the frontend's static SEO pages as soon as their data exists
// (no-op unless Revalidation:FrontendUrl and Revalidation:Secret are configured)
builder.Services.AddHttpClient(SessionPublishSweepService.HttpClientName, c => c.Timeout = TimeSpan.FromSeconds(60));
builder.Services.AddHostedService<SessionPublishSweepService>();

// Add HttpClient for F1 API proxy
builder.Services.AddHttpClient();

// Configure JWT authentication
builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(
                builder.Configuration["JWT:Key"] ?? throw new InvalidOperationException("JWT Key not configured"))),
            ValidateIssuer = builder.Environment.IsDevelopment() ? false : true,
            ValidIssuer = builder.Configuration["JWT:Issuer"],
            ValidateAudience = builder.Environment.IsDevelopment() ? false : true,
            ValidAudience = builder.Configuration["JWT:Audience"],
            ValidateLifetime = true,
            ClockSkew = TimeSpan.Zero
        };
        
        // Handle tokens without "Bearer" prefix and add debugging
        options.Events = new JwtBearerEvents
        {
            OnMessageReceived = context =>
            {
                // Check if the request is for SignalR hub
                var path = context.HttpContext.Request.Path;
                var accessToken = context.Request.Query["access_token"];

                // If requesting SignalR hub and token is in query string
                if (!string.IsNullOrEmpty(accessToken) && 
                    (path.StartsWithSegments("/hubs") || path.StartsWithSegments("/api/hubs") || path.StartsWithSegments("/api/ws")))
                {
                    context.Token = accessToken;
                    return Task.CompletedTask;
                }

                string authorization = context.Request.Headers["Authorization"].ToString();
                
                // If Authorization header exists but doesn't start with "Bearer "
                if (!string.IsNullOrEmpty(authorization) && !authorization.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
                {
                    // Set the token directly from the Authorization header
                    context.Token = authorization.Trim();
                    Console.WriteLine($"Received raw token (no Bearer prefix). Token length: {authorization.Length}");
                }
                
                return Task.CompletedTask;
            },
            OnAuthenticationFailed = context =>
            {
                Console.WriteLine($"Authentication failed: {context.Exception.Message}");
                return Task.CompletedTask;
            },
            OnTokenValidated = context =>
            {
                // Scoped tokens (overlay) are only valid on the paths their scope allows.
                if (context.Principal != null)
                {
                    var scope = API.Security.TokenScopes.GetScope(context.Principal);
                    if (scope != null && !API.Security.TokenScopes.IsAllowedPath(scope, context.HttpContext.Request.Path))
                    {
                        context.Fail($"Token scope '{scope}' is not valid for this endpoint.");
                    }
                }
                return Task.CompletedTask;
            }
        };


    });

// Add authorization policies if needed
builder.Services.AddAuthorization();

// Per-IP limits on login, password reset, contact forms and telemetry socket connects.
builder.Services.AddTurnOneRateLimits();

// === SIMRACING TELEMETRY DI ===
builder.Services.AddScoped<ITelemetrySessionService, TelemetrySessionService>();
builder.Services.AddScoped<ILapAnalyticsService, LapAnalyticsService>();
builder.Services.AddScoped<IOverlayTokenService, OverlayTokenService>();
builder.Services.AddScoped<IDeviceAuthService, DeviceAuthService>();

// H-12: every request sees the user's current plan, not the one baked into the JWT.
builder.Services.AddMemoryCache();
builder.Services.AddSingleton<API.Security.PlanLookup>();
builder.Services.AddSingleton<API.Security.TurnstileVerifier>();
builder.Services.AddScoped<Microsoft.AspNetCore.Authentication.IClaimsTransformation, API.Security.PlanClaimsTransformation>();
builder.Services.AddScoped<LapUploadService>();
builder.Services.AddScoped<CatalogService>();
builder.Services.AddScoped<SimLeaderboardService>();
builder.Services.AddScoped<CatalogAdminService>();
builder.Services.AddScoped<HeuristicCoachingService>();
builder.Services.AddScoped<ICoachingService>(sp =>
{
    var provider = builder.Configuration["Coaching:Provider"] ?? "Heuristic";
    return provider.Equals("Stub", StringComparison.OrdinalIgnoreCase)
        ? new StubLlmCoachingService(sp.GetRequiredService<HeuristicCoachingService>())
        : sp.GetRequiredService<HeuristicCoachingService>();
});
builder.Services.AddSingleton<ITelemetryTickRepository, InfluxTickRepository>();
builder.Services.AddSingleton<LapBufferRegistry>();
builder.Services.AddSingleton<TelemetryIngestionService>();
// Bounded so a burst of raw ticks can't grow memory without limit; oldest ticks are dropped first.
builder.Services.AddSingleton(System.Threading.Channels.Channel.CreateBounded<TickItem>(
    new System.Threading.Channels.BoundedChannelOptions(50_000) { FullMode = System.Threading.Channels.BoundedChannelFullMode.DropOldest }));
builder.Services.AddSingleton(System.Threading.Channels.Channel.CreateBounded<LapJob>(
    new System.Threading.Channels.BoundedChannelOptions(512) { FullMode = System.Threading.Channels.BoundedChannelFullMode.DropOldest }));
builder.Services.AddHostedService<TelemetryPersistenceWorker>();
builder.Services.AddHostedService<TelemetrySweeperWorker>();
builder.Services.AddHostedService<LapProcessingWorker>();
builder.Services.AddScoped<ILapProcessor, Infrastructure.Services.LapProcessor>();
builder.Services.AddScoped<ILapTelemetryQueryService, LapTelemetryQueryService>();

// Lap reprocess / backfill pipeline
builder.Services.AddSingleton<LapReprocessJobStore>();
builder.Services.AddSingleton(System.Threading.Channels.Channel.CreateUnbounded<ReprocessJob>());
builder.Services.AddScoped<LapRebuilder>();
builder.Services.AddScoped<SessionAggregates>();
builder.Services.AddScoped<AdminLapService>();
builder.Services.AddScoped<LapRepairRunner>();
builder.Services.AddSingleton<LapRepairJobStore>();
builder.Services.AddSingleton(System.Threading.Channels.Channel.CreateUnbounded<LapRepairWork>());
builder.Services.AddHostedService<API.Services.LapRepairWorker>();
builder.Services.AddHostedService<API.Services.LeaderboardRecheckWorker>();
builder.Services.AddScoped<ILapReprocessService, LapReprocessService>();
builder.Services.AddHostedService<API.Services.LapReprocessWorker>();

// Telemetry token-usage / request log
builder.Services.AddScoped<ITelemetryUsageService, TelemetryUsageService>();
builder.Services.AddHostedService<TelemetryLogRetentionBackgroundService>();

// Backups of every database, made from the admin panel (docs/BACKUPS.md).
builder.Services.AddBackups(builder.Configuration, builder.Environment);

var app = builder.Build();

// Start F1 live timing service
var f1Service = app.Services.GetRequiredService<F1LiveTimingService>();
try
{
    await f1Service.StartAsync();
}
catch (Exception ex)
{
    Log.Warning(ex, "F1 live timing service failed to start — app will continue without live data");
}

// Apply migrations and seed data before the app starts
try
{
    using (var scope = app.Services.CreateScope())
    {
        var db = scope.ServiceProvider.GetRequiredService<TurnOneDbContext>();
        
        Log.Information("Applying database migrations...");
        
        // Apply migrations
        db.Database.Migrate();
        
        Log.Information("Database migrations applied successfully");

        // Bootstrap the first admin only from configuration (Admin__BootstrapEmail /
        // Admin__BootstrapPassword), and only while no admin exists. No credentials in code.
        var bootstrapEmail = builder.Configuration["Admin:BootstrapEmail"];
        var bootstrapPassword = builder.Configuration["Admin:BootstrapPassword"];
        if (!db.Users.Any(u => u.Role == Role.ADMIN)
            && !string.IsNullOrWhiteSpace(bootstrapEmail)
            && !string.IsNullOrWhiteSpace(bootstrapPassword))
        {
            if (bootstrapPassword.Length < 16)
            {
                Log.Error("Admin:BootstrapPassword must be at least 16 characters — admin not created");
            }
            else if (!db.Users.Any(u => u.Email == bootstrapEmail))
            {
                Log.Information("Bootstrapping admin user from configuration...");
                db.Users.Add(new User
                {
                    Id = Guid.NewGuid(),
                    Email = bootstrapEmail,
                    Username = bootstrapEmail.Split('@')[0],
                    Password = BCrypt.Net.BCrypt.HashPassword(bootstrapPassword),
                    Role = Role.ADMIN,
                    Plan = PlanType.ELITE,
                    PlanStartDate = DateTime.UtcNow,
                    PlanEndDate = DateTime.UtcNow.AddYears(15),
                    AutoRenew = true,
                    IsEmailConfirmed = true,
                    CreatedAt = DateTime.UtcNow,
                    Tokens = 30,
                    LastTokenRefillDate = DateTime.UtcNow
                });
                db.SaveChanges();
                Log.Information("Admin user bootstrapped");
            }
        }

        // Earlier builds seeded an admin with a hardcoded password; shout if one still uses it.
        foreach (var admin in db.Users.Where(u => u.Role == Role.ADMIN).Select(u => new { u.Email, u.Password }).ToList())
        {
            bool usesOldDefault;
            try { usesOldDefault = BCrypt.Net.BCrypt.Verify("default123", admin.Password); }
            catch (BCrypt.Net.SaltParseException) { usesOldDefault = false; }
            if (usesOldDefault)
                Log.Fatal("Admin account {Email} still has the old default password — change it now", admin.Email);
        }

        // Curated track / car catalog for leaderboards (idempotent)
        await CatalogService.SeedAsync(db);

        // One profile per circuit, however its id was spelled (idempotent). Laps still work without it,
        // so a failure is logged and tried again at the next start instead of keeping the site down.
        try
        {
            using var mergeScope = app.Services.CreateScope();
            var merges = await TrackProfileMerger.RunAsync(mergeScope.ServiceProvider.GetRequiredService<TurnOneDbContext>());
            foreach (var m in merges)
                Log.Information("Track profile {Source}/{TrackId} (was {KeptTrackId}): {Profiles} merged into {KeptId}, {Sessions} sessions and {Corners} corners moved",
                    m.Source, m.TrackId, m.KeptTrackId, m.ProfilesMerged, m.KeptId, m.SessionsMoved, m.CornersMoved);
        }
        catch (Exception ex)
        {
            Log.Error(ex, "Merging duplicate track profiles failed; trying again at the next start");
        }

        // Seed trivia questions
        Log.Information("Seeding trivia questions...");
        await TriviaSeeder.SeedTriviaQuestions(db);
        Log.Information("Trivia questions seeded successfully");

        // Optional one-shot backfill of legacy (protocol v1) laps into processed telemetry on startup.
        if (builder.Configuration.GetValue<bool>("LapProcessing:BackfillOnStartup"))
        {
            var reprocess = scope.ServiceProvider.GetRequiredService<ILapReprocessService>();
            var jobId = reprocess.Enqueue(new ReprocessRequestDto { OnlyLegacy = true }, restrictToUser: null);
            Log.Information("Enqueued startup legacy backfill job {JobId}", jobId);
        }
    }
}
catch (Exception ex)
{
    Log.Error(ex, "Failed to apply migrations or seed data. Connection string: {ConnectionString}", 
        builder.Configuration.GetConnectionString("DefaultConnection")?.Replace(
            builder.Configuration.GetConnectionString("DefaultConnection")?.Split('@').FirstOrDefault() ?? "", "***"));
    throw;
}


// Configure the HTTP request pipeline.
if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI();
    app.MapOpenApi();
}
else
{
    // In production environments, enforce security measures
    app.UseHsts();
    
    // Add security headers middleware
    app.UseMiddleware<SecurityHeadersMiddleware>();
}

// Compress responses (before anything writes to the body).
app.UseResponseCompression();

// Use CORS
app.UseCors("AllowSpecificOrigin");

// Serve static files from wwwroot
app.UseStaticFiles();

// Add request logging middleware
app.UseMiddleware<RequestLoggingMiddleware>();

// Add authentication and authorization middleware
app.UseAuthentication();
app.UseAuthorization();
app.UseRateLimiter();

// app.UseHttpsRedirection();

// Configure WebSocket middleware
app.UseWebSockets(new WebSocketOptions
{
    KeepAliveInterval = TimeSpan.FromMinutes(2)
});
app.UseMiddleware<TelemetryWebSocketMiddleware>();
app.UseMiddleware<WebSocketMiddleware>();

app.MapControllers();

// Map SignalR hubs
app.MapHub<F1LiveDataHub>("/hubs/f1livedata").RequireCors("SignalRCorsPolicy");
app.MapHub<SimTelemetryHub>("/api/hubs/simtelemetry").RequireCors("SignalRCorsPolicy");

Log.Information("Turn One API started successfully");
app.Run();

}
catch (Exception ex)
{
    Log.Fatal(ex, "Application failed to start");
    throw;
}
finally
{
    Log.CloseAndFlush();
}
