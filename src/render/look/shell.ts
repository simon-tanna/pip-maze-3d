import { section } from './registry';

/**
 * The run shell's feel (spec: Look → `look/shell.ts`): the preset from the shell-look
 * ticket (map ticket 05, variant C), prototype-only values dropped. Registered whole in
 * ticket 07 so the shell tickets after it only read it. Lengths are metres, times sim ms
 * unless the name ends in `S` (seconds). Pip's win pose isn't here: it's in the `win` clip.
 */
export const shell = section(
  'shell',
  {
    /** Title shot (`player`, `title`): the camera's height, distance south and west of Pip. */
    titleUp: 16,
    titleBack: 10,
    titleSide: 5,
    /** The title shot's sideways drift: amplitude (m) and period (s). 0 under reduced motion. */
    titleDrift: 3,
    titleDriftS: 24,
    /** `descending`: the crane from the title shot to the chase rig (ease-out cubic). */
    craneMs: 900,
    /** The Win's push-in: to this far south and this high over Pip, looking at this height. */
    pushBack: 2.4,
    pushUp: 7.5,
    pushLookY: 0.8,
    pushMs: 700,
    /** Win rays: billboard size (m), the glow's scale of it, and the material gains. */
    raySize: 5.5,
    glowScale: 0.45,
    /**
     * The maps' shapes, read when the view builds them (panel edits apply on reload): each
     * wedge's share of its slot (the prototype's 2π / 14 / 2.6), the rays' full-strength
     * radius (px of the 512² map) and the glow's middle stop (`SHADOW`'s luminance at this
     * fraction of the radius).
     */
    rayShare: 1 / 2.6,
    rayInner: 20,
    glowMid: 0.35,
    rayGain: 0.55,
    /** One ray spin every this many seconds; the rays' fade-in. */
    raySpinS: 40,
    rayFadeMs: 400,
    glowGain: 2.4,
    /** The rays' centre: this high, and this far north (behind) of Pip. */
    centreLift: 0.9,
    behindPip: 0.6,
    /**
     * Input locks from entering each state (v2's 200 ms; the run-ending ticket's 1 s on
     * the Final Win). Change them only with a decision.
     */
    playerLockMs: 200,
    titleLockMs: 200,
    winLockMs: 200,
    finalLockMs: 1000,
    /** How long a name error shows on the Player screen (v2's 1500), real ms. */
    nameErrorMs: 1500,
    /** The Title's text fade on Enter (instant under reduced motion). */
    textFadeMs: 260,
    /** The prompt pulse: to this opacity over this period (off under reduced motion). */
    pulseMs: 700,
    pulseMin: 0.35,
    /** Pip's idle → win crossfade in `win`. */
    winCrossfadeMs: 250,
  },
  {
    titleUp: [2, 30, 0.1],
    titleBack: [0, 30, 0.1],
    titleSide: [-15, 15, 0.1],
    titleDrift: [0, 10, 0.1],
    titleDriftS: [1, 120, 1],
    craneMs: [0, 3000, 10],
    pushBack: [0, 10, 0.1],
    pushUp: [1, 20, 0.1],
    pushLookY: [0, 3, 0.05],
    pushMs: [0, 3000, 10],
    raySize: [0.5, 15, 0.1],
    glowScale: [0, 2, 0.01],
    rayShare: [0.05, 1, 0.01],
    rayInner: [0, 255, 1],
    glowMid: [0.05, 0.95, 0.01],
    rayGain: [0, 4, 0.01],
    raySpinS: [1, 200, 1],
    rayFadeMs: [0, 3000, 10],
    glowGain: [0, 6, 0.05],
    centreLift: [0, 3, 0.05],
    behindPip: [0, 3, 0.05],
    playerLockMs: [0, 2000, 10],
    titleLockMs: [0, 2000, 10],
    winLockMs: [0, 2000, 10],
    finalLockMs: [0, 3000, 10],
    nameErrorMs: [100, 5000, 50],
    textFadeMs: [0, 2000, 10],
    pulseMs: [100, 3000, 10],
    pulseMin: [0, 1, 0.01],
    winCrossfadeMs: [0, 1000, 10],
  },
);
