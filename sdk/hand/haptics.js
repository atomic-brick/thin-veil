// Haptics in the browser: vibrates with navigator.vibrate when the player taps,
// picks something up or succeeds. Browser code, kept thin: core/haptics.js
// decides. Nothing happens where the browser can't vibrate, such as iOS Safari.

import { HAPTIC_EVENTS, hapticFor, vibrationAllowed } from './core/haptics.js';

/**
 * Whether this device can vibrate: the browser has navigator.vibrate and the
 * device is a touch device, so a desktop doesn't show a Vibration setting.
 * @returns {boolean}
 */
export function canVibrate() {
  try {
    return typeof navigator.vibrate === 'function' && window.matchMedia('(pointer: coarse)').matches;
  } catch {
    return false;
  }
}

/**
 * @typedef {object} HapticsOptions
 * @property {{ on: (name: string, fn: (detail: any) => void) => (() => void) }} events  The events bus.
 * @property {{ vibration?: boolean, reduceMotion?: boolean }} settings  The player's settings. They are read on every event, so changes count at once.
 * @property {(pattern: number | number[]) => boolean} [vibrate]  Default navigator.vibrate.
 */

/**
 * Vibrates for tap, pick up and success events, while Vibration is on and Reduce motion is off.
 * @param {HapticsOptions} options
 * @returns {{ stop: () => void }}
 */
export function createHaptics({ events, settings, vibrate }) {
  const buzz = vibrate ?? (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function' ? navigator.vibrate.bind(navigator) : null);
  const off = [];
  if (buzz) {
    for (const name of Object.keys(HAPTIC_EVENTS)) {
      off.push(events.on(name, (detail) => {
        const pattern = hapticFor(name, detail);
        if (pattern !== null && vibrationAllowed({ supported: true, settings })) buzz(pattern);
      }));
    }
    // Reduce motion or Vibration turned on in the middle of a buzz stops it.
    off.push(events.on('ui:setting-changed', ({ name, value }) => {
      if ((name === 'reduceMotion' && value === true) || (name === 'vibration' && value === false)) buzz(0);
    }));
  }
  return {
    stop() {
      for (const remove of off.splice(0)) remove();
      buzz?.(0);
    },
  };
}
