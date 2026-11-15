import { MeshStandardMaterial, ShaderLib, UniformsUtils } from 'three';
import type { WebGLProgramParametersWithUniforms } from 'three';
import { describe, expect, it } from 'vitest';
import { addVineShader } from '@render/vine-material';
import type { VineUniforms } from '@render/vine-material';

function patched() {
  const uniforms: VineUniforms = {
    swayTime: { value: 0 },
    swayAmp: { value: 0.1 },
    swayHz: { value: 0.3 },
    swayDepth: { value: 1 },
  };
  const material = new MeshStandardMaterial();
  addVineShader(material, uniforms);
  const shader = {
    uniforms: UniformsUtils.clone(ShaderLib.standard.uniforms),
    vertexShader: ShaderLib.standard.vertexShader,
    fragmentShader: ShaderLib.standard.fragmentShader,
  } as unknown as WebGLProgramParametersWithUniforms;
  material.onBeforeCompile(shader, null as never);
  return { material, uniforms, shader };
}

describe('addVineShader', () => {
  it('declares the fade attribute and varying at #include <common>, and sets vFade after begin_vertex', () => {
    const { vertexShader: v } = patched().shader;
    const common = v.indexOf('#include <common>');
    expect(v.indexOf('attribute float instanceFade')).toBeGreaterThan(common);
    expect(v.indexOf('varying float vFade')).toBeGreaterThan(common);
    expect(v.indexOf('vFade = instanceFade')).toBeGreaterThan(v.indexOf('#include <begin_vertex>'));
  });

  it('discards against a 4×4 ordered-dither threshold right after clipping_planes_fragment', () => {
    const { fragmentShader: f } = patched().shader;
    expect(f).toContain('varying float vFade');
    expect(f).toContain('gl_FragCoord');
    const at = f.indexOf('discard');
    expect(at).toBeGreaterThan(f.indexOf('#include <clipping_planes_fragment>'));
    expect(at).toBeLessThan(f.indexOf('#include <color_fragment>'));
  });

  it('sways by depth below the origin', () => {
    const { vertexShader: v } = patched().shader;
    expect(v).toContain('swayAmp');
    expect(v).toContain('swayDepth');
    expect(v).toContain('instanceMatrix[3]');
  });

  it('shares the uniforms object', () => {
    const { shader, uniforms } = patched();
    expect(shader.uniforms.swayAmp).toBe(uniforms.swayAmp);
  });

  it('uses one fixed program cache key', () => {
    expect(patched().material.customProgramCacheKey()).toBe('vine');
  });
});
