import { describe, expect, it } from 'vitest';
import { createLookRegistry } from '@render/look/registry';
import { look, lookSections } from '@render/look';

describe('look registry', () => {
  it('returns the live values object for a section', () => {
    const reg = createLookRegistry();
    const fx = reg.section('fx', { dustCount: 3, shake: true }, { dustCount: [0, 20, 1] });
    expect(fx.dustCount).toBe(3);
    fx.dustCount = 5; // the panel mutates this object; readers see it next frame
    expect(reg.sections()[0]?.values.dustCount).toBe(5);
  });

  it('lists sections in registration order with their control ranges', () => {
    const reg = createLookRegistry();
    reg.section('a', { x: 1 }, { x: [0, 2, 0.1] });
    reg.section('b', { y: false });
    expect(reg.sections().map((s) => s.name)).toEqual(['a', 'b']);
    expect(reg.sections()[0]?.ranges).toEqual({ x: [0, 2, 0.1] });
  });

  it('refuses two sections with one name', () => {
    const reg = createLookRegistry();
    reg.section('camera', { fov: 57 });
    expect(() => reg.section('camera', { fov: 60 })).toThrow(/camera/);
  });
});

describe('look', () => {
  it('holds the post and light starting values from the spec', () => {
    expect(look.post.bloomThreshold).toBe(1.0);
    expect(look.post.bloomStrength).toBe(0.45);
    // DPR 2 quadruples the 4x-MSAA HalfFloat + bloom fill: 50 ms frames on an M3 Retina.
    expect(look.renderer.maxPixelRatio).toBe(1);
    expect(look.renderer.msaaSamples).toBe(4);
    expect(look.lights.keyElevationDeg).toBeGreaterThanOrEqual(55);
    expect(look.lights.keyElevationDeg).toBeLessThanOrEqual(60);
    expect(look.lights.poolSlots).toBe(6);
  });

  it('holds the shell preset (map ticket 05, the spec’s Look → look/shell.ts) whole', () => {
    expect({ ...look.shell }).toEqual({
      titleUp: 16,
      titleBack: 10,
      titleSide: 5,
      titleDrift: 3,
      titleDriftS: 24,
      craneMs: 900,
      pushBack: 2.4,
      pushUp: 7.5,
      pushLookY: 0.8,
      pushMs: 700,
      raySize: 5.5,
      glowScale: 0.45,
      rayShare: 1 / 2.6,
      rayInner: 20,
      glowMid: 0.35,
      rayGain: 0.55,
      raySpinS: 40,
      rayFadeMs: 400,
      glowGain: 2.4,
      centreLift: 0.9,
      behindPip: 0.6,
      playerLockMs: 200,
      titleLockMs: 200,
      winLockMs: 200,
      finalLockMs: 1000,
      nameErrorMs: 1500,
      textFadeMs: 260,
      pulseMs: 700,
      pulseMin: 0.35,
      winCrossfadeMs: 250,
    });
    expect(lookSections().map((s) => s.name)).toContain('shell');
  });

  it('holds the spike look preset (map ticket 07), less the rejected floor decal', () => {
    expect({ ...look.spike }).toEqual({
      floorHeight: 1.25,
      floorGrid: 4,
      floorConeRadius: 0.115,
      plateSize: 1.76,
      frameWidth: 0.07,
      frameHeight: 0.07,
      frameHeat: 0.55,
      heatWhileUp: 0.3,
      wallPerSide: 6,
      wallLow: 0.35,
      wallHigh: 1,
      wallReach: 0.95,
      wallConeRadius: 0.08,
      wallStagger: 0.16,
      slotHeat: 1.6,
      peek: 0.1,
      peekMs: 120,
      offProud: 0.015,
      popMs: 120,
      popOvershoot: 1.4,
      sinkMs: 120,
      coolMs: 470,
      rumble: 0.05,
      rumbleHz: 22,
      dustCount: 19,
      dustSize: 0.25,
      dustLifeMs: 1010,
    });
  });

  it('holds the mummy look preset (map ticket 10) as the human tuned it', () => {
    expect({ ...look.mummy }).toEqual({
      height: 2.1,
      hunchDeg: 18,
      headDropDeg: -23,
      torsoWidth: 0.38,
      torsoDepth: 0.43,
      reach: 0.54,
      armRadius: 0.09,
      armDropDeg: 11,
      bands: 5,
      wrapWidth: 0.075,
      wrapTiltDeg: 16,
      ribs: 2,
      jawOpen: 0.09,
      fingerCurlDeg: 37,
      footLift: 0.08,
      stripLength: 0.86,
      stripSwingDeg: 45,
      eyeSize: 0.05,
      eyeSpacing: 0.1,
      eyeDepth: 0.01,
      patrolGlow: 1.85,
      alertPeak: 4.3,
      alertPeakAt: 0.44,
      chaseGlow: 5.35,
      searchFadeMs: 1200,
      bloomLine: 2,
      normPower: 0.5,
      rimStrength: 0.6,
      rimPower: 2.5,
      roughness: 0.9,
      walkBob: 0.05,
      walkRollDeg: 6,
      walkStrideDeg: 22,
      dragDip: 0.03,
      chaseLeanDeg: 14,
      chaseBob: 0.09,
      chaseStrideDeg: 35,
      chaseArmRaiseDeg: 22,
      turnMs: 150,
      alertTurnMs: 200,
      rearDeg: 30,
      rearRise: 0.13,
      rearArmDeg: 45,
      searchSwivelDeg: 53,
      popSize: 34,
      popRise: 28,
      popMs: 600,
      popLift: 0.25,
      crumbleSquash: 0.4,
      crumbleSink: 0.25,
      crumbleMs: 300,
      dustCount: 14,
      dustSize: 0.15,
      dustLifeMs: 700,
      // Ticket 17's implementation values, outside the prototype's preset.
      dustRadius: 0.75,
      fadeMs: 100,
      blobRadius: 0.5,
      blobOpacity: 0.55,
      blobFalloff: 1.5,
      // M3 ticket 04: the sidestep (the mummies-meet ticket's reach, touch and limits).
      sidestepReach: 2,
      sidestepTouch: 0.8,
      sidestepMax: 0.6,
      sidestepChaseMax: 0.3,
      sidestepYaw: 0.2,
    });
  });

  it('every mummy value sits inside its panel range', () => {
    const s = lookSections().find((x) => x.name === 'mummy');
    for (const [key, value] of Object.entries(look.mummy)) {
      const range = (s?.ranges as Record<string, readonly number[]>)[key];
      expect(range, key).toBeDefined();
      const [min = NaN, max = NaN] = range ?? [];
      expect(value, key).toBeGreaterThanOrEqual(min);
      expect(value, key).toBeLessThanOrEqual(max);
    }
  });

  it("caps the sidestep's panel ranges at the mummies-meet decision's limits", () => {
    const ranges = lookSections().find((x) => x.name === 'mummy')?.ranges as Record<
      string,
      readonly number[]
    >;
    // The decision: a yielder steps at most 0.6 m (half a 2 m tile less the 0.4 m body
    // radius, so never into a wall), and a chaser stays under the 0.4 m body radius.
    expect(ranges.sidestepMax?.[1]).toBeLessThanOrEqual(0.6);
    expect(ranges.sidestepChaseMax?.[1]).toBeLessThan(0.4);
  });

  it('registers every section with the panel registry', () => {
    const names = lookSections().map((s) => s.name);
    for (const name of Object.keys(look)) expect(names).toContain(name);
  });
});
