# Glossary

**Level**: one entry in the level sequence, identified by its index and seed. The same index and seed always produce the same level. Players see levels numbered from 1, as chambers ("Chamber 6" is level index 5).
_Avoid_: stage, round

**Run**: one playthrough from the Title through the last level's Win, back to the Title. There is no quitting mid-run. A run keeps its level seeds, so a level replays the same until a new run begins.
_Avoid_: game, session, playthrough (fine in casual speech)

**Win**: the beat after the hero opens a level's chest, before the next level. It waits for any key.

**Final Win**: the last level's Win, which ends the run and returns to the Title. It shows the run's gold.
_Avoid_: victory screen, end card

**Shell**: the screens around play: the Player screen, the Title, the Win and the Final Win. They lie over the live chamber rather than replacing it.
_Avoid_: menus, UI (too broad)

**Title**: the screen every run starts from, after a profile is chosen and after each Final Win. It shows Pip and the active profile, and descends into the run's first level.
_Avoid_: main menu, start screen

**Profile**: a saved name with its gold, created or chosen on the Player screen and kept between visits. The active profile is the one whose gold the current run adds to.
_Avoid_: player (the player is the person at the keyboard), account, save

**Gold**: a profile's balance: every coin it has ever picked up, banked on pickup and never spent. The run's gold is only the coins picked up during the current run.
_Avoid_: score, money, coins (a coin is the pickup)

**Map**: a level's tile grid. Every tile is floor, wall, start or chest.
_Avoid_: layout, board

**Chamber**: a map built as a 3D space the hero walks through. One level, one chamber.
_Avoid_: room (a room is a feature carved inside a map), dungeon

**Arena**: the boss fight's space. It is not generated from a level.

**Tutorial**: the three-phase training mode (blade, flame, spike). Each phase is a demo followed by practice.

**Hazard**: a timed, stationary trap on a tile: flame, floor spike, wall spike or blade. It cycles on a fixed timing and kills what it reaches while live. A flame or either spike reaches its whole tile; a blade reaches only what its edge touches (see Contact).
_Avoid_: trap (fine in casual speech, but the canonical term is hazard)

**Floor spike**: a spike hazard that rises out of a plate in the floor. It reaches its whole tile while up.
_Avoid_: spike trap, bare "spike" when the kind matters

**Wall spike**: a spike hazard that drives out of both walls of a corridor and meets in the middle. It reaches its whole tile while up. Not in v2: it is placed in addition to v2's traps.
_Avoid_: side spike, bare "spike" when the kind matters

**Contact**: how a blade or a mummy kills: the blade's outline, or the mummy's body, touching a body's hit volume wherever that body is, including mid-step. Passing beneath a blade while it's up is safe.
_Avoid_: whole-tile (for blades)

**Mummy**: a moving enemy that patrols, chases and returns. It is not a hazard: it moves, and it has its own placement rules.
_Avoid_: enemy (too broad once the boss exists)

**Patrol**: a mummy pacing back and forth along its home run of floor. Every mummy starts here and comes back here.

**Alert**: the short beat after a mummy spots the hero and before it chases. It is the mummy's warning to the player.
_Avoid_: telegraph (a telegraph belongs to a hazard and sits inside the hazard's timing)

**Chase**: a mummy walking toward where it last saw the hero, faster than it patrols.

**Search**: a mummy standing where it lost sight of the hero, looking around before it gives up. Spotting the hero again puts it back on Alert.

**Return**: a mummy walking back to its patrol after a search gives up or it strays too far from home.

**Crumble**: a mummy's death, whatever kills it.
_Avoid_: dies (fine in casual speech; crumble names the mummy's death specifically)

**Lure**: drawing a chasing mummy across a hazard so the hazard kills it. Mummies don't avoid blades at all, and they avoid flames and spikes only while those are live.
_Avoid_: bait, kite

**Pickup**: a key, coin or chest. The hero collects it by landing on its tile. Only pickups are gold, and what counts as the treasure: the Win's gold (its rays, its glow and an ordinary Win's headline) and the shell's gold figures shown in gold (the Title's `Name · N GOLD`, the Final Win's tally).
_Avoid_: item, collectible, loot

**Decor**: purely visual props (bones, rubble, pots, moss) scattered on plain floor beside walls. Placed by the seed, never on a hazard, pickup or the critical path, and never affects play.
_Avoid_: props, clutter

**Grace**: the 1 s after a respawn during which hazards ignore the hero.
_Avoid_: invulnerability, i-frames

**Telegraph**: the warning window before a hazard goes live. It sits inside the hazard's original timing, so it never changes difficulty.
