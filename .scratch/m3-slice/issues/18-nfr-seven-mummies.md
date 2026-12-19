# 18: NFR re-run at seven mummies

Spec: [Milestone 3, levels 5–10, the mummy pack and the run shell](../spec.md)

**What to build:** Measure M3 on real Metal: frame time over a full shell-on run, the appearance burst, the level-10 bench with the shared skeleton's saving, load to the Player screen, programs and memory. See the spec's _Non-functional requirements_.

- Rewrite `nfr.spec.ts` to run levels 0–10 with the shell on, pressing through each Win; measure p95 uncapped and capped, and load to `data-ready`.
- The appearance burst: level 10's start under the iris, and a pinned walk past several mummies.
- `bench.spec.ts` gains a level-10 pass (`fencedL10Ms` and the pack's share). One ABBA against `main` with ticket 03's merge reverted (`git revert -m 1`); `pnpm check` on the baseline first.
- A level-10 Final Win → Title → new run memory cycle.
- A quiet machine: hold the e2e lock for each run, start only when nothing else runs, record `uptime`. If none can be had, hand the capped run to ticket 19.
- Record the results in `docs/perf/frame-budget.md`.

**Blocked by:** 03, 10, 11, 13, 15, 17

**Status:** ready-for-agent

- [ ] Frame time, burst, load, programs and memory measured and recorded
- [ ] The level-10 bench and the ABBA recorded
- [ ] A failed burst opens a diagnosis ticket outside M3
- [ ] `pnpm check` passes

## Comments
