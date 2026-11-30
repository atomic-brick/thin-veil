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
