import { expect, it } from "vitest";

import { isNewEmail, serverSentence } from "@/lib/userService";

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
