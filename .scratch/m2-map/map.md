# Map: Doom Maze 3D, the way to milestone 2 (spikes, dual keys, first mummy)

Labels: wayfinder:map

## Destination

A milestone-2 spec at `.scratch/m2-slice/spec.md`, split into `ready-for-agent` tickets. The spec describes **levels 0–4** as v2 generates them, plus wall spikes (ADR 0003): floor and wall spikes arrive at level 2, dual keys are exercised from level 3, and the **first mummy** appears at level 4. Play stays on a desktop keyboard. The M1 end card moves to after level 4.

## Notes

- Domain: a 3D port of v2 (`../pip-maze-v-2`). Read `docs/v2-port-map.md`, v2's `CLAUDE.md`, and `GLOSSARY.md` (Hazard / Contact / Mummy / Grace / Telegraph). The M1 map, [Doom Maze 3D, the way to a first playable slice](../3d-slice/map.md), and its spec, [Milestone 1, the vertical slice](../m1-slice/spec.md), hold every decision this map builds on. Don't restate them.
- **Rules are fixed, presentation is free** (carried over from M1). Anything that changes a v2 rule gets its own ticket and an explicit human decision. M1's one exception is the contact blade (ADR 0002). M2 adds a second: wall spikes (ADR 0003).
- The `src/core` ports are clear work **outside** this map, and the spec just lists them as tickets: `grid-path`, the spike half of `HAZARD_TIMING`, and `mummy-ai` re-expressed as a tick-driven state machine on sim milliseconds (no tweens). Port them test-first and keep v2 parity, except for whatever the avoidance and kill-rule tickets decide.
- Dual keys need no ticket. M1 built them and unit-tested them on a synthetic level. Their 3D reveal is a detail the spec settles.
- The mummy is built like Pip: agents write it in bpy against the character contract in two passes (v1 blockout, then fidelity), and the human reviews it.
- The M1 `ready-for-human` sign-offs (02, 09, 11–15, 17) run **in parallel** with this map and don't block it. M1's [20: Frame-time headroom and a trustworthy bench](../m1-slice/issues/20-frame-time-headroom.md) is absorbed into this map's frame-budget ticket.
- Who builds: agents write TypeScript and bpy. The human owns rule, feel and art calls (mark them HITL).
- Skills: `grilling` + `domain-modeling` for grilling tickets, `prototype` for prototype tickets, `threejs-builder` for three.js patterns. Check r187 APIs via Context7 / `node_modules/three`.

## Decisions so far

<!-- one line per resolved ticket: [title](issues/NN-slug.md): gist -->

- [How does the spike read and telegraph in 3D?](issues/01-spike-in-3d.md): the floor spike ports at v2 parity (whole tile, lethal only while up). A new wall spike (ADR 0003) doubles the spikes as a post-pass with the same rule. No light. The look's shape is settled, and its numbers go to the spike look prototype.
- [Spike look prototype](issues/07-spike-look-prototype.md): the human-tuned preset is recorded as JSON: a 1.25 m floor spike with no decal, 6 wall spikes per side in a 0.35–1.0 m band, heavier dust and rumble. East–west wall spikes stay, and the telegraph works without a light.
- [How does a mummy avoid the contact blade?](issues/02-mummy-blade-avoidance.md): it doesn't. Mummies are blind to blades (ADR 0004), so the hero can lure them across one: a crossing kills a chasing mummy 29% of the time and a returning one 35%. Flames and both spikes keep v2's live-tile avoidance.
- [What kills: mummy meets hero by tile or by contact?](issues/03-mummy-kill-rule.md): contact. The two bodies, sharing `BODY_CAPSULE`, kill when they overlap at mid-step on any tick (ADR 0005). Grace and what the mummy does after a kill stay at v2 parity.
- [What is the mummy in 3D?](issues/04-mummy-in-3d.md): a hunched linen figure with geometry bandages, 17 bones (amended from 13 after the prototype, so elbows and knees bend) and five clips (`idle, walk, chase, alert, search`), its gait driven by step progress. The `CURSE` eyes are the only emissive and bloom from alert on. DOM "!"/"?" pops show through walls. A 300 ms crumble covers every death, with no `MUMMY_*` palette block and no intro beat.
- [Mummy look prototype](issues/10-mummy-look-prototype.md): the human-tuned preset is recorded as JSON (it becomes the starting `look/mummy.ts`). The stand-in was rebuilt from the human's concept references: a lean 2.1 m figure whose head lifts so the eyes read at the 65° pitch, ribs, a gaping jaw, clawed hands and spiral wraps. The eyes are lit on patrol (1.85) and hold above the alert peak in chase (5.35). Ticket 04 is amended to match.
- [What frame-time budget do spikes and a mummy need, and which headroom option pays for it?](issues/05-frame-budget.md): spikes and a mummy cost under about 0.5 ms, so M2 fits. The frame's hidden cost was 4× MSAA on the composer's second buffer, and making it single-sample takes 10.7 → 6.0 ms with identical output (taken). Bloom stays full resolution, shadows refresh every frame, and the first-coin hitch is accepted as a likely bench artefact. The bench now runs ABBA with a fenced GPU metric ([numbers](../../docs/perf/frame-budget.md)).
- [Does a mummy kill get its own death beat?](issues/09-death-by-mummy.md): a small one. The sim records a death cause, so a mummy kill flashes Pip `CURSE` (under bloom; the palette reservation is amended) and knocks Pip away from the mummy. Everything else in M1's sequence is shared. No grab, no camera beat, and afterwards the mummy behaves at v2 parity (its "?" Search at the kill spot is the beat).
- [Does the player see a mummy before it sees them?](issues/08-mummy-readability.md): only from 4–5 tiles south (1.2% of level-4 sightings; v2 showed every row, so it never had this blind spot). Aware off-screen mummies get DOM edge markers (`!`/`?` plus a chevron). Camera lead and south bias are rejected because they turn a chasing mummy's eyes away from the camera. The patrol glow stays 1.85.
- [Do levels 2–4's flames make the pool slots pop?](issues/11-flame-pool-load.md): a little, at most 1.5× the pressure of level 0 (which already averages 8 flames). The pool slots go from 4 to 6 at about 0.12 ms each, and the allocator stays as it is. On level 4 a firing flame in frame then lacks its pool 0.15% of the time, down from 1.42%. The agent made the call without a visual check.

- [Write the milestone-2 spec](issues/06-m2-spec.md): [the M2 spec](../m2-slice/spec.md) is written, validated twice (both rounds REVISE, every finding applied) and split into 20 tickets. Validation found that the frame-budget MSAA fix targets the wrong composer buffer (corrected on that ticket). ADR 0003 gained the spawn safe zone and round-to-nearest.

## Not yet specified

Nothing left. The destination is reached: the spec is split into `ready-for-agent` tickets.

## Out of scope

Later milestones, not this map: levels 5–8 (mummy scaling, and the cost of up to five mummies), the shell (Title / Player / Win scenes, `player-db`, character select), touch and the d-pad, Tutorial, Arena / boss, audio.
