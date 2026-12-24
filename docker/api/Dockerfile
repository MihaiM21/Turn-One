# Multi-stage build for optimized production image
# The Alpine version is named on purpose: 3.24 has the PostgreSQL 16, 17 and 18 clients installed below, 3.25 has no 16.
FROM mcr.microsoft.com/dotnet/aspnet:10.0-alpine3.24 AS base
WORKDIR /app
EXPOSE 5271

# Create non-root user for security
RUN addgroup -S appgroup && adduser -S appuser -G appgroup

FROM mcr.microsoft.com/dotnet/sdk:10.0-alpine3.24 AS build
ARG BUILD_CONFIGURATION=Release
WORKDIR /src

# Copy project files and restore dependencies (cached layer)
COPY ["turn-one-backend/API/API.csproj", "turn-one-backend/API/"]
COPY ["turn-one-backend/Application/Application.csproj", "turn-one-backend/Application/"]
COPY ["turn-one-backend/Domain/Domain.csproj", "turn-one-backend/Domain/"]
COPY ["turn-one-backend/Infrastructure/Infrastructure.csproj", "turn-one-backend/Infrastructure/"]

RUN dotnet restore "turn-one-backend/API/API.csproj"

# Copy the backend only: a change to the website doesn't build the API again
COPY turn-one-backend/ turn-one-backend/
WORKDIR "/src/turn-one-backend/API"

# Publish the application
RUN dotnet publish "API.csproj" -c $BUILD_CONFIGURATION -o /app/publish /p:UseAppHost=false

FROM base AS final
WORKDIR /app

# Copy published application
COPY --from=build /app/publish .

# Create VERSION file for VersionService with content from the source VERSION file
COPY turn-one-backend/VERSION /tmp/VERSION
RUN cat /tmp/VERSION > /app/VERSION

# Create directories for uploads, database and backups with proper permissions
RUN mkdir -p /app/wwwroot/uploads /app/data /app/backups && \
    chown -R appuser:appgroup /app && \
    chmod 644 /app/VERSION && \
    chmod 777 /app/data /app/wwwroot/uploads && \
    chmod 700 /app/backups
USER appuser

# Install curl for health check, and the tools the admin panel makes backups with (docs/BACKUPS.md).
# One PostgreSQL client per server major version: a database is dumped with its own, so that restoring it
# doesn't need a newer server's settings.
USER root
RUN apk --no-cache add curl postgresql16-client postgresql17-client postgresql18-client
COPY --from=influxdb:2.7-alpine /usr/local/bin/influx /usr/local/bin/influx
ENV ASPNETCORE_ENVIRONMENT=Production \
    ASPNETCORE_URLS=http://+:5271 \
    Backup__Directory=/app/backups \
    Backup__PgToolsDirectories="/usr/libexec/postgresql16;/usr/libexec/postgresql17;/usr/libexec/postgresql18"

# Npgsql tries Kerberos encryption first, and logs an error because the image has no Kerberos library.
ENV PGGSSENCMODE=disable

# Set back to appuser
USER appuser

# Health check. The first start after an update runs the database migrations before it answers.
HEALTHCHECK --interval=30s --timeout=10s --start-period=180s --retries=3 \
  CMD curl -f http://localhost:5271/health || exit 1

ENTRYPOINT ["dotnet", "API.dll"]