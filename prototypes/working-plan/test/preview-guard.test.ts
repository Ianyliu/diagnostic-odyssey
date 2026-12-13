import assert from "node:assert/strict";
import test from "node:test";
import { previewBuildDecision } from "../scripts/preview-guard.mjs";

test("the Preview build guard allows only VERCEL_ENV=preview or a purely local opt-in", () => {
  const cases: [Record<string, string>, boolean][] = [
    [{ VERCEL: "1", VERCEL_ENV: "production" }, false],
    [{ VERCEL_ENV: "production" }, false],
    [{ VERCEL: "1", VERCEL_ENV: "production", WORKING_PLAN_LOCAL_BUILD: "1" }, false],
    [{ VERCEL: "1", VERCEL_ENV: "preview" }, true],
    [{ VERCEL_ENV: "preview" }, true],
    [{ VERCEL: "1", VERCEL_ENV: "development" }, false],
    [{ VERCEL_ENV: "development", WORKING_PLAN_LOCAL_BUILD: "1" }, false],
    [{ VERCEL_ENV: "staging" }, false],
    [{ VERCEL: "1" }, false],
    [{ VERCEL: "1", WORKING_PLAN_LOCAL_BUILD: "1" }, false],
    [{ VERCEL_URL: "x.vercel.app", WORKING_PLAN_LOCAL_BUILD: "1" }, false],
    [{ VERCEL_ENV: "", VERCEL: "1" }, false],
    [{}, false],
    [{ WORKING_PLAN_LOCAL_BUILD: "1" }, true],
    [{ WORKING_PLAN_LOCAL_BUILD: "true" }, false]
  ];
  for (const [env, allowed] of cases) assert.equal(previewBuildDecision(env).allowed, allowed, JSON.stringify(env));
});
