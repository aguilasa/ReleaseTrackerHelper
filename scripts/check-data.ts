/**
 * Validates data/*.json: counts, cross-references, date coherence and the
 * intentional traceability gaps declared in generate-data.ts (GAPS).
 * Prints every violation and exits with code 1 if there is any.
 *
 * Importing generate-data.ts would regenerate the files, so the gap lists are
 * read from the README instead and compared with what the data really shows.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const load = <T>(file: string): T => JSON.parse(readFileSync(join(root, "data", file), "utf8")) as T;

interface Person { handle: string; name: string; team: string; role: string }
interface Repo { name: string }
interface Issue {
  key: string; type: string; summary: string; description: string; status: string;
  assignee: string | null; reporter: string; epicKey: string | null; labels: string[];
  components: string[]; created: string; resolved: string | null;
}
interface Commit { sha: string; repo: string; author: string; date: string; message: string; branch: string }
interface PullRequest {
  number: number; repo: string; title: string; author: string; reviewers: string[]; state: string;
  createdAt: string; mergedAt: string | null; branch: string; commits: string[];
}
interface Release { repo: string; tag: string; date: string; pullRequests: number[]; notes: string }

const people = load<Person[]>("people.json");
const repos = load<Repo[]>("repos.json");
const jira = load<Issue[]>("jira.json");
const commits = load<Commit[]>("commits.json");
const prs = load<PullRequest[]>("pull_requests.json");
const releases = load<Release[]>("releases.json");

const errors: string[] = [];
const check = (ok: boolean, message: string) => {
  if (!ok) errors.push(message);
};
const t = (iso: string) => Date.parse(iso);
const ISO_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
const KEY = /PP-\d+/g;
const keysIn = (text: string) => text.match(KEY) ?? [];
const prId = (p: { repo: string; number: number }) => `${p.repo}#${p.number}`;

// --- counts --------------------------------------------------------------
const within = (n: number, min: number, max: number, what: string) => check(n >= min && n <= max, `${what}: ${n} not in [${min}, ${max}]`);
within(people.length, 8, 12, "people");
check(repos.length === 3, `repos: expected 3, got ${repos.length}`);
check(
  repos.map((r) => r.name).join(",") === "portal-web,portal-api,notifications-service",
  `repos: unexpected names ${repos.map((r) => r.name).join(",")}`,
);
within(jira.length, 25, 35, "jira issues");
within(commits.length, 170, 230, "commits");
within(prs.length, 50, 70, "pull requests");
for (const r of repos) within(releases.filter((x) => x.repo === r.name).length, 8, 12, `releases of ${r.name}`);
const commitDates = commits.map((c) => t(c.date)).sort((a, b) => a - b);
const spanDays = (commitDates[commitDates.length - 1] - commitDates[0]) / 86400000;
within(Math.round(spanDays), 330, 400, "commit span in days");

// --- dates are UTC ISO-8601 ----------------------------------------------
const dates: [string, string | null][] = [
  ...jira.flatMap((i) => [[`${i.key}.created`, i.created], [`${i.key}.resolved`, i.resolved]] as [string, string | null][]),
  ...commits.map((c) => [`commit ${c.sha}.date`, c.date] as [string, string]),
  ...prs.flatMap((p) => [[`${prId(p)}.createdAt`, p.createdAt], [`${prId(p)}.mergedAt`, p.mergedAt]] as [string, string | null][]),
  ...releases.map((r) => [`${r.repo}@${r.tag}.date`, r.date] as [string, string]),
];
for (const [where, value] of dates) if (value !== null) check(ISO_UTC.test(value), `${where} is not a UTC ISO-8601 string: ${value}`);

// --- people and repos referenced exist -----------------------------------
const handles = new Set(people.map((p) => p.handle));
check(handles.size === people.length, "people: duplicate handle");
const repoNames = new Set(repos.map((r) => r.name));
const person = (h: string | null, where: string) => h === null || check(handles.has(h), `${where}: unknown person ${h}`);
for (const i of jira) { person(i.assignee, `${i.key}.assignee`); person(i.reporter, `${i.key}.reporter`); }
for (const c of commits) { person(c.author, `commit ${c.sha}.author`); check(repoNames.has(c.repo), `commit ${c.sha}: unknown repo ${c.repo}`); }
for (const p of prs) {
  person(p.author, `${prId(p)}.author`);
  p.reviewers.forEach((r) => person(r, `${prId(p)}.reviewers`));
  check(!p.reviewers.includes(p.author), `${prId(p)}: author is also a reviewer`);
  check(p.reviewers.length > 0, `${prId(p)}: no reviewers`);
  check(repoNames.has(p.repo), `${prId(p)}: unknown repo ${p.repo}`);
}
for (const r of releases) check(repoNames.has(r.repo), `release ${r.tag}: unknown repo ${r.repo}`);

// --- Jira --------------------------------------------------------------
const issueByKey = new Map(jira.map((i) => [i.key, i]));
check(issueByKey.size === jira.length, "jira: duplicate key");
check(jira.every((i, n) => i.key === `PP-${101 + n}`), "jira: keys are not PP-101 onward without holes");
for (const i of jira) {
  if (i.type === "Story") {
    check(i.epicKey !== null && issueByKey.get(i.epicKey)?.type === "Epic", `${i.key}: epicKey ${i.epicKey} is not an existing epic`);
  } else {
    check(i.type === "Epic" && i.epicKey === null, `${i.key}: unexpected type/epicKey`);
  }
  check((i.status === "Done") === (i.resolved !== null), `${i.key}: resolved must be set exactly when status is Done`);
  if (i.resolved !== null) check(t(i.created) <= t(i.resolved), `${i.key}: created after resolved`);
}
check(jira.some((i) => i.type === "Epic") && jira.some((i) => i.type === "Story"), "jira: needs both epics and stories");

// --- commits and PRs -------------------------------------------------------
const commitBySha = new Map(commits.map((c) => [c.sha, c]));
check(commitBySha.size === commits.length, "commits: duplicate sha");
for (const c of commits) for (const k of keysIn(c.message)) check(issueByKey.has(k), `commit ${c.sha}: unknown Jira key ${k}`);
const keyedCommits = commits.filter((c) => /^PP-\d+: /.test(c.message)).length;
check(keyedCommits > commits.length / 2, `commits: only ${keyedCommits}/${commits.length} start with a Jira key`);
check(keyedCommits < commits.length, "commits: every commit has a key, expected a minority without");

const seenPr = new Set<string>();
const shaOwner = new Map<string, string>();
for (const p of prs) {
  check(!seenPr.has(prId(p)), `${prId(p)}: duplicate PR number in repo`);
  seenPr.add(prId(p));
  for (const k of [...keysIn(p.title), ...keysIn(p.branch)]) check(issueByKey.has(k), `${prId(p)}: unknown Jira key ${k}`);
  check((p.state === "merged") === (p.mergedAt !== null), `${prId(p)}: state/mergedAt mismatch`);
  check(p.commits.length > 0, `${prId(p)}: no commits`);
  if (p.mergedAt !== null) check(t(p.createdAt) <= t(p.mergedAt), `${prId(p)}: createdAt after mergedAt`);
  for (const s of p.commits) {
    const c = commitBySha.get(s);
    check(c !== undefined, `${prId(p)}: commit ${s} not in commits.json`);
    if (!c) continue;
    check(c.repo === p.repo, `${prId(p)}: commit ${s} belongs to ${c.repo}`);
    check(c.branch === p.branch, `${prId(p)}: commit ${s} is on branch ${c.branch}`);
    if (p.mergedAt !== null) check(t(c.date) < t(p.mergedAt), `${prId(p)}: commit ${s} dated after mergedAt`);
    check(!shaOwner.has(s), `commit ${s} belongs to two PRs`);
    shaOwner.set(s, prId(p));
  }
}

// --- releases ------------------------------------------------------------
const prById = new Map(prs.map((p) => [prId(p), p]));
const releasedIn = new Map<string, string[]>();
const semver = (tag: string) => tag.replace(/^v/, "").split(".").map(Number);
const semverLess = (a: string, b: string) => {
  const [x, y] = [semver(a), semver(b)];
  for (let n = 0; n < 3; n++) if (x[n] !== y[n]) return x[n] < y[n];
  return false;
};
for (const repo of repoNames) {
  const list = releases.filter((r) => r.repo === repo);
  list.forEach((r, n) => {
    check(/^v\d+\.\d+\.\d+$/.test(r.tag), `${repo}@${r.tag}: not a semver tag`);
    check(r.pullRequests.length > 0, `${repo}@${r.tag}: no PRs`);
    check(r.notes.length > 0, `${repo}@${r.tag}: no notes`);
    if (n > 0) {
      check(semverLess(list[n - 1].tag, r.tag), `${repo}: ${list[n - 1].tag} -> ${r.tag} is not increasing`);
      check(t(list[n - 1].date) < t(r.date), `${repo}: ${r.tag} is not dated after ${list[n - 1].tag}`);
    }
    for (const number of r.pullRequests) {
      const id = `${repo}#${number}`;
      const p = prById.get(id);
      check(p !== undefined, `${repo}@${r.tag}: PR ${id} not in pull_requests.json`);
      if (!p) continue;
      check(p.mergedAt !== null, `${repo}@${r.tag}: PR ${id} is not merged`);
      if (p.mergedAt !== null) check(t(p.mergedAt) < t(r.date), `${repo}@${r.tag}: PR ${id} merged after the release`);
      releasedIn.set(id, [...(releasedIn.get(id) ?? []), r.tag]);
    }
  });
}
for (const [id, tags] of releasedIn) check(tags.length === 1, `${id} appears in ${tags.length} releases: ${tags.join(", ")}`);

// --- intentional gaps, computed from the data ------------------------------
const referenced = new Set<string>();
for (const c of commits) keysIn(c.message).forEach((k) => referenced.add(k));
for (const p of prs) [...keysIn(p.title), ...keysIn(p.branch)].forEach((k) => referenced.add(k));
const doneWithoutCode = jira.filter((i) => i.status === "Done" && i.type === "Story" && !referenced.has(i.key)).map((i) => i.key);
const unreleased = prs.filter((p) => p.mergedAt !== null && !releasedIn.has(prId(p))).map(prId);
const keyless = prs
  .filter((p) => keysIn(p.title).length === 0 && keysIn(p.branch).length === 0)
  .filter((p) => p.commits.every((s) => keysIn(commitBySha.get(s)?.message ?? "").length === 0))
  .map(prId);
// Epics are never referenced from code by design; a Done epic is not a gap.
const doneEpicsUnreferenced = jira.filter((i) => i.type === "Epic" && i.status === "Done" && !referenced.has(i.key)).map((i) => i.key);

check(doneWithoutCode.length === 3, `gap (b): expected 3 Done stories without code, got ${doneWithoutCode.join(", ")}`);
check(unreleased.length === 2, `gap (c): expected 2 merged-but-unreleased PRs, got ${unreleased.join(", ")}`);
check(keyless.length >= 5 && keyless.length <= 7, `gap (a): expected 5-7 PRs without a key, got ${keyless.length}`);

// The README must list exactly the same gaps.
const readme = readFileSync(join(root, "README.md"), "utf8");
const section = readme.slice(readme.indexOf("## Mock data"));
const readmeList = (heading: string) => {
  const start = section.indexOf(heading);
  if (start < 0) return [];
  const block = section.slice(start + heading.length).split("\n\n")[1] ?? "";
  return [...block.matchAll(/`([^`]+)`/g)].map((m) => m[1]).sort();
};
const same = (a: string[], b: string[]) => [...a].sort().join(",") === [...b].sort().join(",");
const readmeKeyless = readmeList("PRs with no Jira key").map((x) => x.replace(" #", "#"));
const readmeDone = readmeList("Done issues with no code");
const readmeUnreleased = readmeList("Merged PRs missing from every release").map((x) => x.replace(" #", "#"));
check(same(readmeKeyless, keyless), `README keyless PRs ${readmeKeyless.join(", ")} != data ${keyless.join(", ")}`);
check(same(readmeDone, doneWithoutCode), `README Done-without-code ${readmeDone.join(", ")} != data ${doneWithoutCode.join(", ")}`);
check(same(readmeUnreleased, unreleased), `README unreleased PRs ${readmeUnreleased.join(", ")} != data ${unreleased.join(", ")}`);

// --- result ----------------------------------------------------------------
console.log(
  `check-data: ${people.length} people, ${repos.length} repos, ${jira.length} issues, ${commits.length} commits ` +
    `(${Math.round(spanDays)} days), ${prs.length} PRs, ${releases.length} releases`,
);
console.log(`  gap (a) PRs with no Jira key:        ${keyless.join(", ")}`);
console.log(`  gap (b) Done stories with no code:   ${doneWithoutCode.join(", ")}`);
console.log(`  gap (c) merged PRs in no release:    ${unreleased.join(", ")}`);
if (doneEpicsUnreferenced.length) console.log(`  (info) Done epics, never referenced by design: ${doneEpicsUnreferenced.join(", ")}`);
if (errors.length > 0) {
  console.error(`\n${errors.length} problem(s):`);
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}
console.log("check-data: OK, zero violations");
