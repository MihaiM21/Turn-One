# Frontend Architecture (`turn-one-client/`)

> What this covers: App Router route groups and what lives in each, the auth flow, the three data-fetching patterns and when to use each, naming/folder conventions, and state management approach.

## Route groups

Next.js 15 App Router, organized into route groups for layout isolation:

| Route group | Access | Contents |
|---|---|---|
| `app/(public)/` | Public | One shared layout around everything a visitor can open, so the v2 header, footer and 3D instrument stay mounted between pages. Holds `(site)/`, `auth/` and `f1/` |
| `app/(public)/(site)/` | Public | landing page, `features/`, `download/`, `pricing/`, `about/`, `news/`, `examples/`, `explore/`, `how-it-works/`, `contact/`, `privacy/`, `terms/`, `cookies/` |
| `app/(public)/f1/` | Public | F1 Archive: season, event and session pages |
| `app/(dashboard)/` | Protected (authenticated users) | Dashboard hub, game hub (predictions/trivia/leaderboard), store, sim racing, live dashboards, account/settings, admin |
| `app/(public)/auth/` | Public | `login/`, `signup/`, `forgot-password/`, `reset-password/`, `confirm-email/`, `check-email/`, `level/` (v2) |
| `app/api/` | Server-side route handlers | `[...endpoint]/route.ts` (external F1 API proxy), `health/route.ts` |
| `app/overlay/` | Public, token-scoped (no user auth) | `[token]/lap/`, `[token]/leaderboard/`, `[token]/cockpit/` — streaming overlays for OBS |

### Switching on the v2 interface

`lib/ui-v2.ts` lists the parts of the site that can show the v2 interface and which are on (`V2_ENABLED`). Components ask `isV2("home")`. To see parts that are still off, set `NEXT_PUBLIC_UI_V2=all` (or a list such as `site,home`) in an untracked `.env.development.local`. The value is read at build time, so public pages stay static.

v2 colours live in `lib/palette.ts` for canvas and WebGL, with the same values as CSS variables in `app/globals.css`; a test keeps the two equal.

### The 3D instrument

The drawing behind the v2 public pages: our own car and power unit as line art over a halftone, and shapes made of dots (the lap, the speed wall, boards, start lights). No 3D library.

- A page asks for a drawing with `<Scene show="drive">` (`components/rig/scene.tsx`), which renders a `data-scene` section with ordinary HTML in it. Scenes are the views in `lib/rig/views.ts` and the shapes in `lib/rig/dots.ts`.
- `components/rig/stage.tsx` sits in the shared layout, so the canvases outlive a page. It imports `lib/rig/director.ts` only when a page has a scene. The director reads the scroll position and moves the picture from one scene to the next, also from one page to the next.
- `lib/rig/instrument.ts` draws the models, `lib/rig/cloud.ts` the dots.
- Every scene has a still picture. It is shown until the models arrive, and instead of the drawing without WebGL2, with reduced motion or data saving, and on devices that stay under 18 frames a second.
- Models and pictures in `public/rig/` are generated, and so are `lib/rig/*.gen.ts`: see `turn-one-client/scripts/rig/README.md`.
- `/lab` shows every scene (`NEXT_PUBLIC_UI_V2=lab`).

### The lap workbench

One lap against another, in panels that share a cursor. `components/lap/workbench.tsx` takes a `LapView` and doesn't care where it came from: Home gives it the recorded sample (`lib/lap/sample.ts`), and the app's lap page will give it a driver's own laps.

- `lib/lap/` has the calculations and no React: `lap.ts` (time, g-forces, gains and losses along the lap), `corners.ts` (what each corner cost, and the sentences about it), `levels.ts` (New, Intermediate, Advanced and Expert: which panels and traces each one starts with) and `store.ts` (cursor, picked corner, zoom, playback).
- Panels that are drawings listen to the store directly and redraw without React.

### Public pages in v2

The words of a page are in one file, `lib/site/<page>.ts`, and what several pages share in `lib/site/shared.ts`. The pages themselves are in `components/site-v2/pages/` (Home in `components/home/`). Figures come from code or from the recorded lap, and tests check the ones that are written out. The leaderboard on Home shows real laps as soon as a featured board has some (`lib/server/featured-board.ts`), and marked samples until then.

A route that has an old and a new version picks one at build time (`process.env.UI_V2_PRICING === "1"`, set for every part in `next.config.ts`), so it carries the code of one. Pages that v2 folds into another one redirect once that one is on: `/about` to `/company`, `/how-it-works` to `/download`, `/news` to `/f1`.

The picture for shared links of every page is listed in `lib/site/social.ts` and drawn by `scripts/rig/posters.mjs`.

There is no loading screen around public pages: a finished page would wait behind it until its scripts run. The app has one in `app/(dashboard)/layout.tsx`.

### Analytics

`components/analytics/analytics-consent.tsx` asks once and loads Google Analytics only after "Allow". Without a yes it removes Analytics cookies. It never renders on `/overlay/*`. There are no ad scripts.

### Inside `(dashboard)/`

- `dashboard/page.tsx` — main entry: welcome banner, daily gift, latest session highlights, standings.
- `(game-hub)/hub/` — central games hub; `games/page.tsx` is a tab-based UI (Predict / My Predictions / Trivia / Leaderboard / Stats). `predictions/page.tsx` just redirects to `/games?tab=my-predictions`.
- `(game-hub)/store/` — coin store, buy tokens.
- `rewards/page.tsx` — level progression, daily gift status, coin/XP display.
- `simracing/` — sessions list/detail/compare, leaderboards, live telemetry, coach, spectate, streamer views.
- `live/`, `live2/` — live F1 data dashboards.
- `generator/` — telemetry data generator (test/demo tool).
- `admin/` — admin-only: `predictions/`, `trivia/`, `media/`, `notifications/`, `export-graphs/`. Gated by a `checkAdminAccess()` call, not by `middleware.ts`.
- `notifications/`, `settings/`, `account/` — user-facing utility pages.

### The app frame in v2

`components/shell/app-frame.tsx` is around every app page once the `shell` part is on: the menu on the left, the bar at the top, search, and on a phone the bar at the bottom.

- **The menu is data:** `lib/navigation/app-nav.ts`. A section is one entry in the menu, its pages are tabs in the bar, and a page marked `isQuiet` is only in search. A test reads the folders under `app/(dashboard)` and fails when a new page isn't in the menu, in search or under a listed parent.
- **Search** (Ctrl K) opens pages and recent sessions. A page adds what it can do with `useCommands` (`components/shell/commands.ts`), such as going to a corner or opening a panel.
- **A page's own controls** go in the bar with `<InBar>`. An element with `data-desk` fills the screen, without the footer.
- Menus and dialogs open inside the frame (`useShell().layers`), so they keep its fonts.

### Levels and panels

- `lib/workbench/levels.ts` has the four levels and the layout each one opens; `lib/level.ts` keeps the driver's choice. Read it with `useLevel()`.
- `lib/workbench/layout.ts` opens, closes and resizes panels in a layout. `usePanels` (`components/workbench/`) adds what the driver changed, kept in the browser for each page and level (`t1.panels.<page>.<level>`), and `<Workspace>` draws it with edges to drag.
- `<Desk>` (`components/workbench/desk.tsx`) puts it together for a page: the level picker and the panels menu in the bar, keys 1 to 4, and panels and levels in search. Give it the names, a layout for each level and a function that draws a panel.
- What panels are made of is next to it: `Panel`, `DataTable`, `Select`, `Confirm`, and `useSurface` for a canvas.
- `components/lap/desk.tsx` is a lap with all of this, for the app; `components/lap/workbench.tsx` is the fixed one on the public site. Both use the panels in `components/lap/panels.tsx`. `/simracing/sessions/sample` opens the recorded lap in the first.

### Home and Laps in v2

- `components/app-home/home-desk.tsx` (part `app-home`) opens on the session being driven or the last one, with the one corner to look at first. A driver without sessions gets `first-lap.tsx` instead.
- `components/sessions/laps-desk.tsx` (part `laps`) has every session and the laps of the one picked, kept in the address (`?session=`). A second click opens it.
- Sessions are read once, in the frame: `useShell().sessions`. Call `forget` after deleting one, so the menu and the tables agree.
- "Next driver ahead" comes with the personal bests: `aheadDriver` and `aheadByMs` from `GET /api/simracing/drivers/{username}/pbs`. Hidden drivers are never named there.

### Live in v2

- `lib/live/follow.ts` is the whole logic, without React: one `tick` in, and out come the place on the reference lap, the gap, which way it goes, and the sectors so far. For a sim that doesn't send distances it works them out from speed, from the first time it sees you cross the line.
- The reference is your quickest valid lap in the same car on that track (`lib/live/reference.ts`), and it changes as soon as a quicker one has been worked out. A lap that Link only saw the end of is passed over. Earlier sessions are matched by name as well as by track profile: Link has written `Paul_Ricard` and `paul_ricard`, and the backend files those apart.
- The feed changes twenty times a second, so it lives in a store (`lib/live/store.ts`). Panels draw from it with `useEveryMoment`, or read one value with `useLive`.
- To try it without a sim, send a recorded log from Link's `dev_logs` to `/api/ws/telemetry` as in the protocol document.

### Leaderboards in v2

`components/boards/`. The board opens on the track you drove last. `lib/simracing/board-rows.ts` has which rows to show and where the time to the driver ahead is; `ahead` comes with the board.

### Settings, Turn One Link, Your page, Overlays and Rewards in v2

These pages have the same panels at every level (`always` in `lib/workbench/levels.ts`); there a level only changes the size of the text.

- **Settings** (`components/settings/`): the level, the units, and who can see your laps. `WhoSees` is also on Your page. Whether your laps train the coach is asked here and no longer on `/link`, so the `computers` part turns `settings` on.
- **Units** (`lib/units.ts`, `useUnits`): everything is kept in km/h, °C and psi, and a unit is only how it is written down. Write a recorded figure with `inUnit` or `withUnit`, never with a unit typed into the text. Kept in this browser as `t1.units`. Analysis, Coach and the picture of a lap still write km/h.
- **Turn One Link** (`/link`, `components/computers/`): Link opens it with `?code=`, so the address and the parameter have to stay.
- **Your page** (`/simracing/drivers/{username}`, `components/driver/`): another driver's page shows your own best next to theirs.
- **Overlays**: `/simracing/streamer` hands out the links, `/overlay/{token}/{cockpit|lap|leaderboard}` is what OBS opens. The key a link is traded for only opens the live feed, so an overlay may not ask for laps: `lib/live/recorder.ts` keeps the best whole lap out of what goes by and the gap is to that one. The key lasts half an hour; `use-overlay-feed.ts` gets a new one when the connection drops. OBS has none of the driver's settings, so the speed unit and the board are in the address (`lib/overlays.ts`).
- **Rewards** (`components/rewards/`): the coin history is `GET /api/coin/transactions`.

Choices kept in the browser go through `savedChoice` (`lib/saved-choice.ts`), which also hears changes from other tabs and works with storage blocked.

### A lap of your own in v2

`/simracing/sessions/[id]` is `components/lap/session/session-lap.tsx` once the `lap` part is on. The address holds the view: `?lap=3&ref=4&at=1520&x=time` is lap 3 against lap 4, in the corner at 1 520 m, along lap time.

- `lib/lap/from-telemetry.ts` turns two laps from the server (on a 10 m grid) into the `LapView` every panel draws. It lines laps up by their share of the track, stretches the clock to the lap time, and refuses to compare laps of different lengths, such as an out lap that went round twice.
- **A corner answers for a stretch:** from where its braking begins to the next corner, or 300 m past its exit. Its slowest speed is only looked for in the turn itself.
- **What a sim doesn't send** is in `LapView.lacks`. A panel that needs it says so, and its trace can't be picked. Without positions the circuit is drawn from the car's heading: iRacing has positions only in its own recordings. The lateral forces decide which way round it goes.
- `lib/lap/pick.ts` picks the two laps when the address doesn't, and `lib/lap/words.ts` has the sentences.
- Coach and Session are panels only this page has, closed at every level to begin with.

### Joining and signing in, in v2

The words are in `lib/site/auth.ts`, the forms in `components/site-v2/auth/`, and what happens between them in `lib/join.ts`:

1. **Join** asks what you drive before it asks for an account. The answers wait in this browser (`t1.betaAnswers`), because the email has to be confirmed first.
2. **Signing in** (`afterSignIn`) sends them as the beta application, unless the account has one already. Somebody who first signs in on another device fills in the form on `/simracing/beta` instead.
3. **`/auth/level`** asks once how much of a lap to show (`lib/level.ts`, kept in this browser as `t1.level`), then goes on to `next`. It is skipped when Turn One Link is waiting for a pairing code on `/link`.

Signing in with an unconfirmed email sends the confirmation link again.

## Auth flow

Files: `lib/auth.ts`, `lib/auth-utils.ts`, `middleware.ts`.

1. **Login/Register** (`lib/auth.ts`): `login(data)` POSTs to `/Auth/login`, `register(data)` POSTs to `/Auth/register` and auto-logs-in on success. Both return an `AuthResponse` containing the JWT.
2. **Token storage**: JWT is stored in `localStorage` under key `'token'` (`lib/auth-utils.ts`: `getAuthToken()`, `setAuthToken()`, `removeAuthToken()`, `isAuthenticated()`). All accessors guard on `typeof window` since this is client-only.
3. **Current user**: `getCurrentUser()` fetches the profile using the stored token. The `useAuth()` hook wraps this — loads user on mount, exposes `loginUser()`, `registerUser()`, `logout()`, `isAuthenticated`.
4. **Route protection**: `middleware.ts` currently only **logs** admin route access attempts — it does not enforce redirects server-side. Enforcement is client-side: components check `getAuthToken()`/`isAuthenticated()` and redirect to `/auth/login` themselves. Keep this in mind if you're auditing security — the real gate for protected pages is in the page/component code, not the middleware.

Related services: `lib/userService.ts` (profile, preferences), `lib/tokenService.ts` (token balance, purchases).

## Data-fetching patterns

There are three distinct patterns in this codebase — don't mix them up:

### A. `lib/data-fetcher.ts` — authenticated calls to Turn One's own backend

```ts
fetchWithAuth<T>(endpoint: string, options?: RequestInit): Promise<T>
```

- Adds `Authorization: Bearer <token>` automatically.
- Base URL: `NEXT_PUBLIC_BACKEND_URL`.
- Used by `userService`, `gameService`, `levelSystemService`, etc. — i.e. anything hitting the ASP.NET Core API directly.
- Has a structured `ExternalApiError` class that preserves HTTP status + error code, distinguishing a transient "data not ready" (503, code `data_not_available`) from a genuine failure so callers can retry intelligently.

### B. `lib/newsService.ts` — external F1 stats data, via the Next.js proxy

Fetches telemetry/standings through `app/api/[...endpoint]/route.ts` rather than calling the ASP.NET backend. Key functions: `getLatestSessionData()`, `getSeasonStandings()`, `getLapTimeDistribution(...)`, `getTyreStintData(...)`, `getNewsPageData()` (aggregator using `Promise.allSettled`, resilient to partial failures). See [`news-external-data.md`](./news-external-data.md) for the full picture.

### C. `lib/auth.ts` — direct fetch, login/register only

A minimal, un-wrapped `fetch` straight to the backend's `Auth` endpoints (no token to attach yet, since this *produces* the token).

## Real-time hooks

See [`realtime-signalr.md`](./realtime-signalr.md) for the full hub/event breakdown. Client entry points:

- `lib/f1SignalRLiveDataService.ts` + `hooks/use-f1-signalr-live-data.ts` — F1 live timing.
- `lib/simTelemetryService.ts` + `hooks/use-overlay-telemetry.ts` — sim racing telemetry, spectating, overlays.

## Sim racing data layer

Core libraries for protocol-v2 telemetry processing and visualization:

- `lib/simracing/protocol.ts` — TypeScript mirror of backend DTOs (`LapTelemetryDto`, `TrackProfileDto`, `LapCornerDto`, etc.) and protocol enums (`SimSource`, `LapKind`, `DistanceSource`). Single source of truth for lap/track/corner shapes passed over the API.
- `lib/simracing/lap-telemetry.ts` — pure functions for resampling and comparing `LapTelemetry` data: `toDistanceSeries()` (time → distance axis), `overlayDelta()` (compute lap-vs-lap delta), `resampleByDistance()` (resample two laps onto a common grid for comparison).
- `lib/simracing/plot-catalog.ts` — registry of all available telemetry plots (speed trace, throttle histogram, corner G-force envelope, etc.) and their metadata. Decouples chart definitions from the component tree, enabling dynamic plot composition in the analysis page.
- `components/dashboard/simracing/charts/uplot/` — uPlot chart wrappers (`UPlotTraces`, `UPlotDelta`, `CornerTable`). uPlot is chosen for its zero-overhead performance with large (500k+ sample) datasets; wrappers handle cursor sync across multiple charts sharing the same reference lap.

## Naming & folder conventions

| Kind | Convention | Example |
|---|---|---|
| Hooks | `use-kebab-case.ts` | `use-f1-signalr-live-data.ts`, `use-tokens.ts` |
| Services | `camelCaseService.ts` | `gameService.ts`, `newsService.ts`, `adminService.ts` |
| Components | PascalCase folders + files | `dashboard/games/prediction-game.tsx` |
| Types | `kebab-case-types.ts` | `auth-types.ts`, `game-types.ts`, `news-types.ts` |

Folders: `components/ui/` = Radix/shadcn primitives; `components/site/` = marketing site pieces; `components/dashboard/` = feature UI grouped by domain (games, simracing, store, live); `components/providers/` = Context providers; `lib/constants/` = static data (drivers, races, season fixtures, store items, mocks); `lib/export/` = chart export utilities; `lib/simracing/` = telemetry protocol/analysis logic.

## State management

No Redux/Zustand — **Context API + hooks** only:

- `PageLoadingProvider` — global loading overlay.
- Local component state (`useState`) for feature-level data.
- A lightweight custom event bus: `useBalanceRefresh(callback)` listens for a `'turn-one:balance-changed'` `window` event, dispatched after coin transactions, to refetch balances without prop drilling.
- Notable reusable hooks: `useToast()` (Sonner), `useUser()`, `usePageMaintenance(slug)` (renders a `MaintenanceScreen` if an admin has disabled that page — see `PageStatus` in [`domain-model.md`](./domain-model.md)).

## Key domain types

See [`domain-model.md`](./domain-model.md) for the cross-referenced frontend/backend type mapping (auth, user profile, games/predictions, F1 session/telemetry, sim telemetry).
