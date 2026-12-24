import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getFeaturedBoard } from "@/lib/server/featured-board";

let server: Server | undefined;

async function serve(handler: Parameters<typeof createServer>[1]) {
  server = createServer(handler as never);
  await new Promise<void>((done) => server!.listen(0, "127.0.0.1", done));
  vi.stubEnv("NEXT_PUBLIC_BACKEND_URL", `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`);
}

afterEach(() => {
  vi.unstubAllEnvs();
  server?.closeAllConnections();
  server?.close();
  server = undefined;
});

describe("getFeaturedBoard", () => {
  it("gives up on a server that takes the request and never answers", async () => {
    let asked = 0;
    await serve(() => {
      asked++;
    });
    const started = Date.now();

    expect(await getFeaturedBoard()).toBeNull();

    expect(asked).toBe(1);
    expect(Date.now() - started).toBeLessThan(8_000);
  }, 12_000);

  it("takes the first board that has laps", async () => {
    await serve((req, res) => {
      const entries = req.url?.includes("track=monza") ? [{ rank: 1 }] : [];
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify({ trackName: "Monza", entries }));
    });

    expect((await getFeaturedBoard())?.board.trackName).toBe("Monza");
  });
});
