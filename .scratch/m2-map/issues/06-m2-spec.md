# Write the milestone-2 spec

Type: task
Status: resolved
Blocked by: 01, 02, 03, 04, 05, 07, 08, 09, 10, 11

## Question

Turn this map's decisions, plus whatever fog has graduated by then, into `.scratch/m2-slice/spec.md`. It should describe the slice in the map's Destination (levels 0–4: floor and wall spikes, dual keys exercised, the first mummy, the end card after level 4), sliced finely enough for `ready-for-agent` tickets in `.scratch/m2-slice/issues/`, with the HITL art and feel work called out. Include the out-of-map core ports as tickets: `grid-path`, the spike half of `HAZARD_TIMING` (floor and wall spikes share it), the wall spike post-pass in the generator (ADR 0003), and a tick-driven `mummy-ai`. Validate the spec as M1's was before splitting it.

## Answer

**Written, validated in two rounds, and split.** [Milestone 2, spikes, dual keys and the first mummy](../../m2-slice/spec.md) is `ready to split`, and its 20 tickets are in [`m2-slice/issues/`](../../m2-slice/issues/): a greybox spine (01–12), art and feel passes (13–19), and acceptance (20). Each ticket is `ready-for-agent` except acceptance (`ready-for-human`).

### Validation

- **Round 1** (4 fresh validators: architecture, scope, execution, domain): REVISE. It raised 4 blocks-start Majors:
  - The MSAA fix targets the wrong composer buffer (see below).
  - The draft tick order let a same-tick chest landing cancel a death.
  - The wall-spike eligibility missed the spawn safe zone, so `isFair` would throw.
  - Opening levels 2–4 couldn't leave the build green as scoped.
- **Round 2** (2 instances over the 4 lenses): REVISE on 1 blocks-start Major: the level-opening ticket had to own the route fixtures and a dev `?last=N` override.
- Every finding from both rounds is applied. No round 3 was run: the remaining fixes were concrete.

### What this changed elsewhere on the map

- **[What frame-time budget do spikes and a mummy need, and which headroom option pays for it?](05-frame-budget.md) is corrected in its comments.**
  - In three r187 the scene renders into `renderTarget2`, so `renderTarget2.samples = 0` would strip the scene's MSAA.
  - The intent stands. Spec ticket 01 applies it to the right buffer, gated on pixel identity, and re-benches.
  - The 10.7 → 6.0 ms figure is unproven until then. M2 fits either way.
- **ADR 0003 is amended:** wall spikes stay out of the spawn safe zone, the route is `safeRoute`, and the 60% rounds to nearest, like v2's own split (human).

### Human calls made in this session (2026-12-06)

- The key-2 reveal stays at v2 parity: no toast and no marker.
- Mummies freeze in `leaving`.
- The wall-spike route share rounds to nearest.

### Parity details the validation surfaced (now in the spec)

- v2's first chase step comes 800 ms after the spot, not 350 ms.
- A bounce tick takes no step.
- `avoid` vetoes intermediate tiles only.
- A surviving mummy landing re-checks the hero against flames only (v2's `checkHazards`).
