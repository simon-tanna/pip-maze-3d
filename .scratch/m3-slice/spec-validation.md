# Validation report: Milestone 3 spec, round 1 (2026-12-19)

The target is `.scratch/m3-slice/spec.md`, the first draft (485 lines). It is a spec/PRD, checked by 4 fresh validators, one per lens: architecture, scope, execution and domain. Security wasn't touched. Line numbers below refer to that draft. The revision that applies these findings is recorded in the spec's header.

## 1. Executive Summary

**REVISE.** The spec covers the map's Destination, and every decision ticket survives into it without drift. The layering is legal, and the r187 claims about the shared skeleton and compiling hidden meshes are verified. Two Majors block the start, both about how the tickets are cut. First, `look/shell.ts` is owned by the Title ticket, yet the Win ticket needs its values first. Second, the shell-states ticket is too big for one agent session. Other Majors would make it misbehave or leave tickets red:

- the clock freeze would re-stamp the clock;
- `bindShellKeys` would swallow typing in the name field;
- several e2e specs that bypass the fixture or cross a chest are unlisted;
- a playtest retune has no owner;
- opening levels breaks tests nobody listed;
- the tally needs a balance before the Player screen exists;
- the ABBA baseline is unbootable.

All fixes are concrete. Nothing was suppressed (minimum_severity `all`).

## 2. Coverage

- minimum_severity · all
- architecture · REVISE inputs: 2 Major, 6 Minor, 2 Nit
- scope · 2 Major, 6 Minor, 1 Nit
- execution · 7 Major (2 blocks-start), 5 Minor, 1 Nit
- domain · 7 Minor, 1 Nit
- Read/Bash/git show (repo, v2 source, prototype branches) · required · every lens probed ok
- context7 · optional · architecture: `/mrdoob/three.js` (SkinnedMesh.bind with a shared Skeleton; compile traversal); domain: `/mdn/content` (Object.entries order)
- WebSearch · optional · domain: MDN on `__proto__`; others available, unused
- PR history · optional · unavailable (no PRs; the GitHub MCP failed to connect) · fallback: local git log and ticket files
- validator worker · architecture · native:spec-to-pr:spec-design-validator
- validator worker · scope · native:spec-to-pr:spec-design-validator
- validator worker · execution · native:spec-to-pr:spec-design-validator
- validator worker · domain · native:spec-to-pr:spec-design-validator

## 3. What's Strong

- scope.problem-statement · The Goal restates the map's Destination point by point. Both human calls are recorded with their date and cost (`map.md:7`, `06-m3-spec.md:9`).
- scope.acceptance-criteria · Every decision ticket's values, copy and behaviour survive without drift (configs, sidestep, √n eyes, Final Win copy and tally, shell preset, load target, burst threshold).
- architecture.system-alignment · The shell is modelled as machine states, and `shellTiming()` is injected the way `reducedMotion()` is (`state.ts:106`). Every new module sits in a legal layer.
- architecture.technical-feasibility · Shared-skeleton rebinding restores GLTFLoader's own layout of one skeleton per skin (`GLTFLoader.js:4370-4378`, `SkeletonUtils.js:414-423`). r187's `compile` uses `traverse` (`WebGLRenderer.js:1464`), so hidden rays join the boot compile, and a tint swap compiles nothing.
- architecture.system-alignment · `anchors(i)` already reads the head bone under the body the sidestep moves (`mummies.ts:689-694`), so pops follow the drawn body for free.
- domain.business-invariants · The cost of the running-clock call is bounded exactly. Nothing can kill outside `playing` (`sim.ts:435`), and `SPAWN_SAFE_RADIUS` keeps the spawn fair.
- domain.edge-cases · v2's crash on a stored `null` (`player-db.js:5`) is fixed and tested.
- execution.rollout-strategy · Production waits for acceptance. `?shell=off` follows the DEV-stripped pattern that `build-output.test.ts:40` guards.

## 4. Blockers

None.

## 5. Major Concerns

- M1 · execution.phase-sequencing · execution · flaw · 136, 481-482 · `08-run-ending.md:22`; `look/index.ts:1-5` · Ticket 07 builds `shellTiming` from `look.shell` and ticket 10 reads the push and ray values, but ticket 09 owns `look/shell.ts`. Tickets 09 and 10 would both create `shell-camera.ts`. · Create the whole `look/shell.ts` and a do-nothing `shell-camera.ts` skeleton in the first shell ticket. · blocks-start: yes
- M2 · execution.estimate-realism · execution · assumption · 459, 478-479 · `state.ts` 274 lines, `director.test.ts` 440, `main.ts` 534, `chest-transition.spec.ts` 375; a locked e2e run takes 10–90 minutes (`m2-slice/run.md`) · Ticket 07 is beyond one session. · Split it into "the Win replaces the end card" and "the shell states and the dev bypass", each leaving e2e green. Consider splitting ticket 10 too. · blocks-start: yes
- M3 · architecture.interface-contracts · architecture · flaw · 97 · `sim.ts:371-377`; `mummy-ai.ts:20` · Testing `leaving|win|closing` re-stamps `levelEndMs` twice, so the frozen clock jumps. · Keep `to === 'leaving'` as the only stop, and test that `levelMs` is equal at `leaving`, `win`, `closing` and `building`. · blocks-start: no
- M4 · architecture.interface-contracts · architecture · flaw · 174, 196 · `keyboard.ts:44-45`; prototype `index.ts:626,657` · A capture-phase consumer swallows typing in the name input and in the dev panel's fields. · Return without consuming on editable targets, and test it. · blocks-start: no
- M5 · scope.test-coverage + execution.review-test-gates + architecture.integration-risk · scope/execution/architecture · missing · 149-168 · These are unlisted:
  - direct `page.goto`: `chamber.spec.ts:28-33,82-100`, `render-foundation.spec.ts:45`, `smoke.spec.ts:7`, `chest-transition.spec.ts:353,367`, `nfr.spec.ts:78,113,147`, `bench.spec.ts:117`;
  - crossing a chest: `dual-keys.spec.ts:139-141`, `vines.spec.ts:157-159`, `mummy.spec.ts:313-334`;
  - `state.test.ts:26-43`, `keyboard.test.ts:65-83`, `screens.ts:11,36`, `main.ts:405-416`.

  · Name each one in its ticket and add `withShellOff()`. Don't leave the gpu specs red between tickets. · blocks-start: no

- M6 · scope.acceptance-criteria + execution.phase-sequencing · scope/execution · missing · 33, 404-407, 417, 438, 465-467 · ADR 0006:11; `04-levels-9-and-10.md:29` · The playtest has no protocol. A retune has no owner (configs, ADR table, routes 9–10, `e2e-routes`, capacities, health invariant, sim report). Ticket 13's level-10 numbers would predate it. · The playtest gives a verdict, a ticket applies any retune and pins the fixture, and the NFR ticket waits for it. · blocks-start: no
- M7 · execution.review-test-gates · execution · missing · 55-58, 91 · These break under ticket 01 and are unlisted: `end-card.spec.ts:36-48`, `mummy.spec.ts:313-332`, `chamber.spec.ts:73`, `run-seed.test.ts:37,47,79,84`, `director.test.ts:317`, `nfr.spec.ts:76-85`. · List them in ticket 01, and write them against `LEVEL_COUNT` so ticket 02 doesn't break them again. · blocks-start: no
- M8 · execution.phase-sequencing · execution · missing · 262, 462 · The tally's total needs `player-db` and an active player, but ticket 10 is blocked only by 07. · Add a `balance()` hook backed by the dev guest until the Player screen exists, and order the tickets to match. · blocks-start: no
- M9 · execution.phase-sequencing · execution · flaw · 417 · `run-seed.ts:40-43,78`; `bench.spec.ts:34-40,117` · A baseline at the commit before ticket 03 has no level 10 and no `win`. · Use `main` with ticket 03's commit reverted as the baseline. · blocks-start: no

## 6. Minor Issues & Nits

- m1 · architecture.interface-contracts · Nothing tells the camera and HUD where `entering` leads. · Add a director getter `entersTo`.
- m2 · architecture.codebase-fit · The shell camera ran on `performance.now`, which drifts from the director's sim-time phases under `advance()`. · Use sim time (`timeAt(alpha)`) and the phase start.
- m3 · architecture.codebase-fit · The spec doesn't say where in `sync` the override goes (`main.ts:337-366`). · The shell camera runs right after `cameraRig.update`, then the ray orientation, then the rest.
- m4 · architecture.codebase-fit · `warmOnce` on the real ray meshes would keep them at scale 0 (`warm.ts:11-23`). · Warm a separate prototype that shares their materials.
- m5 · architecture.codebase-fit · A `CanvasTexture` needs `document`, which Vitest's node environment lacks (`vite.config.ts:36`). · Use `DataTexture` fills, like `hero.ts:272-293`.
- m6 · architecture.technical-feasibility (Nit) · The skeleton test's assertions are tautological. · Assert `boneInverses`, `bindMatrix` and `boneMatrices` instead.
- m7 · architecture.interface-contracts + scope (Nit) · `snapshot()` already has `machine`, so only `final` is new. Owners of the dev hooks aren't listed.
- m8 · scope.test-coverage · Some behaviour has no test: `hero()` null in the shell, `bindShellKeys`, the screen locks, HUD visibility.
- m9 · scope.test-coverage · The spec never says which start the routes assume, and the shell walk doesn't name `hazardsOff`.
- m10 · scope.out-of-scope · Rejected variants are missing: the pose (one arm, idle), the rays (gold always, cream, off), pop variant C, candidates b and c, and mobile GPU budgets.
- m11 · scope.acceptance-criteria · Some departures from v2 aren't listed: W/S, no Win sparkles, the pulse under reduced motion, the hidden Final Win prompt (an extension), and the prototype's hint lines.
- m12 · scope.acceptance-criteria + domain.business-invariants · `?seed`/`?level` stay production features, which contradicts "a run always starts at level 0" and lets real gold be farmed. · Human call (2026-12-19): make them dev-only.
- m13 · scope.non-functional-requirements · The memory NFR never covers a mummy level. · Rewrite the memory journey in `mummy.spec`, and add a level-10 memory pass.
- m14 · execution.parallel-workstreams · Hotspots have no merge orders (`mummies.ts`; the two Win/Title camera tickets; routes).
- m15 · execution.milestone-exits · The stand-in screens are undefined.
- m16 · execution.review-test-gates · The NFR ticket is at risk of measuring under load. · Hold the lock, run on a quiet machine, and record the load average.
- m17 · execution.phase-sequencing · The `win` clip's sign-off is on the critical path, so request it immediately.
- m18 · execution.milestone-exits · Phase 1's exit depends on a phase-2 flag.
- m19 · execution.review-test-gates (Nit) · The lock script's path isn't given, and the fixture script assumes `../pip-maze-v-2`.
- m20 · domain.business-invariants · The amendment is incomplete: `FIRE_HOT` errors, the `FIRE` glow core, and `GLOSSARY.md:56` ("Only pickups are gold"). The prompt colour is unnamed (the prototype uses `CREAM`).
- m21 · domain.business-invariants · The prototype has the Final Win headline in `SAND`; the spec said `GOLD_LIGHT`. · Follow the prototype.
- m22 · domain.workflow-transitions · The Player screen takes input during boot `entering`. · Keep it inert until `player`, start its lock there, and write to the db only after `confirmPlayer()` is accepted.
- m23 · domain.edge-cases · The dev guest can't be built from the spec's API (`add` always gives 10 gold). · Add a starting-gold option and an in-memory storage.
- m24 · domain.edge-cases · The name-keyed object has edge cases: inherited keys and `__proto__`, integer-like keys sorting first, the order of trim and cut, malformed entries, and caching across tabs. · Use a null-prototype object or `hasOwn`, trim/slice/trim, `toLowerCase`, read malformed entries as 0, and read through to storage on every call.
- m25 · domain.business-invariants · The glossary lacks Player, Gold, Title and Shell.
- m26 · domain.workflow-transitions (Nit) · `hero()` should also be null in the `entering` that leads to the shell, and the claim "only pinned boots" misses unpinned `?level=`.

## 7. Recommended Next Steps

1. Re-cut the tickets (M1, M2, M6, M8): split the shell-states ticket, move `look/shell.ts` and the camera skeleton into the first shell ticket, add a retune ticket, and re-wire the blocking edges and the critical path.
2. Fix the contracts (M3, M4, m1–m5, m22, m23, m24).
3. Give each ticket its list of changed tests (M5, M7, m13), and fix the baseline (M9).
4. Apply the remaining Minors and the human call on `?seed`/`?level` (m12).
5. Run round 2 with fresh validators over the revised spec.

Rework estimate: one revision pass, then one validation round.

## 8. Ignored Instructions

None.

## 9. Final Verdict

Two Majors block the start (the ownership of `look/shell.ts`, and the size of the shell ticket), and both are about how the tickets are cut.

Verdict: REVISE

---

# Round 2 (2026-12-19)

The target is the revised `spec.md`, re-cut to 18 tickets. Two fresh `native:spec-to-pr:spec-design-validator` instances reviewed it: architecture+domain, and scope+execution. Context was round 1's report. Neither returned a Blocker. Merged, they found **1 Major (not blocking the start) and 30 Minors and Nits**. Under the verdict rules that is **GO**, with the Major as its condition. Every finding was then applied, and applying them re-cut the plan to **19 tickets**.

## Round 1 fixes confirmed

- M3: the clock isn't re-stamped (`sim.ts:371-377`, `:731-732`).
- M4: editable targets are exempt, and the name field stops propagation (prototype `index.ts:467-468`).
- M1, M6 and M8: ownership and the retune ticket.
- M5: grep finds exactly the cited `page.goto` sites.
- m4, m5 and m18: ray warming, `DataTexture`s and the phase exit.
- m12: the `location.search` gate. Its only reads are at `main.ts:178,184`.
- The two-ticket machine is coherent after its first ticket alone.

## Major (condition)

- **M1 · execution.estimate-realism.** Each half of the split shell ticket was still about twice the size of M2's largest L ticket (about 28 and 21 files, against M2's 10–11). **Applied:**
  - A new S **ticket 07, Shell plumbing**, carries everything that changes no behaviour: `look/shell.ts`, `shellTiming`, `stateSinceMs`, the no-op shell camera, `Session` → `RunTally`, `boot({ shell })` and `withShellOff()` on every direct-`goto` spec, and the colour amendment (docs only).
  - The remaining L tickets (now 08 and 09) are sized honestly, with a stop-at-green-units rule if a session runs out.

## Minors and Nits (all applied)

- **Architecture:**
  - `heroInPlay` on `SimOptions`; `entersTo` set before `go('entering')`.
  - `stateSinceMs` and `winLocked` in the dev snapshot, for `continueWin()`.
  - All screen locks live in the director, in sim time.
  - `hud.setCoins` and `snapshot().coins` per run; the coin assertions named.
  - Locks stated in ticks.
  - `levelMs` sampled in the `onChange` listener.
  - Every feel literal moved into `look/`.
  - `camera.updateMatrixWorld()` after the override.
  - `Session` renamed.
  - Colours: the prototype's CSS wins.
- **Domain:**
  - Colour departures from v2 listed.
  - The glossary term for the saved record must not collide with "the player" (the person).
  - Tally colour named.
  - The dev guest dropped from the glossary.
  - `confirmPlayer(commit)` runs the write before any `title` listener.
  - `hudVisible` total over all 11 states.
  - The `localStorage` getter guarded at boot.
  - Names cut by code points.
- **Scope and execution:**
  - Unlisted changed tests named:
    - direct `leaving → building` in four sim tests;
    - `director.test` and `chest-transition` iris timing;
    - `run-seed.test:59`;
    - `spikes-view:155,340-342`;
    - `generator.test:117-119`;
    - the level-stats candidates built from `slice(0, 9)`.
  - The prototype's deletion moved to acceptance.
  - `main.ts` merge order completed, and `look.test.ts:74` named.
  - Short real-GPU passes for tickets that edit the gated `gpu` specs.
  - Retune ticket sized "S if keep, M if retune".
  - Glossary and CLAUDE.md dev-tooling lines each given one owner.
  - Missing tests added: the Title lock, the HUD name tag, shell-on determinism.
  - The shell frame (logo, scrims, pulse) moved into the stand-in ticket, so the Title no longer waits on the Player screen.
  - Colour amendment landed first.
  - Level 10 booted pinned.
  - ABBA baseline via `git revert -m 1`, with `pnpm check`.

Verdict: GO
