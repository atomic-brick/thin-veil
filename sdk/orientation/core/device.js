// Turns a deviceorientation reading into a camera rotation. Pure: the
// browser code passes the reading and the screen angle in.

import { multiply, normalize, rotationX, rotationY, rotationZ, toRadians } from './math.js';

/** Turns the camera from looking out of the phone's top edge to looking out of its back. */
const OUT_OF_THE_BACK = rotationX(-Math.PI / 2);

/**
 * @typedef {object} OrientationReading
 * @property {number} alpha  Degrees, turn about the vertical axis.
 * @property {number} beta  Degrees, tilt about the phone's side-to-side axis. 90 is upright.
 * @property {number} gamma  Degrees, tilt about the phone's top-to-bottom axis.
 */

/**
 * The camera rotation for a phone pose. The camera looks out of the back of
 * the phone, with the phone's top edge as up, in a world with +Y up. Same
 * math as three.js DeviceOrientationControls:
 * euler(beta, alpha, -gamma, 'YXZ') × rotationX(-90°) × rotationZ(-screenAngle).
 * Working in quaternions means poses that the W3C angles describe in two
 * ways, as happens around upright, give the same rotation.
 * @param {OrientationReading} reading  The angles from a deviceorientation event.
 * @param {number} [screenAngle=0]  The screen orientation angle in degrees, counter-clockwise.
 * @returns {import('./math.js').Quaternion}
 */
export function deviceRotation(reading, screenAngle = 0) {
  const pose = multiply(
    multiply(rotationY(toRadians(reading.alpha)), rotationX(toRadians(reading.beta))),
    rotationZ(toRadians(-reading.gamma)),
  );
  return normalize(multiply(multiply(pose, OUT_OF_THE_BACK), rotationZ(toRadians(-screenAngle))));
}
