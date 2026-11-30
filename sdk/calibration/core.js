// Calibration state: which event each calibration emits, and what it
// reports. Pure.

/** Emitted the first time calibration completes. */
export const COMPLETED = 'calibration:completed';

/** Emitted each time the player recalibrates after that. */
export const RESET = 'calibration:reset';

/**
 * @typedef {object} CalibrationState
 * @property {number} count  How many calibrations have completed.
 */

/**
 * @typedef {object} CalibrationResult
 * @property {'granted' | 'denied' | 'not-needed'} permission  The motion permission answer.
 * @property {boolean} sensors  True when the motion sensors drive the view.
 * @property {boolean} recalibrated  True for every calibration after the first.
 */

/**
 * Starts with no calibration done.
 * @returns {CalibrationState}
 */
export function createCalibrationState() {
  return { count: 0 };
}

/**
 * True once a calibration has completed.
 * @param {CalibrationState} state
 * @returns {boolean}
 */
export function isCalibrated(state) {
  return state.count > 0;
}

/** The fastest the compass correction moves, in radians per millisecond (1° per second). */
export const COMPASS_MAX_RATE = Math.PI / 180 / 1000;

/** Compass readings further than this from the expected heading are ignored, in radians (20°). */
export const COMPASS_MAX_JUMP = (20 * Math.PI) / 180;

/** The longest gap between compass readings that counts toward a step, in milliseconds. */
const COMPASS_MAX_STEP_MS = 1000;

/**
 * The compass drift helper's state.
 * @typedef {object} Drift
 * @property {number | null} offset  The compass heading minus the phone's heading just after calibration, in radians.
 * @property {number} correction  The turn that undoes the phone's drift, in radians. Positive turns the view left.
 * @property {number | null} time  When the last compass reading arrived, in milliseconds.
 */

const wrap = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

/**
 * Starts the drift helper with no correction. Recalibrating starts it again.
 * @returns {Drift}
 */
export function createDrift() {
  return { offset: null, correction: 0, time: null };
}

/**
 * Takes one compass reading. The first reading after calibration records
 * how the compass and the phone's own heading differ. After that, a change
 * in that difference is drift, and the correction moves toward it by at
 * most COMPASS_MAX_RATE. A reading more than COMPASS_MAX_JUMP from the
 * expected heading, as near metal or speakers, is ignored.
 * @param {Drift} drift
 * @param {{ compass: number, sensor: number }} sample  Radians, counter-clockwise.
 * @param {number} time  Milliseconds.
 * @returns {Drift}
 */
export function driftReading(drift, { compass, sensor }, time) {
  const offset = wrap(compass - sensor);
  if (drift.offset === null) return { offset, correction: 0, time };
  const gap = wrap(offset - drift.offset - drift.correction);
  if (Math.abs(gap) > COMPASS_MAX_JUMP) return { ...drift, time };
  const elapsed = drift.time === null ? 0 : clamp(time - drift.time, 0, COMPASS_MAX_STEP_MS);
  const limit = COMPASS_MAX_RATE * elapsed;
  return { ...drift, correction: wrap(drift.correction + clamp(gap, -limit, limit)), time };
}

/**
 * Records a finished calibration. The first one emits calibration:completed,
 * and every later one emits calibration:reset, so an app that starts its
 * story on calibration:completed doesn't restart it when the player
 * recalibrates. Both carry { sensors }.
 * @param {CalibrationState} state
 * @param {{ permission: CalibrationResult['permission'], sensorStatus: 'available' | 'missing' }} outcome
 * @returns {{ state: CalibrationState, event: { name: string, detail: { sensors: boolean } }, result: CalibrationResult }}
 */
export function completeCalibration(state, { permission, sensorStatus }) {
  const recalibrated = isCalibrated(state);
  const sensors = sensorStatus === 'available';
  return {
    state: { count: state.count + 1 },
    event: { name: recalibrated ? RESET : COMPLETED, detail: { sensors } },
    result: { permission, sensors, recalibrated },
  };
}
