# Write the milestone-3 spec

Type: task
Status: resolved
Blocked by: 01, 02, 03, 04, 05, 07, 08

## Question

Turn this map's decisions, plus whatever fog has graduated by then, into `.scratch/m3-slice/spec.md`. It should describe the milestone in the map's Destination (levels 5–10 with two or more mummies at once, levels 9–10 under ADR 0006, the run shell at v2 parity with its prototyped look, and the final Win returning to the Title), sliced finely enough for `ready-for-agent` tickets in `.scratch/m3-slice/issues/`, with the HITL art and feel work called out. Include the out-of-map work from the map's Notes as tickets: the `player-db` port, `MUMMY_CAPACITY` derived from every config, the e2e and route fixtures for levels 5–10, an NFR re-run of the bench at the maximum mummy count (7), and, from [What are levels 9 and 10?](04-levels-9-and-10.md), a HITL playtest of levels 8 → 9 → 10 that may retune the provisional configs, followed by ADR 0006's proof: the permanent append-identity test, the pinned 9–10 fixture and the health invariant. Validate the spec as M1's and M2's were before splitting it.

## Answer

**Written, validated and split.** The spec is [`.scratch/m3-slice/spec.md`](../../m3-slice/spec.md), with its tickets in [`.scratch/m3-slice/issues/`](../../m3-slice/issues/).

**Validation.** As for M1 and M2, it was validated with fresh `spec-design-validator` instances before splitting. Both rounds are in [the report](../../m3-slice/spec-validation.md).

- **Round 1** used 4 lenses: architecture, scope, execution and domain. The verdict was **REVISE**: no Blockers, 9 Majors (2 blocking the start) and 26 Minors and Nits.
  - The two Majors that blocked the start were the ownership of `look/shell.ts` and an L ticket too big for one session.
  - The other Majors:
    - the clock freeze would have re-stamped the hazard clock;
    - the shell keys would have swallowed typing in the name field;
    - several e2e specs that bypass the fixture or cross a chest were unlisted;
    - a playtest retune had no owner;
    - opening the levels broke tests nobody listed;
    - the tally needed a balance before the Player screen existed;
    - the ABBA baseline couldn't boot.
- **Round 2** used 2 instances: architecture with domain, and scope with execution. The verdict was **GO with conditions**: 1 Major and 30 Minors and Nits. The Major: each half of the split shell ticket was still about twice M2's largest. A plumbing ticket answered it.
- Every finding from both rounds is applied.

**The split: 19 tickets in three phases.**

- **The pack (01–05):** levels 0–8, levels 9–10, a shared skeleton, the sidestep, and eyes normalised by count.
- **The shell (06–15):**
  - `player-db`;
  - shell plumbing;
  - the Win replacing the end card;
  - the shell states with a dev `?shell=off` bypass;
  - the Player screen;
  - the Title and crane;
  - the Win's copy and push-in;
  - the rays;
  - Pip's `win` clip, then in game.
- **Measurement and acceptance (16–19):** the playtest, the retune and pin, the NFR re-run at seven mummies, and acceptance.
- HITL: the playtest (16) and acceptance (19). Sign-offs fall on 04, 05, 10–15.
- Critical path: 01 → 08 → 09 → 12 → 15 → 18 → 19.

**Human calls made while writing it (2026-12-19):**

- The level's hazard clock keeps running behind the Player and Title screens. The cost is that the first level's hazard phase depends on time spent in the shell. Every other level replays identically.
- Every Win but the Final Win is ordinary. v2's index-8 "THE FINAL CHAMBER AWAITS" is dropped with the boss.
- `?seed=` and `?level=` become dev-only. A production run always starts at level 0 on a fresh seed.

**Parity details settled in the spec, not on the map:**

- The shell's departures from v2 are listed in the spec. Colours follow the prototype, not v2.
- The colour amendment also names the `FIRE_HOT` error text and the Final Win's fire glow. It also corrects the glossary's "only pickups are gold".
- `player-db` is hardened past v2:
  - prototype-named and integer-like names;
  - names cut by code points;
  - reads that go through to storage;
  - malformed data, and a `localStorage` getter that throws, never block boot.

**Elsewhere on the map:** nothing changes. No fog graduates, and nothing is ruled out of scope.
