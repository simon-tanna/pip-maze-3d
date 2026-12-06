# 07: Wall spikes kill

Spec: [Milestone 2, spikes, dual keys and the first mummy](../spec.md)

**What to build:** Wall spikes run on the shared whole-tile path with the floor spike's timing, and get a greybox view. See the spec's _Spikes_ and ADR 0003.

- `levelSpikes` includes wall spikes (kind `wallSpike`). The sim's checks are unchanged from 04.
- The greybox view draws wall spikes as two boxes facing each other along `axis`.
- Add the e2e: die on a known wall spike (on a level 2 or 3 seed).

**Blocked by:** 04, 06

**Status:** ready-for-agent

- [ ] Unit test: a wall spike kills only while `up`, with the same gates and go-live re-check as a floor spike
- [ ] The wall-spike e2e passes
- [ ] `pnpm check` and `pnpm test:e2e` pass

## Comments
