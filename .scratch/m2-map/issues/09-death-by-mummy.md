# Does a mummy kill get its own death beat?

Type: grilling
Status: open
Blocked by:

## Question

The rule is settled: [What kills: mummy meets hero by tile or by contact?](03-mummy-kill-rule.md) kills on contact, with grace and the mummy's afterwards at v2 parity (it keeps its state, and the hero leaves its sight). [What is the mummy in 3D?](04-mummy-in-3d.md) settled the mummy's look and clips (`idle, walk, chase, alert, search`, no attack clip). M1's death sequence (ticket 15: `CREAM` hit flash, knockback opposite the facing, collapse to `DEATH_TIMING.gone`, the respawn pop, the grace flicker, the HUD damage flash) is hazard-agnostic.

Decide whether a mummy kill:

- reuses M1's death sequence unchanged, or gets its own FX (for example a `CURSE` tint on the hit flash, a knockback away from the mummy, not opposite the hero's facing, or a grab or lunge on the mummy's side, which would need a clip);
- gets a camera beat (for example a hold or a push-in), within the rule that presentation never changes timing: everything has to fit inside `DEATH_TIMING`;
- changes what the mummy shows right after the kill, given it carries on its chase → last-seen → search path.
