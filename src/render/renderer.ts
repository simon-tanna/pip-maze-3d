import {
  HalfFloatType,
  NeutralToneMapping,
  PCFShadowMap,
  SRGBColorSpace,
  Vector2,
  WebGLRenderTarget,
  WebGLRenderer,
} from 'three';
import type { IUniform, PerspectiveCamera, Scene } from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { VignetteShader } from 'three/addons/shaders/VignetteShader.js';
import { look } from './look';

/**
 * three's VignetteShader, except that at `offset` 0 (the vignette toggled off) it copies
 * its texel exactly with `texelFetch`. Interpolated `vUv` doesn't land exactly on texel
 * centres, so a filtered copy shifts a few pixels by one 8-bit step against M1's chain,
 * where OutputPass read the scene target directly. Offset > 0 is VignetteShader verbatim.
 */
const PostVignetteShader = {
  ...VignetteShader,
  fragmentShader: /* glsl */ `
    uniform float offset;
    uniform float darkness;
    uniform sampler2D tDiffuse;
    varying vec2 vUv;

    void main() {
      if ( offset == 0.0 ) {
        gl_FragColor = texelFetch( tDiffuse, ivec2( gl_FragCoord.xy ), 0 );
        return;
      }
      // Eskil's vignette
      vec4 texel = texture2D( tDiffuse, vUv );
      vec2 uv = ( vUv - vec2( 0.5 ) ) * vec2( offset );
      gl_FragColor = vec4( mix( texel.rgb, vec3( 1.0 - darkness ), dot( uv, uv ) ), texel.a );
    }`,
};

/**
 * The canvas and its post chain (ADR 0001): NeutralToneMapping, DPR capped by look,
 * EffectComposer → bloom → vignette → OutputPass (tone mapping + sRGB). The scene renders
 * into a multisampled HalfFloat target (the canvas has no AA of its own); the post buffer
 * the vignette writes is single-sample (a full-screen pass has no edges to antialias).
 */
export interface GameRenderer {
  renderer: WebGLRenderer;
  composer: EffectComposer;
  bloom: UnrealBloomPass;
  vignette: ShaderPass;
  /** Apply the current look values, then draw one frame through the post chain. */
  render(): void;
}

export function createRenderer(
  container: HTMLElement,
  scene: Scene,
  camera: PerspectiveCamera,
): GameRenderer {
  const renderer = new WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, look.renderer.maxPixelRatio));
  container.appendChild(renderer.domElement);

  // r187's EffectComposer starts with readBuffer = renderTarget2 (its clone of the target
  // passed in), and RenderPass draws the scene into readBuffer. The chain swaps exactly
  // twice a frame (vignette, output), so readBuffer is renderTarget2 at the start of every
  // frame: that one is the 4-sample scene target. Never call composer.reset(): it would
  // clone renderTarget1 back into both buffers.
  const post = new WebGLRenderTarget(1, 1, { type: HalfFloatType });
  post.texture.name = 'EffectComposer.rt1';
  const composer = new EffectComposer(renderer, post);
  composer.renderTarget2.dispose();
  const sceneTarget = new WebGLRenderTarget(1, 1, {
    type: HalfFloatType,
    samples: look.renderer.msaaSamples,
  });
  sceneTarget.texture.name = 'EffectComposer.rt2';
  composer.renderTarget2 = sceneTarget;
  composer.readBuffer = sceneTarget;

  const p = look.post;
  const bloom = new UnrealBloomPass(
    new Vector2(1, 1),
    p.bloomStrength,
    p.bloomRadius,
    p.bloomThreshold,
  );
  const vignette = new ShaderPass(PostVignetteShader);
  const vignetteUniforms = vignette.uniforms as {
    offset: IUniform<number>;
    darkness: IUniform<number>;
  };
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(bloom);
  composer.addPass(vignette);
  composer.addPass(new OutputPass());

  const resize = () => {
    const { clientWidth: w, clientHeight: h } = container;
    const dpr = Math.min(window.devicePixelRatio, look.renderer.maxPixelRatio);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    composer.setPixelRatio(dpr);
    composer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  new ResizeObserver(resize).observe(container);
  resize();

  return {
    renderer,
    composer,
    bloom,
    vignette,
    render() {
      renderer.toneMappingExposure = look.renderer.exposure;
      bloom.enabled = p.bloom;
      bloom.threshold = p.bloomThreshold;
      bloom.strength = p.bloomStrength;
      bloom.radius = p.bloomRadius;
      // "Off" keeps the pass (and so the even swap count) and sets offset 0, where the
      // shader copies the texel exactly. Darkness 0 would brighten the edges.
      vignetteUniforms.offset.value = p.vignette ? p.vignetteOffset : 0;
      vignetteUniforms.darkness.value = p.vignetteDarkness;
      composer.render();
    },
  };
}
