import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { getCurrentUser } from "@/lib/auth";
import { accountProblem, afterSignIn, forgetBetaAnswers, keepBetaAnswers, keptBetaAnswers } from "@/lib/join";
import { chooseLevel, chosenLevel } from "@/lib/level";
import { getMyBetaApplication, saveMyBetaApplication } from "@/lib/simracing/api";

vi.mock("@/lib/simracing/api", async (original) => ({
  ...(await original<typeof import("@/lib/simracing/api")>()),
  getMyBetaApplication: vi.fn(),
  saveMyBetaApplication: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({ getCurrentUser: vi.fn() }));

const me = vi.mocked(getCurrentUser);
const mine = vi.mocked(getMyBetaApplication);
const save = vi.mocked(saveMyBetaApplication);
const answers = { sims: ["acc", "iracing"], platform: "pc", input: "wheel" } as const;

let saved: Map<string, string>;
beforeEach(() => {
  saved = new Map();
  const storage = {
    getItem: (k: string) => saved.get(k) ?? null,
    setItem: (k: string, v: string) => void saved.set(k, v),
    removeItem: (k: string) => void saved.delete(k),
  };
  vi.stubGlobal("localStorage", storage);
  vi.stubGlobal("window", { localStorage: storage });
  me.mockReset().mockResolvedValue({ focus: "sim" });
  mine.mockReset().mockResolvedValue(null);
  save.mockReset().mockResolvedValue({} as never);
});
afterEach(() => vi.unstubAllGlobals());

describe("answers given before there is an account", () => {
  it("survive until sign-in", () => {
    keepBetaAnswers({ ...answers, sims: [...answers.sims] });
    expect(keptBetaAnswers()).toEqual(answers);
    forgetBetaAnswers();
    expect(keptBetaAnswers()).toBeNull();
  });

  it.each(["{", "null", '{"sims":[]}', '{"sims":["nope"],"platform":"pc","input":"wheel"}', '{"sims":["acc"],"platform":"switch","input":"wheel"}'])(
    "are ignored when they make no sense: %s",
    (raw) => {
      saved.set("t1.betaAnswers", raw);
      expect(keptBetaAnswers()).toBeNull();
    },
  );
});

describe("after signing in", () => {
  it("asks who comes for the races nothing about laps", async () => {
    me.mockResolvedValue({ focus: "f1" });
    expect(await afterSignIn("")).toBe("/dashboard");
    me.mockRejectedValue(new Error("no answer"));
    expect(await afterSignIn("")).toBe("/auth/level?next=%2Fdashboard");
  });

  it("sends the application, once, and asks for a level", async () => {
    keepBetaAnswers({ ...answers, sims: [...answers.sims] });
    expect(await afterSignIn("")).toBe("/auth/level?next=%2Fsimracing%2Fbeta");
    expect(save).toHaveBeenCalledExactlyOnceWith(answers);
    expect(keptBetaAnswers()).toBeNull();

    chooseLevel("expert");
    expect(await afterSignIn("")).toBe("/dashboard");
    expect(save).toHaveBeenCalledOnce();
  });

  it("leaves an application that is already there alone", async () => {
    mine.mockResolvedValue({ status: "accepted" } as never);
    keepBetaAnswers({ ...answers, sims: [...answers.sims] });
    await afterSignIn("");
    expect(save).not.toHaveBeenCalled();
    expect(keptBetaAnswers()).toBeNull();
  });

  it("keeps the answers and still lets the driver in when sending fails", async () => {
    chooseLevel("new");
    save.mockRejectedValue(new Error("down"));
    keepBetaAnswers({ ...answers, sims: [...answers.sims] });
    expect(await afterSignIn("")).toBe("/simracing/beta");
    expect(keptBetaAnswers()).toEqual(answers);
  });

  it("doesn't stand between Turn One Link and its code", async () => {
    expect(await afterSignIn("?next=%2Flink%3Fcode%3DK7QF-2M9D")).toBe("/link?code=K7QF-2M9D");
    expect(await afterSignIn("?next=%2Flinkedin")).toBe("/auth/level?next=%2Flinkedin");
  });

  it("never leaves the site", async () => {
    chooseLevel("new");
    expect(await afterSignIn("?next=https%3A%2F%2Fevil.example")).toBe("/dashboard");
    expect(await afterSignIn("?next=%2F%2Fevil.example")).toBe("/dashboard");
  });
});

describe("the level", () => {
  it("is asked until there is a real answer", () => {
    expect(chosenLevel()).toBeNull();
    saved.set("t1.level", "wizard");
    expect(chosenLevel()).toBeNull();
    chooseLevel("advanced");
    expect(chosenLevel()).toBe("advanced");
  });
});

describe("what we say when an account doesn't work", () => {
  it("is in our words, and doesn't tell whether an email has an account", () => {
    const say = (e: unknown) => accountProblem(e, "fallback");
    expect(say(new TypeError("Failed to fetch"))).toMatch(/couldn’t reach our server/);
    expect(say(new Error("Unable to reach backend. Is the API running? x"))).toMatch(/couldn’t reach our server/);
    expect(say(new Error("User not found."))).toBe(say(new Error("Invalid credentials.")));
    expect(say(new Error("Too many requests — try again later."))).toMatch(/Wait a minute/);
    expect(say(new Error("Username is already taken."))).toBe("Username is already taken.");
    expect(say(new Error("Login failed"))).toBe("fallback");
    expect(say("?")).toBe("fallback");
  });
});
