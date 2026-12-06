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

  it('registers every section with the panel registry', () => {
    const names = lookSections().map((s) => s.name);
    for (const name of Object.keys(look)) expect(names).toContain(name);
  });
});
