import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { calculateScenario } from "@diagnostic-odyssey/scenario-engine";
import { createSensitivityDataRequest } from "../src/data/dataRequestTemplates.ts";
import {
  FLAG_EXPORT_STATEMENT,
  FLAG_NOTE_LIMIT,
  FLAG_REASON_LABELS,
  MISSING_EVIDENCE_TARGET,
  availableFlagOutcomes,
  checkFlagDraft,
  createFlag,
  flagHasReadyRequest,
  flagReasonsFor,
  flagTargetForEstimate,
  flagTargetForLocalRecord,
  listPilotFlagTargets,
  resolveFlag,
  serializeFlags,
  suggestedFlagRoute,
  type FlagReason,
  type FlagTarget,
  type MismatchFlag
} from "../src/data/mismatchFlags.ts";
import { createNationalFindingDataRequest } from "../src/data/nationalFindingRequests.ts";
import { createPlanningScenarioDefaults } from "../src/data/planningScenarioDefaults.ts";
import { loadReviewedMepsArtifact } from "../src/data/reviewedArtifact.ts";
import { loadReviewedWvLocalContextArtifact } from "../src/data/reviewedLocalContext.ts";

const NOW = "2026-12-29T12:00:00Z";
const bundle = loadReviewedMepsArtifact();
const local = loadReviewedWvLocalContextArtifact();
const scenario = createPlanningScenarioDefaults();
const estimates = bundle.burden_domains.flatMap(domain => domain.measures);
const NONE = { scenario, requests: [] };

function pilotTarget(id: string): FlagTarget {
  const target = listPilotFlagTargets(scenario).find(item => item.id === id);
  assert.ok(target, id);
  return target;
}

function flagOn(target: FlagTarget, reason: FlagReason, note = ""): MismatchFlag {
  const flag = createFlag(target, reason, note, "session.flag.1", NOW);
  assert.ok(flag, `${target.id} ${reason}`);
  return flag;
}

test("every reason in issue #22 can be used somewhere, and each has a suggested route", () => {
  const kinds = ["national-estimate", "local-indicator", "pilot-assumption", "pilot-pathway", "missing-evidence"] as const;
  const offered = new Set(kinds.flatMap(kind => flagReasonsFor(kind)));
  assert.deepEqual([...offered].sort(), Object.keys(FLAG_REASON_LABELS).sort());
  assert.deepEqual(new Set([...offered].map(suggestedFlagRoute)), new Set(["data-request", "evidence-gap", "product-feedback"]));
  for (const kind of kinds) assert.equal(flagReasonsFor(kind).at(-1), "other", kind);
});

test("a flag records what was shown and where it came from", () => {
  for (const estimate of estimates) {
    const target = flagTargetForEstimate(estimate);
    assert.deepEqual([target.id, target.source, target.version], [estimate.estimate_id, estimate.source_ref, estimate.artifact_version]);
    assert.ok(target.shown, estimate.estimate_id);
  }
  for (const record of local.indicators) {
    const target = flagTargetForLocalRecord(record);
    assert.deepEqual([target.id, target.source], [record.indicator_id, record.source_ref]);
    assert.ok(target.version, record.indicator_id);
  }
  // Nothing unreleased is copied into a flag.
  const estimate = estimates[0];
  assert.ok(estimate);
  assert.equal(flagTargetForEstimate({ ...estimate, release_status: "candidate" } as unknown as typeof estimate).shown, null);
});

test("a draft needs a reason that fits, and a note where the reason says nothing by itself", () => {
  const capacity = pilotTarget("capacity");
  assert.equal(checkFlagDraft(capacity, null, "")?.field, "reason");
  assert.equal(checkFlagDraft(capacity, "stale-source", "")?.field, "reason", "not offered for an assumption");
  assert.equal(checkFlagDraft(capacity, "unrealistic-assumption", ""), null);
  assert.equal(checkFlagDraft(capacity, "other", "  ")?.field, "note");
  assert.equal(checkFlagDraft(MISSING_EVIDENCE_TARGET, "missing-population", "")?.field, "note");
  assert.equal(checkFlagDraft(capacity, "other", "x".repeat(FLAG_NOTE_LIMIT + 1))?.field, "note");
  assert.equal(createFlag(capacity, "other", "", "session.flag.1", NOW), null, "the store refuses what the form refuses");
});

test("notes with an obvious identifier are refused; ordinary planning notes are not", () => {
  const target = pilotTarget("capacity");
  for (const note of [
    "ask someone@example.org", "call 304-555-0100", "call (304) 555-0100", "123-45-6789",
    "record 84213377", "MRN on file", "seen on 03/14/2026", "seen on 2026-03-14"
  ]) assert.equal(checkFlagDraft(target, "other", note)?.field, "note", note);
  for (const note of [
    "Our clinic has 2 navigators, not 12.", "The 2024 list predates three closures.", "About 1,800,000 people live here.",
    "Waits run 6-9 months, 24/7 lines excluded.", "Reach of 45% is closer to 20%."
  ]) assert.equal(checkFlagDraft(target, "other", note), null, note);
});

test("guardrail: flagging and resolving never change evidence, the scenario or its result", () => {
  const before = JSON.stringify([bundle, local, scenario, calculateScenario(scenario)]);
  const targets = [...estimates.map(flagTargetForEstimate), ...local.indicators.map(flagTargetForLocalRecord), ...listPilotFlagTargets(scenario)];
  for (const target of targets) {
    for (const reason of flagReasonsFor(target.kind)) {
      const flag = flagOn(target, reason, "A short note.");
      for (const outcome of availableFlagOutcomes(flag, NONE)) assert.ok(resolveFlag(flag, outcome, NONE, NOW));
    }
  }
  assert.equal(JSON.stringify([bundle, local, scenario, calculateScenario(scenario)]), before);
});

test("the trace claims a change only when the session shows one", () => {
  const flag = flagOn(pilotTarget("capacity"), "unrealistic-assumption");
  assert.deepEqual(availableFlagOutcomes(flag, NONE), ["gap-recorded", "passed-on", "no-change"]);
  assert.equal(resolveFlag(flag, "assumption-changed", NONE, NOW), null);
  assert.equal(resolveFlag(flag, "request-created", NONE, NOW), null);

  const changed = { scenario: { ...scenario, capacity: 1200 }, requests: [] };
  assert.ok(availableFlagOutcomes(flag, changed).includes("assumption-changed"));
  assert.equal(
    resolveFlag(flag, "assumption-changed", changed, NOW)?.resolution?.what_changed,
    `Program capacity went from ${flag.target.shown} to 1,200 in the applied scenario. No reviewed figure changed.`
  );

  const request = createSensitivityDataRequest(scenario, "capacity");
  const resolved = resolveFlag(flag, "request-created", { scenario, requests: [request] }, NOW);
  assert.ok(resolved?.resolution?.what_changed.includes(request.target_question));
  assert.equal(resolved?.resolution?.resolved_at, NOW);
  assert.equal(flag.resolution, null, "resolving returns a new flag");
});

test("a data request counts only for the item it is about", () => {
  const finding = createNationalFindingDataRequest(bundle, "meps24-prior-approval-denied-delayed");
  assert.ok(finding);
  const facts = { scenario, requests: [finding, createSensitivityDataRequest(scenario, "reach")] };
  const outcomesFor = (target: FlagTarget) => availableFlagOutcomes(flagOn(target, "other", "A note."), facts);
  const estimate = (id: string) => {
    const found = estimates.find(item => item.estimate_id === id);
    assert.ok(found, id);
    return flagTargetForEstimate(found);
  };
  assert.ok(outcomesFor(estimate("meps24-prior-approval-denied-delayed")).includes("request-created"));
  assert.ok(!outcomesFor(estimate("meps24-emergency-room-visits-any")).includes("request-created"));
  assert.ok(outcomesFor(pilotTarget("reach")).includes("request-created"));
  assert.ok(!outcomesFor(pilotTarget("capacity")).includes("request-created"));
  assert.equal(flagHasReadyRequest(pilotTarget("capacity")), true);
  assert.equal(flagHasReadyRequest(pilotTarget("fixed_cost")), false);
  assert.equal(flagHasReadyRequest(MISSING_EVIDENCE_TARGET), false);
});

test("the download says what flags are not, and carries no tally", () => {
  const exported = JSON.parse(serializeFlags([flagOn(pilotTarget("reach"), "unrealistic-assumption", "Closer to 20%.")], NOW));
  assert.deepEqual(Object.keys(exported), ["schema", "kind", "statement", "exported_at", "flags"]);
  assert.equal(exported.kind, "demand_signal_not_evidence");
  assert.equal(exported.statement, FLAG_EXPORT_STATEMENT);
  assert.match(FLAG_EXPORT_STATEMENT, /not evidence/);
  assert.match(FLAG_EXPORT_STATEMENT, /number says nothing about how common a problem is/);
  assert.equal(exported.flags[0].target.id, "reach");
  assert.equal(exported.flags[0].note, "Closer to 20%.");
});

test("guardrail: only the flag screens read flags, and nothing stores or sends them", () => {
  const source = fileURLToPath(new URL("../src/", import.meta.url));
  const importers = readdirSync(source, { recursive: true, encoding: "utf8" })
    .filter(file => /\.tsx?$/.test(file))
    .filter(file => /from "[^"]*\/(?:mismatchFlags|MismatchFlagsContext)(?:\.ts)?"/.test(readFileSync(source + file, "utf8")))
    .sort();
  assert.deepEqual(importers, [
    "App.tsx",
    "components/BurdenMeasureList.tsx",
    "components/FlagMismatch.tsx",
    "components/FlaggedMismatches.tsx",
    "data/MismatchFlagsContext.tsx",
    "pages/LocalContextPage.tsx"
  ]);
  for (const file of ["data/mismatchFlags.ts", "data/MismatchFlagsContext.tsx", "components/FlagMismatch.tsx", "components/FlaggedMismatches.tsx"]) {
    assert.doesNotMatch(readFileSync(source + file, "utf8"), /localStorage|sessionStorage|indexedDB|fetch\(|sendBeacon|XMLHttpRequest/, file);
  }
  // No count of flags is shown anywhere.
  assert.doesNotMatch(readFileSync(source + "components/FlaggedMismatches.tsx", "utf8"), /\{(?:flags|open|resolved)\.length\}/);
});
