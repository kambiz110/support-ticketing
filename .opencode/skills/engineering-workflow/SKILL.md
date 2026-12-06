---
name: Engineering workflow (Superpowers-style)
description: How to take a non-trivial change in BudgetDotNet from intent to done — design before code, plan in verifiable slices, red/green where tests exist, systematic debugging, verification before claiming done, and a review that checks structure, duplication and query shape. Adapted from obra/superpowers (MIT).
---

# Engineering workflow

The project graph (`../budgetdotnet/SKILL.md`, `PROJECT_MAP.md`) answers *where* code goes.
This skill answers *how to work*: what to do before writing code, how to slice the change, how to prove it
works, and how to close it out. Read it for non-trivial work — a new endpoint/feature, a cross-layer change,
a refactor over several files, or a bug whose cause is not obvious. For a one-line fix, skip to
"Verification" and "Close-out".

Adapted from Jesse Vincent's [Superpowers](https://github.com/obra/superpowers) skills library (MIT).
Those skills are Markdown procedures for coding agents: brainstorm → plan → implement → test → review.
The phases below keep that structure but bind each step to this repository's rules, which have no test
projects (`PROJECT_MAP.md` §12.7) and a mandatory graph update.

## Phase 0 — Frame the intent

Before touching code, be able to state in three lines: **who** uses this, **what** they get that they do not
have now, and **what is explicitly out of scope** (YAGNI).

- Derive this from the request and the graph first. Ask the user only when the answer changes the design and
  cannot be read from the code — an irreversible choice, two different data sources, or a behaviour that
  contradicts an existing rule.
- Write the intended behaviour as one sentence with an observable result ("the agreement page lists provinces
  by total credit, highest first"), not as an implementation ("call GroupBy on distributions").
- If the request names a number (sort order, rounding, which entity feeds the figure), repeat it back in the
  design so a wrong assumption is caught before the code exists.
- Prefer the smallest scope that satisfies the sentence. Extra pages, caching, abstraction layers, options and
  "while we are here" refactors are not part of the sentence.

## Phase 1 — Design slice

Keep the design short enough to actually be read — a handful of lines, not a document:

1. **Layer placement** from `PROJECT_MAP.md` §2.1 (Domain / Application / Infrastructure / Persistence / API).
2. **Data path**: which entities, which filter (`IYearContext`, soft delete, `ICategoryScope`), which existing
   service already computes this — reuse instead of recomputing.
3. **Contract impact**: new/changed endpoint, DTO, permission, or response field? If yes, name the files that
   must change in the same change (controller, DTO, frontend caller, `API_CONTRACTS.md`, `FEATURE_INDEX.md`).
4. **Failure and empty states**: no rows, zero amounts, missing parent, null norm, unauthorized group.
5. **What is not included** (explicit out-of-scope list).

Reject your own design if it adds a query per row, a DTO that mirrors another one, a second sort owner, or a
static cache. Those are the defects the review in Phase 6 looks for.

## Phase 2 — Plan in verifiable slices

Each slice must be independently checkable and leave the tree building:

| Slice shape | Verifiable by |
| --- | --- |
| Domain/DTO addition | `dotnet build` (Application) |
| Query/service change | build + one read of the produced SQL shape |
| Endpoint | build + route present in `API_CONTRACTS.md` |
| Frontend view | `esbuild` parse + a real look at the page |
| Graph/docs | `check-graph-drift.py` exit 0 |

Rules for a plan: exact file paths, no `TBD`, no "figure it out later", no hidden decision. If a slice cannot be
verified by a command, say how it will be verified instead — never leave it implied.

Parallel agents: split only by **disjoint file sets** (backend vs frontend vs docs). Two agents must never edit
one file; merge their results yourself and re-run the checks once at the end.

## Phase 3 — Implement

- Read the named files before editing; follow existing naming, `ResultDto`, `[HasPermission]`, Persian labels.
- One slice at a time, checking as you go. Do not batch unrelated edits into the same change.
- No speculative abstraction (helper for one caller, interface for one implementation). DRY, but three similar
  lines beat a premature abstraction.
- Keep the contract in sync in the same change: DTO + controller + frontend + `API_CONTRACTS.md`.
- Application-layer services must follow `../budgetdotnet/SKILL.md` → "Service & query performance":
  `AsNoTracking` + projection, no N+1, one scan per table, no ad-hoc caching.

## Phase 4 — Tests, red/green, and what replaces it here

There is no test project, so "write the test first" is not always possible. Use the strongest available red
step; never skip verification because a test framework is missing.

- **When a test project exists** (or you are adding one): write the failing test first, watch it fail for the
  right reason, then the minimum code to pass, then refactor. One behaviour per test; no asserts on private
  details.
- **Pure logic you extract** (calculators, rounding, rollups, helpers): prefer a test project over a manual
  check if the logic is non-obvious or money-related.
- **Otherwise the red step is a real reproducer**: the failing request, the missing route (404), the wrong
  number in the response, the console error. Capture it *before* the fix — a bug you cannot reproduce is a bug
  you cannot claim to have fixed.
- After the fix, re-run the **same** command that failed. Passing checks from before the change prove nothing.

## Phase 5 — Systematic debugging (4 phases)

1. **Reproduce**: exact request/route/year and the observed vs expected value. If you cannot reproduce, gather
   evidence instead of guessing.
2. **Locate**: read the actual code path (`controller → service → query → entity`); inspect data (year filter,
   soft delete, `IgnoreQueryFilters`, scope ids) before changing anything. Quote the line that is wrong.
3. **Hypothesis**: state one cause and the smallest experiment that would disprove it. Change one thing.
4. **Fix the cause, then defend**: correct the cause, add the guard that would have caught it (validation,
   null check, log), and look for the same defect class elsewhere (the copy-pasted sibling service).

Never "fix" by swallowing the exception, widening a filter, disabling a validation, or adding a suppression.
If the right fix changes behaviour the user asked for, say so explicitly.

## Phase 6 — Verification before completion

Claim only what you ran. Before saying a change is done:

- `dotnet build` on the touched project(s) — report the error count, not "it compiles".
- `npx --yes esbuild@0.21.5 <file> --loader:.jsx=jsx --outfile=/tmp/x.js` for a touched `.jsx`.
- `python3 ../budgetdotnet/tools/check-graph-drift.py` → `graph matches the code`.
- A UI change you did not open is **unverified**; say that instead of "it looks right".
- A performance claim needs a measurement; otherwise say "query shape reviewed", not "fast".
- Report checks that could not run and why (no `appsettings.json`, no server). Never present them as passes.

## Phase 7 — Review (give and receive)

Self-review before finishing, and re-read the diff as a reviewer would:

- **Structure**: right layer, thin controller, service owns the rules, naming matches neighbours.
- **Duplication/conflict**: same value computed twice, two queries over one table, two DTOs for one shape, two
  owners for one sort/rounding rule, dead fields added.
- **Normal shape**: no copy-paste blocks, one source of truth, null/empty/zero handled, rounding stated.
- **Query shape**: count of round trips, filters, projections, indexes used — against the performance rules.
- **Consistency**: year scoping, permissions, category scope, Persian labels, contract docs.

When you receive review comments (human or agent), verify each against the code before applying it. Agree with
evidence, disagree with evidence; never apply a change you believe is wrong just to close the thread, and never
quietly drop a comment.

## Phase 8 — Close-out

1. Update the graph in the same change: `API_CONTRACTS.md` / `FEATURE_INDEX.md` / `PROJECT_MAP.md` /
   `project-graph.json` (`changes`, `generatedAt`) as `AGENTS.md` requires.
2. Run the Phase 6 checks again after the last edit.
3. Commit with a conventional subject and a body that explains **why** (the problem, not the diff), one logical
   change per commit. Push only when the user asks. Never commit unrelated files that were already dirty.
4. Report in the final message: what changed, what was checked and with which command, what was **not**
   checked, and any finding left deliberately unfixed.

## Authoring a new skill

Keep this library cheap to read:

- One responsibility per folder: `.opencode/skills/<slug>/SKILL.md`, YAML frontmatter with `name` and
  `description` (the description is what makes an agent load it — say *when* to use it).
- Steps, not prose; concrete commands and file paths; no duplicated project rules (link `../budgetdotnet/`).
- Add a row to `AGENTS.md`'s table and a `changes` record in `project-graph.json`, then run the drift check.
- Delete or merge skills that stop being true; a stale skill is worse than none.

## Anti-patterns

| Smell | Instead |
| --- | --- |
| Jumping to code from a one-line request | one-sentence intent + scope, then design |
| `TBD` / "decide later" in a plan | decide now, or mark the slice blocked and ask |
| "Should work" / "probably fixed" | the command that was run, and its output |
| Suppressing a warning or test to get green | fix the cause, or report the limitation |
| Drive-by refactor inside a feature commit | separate change, or leave it |
| Extra options/cache/abstraction "for the future" | YAGNI: ship the smallest correct version |
| Review comment applied without checking | verify against the code, then agree or object with evidence |
