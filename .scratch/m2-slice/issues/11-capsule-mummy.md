# 11: The capsule mummy on level 4

Spec: [Milestone 2, spikes, dual keys and the first mummy](../spec.md)

**What to build:** Show the mummy as a greybox capsule and prove the level-4 mummy journeys in e2e. See the spec's _Render → Mummy (Greybox)_, _State machine → Programs at boot_ and _Acceptance_.

- Add a capsule view (0.8 × 2.1 m, coloured by state) through `mummyPosition`, built with `warmOnce` and registered with the per-level teardown. Add `look/mummy.ts` with the preset, and a `mummy` panel domain.
- Add the `G` overlay's contact circles.
- E2e on level 4: a contact kill (`died.cause.kind === 'mummy'`); a mummy lured onto a flame dies (`mummyDied.cause === 'flame'`).
- E2e on `?level=4`: no rig-guard violation, and programs at the post-boot baseline after the build, a death and a crumble.
- E2e: memory returns to its baseline after a pinned level 3 → 4 → restart cycle.

**Blocked by:** 10

**Status:** ready-for-agent

- [ ] Unit test: the capsule view warms at creation, and an empty view holds every program key
- [ ] The level-4 contact-kill, flame-lure, programs and memory e2e pass
- [ ] `pnpm check` and `pnpm test:e2e` pass

## Comments
