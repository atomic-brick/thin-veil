// The timer addon in the browser: shows the countdown and ends the game when
// time runs out. Hidden in calm mode, where the player can't lose.

import { checkTimerSettings, createTimerState, timerStep, secondsLeft, isLow, formatClock, SETTING_NAME } from './core.js';

/** How often the display updates. The countdown itself runs from its deadline. */
const TICK_MS = 250;

/** Loads timer.css once, and resolves when it's ready. */
function loadStylesheet() {
  const href = new URL('./timer.css', import.meta.url).href;
  const links = [...document.querySelectorAll('link[rel="stylesheet"]')];
  if (links.some((link) => /** @type {HTMLLinkElement} */ (link).href === href)) return Promise.resolve();
  return new Promise((resolve) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = href;
    link.addEventListener('load', () => resolve(), { once: true });
    link.addEventListener('error', () => resolve(), { once: true });
    document.head.append(link);
  });
}

/**
 * @typedef {object} Timer
 * @property {() => void} stop  Removes the timer, its listeners and its interval.
 * @property {() => number | null} getRemaining  Whole seconds left, or null when the countdown isn't running.
 */

/**
 * Starts the timer addon. The countdown starts at the first calibration:completed,
 * stops at game:ended, and restarts in full at the next scene:loaded. When time
 * runs out, it emits game:ended { result: 'timeout' }.
 * @param {{ events: { on: Function, emit: Function }, settings: { calm: boolean, timer?: boolean } }} sdk  The SDK's public API.
 *   With `optional` in the timer's settings, `sdk.settings.timer` is the player's toggle, and `ui:setting-changed { name: 'timer' }` changes it.
 * @param {{ seconds: number, optional?: { label: string, default?: boolean } }} settings  The timer's settings from scene.js: the time limit in seconds, and optionally a toggle for the player.
 * @returns {Promise<Timer>}
 */
export async function start(sdk, settings) {
  const { seconds, optional } = checkTimerSettings(settings);
  const events = sdk?.events;
  if (!events || typeof events.on !== 'function' || typeof events.emit !== 'function') {
    throw new TypeError('Timer addon: start(sdk, settings) needs sdk.events, the events bus. sdk/index.js passes the SDK\'s public API as sdk.');
  }
  const now = () => performance.now();
  // The player's toggle decides when the timer is optional, and the scene's default stands in until the ui has a value.
  const saved = sdk.settings?.[SETTING_NAME];
  const enabled = optional ? (typeof saved === 'boolean' ? saved : optional.default) : true;
  let state = createTimerState(seconds, { calm: sdk.settings?.calm === true, enabled });
  let interval = null;

  const node = document.createElement('div');
  node.className = 'tv-timer';
  node.setAttribute('role', 'timer');
  node.setAttribute('aria-label', 'Time left');
  node.hidden = true;

  function render() {
    const running = state.phase === 'running';
    node.hidden = !running;
    if (!running) return;
    node.textContent = formatClock(state.remaining);
    node.classList.toggle('tv-timer-low', isLow(state));
  }

  function step(event) {
    const result = timerStep(state, event, now());
    state = result.state;
    render();
    if (state.phase === 'running' && interval === null) {
      interval = setInterval(() => step('tick'), TICK_MS);
    } else if (state.phase !== 'running' && interval !== null) {
      clearInterval(interval);
      interval = null;
    }
    if (result.timeout) events.emit('game:ended', { result: 'timeout' });
  }

  await loadStylesheet();
  document.body.append(node);
  const removers = [
    events.on('calibration:completed', () => step('calibrated')),
    events.on('scene:loaded', () => step('scene-loaded')),
    events.on('game:ended', () => step('ended')),
    events.on('ui:setting-changed', ({ name, value }) => {
      if (name === 'calm' && value === true) step('calm-on');
      if (optional && name === SETTING_NAME) step(value === true ? 'switched-on' : 'switched-off');
    }),
  ];
  render();

  return {
    stop() {
      for (const remove of removers.splice(0)) remove();
      clearInterval(interval);
      interval = null;
      node.remove();
    },
    getRemaining: () => secondsLeft(state, now()),
  };
}
