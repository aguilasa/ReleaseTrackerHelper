import { describe, expect, it } from "vitest";
import { buildTimeline } from "./releases";
import { features, releases } from "../data";

describe("buildTimeline (committed data)", () => {
  const months = buildTimeline(releases, features);
  const entries = months.flatMap((m) => m.entries);

  it("contains every release exactly once", () => {
    expect(entries.length).toBe(releases.length);
  });

  it("groups by UTC month, newest month first", () => {
    const keys = months.map((m) => m.month);
    expect(new Set(keys).size).toBe(keys.length);
    expect([...keys].sort().reverse()).toEqual(keys);
    for (const m of months) for (const e of m.entries) expect(e.release.date.slice(0, 7)).toBe(m.month);
  });

  it("splits every release PR into linked features or the unlinked count", () => {
    const keyed = new Set(features.flatMap((f) => f.pullRequests.map((p) => `${p.repo}#${p.number}`)));
    for (const e of entries) {
      const unlinked = e.release.pullRequests.filter((n) => !keyed.has(`${e.release.repo}#${n}`)).length;
      expect(e.unlinkedPullRequests).toBe(unlinked);
    }
    expect(entries.some((e) => e.unlinkedPullRequests > 0)).toBe(true);
  });

  it("lists a feature under every release that names it", () => {
    for (const f of features)
      for (const r of f.releases) {
        const e = entries.find((x) => x.release.repo === r.repo && x.release.tag === r.version);
        expect(e?.features.map((x) => x.key)).toContain(f.key);
      }
  });
});
