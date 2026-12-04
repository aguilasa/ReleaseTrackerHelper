/** Build-time data: the JSON files are bundled by Vite, there is no runtime fetch. */
import featuresJson from "../data/features.json";
import gapsJson from "../data/gaps.json";
import releasesJson from "../data/releases.json";
import peopleJson from "../data/people.json";
import type { Feature, GapsReport, Person, Release } from "./lib/types";
import { buildTimeline } from "./lib/releases";

export const features: Feature[] = (featuresJson as { epics: { features: Feature[] }[] }).epics.flatMap(
  (e) => e.features,
);
export const gaps: GapsReport = gapsJson as GapsReport;
export const releases: Release[] = releasesJson as Release[];

const people = new Map((peopleJson as Person[]).map((p) => [p.handle, p.name]));
export const personName = (handle: string): string | undefined => people.get(handle);

const byKey = new Map(features.map((f) => [f.key, f]));
export const featureByKey = (key: string): Feature | undefined => byKey.get(key.toUpperCase());

export const timeline = buildTimeline(releases, features);
