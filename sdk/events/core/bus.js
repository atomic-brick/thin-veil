// The events bus. Components and apps report and hear discrete events, such
// as object:accepted, without importing each other. Pure: no browser APIs.

import { describeValue } from './describe.js';

/** Event names: area:past-tense-verb, in lowercase words joined by -. */
export const EVENT_NAME = /^[a-z][a-z0-9]*(-[a-z0-9]+)*:[a-z][a-z0-9]*(-[a-z0-9]+)*$/;

/**
 * @callback Listener
 * @param {Record<string, any>} detail  What happened, such as { id: 'lock' }.
 * @returns {void}
 */

/**
 * @typedef {object} Events
 * @property {(name: string, fn: Listener) => () => void} on
 *   Adds a listener, and returns a function that removes it.
 * @property {(name: string, fn: Listener) => void} off  Removes a listener.
 * @property {(name: string, detail?: Record<string, any>) => void} emit
 *   Calls every listener for the name, in the order they were added.
 */

/** Rethrows a listener's error on its own, so it shows in the console without stopping the other listeners. */
function rethrowLater(error) {
  queueMicrotask(() => {
    throw error;
  });
}

function checkName(call, name) {
  if (typeof name !== 'string' || !EVENT_NAME.test(name)) {
    throw new TypeError(`events.${call}(): the event name ${describeValue(name)} isn't valid. Use area:past-tense-verb in lowercase, with words joined by -, such as "object:accepted" or "ui:setting-changed".`);
  }
}

function checkListener(call, name, fn) {
  if (typeof fn !== 'function') {
    throw new TypeError(`events.${call}("${name}", fn): fn is ${describeValue(fn)}, not a function. Pass the function to call when "${name}" happens.`);
  }
}

/**
 * Creates an events bus.
 * @param {{ onError?: (error: unknown, name: string) => void }} [options]
 *   onError is called when a listener throws. By default the error is
 *   rethrown on its own, so it shows in the console.
 * @returns {Events}
 */
export function createEvents({ onError = rethrowLater } = {}) {
  /** @type {Map<string, Set<Listener>>} */
  const listeners = new Map();

  function off(name, fn) {
    checkName('off', name);
    checkListener('off', name, fn);
    listeners.get(name)?.delete(fn);
  }

  function on(name, fn) {
    checkName('on', name);
    checkListener('on', name, fn);
    if (!listeners.has(name)) listeners.set(name, new Set());
    listeners.get(name).add(fn);
    let active = true;
    return () => {
      if (!active) return;
      active = false;
      off(name, fn);
    };
  }

  function emit(name, detail) {
    checkName('emit', name);
    const set = listeners.get(name);
    if (!set) return;
    const value = detail ?? {};
    // Listeners added during this emit wait for the next one, and listeners
    // removed during it aren't called.
    for (const fn of [...set]) {
      if (!set.has(fn)) continue;
      try {
        fn(value);
      } catch (error) {
        onError(error, name);
      }
    }
  }

  return { on, off, emit };
}
