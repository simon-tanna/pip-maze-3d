import type { MeshStandardMaterial, WebGLProgramParametersWithUniforms } from 'three';

export interface VineUniforms {
  swayTime: { value: number }; // seconds of sim time
  swayAmp: { value: number }; // metres; 0 under reduced motion
  swayHz: { value: number };
  swayDepth: { value: number }; // metres below the node origin where the sway weight reaches 1
}

/**
 * Patch a standard material: sway weighted by depth below the node origin (so anchors and the
 * cap stay still, and bark and leaves move together).
 * The uniforms object is shared; the fixed cache key lets every patched clone share a program.
 */
export function addVineShader(material: MeshStandardMaterial, uniforms: VineUniforms): void {
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        [
          '#include <common>',
          'uniform float swayTime;',
          'uniform float swayAmp;',
          'uniform float swayHz;',
          'uniform float swayDepth;',
        ].join('\n'),
      )
      .replace(
        '#include <begin_vertex>',
        [
          '#include <begin_vertex>',
          'float swayW = clamp( -position.y / swayDepth, 0.0, 1.0 );',
          'float swayPhase = instanceMatrix[3].x * 1.7 + instanceMatrix[3].z * 2.3 + position.x * 3.1;',
          'transformed.xz += swayW * swayAmp * sin( 6.2831853 * swayHz * swayTime + swayPhase ) * vec2( 1.0, 0.6 );',
        ].join('\n'),
      );
  };
  material.customProgramCacheKey = () => 'vine';
}
