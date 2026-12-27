import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { notifyUnauthorized, setUnauthorizedHandler } from "@/lib/auth-utils";
import { changeUserPassword, isNewEmail, serverSentence } from "@/lib/userService";

it.each([
  ["owner@example.com", "new@example.com", true],
  ["owner@example.com", "Owner@Example.com ", false],
  ["owner@example.com", "", false],
  ["owner@example.com", "   ", false],
])("%s to %j asks for the password: %s", (saved, typed, asks) => expect(isNewEmail(saved, typed)).toBe(asks));

it("passes on what the server said, and nothing technical", () => {
  expect(serverSentence(new Error("API error: That password isn't right."), "no")).toBe("That password isn't right.");
  expect(serverSentence(new Error("API error: 502 Bad Gateway"), "no")).toBe("no");
  expect(serverSentence(new TypeError("Failed to fetch"), "no")).toBe("no");
});

describe("a new password", () => {
  const kept = new Map<string, string>();
  const signedOut = vi.fn();

  beforeEach(() => {
    vi.useFakeTimers();
    kept.clear();
    kept.set("token", "old");
    signedOut.mockClear();
    vi.stubGlobal("window", {});
    vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v), removeItem: (k: string) => kept.delete(k) });
    setUnauthorizedHandler(signedOut);
  });
  afterEach(() => {
    vi.runAllTimers();
    setUnauthorizedHandler(null);
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const typed = { currentPassword: "a", newPassword: "b", confirmPassword: "b" };

  it("keeps this browser signed in, whatever is refused with the old token meanwhile", async () => {
    vi.stubGlobal("fetch", async () => {
      notifyUnauthorized();
      return new Response(JSON.stringify({ token: "new" }));
    });

    await changeUserPassword("old", typed);
    notifyUnauthorized();

    expect(kept.get("token")).toBe("new");
    expect(signedOut).not.toHaveBeenCalled();

    vi.runAllTimers();
    notifyUnauthorized();
    expect(signedOut).toHaveBeenCalledOnce();
  });

  it("changes nothing when it is refused", async () => {
    vi.stubGlobal("fetch", async () => new Response(JSON.stringify({ message: "That password isn't right." }), { status: 400 }));

    await expect(changeUserPassword("old", typed)).rejects.toThrow("That password isn't right.");

    expect(kept.get("token")).toBe("old");
    notifyUnauthorized();
    expect(signedOut).toHaveBeenCalledOnce();
  });
});
