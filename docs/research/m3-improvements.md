# M3 improvements survey: levels 5–8

Research for map ticket [What improvements do comparable maze and dungeon games make in their later levels, and which fit this port?](../../.scratch/m3-map/issues/01-improvements-survey.md). Written 2026-12-19 on the throwaway branch `research/m3-improvements`.

**Scope.** Presentation and player aids only. No new obstacles (hazards, enemy kinds, route mechanics) and no rule changes: both were ruled out by the human on 2026-12-19 (map, _Out of scope_). The patterns below are generic. None of them copies another game's content, names, art or levels.

**What levels 5–8 add** (`src/core/generator.ts`, `LEVEL_CONFIGS[5..8]`): 2, 3, 4 and 5 mummies; 19, 21, 23 and 25 traps; 3 rooms, then 4 from level 6; patrol range 4–5 on level 7 and 5–6 on level 8. The chamber stays 40 × 15 tiles (`MAP_COLS`, `MAP_ROWS`). The camera shows only part of it: the M1 prototype measured 7–11 tiles east and west of the hero and 3 north and south (`.scratch/3d-slice/issues/01-camera-and-input.md`). So with five mummies on the map, most of them are off screen most of the time.

## The constraints each candidate is judged against

| Constraint                                                                                                                                                                                                                                                                         | What it means for an improvement                                                                                                                                                                                                                                           | Source                                                                                                                 |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| **Fixed-yaw north chase, 1:1 input.** The camera never rotates. The player needs at least 5 clear tiles of lookahead for the 500 ms telegraph at 120 ms a tile.                                                                                                                    | North is always screen-up, so a north-up map needs no rotation. Anything drawn over the upper middle of the screen eats the lookahead.                                                                                                                                     | `.scratch/3d-slice/issues/01-camera-and-input.md`; `src/render/look/camera.ts`                                         |
| **Authoring palette and reservations.** Every colour comes from `palette.json`. Gold is for pickups only, curse teal for mummies only (and the hero's mummy-kill flash), fire for hazards and telegraphs only, steel for blades and spikes only. The floor is the darkest surface. | A threat cue may use `CURSE`. An objective cue in `GOLD` points at a pickup, so it is defensible, but it needs a human call. A per-depth tint must be a palette colour or a ramp step. `no-colour-literals.test.ts` fails on any literal.                                  | ADR 0001; `.scratch/3d-slice/issues/02-art-direction.md`; `src/render/palette.json`                                    |
| **Lighting mood.** "The torch adds warmth and focus, never visibility, so darkness never decides whether a hazard is fair." Background is `INK`, with no fog.                                                                                                                      | Darker deep chambers are a mood grade, never a visibility mechanic. Limited sight radius is out.                                                                                                                                                                           | `.scratch/3d-slice/issues/02-art-direction.md` (Lighting mood)                                                         |
| **Fixed light rig, stable programs.** 9 lights (key, hemisphere, torch, 6 pools), created at boot. Only intensity, colour and position change. `rig-guard` checks every frame that the light count and `renderer.info.programs.length` hold their baseline.                        | Per-level changes to light intensity or colour, env intensity, vignette or bloom strength are fine: they are uniforms. Adding `scene.fog` mid-run is not. In three r187, fog presence and type are part of the program key (`WebGLPrograms.js`: `fog: !! fog`, `fogExp2`). | `src/render/lights.ts`; `src/render/rig-guard.ts`; `node_modules/three/src/renderers/webgl/WebGLPrograms.js` (0.187.0) |
| **Seed determinism.** Nothing level-visible uses `Math.random`.                                                                                                                                                                                                                    | New per-level variation draws from a `tileRng` stream of its own (decor uses offsets 500, 1500, 2500; hazards use 1000). `planDecor` must keep matching v2 seed for seed (`tests/unit/decor.test.ts`).                                                                     | `src/core/decor.ts`; `src/core/generator.ts` (`tileRng`)                                                               |
| **DOM HUD in `#hud`.** It sits outside the post chain. `src/ui` never imports three.js: projection is injected. Top-left holds the chamber title and coins, top-right the key slots, the centre the toast. Mummy pops and edge markers are DOM too.                                | Aids are DOM. A minimap is a 2D canvas or SVG in `#hud`, not a second WebGL render. They run on the injected sim clock and honour `reducedMotion()`.                                                                                                                       | `src/ui/hud.ts`; `src/ui/mummy-marks.ts`; `CLAUDE.md`                                                                  |
| **Frame budget.** About 10.8 ms fenced GPU on the M3 at 1080p. Each pool slot costs about 0.12 ms, the whole mummy 0.09 ms. Bloom costs about 1.0–1.2 ms. Benches run ABBA.                                                                                                        | DOM aids cost no GPU time. Anything that adds draws (props, particles) or a render pass needs an ABBA bench. A second scene render for a minimap would roughly double the scene cost.                                                                                      | `docs/perf/frame-budget.md`                                                                                            |
| **Scope.** The shell (title, player and win scenes, `player-db`), audio, touch and the tutorial belong to later milestones.                                                                                                                                                        | Anything that needs persistence or a between-chamber scene pulls shell work forward.                                                                                                                                                                                       | `.scratch/m3-map/map.md` (Out of scope)                                                                                |

## What the wider practice says

- **Pacing is a wave, not a ramp.** Valve's _Left 4 Dead_ AI talk sets the goal of "dramatic game pacing" because "constant, unchanging combat is fatiguing" and "long periods of inactivity are boring". Its director cycles Build Up → Sustain Peak → Peak Fade → Relax, and keeps a minimal threat population for 30–45 s in Relax ([Booth 2009, slides](https://cdn.fastly.steamstatic.com/apps/valve/2009/ai_systems_of_l4d_mike_booth.pdf)). Changing threat populations here would be a rule change. The presentation lesson does carry over: a quiet beat between chambers, and a clear signal of a level's intensity on entry. Schell's "interest curve" lens makes the same point about rises, peaks and rests (J. Schell, _The Art of Game Design: A Book of Lenses_, 2008).
- **Depth difficulty usually changes numbers the player can't see.** In the arcade maze reference case, level-to-level difficulty is a table of speeds and fright times: "By the fifth level, Pac-Man is moving at full speed…", and fright time shrinks until "they no longer turn blue at all" ([Pittman, _The Pac-Man Dossier_, Table A.1](https://pacman.holenet.info)). v2's `LEVEL_CONFIGS` works the same way (more mummies and traps, longer patrols), so it falls to the presentation layer to make depth _felt_.
- **Minimaps trade spatial learning for efficiency.** In a randomized study, minimaps "perform better with respect to navigational efficiency", while turn-by-turn aids slow the development of spatial knowledge ([Khan & Rahman, _Rethinking the Mini-map_, IJHCI 2018](https://cs.brown.edu/~nkhan6/docs/khan_rahman_ijhci17.pdf)). These chambers are procedural and played once each, so there is little long-term spatial learning to lose. The efficiency side of the trade dominates, as long as the map doesn't _solve_ the chamber (no route highlighting).
- **Minimap placement.** In a 66-game sample, fast-paced games tend to put the minimap on the left, because it gets more visual attention, and close to the core gameplay. The author also advises against covering essential playfield unless the map can be toggled ([Sliwinski, _Where should we place the mini map?_, Game Developer, 2013](https://www.gamedeveloper.com/disciplines/-where-should-we-place-the-mini-map-)). A common variant starts the map blank and reveals tiles as they are seen ([fog-of-war pattern notes](https://www.math.vu.nl/~eliens/demo/pattern-fogofwar.html)).
- **Accessibility guidelines that bear on aids** ([Game Accessibility Guidelines, full list](https://gameaccessibilityguidelines.com/full-list/)):
  - "Ensure no essential information is conveyed by a fixed colour alone" (basic): threat and objective cues need a shape, not only a tint.
  - "Indicate / allow reminder of current objectives during gameplay" (intermediate).
  - "Avoid flickering images and repetitive patterns" (basic): limits pulsing threat glows.
  - "Provide an option to turn off / hide all non interactive elements" (advanced): argues for toggles on new HUD elements.
  - "Ensure no essential information is conveyed by sounds alone" (basic): audio is out of M3 anyway, so threat cues must be visual.

## Shortlist (ranked)

Costs: **S** is a ticket or less, mostly DOM or look values. **M** is two or three tickets, or a bpy bake or bench. **L** is new modelled assets plus benches.

### 1. Edge markers that scale to a crowd (S)

**What.** Today each aware off-screen mummy gets its own "!" or "?" marker pinned `edgeInset` px inside the canvas edge (`mummy-marks.ts`, `edgePlacement`). Nothing separates two markers on the same ray. With 3–5 mummies, which is likely after a lure or once several patrols notice Pip, markers stack and hide each other. Change: spread markers that fall within about one `edgeSize` of each other along the edge, or merge them into one marker with a count. Scale each marker's size or opacity by path distance (`grid-path.ts`), so the nearest chaser reads first.

**Why.** It is the aid most directly tied to the levels 5–8 problem: several threats the camera can't show. It extends a system the human has already signed off.

**Constraints.** DOM, `CURSE` fill with `INK` stroke (allowed: it's a mummy signal), the shape carries the meaning (passes the colour-alone guideline), and no GPU cost. Path distance is a pure `src/core` query, so it is unit-testable. It should wait for, or agree with, map ticket 04 (mummy crowding), because whether mummies overlap affects how markers group.

**Main risk.** Low. Distance scaling must not pulse (flicker guideline): change size in steps, not continuously.

### 2. Depth grade: per-chamber look overrides (S)

**What.** A small table of look overrides per level, eased in during `building`, that deepens the mood with depth. Candidates: key light a little lower and cooler within the palette (`SAND` → `STONE_LIGHT` as `LIGHT.KEY`), hemisphere and env intensity down a step, vignette darkness up a step, the torch a little warmer and stronger so the hero's pool carries more of the frame.

**Why.** It is the cheapest way to make deeper chambers feel different without touching a rule. All of it goes through `look/` values that render code already reads every frame (`lights.ts` sets `hemi.intensity`, `torch.intensity` and the rest from `look.lights` each update).

**Constraints.** These are uniforms only, with no light added or toggled, so `rig-guard` stays green and there is no GPU cost. Every colour comes from a palette name. Bounded by the binding lighting rule ("never visibility"), by "the floor is the darkest surface", and by lit surfaces staying under the bloom threshold.

**Main risk.** Readability and fairness. It needs a HITL look pass at levels 7–8 with 5 mummies and wall spikes in view, plus a check that telegraphs still read at the 5-tile lookahead. It is an art call for the human.

### 3. Chamber title beat on entering (S)

**What.** As the iris opens, a large centred "CHAMBER 7" card (display font) with a smaller second line, for example "OF 9" and the mummy count, shown for about 1.2 s and then folded into the existing top-left title. It never holds input: `entering` already gates for `irisMs` (420 ms), and the card fades while play starts.

**Why.** It is the "short beat on entering a new depth" from the ticket, and the Relax/Build Up signal from the pacing literature. Telling the player "four mummies here" up front is information they would get anyway in the first seconds of play.

**Constraints.** DOM, palette CSS variables, the HUD's toast machinery (`toastOpacity`, sim clock), and reduced motion skips any rise. Nothing sits over the hero or the northern lookahead (place it upper-centre and keep it small, or fade it before input unlocks). The generator keeps the spawn zone clear (`SPAWN_SAFE_RADIUS` = 2), so the first steps are safe while it fades.

**Main risk.** Low. If the human wants per-chamber names, they must come from a seeded table (`levelSeed`) and be original words, not borrowed ones.

### 4. Run stats: death counter and run timer (S)

**What.** Count deaths (the sim already emits them: `respawned`, `heroDeathCause`) and run time on the **sim clock** (it pauses with the game, as `levelMs` does). Show both, per chamber and in total, on the end card next to `COINS` (`src/ui/screens.ts`). Optionally show a small deaths readout under the coin panel during play.

**Why.** With 5 mummies, levels 7–8 are where deaths pile up. A count gives the full run a score to beat without changing any rule, and a timer rewards clean routes. It is the cheapest replay hook available.

**Constraints.** DOM, palette variables, sim time only (never wall clock, so pause and replay stay deterministic). No persistence: best times and `player-db` are shell work for a later milestone.

**Main risk.** Tone. A death count can read as shaming, so frame it neutrally on the end card and keep the in-play readout optional.

### 5. Fog-of-war minimap (M)

**What.** A north-up 2D canvas in `#hud`, bottom-left, at about 4 px a tile (160 × 60 px for 40 × 15). Tiles reveal as they come into camera view or within N tiles of Pip, and stay revealed. It shows walls and floor in muted `STONE`/`FLOOR` tones, Pip, and the keys and chest in `GOLD` once seen. It **does not** show mummies or hazards, and never highlights a route. It redraws only on a step or a reveal.

**Why.** Four rooms and fewer loops (`loopFactor` 0.10–0.15) make levels 6–8 the most labyrinthine, and dodging chasers makes it easy to lose track of where the key was. The research favours minimaps for efficiency. One-shot procedural chambers lose little by trading away spatial learning.

**Constraints.**

- The fixed north-up camera means no rotation mismatch.
- Bottom-left sits behind the hero (south), away from the northern lookahead, on the attention-favoured side.
- DOM canvas, so no WebGL pass and no frame-budget cost. Do not render the scene a second time.
- Reveal state is derived from the seeded level and the hero's path, so it stays deterministic.
- Colours: gold for pickups is allowed. Mummies stay off the map, which keeps curse teal and the difficulty out of it.

**Main risk.** Difficulty creep and attention split. A map showing mummies is a radar, which changes difficulty, so that needs a human call and probably counts as out of scope. The "what is revealed" rule needs a design ticket. It needs a toggle (accessibility guideline) and a HITL check that glancing at it doesn't cost deaths.

### 6. Deeper dressing from the existing decor kit (S–M)

**What.** Scale the 3D-only decor with depth: vine `spanChance` and `curtainChance` (`src/core/decor.ts`, `look.decor`, read at level build), and perhaps moss coverage, so chambers 5–8 look older and more overgrown. Leave v2's `planDecor` kinds and `DECOR_CHANCE` alone, so the v2 fixture still matches.

**Why.** It adds visible variety by depth with assets that already exist and are already budgeted (`docs/perf/vines-bench.md`).

**Constraints.** Seeded through the existing `CURTAIN_STREAM`/`SPAN_STREAM`. Decor stays off the critical path, traps, patrols, keys, coins and the spawn zone (`decorAvoid`). The hierarchy (decor below pickups) still applies, so the vines must not hide a telegraph. It needs an ABBA bench at the densest setting.

**Main risk.** Occlusion and readability in narrow corridors, plus perf if densities climb. Bench before committing values.

### 7. Objective cue: edge marker for the next objective, once seen (S)

**What.** Reuse `edgePlacement` to pin a small gold key or chest glyph at the canvas edge, pointing to the next uncollected key (then key 2, then the chest), but only after that object has been on screen once. It answers "where was the key?" without solving the maze.

**Why.** It is the guideline's "reminder of current objectives", and a cheaper alternative to the minimap (it covers much of the same need). With several chasers pushing Pip off course, the key's direction gets lost.

**Constraints.** DOM, no GPU cost. Gold marks a pickup, so it is inside the letter of the reservation, but the human should confirm a HUD pointer counts. The shape (key or chest glyph) carries the meaning.

**Main risk.** It can make the chamber trivial if shown before discovery. "Once seen" is the guard. It overlaps the minimap, so pick one, or the minimap first.

### 8. A deeper wall atlas variant (M)

**What.** A second baked chamber-kit texture set for chambers 7–8 (or 5–8): the same procedural `build_chamber_kit.py` graph weighted toward the dark end of the ramps (`STONE_DARK`/`STONE_SIDE` blocks, more `MOSS` wear, less `SAND`). It is swapped at `building` into the same material slots.

**Why.** It gives deeper chambers a lasting tonal shift in the surfaces themselves, beyond what the light grade (2) can do.

**Constraints.** Palette ramps only, baked in Blender like the current atlas (about 45 s per bake). Swapping textures into the same map slots keeps the program key, but it must be verified with `rig-guard`. It adds texture memory, the GLB goes through LFS, and it needs an ABBA bench.

**Main risk.** It must keep "floor darkest" and the hazard and pickup contrast against darker walls. It overlaps (2), so do (2) first and add this only if the grade alone falls short.

## Backlog

| Candidate                                                    | Why it ranked lower                                                                                                                                                                                           |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| New set-dressing props for deep chambers (L)                 | New bpy models plus benches, for the effect (6) gets from existing assets. Large tomb-like props risk reading as obstacles or mummy spawns, against the spirit of "no new obstacles".                         |
| Between-chamber interlude card (S–M)                         | This is v2's Win scene ("CHAMBER N CLEARED", `pip-maze-v-2/src/game/scenes/Win.js`), which belongs to the shell, a later milestone. (3) gives the entry beat without pulling the shell forward.               |
| Mummy roster readout ("MUMMIES 3/4") (S)                     | Low value on its own. It mostly reports blade self-thinning. Fold the count into (3)'s second line instead.                                                                                                   |
| Proximity glow at the screen edge in `CURSE` (S)             | It duplicates (1) with less information, risks the colour-alone and flicker guidelines, and competes with the `BLOOD` damage flash.                                                                           |
| Markers for patrolling (unaware) mummies (S)                 | Showing threats the game deliberately hides changes the information balance, which is effectively a difficulty change. It needs a rule-level call.                                                            |
| Chamber progress pips ("7 / 9") (S)                          | Too small to stand alone. Covered by (3) and the HUD title.                                                                                                                                                   |
| Ambient dust motes thickening with depth (S)                 | Weak signal for the cost of an FX pool. A "background movement" toggle would be needed under the accessibility guidelines.                                                                                    |
| Scene fog for depth (S)                                      | The art direction says "no fog". Fog is in the program key, so it would have to exist from boot. It also cuts the lookahead.                                                                                  |
| Darkness or limited sight radius (M)                         | It breaks the binding lighting rule (darkness never decides whether a hazard is fair), and it is effectively a difficulty change.                                                                             |
| Camera pull-back on later levels (S)                         | It reopens ticket 01's camera decision and its measured lookahead and occlusion. Higher pitch also shrinks the hero and the telegraphs.                                                                       |
| Personal bests and saved run history (M)                     | Needs persistence (`player-db`), which is shell work. (4) gives the numbers without storing them.                                                                                                             |
| Audio threat cues, chase stingers (M)                        | Audio is a later milestone.                                                                                                                                                                                   |
| Adaptive pacing (a threat director), assist or speed options | Rule changes, out of scope by the human's call. Recorded only because they are the most common answer in the literature (Booth 2009; the accessibility guideline "Offer a wide choice of difficulty levels"). |
| Route-highlighting minimap (M)                               | It solves the maze. The research attributes the loss of spatial learning to exactly this. (5) without route highlighting keeps the benefit.                                                                   |

## Suggested picks for the human

If M3 should stay small, ship (1), (3) and (4): all S, all DOM, no art risk. Add (2) as the one feel change for depth, with a HITL look pass. Choose between (5) and (7) for wayfinding, not both. (6) and (8) are optional art passes.

## Sources

Repo (primary for every constraint judgement): `docs/adr/0001-stylised-pbr-art-direction.md`, `.scratch/3d-slice/issues/01-camera-and-input.md`, `.scratch/3d-slice/issues/02-art-direction.md`, `src/render/palette.json`, `src/render/lights.ts`, `src/render/look/lights.ts`, `src/render/look/post.ts`, `src/render/look/decor.ts`, `src/render/rig-guard.ts`, `docs/perf/frame-budget.md`, `src/ui/hud.ts`, `src/ui/mummy-marks.ts`, `src/ui/screens.ts`, `src/core/generator.ts`, `src/core/decor.ts`, `src/game/state.ts`, `src/game/sim.ts`, `CLAUDE.md`, `node_modules/three/src/renderers/webgl/WebGLPrograms.js` (three 0.187.0), and v2's `src/game/scenes/Win.js` and `Hud.js` (v2 has no death counter, timer or minimap).

External:

- M. Booth, _The AI Systems of Left 4 Dead_, Valve, 2009: <https://cdn.fastly.steamstatic.com/apps/valve/2009/ai_systems_of_l4d_mike_booth.pdf>
- J. Pittman, _The Pac-Man Dossier_, v1.0.27, 2015, Appendix A: <https://pacman.holenet.info>
- N. Khan and A. Rahman, "Rethinking the Mini-map: A Navigational Aid to Support Spatial Learning in Urban Game Environments", _International Journal of Human–Computer Interaction_, 2018: <https://cs.brown.edu/~nkhan6/docs/khan_rahman_ijhci17.pdf>
- J. Sliwinski, "Where should we place the mini map?", Game Developer, 2013: <https://www.gamedeveloper.com/disciplines/-where-should-we-place-the-mini-map->
- Fog-of-war design pattern notes, VU Amsterdam: <https://www.math.vu.nl/~eliens/demo/pattern-fogofwar.html>
- Game Accessibility Guidelines, full list: <https://gameaccessibilityguidelines.com/full-list/>
- J. Schell, _The Art of Game Design: A Book of Lenses_, 2008 (the interest curve lens). Cited from the book, no link.
