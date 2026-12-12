/**
 * Oracle check for the kit's mirrored workspace wiring.
 *
 * The unmodified application is driven through a fixed sequence of actions and its "Export JSON
 * companion" output is saved after each step. This script replays the same sequence with the kit's
 * pure functions and requires byte-identical JSON at every step (using each export's own
 * `generated_at`). It covers which data requests are selected, stale-request exclusion and its
 * warning, the national-finding request, and local-context citation.
 *
 * Usage: node --experimental-strip-types prototypes/tools/oracle.ts <directory of baseline exports>
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  briefJson,
  citeNoLocal,
  composeBrief,
  createWorkspace,
  loadEvidence,
  refreshRequest,
  requestFromNationalFinding,
  requestFromSensitivity,
  setScenario,
  toggleRequestInBrief,
  upsertRequest,
  withInput,
  type WorkspaceState
} from "../kit/index.ts";

const directory = process.argv[2];
if (!directory) throw new Error("usage: oracle.ts <directory of baseline exports>");
const evidence = loadEvidence();
const CAPACITY_REQUEST = "session.sensitivity.capacity";
const FINDING = "meps24-prior-approval-denied-delayed";

/** The same actions, in the same order, as the baseline driver performs in the application. */
const steps: { id: string; action: (state: WorkspaceState) => WorkspaceState }[] = [
  { id: "01-initial", action: state => state },
  { id: "02-capacity-request", action: state => upsertRequest(state, requestFromSensitivity(state.scenario, "capacity")) },
  { id: "03-capacity-changed", action: state => setScenario(state, withInput(state.scenario, "capacity", 1500)) },
  { id: "04-request-refreshed", action: state => refreshRequest(state, evidence, CAPACITY_REQUEST) },
  { id: "05-request-deselected", action: state => toggleRequestInBrief(state, evidence, CAPACITY_REQUEST) },
  {
    id: "06-national-finding-request",
    action: state => {
      const request = requestFromNationalFinding(evidence, FINDING);
      if (!request) throw new Error(`${FINDING} is not an eligible national finding`);
      return upsertRequest(state, request);
    }
  },
  { id: "07-local-none", action: state => citeNoLocal(state, evidence) }
];

let state = createWorkspace(evidence);
let failures = 0;
let compared = 0;
for (const step of steps) {
  state = step.action(state);
  const file = join(directory, `${step.id}.json`);
  if (!existsSync(file)) { console.log(`MISSING ${step.id}: no baseline export`); failures += 1; continue; }
  const baseline = readFileSync(file, "utf8");
  const generatedAt = (JSON.parse(baseline) as { generated_at: string }).generated_at;
  const mine = briefJson(composeBrief(state, evidence, generatedAt));
  compared += 1;
  if (mine === baseline || mine === baseline.trimEnd() || `${mine}\n` === baseline) {
    console.log(`PASS ${step.id} (${baseline.length} bytes identical)`);
    continue;
  }
  failures += 1;
  let index = 0;
  while (index < mine.length && index < baseline.length && mine[index] === baseline[index]) index += 1;
  console.log(`FAIL ${step.id}: first difference at byte ${index}`);
  console.log(`  application: ${JSON.stringify(baseline.slice(Math.max(0, index - 80), index + 120))}`);
  console.log(`  kit:         ${JSON.stringify(mine.slice(Math.max(0, index - 80), index + 120))}`);
}
console.log(`oracle: ${compared} steps compared, ${failures} failures`);
process.exit(failures === 0 ? 0 : 1);
