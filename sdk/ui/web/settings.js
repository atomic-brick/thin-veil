// The player's settings in the browser, saved in localStorage on this device
// only. Storage can be blocked, as in some private modes, so every access is
// guarded and the settings keep working in memory.

import { DEFAULT_SETTINGS, parseSettings, serializeSettings } from '../core.js';

/** The localStorage key for the settings. */
export const STORAGE_KEY = 'thin-veil:settings';

/** True when the device asks for reduced motion. */
function deviceReducesMotion() {
  try {
    return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

/**
 * Loads the player's settings, with the defaults for anything not saved.
 * Reduce motion defaults to the device's reduce-motion setting.
 * @returns {import('../core.js').Settings}
 */
export function loadSettings() {
  let text = null;
  try {
    text = localStorage.getItem(STORAGE_KEY);
  } catch {
    text = null;
  }
  return parseSettings(text, { ...DEFAULT_SETTINGS, reduceMotion: deviceReducesMotion() });
}

/**
 * Saves the settings on this device.
 * @param {import('../core.js').Settings} settings
 * @returns {boolean}  False when storage is blocked, and the settings only last for this visit.
 */
export function saveSettings(settings) {
  try {
    localStorage.setItem(STORAGE_KEY, serializeSettings(settings));
    return true;
  } catch {
    return false;
  }
}
