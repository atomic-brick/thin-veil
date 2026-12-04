// Changing a light while the app runs: the setLight(id, { intensity, flicker }) action. Pure:
// this checks the options and works out what they mean for a light. web/lights.js applies them.

import { MAX_FLICKER, MAX_FLICKER_SPEED } from './flicker.js';

/** The brightest a light may be set, as a multiple of what scene.js says. */
export const MAX_LIGHT_SCALE = 2;

const FIELDS = ['intensity', 'flicker'];
const FLICKER_FIELDS = ['amount', 'speed'];

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isNumber = (value) => typeof value === 'number' && Number.isFinite(value);

const shown = (value) => {
  if (value === undefined) return 'nothing';
  const text = JSON.stringify(value) ?? String(value);
  return text.length > 40 ? `${text.slice(0, 37)}...` : text;
};

/**
 * What setLight changes. Leave a field out to leave it as scene.js says; an empty object puts the light back as scene.js has it.
 * @typedef {object} LightControl
 * @property {number} [intensity]  A multiple of the light's own intensity, from 0 (out) to 2. 0.4 is 40 percent.
 * @property {{ amount: number, speed?: number } | false} [flicker]  How much the light dims, up to 0.4, and how many new levels a second, up to 3, in place of the light's own flicker. `false` makes it steady.
 */

/**
 * Says what's wrong with the options of setLight(), or returns null.
 * @param {unknown} options
 * @returns {string | null}
 */
export function lightControlProblem(options) {
  const example = '{ intensity: 0.4, flicker: { amount: 0.35, speed: 3 } }';
  if (!isObject(options)) return `options must be an object, such as ${example}, or {} to put the light back. Got ${shown(options)}.`;
  for (const key of Object.keys(options)) {
    if (!FIELDS.includes(key)) return `"${key}" isn't a field here. Fields here: ${FIELDS.join(', ')}.`;
  }
  const { intensity, flicker } = options;
  if (intensity !== undefined && !(isNumber(intensity) && intensity >= 0 && intensity <= MAX_LIGHT_SCALE)) {
    return `intensity must be from 0 (out) to ${MAX_LIGHT_SCALE}, as a multiple of the light's own: 0.4 is 40 percent. Got ${shown(intensity)}.`;
  }
  if (flicker !== undefined && flicker !== false) {
    if (!isObject(flicker)) return `flicker must be an object, such as { amount: 0.3, speed: 2 }, or false for steady. Got ${shown(flicker)}.`;
    for (const key of Object.keys(flicker)) {
      if (!FLICKER_FIELDS.includes(key)) return `flicker.${key} isn't a field here. Fields here: ${FLICKER_FIELDS.join(', ')}.`;
    }
    if (!(isNumber(flicker.amount) && flicker.amount >= 0 && flicker.amount <= MAX_FLICKER)) {
      return `flicker.amount is needed, from 0 to ${MAX_FLICKER}: how much the light dims at most, so it is never off. Got ${shown(flicker.amount)}.`;
    }
    if (flicker.speed !== undefined && !(isNumber(flicker.speed) && flicker.speed > 0 && flicker.speed <= MAX_FLICKER_SPEED)) {
      return `flicker.speed must be above 0 and at most ${MAX_FLICKER_SPEED} new levels a second, so the light never flashes. Got ${shown(flicker.speed)}.`;
    }
  }
  return null;
}

/**
 * The options as a light keeps them: null when they change nothing.
 * @param {LightControl} options  Valid options.
 * @returns {{ intensity?: number, flicker?: { amount: number, speed?: number } | null } | null}
 */
export function lightOverride(options) {
  const override = {};
  if (options.intensity !== undefined) override.intensity = options.intensity;
  if (options.flicker !== undefined) override.flicker = options.flicker === false ? null : { ...options.flicker };
  return Object.keys(override).length === 0 ? null : override;
}

/**
 * The flicker a light has now: the override's when it has one (null for steady), else the light's own.
 * @param {{ flicker?: { amount: number, speed?: number } }} def  The light in scene.js.
 * @param {ReturnType<typeof lightOverride>} override
 * @returns {{ amount: number, speed?: number } | null}
 */
export function lightFlicker(def, override) {
  if (override && 'flicker' in override) return override.flicker ?? null;
  return def.flicker ?? null;
}

/**
 * How much of its own brightness a light has now.
 * @param {ReturnType<typeof lightOverride>} override
 * @returns {number}
 */
export const lightScale = (override) => override?.intensity ?? 1;
