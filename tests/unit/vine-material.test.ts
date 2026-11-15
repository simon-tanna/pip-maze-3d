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
  it('has no fade: no discard, instanceFade or vFade in either shader', () => {
    const { vertexShader: v, fragmentShader: f } = patched().shader;
    expect(f).not.toContain('discard');
    expect(v).not.toContain('instanceFade');
    expect(f).not.toContain('vFade');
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
