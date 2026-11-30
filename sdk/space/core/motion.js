// Animation timing for opening, turning and the hotspot marker's pulse.
// Pure: times come in as parameters, in milliseconds.

import { DEFAULTS } from './scene-format.js';

/** @typedef {import('./math.js').Vec3} Vec3 */

export const OPEN_MS = 600;
export const TURN_MS = 250;
/** One slow swell of a hotspot marker. Nothing flashes or pulses faster than this. */
export const PULSE_MS = 2000;

/** @type {Record<'x' | 'y' | 'z', Vec3>} */
export const AXES = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };

/**
 * Starts and stops smoothly: 0 at 0, 1 at 1, and clamped outside.
 * @param {number} t
 */
export function easeInOut(t) {
  const x = Math.min(1, Math.max(0, t));
  return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2;
}

/**
 * How far an animation has got, from 0 to 1, eased. With reduce motion, it
 * jumps to the end.
 * @param {number} start
 * @param {number} now
 * @param {number} duration
 * @param {boolean} [reduceMotion]
 */
export function progressAt(start, now, duration, reduceMotion = false) {
  if (reduceMotion || duration <= 0) return 1;
  return easeInOut((now - start) / duration);
}

/**
 * The pose of an opening object: a turn about its own axis, or a move along
 * its own axes, like a drawer.
 * @param {{ angle?: number, axis?: 'x' | 'y' | 'z', slide?: Vec3 }} open  The open ability.
 * @param {number} t  0 closed, 1 open.
 * @returns {{ axis: Vec3, angle: number, offset: Vec3 }}  angle in radians, offset in metres.
 */
export function openPose(open, t) {
  if (open.slide) {
    return { axis: AXES.y, angle: 0, offset: [open.slide[0] * t, open.slide[1] * t, open.slide[2] * t] };
  }
  const degrees = open.angle ?? DEFAULTS.openAngle;
  return { axis: AXES[open.axis ?? DEFAULTS.openAxis], angle: ((degrees * Math.PI) / 180) * t, offset: [0, 0, 0] };
}

/**
 * The angle of a turning object, in radians: one step is 360° / steps,
 * clockwise seen from the end of its axis. It keeps going the same way when
 * the value wraps back to 0.
 * @param {number} steps  Positions in a full turn.
 * @param {number} from  Steps turned before.
 * @param {number} to  Steps turned after.
 * @param {number} t  Eased progress from 0 to 1.
 */
export function turnAngle(steps, from, to, t) {
  const turned = (from % steps) + (to - from) * t;
  return (-2 * Math.PI * turned) / steps;
}

/**
 * The scale of a hotspot marker: a slow swell from 1 to 1.25 and back, once
 * every PULSE_MS. Always 1 with reduce motion.
 * @param {number} now
 * @param {boolean} [reduceMotion]
 */
export function pulseScale(now, reduceMotion = false) {
  if (reduceMotion) return 1;
  const phase = (((now % PULSE_MS) + PULSE_MS) % PULSE_MS) / PULSE_MS;
  return 1 + 0.25 * (0.5 - 0.5 * Math.cos(2 * Math.PI * phase));
}
