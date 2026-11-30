// Sensor status: whether the motion sensors work. Pure: the browser code
// passes in the permission answer, each reading and the time.

/** How long to wait for a first reading after permission, in milliseconds. */
export const SENSOR_TIMEOUT_MS = 1000;

/** A check that runs this much after the deadline, in milliseconds, means the page was busy. */
export const LATE_CHECK_MS = 100;

/** After a late check, how much longer to wait for readings that may be queued, in milliseconds. */
export const GRACE_MS = 250;

/**
 * - 'waiting': not known yet, for example before the player answers the permission prompt.
 * - 'available': a reading with numbers arrived.
 * - 'missing': no such reading arrived in time, permission was denied, or the browser has no sensors API.
 * Once 'available' or 'missing', the status doesn't change.
 * @typedef {'waiting' | 'available' | 'missing'} SensorStatus
 */

/**
 * @typedef {object} Sensors
 * @property {SensorStatus} status
 * @property {number | null} deadline  When the sensors count as missing if no reading has arrived, in milliseconds.
 * @property {boolean} graced  Whether a late check has already given readings more time.
 */

/**
 * Starts with the status unknown.
 * @returns {Sensors}
 */
export function createSensors() {
  return { status: 'waiting', deadline: null, graced: false };
}

/**
 * True for a reading with numbers for alpha, beta and gamma. Desktop
 * browsers without sensors send readings with null values.
 * @param {{ alpha?: unknown, beta?: unknown, gamma?: unknown } | null | undefined} reading
 * @returns {boolean}
 */
export function isValidReading(reading) {
  if (!reading) return false;
  return [reading.alpha, reading.beta, reading.gamma].every((value) => typeof value === 'number' && Number.isFinite(value));
}

/**
 * The permission answer arrived. 'granted' and 'not-needed' start the wait
 * for a first reading. 'denied' means the sensors are missing.
 * @param {Sensors} sensors
 * @param {'granted' | 'denied' | 'not-needed'} permission
 * @param {number} now  Milliseconds.
 * @returns {Sensors}
 */
export function permissionAnswered(sensors, permission, now) {
  if (sensors.status !== 'waiting') return sensors;
  if (permission === 'denied') return { ...sensors, status: 'missing', deadline: null };
  if (sensors.deadline !== null) return sensors;
  return { ...sensors, deadline: now + SENSOR_TIMEOUT_MS };
}

/**
 * The browser has no DeviceOrientationEvent.
 * @param {Sensors} sensors
 * @returns {Sensors}
 */
export function sensorsUnsupported(sensors) {
  return sensors.status === 'waiting' ? { ...sensors, status: 'missing', deadline: null } : sensors;
}

/**
 * A deviceorientation reading arrived.
 * @param {Sensors} sensors
 * @param {{ alpha?: unknown, beta?: unknown, gamma?: unknown }} reading
 * @returns {Sensors}
 */
export function readingArrived(sensors, reading) {
  if (sensors.status !== 'waiting' || !isValidReading(reading)) return sensors;
  return { ...sensors, status: 'available', deadline: null };
}

/**
 * Checks the deadline. Once it has passed with no reading, the sensors are
 * missing. A check that runs late means the page was busy, so readings may
 * be queued behind it: the first late check waits GRACE_MS more instead.
 * @param {Sensors} sensors
 * @param {number} now  Milliseconds.
 * @returns {Sensors}
 */
export function checkSensors(sensors, now) {
  if (sensors.status !== 'waiting' || sensors.deadline === null || now < sensors.deadline) return sensors;
  if (!sensors.graced && now - sensors.deadline > LATE_CHECK_MS) {
    return { ...sensors, deadline: now + GRACE_MS, graced: true };
  }
  return { ...sensors, status: 'missing', deadline: null };
}
