# What do three heroes cost? (M4 research, Apple M3, real Metal)

Question: character select puts John and Ellen beside Pip (cosmetic only), and the Title may
show all three at once. What do three skinned heroes add to load, to the programs count the
rig guard holds, and to the frame, and what in the code assumes Pip?

Measured 2026-12-21 on branch `research/m4-three-heroes-cost` (from `main` at `e515ea7`), three
r187. GPU: `ANGLE (Apple, ANGLE Metal Renderer: Apple M3, Unspecified Version)`, the `gpu`
Playwright project (Chromium new headless, `--use-angle=metal`, uncapped), 1920×1080, DPR 1, dev
server on `DEV_PORT=5241` (dev build: the rig guard and `__game` are on), every run through
`.scratch/m2-slice/run/e2e-locked.sh`. The branch is a throwaway harness; nothing on it merges.

## Short answer

| Question                                     | One hero (today)                   | Three heroes                                                                                    |
| -------------------------------------------- | ---------------------------------- | ----------------------------------------------------------------------------------------------- |
| 1. Navigation → Player screen interactive    | 1349 ms                            | 1346 ms (clones), 1350 ms (three GLB files): no difference                                      |
| 2. Programs after boot (same material set)   | 33                                 | 33, flat through Title, swap in play and Win, under any warm (0 violations)                     |
| 2. Programs, distinct material features      | 33                                 | +1 to +2 mid-play unless each character is drawn once at boot; with that warm, flat             |
| 3. Fenced GPU, Title, trio shown vs Pip only | 8.42 ms                            | +0.01 to +0.04 ms (clones / files), +0.04 ms with an emissive headlamp; about 0.014 ms per hero |
| Memory (`renderer.info.memory`)              | 92 geometries, 41 textures (Title) | clones +2 / +4; three files +26 / +4                                                            |

Three heroes are free at this size. The only thing that can break the rig guard is a material
feature Pip doesn't have (a normal map, an unskinned rigid part), and a zero-scale warm draw of
every character at boot fixes that.

## The harness

`src/main.ts` (research only) takes dev query parameters:

- `?heroes=1|3`: how many hero characters boot loads, in the boot `Promise.all`, one `loadCharacter`
  each, one `createHeroView` each. View 0 is Pip.
- `?heroSrc=clone|files`: the stand-ins are `loadCharacter('characters/pip')` clones (they share
  the cached parse and its geometry), or separate files, `characters/john.glb` and
  `characters/ellen.glb` (byte copies of `pip.glb`: fetched and parsed separately, with their own
  geometry on the GPU, which is what three distinct GLBs would do).
- `?heroMat=` (`src/render/hero-standins.ts`), applied to the view's own material clones:
  `recolor` (John: every slot's Base Color from other palette keys), `slot` (Ellen: the hat band
  emissive `CREAM` at intensity 3, above bloom's threshold, on a skinned slot), `lamp` (Ellen: a
  rigid, unskinned emissive sphere on the `head` bone, with the hero rim and a cast shadow), `nmap`
  (John: UVs and a tangent-space normal map on every slot, as the mummy's fidelity pass).
- `?heroWarm=scene|lazy|proto`: `scene` puts the extra views in the scene at boot, hidden
  (`compileAsync` walks hidden objects); `lazy` adds a view to the scene the first time it shows;
  `proto` puts them in the scene drawn once at zero scale and never culled, then hidden (the
  mummies' `newSlot` warm and the Win rays' `warmOnce`).
- `?heroStress=N`: N more Pip clones in the Title line-up, for a cost slope.

`__game.heroes` sets `active` (which view plays the hero, in play and in the Win) and `trio` (the
other two idle beside the active hero, at ±0.8 m x, facing south). The spec is
`tests/e2e/heroes.spec.ts` (`HEROES=1 … --project=gpu heroes -g load|programs|fenced`).

## 1. Load

Method as M3's ticket 07 (map ticket "When do seven mummy clones load?") set it: navigation →
the Player screen interactive (shell on, `body[data-ready="true"]`, set as the machine first
reaches `player`), stamped by a `MutationObserver`; per block a `goto` then three warm reloads,
median. Blocks in ABBA order over three configs, `one, clone3, files3, files3, clone3, one` × 3
(18 blocks). Load average 2.1–3.4.

| Config                     | Block medians (ms)                 | Median | Hero loads settle (ms) | All boot models (ms) | Compiled (ms) |
| -------------------------- | ---------------------------------- | -----: | ---------------------: | -------------------: | ------------: |
| `one` (Pip)                | 1349, 1348, 1346, 1349, 1353, 1356 |   1349 |                   19.1 |                 66.9 |         300.7 |
| `clone3` (Pip ×3, cached)  | 1345, 1340, 1346, 1352, 1356, 1346 |   1346 |                   17.4 |                 67.5 |         297.4 |
| `files3` (three GLB files) | 1350, 1346, 1347, 1358, 1355, 1349 |   1350 |                   23.5 |                 70.6 |         299.0 |

The last three columns are medians over 18 reloads, timed from the start of boot's loads: the
hero `Promise.all` settling (concurrent with the other models), the whole model `Promise.all`,
and the first `compileAsync` resolving. Isolated, after the boots (HTTP-cached): a `pip.glb`
fetch 3–27 ms, `parseAsync` 0.9–1.9 ms, `SkeletonUtils.clone` 0.0–0.2 ms; the copy the same.
Pip parses about ten times faster than the mummy (15–22 ms), because it has no textures.

**Three heroes add nothing measurable**: every block falls in 1340–1358 ms, and separate files
add about 4 ms to the concurrent model load and nothing to the compile. That's well under the
3 s requirement.

An earlier run with the user's browser busy on the GPU (load average 4–5) gave 1914, 2107 and
2082 ms with block medians spread over 1862–2788 ms. It was noise, and the quiet run above
replaces it.

## 2. Programs

Each scenario boots shell on (empty storage), confirms a name, and on the Title shows the trio,
hides it and shows it again. Then it descends, plays as Pip, swaps the hero to John and then
Ellen in play, walks level 0's route to the chest as Ellen, holds the Win (push-in, rays, `win`
clip) for 30 frames, and swaps back to Pip inside the Win. It records `renderer.info.programs`
after each step and the rig guard's violations (the rAF loop runs the guard throughout).

| Material set    | `scene` (hidden in scene at boot)                            | `lazy` (added on first show)                                          | `proto` (zero-scale warm draw) |
| --------------- | ------------------------------------------------------------ | --------------------------------------------------------------------- | ------------------------------ |
| same as Pip     | 33 → 33, 0 violations                                        | 33 → 33, 0                                                            | 33 → 33, 0                     |
| `recolor,slot`  | 33 → 33, 0                                                   | 33 → 33, 0                                                            | 33 → 33, 0                     |
| `lamp`          | 34 → **35** on first show, 1 violation (`MeshDepthMaterial`) | 33 → **35**, 1 (`MeshDepthMaterial`, `MeshStandardMaterial:HEADLAMP`) | 35 → 35, 0                     |
| `nmap`          | 34 → 34, 0                                                   | 33 → **34**, 1 (`MeshStandardMaterial:HERO_BOOT`)                     | 34 → 34, 0                     |
| control, 1 hero | 33 → 33, 0                                                   |                                                                       |                                |
| `files`, same   | 33 → 33, 0                                                   |                                                                       |                                |

(First figure: the post-boot baseline the guard armed on; second: the count at the end.)

Reading:

- **A second or third skinned hero with Pip's material features costs no program, however it's
  loaded, shown, hidden or swapped**, in the Title, in play and in the Win. three keys a program
  on the material's features (skinned, `MeshStandardMaterial`, double-sided, no maps, the
  `hero-rim` cache key, the fixed light rig), not on its instance or its colours. New palette
  keys (Base Color), roughness, and emissive colour and intensity on a skinned slot are uniforms.
  Swapping is a visibility toggle.
- **A material feature Pip lacks adds programs.** A normal map, which also needs UVs, adds one
  colour program. A rigid unskinned part (a headlamp on the head bone) adds a colour program and
  an unskinned, uninstanced **shadow-depth** program, which nothing else in the scene uses (the
  kit is instanced; the hero and mummy are skinned).
- **`compileAsync` covers colour programs, not shadow depth.** A hidden view in the scene at
  boot gets its colour programs from the precompile (r187's `compile` walks with `traverse`), but
  the depth variant is only built when the shadow pass first draws the mesh. So `scene` still
  takes a violation for the headlamp. Only a real draw at boot (`proto`) catches it. That's the
  Win rays' and the mummies' precedent, and it keeps every case flat.
- Other things change the program key the same way: a single-sided slot (`side` is a program
  parameter; all of Pip's are double-sided), vertex colours, an emissive _map_, alpha test or
  transparency, and a different `onBeforeCompile` patch. A patch needs its own
  `customProgramCacheKey`. The hero's is the fixed `'hero-rim'`, so a second patch under that
  key would silently reuse the first patch's program.
- A headlamp must be emissive plus bloom, never a light: a light changes the light count, which
  every lit program is keyed on (the rig guard's other probe).

## 3. Frame cost on the Title

The existing bench (`bench.spec.ts`) benches play with the shell off, where only one hero is
ever drawn, so a baseline-against-candidate server ABBA can't see the Title. The trio was
measured with the bench's own `mummyMs` method, in the same page: boot shell on, reach the
Title, show the trio for 30 frames (1.5 s of idle), pause the sim and stop the rAF loop, then
fence `composer.render()` with `readPixels` (3 warm renders, a fence, 20 renders, a fence), with
the two extras shown and hidden alternately, ABBA sample by sample, 24 pairs a pass. Each pass is
a fresh boot. The passes alternate over four configs in ABBA order
(`clone, files, distinct, stress20, stress20, distinct, files, clone` × 2), and every pass checks
that every hero's head is on screen (NDC x 0.12 to 0.36, y −0.04 to −0.31). The idle pose is frozen
while it's fenced, but the bone texture still uploads on every render. Load average 2.1–2.9.

Passes 9–16 drifted into the laptop's slow regime (the frame went from 8.4 to 11–17 ms). The
bench's rule (one-hero fenced time over 1.5 × the run's best of 8.41 ms) drops 3 of them:

| Config                                   | Kept passes | Pip only (ms) | Trio shown (ms) | Δ per pass (ms)         | Δ median |
| ---------------------------------------- | ----------: | ------------: | --------------: | ----------------------- | -------: |
| `clone` (two Pip clones)                 |           4 |          8.55 |            8.57 | 0.03, 0.01, 0.01, −0.05 |     0.01 |
| `files` (separate GLBs)                  |           3 |          8.44 |            8.46 | 0.04, 0.03, 0.02        |     0.03 |
| `distinct` (files + recolor, slot, lamp) |           3 |          8.42 |            8.46 | 0.03, 0.04, 0.05        |     0.04 |
| `stress20` (20 extra clones)             |           2 |          8.43 |            8.73 | 0.29, 0.29              |     0.29 |

All 16 passes, slow ones included, give the same deltas: 0.01, 0.04, 0.05 and 0.29 ms. A trio adds
22,932 triangles per scene draw (2 × 5,732 × the main and shadow passes) to the Title's 474,802.
The slope is **about 0.014 ms per idle hero** (0.29 ms / 20), so two extras cost about 0.03 ms,
which agrees with the direct figures. The emissive headlamp's bloom adds about 0.01 ms. For
scale, M2 measured the whole mummy (8.8k triangles, a 1024² normal map, eye bloom) at 0.09 ms.

The Title's frame is 8.4 ms with one hero, at a camera that sees the whole chamber (475k
triangles with the shadow pass). An earlier run while the user's browser held the GPU fenced the
Title at 27–31 ms, with deltas of −0.9 to +2.3 ms, which is noise at that frame, and the stress
slope still gave 0.19–0.89 ms for 20.

## How clones understate three distinct GLBs

Clones of one GLB share the parse and the `BufferGeometry`, so their vertex and index buffers
upload once. Three distinct characters would each:

- **Download and parse:** `pip.glb` is 242,924 bytes (35 KB JSON, 207 KB binary: 12 primitives,
  3,570 vertices, 5,732 triangles, 13 bones, 12 materials, no textures, clips `idle, walk, win`).
  Each extra file is about 0.24 MB on a cold first load and about 1–2 ms of parse. Measured as
  `files3`: +4 ms to the concurrent model load, nothing on the load figure.
- **Upload their own geometry:** +12 geometries each (one per primitive), about 0.2 MB of
  buffers each, against +1 (the blob plane) for a clone. Measured: `files` +26 geometries against
  `clone` +2. Textures are +2 per hero either way: one bone texture (the shared skeleton) and the
  blob's alpha map.
- **Draw:** the same. Per-frame vertex work is per draw, not per buffer, and `files` measured the
  same as `clone` within 0.02 ms.

So clones understate load and memory by roughly 0.25 MB and 1–2 ms a hero, and the frame not at
all, **if John and Ellen match Pip's budget**. If either gets the mummy's fidelity pass (a 1024²
normal map), add per character about 2 MB of download, about 15–20 ms of parse (the mummy's PNG
decode), about 5.6 MB of GPU texture with mips, one program to warm (the `nmap` row) and maybe
0.05 ms of frame. Frame cost scales with triangles, about 0.0025 ms per 1k triangles of an idle
skinned hero with its shadow (from the slope). None of that comes near the 3 s load or the frame
budget.

## 4. Wiring: where Pip is assumed

- **`src/render/hero.ts`**: `HERO_MODEL = 'characters/pip'` is the one model constant. Even so,
  `createHeroView(character)` already takes any `Character`. Inside it, the root is renamed
  `'pip'`; it requires the clips `idle`, `walk` and `win` by name (its error cites `HERO_MODEL`);
  `WALK_CYCLE_S` (one walk cycle per two tiles) assumes Pip's stride; every slot gets the rim
  under the fixed `customProgramCacheKey = 'hero-rim'`; `look.hero.roughness` overwrites every
  slot's roughness every frame (a metal buckle or lamp slot would lose its own); and the blob's
  radius, opacity and falloff, the knockback and the death and grace timings come from the one
  `look.hero` section. The grace flicker and the hit flash cover the view's meshes, so a rigid
  part must be under the character before `createHeroView` runs.
- **`src/main.ts`**: boot loads one `loadCharacter(HERO_MODEL)` in the model `Promise.all`,
  builds one `createHeroView(pip)` and adds it to the scene. `sync` draws `heroFrame(sim)` on it
  and sets `h.winning = inWin(state)` (face south, play `win`). `rig.update({ hero:
hero.object.position })` makes the torch follow that object. `__game.hero` and
  `__game.heroView` expose it to e2e.
- **The Win**: `shell-camera.ts`'s `pushPose` pushes in on the sim's hero position to
  `look.shell.pushBack`, `pushUp` and `pushLookY`, tuned to Pip's height. `win-rays.ts` sits the
  rays at `look.shell.centreLift` (0.9 m) and `behindPip` (0.6 m), Pip's silhouette. Every
  character needs a `win` clip whose frame 0 is a holdable pose (reduced motion holds it), and
  `look.shell.winCrossfadeMs` is shared. Positions come from the sim, not the model, so only the
  per-character heights need to be data.
- **The Title**: `title-screen.ts` hard-codes the heading `'PIP'` and v2's bio, and says "Pip
  only". `titlePose` frames one hero at the sim's start tile ("Pip right of the text column"). A
  line-up needs its own positions (the harness used ±0.8 m) and a framing check. Character
  select needs a screen state and keys (`bindShellKeys`, `@game/state`).
- **The player profile**: `player-db` stores `{ coin_balance }` per name in
  `doom-maze-players`. The chosen character needs a field and a migration default (Pip).
- **Assets**: `blender/scripts/build_pip.py` is Pip's builder. A new character needs its own
  `build_<name>.py` (`pnpm assets:build` finds it by name), new reserved palette keys beside the
  `HERO_*` block in `palette.json` (export rewrites each slot's Base Color from the palette key
  it's named after; `no-colour-literals.test.ts`), and the `skinned` export with `export_clips`
  `idle,walk,win` (the default is `idle,walk`). `render_character.py` and `assets:test` cover
  only Pip and the mummy.
- **Tests that read Pip**: `pip-glb.test.ts`, `hero-view.test.ts`, `character.test.ts`,
  `view-materials.test.ts`, `shared-skeleton.test.ts`, and the e2e specs on `__game.hero` and
  `heroView` (`pip.spec.ts`, `death-fx.spec.ts`, `final-win.spec.ts`, `win-rays.spec.ts`,
  `mummy.spec.ts`).

## Recommended loading pattern

Follow the mummies' precedent: **load at boot, compile nothing in play**.

1. Load every hero GLB in boot's model `Promise.all`, one `loadCharacter` each, whatever the
   saved choice. It costs nothing measurable, and a lazy load would add a loading state and a
   warm while the guard is armed.
2. Build one hero view per character at boot, all in the scene, and give each a one-time
   zero-scale warm draw on the first frame behind the shut iris (`warmOnce`, or the mummies'
   `warming` flag), then hide it. That catches the shadow-depth variants `compileAsync` misses.
3. Choosing or swapping a character toggles which view gets `heroFrame` and is visible. Never
   `scene.add` a character after boot, and never rebuild a view.
4. Keep the characters on Pip's material contract (skinned `MeshStandardMaterial`, double-sided,
   palette-key slots, no maps, `idle, walk, win`). Then the guard stays flat even without the
   warm, and the warm is insurance. A feature beyond it (a normal map, a rigid part, a different
   rim patch with its own cache key) is fine with the warm, and needs an e2e check that programs
   stay at the baseline with every character shown.
5. A headlamp is an emissive slot under bloom, not a light.
