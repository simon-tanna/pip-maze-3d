import { BODY_CAPSULE } from '@core/blade';
import { TILE_SIZE } from '@core/grid';
import { section } from './registry';

/**
 * Mummies (M2): the mummy look prototype's preset (map ticket 10, tuned live by the human),
 * as recorded. The greybox capsule (ticket 11) read `height` and the crumble; the real
 * model (tickets 16–18) reads the rest, and ticket 12's pops read the `pop*` values. Every
 * curve runs on sim time; the ms here are feel.
 */
export const mummy = section(
  'mummy',
  {
    /** Standing height, m (the capsule's too). */
    height: 2.1,
    /** Spine hunch and head pitch (negative: craned up, so the eyes face the camera). */
    hunchDeg: 18,
    headDropDeg: -23,
    torsoWidth: 0.38,
    torsoDepth: 0.43,
    /** The hand tip's reach ahead of the centre, m. */
    reach: 0.54,
    armRadius: 0.09,
    armDropDeg: 11,
    /** Bandage wraps per limb segment, their width (m) and spiral tilt. */
    bands: 5,
    wrapWidth: 0.075,
    wrapTiltDeg: 16,
    ribs: 2,
    jawOpen: 0.09,
    fingerCurlDeg: 37,
    footLift: 0.08,
    /** The loose strip's length (m) and swing. */
    stripLength: 0.86,
    stripSwingDeg: 45,
    /** Eyes: size, spacing and depth proud of the sockets, m. */
    eyeSize: 0.05,
    eyeSpacing: 0.1,
    eyeDepth: 0.01,
    /** `CURSE` eye emissive: patrol (under the bloom line of 2), the alert peak … */
    patrolGlow: 1.85,
    alertPeak: 4.3,
    /** … reached at this fraction of the 350 ms alert, the chase hold … */
    alertPeakAt: 0.44,
    chaseGlow: 5.35,
    /** … and the search fade back to patrol, ms. */
    searchFadeMs: 1200,
    /**
     * M3 ticket 05, the eye crowd (the several-mummies map ticket's eyes variant B,
     * `.scratch/m3-map/issues/03-several-mummies-read.md`): when n live mummies glow above
     * `bloomLine`, each is drawn at `bloomLine + (glow − bloomLine) / n^normPower`.
     */
    bloomLine: 2,
    normPower: 0.5,
    /** `CURSE_DARK` rim strength and power; linen roughness. */
    rimStrength: 0.6,
    rimPower: 2.5,
    roughness: 0.9,
    /** Walk gait (patrol, return). */
    walkBob: 0.05,
    walkRollDeg: 6,
    walkStrideDeg: 22,
    dragDip: 0.03,
    /** Chase gait. */
    chaseLeanDeg: 14,
    chaseBob: 0.09,
    chaseStrideDeg: 35,
    chaseArmRaiseDeg: 22,
    /** Facing turns (shortest arc), and the alert turn to the hero, ms. */
    turnMs: 150,
    alertTurnMs: 200,
    /** The alert rear-up. */
    rearDeg: 30,
    rearRise: 0.13,
    rearArmDeg: 45,
    searchSwivelDeg: 53,
    /** "!" / "?" pops: size and rise (px), life (ms), lift above the crown (m). */
    popSize: 34,
    popRise: 28,
    popMs: 600,
    popLift: 0.25,
    /** Crumble: squash to this fraction, sink this far (m), over this many ms … */
    crumbleSquash: 0.4,
    crumbleSink: 0.25,
    crumbleMs: 300,
    /**
     * … with `LINEN`/`BONE` dust: motes, size (m) and life (ms), spawned within this share
     * of the body capsule's radius.
     */
    dustCount: 14,
    dustSize: 0.15,
    dustLifeMs: 700,
    dustRadius: 0.75,
    /**
     * Not in the prototype's preset (M2 ticket 17, the skinned model): the crossfade between
     * clips on a state change (never inside a step's stand), and the `INK` blob shadow under
     * the feet (radius m, opacity, falloff), Pip's values with a wider footprint.
     */
    fadeMs: 100,
    blobRadius: 0.5,
    blobOpacity: 0.55,
    blobFalloff: 1.5,
    /**
     * M3 ticket 04, the sidestep (`mummy-sidestep.ts`; the mummies-meet ticket's decision:
     * change the reach, touch and limits only with a decision). Two centres closer than
     * `sidestepReach` (m) start to step apart, fully at `sidestepTouch` (`bodiesTouch`); the
     * yielder steps up to `sidestepMax` (a tile less the body radius, so never into a wall),
     * a chaser never more than `sidestepChaseMax` (under the body radius, so its drawn body
     * still covers what kills); `sidestepYaw` (rad) is the shoulder turn at a full step.
     */
    sidestepReach: 2,
    sidestepTouch: 0.8,
    sidestepMax: 0.6,
    sidestepChaseMax: 0.3,
    sidestepYaw: 0.2,
  },
  {
    height: [1.4, 2.4, 0.01],
    hunchDeg: [0, 45, 1],
    headDropDeg: [-45, 45, 1],
    torsoWidth: [0.2, 0.6, 0.01],
    torsoDepth: [0.2, 0.6, 0.01],
    reach: [0.2, 0.8, 0.01],
    armRadius: [0.03, 0.15, 0.005],
    armDropDeg: [0, 45, 1],
    bands: [0, 10, 1],
    wrapWidth: [0.02, 0.15, 0.005],
    wrapTiltDeg: [0, 45, 1],
    ribs: [0, 5, 1],
    jawOpen: [0, 0.2, 0.005],
    fingerCurlDeg: [0, 90, 1],
    footLift: [0, 0.2, 0.005],
    stripLength: [0, 1.5, 0.01],
    stripSwingDeg: [0, 90, 1],
    eyeSize: [0.02, 0.1, 0.005],
    eyeSpacing: [0.05, 0.2, 0.005],
    eyeDepth: [0, 0.03, 0.001],
    patrolGlow: [0, 1.99, 0.01],
    alertPeak: [0, 8, 0.05],
    alertPeakAt: [0, 1, 0.01],
    chaseGlow: [0, 8, 0.05],
    searchFadeMs: [0, 3000, 10],
    bloomLine: [0, 4, 0.05],
    normPower: [0, 1.5, 0.05],
    rimStrength: [0, 2, 0.01],
    rimPower: [0.5, 6, 0.1],
    roughness: [0, 1, 0.01],
    walkBob: [0, 0.2, 0.005],
    walkRollDeg: [0, 20, 1],
    walkStrideDeg: [0, 45, 1],
    dragDip: [0, 0.1, 0.005],
    chaseLeanDeg: [0, 30, 1],
    chaseBob: [0, 0.2, 0.005],
    chaseStrideDeg: [0, 60, 1],
    chaseArmRaiseDeg: [0, 60, 1],
    turnMs: [0, 500, 10],
    alertTurnMs: [0, 350, 10],
    rearDeg: [0, 60, 1],
    rearRise: [0, 0.3, 0.005],
    rearArmDeg: [0, 90, 1],
    searchSwivelDeg: [0, 90, 1],
    popSize: [12, 64, 1],
    popRise: [0, 80, 1],
    popMs: [100, 1500, 10],
    popLift: [0, 1, 0.01],
    crumbleSquash: [0, 1, 0.01],
    crumbleSink: [0, 1, 0.01],
    crumbleMs: [50, 1000, 10],
    dustCount: [0, 40, 1],
    dustSize: [0.05, 0.5, 0.01],
    dustLifeMs: [200, 2000, 10],
    dustRadius: [0, 1.5, 0.05],
    fadeMs: [0, 300, 5],
    blobRadius: [0.1, 1, 0.01],
    blobOpacity: [0, 1, 0.01],
    blobFalloff: [0.5, 4, 0.1],
    sidestepReach: [1, 4, 0.05],
    sidestepTouch: [0, 2, 0.05],
    // The mummies-meet decision's limits, so the panel can't break them: a yielder never
    // past half a tile less the body radius (into a wall), a chaser under the body radius.
    sidestepMax: [0, TILE_SIZE / 2 - BODY_CAPSULE.radius, 0.01],
    sidestepChaseMax: [0, BODY_CAPSULE.radius - 0.01, 0.01],
    sidestepYaw: [0, 0.6, 0.01],
  },
);
