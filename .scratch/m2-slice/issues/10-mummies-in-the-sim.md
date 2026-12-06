# 10: Mummies in the simulation

Spec: [Milestone 2, spikes, dual keys and the first mummy](../spec.md)

**What to build:** Level 4's mummy lives in the sim: it ticks, dies on hazards, and kills the hero on contact. See the spec's _Mummies_ (deaths, landing re-check, contact, events, dev sim) and ADRs 0004–0005.

- Build mummy controllers from `MummyTrap`s on load, ticked in step 3 in trap order, with `ctx` from the sim (`isLiveForMummy` excludes blades).
- Mummy deaths: on landing, on a go-live on its logical tile, and from blade contact mid-step (step 4).
- A surviving mummy landing re-checks the hero against **flames only** (strict v2 parity).
- Hero–mummy contact in step 4 (centres under 0.8 m, gated). A mummy kill sets `DeathCause.from`.
- Events `mummyState`/`mummyDied` (`atMs`). `sim.mummyPosition(index, alpha)`, with `index` stable after deaths. `__game.sim.mummies()` and `mummiesOff`. `hazardsOff` also stops mummy kills.
- Add a headless self-thinning harness (a script plus a unit-test smoke run): 100 level-4 seeds, the hero walking the fair route with hazards off for them. It reports the share of seeds where the mummy leaves patrol, and the share where it dies on a blade within 60 s, split into chase and return.

**Blocked by:** 08, 09

**Status:** ready-for-agent

- [ ] Unit tests: each death path; a mummy dies on a go-live during the hero's dying window; a chest landing on the same tick as mummy contact resolves as death
- [ ] Unit tests: the ADR 0005 head-on swap is caught; neighbours never touch; grace blocks contact; a mummy kill records the mummy's mid-step `from`
- [ ] Unit tests: the landing re-check kills a hero standing in a live flame; it skips spikes; a dying landing doesn't re-check
- [ ] Unit tests: determinism (two sims give identical traces); hit-stop freezes mummies; a pinned headless blade lure kills a mummy
- [ ] The harness runs, and its first numbers are in the comments
- [ ] `pnpm check` and `pnpm test:e2e` pass

## Comments
