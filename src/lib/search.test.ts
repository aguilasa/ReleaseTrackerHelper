import { describe, expect, it } from "vitest";
import { searchFeatures } from "./search";
import type { Feature } from "./types";
import { features as realFeatures, personName as realPersonName } from "../data";

const people: Record<string, string> = {
  apine: "Ana Pine",
  bcedar: "Bo Cedar",
  coak: "Cy Oak",
};
const personName = (h: string): string | undefined => people[h];

function feature(partial: Partial<Feature> & { key: string }): Feature {
  return {
    title: "",
    epic: { key: "PP-1", title: "Epic" },
    status: "Done",
    owner: "apine",
    contributors: [],
    repos: [],
    pullRequests: [],
    commitCount: 0,
    firstActivity: null,
    lastActivity: null,
    releases: [],
    shippedIn: null,
    overview: "",
    ...partial,
  };
}

const release = (repo: string, version: string, date: string) => ({
  repo,
  version,
  date,
  pullRequests: [1],
  linkedBy: ["release-pr-list"],
});

const fixtures: Feature[] = [
  feature({
    key: "PP-11",
    title: "Refill form mentions PP-107",
    owner: "apine",
    repos: ["portal-web"],
    releases: [release("portal-web", "v1.0.0", "2025-01-01T00:00:00.000Z")],
  }),
  feature({
    key: "PP-107",
    title: "Refill request form",
    owner: "bcedar",
    contributors: [{ handle: "coak", name: "Cy Oak", commits: 2, reviews: 0, total: 2 }],
    repos: ["portal-api"],
    releases: [
      release("portal-api", "v1.2.0", "2025-02-01T00:00:00.000Z"),
      release("portal-api", "v1.3.0", "2025-03-01T00:00:00.000Z"),
    ],
    shippedIn: { repo: "portal-api", version: "v1.2.0", date: "2025-02-01T00:00:00.000Z" },
  }),
  feature({ key: "PP-12", title: "Store locator map", owner: "coak", repos: ["portal-web"] }),
];

const keys = (q: string, list = fixtures, names = personName) => searchFeatures(list, names, q).map((f) => f.key);

describe("searchFeatures (fixtures)", () => {
  it("returns every feature for an empty or blank query, in input order", () => {
    expect(keys("")).toEqual(["PP-11", "PP-107", "PP-12"]);
    expect(keys("   ")).toEqual(["PP-11", "PP-107", "PP-12"]);
  });

  it("matches the owner by name and by handle", () => {
    expect(keys("Bo Cedar")).toEqual(["PP-107"]);
    expect(keys("bcedar")).toEqual(["PP-107"]);
  });

  it("matches a contributor by name and by handle", () => {
    expect(keys("cy oak")).toEqual(["PP-107", "PP-12"]);
    expect(keys("COAK")).toEqual(["PP-107", "PP-12"]);
  });

  it("puts the exact key first, whatever its case", () => {
    expect(keys("PP-107")).toEqual(["PP-107", "PP-11"]);
    expect(keys("pp-107")).toEqual(["PP-107", "PP-11"]);
    expect(keys("  pp-107 ")).toEqual(["PP-107", "PP-11"]);
  });

  it("matches any release version, not only shippedIn", () => {
    expect(keys("v1.3.0")).toEqual(["PP-107"]);
    expect(keys("v1.2.0")).toEqual(["PP-107"]);
  });

  it("requires every word of a multi-word query to match", () => {
    expect(keys("refill portal-web")).toEqual(["PP-11"]);
    expect(keys("refill v1.3.0 oak")).toEqual(["PP-107"]);
    expect(keys("refill locator")).toEqual([]);
  });

  it("handles an unassigned feature (owner null)", () => {
    const list = [...fixtures, feature({ key: "PP-13", title: "Backlog idea", owner: null })];
    expect(keys("backlog", list)).toEqual(["PP-13"]);
    expect(keys("ana", list)).toEqual(["PP-11"]);
  });

  it("returns nothing for a query that matches nothing", () => {
    expect(keys("zzz-no-such-thing")).toEqual([]);
  });
});

describe("searchFeatures (committed data)", () => {
  const all = realFeatures;
  const real = (q: string) => keys(q, all, realPersonName);

  it("finds an owner by name and handle: every feature they own or contributed to", () => {
    const handle = "dpenhallow";
    const expected = all
      .filter((f) => f.owner === handle || f.contributors.some((c) => c.handle === handle))
      .map((f) => f.key);
    expect(expected.length).toBeGreaterThan(0);
    expect(real(handle)).toEqual(expected);
    expect(real(realPersonName(handle)!)).toEqual(expected);
  });

  it("finds a contributor-only person by name and handle", () => {
    const owners = new Set(all.map((f) => f.owner));
    const contributorOnly = all
      .flatMap((f) => f.contributors)
      .find((c) => !owners.has(c.handle));
    expect(contributorOnly).toBeDefined();
    const expected = all.filter((f) => f.contributors.some((c) => c.handle === contributorOnly!.handle)).map((f) => f.key);
    expect(real(contributorOnly!.handle)).toEqual(expected);
    expect(real(contributorOnly!.name)).toEqual(expected);
  });

  it("lists PP-107 first for PP-107 and pp-107", () => {
    expect(real("PP-107")[0]).toBe("PP-107");
    expect(real("pp-107")).toEqual(real("PP-107"));
  });

  it("v1.3.0 lists exactly the features with that version, including one shipped earlier", () => {
    const expected = all.filter((f) => f.releases.some((r) => r.version === "v1.3.0")).map((f) => f.key);
    expect(real("v1.3.0")).toEqual(expected);
    expect(
      all.some((f) => expected.includes(f.key) && f.shippedIn && f.shippedIn.version !== "v1.3.0"),
    ).toBe(true);
  });
});
