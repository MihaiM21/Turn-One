import { describe, expect, it } from "vitest";

import { CONSENT_TTL_MS, consentStatus, parseConsent } from "@/lib/consent";

const now = 1_800_000_000_000;

describe("parseConsent", () => {
  it("reads a stored answer", () => {
    expect(parseConsent(JSON.stringify({ analytics: true, at: now - 1000 }), now)).toEqual({ analytics: true, at: now - 1000 });
  });

  it("asks again after a year", () => {
    expect(parseConsent(JSON.stringify({ analytics: true, at: now - CONSENT_TTL_MS - 1 }), now)).toBeNull();
  });

  it.each([null, "", "true", "{}", "not json", '{"analytics":"yes","at":1}'])("treats %j as no answer", (raw) => {
    expect(parseConsent(raw, now)).toBeNull();
  });
});

describe("consentStatus", () => {
  it("never grants analytics without a yes", () => {
    expect(consentStatus(null, false)).toBe("unset");
    expect(consentStatus(null, true)).toBe("denied");
    expect(consentStatus({ analytics: false, at: now }, false)).toBe("denied");
  });

  it("lets a stored yes win over the browser signal", () => {
    expect(consentStatus({ analytics: true, at: now }, true)).toBe("granted");
  });
});
