import { PerspectiveCamera, Scene, Timer, Vector3 } from 'three';
import type { Camera, Light, Mesh } from 'three';
import type { WorldXZ } from '@core/grid';
import { loadCharacter, loadGltf } from '@assets/models';
import { planChamber } from '@core/chamber-plan';
import { planProps } from '@core/decor';
import { mazeBounds } from '@core/grid';
import { resolveLastLevel, resolveRun, resolveShell } from '@core/run-seed';
import type { RunStart } from '@core/run-seed';
import { bindKeyboard, bindShellKeys } from '@game/keyboard';
import { createFixedLoop } from '@game/loop';
import { createRunTally, createSim, HIT_STOP } from '@game/sim';
import { createPlayerDb, memoryStorage, siteStorage } from '@game/player-db';
import { createDirector, createGameState, hudVisible, inWin } from '@game/state';
import type { Director, GameState } from '@game/state';
import { BLADE_MODEL } from '@render/blade-kit';
import { createBladesView } from '@render/blades';
import { createSpikesView } from '@render/spikes';
import { SPIKE_MODEL } from '@render/spike-kit';
import { createCameraRig } from '@render/camera-rig';
import { createShellCamera } from '@render/shell-camera';
import { createWinRays } from '@render/win-rays';
import type { ShellShot } from '@render/shell-camera';
import { createChamberView } from '@render/chamber';
import { CHAMBER_KIT } from '@render/chamber-kit';
import { createDecorView, DECOR_MODEL } from '@render/decor';
import { createFlamesView, FLAME_MODEL } from '@render/flames';
import { createFrameStats } from '@render/frame-stats';
import { createFx } from '@render/fx';
import { createHeroView, HERO_MODEL, heroFrame } from '@render/hero';
import type { HeroView } from '@render/hero';
import { dressStandIn } from '@render/hero-standins';
import type { StandInFeature } from '@render/hero-standins';
import { createLevelViews } from '@render/level-views';
import { createLightRig, createPaletteEnvironment } from '@render/lights';
import { createMummiesView, MUMMY_CAPACITY, MUMMY_MODEL } from '@render/mummies';
import { createPickupsView, PICKUPS_MODEL } from '@render/pickups';
import { look } from '@render/look';
import { LIGHT, P, color } from '@render/palette';
import { createRenderer } from '@render/renderer';
import { createRigGuard } from '@render/rig-guard';
import { createVinesView, VINES_MODEL } from '@render/vines';
import { createDamageFlash } from '@ui/damage-flash';
import { createHud } from '@ui/hud';
import { createIris } from '@ui/iris';
import { createMummyMarks } from '@ui/mummy-marks';
import type { Vec3 } from '@ui/mummy-marks';
import type { Iris } from '@ui/iris';
import { createScreens } from '@ui/screens';
import type { Screens } from '@ui/screens';
import { createPlayerScreen } from '@ui/player-screen';
import { createTitleScreen } from '@ui/title-screen';
import { createWinScreen } from '@ui/win-screen';
import type { WinScreen } from '@ui/win-screen';
import './style.css';

/** Expose every palette colour to CSS as `--kebab-name` (e.g. `--ink`, `--gold-light`). */
function paletteToCss(): void {
  for (const [name, hex] of Object.entries({ ...LIGHT, ...P })) {
    document.documentElement.style.setProperty(`--${name.toLowerCase().replaceAll('_', '-')}`, hex);
  }
}

/** Lights the renderer will collect this frame: visible all the way up the tree. */
function countLiveLights(scene: Scene): number {
  let n = 0;
  scene.traverseVisible((o) => {
    if ((o as Light).isLight) n++;
  });
  return n;
}

/**
 * World → CSS pixels for the HUD and the iris (`src/ui` never imports three.js). Points
 * sit at `look.pickups.floatHeight`. Null when the point is outside the view volume.
 */
function createProjector(camera: Camera, canvas: HTMLElement) {
  const v = new Vector3();
  return (world: WorldXZ) => {
    v.set(world.x, look.pickups.floatHeight, world.z).project(camera);
    if (Math.abs(v.x) > 1 || Math.abs(v.y) > 1 || Math.abs(v.z) > 1) return null;
    const r = canvas.getBoundingClientRect();
    return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
  };
}

/**
 * World point → NDC, and whether it is behind the camera (the mummy pops and edge markers:
 * `src/ui` flips a behind point itself). The camera's world matrix is refreshed first, so
 * it is right straight after the camera rig moves it.
 */
function createPointProjector(camera: Camera) {
  const v = new Vector3();
  const eye = new Vector3();
  return (p: Vec3) => {
    camera.updateMatrixWorld();
    v.set(p.x, p.y, p.z);
    // Camera space looks down −z: anything at z ≥ 0 is behind (or level with) the lens.
    const behind = eye.copy(v).applyMatrix4(camera.matrixWorldInverse).z >= 0;
    v.project(camera);
    return { ndcX: v.x, ndcY: v.y, behind };
  };
}

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

/** A fresh uint32 base seed. Never `Math.random`: level seeds must stay replayable. */
function drawSeed(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0] ?? 0;
}

/** The console line e2e and humans read a run's seeds from. */
function logRun(run: RunStart): void {
  console.info(
    `[run] base seed ${run.base}${run.pinned ? ' (pinned)' : ''}; level ${run.level}, seed ${run.seed}`,
  );
}

interface Shell {
  container: HTMLElement;
  machine: GameState;
  hudLayer: HTMLElement;
  /** The iris, the cards and the shell's screens (appended in that order, bottom to top). */
  overlay: HTMLElement;
  iris: Iris;
  screens: Screens;
  win: WinScreen;
  scene: Scene;
  camera: PerspectiveCamera;
  project: ReturnType<typeof createProjector>;
  /** When a HUD or iris animation starts: the simulation tick time (set once the sim exists). */
  clock: { now(): number };
  showError(err: unknown): void;
}

/**
 * What exists before anything loads: the machine, the scene and camera, and `#hud`'s
 * layers (bottom to top: the HUD, the iris, the full-screen cards, the Win), with
 * "Loading…" up.
 */
function createShell(): Shell {
  const container = document.getElementById('game');
  if (!container) throw new Error('#game container missing from index.html');
  const hudRoot = document.getElementById('hud');
  if (!hudRoot) throw new Error('#hud missing from index.html');
  paletteToCss();

  const hudLayer = document.createElement('div');
  const overlay = document.createElement('div');
  hudRoot.replaceChildren(hudLayer, overlay);

  const scene = new Scene();
  scene.background = color('INK');
  const cam = look.camera;
  const camera = new PerspectiveCamera(cam.fov, 1, cam.near, cam.far);
  const project = createProjector(camera, container);
  const clock = { now: () => 0 };
  const iris = createIris({ root: overlay, now: () => clock.now(), project });
  const screens = createScreens(overlay);
  screens.loading();
  const win = createWinScreen(overlay);

  return {
    container,
    machine: createGameState(),
    hudLayer,
    overlay,
    iris,
    screens,
    win,
    scene,
    camera,
    project,
    clock,
    showError(err) {
      console.error(err);
      screens.error(err instanceof Error ? err.message : String(err));
      document.body.dataset['ready'] = 'error';
    },
  };
}

/**
 * Boot. `#hud` shows "Loading…" on INK while the GLBs load; then the director
 * (`@game/state`) runs the machine on the fixed loop: `building` (behind the shut iris) →
 * `entering` (the iris opens on the hero) → `playing` → `leaving` (the chest opens) →
 * `win` (a key, after its lock) → `closing` (the iris closes on the chest) → the next
 * level, or after the last level's Final Win a new run.
 */
async function boot(shell: Shell): Promise<void> {
  const {
    container,
    machine,
    hudLayer,
    overlay,
    iris,
    screens,
    win,
    scene,
    camera,
    project,
    clock,
  } = shell;
  const view = createRenderer(container, scene, camera);
  const { renderer } = view;
  scene.environment = createPaletteEnvironment(renderer);
  const rig = createLightRig(scene);

  // Every URL parameter is dev-only (`?seed`, `?level`, `?last`, `?shell`; stripped from production):
  // production reads no query, so a run always starts at level 0 on a fresh base seed.
  let query = new URLSearchParams();
  let lastLevel: number | undefined;
  /** The Player and Title screens before play (dev `?shell=off` skips them). */
  let shellOn = true;
  if (import.meta.env.DEV) {
    query = new URLSearchParams(location.search);
    const shellParam = resolveShell(query);
    for (const warning of shellParam.warnings) console.warn(`[run] ${warning}`);
    shellOn = shellParam.shell;
    // `?last=N`: end the run after level N.
    const last = resolveLastLevel(query);
    for (const warning of last.warnings) console.warn(`[run] ${warning}`);
    lastLevel = last.lastLevel;
  }
  // RESEARCH (m4-three-heroes-cost): `?heroes=1|3`, `?heroSrc=clone|files`,
  // `?heroMat=recolor,slot,lamp,nmap`, `?heroWarm=scene|lazy|proto`.
  const heroCount = Number(query.get('heroes') ?? 1);
  const heroSrc = query.get('heroSrc') ?? 'clone';
  const heroMat = new Set(
    (query.get('heroMat') ?? '').split(',').filter(Boolean) as StandInFeature[],
  );
  const heroWarm = query.get('heroWarm') ?? 'scene';
  // `?heroStress=N`: N more Pip clones in the Title trio (a cost slope, never a design).
  const heroStress = Number(query.get('heroStress') ?? 0);
  const heroNames = [
    ...[HERO_MODEL, 'characters/john', 'characters/ellen']
      .slice(0, heroCount)
      .map((n, i) => (heroSrc === 'files' || i === 0 ? n : HERO_MODEL)),
    ...Array.from({ length: heroStress }, () => HERO_MODEL),
  ];
  const heroLoad = {
    startMs: performance.now(),
    heroEndMs: [] as number[],
    heroesMs: 0,
    allMs: 0,
    compiledMs: 0,
  };
  Object.assign(window, { __heroLoad: heroLoad });
  const run = resolveRun(query, drawSeed);
  for (const warning of run.warnings) console.warn(`[run] ${warning}`);
  logRun(run);
  // Every model loads here (all `MUMMY_CAPACITY` mummy clones included), and the first
  // `building`'s precompile compiles every program, before the first screen shows. The
  // shell is not a loading screen and must never become one: no lazy or background
  // loading behind it, and no loading indicator on it.
  const [kit, bladeKit, flameKit, spikeKit, heroBodies, gold, props, vinesKit, mummyBodies] =
    await Promise.all([
      loadGltf(CHAMBER_KIT),
      loadGltf(BLADE_MODEL),
      loadGltf(FLAME_MODEL),
      loadGltf(SPIKE_MODEL),
      Promise.all(
        heroNames.map((n) =>
          loadCharacter(n).then((c) => {
            heroLoad.heroEndMs.push(performance.now() - heroLoad.startMs);
            return c;
          }),
        ),
      ).then((c) => {
        heroLoad.heroesMs = performance.now() - heroLoad.startMs;
        return c;
      }),
      loadGltf(PICKUPS_MODEL),
      loadGltf(DECOR_MODEL),
      loadGltf(VINES_MODEL),
      // One skinned instance per mummy slot, each with its own skeleton and mixer.
      Promise.all(Array.from({ length: MUMMY_CAPACITY }, () => loadCharacter(MUMMY_MODEL))),
    ]);
  heroLoad.allMs = performance.now() - heroLoad.startMs;
  screens.hide(); // the iris stays shut until the first chamber is built

  const tally = createRunTally();
  // The active player (spec: The active player). With the shell on, the profiles live in
  // `localStorage` (guarded: a blocked storage falls back to memory) and the Player screen
  // picks one. Under `?shell=off` it's the in-memory dev guest: nothing reaches storage.
  const DEV_GUEST = 'DEV';
  const players = shellOn
    ? createPlayerDb(siteStorage(() => window.localStorage))
    : createPlayerDb(memoryStorage(), { startingGold: 0 });
  if (!shellOn) players.add(DEV_GUEST);
  /** None until the Player screen confirms one (with the shell on). */
  let activeName: string | null = shellOn ? null : DEV_GUEST;
  /** The active player's gold: the HUD's figure and the Final Win's tally (ticket 12). */
  const balance = () => (activeName === null ? 0 : (players.get(activeName)?.coins ?? 0));
  /** Make `name` the active player (the Player screen's `commit`); the HUD shows its gold. */
  const setActivePlayer = (name: string) => {
    activeName = name;
    players.setActive(name);
    hud.setName(name);
    hud.setCoins(balance());
  };
  /** Set once the director exists: the sim reads whether the hero is in play from it. */
  const live: { director: Director | null } = { director: null };
  // No level yet: the director generates level 0 once, on its first `building`.
  const sim = createSim({
    machine,
    tally,
    // Mummies see no hero in the shell (player, title, descending).
    heroInPlay: () => live.director?.heroInPlay ?? true,
    // Hit-stop on a key pickup, capped under reduced motion.
    hitStopTicks: () => (reducedMotion.matches ? HIT_STOP.reducedTicks : HIT_STOP.keyTicks),
  });
  clock.now = () => sim.timeAt(0);
  const chamber = createChamberView(kit);
  scene.add(chamber.group);
  const decor = createDecorView(props);
  scene.add(decor.group);
  const vines = createVinesView(vinesKit, { reducedMotion: () => reducedMotion.matches });
  scene.add(vines.group);
  const pickups = createPickupsView(gold, { reducedMotion: () => reducedMotion.matches });
  scene.add(pickups.group);
  const flames = createFlamesView(flameKit, { truth: import.meta.env.DEV, pools: rig.pools });
  scene.add(flames.group);
  const blades = createBladesView(bladeKit, scene.environment);
  scene.add(blades.group);
  const heroViews: HeroView[] = heroBodies.map((c) =>
    createHeroView(c, { reducedMotion: () => reducedMotion.matches }),
  );
  const hero = heroViews[0] as HeroView;
  scene.add(hero.object);
  const lampRim = {
    rimColor: { value: color('CREAM') },
    rimStrength: { value: look.hero.rimStrength },
    rimPower: { value: look.hero.rimPower },
    hitFlash: { value: 0 },
    flashColor: { value: color('CREAM') },
  };
  heroViews.forEach((v, i) => {
    if (i === 0) return;
    v.object.name = i === 1 ? 'hero_john' : 'hero_ellen';
    dressStandIn(v.object, i === 1 ? 'john' : 'ellen', heroMat, lampRim);
  });
  /** Research: which view plays the hero, the Title trio, and each extra's warm state. */
  const heroState = { active: 0, trio: false, warmed: heroViews.map(() => true) };
  const addedToScene = heroViews.map((_, i) => i === 0);
  const ensureInScene = (i: number) => {
    const v = heroViews[i];
    if (!v || addedToScene[i]) return;
    scene.add(v.object);
    addedToScene[i] = true;
  };
  heroViews.forEach((v, i) => {
    if (i === 0) return;
    if (heroWarm === 'lazy') return;
    ensureInScene(i);
    v.object.visible = false;
    if (heroWarm === 'proto') {
      // The mummies' and the Win rays' warm: drawn once at zero scale, never culled.
      heroState.warmed[i] = false;
      v.object.scale.setScalar(0);
      const pending = new Set<Mesh>();
      v.object.traverse((o) => {
        const m = o as Mesh;
        if (!m.isMesh) return;
        m.frustumCulled = false;
        pending.add(m);
        m.onAfterRender = () => {
          pending.delete(m);
          if (pending.size > 0) return;
          heroState.warmed[i] = true;
          v.object.scale.setScalar(1);
          v.object.traverse((o2) => {
            const m2 = o2 as Mesh;
            if (!m2.isMesh) return;
            m2.frustumCulled = true;
            m2.onAfterRender = () => undefined;
          });
        };
      });
    }
  });
  // Dust, puffs and sparkles on the sim's events, and the death shake.
  const fx = createFx({ reducedMotion: () => reducedMotion.matches });
  scene.add(fx.group);
  fx.listen(sim);
  const spikes = createSpikesView(spikeKit, {
    truth: import.meta.env.DEV,
    dust: (at, atMs) => fx.floorSpikeDust(at, atMs),
    wallDust: (at, axis, atMs) => fx.wallSpikeDust(at, axis, atMs),
    reducedMotion: () => reducedMotion.matches,
  });
  scene.add(spikes.group);
  const mummies = createMummiesView(mummyBodies, { truth: import.meta.env.DEV });
  scene.add(mummies.group);
  sim.on('mummyState', (e) => mummies.stateChanged(e.index, e.state, e.atMs));
  sim.on('mummyDied', (e) => {
    mummies.died(e.index, e.atMs);
    fx.mummyDust(e.position, sim.timeAt(0)); // the crumble's dust, on the FX clock
  });
  const cameraRig = createCameraRig(camera);
  // Writes over the rig's pose in the shell's states (the title shot, the crane).
  const shellCamera = createShellCamera(camera);
  // Gold rays behind Pip on a Win, fire on the Final Win (ticket 13).
  const winRays = createWinRays();
  scene.add(winRays.group);

  const hud = createHud({
    root: hudLayer,
    now: () => clock.now(),
    project,
    keys: () => sim.snapshot().keys,
    timing: look.hud,
    reducedMotion: () => reducedMotion.matches,
    coins: balance(),
    name: activeName ?? '',
  });
  // Gold banks on pickup: the HUD shows the active player's new balance when the coin lands.
  sim.on('coin', (e) =>
    hud.coin({ world: e.world, total: activeName === null ? 0 : players.addCoins(activeName, 1) }),
  );
  sim.on('key', (e) => hud.key(e));
  sim.on('keyLost', () => hud.keyLost());
  sim.on('chestLocked', () => hud.toast('Find the key first!'));
  // "!"/"?" over the mummies, and edge markers for aware ones off-screen (ticket 12).
  const marks = createMummyMarks({
    root: hudLayer,
    now: () => clock.now(),
    mummies: () => sim.mummies(),
    anchors: (index) => mummies.anchors(index),
    projectPoint: createPointProjector(camera),
    canvasRect: () => container.getBoundingClientRect(),
    timing: {
      get popSize() {
        return look.mummy.popSize;
      },
      get popRise() {
        return look.mummy.popRise;
      },
      get popMs() {
        return look.mummy.popMs;
      },
      get popLift() {
        return look.mummy.popLift;
      },
      get edgeInset() {
        return look.hud.edgeInset;
      },
      get edgeSize() {
        return look.hud.edgeSize;
      },
    },
    reducedMotion: () => reducedMotion.matches,
  });
  sim.on('mummyState', (e) => marks.state(e));
  const damageFlash = createDamageFlash({
    root: hudLayer,
    timing: look.hud,
    diedAt: () => sim.heroDiedAt(),
    reducedMotion: () => reducedMotion.matches,
  });
  sim.on('chestOpened', () => pickups.openChest(clock.now()));
  // A revealed key 2, or a key back on its tile after a death, fades in.
  sim.on('keyRevealed', (e) => pickups.keyAppeared(e.index, clock.now()));
  sim.on('keyLost', (e) => pickups.keyAppeared(e.index, clock.now()));
  // The camera holds on the death spot (`heroPosition`), then cuts to the respawn.
  sim.on('respawned', () => cameraRig.resetLag());

  // Per-level views, torn down and rebuilt behind INK on every `building`.
  const levels = createLevelViews();
  levels.add({
    build({ level, seed }) {
      chamber.build(planChamber(level, seed)); // instance counts only
      const cols = level.map[0]?.length ?? 0;
      rig.fitShadowTo(mazeBounds(cols, level.map.length)); // the map, not the padding
    },
  });
  levels.add({
    build({ level, seed }) {
      const p = planProps(level, seed, look.decor);
      decor.build(p.decor);
      vines.build(p.spans, p.curtains);
    },
  }); // counts only
  levels.add({
    build: ({ level, seed }) => pickups.build(level, seed),
    teardown: () => pickups.teardown(),
  });
  levels.add({ build: ({ seed }) => fx.build(seed), teardown: () => fx.teardown() });
  levels.add({ build: () => flames.build(sim.flames()), teardown: () => flames.teardown() });
  levels.add({ build: () => blades.build(sim.blades()), teardown: () => blades.teardown() });
  levels.add({ build: () => spikes.build(sim.spikes()), teardown: () => spikes.teardown() });
  levels.add({ build: () => mummies.build(sim.mummies()), teardown: () => mummies.teardown() });
  levels.add({
    build: ({ index }) => hud.level({ index, requiredKeys: sim.snapshot().requiredKeys }),
  });
  levels.add({ build: () => marks.level() });
  /** Dev-only per-frame hooks (the blade contact-zone overlay). */
  const devFrame: (() => void)[] = [];
  /** The camera shake this frame: the chest's and the death's, summed. */
  const shake = { x: 0, y: 0 };
  /**
   * The shell camera's input, refilled each frame. `rig.position` is the camera's own, read
   * right after the rig posed it: a move that keeps a pose copies it.
   */
  const shellShot: ShellShot = {
    state: machine.state,
    t: 0,
    sinceMs: 0,
    hero: { x: 0, z: 0 },
    rig: { position: camera.position, focus: cameraRig.focus },
    entersTo: null,
    reduced: false,
  };
  /** Bring every view and the camera to `alpha`, without drawing. */
  const sync = (alpha: number) => {
    const h = heroFrame(sim, alpha);
    const { timeMs } = h;
    const activeView = heroViews[heroState.active] ?? hero;
    h.winning = inWin(machine.state); // Pip faces south, `win`
    let extra = 0;
    heroViews.forEach((v, i) => {
      if (i === heroState.active) {
        ensureInScene(i);
        v.object.visible = true;
        v.update(h);
      } else if (!heroState.warmed[i]) {
        v.object.visible = true; // the zero-scale warm draw
        v.update({ ...h, winning: false, moving: false, fallen: false, diedAtMs: null });
      } else if (heroState.trio) {
        ensureInScene(i);
        v.object.visible = true;
        const k = extra++;
        // The trio's two at ±0.8 m; stress clones in rows of 6 south of them.
        const dx = k < 2 ? (k === 0 ? -0.8 : 0.8) : (((k - 2) % 6) - 2.5) * 0.7;
        const dz = k < 2 ? 0.3 : 1.0 + Math.floor((k - 2) / 6) * 0.8;
        v.update({
          position: { x: h.position.x + dx, z: h.position.z + dz },
          facing: 'south',
          timeMs,
          moving: false,
          fallen: false,
        });
      } else v.object.visible = false;
    });
    const chestShake = pickups.shake(timeMs);
    const deathShake = fx.shake(timeMs);
    shake.x = chestShake.x + deathShake.x;
    shake.y = chestShake.y + deathShake.y;
    cameraRig.update(h.position, h.facing, timeMs, shake);
    // Immediately after the rig, so every projector below sees the final pose.
    shellShot.state = machine.state;
    shellShot.t = timeMs;
    shellShot.sinceMs = director.stateSinceMs;
    shellShot.entersTo = director.entersTo;
    shellShot.hero = h.position;
    shellShot.rig.focus = cameraRig.focus;
    shellShot.reduced = reducedMotion.matches;
    shellCamera.update(shellShot);
    winRays.update({
      state: machine.state,
      final: director.final,
      timeMs,
      hero: h.position,
      cameraQuaternion: camera.quaternion,
      reduced: reducedMotion.matches,
    });
    titleScreen.update(timeMs); // the text fade, on sim time
    if (win.visible) win.setLocked(director.winLocked); // the Final Win's prompt waits for it
    scene.environmentIntensity = look.lights.envIntensity;
    chamber.update();
    decor.update();
    vines.update({ timeMs });
    pickups.update(sim, timeMs);
    flames.update(sim.flames(), { timeMs, levelMs: sim.levelAt(alpha), hero: h.position }); // before the rig: the bench wins
    blades.update(sim.blades());
    spikes.update(sim.spikes(), { timeMs });
    mummies.update(sim.mummies(), {
      levelMs: sim.levelAt(alpha),
      position: (index) => sim.mummyPosition(index, alpha),
      hero: h.position,
    });
    fx.update(timeMs);
    for (const f of devFrame) f();
    hud.update(timeMs);
    marks.update(timeMs); // after the camera and the mummies
    damageFlash.update(timeMs);
    iris.update(timeMs);
    rig.update({ hero: activeView.object.position, poolsAtPeak: look.bench.poolsAtPeak });
  };
  const frame = (alpha: number) => {
    sync(alpha);
    view.render();
  };

  let compiled: Promise<void> = Promise.resolve();
  const director = createDirector({
    machine,
    sim,
    view: {
      build: (b) => levels.build(b),
      // Every program, with the full, fixed rig and every view in the scene, once.
      // Views and camera are synced but nothing is drawn: a render here would compile
      // every program synchronously before compileAsync got the chance.
      // Compiled against the composer's target, as the RenderPass draws (linear, no tone
      // mapping): a canvas-variant compile would leave anything off-screen on the first
      // frame (level 1's coins and keys) to compile mid-play.
      precompile() {
        sync(0);
        const canvas = renderer.getRenderTarget();
        renderer.setRenderTarget(view.composer.readBuffer);
        compiled = renderer.compileAsync(scene, camera).then(() => undefined);
        renderer.setRenderTarget(canvas);
        return compiled;
      },
    },
    transition: iris,
    cameraRig,
    run,
    drawSeed,
    reducedMotion: () => reducedMotion.matches,
    shellTiming: () => look.shell,
    shell: shellOn,
    ...(lastLevel === undefined ? {} : { lastLevel }),
    // A level that lost its wall spikes to the fairness check fails dev, warns in production.
    dev: import.meta.env.DEV,
    onRun: logRun,
    // The run's gold counts from 0 each run; the HUD shows the player's balance, which carries.
    onRunStart() {
      tally.coins = 0;
      hud.setCoins(balance());
    },
    onError: shell.showError,
  });

  live.director = director;

  // The Player and Title screens.
  // Above the iris: the boot iris opens behind the Player screen.
  const playerScreen = createPlayerScreen(overlay, {
    db: players,
    // A refused call (inside the lock, or outside `player`) runs no commit: nothing written.
    confirm: (commit) => director.confirmPlayer(commit),
    activate: setActivePlayer,
    // Real time, not sim time, as v2: the error is the field's feedback, and the sim may be
    // paused (dev `pause()`) while the player types; nothing in the game waits on it.
    now: () => performance.now(),
    timing: look.shell,
    reducedMotion: () => reducedMotion.matches,
  });
  const titleScreen = createTitleScreen(overlay, {
    descend: () => void director.descend(),
    // Read on show, so after `confirmPlayer`'s commit.
    player: () => ({ name: activeName ?? '', gold: balance() }),
    timing: look.shell,
    reducedMotion: () => reducedMotion.matches,
  });

  machine.onChange((to) => {
    hudLayer.style.visibility = hudVisible(to, director.entersTo) ? '' : 'hidden';
    if (to === 'entering' && director.entersTo === 'player') playerScreen.show();
    else if (to === 'player') playerScreen.enable();
    else if (to === 'entering' && director.entersTo === 'title') titleScreen.show();
    else if (to === 'title') {
      playerScreen.hide();
      titleScreen.show();
    } else if (to === 'descending') {
      titleScreen.leave(director.stateSinceMs); // the text fades as the crane starts
    } else if (to === 'win') {
      win.show({
        final: director.final,
        levelIndex: director.levelIndex,
        runCoins: tally.coins,
        balance: balance(),
        locked: director.winLocked,
        timing: look.shell,
        reduced: reducedMotion.matches,
      });
    } else if (to === 'closing') win.hide();
    else if (to === 'building') screens.hide();
    else if (to === 'failed') {
      playerScreen.hide();
      titleScreen.hide();
    }
    // The game first takes input: the Player screen, or the first `playing` under `?shell=off`.
    if ((to === 'player' || to === 'playing') && document.body.dataset['ready'] === undefined) {
      document.body.dataset['ready'] = 'true'; // e2e waits on this
    }
  });
  hudLayer.style.visibility = 'hidden'; // nothing to show until play

  const loop = createFixedLoop({ update: () => director.update(), render: frame });
  // The shell's keys go first (capture phase), so a key the Win takes never reaches grid input.
  bindShellKeys(window, {
    state: () => machine.state,
    win: () => director.continue(),
    player: (e) => playerScreen.key(e),
    title: (e) => titleScreen.key(e),
  });
  bindKeyboard(window, sim.input);

  const guard = createRigGuard(
    { lights: () => countLiveLights(scene), programs: () => renderer.info.programs?.length ?? 0 },
    (v) => console.error('[rig-guard] light rig changed after boot', v),
  );
  const stats = import.meta.env.DEV ? createFrameStats() : null;

  if (import.meta.env.DEV && stats) {
    const { mountDevTools } = await import('@render/dev-panel');
    const { createDevSim } = await import('@game/dev-sim');
    const { createBladeZone } = await import('@render/blade-zone');
    mountDevTools(stats);
    // G: the ground truth (the hazards prototype’s): lethal flame and spike tiles, each blade’s
    // contact segments and each live mummy’s contact circle, drawn from the same core tests
    // the simulation runs.
    const zone = createBladeZone();
    scene.add(zone.group);
    levels.add({ build: () => zone.build(sim.blades()), teardown: () => zone.teardown() });
    devFrame.push(() => zone.update(sim.blades()));
    window.addEventListener('keydown', (e) => {
      if (e.code !== 'KeyG' || e.repeat) return;
      flames.showTruth = !flames.showTruth;
      zone.show = flames.showTruth;
      spikes.showTruth = flames.showTruth;
      mummies.showTruth = flames.showTruth;
    });
    Object.assign(window, {
      __game: {
        scene,
        camera,
        renderer,
        composer: view.composer,
        /** Apply the look values and draw one frame through the live post chain. */
        renderPost: () => view.render(),
        /**
         * M1's shipped post chain (post-identity.spec.ts compares against it). Its first
         * draw compiles one program the game never uses (33 → 34), so each draw re-arms the
         * guard: a test-only chain isn't a mid-play compile (M2 ticket 20).
         */
        legacyPost: () =>
          import('@render/post-legacy').then((m) => {
            const chain = m.createLegacyPost(renderer, scene, camera);
            return {
              render() {
                chain.render();
                guard.arm();
              },
              dispose: () => chain.dispose(),
            };
          }),
        bloom: view.bloom,
        look,
        rig,
        guard,
        stats,
        machine,
        get run() {
          return director.run;
        },
        get level() {
          return director.level;
        },
        chamber,
        decor: decor.group,
        vines,
        pickups: pickups.group,
        pickupsView: pickups,
        flames,
        blades,
        spikes,
        mummies,
        marks,
        bladeZone: zone,
        hero: hero.object,
        heroView: hero,
        /** Research: the three hero views, the active one and the Title trio. */
        heroes: {
          views: heroViews.map((v) => v.object),
          get active() {
            return heroState.active;
          },
          set active(i: number) {
            heroState.active = i;
          },
          get trio() {
            return heroState.trio;
          },
          set trio(on: boolean) {
            heroState.trio = on;
          },
          warmed: () => [...heroState.warmed],
          async timeParse(name: string) {
            const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
            const { clone } = await import('three/addons/utils/SkeletonUtils.js');
            const url = `${import.meta.env.BASE_URL}models/${name}.glb`;
            const t0 = performance.now();
            const buf = await (await fetch(url)).arrayBuffer();
            const t1 = performance.now();
            const gltf = await new GLTFLoader().parseAsync(buf, '');
            const t2 = performance.now();
            clone(gltf.scene);
            const t3 = performance.now();
            return { fetchMs: t1 - t0, parseMs: t2 - t1, cloneMs: t3 - t2, bytes: buf.byteLength };
          },
        },
        fx,
        damageFlash,
        cameraRig,
        shellCamera,
        winRays,
        /** The profiles' `player-db` (`localStorage`, or the dev guest's under `?shell=off`). */
        players,
        /** The shell's screen state; focus and error are the Player screen's (ticket 10). */
        get shell() {
          const screen = playerScreen.visible
            ? 'player'
            : titleScreen.visible
              ? 'title'
              : machine.state === 'win'
                ? 'win'
                : null;
          return { screen, player: activeName, balance: balance(), ...playerScreen.state };
        },
        sim: createDevSim(sim, loop, director),
      },
    });
  }

  director.start();
  // No frames while the first compile runs: a frame would compile the same programs
  // synchronously. The director reports a rejection itself.
  await compiled.catch(() => undefined);
  heroLoad.compiledMs = performance.now() - heroLoad.startMs;
  if (machine.state === 'failed') return;

  const timer = new Timer();
  let armed = false;
  renderer.setAnimationLoop((now) => {
    timer.update(now);
    const dt = timer.getDelta();
    loop.advance(dt);
    if (import.meta.env.DEV) {
      stats?.record(dt * 1000);
      // Arm on the first composed frame after the precompile (post-pass and shadow
      // programs compile on it), then check every frame.
      if (armed) guard.check();
      else if (machine.state !== 'loading' && machine.state !== 'building') {
        guard.arm();
        armed = true;
      }
    }
  });
}

try {
  const s = createShell();
  boot(s).catch((err: unknown) => {
    if (s.machine.state !== 'failed') s.machine.go('failed');
    s.showError(err);
  });
} catch (err) {
  console.error(err);
  document.body.dataset['ready'] = 'error';
}
