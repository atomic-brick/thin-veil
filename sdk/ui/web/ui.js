// The SDK's screens in the browser. createUi() opens and closes the screens,
// runs the taps that need a user gesture, and keeps the player's settings.
// The texts, the settings rules and the report rows live in ../core.js.

import { SETTING_NAMES, checkSetting } from '../core.js';
import { el, button } from './dom.js';
import { createMessages } from './messages.js';
import { saveSettings } from './settings.js';
import { settingsFieldset, startScreen, settingsScreen, permissionScreen } from './screens.js';

/**
 * @typedef {object} Events  The events bus, as the shared contract describes it.
 * @property {(name: string, fn: (detail: any) => void) => () => void} on
 * @property {(name: string, fn: (detail: any) => void) => void} off
 * @property {(name: string, detail?: object) => void} emit
 */

/**
 * @typedef {object} UiOptions
 * @property {Events} events  The events bus.
 * @property {import('../core.js').Settings} settings  The shared settings, from loadSettings(). Changed in place.
 * @property {string} [title]  The app's name, on the start screen.
 * @property {string} [contentNotice]  A one-line content notice for the start screen.
 * @property {boolean} [offerCalm]  Shows the calm mode toggle.
 * @property {(settings: import('../core.js').Settings) => void} [onStart]
 *   Runs inside the Start tap, so it can ask for motion permission and start sound.
 * @property {() => void} [calibrate]  Calibrates. Runs inside the Calibrate and Recalibrate taps.
 */

/**
 * @typedef {object} Ui
 * @property {() => Promise<void>} start  Loads the stylesheet, then shows the start screen.
 * @property {() => void} stop  Removes the screens, their listeners and their downloads.
 * @property {() => import('../core.js').Settings} getSettings  A copy of the settings.
 * @property {(name: string, value: boolean) => void} setSetting  Changes, saves and announces a setting.
 * @property {(kind: 'motion' | 'camera', request: () => unknown) => Promise<boolean>} askPermission
 *   Explains the permission, and calls request() inside the Allow tap. Resolves
 *   true when request() returns or resolves to true or "granted".
 * @property {(text: string) => void} showCaption  Shows a caption, when captions are on.
 * @property {(text: string) => void} showHint  Shows a hint and emits hint:shown { text }.
 * @property {(text: string, fraction?: number) => void} showLoading  Shows the loading indicator, with progress from 0 to 1.
 * @property {() => void} hideLoading
 */

function describeValue(value) {
  if (typeof value === 'string') return `"${value}"`;
  if (typeof value === 'function') return 'a function';
  if (value === null) return 'null';
  if (typeof value === 'object') return 'an object';
  return String(value);
}

/** Loads ui.css once, and resolves when it's ready, so nothing shows unstyled. */
function loadStylesheet() {
  const href = new URL('../ui.css', import.meta.url).href;
  const links = [...document.querySelectorAll('link[rel="stylesheet"]')];
  if (links.some((link) => /** @type {HTMLLinkElement} */ (link).href === href)) return Promise.resolve();
  return new Promise((resolve) => {
    const link = el('link', { attrs: { rel: 'stylesheet', href } });
    // If it fails to load, the screens still show, unstyled, rather than not at all.
    link.addEventListener('load', () => resolve(), { once: true });
    link.addEventListener('error', () => resolve(), { once: true });
    document.head.append(link);
  });
}

/**
 * Creates the SDK's screens. Nothing shows until start().
 * @param {UiOptions} options
 * @returns {Ui}
 */
export function createUi(options) {
  const {
    events, settings, title = 'ThinVeil', contentNotice = '', offerCalm = false,
    onStart = () => {}, calibrate = null,
  } = options ?? /** @type {any} */ ({});
  if (!events || typeof events.on !== 'function' || typeof events.emit !== 'function') {
    throw new TypeError(`createUi(options): options.events is ${describeValue(events)}, not an events bus. Pass the bus that createEvents() returns.`);
  }
  if (!settings || typeof settings !== 'object') {
    throw new TypeError(`createUi(options): options.settings is ${describeValue(settings)}. Pass the settings that loadSettings() returns.`);
  }

  const root = el('div', { className: 'tv-ui' });
  const names = SETTING_NAMES.filter((name) => name !== 'calm' || offerCalm);
  const fieldsets = new Set();
  const removers = [];
  let messages = null;
  let current = null;
  let settingsButton = null;
  let started = false;

  function applySettings() {
    root.classList.toggle('tv-ui-reduce-motion', settings.reduceMotion === true);
    if (!settings.captions) messages?.hideCaption();
  }

  function setSetting(name, value) {
    checkSetting(name, value);
    if (settings[name] === value) return;
    settings[name] = value;
    saveSettings(settings);
    applySettings();
    for (const fieldset of fieldsets) fieldset.sync();
    events.emit('ui:setting-changed', { name, value });
  }

  /** Settings toggles for a screen, kept in step with every other copy until the screen closes. */
  function makeFieldset() {
    const fieldset = settingsFieldset(settings, names, setSetting);
    fieldsets.add(fieldset);
    return fieldset;
  }

  /** Opens a screen, closing the one that was open. */
  function openScreen(dialog, onClosed) {
    closeScreen();
    current = { dialog, onClosed };
    dialog.addEventListener('close', () => {
      // Some browsers close a dialog on their own, such as Chrome after Esc
      // twice. A screen stays open until the player uses one of its buttons.
      if (current?.dialog === dialog && !dialog.open) dialog.showModal();
    });
    root.append(dialog);
    dialog.showModal();
  }

  function closeScreen() {
    if (!current) return;
    const { dialog, onClosed } = current;
    current = null;
    if (dialog.open) dialog.close();
    dialog.remove();
    onClosed?.();
  }

  function showSettings() {
    const fieldset = makeFieldset();
    const onRecalibrate = typeof calibrate === 'function'
      ? () => {
        calibrate();
        closeScreen();
      }
      : null;
    openScreen(settingsScreen({ settings: fieldset.node, onRecalibrate, onClose: closeScreen }), () => fieldsets.delete(fieldset));
  }

  function showSettingsButton() {
    if (settingsButton) return;
    settingsButton = button('Settings', showSettings);
    settingsButton.classList.add('tv-ui-settings-button');
    settingsButton.setAttribute('aria-haspopup', 'dialog');
    root.append(settingsButton);
  }

  function showStart() {
    const fieldset = makeFieldset();
    const dialog = startScreen({
      title,
      contentNotice,
      settings: fieldset.node,
      onStart: () => {
        try {
          onStart(settings);
        } finally {
          closeScreen();
          showSettingsButton();
        }
      },
    });
    openScreen(dialog, () => fieldsets.delete(fieldset));
  }

  function askPermission(kind, request) {
    if (kind !== 'motion' && kind !== 'camera') {
      throw new TypeError(`askPermission(kind, request): kind is ${describeValue(kind)}. Use "motion" or "camera".`);
    }
    if (typeof request !== 'function') {
      throw new TypeError(`askPermission("${kind}", request): request is ${describeValue(request)}, not a function. Pass the function that asks the browser for permission.`);
    }
    return new Promise((resolve) => {
      const onAllow = () => {
        let outcome;
        try {
          outcome = request(); // Inside the tap, as iOS requires.
        } catch (error) {
          outcome = Promise.reject(error);
        }
        closeScreen();
        Promise.resolve(outcome).then((granted) => resolve(granted === true || granted === 'granted'), () => resolve(false));
      };
      const onDecline = () => {
        closeScreen();
        resolve(false);
      };
      openScreen(permissionScreen({ kind, onAllow, onDecline }));
    });
  }

  function showHint(text) {
    if (typeof text !== 'string' || text === '') return;
    messages?.showHint(text);
    events.emit('hint:shown', { text });
  }

  async function start() {
    if (started) return;
    started = true;
    await loadStylesheet();
    document.body.append(root);
    messages = createMessages(root, settings);
    applySettings();
    removers.push(events.on('object:rejected', ({ hint }) => showHint(hint)));
    showStart();
  }

  function stop() {
    for (const remove of removers.splice(0)) remove();
    closeScreen();
    messages?.stop();
    root.replaceChildren();
    root.remove();
    messages = null;
    settingsButton = null;
    started = false;
  }

  return {
    start,
    stop,
    getSettings: () => ({ ...settings }),
    setSetting,
    askPermission,
    showCaption: (text) => messages?.showCaption(text),
    showHint,
    showLoading: (text, fraction) => messages?.showLoading(String(text), fraction),
    hideLoading: () => messages?.hideLoading(),
  };
}
