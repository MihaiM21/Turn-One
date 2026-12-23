import { describe, expect, it } from "vitest";

import { withQuery } from "@/lib/admin/address";
import { accountsCsv, mailLink, narrow, readAccountFilters, refillLine, totals, type Account } from "@/lib/admin/users";

const now = new Date("2026-12-23T12:00:00Z").getTime();
const account = (over: Partial<Account>): Account => ({
  id: "1",
  email: "a@example.com",
  username: "anna",
  role: 0,
  plan: 0,
  tokens: 30,
  coins: 0,
  createdAt: "2026-08-01T10:00:00Z",
  lastLogin: null,
  lastTokenRefillDate: null,
  creatorTokenAllowance: null,
  ...over,
});
const all = [
  account({ id: "1", username: "anna", plan: 2, role: 2, tokens: 500, lastLogin: "2026-12-22T10:00:00Z" }),
  account({ id: "2", username: "bob", email: "bob@sim.test", createdAt: "2026-12-20T10:00:00Z" }),
  account({ id: "3", username: "cara", plan: 1, tokens: 100, createdAt: "2026-09-01T10:00:00Z", lastLogin: "2026-11-01T10:00:00Z" }),
];
const filters = (query: string) => readAccountFilters(new URLSearchParams(query));
const names = (query: string) => narrow(all, filters(query), now).map((a) => a.username);

describe("accounts", () => {
  it("narrows by plan, role, name or email, and when they were seen", () => {
    expect(names("plan=2")).toEqual(["anna"]);
    expect(names("role=0")).toEqual(["bob", "cara"]);
    expect(names("search=SIM.test")).toEqual(["bob"]);
    expect(names("show=active")).toEqual(["anna"]);
    expect(names("show=quiet")).toEqual(["bob", "cara"]);
    expect(names("show=new")).toEqual(["bob"]);
  });

  it("orders them", () => {
    expect(names("")).toEqual(["bob", "cara", "anna"]);
    expect(names("order=tokens")).toEqual(["anna", "cara", "bob"]);
    expect(names("order=name")).toEqual(["anna", "bob", "cara"]);
  });

  it("ignores what the address can't mean", () => {
    expect(filters("plan=9&role=x&show=no&order=no&per=7&page=-1")).toMatchObject({ plan: "", role: "", show: "all", order: "newest", per: 50, page: 1 });
  });

  it("counts them", () => {
    expect(totals(all, now)).toMatchObject({ accounts: 3, active: 1, fresh: 1, admins: 1, pro: 1, elite: 1, tokens: 630 });
  });

  it("writes a CSV that a spreadsheet can't run", () => {
    const csv = accountsCsv([account({ username: '=HYPERLINK("x","y")', plan: 1 })]).split("\n");
    expect(csv[0]).toBe("Username,Email,Role,Plan,Tokens,Coins,Created At");
    expect(csv[1]).toBe(`"'=HYPERLINK(""x"",""y"")",a@example.com,User,Pro,30,0,2026-08-01`);
  });

  it("says when tokens come back", () => {
    const at = new Date(now);
    expect(refillLine(null, at)).toBe("Not set");
    expect(refillLine("2026-11-01T10:00:00Z", at)).toBe("Overdue");
    expect(refillLine("2026-11-25T10:00:00Z", at)).toBe("In 2 days");
    expect(refillLine("2026-12-10T10:00:00Z", at)).toBe("10 Jan 2027");
  });

  it("starts an email", () => {
    expect(mailLink("a@example.com", "Hi ", "a & b")).toBe("mailto:a@example.com?subject=Hi&body=a%20%26%20b");
  });

  it("changes a few things in the address", () => {
    expect(withQuery("page=2&user=1", { page: null, search: "bo", user: "" })).toBe("search=bo");
  });
});
