# When do seven mummy clones load?

Type: grilling
Status: resolved
Blocked by: 05

## Question

[What are levels 9 and 10?](04-levels-9-and-10.md) raises the maximum to 7 mummies at once, so `MUMMY_CAPACITY` becomes 7. Boot preloads one skinned clone (`loadCharacter`, a `SkeletonUtils.clone` with its own `AnimationMixer`) per slot (`src/main.ts`), and M2 boots with one. Before asking, measure what 7 clones add to load (navigation → first `playing`, M2's NFR method) and whether their first use compiles new programs.

Then decide when they load: all at boot, lazily per level (only up to that level's count, with the rig guard's program baseline in mind), or during the Title while the player picks a name. Also decide whether the Title from [How do the Player, Title and Win screens look in 3D?](05-shell-look.md) can hide the load.

## Answer

Decided with the human (grilling, 2026-12-19), on measurements taken on real Metal (Apple M3, uncapped, 1920×1080, load average 1.7–3.1): [Mummy capacity 1 vs 7](../../../docs/perf/mummy-load-m3.md).

**The facts.** Loading is effectively free. The first `loadCharacter('characters/mummy')` (fetch from cache and parse) takes 17–21 ms, and each further clone takes 0.0–0.3 ms. Navigation → first `playing` is the same at capacity 1 and 7 (block medians of about 1.39 s for both in a dev build, alternated ABBA). `compileAsync` isn't slower. Programs settle at 33 and lights at 9 at both capacities, and showing 1 or 7 mummies (the first time, and again) compiles nothing, with 0 rig-guard violations. Hidden slots are compiled anyway: r187's `compile` prepares materials with `traverse`, not `traverseVisible`, and `newSlot` draws every slot once at scale 0 at boot. Memory at 7 is +6 geometries (the blob planes) and +36 textures (bone textures, about 100 KB).

- **The load requirement: navigation → the Player screen interactive, under 3 s.** That means level 0 live behind the screen and the name list taking keys, measured as M2's was (median of three warm reloads). "First `playing`" is retired as the load figure, because under the live-chamber shell the time before it is mostly the player's own.
- **All 7 clones load at boot, as M2 does.** `MUMMY_CAPACITY` is 7, derived from every level config (it was already out-of-map work). Lazy and background loading were rejected: they save about 20 ms and add a loading state plus warm-ups while the rig guard is armed.
- **The shell isn't a loading screen.** The Player and Title screens hide no load and get no loading indicator. Everything is loaded and compiled before the Player screen shows. The spec says so outright, so no later change quietly moves loading behind them.
- **The appearance burst goes to the NFR re-run.** Showing 7 mummies at once gives about 0.5 s of 17–35 ms frames (baseline 9 ms). It's GPU-bound, its cause is unknown, and it comes back each time they're shown again, so it isn't a first-use hitch. It was measured on still, fake mummies on level 4 in a dev build. The spec's NFR re-run at 7 mummies measures it in real play: level 10's start under the iris, and a pinned walk past several mummies. It passes if no window longer than 0.25 s runs over 33 ms per frame. A diagnosis ticket opens only if real play shows it.
- **One skeleton per character instance.** Each mummy clone carries 6 skeletons, so 7 mummies carry 42 bone textures, all updated every frame. The GLB isn't the cause: `GLTFLoader` binds all 6 primitives to one `Skeleton`. `SkeletonUtils.clone` gives each cloned `SkinnedMesh` its own `skeleton.clone()`. The spec gets a ticket for `loadCharacter` (`src/assets`) to rebind every skinned mesh of a clone to one shared skeleton, with a unit test (one `Skeleton` per instance, the pose unchanged). Pip gets it too. `build_mummy.py` and the export contract are unchanged.

### For the spec

- The load requirement above replaces M2's "first `playing`" figure, and the NFR spec measures it.
- The shared-skeleton ticket, with its test.
- The NFR re-run at 7 mummies includes the appearance-burst check and its threshold.
