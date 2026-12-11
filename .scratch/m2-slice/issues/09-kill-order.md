# 09: Kill order and death cause

Spec: [Milestone 2, spikes, dual keys and the first mummy](../spec.md)

**What to build:** Restructure the sim's `update` into the spec's five-step tick order and add `DeathCause`, before mummies exist. See the spec's _Simulation → Kill order and death cause_.

- Steps 1–4 run every tick. Remove M1's early returns while dying and after a kill. Only the hero's own checks are gated, and the first hero kill in a tick wins.
- Add `DeathCause` (`kind`, optional `from`), carried by `died.cause` (replacing `died.hazard`) and `sim.heroDeathCause()`. Update its consumers: `blades-kill.spec.ts`, `acceptance.spec.ts`, `sim-blades.test.ts`, `src/render/fx.ts`.

**Blocked by:** 07

**Status:** resolved

- [x] Unit tests: a chest landing on the same tick as a go-live or blade contact resolves as death; a key landing on the same tick as a contact kill isn't collected; a hazard kill records no `from`
- [x] M1's chest/death and blade-before-landing tests stay green
- [x] `pnpm check` and `pnpm test:e2e` pass

## Comments

- 2026-12-06 (agent): done on `ticket/09-kill-order` (reset onto `ticket/07-wall-spikes-kill`, then merged `main`). **Sim:** `DeathCause { kind: TileHazardType | 'blade' | 'mummy'; from?: WorldXZ }` exported from `src/game/sim.ts`; `died.cause` replaces `died.hazard`; `sim.heroDeathCause()` returns this level's latest cause (null before a kill, reset on `load`), also on `__game.sim` (`dev-sim.ts`). `kill(cause)` sets it; hazard kills pass `{ kind }` with no `from`. **Tick order:** `update()` is now a straight five-step sequence with no early returns: `ticks++` + `updateDeath()` (step 1, no longer returns a lock flag) → `updateTileHazards()` (2; its doc names where ticket 10's mummy go-live kills go) → a `// 3. (ticket 10)` placeholder line → `contactPass()` (4; blades vs hero now, ticket 10 appends blades vs mummies, then mummies vs hero) → `updateHero()` (5; returns early while `death`). Gating stays in `killable()` (which includes `!death`), so the first hero kill in a tick wins. Behaviour for M1 is unchanged (no existing assertion changed except the payload rename). **Tests:** new `tests/unit/sim-kill-order.test.ts`: cause per kind (flame, floorSpike, wallSpike, blade) with no `from`, `heroDeathCause` reset on load; chest landing on a go-live tick and on a blade's first-contact tick resolve as death; key landing on a contact-kill tick isn't collected; a go-live and a first blade contact on one tick record one death, cause flame. Blade phases are found by search so the first contact falls exactly on the landing tick; mutation-checked (moving the contact pass after the landing, or dropping the go-live re-check, fails 4 tests). Expectations changed on purpose (payload rename only): `sim-blades.test.ts`, `sim-spikes.test.ts`, e2e `blades-kill` (logs the whole cause and checks `__game.sim.heroDeathCause()`), `acceptance`, `dual-keys`, `spikes-kill`, `wall-spikes-kill` (log `cause.kind`). `src/render/fx.ts` needed no change: its `died` listener never read `hazard` (ticket 19 will read `from` for the knockback there and in the hero rig).
- 2026-12-12: Resolved. Merged into `main` (85f8557), conflict-free. On `main`: `pnpm check` (593 unit tests) and `pnpm test:e2e` (63/69, 5 skipped, 1 load flake) pass. Load flake: `pickups-hud.spec.ts:153` reduced-motion pop test (context-teardown timeout) failed in the full run and passed 7/7 on a 1-worker rerun. The e2e log's `[rig-guard] programs 30→31` fires only as `post-identity.spec.ts` starts (chromium and gpu), so it comes from the legacy post chain that spec builds, not from the game.
