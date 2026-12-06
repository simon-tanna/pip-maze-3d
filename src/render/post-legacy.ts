import { HalfFloatType, Vector2, WebGLRenderTarget } from 'three';
import type { IUniform, PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { VignetteShader } from 'three/addons/shaders/VignetteShader.js';
import { look } from './look';

/**
 * Dev only: M1's post chain as it shipped, for `post-identity.spec.ts` to compare against
 * the live one (M2 ticket 01). Both composer buffers are 4-sample (the composer's clone),
 * and "vignette off" disables the pass. Sized to the renderer when built; draws to the
 * canvas with the current look values.
 */
export function createLegacyPost(
  renderer: WebGLRenderer,
  scene: Scene,
  camera: PerspectiveCamera,
): { render(): void; dispose(): void } {
  const target = new WebGLRenderTarget(1, 1, {
    type: HalfFloatType,
    samples: look.renderer.msaaSamples,
  });
  target.texture.name = 'EffectComposer.rt1';
  const composer = new EffectComposer(renderer, target);
  const p = look.post;
  const bloom = new UnrealBloomPass(
    new Vector2(1, 1),
    p.bloomStrength,
    p.bloomRadius,
    p.bloomThreshold,
  );
  const vignette = new ShaderPass(VignetteShader);
  const u = vignette.uniforms as { offset: IUniform<number>; darkness: IUniform<number> };
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(bloom);
  composer.addPass(vignette);
  composer.addPass(new OutputPass());
  const size = renderer.getSize(new Vector2());
  composer.setPixelRatio(renderer.getPixelRatio());
  composer.setSize(size.x, size.y);

  return {
    render() {
      renderer.toneMappingExposure = look.renderer.exposure;
      bloom.enabled = p.bloom;
      bloom.threshold = p.bloomThreshold;
      bloom.strength = p.bloomStrength;
      bloom.radius = p.bloomRadius;
      vignette.enabled = p.vignette;
      u.offset.value = p.vignetteOffset;
      u.darkness.value = p.vignetteDarkness;
      composer.render();
    },
    dispose() {
      bloom.dispose();
      vignette.dispose();
      composer.dispose();
    },
  };
}
