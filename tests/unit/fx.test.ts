import { afterEach, describe, expect, it, vi } from 'vitest';
import { AdditiveBlending } from 'three';
import type { Color, Mesh, ShaderMaterial } from 'three';
import { tileToWorld } from '@core/grid';
import { createSession, createSim, DEATH_TIMING } from '@game/sim';
import type { Sim } from '@game/sim';
import { createGameState } from '@game/state';
import { createFx, FX_CAPACITY } from '@render/fx';
import type { FxParticle } from '@render/fx';
import { look } from '@render/look';
import { color } from '@render/palette';

// Start (1,1); coin (2,1), key (3,1), chest (5,1); a flame at (4,1), live from 1500 ms.
const MAP = [
  [1, 1, 1, 1, 1, 1, 1],
  [1, 2, 0, 0, 0, 3, 1],
  [1, 1, 1, 1, 1, 1, 1],
];

function setup({ seed = 7, reducedMotion = false } = {}) {
  const machine = createGameState();
  const sim = createSim({
    map: MAP,
    machine,
    pickups: { coins: [{ col: 2, row: 1 }], key: { col: 3, row: 1 }, key2: null },
    session: createSession(),
    flames: [{ tile: { col: 4, row: 1 }, phase: 1000 }],
  });
  machine.go('building');
  machine.go('entering');
  machine.go('playing');
  const fx = createFx({ reducedMotion: () => reducedMotion });
  fx.build(seed);
  fx.listen(sim);
  const east = () => {
    while (sim.snapshot().hitStop) sim.update();
    sim.input.press('east');
    sim.input.release('east');
    while (sim.snapshot().moving) sim.update();
  };
  const live = (kind?: FxParticle['kind']) => {
    fx.update(sim.timeAt(0));
    return fx.particles().filter((p) => kind === undefined || p.kind === kind);
  };
  return { sim, fx, east, live };
}

afterEach(() => vi.restoreAllMocks());

describe('fx: pooled bursts on simulation events (counts from v2 createWorldFx)', () => {
  it('a landing kicks up 3 dust; a coin 8 sparkles; a key 16', () => {
    const g = setup();
    g.east(); // onto the coin
    expect(g.live('dust')).toHaveLength(look.fx.dustLand);
    expect(g.live('sparkle')).toHaveLength(look.fx.sparkleCoin);
    expect([look.fx.dustLand, look.fx.sparkleCoin, look.fx.sparkleKey]).toEqual([3, 8, 16]);
    g.east(); // onto the key
    expect(g.live('sparkle').length).toBe(look.fx.sparkleCoin + look.fx.sparkleKey);
  });

  it('a death puffs 10 at gone, and the respawn raises 6 dust on the start tile', () => {
    const g = setup();
    g.sim.ignoreHazards = true;
    g.east();
    g.east();
    g.east(); // onto the flame tile, still off
    g.sim.ignoreHazards = false;
    while (!g.sim.snapshot().dying) g.sim.update();
    const killed = g.sim.timeAt(0);
    expect(g.live('puff')).toHaveLength(0); // the collapse first
    while (g.sim.timeAt(0) < killed + DEATH_TIMING.gone) g.sim.update();
    expect(g.live('puff')).toHaveLength(look.fx.puffDeath);
    const start = tileToWorld(1, 1);
    const dust = g.live('dust').filter((p) => Math.hypot(p.x - start.x, p.z - start.z) < 1);
    expect(dust).toHaveLength(look.fx.dustRespawn);
    expect([look.fx.puffDeath, look.fx.dustRespawn]).toEqual([10, 6]);
  });

  it('a key fade-in (reveal or respawn) sparkles 10; the chest 28', () => {
    const g = setup();
    g.fx.keyAppeared(tileToWorld(3, 1), g.sim.timeAt(0));
    expect(g.live('sparkle')).toHaveLength(look.fx.sparkleKeyAppear);
    expect(look.fx.sparkleKeyAppear).toBe(10);
    expect(look.fx.sparkleChest).toBe(28);
  });

  it('each particle lives its kind’s lifetime of sim time, then is gone', () => {
    const g = setup();
    g.east();
    const t = g.sim.timeAt(0);
    g.fx.update(t + look.fx.dustLifeMs - 1);
    expect(g.fx.particles().filter((p) => p.kind === 'dust')).toHaveLength(3);
    g.fx.update(t + look.fx.dustLifeMs + 1);
    expect(g.fx.particles().filter((p) => p.kind === 'dust')).toHaveLength(0);
    expect([look.fx.dustLifeMs, look.fx.sparkleLifeMs, look.fx.puffLifeMs]).toEqual([
      360, 520, 420,
    ]);
  });

  it('never uses Math.random: the same seed and events replay the same particles', () => {
    // three.js draws object UUIDs from Math.random at construction; spy from the first event.
    const random = vi.spyOn(Math, 'random');
    const run = (seed: number) => {
      const g = setup({ seed });
      random.mockClear();
      g.east();
      g.east();
      g.fx.update(g.sim.timeAt(0) + 50);
      return g.fx.particles();
    };
    const a = run(7);
    expect(random).not.toHaveBeenCalled();
    expect(a.length).toBeGreaterThan(0);
    expect(run(7)).toEqual(a);
    expect(run(8)).not.toEqual(a);
  });

  it('is a function of sim time: a frozen clock draws the same frame', () => {
    const g = setup();
    g.east();
    const t = g.sim.timeAt(0) + 100;
    g.fx.update(t);
    const first = g.fx.particles();
    g.fx.update(t);
    expect(g.fx.particles()).toEqual(first);
  });

  it('the pool is fixed: bursts past capacity recycle the oldest', () => {
    const g = setup();
    for (let i = 0; i < 20; i++) g.fx.keyAppeared(tileToWorld(3, 1), g.sim.timeAt(0));
    expect(g.live().length).toBe(FX_CAPACITY.additive);
    expect(g.fx.drawn()).toEqual({ normal: 0, additive: FX_CAPACITY.additive });
  });

  it('teardown clears every live particle', () => {
    const g = setup();
    g.east();
    g.fx.teardown();
    expect(g.live()).toHaveLength(0);
  });
});

describe('fx: the death camera shake', () => {
  const dieAt = (reducedMotion: boolean) => {
    const g = setup({ reducedMotion });
    g.sim.ignoreHazards = true;
    g.east();
    g.east();
    g.east();
    g.sim.ignoreHazards = false;
    while (!g.sim.snapshot().dying) g.sim.update();
    return { g, killed: g.sim.timeAt(0) };
  };

  it('shakes for 120 ms after a death, then stops', () => {
    const { g, killed } = dieAt(false);
    const peak = Math.max(
      ...[10, 30, 50, 70, 90].map((dt) => {
        const s = g.fx.shake(killed + dt);
        return Math.max(Math.abs(s.x), Math.abs(s.y));
      }),
    );
    expect(peak).toBeGreaterThan(0);
    expect(peak).toBeLessThanOrEqual(look.fx.deathShakeAmplitude);
    expect(g.fx.shake(killed + look.fx.deathShakeMs + 1)).toEqual({ x: 0, y: 0 });
    expect(look.fx.deathShakeMs).toBe(120);
  });

  it('none under reduced motion', () => {
    const { g, killed } = dieAt(true);
    for (const dt of [0, 10, 30, 60, 90]) expect(g.fx.shake(killed + dt)).toEqual({ x: 0, y: 0 });
  });

  it('reads the death time from sim.heroDiedAt(), with no died event of its own', () => {
    const fx = createFx({ reducedMotion: () => false });
    fx.build(7);
    const sim = { on: () => undefined, heroDiedAt: () => 1000 } as unknown as Sim;
    fx.listen(sim);
    const s = fx.shake(1000 + look.fx.deathShakeMs / 4);
    expect(Math.hypot(s.x, s.y)).toBeGreaterThan(0);
  });
});

describe('fx: the particle shaders', () => {
  const materials = () => {
    const fx = createFx({ reducedMotion: () => false });
    return fx.group.children.map((c) => (c as Mesh).material as ShaderMaterial);
  };

  it('every literal smoothstep has edge0 < edge1 (GLSL leaves the reverse undefined)', () => {
    let seen = 0;
    for (const m of materials()) {
      const calls = m.fragmentShader.matchAll(/smoothstep\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,/g);
      for (const [, e0, e1] of calls) {
        seen++;
        expect(Number(e0)).toBeLessThan(Number(e1));
      }
    }
    expect(seen).toBeGreaterThan(0);
  });

  it('additive sparkles are linear in alpha: SrcAlpha blending, so rgb is not premultiplied', () => {
    const additive = materials().find((m) => m.blending === AdditiveBlending);
    expect(additive).toBeDefined();
    // AdditiveBlending is (SrcAlpha, One): an rgb already × a would land as rgb × a².
    expect(additive?.fragmentShader).not.toMatch(/gl_FragColor\s*=\s*vec4\(\s*vColor\.rgb\s*\*/);
  });
});

describe('fx: shape tunables live in look.fx', () => {
  const saved = { ...look.fx };
  afterEach(() => Object.assign(look.fx, saved));

  it('birth scale, spawn height and the floor clamp are read from look', () => {
    const g = setup();
    look.fx.dustScaleFrom = 2;
    look.fx.dustY = 0.2;
    g.east();
    const [d] = g.live('dust');
    expect(d?.size).toBeCloseTo(look.fx.dustSize * 2, 9);
    expect(d?.y).toBeCloseTo(0.2, 9);
    look.fx.floorY = 0.5;
    expect(g.live('dust')[0]?.y).toBeCloseTo(0.5, 9);
  });

  it('a vertical elevation band launches every dust straight up', () => {
    const g = setup();
    look.fx.dustElevationMin = 90;
    look.fx.dustElevationMax = 90;
    g.east();
    const t = g.sim.timeAt(0);
    g.fx.update(t);
    const born = g.fx.particles().filter((p) => p.kind === 'dust');
    g.fx.update(t + 100);
    const later = g.fx.particles().filter((p) => p.kind === 'dust');
    expect(later).toHaveLength(born.length);
    later.forEach((p, i) => {
      expect(p.x).toBeCloseTo(born[i]?.x ?? NaN, 6);
      expect(p.z).toBeCloseTo(born[i]?.z ?? NaN, 6);
      expect(p.y).toBeGreaterThan(born[i]?.y ?? Infinity);
    });
  });
});

describe('fx: a floor spike’s telegraph dust (M2 ticket 13)', () => {
  it('raises dustCount motes of dustSize from the plate’s rim, gone after dustLifeMs', () => {
    const fx = createFx({ reducedMotion: () => false });
    fx.build(3);
    const s = look.spike;
    expect([s.dustCount, s.dustSize, s.dustLifeMs]).toEqual([19, 0.25, 1010]);
    const at = { x: 11, z: 9 };
    fx.floorSpikeDust(at, 1000);
    fx.update(1000);
    const born = fx.particles();
    expect(born).toHaveLength(19);
    const half = s.plateSize / 2;
    for (const p of born) {
      expect(p.kind).toBe('dust');
      expect(p.size).toBeCloseTo(s.dustSize * look.fx.dustScaleFrom, 6);
      // On the rim: inside the plate's square, within the frame's width of its edge.
      const edge = Math.max(Math.abs(p.x - at.x), Math.abs(p.z - at.z));
      expect(edge).toBeLessThanOrEqual(half + 1e-6);
      expect(edge).toBeGreaterThan(half - s.frameWidth - 1e-6);
    }
    fx.update(1000 + s.dustLifeMs - 1);
    expect(fx.particles()).toHaveLength(19);
    fx.update(1000 + s.dustLifeMs);
    expect(fx.particles()).toHaveLength(0);
  });

  it('holds four spikes’ dust at once beside the hero’s', () => {
    expect(FX_CAPACITY.normal).toBeGreaterThanOrEqual(4 * look.spike.dustCount + 6);
  });
});

describe('fx: a wall spike’s telegraph dust (M2 ticket 14)', () => {
  /** Dust from a wall spike at `at` on `axis`, born at 1000, then drawn at `t`. */
  const wallDust = (axis: 'ns' | 'ew', t: number) => {
    const fx = createFx({ reducedMotion: () => false });
    fx.build(3);
    fx.wallSpikeDust({ x: 11, z: 9 }, axis, 1000);
    fx.update(1000);
    const born = fx.particles();
    fx.update(t);
    return { born, later: fx.particles(), fx };
  };

  it('drops dustCount motes from both slots, above the cones, near the walls', () => {
    const s = look.spike;
    const { born } = wallDust('ns', 1000);
    expect(born).toHaveLength(s.dustCount);
    const north = born.filter((p) => p.z < 9);
    const south = born.filter((p) => p.z > 9);
    expect(north.length).toBeGreaterThan(0);
    expect(south.length).toBeGreaterThan(0);
    for (const p of born) {
      expect(p.kind).toBe('dust');
      expect(p.size).toBeCloseTo(s.dustSize * look.fx.dustScaleFrom, 6);
      expect(p.y).toBeGreaterThan(s.wallHigh); // from the slot's top
      expect(Math.abs(p.z - 9)).toBeGreaterThan(0.8); // at the wall faces (1 m out)
      expect(Math.abs(p.z - 9)).toBeLessThan(1);
      expect(Math.abs(p.x - 11)).toBeLessThan(0.5); // across the slot
    }
    // 'ew': the same off the west and east walls.
    for (const p of wallDust('ew', 1000).born) {
      expect(Math.abs(p.x - 11)).toBeGreaterThan(0.8);
      expect(Math.abs(p.z - 9)).toBeLessThan(0.5);
    }
  });

  it('falls, drifting into the corridor, and is gone after dustLifeMs', () => {
    const s = look.spike;
    const { born, later, fx } = wallDust('ns', 1400);
    expect(later).toHaveLength(born.length);
    later.forEach((p, i) => {
      const b = born[i];
      expect(p.y).toBeLessThan(b?.y ?? -Infinity);
      expect(Math.abs(p.z - 9)).toBeLessThan(Math.abs((b?.z ?? 0) - 9));
    });
    fx.update(1000 + s.dustLifeMs);
    expect(fx.particles()).toHaveLength(0);
  });

  it('holds four floor and four wall spikes’ dust at once beside the hero’s', () => {
    expect(FX_CAPACITY.normal).toBeGreaterThanOrEqual(8 * look.spike.dustCount + 6);
  });
});

describe('fx: a mummy’s crumble dust (M2 ticket 17)', () => {
  it('sends up dustCount motes of the preset’s size and life, rising off the body', () => {
    const fx = createFx({ reducedMotion: () => false });
    fx.build(5);
    const m = look.mummy;
    expect([m.dustCount, m.dustSize, m.dustLifeMs]).toEqual([14, 0.15, 700]);
    const at = { x: 31, z: 3 };
    fx.mummyDust(at, 2000);
    fx.update(2000);
    const born = fx.particles();
    expect(born).toHaveLength(14);
    for (const p of born) {
      expect(p.kind).toBe('dust');
      expect(p.size).toBeCloseTo(m.dustSize * look.fx.dustScaleFrom, 6);
      expect(Math.hypot(p.x - at.x, p.z - at.z)).toBeLessThan(0.4);
    }
    const meanY = (ps: FxParticle[]) => ps.reduce((a, p) => a + p.y, 0) / ps.length;
    const startY = meanY(born);
    fx.update(2000 + m.dustLifeMs / 2);
    expect(meanY(fx.particles())).toBeGreaterThan(startY);
    fx.update(2000 + m.dustLifeMs);
    expect(fx.particles()).toHaveLength(0);
  });

  it('tints them LINEN and BONE', () => {
    const fx = createFx({ reducedMotion: () => false });
    fx.build(5);
    fx.mummyDust({ x: 0, z: 0 }, 0);
    fx.update(0);
    const mesh = fx.group.getObjectByName('fx_normal') as Mesh;
    const tint = mesh.geometry.getAttribute('fxColor');
    const key = (r: number, g: number, b: number) => [r, g, b].map((v) => v.toFixed(5)).join();
    const of = (c: Color) => key(c.r, c.g, c.b);
    const allowed = new Set([of(color('LINEN')), of(color('BONE'))]);
    const tints = new Set<string>();
    for (let i = 0; i < 14; i++) tints.add(key(tint.getX(i), tint.getY(i), tint.getZ(i)));
    for (const t of tints) expect(allowed.has(t)).toBe(true);
    expect(tints.size).toBe(2);
  });
});
