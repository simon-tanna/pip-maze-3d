# 12: Mummy pops and edge markers

Spec: [Milestone 2, spikes, dual keys and the first mummy](../spec.md)

**What to build:** DOM "!"/"?" pops over the mummy, and edge markers for aware off-screen mummies. See the spec's _HUD and overlays_ and map ticket 08.

- `main.ts` injects `projectPoint` (NDC + `behind`), `canvasRect()`, the mummy head and eye accessor, and the pop and edge tunables. Colours come from `--curse` and `--ink`. `src/ui` stays free of three.js and `@render`.
- A pure `edgePlacement(ndc, behind, rect, inset)` in `src/ui`.
- Pops: 34 px, a 28 px rise over 600 ms Cubic-out, `popLift` 0.25 m. Markers: `edgeInset` 34, `edgeSize` 34, for aware mummies only. Reduced motion: a fade with no rise, and static markers.

**Blocked by:** 11

**Status:** ready-for-agent

- [ ] Unit tests: `edgePlacement`, including the behind-camera flip; the marker rule (aware and off-screen → marker; patrol → none; hand-over in frame); pop timing, with reduced motion
- [ ] The layering test passes (no three.js or `@render` in `src/ui`)
- [ ] `pnpm check` and `pnpm test:e2e` pass

## Comments
