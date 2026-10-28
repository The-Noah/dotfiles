---
name: final-cleanup-review
description: "Final cleanup pass on finished-but-uncommitted work: fan out parallel read-only reviewers (bugs, security, backend performance, code reuse, plus frontend performance profiled with Chrome DevTools traces when the diff touches UI) over the diff, triage findings, apply fixes, merge the change's uncommitted database migrations into one, then tighten comments. Use when a feature is functionally done and the user asks to review, clean up, harden, or polish before committing."
---

# Final cleanup review

Run when work is functionally complete and about to be committed. Four reviewers with distinct lenses read the same diff in parallel, plus a fifth that profiles the affected pages with DevTools traces when the diff touches UI. You triage their findings, apply the real ones, then do a comment pass. Order matters: review before editing, comments last (they touch the same lines as the fixes).

## 0. Prerequisites

1. Read the project's context files (`AGENTS.md`/`CLAUDE.md`) and any matching skills FIRST. The reviewers inherit none of your conversation, so project rules must be restated in the batch `context` or they will report violations that aren't, and miss ones that are.
2. Scope the diff: `git status --porcelain` and `git diff --stat`. Untracked files are part of the change; name them explicitly, reviewers won't find them in `git diff`.
3. List the migrations the change adds: `git status --porcelain -- <migrations dir>`. Untracked (`??`) and staged-new (`A`) files are uncommitted, and step 3 merges them. A modified committed migration (` M`) is a finding on its own. That file may already have run somewhere, so its change belongs in a new migration.
4. If the diff touches client-rendered code (components, routes, styles, client-side imports), prepare the frontend lens. Find the running dev server with `node ~/.omp/agent/bin/dev-servers.mjs`, list the routes the diff renders on, and open one in the chrome-devtools page (`list_pages`, `navigate_page`). If it lands on a login page, call `xd://browser_login` and have the user sign in now, because the profiling agent can't wait on the user mid-batch. Nothing listening means the dev server crashed: start one replacement and tell the user.
5. Do NOT edit anything yet.

## 1. Fan out the reviewers, one `task` batch

One batch, four items (five with the frontend lens), all read-only. They never edit, so they can't conflict. Every agent shares one Chrome page, so only the frontend agent drives the browser. Keep your own hands off it until the batch returns.

Agent typing: `reviewer` for correctness, `security-reviewer` for the security lens, `task` for backend performance (it needs to run `EXPLAIN`/probes), `scout` for reuse (fast, read-heavy grepping), `task` for frontend performance (it drives chrome-devtools). If a spawn fails with a model 404 for a configured agent, respawn that one item on `reviewer` or `task`. Don't drop the lens.

Batch `context` (shared, do not duplicate into tasks):

```
# Goal
<what the change does, one paragraph>. <N> reviewers run in parallel over the SAME diff, each with a distinct lens. Report findings only; do NOT edit files (the parent agent applies fixes).

# How to see the change
Run `git --no-pager diff` for modified files and read these new untracked files directly:
<list every untracked file with a one-line purpose>
Modified: <list>.

# What the change does
<data flow: entry point -> loader/helper -> storage; caching; gating; what renders>

# Constraints (project rules reviewers must apply)
<the handful of repo rules that touch this diff: auth/tenancy model, gating rules, query
conventions, framework version, styling/token rules, row limits, migration policy>

# Contract
Every finding MUST include: file:line, what is wrong, why it matters, and a concrete fix. Rank by
severity and drop speculative nits. State explicitly if you find nothing in your lens.
```

Per-lens `task` bodies — keep the `# Target / # Change / # Acceptance` shape and name concrete suspicions, not "look for bugs":

- **Correctness** (`reviewer`): edge cases in the new logic; both branches of every early return; error propagation (does a failure in a secondary feature now break the whole page/request?); cache read/write/invalidate correctness and whether a cached shape can drift from a freshly computed one; query filters that can silently drop or double-count rows; null/undefined handling; enumerate every table/resource the new code reads, then check every write path to those for missing invalidation, and check no added call sits after an early return where it can never run.
- **Security** (`security-reviewer`): tenant/user isolation on every new query and cache key; per-user authorization on **all** return paths including cached ones; exactly what data reaches the client (no wildcard selects, nothing sensitive added); unauthenticated/public entry points reachable by the new code (input bounds, cost amplification, cache churn); entitlement/plan gating present or correctly absent.
- **Backend performance** (`task`): count the round trips the diff adds per request, for the cheap and expensive cases; name serialization that could be parallel; find unbounded sweeps and whether an aggregate/RPC or index is warranted (check the repo for an existing pattern first); verify each read isn't already available upstream; cache reads/writes per request and whether TTL plus invalidation set is coherent. Ask for a table of measured counts, not adjectives.
- **Reuse** (`scout`): for each helper/type/style the diff introduces, find the existing symbol it duplicates with file:line, or state that none exists and name the best home for a shared one; check whether an existing component fits the new markup; check whether the new module duplicates a generic utility elsewhere. Demand real file:line for every claim.
- **Frontend performance** (`task`, only when the diff touches UI): trace every route the diff renders on, following the procedure below, and check statically what the diff adds to the client bundle: new dependencies imported into client code, heavy modules that could load lazily, work in render paths that reruns on every update. Put the dev server URL, the route list, and the new interactive controls in the task body.

### Frontend profiling procedure

Paste these steps into the frontend task body. If the agent reports it has no chrome-devtools devices, it still does the static half, and you run the steps yourself after the batch returns, before triage.

1. Reuse the open page: `list_pages`, then `navigate_page` to the route. Load each route once before tracing. The dev server compiles modules on first request, and that cost isn't the diff's.
2. Throttle like a mid-range phone: `emulate` with `cpuThrottlingRate: 4` and `networkConditions: "Fast 4G"`. Use the same settings for every trace so the numbers compare.
3. Load trace: `performance_start_trace` with `reload: true`, `autoStop: true`, `filePath: "/tmp/<route>-before.json.gz"`. Read LCP and CLS from the result, then call `performance_analyze_insight` on each flagged insight, using only the insight set IDs and names the result lists.
4. Interaction trace for every new or changed control (menu, filter, form, toggle): `performance_start_trace` with `reload: false`, `autoStop: false`, drive the control with `click`/`fill`/`press_key`, then `performance_stop_trace`. Read INP and the long tasks it attributes.
5. Pin each cost on the diff before reporting it: a layout shift from a new element with no reserved size, a long task inside a new component, a request the diff added to the critical path, a re-render triggered by new state. Costs that exist only in dev (unbundled module waterfalls, the HMR client, unminified code) are not findings. If a production preview server is already running, trace that instead.
6. Reset emulation (`cpuThrottlingRate: 1`, no `networkConditions`) so later screenshots aren't throttled.

Report one row per route: LCP, CLS, INP, longest task, requests the diff added. Judge against the Core Web Vitals "good" thresholds (LCP ≤ 2.5 s, INP ≤ 200 ms, CLS ≤ 0.1). CLS carries over to production almost unchanged. LCP and INP read high on a dev server, so weigh them by the delta the diff causes, not the absolute value.

## 2. Triage — verify before applying

Reviewers are confident and sometimes wrong. For each finding: confirm it against the actual file, then apply, reject with a reason, or defer.

Apply: correctness defects, isolation/authorization gaps, missing invalidation, unbounded input from untrusted sources, duplicated logic where a canonical owner already exists (especially when the existing one is dead code the diff re-implements), layout shifts, long tasks, or critical-path requests the trace pins on new code.

Reject (say why, don't silently drop):
- A suggested component/style swap whose semantics differ (e.g. a shared rule whose sizing depends on a container the new context doesn't establish).
- Extracting a "shared" helper for two callers that need genuinely different shapes.
- Cross-cutting refactors the diff didn't cause (migrating a signature across 20 unrelated call sites, consolidating pre-existing duplicate modules).
- Style nits that fight the touched file's own established convention.
- Frontend costs that exist only in dev builds.

Defer with a note: pre-existing violations outside the diff.

Sequencing when fixes interact: schema/data layer first (so generated types exist), then server, then UI, then comments. If a perf fix supersedes a bug fix (e.g. a filter moving into SQL), apply the superseding one and say so.

## 3. Data-layer fixes and migration merge

Follow the project's migration policy exactly. Usually that means editing the declarative schema file, writing or generating the migration, applying it locally, regenerating types, and never pushing. Diff tooling typically misses grants on security-definer functions, so write those by hand. Verify the new object by calling it and comparing against the value the old code produced.

A data-layer fix goes into an uncommitted migration the change already has, not a new file. Then merge all the change's uncommitted migrations into one. A feature built over several iterations leaves a trail (create a table, add a column, rename it, fix a grant), and every file in that trail runs in every environment forever.

Merge only the uncommitted migrations from step 0. Committed migrations stay untouched, including committed-but-unpushed ones, because another branch or a teammate may have applied them. Also leave out any uncommitted migration already applied to a shared database (check the remote history, e.g. `supabase migration list`). Merging it would make that database's history disagree with the repo. One or zero uncommitted migrations means there's nothing to merge.

1. Snapshot the local schema first: `supabase db dump --local -f /tmp/schema-before.sql`, or the project's equivalent.
2. Build one migration with a fresh timestamp from the project's tool (`supabase migration new <name>`), so it sorts after every committed migration. If the project generates migrations from a declarative schema, delete the uncommitted files and regenerate a single diff. Otherwise concatenate them in order, then collapse: a create plus later alters on the same object becomes one create, a column added then dropped disappears, repeated `create or replace function` keeps the last body. Keep every grant, RLS policy, and data backfill the final schema still needs.
3. Delete the replaced files and rebuild the local database from migrations (`supabase db reset`). The reset wipes local data, so ask the user first if the local database holds anything they care about. The rebuild is the only proof the merged file applies from scratch.
4. Dump again to `/tmp/schema-after.sql` and diff against the snapshot. Any difference is a merge bug. Regenerate types, and the generated file must not change.

## 4. Comment cleanup pass (last)

Go through every comment the change added (`git --no-pager diff -U0 | grep "^+.*//"` and the doc-comment equivalents):

- One claim per comment. Cut the second sentence unless it carries a distinct fact.
- Delete comments that restate the code.
- Keep comments that explain **why**: a non-obvious constraint, a cost tradeoff, an invariant a future edit would break.
- Fix docstrings the change made false — a stale invariant on a caching, auth, or invalidation boundary is how the next change reintroduces the bug.
- Match the file's existing comment voice and width.

## 5. Verify

- Type check. If the project's check script disables type checking for one file class (common with `svelte-check --no-type-check`), run the real compiler over the app tsconfig too and filter to the touched files — otherwise a load/type mismatch ships silently.
- Formatter, then linter (some linters fail only after formatting).
- Test suite.
- Re-verify behavior, don't just trust green gates: exercise the changed surface (fetch the rendered route and grep the server HTML for the values, drive the UI, hit the endpoint) and confirm the numbers still match the source of truth.
- Re-trace every profiled route with the same throttling after frontend fixes (`/tmp/<route>-after.json.gz`) and compare against the reviewer's table. A frontend fix without an after-trace is unverified.
- Screenshot every dependent page you refactored, not only the new one.

## 6. Hygiene

- `git status --porcelain`: delete subagent scratch files (probe tests, temp scripts). Reviewers that measure things tend to leave harnesses behind. Trace files belong in `/tmp`, never the repo.
- Reset any `emulate` throttling left on the shared Chrome page.
- Confirm no unintended file is in the diff, and that generated files (types, lockfiles) changed only as expected. The change adds at most one migration beyond any step 3 left out because a shared database already applied it, and no committed migration changed.

## Report

Group by lens: fixed / rejected-with-reason / deferred. For backend perf, quote the before/after counts; for frontend perf, the before/after trace row per route. If you merged migrations, name the merged file and the files it replaced. Close with the verification evidence, including the one number that proves the behavior is unchanged.
