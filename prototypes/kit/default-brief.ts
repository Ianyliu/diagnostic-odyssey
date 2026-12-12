/**
 * Writes the JSON companion of the untouched starting workspace for a given "generated at" instant.
 * The parity check compares a prototype's first export with this file byte for byte.
 * Usage: node --experimental-strip-types prototypes/kit/default-brief.ts <generatedAt ISO> <output.json>
 */
import { writeFileSync } from "node:fs";
import { briefJson, composeBrief, createWorkspace, loadEvidence } from "./index.ts";

const [generatedAt, target] = process.argv.slice(2);
if (!generatedAt || !target) throw new Error("usage: default-brief.ts <generatedAt ISO> <output.json>");
const evidence = loadEvidence();
writeFileSync(target, briefJson(composeBrief(createWorkspace(evidence), evidence, generatedAt)));
