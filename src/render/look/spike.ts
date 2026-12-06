import { section } from './registry';

/**
 * Spikes (M2): the spike look prototype's preset (map ticket 07, tuned live by the human),
 * less its floor decal, which the map rejected. The greybox view (ticket 04) reads the
 * heights; the real look (tickets 13–14) reads the rest. Every curve runs on the core
 * spike clock (`SpikeNow.intoMs`); the ms here are feel.
 */
export const spike = section(
  'spike',
  {
    /** Floor cone height when up, m. */
    floorHeight: 1.25,
    /** Floor cones per side (a grid of n × n). */
    floorGrid: 4,
    floorConeRadius: 0.115,
    /** The floor plate's side, m. */
    plateSize: 1.76,
    /** The plate's raised frame, m. */
    frameWidth: 0.07,
    frameHeight: 0.07,
    /** Floor frame emissive at full telegraph heat (under the bloom threshold of 2). */
    frameHeat: 0.55,
    /** Frame heat held while up, as a fraction. */
    heatWhileUp: 0.3,
    /** Wall cones per side. */
    wallPerSide: 6,
    /** The wall cones' height band, m. */
    wallLow: 0.35,
    wallHigh: 1,
    /** Each side's reach into the corridor when up, m. */
    wallReach: 0.95,
    wallConeRadius: 0.08,
    /** Alternate wall cones step out of line by this much, m. */
    wallStagger: 0.16,
    /** Wall slot frame emissive at full telegraph heat. */
    slotHeat: 1.6,
    /** Telegraph: the tips peek this fraction of the full height … */
    peek: 0.1,
    /** … over this many ms. */
    peekMs: 120,
    /** Off: the tips stand this proud of the plate, m. */
    offProud: 0.015,
    /** Rise: a back-out pop over this many ms … */
    popMs: 120,
    /** … with this overshoot. */
    popOvershoot: 1.4,
    /** Retract: the cones sink from peek to off over this many ms … */
    sinkMs: 120,
    /** … and the frame cools over this many. */
    coolMs: 470,
    /** Telegraph rumble amplitude, m, and frequency, Hz. */
    rumble: 0.05,
    rumbleHz: 22,
    /** Telegraph dust: motes, size (m) and life (ms). */
    dustCount: 19,
    dustSize: 0.25,
    dustLifeMs: 1010,
  },
  {
    floorHeight: [0.3, 2, 0.01],
    floorGrid: [2, 6, 1],
    floorConeRadius: [0.03, 0.25, 0.005],
    plateSize: [1, 2, 0.01],
    frameWidth: [0, 0.2, 0.005],
    frameHeight: [0, 0.2, 0.005],
    frameHeat: [0, 1.99, 0.01],
    heatWhileUp: [0, 1, 0.01],
    wallPerSide: [2, 8, 1],
    wallLow: [0, 1.5, 0.01],
    wallHigh: [0.2, 2, 0.01],
    wallReach: [0.3, 1, 0.01],
    wallConeRadius: [0.02, 0.2, 0.005],
    wallStagger: [0, 0.4, 0.01],
    slotHeat: [0, 1.99, 0.01],
    peek: [0, 0.4, 0.01],
    peekMs: [0, 500, 10],
    offProud: [0, 0.1, 0.005],
    popMs: [30, 150, 5],
    popOvershoot: [0, 3, 0.05],
    sinkMs: [30, 150, 5],
    coolMs: [0, 1500, 10],
    rumble: [0, 0.15, 0.005],
    rumbleHz: [0, 40, 1],
    dustCount: [0, 40, 1],
    dustSize: [0.05, 0.6, 0.01],
    dustLifeMs: [200, 2000, 10],
  },
);
