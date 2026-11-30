// The session report. For each scene: its time, result, training steps done,
// mistakes, hints, clues read and walking steps, plus one timeline of what
// the player did. Each event counts once.
// Pure: each event's time comes in as a parameter, in milliseconds, from the
// clock the caller passes in.

import { describeValue } from './describe.js';

/** The object events that count as training steps done. */
export const STEP_EVENTS = ['object:picked', 'object:accepted', 'object:opened', 'object:turned'];

/** Where walking steps come from. */
export const WALKING_SOURCES = ['sensor', 'button', 'keys'];

/** Every event the report listens to. */
export const REPORT_EVENTS = ['scene:loaded', ...STEP_EVENTS, 'object:rejected', 'hint:shown', 'steps:taken', 'game:ended'];

/**
 * @typedef {object} Walking  Walking steps, in total and by where they came from.
 * @property {number} total
 * @property {number} sensor  Real steps, from the motion sensors.
 * @property {number} button  The hold-to-walk button.
 * @property {number} keys  The arrow keys or WASD.
 */

/**
 * @typedef {object} SceneSummary
 * @property {number} number  1 for the first scene of the session, 2 for the next, and so on.
 * @property {string} id  The scene's id, or "scene 1", "scene 2"... when it has none.
 * @property {string} result  How it ended, such as "win" or "timeout", or "" if it didn't.
 * @property {number} seconds  How long it took, or has taken so far, to 0.1 s.
 * @property {number} stepsDone  Objects picked, accepted, opened or turned.
 * @property {number} mistakes  object:rejected events.
 * @property {number} hints  hint:shown events other than clues and rejections, such as a locked door's hint or the app's own.
 * @property {number} clues  Clues read: hint:shown events with kind 'clue'.
 * @property {Walking} walking
 */

/**
 * @typedef {object} TimelineEntry
 * @property {number} sceneNumber  The scene's number in the session.
 * @property {string} scene  The scene's id.
 * @property {number} seconds  Since the scene started, to 0.1 s.
 * @property {string} event  Such as "object:accepted".
 * @property {string} id  The object's id, or "".
 * @property {string} item  The object it accepted or rejected, or "".
 * @property {string} text  The hint, or "".
 * @property {string} kind  For hint:shown, its kind, such as "clue" or "locked", or "".
 */

/**
 * @typedef {object} Report
 * @property {{ seconds: number, stepsDone: number, mistakes: number, hints: number, clues: number, walking: Walking }} totals
 * @property {SceneSummary[]} scenes
 * @property {TimelineEntry[]} timeline
 */

/**
 * @typedef {object} ReportState  The report while it's recorded. Read it with summarize().
 * @property {Array<{ id: string, start: number, end: number | null, result: string, stepsDone: number, mistakes: number, hints: number, clues: number, walking: Walking }>} scenes
 * @property {TimelineEntry[]} timeline
 * @property {number | null} lastCount  The last steps:taken total.
 * @property {boolean} ended  True after game:ended, until the next scene:loaded.
 */

const text = (value) => (typeof value === 'string' ? value : '');
const toSeconds = (ms) => Math.max(0, Math.round(ms / 100) / 10);
const roundTenth = (value) => Math.round(value * 10) / 10;
const noWalking = () => ({ total: 0, sensor: 0, button: 0, keys: 0 });

/**
 * Creates an empty report.
 * @returns {ReportState}
 */
export function createReportState() {
  return { scenes: [], timeline: [], lastCount: null, ended: false };
}

function startScene(state, id, time) {
  const scene = {
    id: id || `scene ${state.scenes.length + 1}`,
    start: time,
    end: null,
    result: '',
    stepsDone: 0,
    mistakes: 0,
    hints: 0,
    clues: 0,
    walking: noWalking(),
  };
  state.scenes.push(scene);
  return scene;
}

/** The scene in progress. Events before any scene:loaded start "scene 1". */
function currentScene(state, time) {
  return state.scenes.at(-1) ?? startScene(state, '', time);
}

function addEntry(state, scene, time, event, { id = '', item = '', text: entryText = '', kind = '' }) {
  state.timeline.push({
    sceneNumber: state.scenes.indexOf(scene) + 1,
    scene: scene.id,
    seconds: toSeconds(time - scene.start),
    event,
    id,
    item,
    text: entryText,
    kind,
  });
}

/** The steps since the last total. A lower total means the counter restarted from 0. */
function stepsSince(state, count) {
  if (typeof count !== 'number' || !Number.isFinite(count) || count < 0) return 0;
  const last = state.lastCount;
  state.lastCount = count;
  if (last === null || count < last) return count;
  return count - last;
}

/**
 * Records one event.
 * @param {ReportState} state  Changed in place.
 * @param {string} name  Such as "object:accepted". Names the report doesn't use are ignored.
 * @param {Record<string, any> | undefined} detail  The event's detail.
 * @param {number} time  When it happened, in milliseconds, from the caller's clock.
 * @returns {void}
 */
export function recordEvent(state, name, detail, time) {
  const value = detail ?? {};
  if (name === 'scene:loaded') {
    const previous = state.scenes.at(-1);
    if (previous && previous.end === null) previous.end = time;
    startScene(state, text(value.id), time);
    state.ended = false;
    return;
  }
  if (name === 'steps:taken') {
    // The total keeps counting after the game ends, so it's always read.
    const steps = stepsSince(state, value.count);
    if (state.ended || steps === 0) return;
    const scene = currentScene(state, time);
    scene.walking.total += steps;
    if (WALKING_SOURCES.includes(value.source)) scene.walking[value.source] += steps;
    return;
  }
  if (state.ended || !REPORT_EVENTS.includes(name)) return;
  const scene = currentScene(state, time);
  if (STEP_EVENTS.includes(name)) {
    scene.stepsDone++;
    addEntry(state, scene, time, name, { id: text(value.id), item: name === 'object:accepted' ? text(value.item) : '' });
  } else if (name === 'object:rejected') {
    scene.mistakes++;
    addEntry(state, scene, time, name, { id: text(value.id), item: text(value.item), text: text(value.hint) });
  } else if (name === 'hint:shown') {
    const kind = text(value.kind);
    // A rejection's hint comes with its object:rejected, which already counted it as a mistake.
    if (kind === 'rejected') return;
    if (kind === 'clue') scene.clues++;
    else scene.hints++;
    addEntry(state, scene, time, name, { id: text(value.id), text: text(value.text), kind });
  } else if (name === 'game:ended') {
    scene.result = text(value.result);
    scene.end = time;
    state.ended = true;
  }
}

/**
 * Reads the report, with a scene in progress timed up to `time`.
 * @param {ReportState} state  Not changed.
 * @param {number} time  Now, in milliseconds, from the same clock as the events.
 * @returns {Report}
 */
export function summarize(state, time) {
  const scenes = state.scenes.map((scene, index) => ({
    number: index + 1,
    id: scene.id,
    result: scene.result,
    seconds: toSeconds((scene.end ?? time) - scene.start),
    stepsDone: scene.stepsDone,
    mistakes: scene.mistakes,
    hints: scene.hints,
    clues: scene.clues,
    walking: { ...scene.walking },
  }));
  const sum = (read) => scenes.reduce((total, scene) => total + read(scene), 0);
  const walking = noWalking();
  for (const key of Object.keys(walking)) walking[key] = sum((scene) => scene.walking[key]);
  return {
    totals: {
      seconds: roundTenth(sum((scene) => scene.seconds)),
      stepsDone: sum((scene) => scene.stepsDone),
      mistakes: sum((scene) => scene.mistakes),
      hints: sum((scene) => scene.hints),
      clues: sum((scene) => scene.clues),
      walking,
    },
    scenes,
    timeline: state.timeline.map((entry) => ({ ...entry })),
  };
}

/**
 * Records the report's events from a bus, stamping each with `now()`.
 * @param {{ events: import('./bus.js').Events, now: () => number }} options
 *   `now` returns the time in milliseconds, such as performance.now().
 * @returns {{ stop: () => void, getReport: () => Report }}
 */
export function trackReport({ events, now } = /** @type {any} */ ({})) {
  if (!events || typeof events.on !== 'function') {
    throw new TypeError(`trackReport({ events, now }): events is ${describeValue(events)}, not an events bus. Pass the bus that createEvents() returns.`);
  }
  if (typeof now !== 'function') {
    throw new TypeError(`trackReport({ events, now }): now is ${describeValue(now)}, not a function. Pass a clock in milliseconds, such as () => performance.now().`);
  }
  const state = createReportState();
  const removers = REPORT_EVENTS.map((name) => events.on(name, (detail) => recordEvent(state, name, detail, now())));
  return {
    stop() {
      for (const remove of removers.splice(0)) remove();
    },
    getReport: () => summarize(state, now()),
  };
}

/** The columns of the CSV's scenes table. */
export const SCENE_COLUMNS = ['number', 'scene', 'result', 'seconds', 'steps_done', 'mistakes', 'hints', 'clues',
  'walking_steps', 'walking_sensor', 'walking_button', 'walking_keys'];

/** The columns of the CSV's timeline table. */
export const TIMELINE_COLUMNS = ['scene_number', 'scene', 'seconds', 'event', 'kind', 'id', 'item', 'text'];

/**
 * The report as JSON, for the download.
 * @param {Report} report  From summarize().
 * @param {string} generatedAt  When it was made, such as new Date().toISOString().
 * @returns {string}
 */
export function reportToJson(report, generatedAt) {
  return `${JSON.stringify({ generatedAt, ...report }, null, 2)}\n`;
}

/**
 * One CSV field. Text a spreadsheet could run as a formula gets a ' in
 * front, and a field with a comma, quote or line break is quoted.
 * @param {string | number} value
 * @returns {string}
 */
export function csvField(value) {
  if (typeof value === 'number') return String(value);
  let field = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(field)) field = `'${field}`;
  if (/[",\r\n]/.test(field)) field = `"${field.replace(/"/g, '""')}"`;
  return field;
}

const csvRow = (values) => values.map(csvField).join(',');

const walkingCells = (walking) => [walking.total, walking.sensor, walking.button, walking.keys];

/**
 * The report as CSV, for the download: the scenes table with a total row,
 * an empty line, and the timeline table. Lines end with CRLF, as RFC 4180 says.
 * @param {Report} report  From summarize().
 * @returns {string}
 */
export function reportToCsv(report) {
  const { totals, scenes, timeline } = report;
  const lines = [
    csvRow(SCENE_COLUMNS),
    ...scenes.map((scene) => csvRow([scene.number, scene.id, scene.result, scene.seconds, scene.stepsDone,
      scene.mistakes, scene.hints, scene.clues, ...walkingCells(scene.walking)])),
    csvRow(['total', '', '', totals.seconds, totals.stepsDone, totals.mistakes, totals.hints, totals.clues, ...walkingCells(totals.walking)]),
    '',
    csvRow(TIMELINE_COLUMNS),
    ...timeline.map((entry) => csvRow([entry.sceneNumber, entry.scene, entry.seconds, entry.event, entry.kind, entry.id, entry.item, entry.text])),
  ];
  return `${lines.join('\r\n')}\r\n`;
}
