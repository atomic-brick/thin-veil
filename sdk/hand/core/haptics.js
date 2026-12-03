// Haptics: which event gives which vibration, and when vibration is allowed.
// Pure: it only decides. sdk/hand/haptics.js calls navigator.vibrate.

/**
 * Vibration patterns, in ms for navigator.vibrate: a number is one buzz, a list
 * alternates buzz and pause.
 */
export const PATTERNS = Object.freeze({
  /** A tap: short. */
  tap: 12,
  /** Picking something up: medium. */
  pickUp: 35,
  /** Something worked, such as a lock opening: three buzzes, the last longest. */
  success: Object.freeze([35, 60, 35, 60, 80]),
});

/** The events that vibrate, and the pattern each gives. */
export const HAPTIC_EVENTS = Object.freeze({
  'hand:tapped': 'tap',
  'object:picked': 'pickUp',
  'object:accepted': 'success',
  'object:opened': 'success',
  'object:pulled': 'success',
  'object:completed': 'success',
  'game:ended': 'success',
});

/**
 * The vibration for an event, or null for none. A game that ends in a win
 * vibrates as a success, and any other ending doesn't.
 * @param {string} name  An event name, such as 'object:picked'.
 * @param {Record<string, any>} [detail]
 * @returns {number | number[] | null}
 */
export function hapticFor(name, detail = {}) {
  if (!Object.hasOwn(HAPTIC_EVENTS, name)) return null;
  if (name === 'game:ended' && detail?.result !== 'win') return null;
  const pattern = PATTERNS[HAPTIC_EVENTS[name]];
  return Array.isArray(pattern) ? [...pattern] : pattern;
}

/**
 * Whether the device may vibrate now: it can, the player hasn't turned
 * Vibration off, and Reduce motion is off.
 * @param {{ supported: boolean, settings?: { vibration?: boolean, reduceMotion?: boolean } }} input
 * @returns {boolean}
 */
export function vibrationAllowed({ supported, settings = {} }) {
  return supported === true && settings.vibration !== false && settings.reduceMotion !== true;
}
