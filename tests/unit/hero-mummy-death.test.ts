/**
 * M2 ticket 19: death by mummy. A mummy kill flashes Pip `CURSE` (not `CREAM`) and knocks
 * Pip along `hero − from`, away from the mummy, not opposite the facing. Every other cause
 * keeps M1's `CREAM` flash and opposite-facing knockback. The flash colour is a uniform, so
 * the `hero-rim` program is untouched.
 */
import type { MeshStandardMaterial, WebGLProgramParametersWithUniforms } from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { instantiateCharacter } from '@assets/models';
import type { WorldXZ } from '@core/grid';
import { createSession, createSim, DEATH_TIMING } from '@game/sim';
import type { DeathCause } from '@game/sim';
import { createGameState } from '@game/state';
import {
  createHeroView,
  HERO_MODEL,
  HIT_FLASH,
  heroFrame,
  knockback,
  KNOCKBACK_FALLBACK_M,
} from '@render/hero';
import type { HeroFrame, HeroView } from '@render/hero';
import { look } from '@render/look';
import { color } from '@render/palette';
import { parseModel } from './support/glb';

let gltf: GLTF;
beforeAll(async () => {
  gltf = await parseModel(HERO_MODEL);
});
const pip = (reducedMotion = false) =>
  createHeroView(instantiateCharacter(gltf), { reducedMotion: () => reducedMotion });

const SPOT: WorldXZ = { x: 10, z: 4 };
const mummy = (from: WorldXZ): DeathCause => ({ kind: 'mummy', from });

/** A frame `t` ms after a kill at 1000 ms, at SPOT, facing east. */
const after = (t: number, cause: DeathCause | null, over: Partial<HeroFrame> = {}): HeroFrame => ({
  position: SPOT,
  facing: 'east',
  timeMs: 1000 + t,
  moving: false,
  fallen: t < DEATH_TIMING.gone,
  diedAtMs: 1000,
  cause,
  ...over,
});

/** Where the view draws the hero once the knockback has run out (still collapsing). */
const knockedTo = (hero: HeroView, cause: DeathCause | null) => {
  hero.update(after(look.hero.knockbackMs, cause));
  return { x: hero.object.position.x - SPOT.x, z: hero.object.position.z - SPOT.z };
};

/** Every Pip material carrying the `hero-rim` patch. */
function rimMaterials(hero: HeroView): MeshStandardMaterial[] {
  const out: MeshStandardMaterial[] = [];
  hero.object.getObjectByName('pip')?.traverse((o) => {
    const m = (o as { material?: MeshStandardMaterial }).material;
    if (m?.customProgramCacheKey && m.customProgramCacheKey() === 'hero-rim') out.push(m);
  });
  return out;
}

/** Run a material's patch on a stand-in shader; return its uniforms and fragment source. */
function compiled(m: MeshStandardMaterial) {
  const shader = {
    uniforms: {},
    fragmentShader: '#include <common>\n#include <emissivemap_fragment>',
  } as unknown as WebGLProgramParametersWithUniforms;
  m.onBeforeCompile(shader, undefined as never);
  return shader;
}

describe('knockback direction', () => {
  it('a hazard (no `from`) knocks opposite the facing', () => {
    expect(knockback(SPOT, 'east', { kind: 'flame' }, 0.25)).toEqual({ x: -0.25, z: -0 });
    expect(knockback(SPOT, 'north', null, 0.25)).toEqual({ x: -0, z: 0.25 });
  });

  it('a mummy from behind knocks Pip away from it, not opposite the facing', () => {
    // Facing east; the mummy catches up from the west. Opposite-facing would be into it.
    const k = knockback(SPOT, 'east', mummy({ x: SPOT.x - 0.6, z: SPOT.z }), 0.25);
    expect(k.x).toBeCloseTo(0.25, 12);
    expect(k.z).toBeCloseTo(0, 12);
    // From the side, off-axis: along the centre-to-centre line, at full length.
    const d = knockback(SPOT, 'east', mummy({ x: SPOT.x - 0.3, z: SPOT.z - 0.4 }), 0.25);
    expect(d.x).toBeCloseTo(0.15, 12);
    expect(d.z).toBeCloseTo(0.2, 12);
  });

  it('coincident centres (within 0.05 m) fall back to opposite-facing', () => {
    expect(KNOCKBACK_FALLBACK_M).toBe(0.05);
    for (const off of [0, 0.01, 0.049]) {
      const k = knockback(SPOT, 'east', mummy({ x: SPOT.x - off, z: SPOT.z }), 0.25);
      expect(k.x, `offset ${off}`).toBeCloseTo(-0.25, 12);
      expect(k.z, `offset ${off}`).toBeCloseTo(0, 12);
    }
    // Just past the fallback: away from the mummy again.
    expect(knockback(SPOT, 'east', mummy({ x: SPOT.x - 0.051, z: SPOT.z }), 0.25).x).toBeCloseTo(
      0.25,
      12,
    );
  });
});

describe('hero view: death by mummy', () => {
  it('a mummy from behind knocks the drawn hero away from it', () => {
    const k = knockedTo(pip(), mummy({ x: SPOT.x - 0.6, z: SPOT.z }));
    expect(k.x).toBeCloseTo(look.hero.knockbackM, 9);
    expect(k.z).toBeCloseTo(0, 9);
  });

  it('coincident centres knock the drawn hero opposite its facing', () => {
    const k = knockedTo(pip(), mummy({ ...SPOT }));
    expect(k.x).toBeCloseTo(-look.hero.knockbackM, 9);
    expect(k.z).toBeCloseTo(0, 9);
  });

  it('a hazard kill keeps M1: opposite the facing', () => {
    const k = knockedTo(pip(), { kind: 'blade' });
    expect(k.x).toBeCloseTo(-look.hero.knockbackM, 9);
  });

  it('a mummy kill flashes CURSE at curseFlash; a hazard kill flashes CREAM at hitFlash', () => {
    expect(look.hero.curseFlash).toBe(1.6);
    expect(look.hero.curseFlash).toBeLessThan(2); // under the bloom line

    const cursed = pip();
    cursed.update(after(0, mummy({ x: SPOT.x - 0.6, z: SPOT.z })));
    expect(cursed.fx()).toMatchObject({ flash: look.hero.curseFlash, flashColor: 'CURSE' });
    const uniforms = compiled(rimMaterials(cursed)[0] as MeshStandardMaterial).uniforms;
    expect(uniforms['flashColor']?.value.equals(color('CURSE'))).toBe(true);
    expect(uniforms['hitFlash']?.value).toBe(look.hero.curseFlash);
    // The rim itself stays CREAM.
    expect(uniforms['rimColor']?.value.equals(color('CREAM'))).toBe(true);
    // Same 80 ms as the CREAM flash.
    cursed.update(after(look.hero.hitFlashMs, mummy({ x: SPOT.x - 0.6, z: SPOT.z })));
    expect(cursed.fx().flash).toBe(0);

    const burnt = pip();
    burnt.update(after(0, { kind: 'flame' }));
    expect(burnt.fx()).toMatchObject({ flash: look.hero.hitFlash, flashColor: 'CREAM' });
    const u2 = compiled(rimMaterials(burnt)[0] as MeshStandardMaterial).uniforms;
    expect(u2['flashColor']?.value.equals(color('CREAM'))).toBe(true);
  });

  it('the CURSE flash passes the same reduced-motion gate as the CREAM flash', () => {
    for (const cause of [{ kind: 'flame' } as DeathCause, mummy({ x: 0, z: 0 })]) {
      const reduced = pip(true);
      reduced.update(after(0, cause));
      const on = cause.kind === 'mummy' ? look.hero.curseFlash : look.hero.hitFlash;
      expect(reduced.fx().flash, cause.kind).toBe(HIT_FLASH.underReducedMotion ? on : 0);
    }
  });

  it('the program key is unchanged: the flash colour is a uniform, not a recompile', () => {
    const hero = pip();
    const mats = rimMaterials(hero);
    expect(mats.length).toBeGreaterThan(0);
    hero.update(after(0, { kind: 'flame' }));
    const before = mats.map((m) => ({
      key: m.customProgramCacheKey(),
      version: m.version,
      source: compiled(m).fragmentShader,
    }));
    hero.update(after(1, mummy({ x: SPOT.x - 0.6, z: SPOT.z })));
    expect(hero.fx().flashColor).toBe('CURSE');
    const now = mats.map((m) => ({
      key: m.customProgramCacheKey(),
      version: m.version,
      source: compiled(m).fragmentShader,
    }));
    expect(now).toEqual(before);
    expect(now.every((m) => m.key === 'hero-rim')).toBe(true);
    expect(now[0]?.source).toContain('uniform vec3 flashColor;');
  });

  it('no death: the flash colour rests at CREAM', () => {
    const hero = pip();
    hero.update(after(0, null, { diedAtMs: null, fallen: false }));
    expect(hero.fx()).toMatchObject({ flash: 0, flashColor: 'CREAM' });
  });
});

describe('heroFrame carries the death cause', () => {
  it('reads sim.heroDeathCause()', () => {
    const machine = createGameState();
    const sim = createSim({
      map: [
        [1, 1, 1, 1, 1],
        [1, 2, 0, 0, 1],
        [1, 1, 1, 1, 1],
      ],
      machine,
      pickups: { coins: [], key: { col: 3, row: 1 }, key2: null },
      session: createSession(),
      flames: [{ tile: { col: 2, row: 1 }, phase: 1000 }],
    });
    machine.go('building');
    machine.go('entering');
    machine.go('playing');
    expect(heroFrame(sim, 0).cause).toBeNull();
    sim.input.press('east');
    sim.input.release('east');
    while (!sim.snapshot().dying) sim.update();
    expect(heroFrame(sim, 0).cause).toEqual({ kind: 'flame' });
  });
});
