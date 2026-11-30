// Compass headings for calibration's drift helper. Pure: the browser code
// passes the readings in.

import { eulerYXZ, toRadians, wrapAngle } from './math.js';
import { deviceRotation } from './device.js';

/** Compass readings count only while the view is within this tilt of level (30°), where headings are steady. */
export const COMPASS_MAX_TILT = toRadians(30);

/** iOS compass readings count only when accurate to this many degrees or better. */
export const COMPASS_MIN_ACCURACY = 25;

/**
 * A compass reading paired with the phone's own heading at the same moment.
 * @typedef {object} CompassSample
 * @property {number} compass  The compass heading in radians, counter-clockwise from magnetic north.
 * @property {number} sensor  The phone's heading from its motion sensors, in radians, before calibration.
 */

/**
 * The compass heading from an iOS reading, in the SDK's convention.
 * @param {unknown} heading  webkitCompassHeading: degrees clockwise from magnetic north.
 * @param {unknown} accuracy  webkitCompassAccuracy: degrees, negative when unknown.
 * @returns {number | null}  Radians counter-clockwise, in (-π, π], or null when missing or not accurate enough.
 */
export function iosCompassHeading(heading, accuracy) {
  if (typeof heading !== 'number' || !Number.isFinite(heading)) return null;
  if (typeof accuracy !== 'number' || !(accuracy >= 0 && accuracy <= COMPASS_MIN_ACCURACY)) return null;
  return wrapAngle(-toRadians(heading));
}

/**
 * The compass heading from a deviceorientationabsolute reading (Android),
 * through the same rotation math as the normal readings.
 * @param {import('./device.js').OrientationReading} reading
 * @param {number} [screenAngle=0]  Degrees.
 * @returns {number}  Radians counter-clockwise from north, in (-π, π].
 */
export function absoluteCompassHeading(reading, screenAngle = 0) {
  return eulerYXZ(deviceRotation(reading, screenAngle)).yaw;
}

/**
 * Pairs a compass heading with the phone's own heading, but only while the
 * view is within COMPASS_MAX_TILT of level. Looking far up or down, the
 * heading is unsteady and phones measure it in different ways.
 * @param {number} compass  Radians, from iosCompassHeading() or absoluteCompassHeading().
 * @param {import('./math.js').Quaternion} phone  The phone's rotation from deviceRotation(), before calibration.
 * @returns {CompassSample | null}
 */
export function compassSample(compass, phone) {
  const { yaw, pitch } = eulerYXZ(phone);
  if (Math.abs(pitch) > COMPASS_MAX_TILT) return null;
  return { compass, sensor: yaw };
}
