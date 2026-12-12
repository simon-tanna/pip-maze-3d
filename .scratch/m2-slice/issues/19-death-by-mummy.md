# 19: Death by mummy

Spec: [Milestone 2, spikes, dual keys and the first mummy](../spec.md)

**What to build:** A mummy kill flashes Pip `CURSE` and knocks Pip away from the mummy. See the spec's _Render → Death by mummy_ and map ticket 09.

- A `flashColor` uniform in the `hero-rim` patch (no new program). `look.hero.curseFlash` 1.6 (range 0–1.99). The knockback runs along `hero − from`, falling back to opposite-facing within 0.05 m.
- The `CURSE` flash goes through the same reduced-motion gate as `CREAM` (see M1 ticket 15's open question).
- Expose the flash colour and strength through `__game`.
- Amend `palette.json`'s `$comment` reservation and the M1 art-direction issue.

**Blocked by:** 11

**Status:** resolved

- [x] Unit tests: from behind, the knockback goes away from the mummy; coincident centres fall back to opposite-facing; the program key is unchanged
- [x] E2e on level 4: a contact kill shows the `CURSE` flash
- [x] `pnpm check` and `pnpm test:e2e` pass
- [x] Human sign-off on `curseFlash`

## Comments

- 2026-12-12 (agent): done on `ticket/19-death-by-mummy` (reset onto `ticket/11-capsule-mummy` because 11 was being merged, then merged `main`). **Rig** (`src/render/hero.ts`): `heroFrame` now carries `cause` (`sim.heroDeathCause()`). `knockback(hero, facing, cause, m)` replaces `knockback(facing, m)`: a mummy kill pushes along `hero − from` (normalised, full `knockbackM`), and anything else, or centres within `KNOCKBACK_FALLBACK_M` (0.05), pushes opposite the facing. The `hero-rim` patch gains a `flashColor` uniform (`rimColor * rim + flashColor * hitFlash`; the rim stays `CREAM`), so the program key and source are fixed. A mummy kill flashes `CURSE` at `look.hero.curseFlash` (1.6, range 0–1.99), anything else `CREAM` at `hitFlash`, both over `hitFlashMs`. **Reduced motion:** both colours go through one gate, `HIT_FLASH.underReducedMotion` (exported, `true` = M1's current behaviour, the flash still plays). M1 ticket 15's sign-off flips that one value for both. **`__game`:** `heroView.fx()` now reports `flashColor` (`'CREAM' | 'CURSE'`) beside `flash` (the strength). **FX:** the death puff (`fx.ts`) uses the same knockback, from `died.cause`, so it lands where Pip collapses. **Docs:** `palette.json`'s `$comment` reservation and `3d-slice/issues/02-art-direction.md` amended (CLAUDE.md already had it).
  - **Tests:** new `tests/unit/hero-mummy-death.test.ts` (11): `knockback` per cause (hazard opposite-facing; a mummy from behind and off-axis pushes away; offsets 0 / 0.01 / 0.049 fall back, 0.051 doesn't); the drawn hero's position after `knockbackMs` for each; `CURSE` vs `CREAM` flash, strength and the live `flashColor` uniform; the reduced-motion gate is shared; the program key, `material.version` and the patched fragment source are identical across a `CREAM` and a `CURSE` flash; `heroFrame` reads the cause. **E2e:** `mummy.spec.ts`'s level-4 contact test now checks the frame after the kill shows `{ flashColor: 'CURSE', flash: 1.6 }` (and the existing programs-at-baseline check after the death still holds). **Changed expectation on purpose:** `hero-death.test.ts`'s "no death yet" `fx()` now includes `flashColor: 'CREAM'`.
  - **Results:** `pnpm check` 668 unit tests pass (1 skipped); one full run had a single unrelated unit failure under machine load that didn't reproduce in 4 reruns. Full `test:e2e` through the lock after merging `main`: 67 passed, 8 skipped. The log's `[rig-guard] programs 33→34` line fires only as `post-identity.spec.ts` (gpu) starts, as noted on ticket 09. Not done: the human sign-off on `curseFlash`.
- 2026-12-12: Merged into `main` (2e290ca). On `main`: `pnpm check` (668 unit tests) and `pnpm test:e2e` (67/75 passed, 8 skipped) pass.
- 2026-12-12: Human sign-off given by the user on the curse flash (`look.hero.curseFlash` 1.6). Resolved.
