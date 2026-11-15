import type { MeshStandardMaterial, WebGLProgramParametersWithUniforms } from 'three';

export interface VineUniforms {
  swayTime: { value: number }; // seconds of sim time
  swayAmp: { value: number }; // metres; 0 under reduced motion
  swayHz: { value: number };
  swayDepth: { value: number }; // metres below the node origin where the sway weight reaches 1
}

export const FADE_ATTRIBUTE = 'instanceFade';

/** Ordered-dither thresholds, strictly inside (0, 1): fade 1 never discards, fade 0 always does. */
const BAYER_4X4 = `const float bayer4[16] = float[16](
  0.5/16.0, 8.5/16.0, 2.5/16.0, 10.5/16.0,
  12.5/16.0, 4.5/16.0, 14.5/16.0, 6.5/16.0,
  3.5/16.0, 11.5/16.0, 1.5/16.0, 9.5/16.0,
  15.5/16.0, 7.5/16.0, 13.5/16.0, 5.5/16.0 );`;

/**
 * Patch a standard material: sway weighted by depth below the node origin (so anchors and the
 * cap stay still, and bark and leaves move together), and a dithered discard on `instanceFade`.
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
          `attribute float ${FADE_ATTRIBUTE};`,
          'varying float vFade;',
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
          `vFade = ${FADE_ATTRIBUTE};`,
          'float swayW = clamp( -position.y / swayDepth, 0.0, 1.0 );',
          'float swayPhase = instanceMatrix[3].x * 1.7 + instanceMatrix[3].z * 2.3 + position.x * 3.1;',
          'transformed.xz += swayW * swayAmp * sin( 6.2831853 * swayHz * swayTime + swayPhase ) * vec2( 1.0, 0.6 );',
        ].join('\n'),
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying float vFade;\n${BAYER_4X4}`)
      .replace(
        '#include <clipping_planes_fragment>',
        [
          '#include <clipping_planes_fragment>',
          'ivec2 bayerXY = ivec2( mod( gl_FragCoord.xy, 4.0 ) );',
          'if ( vFade < bayer4[ bayerXY.y * 4 + bayerXY.x ] ) discard;',
        ].join('\n'),
      );
  };
  material.customProgramCacheKey = () => 'vine';
}
