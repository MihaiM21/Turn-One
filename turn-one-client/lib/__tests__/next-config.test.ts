import { afterEach, expect, it, vi } from "vitest"

async function robotsHeader(siteUrl: string) {
  vi.resetModules()
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", siteUrl)
  const { default: config } = await import("../../next.config")
  const everyPage = (await config.headers!()).find((rule) => rule.source === "/:path*")
  return everyPage!.headers.find((header) => header.key === "X-Robots-Tag")?.value
}

afterEach(() => vi.unstubAllEnvs())

it("only the production site is offered to search engines", async () => {
  expect(await robotsHeader("https://turnonehub.com")).toBeUndefined()
  expect(await robotsHeader("")).toBeUndefined()
  expect(await robotsHeader("https://dev.turnonehub.com")).toBe("noindex")
})
