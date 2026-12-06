# Does a mummy kill get its own death beat?

Type: grilling
Status: resolved
Blocked by:

## Question

The rule is settled: [What kills: mummy meets hero by tile or by contact?](03-mummy-kill-rule.md) kills on contact, with grace and the mummy's afterwards at v2 parity (it keeps its state, and the hero leaves its sight). [What is the mummy in 3D?](04-mummy-in-3d.md) settled the mummy's look and clips (`idle, walk, chase, alert, search`, no attack clip). M1's death sequence (ticket 15: `CREAM` hit flash, knockback opposite the facing, collapse to `DEATH_TIMING.gone`, the respawn pop, the grace flicker, the HUD damage flash) is hazard-agnostic.

Decide whether a mummy kill:

- reuses M1's death sequence unchanged, or gets its own FX (for example a `CURSE` tint on the hit flash, a knockback away from the mummy, not opposite the hero's facing, or a grab or lunge on the mummy's side, which would need a clip);
- gets a camera beat (for example a hold or a push-in), within the rule that presentation never changes timing: everything has to fit inside `DEATH_TIMING`;
- changes what the mummy shows right after the kill, given it carries on its chase → last-seen → search path.

## Answer

**Yes, a small one: a mummy kill changes two things in M1's death sequence and leaves everything else shared.** Human call, two grilling rounds (Q1 option (b); everything else as recommended). This is all presentation: `DEATH_TIMING`, the gates, grace and the mummy's AI are unchanged. No ADR (each choice is easy to reverse).

### What v2 does (the baseline)

A mummy kill goes through the same `resetPip()` as every hazard kill: the same `BLOOD` flash, shake, knockback opposite the facing, and the same poof and pop. Nothing in the kill path knows what killed the hero.

### What changes for a mummy kill

- **Death cause (sim):** alongside `heroDiedAt()`, the sim records what killed the hero: a `kind` (flame, floor spike, wall spike, blade, mummy) and an optional `from: WorldXZ`. Only a mummy kill sets `from`: the killing mummy's mid-step position on the kill tick (the same position contact used). It's presentation data. Nothing in the simulation reads it.
- **Hit flash colour:** a mummy kill flashes Pip **`CURSE`** (the eyes' teal, not `CURSE_DARK`) instead of `CREAM`. The duration stays 80 ms (`look.hero.hitFlashMs`). The strength is its own value, `look.hero.curseFlash`, starting at **1.6** to make up for `CURSE` being darker than `CREAM`. It stays **under the bloom line of 2**, so it never glows like a pickup or the mummy's chase eyes, and its final value is set at sign-off. Implementation: today the `hero-rim` patch adds `rimColor * (rim + hitFlash)`, so the flash is `CREAM` only because the rim is. Give the flash its own `flashColor` uniform. A uniform, not a define, adds no program, so the rig guard's baseline holds.
- **Knockback direction:** a mummy kill knocks Pip 0.25 m (same distance, 110 ms cubic-out) along the vector **from the mummy's centre to the hero's**, not opposite the facing. That way a mummy that catches Pip from behind or the side doesn't knock Pip into or past it. If the two centres are within about 0.05 m, it falls back to opposite-facing. Flames, both spikes and blades keep opposite-facing (M1, signed).
- **Palette reservation:** amended to "curse teal only for mummies, and the hero's hit flash when a mummy kills them" in `CLAUDE.md` and [Art direction](../../3d-slice/issues/02-art-direction.md): a second exception, like the hero-carried flame's `FIRE_HOT`/`FIRE_CORE`.
- **Reduced motion:** the `CURSE` flash follows whatever M1's sign-off decides for the `CREAM` flash under reduced motion (ticket 15's open question). It gets no rule of its own.

### What stays shared (every killer)

The `BLOOD` screen flash (0.22, 300 ms), the 120 ms shake, the puff and its colours, the collapse to `gone`, the camera's hold on the death spot and its cut at `gone`, the respawn pop and the grace flicker.

### Not added

- **No mummy action at the kill:** no grab clip and no procedural lunge. The `chase` pose's raised arms already touch Pip when contact fires (ticket 04 put the hand tips at 0.54 m), and 270 ms leaves no room for a separate beat to read.
- **No camera beat:** a push-in or hold inside 270 ms would be over before it could be seen, and a longer hold would change the timing.

### The mummy after the kill (v2 parity)

`hero()` is null while the hero is dying, so the mummy's `lastSeen` freezes on the kill tile. It finishes its step there, finds itself at its goal with no hero in sight, and enters **Search**: the "?" pop, the head swivel and the 1.2 s eye fade. That "?" at the kill spot is the after-kill beat. Then it returns, or it gets alerted again if it spots the respawned hero, with the spawn safe zone holding it off. For up to 270 ms the mummy's body may overlap Pip's collapsing body. The away-from-mummy knockback reduces that, and the rest is accepted.

### For the spec

- The sim exposes the death cause (`kind`, optional `from`) beside `heroDiedAt()`. Unit test: a mummy kill records the mummy's mid-step position; a hazard kill records no `from`.
- `@render/hero` derives the flash colour and knockback vector from the cause. Unit tests: a mummy approaching from behind knocks Pip away from it (not opposite the facing); coincident centres fall back to opposite-facing; a `CURSE` flash leaves the program count unchanged.
- `look/hero.ts` gains `curseFlash` (1.6, range 0–1.99).
