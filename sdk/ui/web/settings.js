// The player's settings in the browser, saved in localStorage on this device
// only. Storage can be blocked, as in some private modes, so every access is
// guarded and the settings keep working in memory.

import { DEFAULT_SETTINGS, STORAGE_PREFIX, parseSettings, serializeSettings } from '../core.js';

/** The localStorage key for the settings when no app's key is given. Apps use settingsKey(location.pathname). */
export const STORAGE_KEY = STORAGE_PREFIX;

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
 * @param {{ key?: string, extra?: import('../core.js').ExtraSetting[] }} [options]
 *   key: where this app saves its settings, from settingsKey(location.pathname), so two apps don't share them.
 *   extra: the app's own toggles, with their defaults.
 * @returns {import('../core.js').Settings}
 */
export function loadSettings({ key = STORAGE_KEY, extra = [] } = {}) {
  let text = null;
  try {
    text = localStorage.getItem(key);
  } catch {
    text = null;
  }
  return parseSettings(text, { ...DEFAULT_SETTINGS, reduceMotion: deviceReducesMotion() }, extra);
}

/**
 * Saves the settings on this device.
 * @param {import('../core.js').Settings} settings
 * @param {{ key?: string, extra?: import('../core.js').ExtraSetting[] }} [options]  The same key and toggles as loadSettings().
 * @returns {boolean}  False when storage is blocked, and the settings only last for this visit.
 */
export function saveSettings(settings, { key = STORAGE_KEY, extra = [] } = {}) {
  try {
    localStorage.setItem(key, serializeSettings(settings, extra));
    return true;
  } catch {
    return false;
  }
}
