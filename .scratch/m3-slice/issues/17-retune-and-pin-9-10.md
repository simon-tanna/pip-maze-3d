# 17: Apply the playtest verdict and pin the 9–10 fixture

Spec: [Milestone 3, levels 5–10, the mummy pack and the run shell](../spec.md)

**What to build:** Apply ticket 16's verdict, then pin ADR 0006's fixture for indices 9–10. See the spec's _Playtest and retune_ and _Levels 9 and 10_ (proof, pinned).

- On **retune**: change everything the spec lists together (configs, ADR table, routes, capacities, the invariant run, the levels spec's slot count, the levels report, the spec's configs list).
- Either way: remove the `provisional` comment; write `tests/fixtures/generator-levels-9-10.json` with `scripts/make-generator-fixtures.mjs` from the main checkout (or with the v2 path given); every other fixture comes out byte-identical; a test deep-equals it.
- S on keep, M on retune.

**Blocked by:** 16

**Status:** ready-for-agent

- [ ] The verdict applied
- [ ] The fixture pinned, its test passing, other fixtures unchanged
- [ ] `pnpm check` and `pnpm test:e2e` pass

## Comments
