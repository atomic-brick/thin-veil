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
export function parseSettings(text, defaults = DEFAULT_SETTINGS) {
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
  return /** @type {Settings} */ (Object.fromEntries(SETTING_NAMES.map((name) => [name, pick(name)])));
}

/**
 * Writes the settings for localStorage, keeping only the known ones.
 * @param {Settings} settings
 * @returns {string}
 */
export function serializeSettings(settings) {
  return JSON.stringify(Object.fromEntries(SETTING_NAMES.map((name) => [name, settings[name] === true])));
}

/**
 * Throws when a setting's name or value is wrong.
 * @param {string} name
 * @param {unknown} value
 * @returns {void}
 */
export function checkSetting(name, value) {
  if (!SETTING_NAMES.includes(name)) {
    throw new TypeError(`setSetting(name, value): there's no setting ${describeValue(name)}. Use ${SETTING_NAMES.join(', ')}.`);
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
