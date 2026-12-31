# Flag a mismatch: design specification

Implemented in PR #199 (issue #22 closed). Lets someone say that a figure or a planning input does not match what they see in practice. A flag is a
request for attention. It is never evidence and never changes a figure.

## How it works

1. **Flag it where you see it.** The form is at the end of the provenance drawer for every national measure and local
   indicator. Strategy Lab has one *Flag a mismatch* button. *Data requests* has a form for evidence that isn't in the
   workspace at all.
2. **Pick a reason, add a note if it helps.** The form offers only reasons that make sense for that item. A note is
   required for *Something else* and for missing evidence.
3. **Find it in one place.** *Data requests → Flagged mismatches* lists every flag with what was shown and its source.
4. **Say what should happen.** The reason suggests a route, which can be changed:

   | Route | What the page offers |
   | --- | --- |
   | Ask for local data | Creates or opens the ready-made data request, where one exists |
   | Keep as an evidence gap | Keep it for the next evidence review |
   | Send to the product team | Download the flags and send the file |

5. **Record what came of it.** Resolved flags appear under *What changed because of your flags*.

## Rules

- **Nothing changes automatically.** Flags sit in their own store. The Brief, its exports, the AI handoff and the
  scenario engine do not import it, and a test enforces that.
- **The trace is factual.** *The assumption was changed* is offered only if the applied value differs from the flagged
  one, and *A data request was created* only if that request exists. The sentence is written from session state.
- **No tallies.** The page and the download never count flags or rank items by them.
- **No stories and no identifiers.** The form asks for the problem, not a person. Notes with an email, phone number,
  Social Security number, long number or full date are refused. This cannot catch a name, so the wording matters too.
- **This tab only.** Flags are cleared on reload. The JSON download is the only way out, and nothing is sent.

## Left out on purpose

| Not built | Why |
| --- | --- |
| Saving or sharing flags between people | Needs a decision on storage, privacy and who reads them |
| Flags in the Planning Brief | They would sit next to evidence and could be read as evidence |
| A public list of reports | Issue #22 rules it out for this phase |

Code: `apps/web/src/data/mismatchFlags.ts`, `apps/web/src/components/FlagMismatch.tsx`,
`apps/web/src/components/FlaggedMismatches.tsx`. Tests: `apps/web/test/mismatch-flags.test.ts` and the flag check in
`tests/browser/guided-workspace.mjs`.
