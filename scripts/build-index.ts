/**
 * Builds data/features.json and data/gaps.json from the six mock data files
 * and merges the hand-written overviews from data/overviews.json.
 *
 * Deterministic: no clock, locale, time zone, network or env vars; dates are
 * copied from the data as UTC ISO strings and every list has a stable order.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildFeatures, detectGaps, groupByEpic, validateOverviews, type Dataset } from "./lib/linking.ts";

const dataDir = join(dirname(fileURLToPath(import.meta.url)), "..", "data");
const read = <T>(file: string): T => JSON.parse(readFileSync(join(dataDir, file), "utf8")) as T;
const write = (file: string, value: unknown) => writeFileSync(join(dataDir, file), JSON.stringify(value, null, 2) + "\n");

const data: Dataset = {
  people: read("people.json"),
  repos: read("repos.json"),
  jira: read("jira.json"),
  commits: read("commits.json"),
  pullRequests: read("pull_requests.json"),
  releases: read("releases.json"),
};
const overviews = read<Record<string, unknown>>("overviews.json");

const featureKeys = data.jira.filter((i) => i.type === "Story").map((i) => i.key);
const problems = validateOverviews(featureKeys, overviews);
if (problems.length > 0) {
  console.error(`build-index: data/overviews.json has ${problems.length} problem(s):`);
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}

const features = buildFeatures(data, overviews as Record<string, string>);
const gaps = detectGaps(data);

write("features.json", { epics: groupByEpic(features, data.jira) });
write("gaps.json", gaps);

const shipped = features.filter((f) => f.shippedIn !== null).length;
console.log(
  `build-index: ${features.length} features (${shipped} shipped), ${gaps.counts.total} gaps, ${gaps.counts.info} info -> data/features.json, data/gaps.json`,
);
