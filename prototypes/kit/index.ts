/**
 * The science kit: the only door between a prototype and the qualified application code.
 * Prototypes import from "@kit" and nothing else from the repository.
 */
export type {
  ArtifactBundle,
  DataRequest,
  Estimate,
  LocalContextArtifact,
  LocalContextRecord,
  Scenario,
  ScenarioResult
} from "@diagnostic-odyssey/contracts";
export * from "./figure.ts";
export * from "./evidence.ts";
export * from "./scenario.ts";
export * from "./workspace.ts";
export * from "./brief.ts";
export * from "./marks.ts";
export { classify, indicatorValues, quantileBreaks } from "../../apps/web/src/data/countyCandidate.ts";
export type { CountyCandidate, CountyIndicator, CountyRecord, CountyValue } from "../../apps/web/src/data/countyCandidate.ts";
