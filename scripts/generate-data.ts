/**
 * Deterministic mock-data generator for the fictional "Pharmacy Portal" product.
 *
 * Rules that keep the output byte-identical on any machine, day or time zone:
 * - all randomness comes from a seeded PRNG (mulberry32, SEED below);
 * - every date is START_MS plus an offset, formatted with Date#toISOString (UTC);
 * - the system clock, locale and time zone are never read (no Date.now(),
 *   no argument-less `new Date()`, no toLocale*, no Intl, no localeCompare);
 * - arrays are sorted with explicit comparators and objects are built with a
 *   fixed key order, then written as `JSON.stringify(value, null, 2) + "\n"`.
 *
 * Intentional traceability gaps are fixed by explicit key/number in GAPS.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// ---------------------------------------------------------------------------
// Fixed inputs
// ---------------------------------------------------------------------------

const SEED = 20250106;
/** 2025-01-06T00:00:00Z, a Monday. All dates are offsets from here. */
const START_MS = Date.UTC(2025, 0, 6, 0, 0, 0);
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

export const GAPS = {
  /** (a) PRs with no Jira key in title, branch or any commit. */
  keylessPullRequests: [
    { repo: "portal-web", number: 146 },
    { repo: "portal-web", number: 149 },
    { repo: "portal-api", number: 78 },
    { repo: "portal-api", number: 91 },
    { repo: "notifications-service", number: 20 },
    { repo: "notifications-service", number: 26 },
  ],
  /** (b) Jira issues that are Done but no PR or commit references them. */
  doneWithoutCode: ["PP-110", "PP-118", "PP-129"],
  /** (c) PRs that are merged but not listed in any release. */
  mergedNotReleased: [
    { repo: "portal-web", number: 153 },
    { repo: "portal-api", number: 85 },
  ],
} as const;

const REPO_NAMES = ["portal-web", "portal-api", "notifications-service"] as const;
type RepoName = (typeof REPO_NAMES)[number];

/** First PR number of each repo (the repos are "older" than this data set). */
const PR_NUMBER_BASE: Record<RepoName, number> = {
  "portal-web": 140,
  "portal-api": 75,
  "notifications-service": 18,
};

/** Every repo ships this many releases; merged PRs are split over them in merge order. */
const RELEASES_PER_REPO = 10;

// ---------------------------------------------------------------------------
// PRNG and helpers
// ---------------------------------------------------------------------------

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rand = mulberry32(SEED);
const int = (min: number, max: number): number => min + Math.floor(rand() * (max - min + 1));
const pick = <T>(items: readonly T[]): T => items[Math.floor(rand() * items.length)];
const iso = (ms: number): string => new Date(ms).toISOString();
const cmp = (a: string | number, b: string | number): number => (a < b ? -1 : a > b ? 1 : 0);

/** A timestamp on `day` (days after START) during working hours, UTC. */
const workTime = (day: number): number => START_MS + day * DAY + 8 * HOUR + int(0, 9 * 60) * 60 * 1000;

const usedShas = new Set<string>();
function sha(): string {
  for (;;) {
    let s = "";
    for (let i = 0; i < 5; i++) s += Math.floor(rand() * 0x100000000).toString(16).padStart(8, "0");
    if (!usedShas.has(s)) {
      usedShas.add(s);
      return s;
    }
  }
}

const sameRef = (a: { repo: string; number: number }, repo: string, number: number) =>
  a.repo === repo && a.number === number;

function fail(message: string): never {
  throw new Error(`generate-data: ${message}`);
}

// ---------------------------------------------------------------------------
// People and repos
// ---------------------------------------------------------------------------

type Team = "Product" | "Web" | "API" | "Notifications";

interface Person {
  handle: string;
  name: string;
  team: Team;
  role: string;
}

const people: Person[] = [
  { handle: "tbrightwater", name: "Talia Brightwater", team: "Product", role: "Product Manager" },
  { handle: "ovale", name: "Orrin Vale", team: "Product", role: "Product Owner" },
  { handle: "kmoonfield", name: "Kesia Moonfield", team: "Web", role: "Frontend Engineer" },
  { handle: "dpenhallow", name: "Davo Penhallow", team: "Web", role: "Frontend Engineer" },
  { handle: "lashgrove", name: "Lumi Ashgrove", team: "Web", role: "Frontend Lead" },
  { handle: "btollister", name: "Bram Tollister", team: "API", role: "Backend Lead" },
  { handle: "nquenby", name: "Nadia Quenby", team: "API", role: "Backend Engineer" },
  { handle: "ofarrowdale", name: "Ozzie Farrowdale", team: "API", role: "Backend Engineer" },
  { handle: "sglimmerton", name: "Sefa Glimmerton", team: "Notifications", role: "Platform Engineer" },
  { handle: "rhallowmere", name: "Rook Hallowmere", team: "Notifications", role: "Platform Engineer" },
];

const REPO_TEAM: Record<RepoName, Team> = {
  "portal-web": "Web",
  "portal-api": "API",
  "notifications-service": "Notifications",
};

const repos = [
  {
    name: "portal-web",
    description: "Patient-facing web app of the Pharmacy Portal (React).",
    team: "Web",
    defaultBranch: "main",
    language: "TypeScript",
  },
  {
    name: "portal-api",
    description: "REST API behind the Pharmacy Portal: prescriptions, stores, insurance and orders.",
    team: "API",
    defaultBranch: "main",
    language: "TypeScript",
  },
  {
    name: "notifications-service",
    description: "Sends refill reminders and order updates by e-mail, SMS and push.",
    team: "Notifications",
    defaultBranch: "main",
    language: "Go",
  },
];

const COMPONENT_REPO: Record<string, RepoName> = {
  Web: "portal-web",
  API: "portal-api",
  Notifications: "notifications-service",
};

const teamMembers = (team: Team) => people.filter((p) => p.team === team);

// ---------------------------------------------------------------------------
// Jira: epics and stories
// ---------------------------------------------------------------------------

type Status = "To Do" | "In Progress" | "In Review" | "Done";
const RESOLVED_STATUSES: readonly Status[] = ["Done"];

interface EpicSpec {
  key: string;
  summary: string;
  description: string;
  labels: string[];
}

interface StorySpec {
  key: string;
  epicKey: string;
  summary: string;
  description: string;
  noun: string;
  slug: string;
  components: string[];
  labels: string[];
  status: Status;
}

const epics: EpicSpec[] = [
  {
    key: "PP-101",
    summary: "Prescription refills",
    description: "Let patients request refills of active prescriptions online and see their status.",
    labels: ["refills"],
  },
  {
    key: "PP-102",
    summary: "Refill reminders and notifications",
    description: "Remind patients before a prescription runs out, by e-mail, SMS or push.",
    labels: ["reminders", "notifications"],
  },
  {
    key: "PP-103",
    summary: "Pharmacy store locator",
    description: "Help patients find a nearby pharmacy, its opening hours and services.",
    labels: ["locator"],
  },
  {
    key: "PP-104",
    summary: "Insurance card management",
    description: "Store and validate the patient's insurance card so checkout shows the right copay.",
    labels: ["insurance"],
  },
  {
    key: "PP-105",
    summary: "Order tracking and delivery",
    description: "Show the status of an order from pharmacy to doorstep and notify on each step.",
    labels: ["orders", "delivery"],
  },
  {
    key: "PP-106",
    summary: "Account and accessibility",
    description: "Profile, caregiver access and accessibility improvements across the portal.",
    labels: ["account", "a11y"],
  },
];

const story = (
  key: string,
  epicKey: string,
  summary: string,
  noun: string,
  slug: string,
  components: string[],
  labels: string[],
  status: Status,
  description: string,
): StorySpec => ({ key, epicKey, summary, description, noun, slug, components, labels, status });

const stories: StorySpec[] = [
  story("PP-107", "PP-101", "Refill request form", "refill request form", "refill-request-form",
    ["Web", "API", "Notifications"], ["refills"], "Done",
    "As a patient, I want to request a refill from my prescription list so that I don't have to call the pharmacy."),
  story("PP-108", "PP-101", "Refill status timeline", "refill status timeline", "refill-status-timeline",
    ["Notifications", "Web", "API"], ["refills"], "Done",
    "As a patient, I want to see where my refill is (received, filling, ready) so that I know when to pick it up."),
  story("PP-109", "PP-101", "Block refills with no remaining authorizations", "refill authorization check", "refill-auth-check",
    ["API", "Notifications"], ["refills", "validation"], "Done",
    "As a pharmacist, I want refill requests without remaining authorizations rejected with a clear message."),
  story("PP-110", "PP-101", "Refill FAQ copy review", "refill FAQ copy", "refill-faq-copy",
    ["Web"], ["refills", "content"], "Done",
    "As a patient, I want the refill FAQ to use plain language. Copy was updated in the CMS by the content team."),
  story("PP-111", "PP-102", "Refill reminder banner", "refill reminder banner", "refill-reminder-banner",
    ["Notifications", "Web"], ["reminders"], "Done",
    "As a patient, I want a banner on the dashboard when a prescription is due for refill within 7 days."),
  story("PP-112", "PP-102", "SMS reminder channel", "SMS reminders", "sms-reminders",
    ["Notifications", "API"], ["reminders", "sms"], "Done",
    "As a patient, I want to receive refill reminders by SMS so that I see them even when I'm not online."),
  story("PP-113", "PP-102", "Reminder preferences page", "reminder preferences", "reminder-preferences",
    ["Notifications", "Web", "API"], ["reminders", "settings"], "Done",
    "As a patient, I want to choose reminder channels and quiet hours so that reminders don't bother me at night."),
  story("PP-114", "PP-102", "Push notifications for the mobile web app", "push reminders", "push-reminders",
    ["Notifications"], ["reminders", "push"], "To Do",
    "As a patient, I want push notifications on my phone's home-screen app for refill reminders."),
  story("PP-115", "PP-103", "Store search by postcode", "store search by postcode", "store-search-postcode",
    ["Web", "API"], ["locator", "search"], "Done",
    "As a patient, I want to search pharmacies by postcode so that I find one close to home."),
  story("PP-116", "PP-103", "Store opening hours and holidays", "store opening hours", "store-opening-hours",
    ["API", "Web"], ["locator"], "Done",
    "As a patient, I want to see a store's opening hours, including holiday hours, before I go."),
  story("PP-117", "PP-103", "Filter stores by service", "store service filters", "store-service-filters",
    ["Web", "API"], ["locator", "search"], "Done",
    "As a patient, I want to filter stores by services such as vaccinations or 24h pharmacy."),
  story("PP-118", "PP-103", "Store locator usability study", "locator usability study", "locator-usability-study",
    ["Web"], ["locator", "research"], "Done",
    "As a product team, we want five usability sessions on the locator. Findings recorded in the research wiki."),
  story("PP-119", "PP-104", "Upload insurance card photo", "insurance card upload", "insurance-card-upload",
    ["Web", "API"], ["insurance", "upload"], "Done",
    "As a patient, I want to upload a photo of my insurance card so that I don't type the member number."),
  story("PP-120", "PP-104", "Validate member number format", "member number validation", "member-number-validation",
    ["API"], ["insurance", "validation"], "Done",
    "As a pharmacist, I want member numbers validated per insurer format so that claims are not rejected."),
  story("PP-121", "PP-104", "Show estimated copay at checkout", "copay estimate", "copay-estimate",
    ["Web", "API"], ["insurance", "checkout"], "Done",
    "As a patient, I want to see the estimated copay before I confirm the order."),
  story("PP-122", "PP-104", "Secondary insurance support", "secondary insurance", "secondary-insurance",
    ["API", "Web"], ["insurance"], "In Review",
    "As a patient with two plans, I want to add a secondary insurance card so that coordination of benefits applies."),
  story("PP-123", "PP-105", "Order status page", "order status page", "order-status-page",
    ["Web", "Notifications", "API"], ["orders"], "Done",
    "As a patient, I want an order page showing each step from 'received' to 'delivered'."),
  story("PP-124", "PP-105", "Delivery status e-mails", "delivery status e-mails", "delivery-status-emails",
    ["Notifications", "API"], ["orders", "email"], "Done",
    "As a patient, I want an e-mail when my order ships and when it is delivered."),
  story("PP-125", "PP-105", "Courier tracking webhook", "courier tracking webhook", "courier-webhook",
    ["Notifications", "API"], ["orders", "integration"], "In Progress",
    "As the platform, we want to receive courier webhooks so that order status updates without polling."),
  story("PP-126", "PP-105", "Reschedule delivery window", "delivery rescheduling", "delivery-reschedule",
    ["Web", "API"], ["orders", "delivery"], "To Do",
    "As a patient, I want to change the delivery window after ordering."),
  story("PP-127", "PP-106", "Caregiver access to a family member's account", "caregiver access", "caregiver-access",
    ["API", "Notifications", "Web"], ["account", "permissions"], "Done",
    "As a caregiver, I want delegated access to a family member's prescriptions with their consent."),
  story("PP-128", "PP-106", "Keyboard navigation for the prescription list", "keyboard navigation", "keyboard-navigation",
    ["Web"], ["a11y"], "In Progress",
    "As a keyboard user, I want to reach every action on the prescription list without a mouse."),
  story("PP-129", "PP-106", "Accessibility audit sign-off", "a11y audit sign-off", "a11y-audit-signoff",
    ["Web"], ["a11y", "compliance"], "Done",
    "As a product team, we want the external accessibility audit signed off. Sign-off document attached to the issue."),
  story("PP-130", "PP-106", "High-contrast theme", "high-contrast theme", "high-contrast-theme",
    ["Web"], ["a11y", "theme"], "To Do",
    "As a low-vision patient, I want a high-contrast theme that I can switch on from my profile."),
];

// ---------------------------------------------------------------------------
// Phrase pools
// ---------------------------------------------------------------------------

const PR_PHRASES: Record<RepoName, string[]> = {
  "portal-web": ["Add UI for", "Build page for", "Polish styles of", "Wire up", "Add form validation to"],
  "portal-api": ["Add endpoint for", "Persist", "Add validation for", "Expose API for", "Add migration for"],
  "notifications-service": ["Add job for", "Send templates for", "Schedule", "Add delivery retries for", "Add channel for"],
};

const COMMIT_PHRASES = [
  "add", "implement", "add tests for", "refactor", "handle empty state in", "fix edge case in",
  "add logging to", "update docs for", "clean up", "rename fields in",
];

const UNKEYED_PR_COMMIT_MESSAGES = ["address review comments", "fix lint", "fix failing test", "update snapshot"];

const CHORES: Record<RepoName, { title: string; branch: string; commits: string[] }[]> = {
  "portal-web": [
    { title: "Bump frontend dependencies", branch: "chore/bump-frontend-deps", commits: ["bump react-router and vitest", "regenerate lockfile"] },
    { title: "Fix flaky checkout e2e test", branch: "fix/flaky-checkout-e2e", commits: ["wait for spinner before asserting", "raise e2e timeout on CI"] },
  ],
  "portal-api": [
    { title: "Upgrade Node runtime in CI", branch: "chore/ci-node-upgrade", commits: ["use node 20 in pipeline", "update engines field"] },
    { title: "Tidy lint configuration", branch: "chore/tidy-lint", commits: ["enable no-floating-promises", "fix new lint errors"] },
  ],
  "notifications-service": [
    { title: "Speed up test suite", branch: "chore/faster-tests", commits: ["run unit tests in parallel", "share test fixtures"] },
    { title: "Document retry settings", branch: "docs/retry-settings", commits: ["describe retry env vars in README"] },
  ],
};

// ---------------------------------------------------------------------------
// Pull request and commit generation
// ---------------------------------------------------------------------------

interface Commit {
  sha: string;
  repo: RepoName;
  author: string;
  date: string;
  message: string;
  branch: string;
}

interface PullRequest {
  number: number;
  repo: RepoName;
  title: string;
  author: string;
  reviewers: string[];
  state: "merged" | "open";
  createdAt: string;
  mergedAt: string | null;
  branch: string;
  commits: string[];
}

interface Slot {
  repo: RepoName;
  story: StorySpec;
  createdMs: number;
  mergedMs: number | null;
}

const storyByKey = new Map(stories.map((s) => [s.key, s]));
const keylessKeys = new Set<string>(GAPS.doneWithoutCode);
for (const key of GAPS.doneWithoutCode) {
  if (storyByKey.get(key)?.status !== "Done") fail(`gap issue ${key} must be a Done story`);
}

// Stories that get code: Done (minus the gap ones), In Review, In Progress.
const doneWithCode = stories.filter((s) => s.status === "Done" && !keylessKeys.has(s.key));
const openWork = stories.filter((s) => s.status === "In Review" || s.status === "In Progress");

// Each story is owned by someone from the team of its first component.
const storyAssignee = new Map(
  stories.map((s) => [s.key, pick(teamMembers(REPO_TEAM[COMPONENT_REPO[s.components[0]]])).handle]),
);

const slots: Slot[] = [];
const storyStartDay = new Map<string, number>();

// Done stories start spread evenly over days 8..270; each gets 3-4 merged PRs.
doneWithCode.forEach((s, i) => {
  const start = 8 + Math.round((i * 262) / (doneWithCode.length - 1)) + int(0, 4);
  storyStartDay.set(s.key, start);
  const prCount = 3 + (rand() < 0.8 ? 1 : 0);
  let day = start;
  for (let k = 0; k < prCount; k++) {
    const repo = COMPONENT_REPO[s.components[k % s.components.length]];
    const createdMs = workTime(day);
    const mergedMs = createdMs + int(1, 5) * DAY + int(1, 6) * HOUR;
    slots.push({ repo, story: s, createdMs, mergedMs });
    day += int(2, 6);
  }
});

// Open work starts late in the year; one open PR each.
openWork.forEach((s, i) => {
  const start = 340 + i * 7 + int(0, 3);
  storyStartDay.set(s.key, start);
  slots.push({ repo: COMPONENT_REPO[s.components[0]], story: s, createdMs: workTime(start), mergedMs: null });
});

// Number PRs per repo in creation order.
slots.sort((a, b) => cmp(a.createdMs, b.createdMs) || cmp(REPO_NAMES.indexOf(a.repo), REPO_NAMES.indexOf(b.repo)));
const nextNumber: Record<RepoName, number> = { ...PR_NUMBER_BASE };

const commits: Commit[] = [];
const pullRequests: PullRequest[] = [];
const prPhraseIndex = new Map<string, number>();
const choreIndex: Record<RepoName, number> = { "portal-web": 0, "portal-api": 0, "notifications-service": 0 };

function chooseAuthor(repo: RepoName, s: StorySpec): string {
  const team = teamMembers(REPO_TEAM[repo]);
  const assignee = storyAssignee.get(s.key)!;
  return team.some((p) => p.handle === assignee) && rand() < 0.7 ? assignee : pick(team).handle;
}

function chooseReviewers(repo: RepoName, author: string): string[] {
  const pool = teamMembers(REPO_TEAM[repo]).filter((p) => p.handle !== author);
  const others = people.filter((p) => p.team !== "Product" && p.team !== REPO_TEAM[repo]);
  const first = pick(pool).handle;
  if (rand() < 0.5) return [first];
  const second = pick(others).handle;
  return [first, second];
}

for (const slot of slots) {
  const { repo, story: s } = slot;
  const number = nextNumber[repo]++;
  const keyless = GAPS.keylessPullRequests.some((g) => sameRef(g, repo, number));
  if (keyless && slot.mergedMs === null) fail(`keyless gap PR ${repo}#${number} must be merged`);

  const author = chooseAuthor(repo, s);
  const reviewers = chooseReviewers(repo, author);

  let title: string;
  let branch: string;
  let messages: string[];
  if (keyless) {
    const chore = CHORES[repo][choreIndex[repo]++] ?? fail(`not enough chores for ${repo}`);
    title = chore.title;
    branch = chore.branch;
    messages = chore.commits;
  } else {
    // Rotate phrases so two PRs of one story in one repo never share a title.
    const phraseKey = `${s.key}|${repo}`;
    const phraseIndex = (prPhraseIndex.get(phraseKey) ?? int(0, PR_PHRASES[repo].length - 1)) % PR_PHRASES[repo].length;
    prPhraseIndex.set(phraseKey, phraseIndex + 1);
    title = `${s.key}: ${PR_PHRASES[repo][phraseIndex]} ${s.noun}`;
    branch = `feature/${s.key}-${s.slug}`;
    const count = slot.mergedMs === null ? int(1, 2) : int(2, 4);
    messages = [];
    for (let c = 0; c < count; c++) {
      messages.push(c > 0 && rand() < 0.2 ? pick(UNKEYED_PR_COMMIT_MESSAGES) : `${s.key}: ${pick(COMMIT_PHRASES)} ${s.noun}`);
    }
  }

  // Commits: first one up to a day before the PR opens, the rest before merge (or before "now" for open PRs).
  const endMs = slot.mergedMs !== null ? slot.mergedMs - HOUR : slot.createdMs + 3 * DAY;
  const beginMs = slot.createdMs - int(2, 20) * HOUR;
  const step = (endMs - beginMs) / messages.length;
  const shas: string[] = [];
  messages.forEach((message, c) => {
    const dateMs = Math.floor((beginMs + c * step + rand() * step * 0.8) / 60000) * 60000;
    const commit: Commit = { sha: sha(), repo, author: c > 0 && rand() < 0.15 ? reviewers[0] : author, date: iso(dateMs), message, branch };
    commits.push(commit);
    shas.push(commit.sha);
  });

  pullRequests.push({
    number,
    repo,
    title,
    author,
    reviewers,
    state: slot.mergedMs === null ? "open" : "merged",
    createdAt: iso(slot.createdMs),
    mergedAt: slot.mergedMs === null ? null : iso(slot.mergedMs),
    branch,
    commits: shas,
  });
}

for (const g of GAPS.keylessPullRequests) {
  if (!pullRequests.some((p) => sameRef(p, g.repo, g.number))) fail(`keyless gap PR ${g.repo}#${g.number} was not generated`);
}

// ---------------------------------------------------------------------------
// Releases
// ---------------------------------------------------------------------------

interface Release {
  repo: RepoName;
  tag: string;
  date: string;
  pullRequests: number[];
  notes: string;
}

const releases: Release[] = [];
for (const repo of REPO_NAMES) {
  for (const g of GAPS.mergedNotReleased) {
    if (g.repo !== repo) continue;
    const pr = pullRequests.find((p) => sameRef(p, g.repo, g.number));
    if (!pr || pr.state !== "merged") fail(`unreleased gap PR ${g.repo}#${g.number} must exist and be merged`);
    if (GAPS.keylessPullRequests.some((k) => sameRef(k, g.repo, g.number))) fail(`gap PR ${g.repo}#${g.number} is in two gap lists`);
  }

  const toRelease = pullRequests
    .filter((p) => p.repo === repo && p.mergedAt !== null)
    .filter((p) => !GAPS.mergedNotReleased.some((g) => sameRef(g, repo, p.number)));

  toRelease.sort((x, y) => cmp(x.mergedAt!, y.mergedAt!) || cmp(x.number, y.number));
  if (toRelease.length < RELEASES_PER_REPO) fail(`${repo} has too few merged PRs for ${RELEASES_PER_REPO} releases`);

  let [major, minor, patch] = [1, 0, 0];
  for (let i = 0; i < RELEASES_PER_REPO; i++) {
    if (i > 0) {
      if (i === 6 && repo === "portal-api") [major, minor, patch] = [major + 1, 0, 0];
      else if (rand() < 0.3) patch += 1;
      else [minor, patch] = [minor + 1, 0];
    }
    const from = Math.round((i * toRelease.length) / RELEASES_PER_REPO);
    const to = Math.round(((i + 1) * toRelease.length) / RELEASES_PER_REPO);
    const included = toRelease.slice(from, to);
    const lastMergeMs = Date.parse(included[included.length - 1].mergedAt!);
    const nextMergeMs = to < toRelease.length ? Date.parse(toRelease[to].mergedAt!) : Infinity;
    // Tag a few hours to a day after the last merge, on the hour, always before the next merge.
    const dateMs = Math.min(
      Math.ceil((lastMergeMs + int(4, 30) * HOUR) / HOUR) * HOUR,
      Math.floor((nextMergeMs - HOUR) / HOUR) * HOUR,
    );
    if (dateMs <= lastMergeMs + HOUR) fail(`no room for release ${i} of ${repo}`);

    const tag = `v${major}.${minor}.${patch}`;
    const titles = included.map((p) => p.title.replace(/^PP-\d+: /, ""));
    const head = titles.slice(0, 2).join("; ");
    const notes = titles.length > 2 ? `${head}; and ${titles.length - 2} more change(s).` : `${head}.`;
    releases.push({
      repo,
      tag,
      date: iso(dateMs),
      pullRequests: included.map((p) => p.number).sort(cmp),
      notes,
    });

    // The release commit on main, half an hour before the tag.
    const releaser = pick(teamMembers(REPO_TEAM[repo])).handle;
    commits.push({ sha: sha(), repo, author: releaser, date: iso(dateMs - 30 * 60 * 1000), message: `chore(release): ${tag}`, branch: "main" });
  }
}

// ---------------------------------------------------------------------------
// Jira issues (dates derived from the code activity)
// ---------------------------------------------------------------------------

interface JiraIssue {
  key: string;
  type: "Epic" | "Story";
  summary: string;
  description: string;
  status: Status;
  assignee: string | null;
  reporter: string;
  epicKey: string | null;
  labels: string[];
  components: string[];
  created: string;
  resolved: string | null;
}

const keyNum = (key: string) => Number(key.slice(3));
const reporters = teamMembers("Product").map((p) => p.handle);

const storyIssues: JiraIssue[] = stories.map((s) => {
  const relatedPrs = pullRequests.filter((p) => p.branch.startsWith(`feature/${s.key}-`));
  const startDay = storyStartDay.get(s.key) ?? 60 + (keyNum(s.key) - 107) * 11;
  const createdMs = workTime(Math.max(startDay - int(4, 20), -25));
  let resolvedMs: number | null = null;
  if (RESOLVED_STATUSES.includes(s.status)) {
    const lastMerge = relatedPrs.reduce((m, p) => Math.max(m, p.mergedAt ? Date.parse(p.mergedAt) : 0), 0);
    resolvedMs = lastMerge > 0 ? lastMerge + int(1, 3) * DAY : createdMs + int(5, 15) * DAY;
  }
  const assignee = s.status === "To Do" ? null : storyAssignee.get(s.key)!;
  return {
    key: s.key,
    type: "Story",
    summary: s.summary,
    description: s.description,
    status: s.status,
    assignee,
    reporter: pick(reporters),
    epicKey: s.epicKey,
    labels: s.labels,
    components: s.components,
    created: iso(createdMs),
    resolved: resolvedMs === null ? null : iso(resolvedMs),
  };
});

const epicIssues: JiraIssue[] = epics.map((e) => {
  const children = storyIssues.filter((s) => s.epicKey === e.key);
  const createdMs = Math.min(...children.map((c) => Date.parse(c.created))) - int(3, 10) * DAY;
  const allDone = children.every((c) => c.status === "Done");
  const resolvedMs = allDone ? Math.max(...children.map((c) => Date.parse(c.resolved!))) + 2 * DAY : null;
  const components = [...new Set(children.flatMap((c) => c.components))].sort(cmp);
  return {
    key: e.key,
    type: "Epic",
    summary: e.summary,
    description: e.description,
    status: allDone ? "Done" : "In Progress",
    assignee: pick(reporters),
    reporter: pick(reporters),
    epicKey: null,
    labels: e.labels,
    components,
    created: iso(createdMs),
    resolved: resolvedMs === null ? null : iso(resolvedMs),
  };
});

const jira = [...epicIssues, ...storyIssues].sort((a, b) => cmp(keyNum(a.key), keyNum(b.key)));

// ---------------------------------------------------------------------------
// Output
// ---------------------------------------------------------------------------

commits.sort((a, b) => cmp(a.date, b.date) || cmp(a.sha, b.sha));
pullRequests.sort((a, b) => cmp(REPO_NAMES.indexOf(a.repo), REPO_NAMES.indexOf(b.repo)) || cmp(a.number, b.number));

const outDir = join(dirname(fileURLToPath(import.meta.url)), "..", "data");
mkdirSync(outDir, { recursive: true });
const write = (file: string, value: unknown) => writeFileSync(join(outDir, file), JSON.stringify(value, null, 2) + "\n");

write("people.json", people);
write("repos.json", repos);
write("jira.json", jira);
write("commits.json", commits);
write("pull_requests.json", pullRequests);
write("releases.json", releases);

console.log(
  `generate-data: ${people.length} people, ${repos.length} repos, ${jira.length} Jira issues, ` +
    `${commits.length} commits, ${pullRequests.length} PRs, ${releases.length} releases -> data/`,
);
