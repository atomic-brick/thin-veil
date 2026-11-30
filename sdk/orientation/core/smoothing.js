// Light smoothing for the phone's rotation. Pure: each reading's time comes
// in as a parameter.

import { slerp } from './math.js';

/** The default time constant, in milliseconds. */
export const SMOOTHING_MS = 40;

/** After a gap longer than this, in milliseconds, a new reading is used directly. */
export const SNAP_AFTER_MS = 500;

/**
 * @typedef {object} Smoothed
 * @property {import('./math.js').Quaternion | null} rotation  The smoothed rotation, or null before the first reading.
 * @property {number | null} time  When the last reading arrived, in milliseconds.
 * @property {number} timeConstant  In milliseconds. 0 turns smoothing off.
 */

/**
 * Starts smoothing with no readings yet.
 * @param {number} [timeConstant=SMOOTHING_MS]  In milliseconds. 0 turns smoothing off.
 * @returns {Smoothed}
 */
export function createSmoothing(timeConstant = SMOOTHING_MS) {
  return { rotation: null, time: null, timeConstant };
}

/**
 * Moves the smoothed rotation toward a new reading, along the shortest path.
 * The step is 1 - exp(-elapsed / timeConstant), so the result doesn't
 * depend on how often readings arrive. The first reading, a reading after a
 * gap over SNAP_AFTER_MS, and a reading with a time earlier than the last
 * one are used directly.
 * @param {Smoothed} state
 * @param {import('./math.js').Quaternion} rotation  The new reading's rotation.
 * @param {number} time  When it arrived, in milliseconds.
 * @returns {Smoothed}
 */
export function smoothRotation(state, rotation, time) {
  const elapsed = state.time === null ? Number.NaN : time - state.time;
  const direct = state.rotation === null || !(state.timeConstant > 0) || !(elapsed >= 0) || elapsed > SNAP_AFTER_MS;
  if (direct) return { ...state, rotation, time };
  const step = 1 - Math.exp(-elapsed / state.timeConstant);
  return { ...state, rotation: slerp(state.rotation, rotation, step), time };
}
