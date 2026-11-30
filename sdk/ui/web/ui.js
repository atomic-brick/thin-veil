// The SDK's screens in the browser. createUi() opens and closes the screens,
// runs the taps that need a user gesture, and keeps the player's settings.
// The texts, the settings rules and the report rows live in ../core.js.

import { SETTING_LABELS, checkSetting, calibrationText, endingFor, visibleSettings } from '../core.js';
import { el, button } from './dom.js';
import { createMessages } from './messages.js';
import { saveSettings } from './settings.js';
import {
  settingsFieldset, startScreen, settingsScreen, permissionScreen, calibrationScreen, menuScreen, endScreen,
  errorScreen, uprightScreen,
} from './screens.js';

/** A phone in landscape: a touch screen, wider than tall, and not tablet height. Desktops never match. */
const LANDSCAPE_PHONE = '(orientation: landscape) and (pointer: coarse) and (max-height: 600px)';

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
 * @property {Array<{ id: string, title: string }>} [scenarios]  The scenario menu's choices.
 * @property {(id: string) => void} [onScenario]  Runs when the player picks a scenario.
 * @property {{ getReport: () => any, toJson: () => string, toCsv: () => string }} [report]
 *   The session report, for the end screen and its downloads.
 * @property {(result: string) => Ending} [getEnding]
 *   What the end screen says for a result, asked when the game ends. Without it, the screen uses its own titles and shows at once.
 * @property {import('../core.js').ExtraSetting[]} [extraSettings]
 *   The app's own toggles, such as the timer's pressure mode, shown after the built-in ones. `settings` has a value for each.
 * @property {string} [storageKey]
 *   Where this app saves its settings, from settingsKey(location.pathname), so two apps on one site don't share them.
 */

/**
 * What to show when the game ends, and how long to wait first.
 * @typedef {object} Ending
 * @property {string} title  The end screen's heading.
 * @property {string} text  A line under it, or ''.
 * @property {number} delaySeconds  How long to wait after game:ended before the end screen shows, with input blocked. 0 shows it at once.
 * @property {{ event: string, timeoutSeconds: number }} [waitFor]
 *   Wait for this event instead of the delay, such as watcher:approached, but no longer than timeoutSeconds.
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
 * @property {(text: string) => void} showMessage  Shows a notice such as a camera problem, in the hint's place. It emits nothing, so the session report doesn't count it as a hint.
 * @property {(text: string, fraction?: number) => void} showLoading  Shows the loading indicator, with progress from 0 to 1.
 * @property {() => void} hideLoading
 * @property {() => Promise<void>} askCalibration
 *   Shows the calibration prompt, calls options.calibrate() inside the
 *   Calibrate tap, and resolves on calibration:completed.
 * @property {() => void} showMenu  Shows the scenario menu.
 * @property {(message: string) => void} showError  Shows the error screen with the message, and Reload.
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
    onStart = () => {}, calibrate = null, scenarios = [], onScenario = () => {}, report = null, getEnding = null,
    extraSettings = [], storageKey = undefined,
  } = options ?? /** @type {any} */ ({});
  if (!Array.isArray(extraSettings)) {
    throw new TypeError(`createUi(options): options.extraSettings is ${describeValue(extraSettings)}. Pass an array of { name, label, default }, such as optionalSettingsOf(scene.addons).`);
  }
  extraSettings.forEach((setting, index) => {
    if (typeof setting?.name !== 'string' || setting.name === '' || typeof setting.label !== 'string' || setting.label === '') {
      throw new TypeError(`createUi(options): options.extraSettings[${index}] needs a name and a label, both non-empty strings, such as { name: 'timer', label: 'Pressure mode', default: false }.`);
    }
    if (Object.hasOwn(SETTING_LABELS, setting.name)) {
      throw new TypeError(`createUi(options): options.extraSettings[${index}].name is "${setting.name}", which is a built-in setting. Pick another name.`);
    }
  });
  if (getEnding !== null && typeof getEnding !== 'function') {
    throw new TypeError(`createUi(options): options.getEnding is ${describeValue(getEnding)}, not a function. Pass a function from a result to { title, text, delaySeconds }, such as (result) => endingFor(scene.endings, null, result).`);
  }
  if (!events || typeof events.on !== 'function' || typeof events.emit !== 'function') {
    throw new TypeError(`createUi(options): options.events is ${describeValue(events)}, not an events bus. Pass the bus that createEvents() returns.`);
  }
  if (!settings || typeof settings !== 'object') {
    throw new TypeError(`createUi(options): options.settings is ${describeValue(settings)}. Pass the settings that loadSettings() returns.`);
  }
  if (!Array.isArray(scenarios)) {
    throw new TypeError(`createUi(options): options.scenarios is ${describeValue(scenarios)}. Pass an array of { id, title }.`);
  }
  scenarios.forEach((scenario, index) => {
    if (typeof scenario?.id !== 'string' || scenario.id === '' || typeof scenario.title !== 'string' || scenario.title === '') {
      throw new TypeError(`createUi(options): options.scenarios[${index}] needs an id and a title, both non-empty strings, such as { id: 'kitchen-fire', title: 'Kitchen fire' }.`);
    }
  });
  if (report !== null && ['getReport', 'toJson', 'toCsv'].some((name) => typeof report?.[name] !== 'function')) {
    throw new TypeError('createUi(options): options.report needs getReport(), toJson() and toCsv(). Pass the report that createSessionReport() returns.');
  }

  const root = el('div', { className: 'tv-ui' });
  // Calm mode shows only in apps that offer it, and the app's own toggles come last.
  const names = visibleSettings({ offerCalm, extra: extraSettings });
  const labels = { ...SETTING_LABELS, ...Object.fromEntries(extraSettings.map(({ name, label }) => [name, label])) };
  const fieldsets = new Set();
  const removers = [];
  let messages = null;
  let current = null;
  let settingsButton = null;
  let started = false;
  let upright = null;
  let landscapeQuery = null;
  /** The wait before the end screen: its timer, its event listener, and what undoes the input block. */
  let pendingEnd = null;

  function applySettings() {
    root.classList.toggle('tv-ui-reduce-motion', settings.reduceMotion === true);
    if (!settings.captions) messages?.hideCaption();
  }

  function setSetting(name, value) {
    checkSetting(name, value, extraSettings);
    if (settings[name] === value) return;
    settings[name] = value;
    saveSettings(settings, { key: storageKey, extra: extraSettings });
    applySettings();
    for (const fieldset of fieldsets) fieldset.sync();
    events.emit('ui:setting-changed', { name, value });
  }

  /** Settings toggles for a screen, kept in step with every other copy until the screen closes. */
  function makeFieldset() {
    const fieldset = settingsFieldset(settings, names, setSetting, labels);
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
    raiseUpright();
  }

  /** Shows the upright message while a phone is in landscape, and removes it when it's upright. */
  function updateUpright() {
    if (landscapeQuery?.matches) {
      if (upright) return;
      const dialog = uprightScreen();
      upright = dialog;
      dialog.addEventListener('close', () => {
        if (upright === dialog && !dialog.open) dialog.showModal();
      });
      root.append(dialog);
      dialog.showModal();
    } else if (upright) {
      const dialog = upright;
      upright = null;
      dialog.close();
      dialog.remove();
    }
  }

  /** Reopens the upright message, so it's the last dialog opened and stays above every other screen. */
  function raiseUpright() {
    if (!upright) return;
    upright.close();
    upright.showModal();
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

  /** The app's own hints. The hint:shown listener shows them, like the space's, so each shows once. */
  function showHint(text) {
    if (typeof text !== 'string' || text === '') return;
    events.emit('hint:shown', { text });
  }

  /** A notice that isn't a hint, such as a camera problem. It shows like a hint, and emits nothing, so the report doesn't count it. */
  function showMessage(text) {
    if (typeof text !== 'string' || text.trim() === '') return;
    messages?.showHint(text);
  }

  function askCalibration() {
    if (typeof calibrate !== 'function') {
      throw new TypeError('askCalibration(): there\'s no calibrate function. Pass it as createUi({ calibrate }).');
    }
    return new Promise((resolve) => {
      const dialog = calibrationScreen({ text: calibrationText(settings.seated), onCalibrate: () => calibrate() });
      const remove = events.on('calibration:completed', () => {
        remove();
        if (current?.dialog === dialog) closeScreen();
        resolve();
      });
      removers.push(remove);
      openScreen(dialog);
    });
  }

  function showMenu() {
    if (scenarios.length === 0) {
      throw new TypeError('showMenu(): there are no scenarios. Pass them as createUi({ scenarios: [{ id, title }] }).');
    }
    openScreen(menuScreen({
      scenarios,
      onPick: (id) => {
        closeScreen();
        onScenario(id);
      },
    }));
  }

  /** Blob URLs for the end screen's downloads, made on the device and revoked when it closes. */
  const downloadUrls = [];

  function download(text, content, type, filename) {
    const url = URL.createObjectURL(new Blob([content], { type }));
    downloadUrls.push(url);
    return { text, url, filename };
  }

  function revokeDownloads() {
    for (const url of downloadUrls.splice(0)) URL.revokeObjectURL(url);
  }

  /**
   * Blocks the space, the arrow keys and the Settings button, until the returned function is called.
   * A transparent window-sized layer takes new presses, so they don't reach the space. A key press in
   * the capture phase stops before the space or orientation hear it. A press or a key already in
   * progress finishes normally, so nothing gets stuck.
   */
  function blockInput() {
    const blocker = el('div', { className: 'tv-ui-block', attrs: { 'aria-hidden': 'true' } });
    Object.assign(blocker.style, { position: 'fixed', top: '0', right: '0', bottom: '0', left: '0', zIndex: '20', touchAction: 'none' });
    const stopKey = (event) => {
      event.preventDefault();
      event.stopPropagation();
    };
    root.append(blocker);
    window.addEventListener('keydown', stopKey, true);
    if (settingsButton) settingsButton.inert = true;
    return () => {
      blocker.remove();
      window.removeEventListener('keydown', stopKey, true);
      if (settingsButton) settingsButton.inert = false;
    };
  }

  function cancelPendingEnd() {
    if (!pendingEnd) return;
    const { timer, remove, unblock } = pendingEnd;
    pendingEnd = null;
    clearTimeout(timer);
    remove?.();
    unblock();
  }

  /**
   * Shows the end screen when it's time: at once, after the ending's delay, or
   * when its event comes. During a wait, input is blocked.
   */
  function showEndWhenReady(result, ending) {
    const wait = ending.waitFor ?? null;
    const seconds = wait ? wait.timeoutSeconds : ending.delaySeconds;
    if (!(seconds > 0)) {
      // Wait a microtask, so the other listeners, such as the report, have recorded the end.
      queueMicrotask(() => {
        if (started) showEnd(result, ending);
      });
      return;
    }
    const done = () => {
      cancelPendingEnd();
      if (started) showEnd(result, ending);
    };
    pendingEnd = { unblock: blockInput(), timer: setTimeout(done, seconds * 1000), remove: wait ? events.on(wait.event, done) : null };
  }

  function showEnd(result, ending = endingFor(null, null, result)) {
    // Close the last screen first, so its downloads are revoked before new ones are made.
    closeScreen();
    revokeDownloads();
    const downloads = report
      ? [
        download('Download report (JSON)', report.toJson(), 'application/json', 'thin-veil-report.json'),
        // The byte order mark tells spreadsheets the file is UTF-8.
        download('Download report (CSV)', `\uFEFF${report.toCsv()}`, 'text/csv;charset=utf-8', 'thin-veil-report.csv'),
      ]
      : [];
    const next = scenarios.length > 0
      ? { text: 'Back to scenarios', onClick: showMenu }
      : { text: 'Play again', onClick: () => location.reload() };
    openScreen(endScreen({ result, title: ending.title, text: ending.text, report: report ? report.getReport() : null, downloads, next }), revokeDownloads);
  }

  async function start() {
    if (started) return;
    started = true;
    await loadStylesheet();
    document.body.append(root);
    messages = createMessages(root, settings);
    applySettings();
    // Hints come only from hint:shown: the space sends one for each clue, locked object and rejection.
    removers.push(events.on('hint:shown', (detail) => {
      const text = detail?.text;
      if (typeof text === 'string' && text !== '') messages?.showHint(text);
    }));
    removers.push(events.on('game:ended', (detail) => {
      // One end screen: a second game:ended during the wait changes nothing.
      if (pendingEnd) return;
      const result = typeof detail?.result === 'string' ? detail.result : '';
      showEndWhenReady(result, getEnding ? getEnding(result) : endingFor(null, null, result));
    }));
    if (typeof matchMedia === 'function') {
      landscapeQuery = matchMedia(LANDSCAPE_PHONE);
      landscapeQuery.addEventListener('change', updateUpright);
    }
    updateUpright();
    showStart();
  }

  function showError(message) {
    // An error can come before start(), so the screen doesn't wait for anything.
    if (!root.isConnected) {
      loadStylesheet();
      document.body.append(root);
    }
    openScreen(errorScreen({ message: String(message ?? ''), onReload: () => location.reload() }));
  }

  function stop() {
    cancelPendingEnd();
    for (const remove of removers.splice(0)) remove();
    landscapeQuery?.removeEventListener('change', updateUpright);
    landscapeQuery = null;
    upright = null;
    closeScreen();
    revokeDownloads();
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
    showMessage,
    showLoading: (text, fraction) => messages?.showLoading(String(text), fraction),
    hideLoading: () => messages?.hideLoading(),
    askCalibration,
    showMenu,
    showError,
  };
}
