# Golden snapshot provenance

Generated from the **pre-refactor** code at `main@5b81f5fea2bdb3545e47302fde54c4b4c2a5f2b0`
(plus the user's uncommitted documentation edits, which do not affect behavior), using the
harness files in the parent directory, on Node 22.23.3.

- `characterization.json`: behavioral outcomes (values or thrown errors) of validators, the
  scenario engine, evidence gating, Brief generation/serialization, acquisition hints, planning
  guidance, AI handoff payloads and presentation logic. Small outcomes are stored in full; large
  ones as truncated SHA-256 digests of their canonical JSON.
- `package-api.json`: type-level public API of every workspace package, from the TypeScript
  compiler API.

Both were generated twice and compared byte-for-byte before being committed (deterministic).
Do not regenerate these files to make a failing comparison pass. A legitimate, reviewed change to
scientific behavior or a public API must be committed separately with an explicit justification.

## endpoint.json

387 deterministic cases for the Preview-only `/api/ai-guidance` handler (`apps/web/api/ai-guidance.ts`),
generated from the same pre-refactor baseline (`main@5b81f5f`; `ai-guidance.ts` sha256 prefix `b8db843a…`)
and verified byte-identical on the maintenance branch before any endpoint refactoring. It drives
`handleReviewedGuidance` directly with an injected state store, a recording provider mock and a stubbed
clock; nothing touches the network. Only known nondeterministic fields are normalized: the random
challenge nonce/MAC, measured latency, generated-at timestamp and random generation/proposal ids.
Covered: feature gates, methods, bearer auth and origin, server configuration and state-store
selection, body size/shape/encoding, consent, selection mutation sweep, challenge signing, tampering,
replay and expiry, rate limiting, state-store failures, provider failure modes, the exact egress sent
to the provider, and that no response ever contains the API key, operator token or challenge secret.

## Reviewed changes since generation

Each entry is a hand edit of exactly the listed cases, committed on its own with the code change that
causes it. No golden file was regenerated.

| Date | Case | Before → after | Justification |
| --- | --- | --- | --- |
| 2026-12-11 | `characterization.json` `pilot/coverage/over-capacity` | `headline` `"0%"` → `"<1%"` | 1 of 3,000 intended participants is served, so "0%" misstates the arithmetic. The coverage headline no longer rounds a nonzero number served down to 0% (or a remaining gap up to 100%). `coveragePercent`, the aria label and all scenario arithmetic are unchanged. Tested in `apps/web/test/pilot-decision-presentation.test.ts`. |
| 2026-12-11 | `characterization.json` `handoff/concise/evidence_audit/{none,31,39,2000}` (4 digests) | bytes 73098→73257, 73149→73308, 73177→73336, 77087→77246 (+159 each) | Investigator decision D2. The concise evidence-audit prompt called every selected WV local record an "HRSA HPSA count", though the default selection also holds HRSA score points and Census percentages. The line now names each record group by its own source and unit, with the reading each unit allows. A render of all six goals in concise and full mode against the baseline differs in this one line only. The template-governed instructions (`aiHandoffTemplates.ts`, `ai-handoff-templates.v1.json`) and `AI_HANDOFF_TEMPLATE_VERSION` are unchanged. Tested in `apps/web/test/ai-handoff.test.ts`. |
| 2026-12-11 | `characterization.json` `insights/{local-status,no-estimates,stale-request,unreleased-excluded,with-evidence,with-local-1,with-local-all,with-requests,with-scenario}` (9 digests) | bytes 67556→67598, 6514→6535, 33951→33972, 33816→33837 (×4), 35603→35624, 89812→89833 (+7 per occurrence of the label) | Terminology: the planning-insight action that opens the sensitivity explorer read "Investigate in Pilot sensitivity", naming the module by a retired name; it now reads "Investigate in Strategy Lab sensitivity". Only `actionLabel` text changes: the drift is exactly these 9 cases and each grows by 7 bytes per occurrence. `insights/national-only` (no scenario, no prompts) is unchanged. No scientific value, contract, handoff prompt or template changes. |
