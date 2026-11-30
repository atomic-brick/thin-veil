// Calibration. Records the player's current heading as forward and the
// current tilt as level, and tells the rest of the SDK. Browser code: the
// state is in core.js, and the sensors and the math are in orientation.

import { createCalibrationState, completeCalibration, isCalibrated } from './core.js';

/**
 * @typedef {import('./core.js').CalibrationResult} CalibrationResult
 */

/**
 * What calibration needs from orientation: the object createOrientation() returns.
 * @typedef {object} OrientationForCalibration
 * @property {() => Promise<'granted' | 'denied' | 'not-needed'>} requestPermission
 * @property {() => Promise<'available' | 'missing'>} ready
 * @property {() => void} recenter
 */

/**
 * @typedef {object} CalibrationOptions
 * @property {OrientationForCalibration} orientation  The orientation component.
 * @property {{ emit: (name: string, detail?: any) => void }} [events]  The SDK's events bus.
 */

/**
 * @typedef {object} Calibration
 * @property {() => Promise<void>} start
 * @property {() => void} stop
 * @property {() => Promise<CalibrationResult>} calibrate  Call it directly in the Calibrate button's click handler.
 * @property {() => boolean} isCalibrated
 */

/**
 * Creates the calibration component.
 * @param {CalibrationOptions} options
 * @returns {Calibration}
 */
export function createCalibration(options) {
  const { orientation, events = null } = options ?? {};
  const needed = ['requestPermission', 'ready', 'recenter'];
  if (!orientation || needed.some((name) => typeof orientation[name] !== 'function')) {
    throw new TypeError('createCalibration needs options.orientation, the object createOrientation() returns. Pass it in from sdk/index.js.');
  }

  let state = createCalibrationState();
  let pending = null;

  async function finish(permissionRequest) {
    const permission = await permissionRequest;
    const sensorStatus = await orientation.ready();
    orientation.recenter();
    const done = completeCalibration(state, { permission, sensorStatus });
    state = done.state;
    events?.emit(done.event.name, done.event.detail);
    return done.result;
  }

  /**
   * Asks for motion permission, waits until the sensor status is known, then
   * records the current pose. The first time it emits calibration:completed,
   * and after that calibration:reset. A second tap while one is running gets
   * the same promise.
   * @returns {Promise<CalibrationResult>}
   */
  function calibrate() {
    if (pending) return pending;
    // iOS allows the permission request only during a tap, so it starts here, before anything is awaited.
    const permissionRequest = orientation.requestPermission();
    pending = finish(permissionRequest).finally(() => {
      pending = null;
    });
    return pending;
  }

  return {
    start: () => Promise.resolve(),
    stop: () => {},
    calibrate,
    isCalibrated: () => isCalibrated(state),
  };
}
