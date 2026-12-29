# Turn One 🏎️

[![CI/CD Pipeline](https://github.com/MihaiM21/Turn-One/actions/workflows/pipeline.yml/badge.svg)](https://github.com/MihaiM21/Turn-One/actions/workflows/pipeline.yml)

Turn One is a Formula 1 telemetry and sim-racing platform: live F1 timing, multi-sim telemetry analysis (ACC, Assetto Corsa, iRacing, EA SPORTS F1 25-26) with AI coaching tools, and a gamification layer (predictions, rewards, and a game hub) — built with .NET 10 and Next.js 15.

> **Unofficial project.** Turn One is a fan-built platform and is not affiliated with, endorsed by, or sponsored by Formula 1, the FIA, or Liberty Media. F1, FORMULA 1, and related marks are trademarks of Formula One Licensing B.V. F1 data shown is sourced from public/community feeds, not an official Formula 1 data license.

## 🚀 Features

- **Live F1 Timing** — real-time race timing and telemetry viewer
- **Sim-Racing Telemetry & Coaching** — multi-channel telemetry charts, replay scrubber, live leaderboards, streamer overlays
- **Telemetry Chart Generator** — generate shareable telemetry visualizations
- **Predictions & Rewards** — predict race outcomes, earn coins/tokens/XP, track progress on a leaderboard
- **Game Hub** — gamified in-app store and mini-games
- **Modern UI** — Next.js 15, React 19, Tailwind CSS
- **Robust API** — .NET 10 backend with clean architecture, JWT auth, SignalR hubs

## 🏗️ Architecture

```
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   Next.js 15    │    │   .NET 10 API   │    │   SQLite/Postgres│
│   Frontend      │◄──►│    Backend      │◄──►│    Storage      │
│                 │    │  (SignalR hubs) │    │                 │
└─────────────────┘    └─────────────────┘    └─────────────────┘
```

## 🛠️ Tech Stack

### Frontend
- **Framework**: Next.js 15 with App Router
- **UI**: React 19, Tailwind CSS, Radix UI
- **State**: React Query, Zustand
- **Monitoring**: Vercel Analytics

### Backend
- **Framework**: .NET 10 with ASP.NET Core
- **Architecture**: Clean Architecture (Domain, Application, Infrastructure, API)
- **Database**: SQLite (dev) / PostgreSQL (production) with Entity Framework Core
- **Real-time**: SignalR hubs for live telemetry
- **Authentication**: JWT Bearer tokens
- **Documentation**: OpenAPI/Swagger

### CI/CD
- GitHub Actions: lint (ESLint, TypeScript, `dotnet format`), build, and test (with coverage) for both frontend and backend on every push/PR
- Conventional commits drive automated versioning (see below)

## 🚦 Getting Started

### Prerequisites
- Node.js 20+
- .NET 10 SDK
- Docker (optional)

### Local Development

1. **Clone the repository**
   ```bash
   git clone https://github.com/MihaiM21/Turn-One.git
   cd Turn-One
   ```

2. **Start the API**
   ```bash
   cd turn-one-backend
   dotnet restore
   dotnet run --project API
   ```

3. **Start the Client**
   ```bash
   cd turn-one-client
   npm install
   npm run dev
   ```

4. **Access the application**
   - Frontend: http://localhost:3000
   - API: http://localhost:5271
   - Swagger: http://localhost:5271/swagger

### With Docker

The whole stack, with its own PostgreSQL and InfluxDB and values that are only good on your machine:

```bash
docker compose --env-file docker/local.env -f docker-compose.yml -f docker-compose.local.yml up --build
```

Sign in at http://localhost:3000 with the account at the end of `docker/local.env`. No email is sent and there is no F1
data. Add `down -v` instead of `up --build` to remove it with its data.

On a server only `docker-compose.yml` is used, and PostgreSQL and InfluxDB run outside it. The values come from the server's
settings: the ones marked `:?` in that file have to be there, or nothing starts.

A server never builds, it downloads what GitHub built from `docker-compose.build.yml` after the tests of a push:

- `IMAGE_TAG` says which images: `dev` or `master` for the newest of a branch, `master-<first 12 characters of the
  commit>` for one version. The last 15 of each branch are kept.
- The images are private, so the server is signed in to ghcr.io with a token that can only read packages.
- Deploy after the "Docker images" job of the push is done. Before that the tag still holds the version before it.
- The site's addresses are written into its image. They are in `docker/site.*.env`, not in the server's settings.

## 🧪 Testing

```bash
cd turn-one-backend

# Run all tests
dotnet test

# With coverage
dotnet test --collect:"XPlat Code Coverage"
```

Frontend:
```bash
cd turn-one-client
npm run lint
npm run type-check
```

## 📋 Versioning & Commits

This project follows [Conventional Commits](./docs/old/COMMIT_CONVENTIONS.md) and [Semantic Versioning](https://semver.org/); version bumps are automated by CI based on commit prefixes (`feat`, `fix`, `chore`, `patch`, `refactor`, `docs`, `test`).

## 📝 License

This project is **proprietary and source-available, not open source** — see the [LICENSE](./LICENSE) file. No permission is granted to use, copy, modify, or distribute this code.

---

**Built for Formula 1 enthusiasts and sim racers**
