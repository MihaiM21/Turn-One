# External F1 Stats Data

> What this covers: the external F1 statistics API behind Examples, Explore, the plot generator and the F1 Archive, and the proxy in front of it. This is a **different data path** from the live timing feed: see [`realtime-signalr.md`](./realtime-signalr.md) for that one.

The public `/news` page that this document was first about is gone: since 2.0 its address leads to `/f1`.

## The proxy: `app/api/[...endpoint]/route.ts`

Purpose: keep the F1 stats API key off the browser.

- Request shape: `GET /api/v2/dashboard?year=2025&gp=1&session=Qualifying`. The catch-all route puts the target endpoint and query string back together.
- The handler adds an `X-API-Key` header on the server, from the `F1_API_KEY` env var (never sent to the client), and forwards to `F1_API_URL`.
- It only answers visitors with the signed cookie that `proxy.ts` plants (`lib/server/proxy-auth.ts`), so it isn't an open relay.
- The answer is passed through with cache headers: 60 s, then 120 s stale-while-revalidate.
- Errors keep the upstream's JSON body and its shape, such as `{ error: "data_not_available", retry_after_seconds: 300 }`. Anything that isn't JSON comes back as text.

## Who uses it

| What | Where |
|---|---|
| Plots on Examples and in the plot generator | `lib/dataAcquisition.ts`, `lib/plots/` |
| The latest session on Explore | `getLatestSessionDataClient()` in `lib/newsService.ts` |
| F1 Archive | `lib/f1/`, on the server and without the proxy. See [`../f1-sessions-pipeline.md`](../f1-sessions-pipeline.md) |

`fetchFromExternalAPI` in `lib/data-fetcher.ts` is the browser's way in. Its `ExternalApiError` keeps the status and code, so "not published yet" (404, 503, `data_not_available`) can be told from a real failure.

## Types

`types/news-types.ts` describes what the *external API* answers, not backend DTOs (contrast with `game-types.ts`, which does mirror backend DTOs: see [`domain-model.md`](./domain-model.md)).
