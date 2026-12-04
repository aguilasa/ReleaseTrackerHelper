import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  buildFeatures,
  countSentences,
  detectGaps,
  extractKeys,
  groupByEpic,
  linkPullRequest,
  mapPullRequestsToReleases,
  validateOverviews,
  type Commit,
  type Dataset,
  type JiraIssue,
  type PullRequest,
  type Release,
} from "./linking.ts";

// ---------------------------------------------------------------------------
// Tiny fixture builders
// ---------------------------------------------------------------------------

const issue = (key: string, over: Partial<JiraIssue> = {}): JiraIssue => ({
  key,
  type: "Story",
  summary: `Summary of ${key}`,
  description: "",
  status: "Done",
  assignee: "ana",
  reporter: "ana",
  epicKey: "PP-1",
  labels: [],
  components: [],
  created: "2025-01-01T00:00:00.000Z",
  resolved: "2025-02-01T00:00:00.000Z",
  ...over,
});
const commit = (sha: string, message: string, over: Partial<Commit> = {}): Commit => ({
  sha,
  repo: "web",
  author: "ana",
  date: "2025-01-10T00:00:00.000Z",
  message,
  branch: "feature/x",
  ...over,
});
const pr = (number: number, over: Partial<PullRequest> = {}): PullRequest => ({
  number,
  repo: "web",
  title: "Untitled",
  author: "ana",
  reviewers: ["bo"],
  state: "merged",
  createdAt: "2025-01-09T00:00:00.000Z",
  mergedAt: "2025-01-12T00:00:00.000Z",
  branch: "chore/untitled",
  commits: [],
  ...over,
});
const release = (tag: string, date: string, pullRequests: number[], repo = "web"): Release => ({
  repo,
  tag,
  date,
  pullRequests,
  notes: "",
});

function dataset(over: Partial<Dataset>): Dataset {
  return {
    people: [
      { handle: "ana", name: "Ana Example", team: "Web", role: "Engineer" },
      { handle: "bo", name: "Bo Example", team: "Web", role: "Engineer" },
      { handle: "cy", name: "Cy Example", team: "API", role: "Engineer" },
    ],
    repos: [{ name: "web" }, { name: "api" }],
    jira: [issue("PP-1", { type: "Epic", epicKey: null }), issue("PP-2"), issue("PP-3")],
    commits: [],
    pullRequests: [],
    releases: [],
    ...over,
  };
}

// ---------------------------------------------------------------------------
// Key extraction
// ---------------------------------------------------------------------------

describe("extractKeys", () => {
  it("finds every distinct key in order", () => {
    expect(extractKeys("PP-12: fix PP-3 and ABC-7, again PP-12")).toEqual(["PP-12", "PP-3", "ABC-7"]);
  });
  it("finds keys inside branch names", () => {
    expect(extractKeys("feature/PP-123-refill-reminder")).toEqual(["PP-123"]);
  });
  it("returns nothing for text without keys", () => {
    expect(extractKeys("Bump frontend dependencies")).toEqual([]);
    expect(extractKeys("pp-12 lower case is not a key")).toEqual([]);
  });
});

describe("linkPullRequest", () => {
  const stories = new Set(["PP-2", "PP-3"]);
  const commits = new Map([
    ["c1", commit("c1", "PP-3: add tests")],
    ["c2", commit("c2", "fix lint")],
  ]);

  it("links a key found only in the title with the title rule", () => {
    const links = linkPullRequest(pr(1, { title: "PP-2: add form" }), commits, stories);
    expect([...links]).toEqual([["PP-2", new Set(["pr-title"])]]);
  });
  it("links a key found only in the branch with the branch rule", () => {
    const links = linkPullRequest(pr(1, { branch: "feature/PP-2-form" }), commits, stories);
    expect([...links]).toEqual([["PP-2", new Set(["pr-branch"])]]);
  });
  it("links a key found only in one of its commits with the commit rule", () => {
    const links = linkPullRequest(pr(1, { commits: ["c1", "c2"] }), commits, stories);
    expect([...links]).toEqual([["PP-3", new Set(["commit-message"])]]);
  });
  it("records every rule when the key appears in several places", () => {
    const links = linkPullRequest(pr(1, { title: "PP-3: x", branch: "feature/PP-3-x", commits: ["c1"] }), commits, stories);
    expect(links.get("PP-3")).toEqual(new Set(["pr-title", "pr-branch", "commit-message"]));
  });
  it("ignores unknown keys and epic keys", () => {
    const links = linkPullRequest(pr(1, { title: "PP-999: x", branch: "feature/PP-1-epic" }), commits, stories);
    expect(links.size).toBe(0);
  });
  it("returns no links for a PR with no key", () => {
    expect(linkPullRequest(pr(1, { commits: ["c2"] }), commits, stories).size).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// PR -> release mapping and shippedIn
// ---------------------------------------------------------------------------

describe("mapPullRequestsToReleases", () => {
  it("matches by repo and PR number, never by number alone", () => {
    const map = mapPullRequestsToReleases([
      release("v1.0.0", "2025-02-01T00:00:00.000Z", [1, 2]),
      release("v2.0.0", "2025-02-02T00:00:00.000Z", [1], "api"),
    ]);
    expect(map.get("web#1")?.map((r) => r.tag)).toEqual(["v1.0.0"]);
    expect(map.get("api#1")?.map((r) => r.tag)).toEqual(["v2.0.0"]);
    expect(map.has("api#2")).toBe(false);
  });
});

describe("buildFeatures", () => {
  it("sets shippedIn to the earliest release that contains any of the feature's PRs", () => {
    const data = dataset({
      pullRequests: [
        pr(1, { title: "PP-2: web part", mergedAt: "2025-01-12T00:00:00.000Z" }),
        pr(7, { repo: "api", title: "PP-2: api part", mergedAt: "2025-01-05T00:00:00.000Z", createdAt: "2025-01-04T00:00:00.000Z" }),
      ],
      releases: [
        release("v1.4.0", "2025-01-20T00:00:00.000Z", [1]),
        release("v3.0.0", "2025-01-06T00:00:00.000Z", [7], "api"),
      ],
    });
    const f = buildFeatures(data).find((x) => x.key === "PP-2")!;
    expect(f.releases.map((r) => `${r.repo}@${r.version}`)).toEqual(["api@v3.0.0", "web@v1.4.0"]);
    expect(f.releases.every((r) => r.linkedBy.includes("release-pr-list"))).toBe(true);
    expect(f.shippedIn).toEqual({ repo: "api", version: "v3.0.0", date: "2025-01-06T00:00:00.000Z" });
  });

  it("leaves shippedIn null when no PR of the feature is released", () => {
    const data = dataset({ pullRequests: [pr(1, { title: "PP-2: x" })] });
    expect(buildFeatures(data).find((x) => x.key === "PP-2")!.shippedIn).toBeNull();
  });

  it("counts a commit once when it matches by message and through its PR", () => {
    const data = dataset({
      commits: [
        commit("c1", "PP-2: first", { author: "bo" }),
        commit("c2", "address review comments", { author: "cy", date: "2025-01-11T00:00:00.000Z" }),
        commit("c3", "PP-2: direct to main", { author: "bo", branch: "main", date: "2025-01-20T00:00:00.000Z" }),
      ],
      pullRequests: [pr(1, { title: "PP-2: x", commits: ["c1", "c2"], reviewers: ["cy"] })],
    });
    const f = buildFeatures(data).find((x) => x.key === "PP-2")!;
    expect(f.commitCount).toBe(3);
    expect(f.commits.map((c) => [c.sha, c.linkedBy])).toEqual([
      ["c1", ["commit-message", "via-pull-request"]],
      ["c2", ["via-pull-request"]],
      ["c3", ["commit-message"]],
    ]);
    // bo: 2 commits; cy: 1 commit + 1 review -> tie at 2, broken by handle.
    expect(f.contributors.map((c) => [c.handle, c.total])).toEqual([
      ["bo", 2],
      ["cy", 2],
    ]);
    expect(f.firstActivity).toBe("2025-01-09T00:00:00.000Z");
    expect(f.lastActivity).toBe("2025-01-20T00:00:00.000Z");
  });

  it("keeps a story with no code as an empty record", () => {
    const f = buildFeatures(dataset({})).find((x) => x.key === "PP-3")!;
    expect(f).toMatchObject({
      pullRequests: [],
      repos: [],
      releases: [],
      commits: [],
      commitCount: 0,
      contributors: [],
      firstActivity: null,
      lastActivity: null,
      shippedIn: null,
    });
  });

  it("never creates a feature for an epic or an unknown key", () => {
    const data = dataset({ commits: [commit("c1", "PP-1: epic work"), commit("c2", "PP-999: ghost")] });
    expect(buildFeatures(data).map((f) => f.key)).toEqual(["PP-2", "PP-3"]);
  });

  it("orders features by key number, not as text", () => {
    const data = dataset({ jira: [issue("PP-1", { type: "Epic", epicKey: null }), issue("PP-101"), issue("PP-99")] });
    expect(buildFeatures(data).map((f) => f.key)).toEqual(["PP-99", "PP-101"]);
  });
});

// ---------------------------------------------------------------------------
// Gap detection
// ---------------------------------------------------------------------------

describe("detectGaps", () => {
  const data = dataset({
    jira: [
      issue("PP-1", { type: "Epic", epicKey: null }), // Done epic, never referenced -> info
      issue("PP-2"), // Done, referenced
      issue("PP-3"), // Done, never referenced -> gap
      issue("PP-4", { status: "In Progress", resolved: null }), // not Done -> no gap
    ],
    commits: [commit("c1", "PP-2: work"), commit("c2", "bump deps"), commit("c3", "wip")],
    pullRequests: [
      pr(1, { title: "PP-2: released" }),
      pr(2, { title: "Bump deps", commits: ["c2"] }), // merged, no key, released -> keyless gap only
      pr(3, { title: "PP-2: forgotten" }), // merged, keyed, never released -> release gap
      pr(4, { title: "WIP", state: "open", mergedAt: null, commits: ["c3"] }), // open, no key, no release -> nothing
      pr(5, { title: "Key only in a commit", commits: ["c1"] }), // keyed through its commit -> no gap
    ],
    releases: [release("v1.0.0", "2025-02-01T00:00:00.000Z", [1, 2, 5])],
  });
  const report = detectGaps(data);

  it("reports a merged PR with no key in title, branch or commits", () => {
    expect(report.gaps.filter((g) => g.type === "merged-pr-without-jira-key")).toMatchObject([{ repo: "web", pullRequest: 2 }]);
  });
  it("reports a Done story with no PR or commit, and a Done epic only as info", () => {
    expect(report.gaps.filter((g) => g.type === "done-story-without-code")).toMatchObject([{ issue: "PP-3" }]);
    expect(report.info).toMatchObject([{ type: "done-epic-without-code", issue: "PP-1" }]);
  });
  it("reports a merged PR missing from every release", () => {
    expect(report.gaps.filter((g) => g.type === "merged-pr-not-in-release")).toMatchObject([
      { repo: "web", pullRequest: 3, issues: ["PP-2"] },
    ]);
  });
  it("never reports an open PR, even with no key and no release", () => {
    expect(report.gaps.some((g) => "pullRequest" in g && g.pullRequest === 4)).toBe(false);
    expect(report.counts.total).toBe(3);
  });
});

// ---------------------------------------------------------------------------
// Overviews
// ---------------------------------------------------------------------------

describe("validateOverviews", () => {
  it("counts sentences", () => {
    expect(countSentences("One. Two! Three?")).toBe(3);
    expect(countSentences("Shipped in v1.2.0 of portal-web. Done.")).toBe(2);
  });
  it("accepts 2-3 sentences for every feature", () => {
    expect(validateOverviews(["PP-2"], { "PP-2": "One. Two." })).toEqual([]);
  });
  it("names the key when an overview is missing, too short, too long or unknown", () => {
    expect(validateOverviews(["PP-2", "PP-3", "PP-4"], { "PP-3": "Only one.", "PP-4": "A. B. C. D.", "PP-9": "A. B." })).toEqual([
      "PP-2: missing overview in data/overviews.json",
      "PP-3: overview has 1 sentence(s), expected 2-3",
      "PP-4: overview has 4 sentence(s), expected 2-3",
      "PP-9: overview for a key that is not a feature (only Jira stories are features)",
    ]);
  });
});

// ---------------------------------------------------------------------------
// The committed mock data
// ---------------------------------------------------------------------------

describe("committed mock data", () => {
  const dir = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "data");
  const read = <T>(file: string): T => JSON.parse(readFileSync(join(dir, file), "utf8")) as T;
  const data: Dataset = {
    people: read("people.json"),
    repos: read("repos.json"),
    jira: read("jira.json"),
    commits: read("commits.json"),
    pullRequests: read("pull_requests.json"),
    releases: read("releases.json"),
  };
  const overviews = read<Record<string, string>>("overviews.json");
  const features = buildFeatures(data, overviews);
  const report = detectGaps(data);

  it("finds exactly the 11 planted gaps", () => {
    const refs = report.gaps.map((g) => ("issue" in g ? `${g.type} ${g.issue}` : `${g.type} ${g.repo}#${g.pullRequest}`));
    expect(refs).toEqual([
      "merged-pr-without-jira-key portal-web#146",
      "merged-pr-without-jira-key portal-web#149",
      "merged-pr-without-jira-key portal-api#78",
      "merged-pr-without-jira-key portal-api#91",
      "merged-pr-without-jira-key notifications-service#20",
      "merged-pr-without-jira-key notifications-service#26",
      "done-story-without-code PP-110",
      "done-story-without-code PP-118",
      "done-story-without-code PP-129",
      "merged-pr-not-in-release portal-web#153",
      "merged-pr-not-in-release portal-api#85",
    ]);
    expect(report.info.map((i) => i.issue)).toEqual(["PP-101", "PP-103"]);
  });

  it("has one feature per story with a valid overview", () => {
    expect(features.length).toBe(data.jira.filter((i) => i.type === "Story").length);
    expect(validateOverviews(features.map((f) => f.key), overviews)).toEqual([]);
    for (const f of features) expect(countSentences(f.overview)).toBeGreaterThanOrEqual(2);
  });

  it("fills shippedIn for every feature with a released PR", () => {
    for (const f of features) expect(f.shippedIn === null).toBe(f.releases.length === 0);
  });

  it("puts every story under its epic", () => {
    const groups = groupByEpic(features, data.jira);
    expect(groups.map((g) => g.key)).toEqual(["PP-101", "PP-102", "PP-103", "PP-104", "PP-105", "PP-106"]);
    expect(groups.flatMap((g) => g.features).length).toBe(features.length);
  });
});
