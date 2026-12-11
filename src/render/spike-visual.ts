/**
 * A spike's look at one instant, from the core spike clock alone (`state`, `intoMs`), so
 * the view can neither lead nor lag the rule (map ticket 01's four states, map ticket 07's
 * preset in `look.spike`):
 *
 * - `extension`: how far the tips stand out, m, for a spike whose full reach is `full`.
 *   Off: `offProud` (a cold glint). Telegraph: up to a `peek` of `full` over `peekMs`.
 *   Rise: a back-out pop (`popOvershoot`) from the peek to `full` over `popMs`, held to the
 *   end of the rise. Up: `full`. Retract: back to the peek; then, in off, a `sinkMs` sink.
 * - `heat`: the frame, 0–1. Linear through the telegraph, 1 through the rise, cooling to
 *   `heatWhileUp` over `coolMs` while up, then from the retract's start to 0 over `coolMs`.
 */
import { clamp01, ease } from '@core/ease';
import type { SpikeState } from '@core/hazards';
import { HAZARD_TIMING } from '@core/hazards';
import { look } from './look';

export interface SpikeVisual {
  extension: number;
  heat: number;
}

/** `ms / span` clamped to 0–1; a zero span is already done. */
const progress = (ms: number, span: number) => (span > 0 ? clamp01(ms / span) : 1);
const lerp = (a: number, b: number, u: number) => a + (b - a) * u;
/** Back-out with overshoot `s` (Phaser's `Back.easeOut` at s 1.70158). */
const backOut = (u: number, s: number) => {
  const v = u - 1;
  return 1 + v * v * ((s + 1) * v + s);
};

export function spikeVisual(state: SpikeState, intoMs: number, full: number): SpikeVisual {
  const s = look.spike;
  const peek = s.peek * full;
  const proud = Math.min(s.offProud, peek);
  const retractMs = HAZARD_TIMING.spikeRise;
  const cooled = (ms: number) => s.heatWhileUp * (1 - progress(ms, s.coolMs));
  switch (state) {
    case 'off':
      return {
        extension: lerp(peek, proud, ease.cubicIn(progress(intoMs, s.sinkMs))),
        heat: cooled(intoMs + retractMs),
      };
    case 'telegraph':
      return {
        extension: lerp(proud, peek, ease.cubicOut(progress(intoMs, s.peekMs))),
        heat: progress(intoMs, HAZARD_TIMING.telegraph),
      };
    case 'rise':
      return {
        extension: lerp(peek, full, backOut(progress(intoMs, s.popMs), s.popOvershoot)),
        heat: 1,
      };
    case 'up':
      return {
        extension: full,
        heat: s.heatWhileUp + (1 - s.heatWhileUp) * (1 - progress(intoMs, s.coolMs)),
      };
    case 'retract':
      return {
        extension: lerp(full, peek, ease.cubicIn(progress(intoMs, retractMs))),
        heat: cooled(intoMs),
      };
  }
}
