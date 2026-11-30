// Pure parts of the SDK's screens: the player's settings, the screens' texts,
// how long messages show, and the end screen's rows. No browser APIs.

/** The player's settings, in the order the screens show them. */
export const SETTING_NAMES = ['calm', 'reduceMotion', 'seated', 'captions', 'sound'];

/** Defaults for a first visit. The browser code takes reduceMotion from the device. */
export const DEFAULT_SETTINGS = Object.freeze({ calm: false, reduceMotion: false, seated: false, captions: true, sound: true });

/** The label of each setting's toggle. */
export const SETTING_LABELS = Object.freeze({
  calm: 'Calm mode',
  reduceMotion: 'Reduce motion',
  seated: 'Play seated',
  captions: 'Captions',
  sound: 'Sound',
});

/** The line about privacy, shown on the start screen and before the camera permission. */
export const PRIVACY_MESSAGE = 'Your camera is processed on your device. This app sends nothing, and your browser blocks it from contacting any other site.';

/** Shown before the motion permission. */
export const MOTION_MESSAGE = 'You look around by moving your phone, using its motion sensors. Their readings stay on your device.';

/** Shown when a phone is in landscape. */
export const UPRIGHT_MESSAGE = 'Turn your phone upright';

/** The shortest and longest time a caption or hint shows, in milliseconds. */
export const MESSAGE_TIME = Object.freeze({ base: 2500, perCharacter: 60, max: 8000 });

/**
 * @typedef {object} Settings
 * @property {boolean} calm  Calm mode: the story stays, the scariest effects and the countdown go.
 * @property {boolean} reduceMotion  Sudden effects become fades.
 * @property {boolean} seated  Drag to look, and hold-to-walk and keys to walk.
 * @property {boolean} captions  Captions for sounds that carry meaning.
 * @property {boolean} sound  Sound on or off. Captions don't change with it.
 */

function describeValue(value) {
  if (typeof value === 'string') return `"${value}"`;
  if (typeof value === 'function') return 'a function';
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'an array';
  if (typeof value === 'object') return 'an object';
  return String(value);
}

/**
 * Reads saved settings. Missing, unreadable and non-boolean values take the default.
 * @param {string | null} text  What localStorage holds, or null.
 * @param {Partial<Settings>} [defaults]
 * @returns {Settings}
 */
export function parseSettings(text, defaults = DEFAULT_SETTINGS, extra = []) {
  let saved = null;
  try {
    saved = JSON.parse(text ?? 'null');
  } catch {
    saved = null;
  }
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) saved = {};
  const pick = (name) => {
    if (typeof saved[name] === 'boolean') return saved[name];
    return typeof defaults[name] === 'boolean' ? defaults[name] : DEFAULT_SETTINGS[name];
  };
  // An app's own toggles: the saved value, then the app's default, then off.
  const pickExtra = ({ name, default: fallback }) => [name, typeof saved[name] === 'boolean' ? saved[name] : fallback === true];
  return /** @type {Settings} */ (Object.fromEntries([...SETTING_NAMES.map((name) => [name, pick(name)]), ...extra.map(pickExtra)]));
}

/**
 * Writes the settings for localStorage, keeping only the known ones.
 * @param {Settings} settings
 * @param {ExtraSetting[]} [extra]  The app's own toggles, saved with the rest.
 * @returns {string}
 */
export function serializeSettings(settings, extra = []) {
  const names = [...SETTING_NAMES, ...extra.map(({ name }) => name)];
  return JSON.stringify(Object.fromEntries(names.map((name) => [name, settings[name] === true])));
}

/**
 * A toggle an app adds to the start screen, such as the timer's pressure mode.
 * @typedef {object} ExtraSetting
 * @property {string} name  What the setting is called in the settings and in ui:setting-changed, such as 'timer'.
 * @property {string} label  The toggle's text, such as 'Pressure mode'.
 * @property {boolean} default  Its value until the player changes it.
 */

/**
 * The toggles the start screen and the settings screen show, in order: the
 * built-in ones, with calm mode only when the app offers it, then the app's own.
 * @param {{ offerCalm?: boolean, extra?: ExtraSetting[] }} [options]
 * @returns {string[]}
 */
export function visibleSettings({ offerCalm = false, extra = [] } = {}) {
  return [...SETTING_NAMES.filter((name) => name !== 'calm' || offerCalm), ...extra.map(({ name }) => name)];
}

/**
 * The toggles that addons in scene.js ask for: each addon whose settings have
 * `optional: { label, default }` gets a toggle named after the addon.
 * @param {unknown} addons  scene.addons.
 * @returns {ExtraSetting[]}
 */
export function optionalSettingsOf(addons) {
  if (addons === null || typeof addons !== 'object' || Array.isArray(addons)) return [];
  const found = [];
  for (const [addon, settings] of Object.entries(addons)) {
    const optional = settings?.optional;
    if (optional === undefined) continue;
    const where = `addons.${addon}.optional`;
    if (optional === null || typeof optional !== 'object' || Array.isArray(optional)) {
      throw new TypeError(`scene.js ${where} is ${describeValue(optional)}. Set it to { label: 'Pressure mode', default: false }, or leave it out.`);
    }
    if (typeof optional.label !== 'string' || optional.label.trim() === '') {
      throw new TypeError(`scene.js ${where}.label is ${describeValue(optional.label)}. Set it to the toggle's text on the start screen, such as 'Pressure mode'.`);
    }
    if (optional.default !== undefined && typeof optional.default !== 'boolean') {
      throw new TypeError(`scene.js ${where}.default is ${describeValue(optional.default)}. Set it to true to start with ${addon} on, or false.`);
    }
    if (SETTING_NAMES.includes(addon)) {
      throw new TypeError(`scene.js ${where}: an addon called "${addon}" can't have a toggle, because the name is one of the built-in settings (${SETTING_NAMES.join(', ')}).`);
    }
    found.push({ name: addon, label: optional.label, default: optional.default === true });
  }
  return found;
}

/** Where settings are saved without an app, and the start of every app's key. */
export const STORAGE_PREFIX = 'thin-veil:settings';

/**
 * The localStorage key for an app's settings, so two apps on one site don't
 * share them: 'thin-veil:settings:apps/fire-drill' for a page in apps/fire-drill/,
 * and the page's folder for any other page, such as a test page.
 * @param {string} pathname  The page's location.pathname, such as '/thin-veil/apps/fire-drill/index.html'.
 * @returns {string}
 */
export function settingsKey(pathname) {
  const path = typeof pathname === 'string' ? pathname : '';
  const app = /(?:^|\/)(apps\/[^/]+)(?:\/|$)/.exec(path);
  if (app) return `${STORAGE_PREFIX}:${app[1]}`;
  const folder = path.replace(/[^/]*$/, '').replace(/^\/+|\/+$/g, '');
  return folder ? `${STORAGE_PREFIX}:${folder}` : STORAGE_PREFIX;
}

/**
 * Throws when a setting's name or value is wrong.
 * @param {string} name
 * @param {unknown} value
 * @param {ExtraSetting[]} [extra]  The app's own toggles, which are settings too.
 * @returns {void}
 */
export function checkSetting(name, value, extra = []) {
  const names = [...SETTING_NAMES, ...extra.map((setting) => setting.name)];
  if (!names.includes(name)) {
    throw new TypeError(`setSetting(name, value): there's no setting ${describeValue(name)}. Use ${names.join(', ')}.`);
  }
  if (typeof value !== 'boolean') {
    throw new TypeError(`setSetting("${name}", value): value is ${describeValue(value)}. Use true or false.`);
  }
}

/**
 * How long a caption or hint shows: longer for longer text, up to a limit.
 * @param {string} text
 * @returns {number}  Milliseconds.
 */
export function displayTime(text) {
  const length = typeof text === 'string' ? text.length : 0;
  return Math.min(MESSAGE_TIME.max, MESSAGE_TIME.base + MESSAGE_TIME.perCharacter * length);
}

/**
 * Formats seconds as minutes and seconds, such as 75.2 → "1:15".
 * @param {number} seconds
 * @returns {string}
 */
export function formatDuration(seconds) {
  const whole = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

/**
 * The end screen's title for a result.
 * @param {string} result  Such as "win", "lose" or "timeout".
 * @returns {string}
 */
export function resultTitle(result) {
  const titles = { win: 'Well done', lose: 'Not this time', timeout: 'Time\'s up' };
  return Object.hasOwn(titles, result) ? titles[result] : 'The end';
}

/** The longest wait before the end screen, in seconds. The scene check holds scene.js to the same limit. */
export const MAX_END_DELAY = 60;

/**
 * What the end screen says, and how long to wait before it shows. For each
 * of the title and the text, a scene's ending comes first, then the app's,
 * then the end screen's own title for the result, and no text. The scene's
 * delaySeconds comes before the app's, and the default is 0.
 * @param {object | null | undefined} appEndings  scene.endings from scene.js.
 * @param {object | null | undefined} sceneEndings  The current scene's own endings.
 * @param {string} result  How the game ended: 'win', 'lose', 'timeout' or another result.
 * @returns {{ title: string, text: string, delaySeconds: number }}
 */
export function endingFor(appEndings, sceneEndings, result) {
  const words = (value) => (typeof value === 'string' && value.trim() !== '' ? value : null);
  const own = (endings) => (endings && typeof endings === 'object' && Object.hasOwn(endings, result) ? endings[result] : null);
  const field = (name) => words(own(sceneEndings)?.[name]) ?? words(own(appEndings)?.[name]);
  const seconds = [sceneEndings?.delaySeconds, appEndings?.delaySeconds].find((value) => typeof value === 'number' && Number.isFinite(value) && value >= 0);
  return { title: field('title') ?? resultTitle(result), text: field('text') ?? '', delaySeconds: Math.min(seconds ?? 0, MAX_END_DELAY) };
}

/**
 * A scene's result in the end screen's table.
 * @param {string} result
 * @returns {string}
 */
export function resultLabel(result) {
  return { win: 'Won', lose: 'Lost', timeout: 'Time ran out', '': 'Not finished' }[result] ?? result;
}

/**
 * The calibration prompt's text.
 * @param {boolean} seated
 * @returns {string}
 */
export function calibrationText(seated) {
  return seated
    ? 'Sit comfortably and hold your phone upright, facing forward. Then tap Calibrate.'
    : 'Stand in the middle of your room and hold your phone upright, facing forward. Then tap Calibrate.';
}

/** The end screen's scenes table: its column headings. */
export const SCENE_HEADINGS = ['Scene', 'Result', 'Time', 'Steps done', 'Mistakes', 'Hints', 'Clues', 'Walking steps'];

/**
 * The end screen's scenes table, as text: one row per scene, and a total row when there's more than one.
 * @param {{ totals: any, scenes: any[] }} report  From the session report's getReport().
 * @returns {string[][]}
 */
export function sceneRows(report) {
  const row = (name, result, item) => [name, result, formatDuration(item.seconds), String(item.stepsDone),
    String(item.mistakes), String(item.hints), String(item.clues ?? 0), String(item.walking.total)];
  const rows = report.scenes.map((scene) => row(scene.id, resultLabel(scene.result), scene));
  if (report.scenes.length > 1) rows.push(row('Total', '', report.totals));
  return rows;
}

/**
 * Describes a timeline entry in a few words, such as "lock accepted brass-key".
 * @param {{ event: string, id: string, item: string, text: string, kind?: string }} entry
 * @returns {string}
 */
export function describeEntry({ event, id, item, text, kind = '' }) {
  switch (event) {
    case 'object:picked': return `Picked up ${id}`;
    case 'object:accepted': return item ? `${id} accepted ${item}` : `${id} accepted`;
    case 'object:opened': return `Opened ${id}`;
    case 'object:turned': return `Turned ${id}`;
    case 'object:rejected': return item ? `Mistake: ${id} rejected ${item}` : `Mistake: ${id}`;
    case 'hint:shown': return kind === 'clue' ? `Clue: ${text}` : `Hint: ${text}`;
    default: return event;
  }
}

/**
 * The end screen's timeline, as text: the scene, the time in the scene and what happened.
 * @param {{ timeline: any[] }} report
 * @returns {string[][]}
 */
export function timelineRows(report) {
  return report.timeline.map((entry) => [entry.scene, formatDuration(entry.seconds), describeEntry(entry)]);
}
