/**
 * Draws a still picture of every scene with the real instrument, for phones that can't draw it live and
 * visitors who ask for less motion.
 *
 *   node scripts/rig/posters.mjs [path to Chrome or Edge]
 *
 * Writes public/rig/posters/<scene>-<wide|tall>.<hash>.webp and lib/rig/posters.gen.ts, and the pictures
 * shown when a page is shared (lib/site/social.ts) to public/og-images. Run it again after changing a
 * view, a shape, a shader or a model.
 */
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

// Comes with vitest.
import { build } from "esbuild";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "../..");
const out = join(root, "public/rig/posters");
const browser =
  process.argv[2] ??
  [
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  ].find(existsSync);
if (!browser) throw new Error("pass the path to Chrome or Edge");

const { outputFiles } = await build({
  entryPoints: [join(here, "posters-page.ts")],
  bundle: true,
  write: false,
  format: "iife",
  tsconfig: join(root, "tsconfig.json"),
  loader: { ".json": "json" },
  // Next replaces these in the app; here nothing is set.
  define: { "process.env": "{}" },
});
const page = `<!doctype html><meta charset="utf-8">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@600;700&display=block">
<style>:root{--font-barlow-condensed:"Barlow Condensed"}body{margin:0;background:#020202}</style>
<script>addEventListener("error", (e) => fetch("/failed", { method: "POST", body: String(e.error?.stack ?? e.message) }))</script>
<script>${outputFiles[0].text.replaceAll("</script", "<\\/script")}</script>`;

const pictures = new Map();
let finish;
const finished = new Promise((resolve, reject) => (finish = { resolve, reject }));

const server = createServer((request, response) => {
  if (request.method === "POST") {
    const chunks = [];
    request.on("data", (c) => chunks.push(c));
    request.on("end", () => {
      const body = Buffer.concat(chunks);
      if (request.url.startsWith("/save/")) pictures.set(request.url.slice(6), body);
      else if (request.url === "/done") finish.resolve();
      else finish.reject(new Error(body.toString()));
      response.end();
    });
    return;
  }
  if (request.url === "/") return response.writeHead(200, { "content-type": "text/html" }).end(page);
  const file = join(root, "public", normalize(request.url));
  if (!file.startsWith(join(root, "public")) || !existsSync(file)) return response.writeHead(404).end();
  response.end(readFileSync(file));
});
await new Promise((ready) => server.listen(0, "127.0.0.1", ready));

const profile = mkdtempSync(join(tmpdir(), "rig-posters-"));
const child = spawn(browser, [
  "--headless=new",
  `--user-data-dir=${profile}`,
  "--no-first-run",
  "--window-size=1600,1000",
  "--use-angle=default",
  "--enable-unsafe-swiftshader",
  `http://127.0.0.1:${server.address().port}/`,
]);
child.on("error", (e) => finish.reject(e));
const timeout = setTimeout(() => finish.reject(new Error("the browser took more than a minute")), 60_000);
try {
  await finished;
} finally {
  clearTimeout(timeout);
  const closed = new Promise((done) => child.on("exit", done));
  child.kill();
  await closed;
  server.close();
  server.closeAllConnections();
  try {
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  } catch {
    // The browser may still hold a file; it is in the system's temporary folder.
  }
}

mkdirSync(out, { recursive: true });
for (const file of readdirSync(out)) if (file.endsWith(".webp")) rmSync(join(out, file));
const posters = {};
for (const [name, bytes] of pictures) {
  if (name.startsWith("social:")) {
    writeFileSync(join(root, "public/og-images", name.slice(7)), bytes);
    console.log(name.slice(7), `${Math.round(bytes.length / 1024)} KB`);
    continue;
  }
  const [scene, shape] = name.split("-");
  const file = `${name}.${createHash("sha256").update(bytes).digest("hex").slice(0, 8)}.webp`;
  writeFileSync(join(out, file), bytes);
  (posters[scene] ??= {})[shape] = `/rig/posters/${file}`;
  console.log(file, `${Math.round(bytes.length / 1024)} KB`);
}
writeFileSync(
  join(root, "lib/rig/posters.gen.ts"),
  `// Written by scripts/rig/posters.mjs. Don't edit.
import type { SceneName } from "./timeline";

export const POSTERS: Record<SceneName, { wide: string; tall: string }> = {
${Object.entries(posters)
  .map(([scene, p]) => `  ${scene}: { wide: "${p.wide}", tall: "${p.tall}" },\n`)
  .join("")}};
`,
);
