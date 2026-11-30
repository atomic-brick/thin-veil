// Builds each of the SDK's screens as a dialog. The screens only build
// elements and call the functions they're given; ui.js opens and closes them.

import {
  SETTING_LABELS, PRIVACY_MESSAGE, MOTION_MESSAGE, UPRIGHT_MESSAGE, SCENE_HEADINGS, resultTitle, sceneRows, timelineRows,
} from '../core.js';
import { el, button, actions, screen } from './dom.js';

/** The end screen's timeline table: its column headings. */
const TIMELINE_HEADINGS = ['Scene', 'Time', 'What happened'];

/**
 * The settings toggles: a checkbox inside each label, so the whole row is the target.
 * @param {import('../core.js').Settings} settings
 * @param {string[]} names  The settings to show, in order.
 * @param {(name: string, value: boolean) => void} onChange
 * @param {Record<string, string>} [labels]  Each setting's text. Default: the built-in settings' labels.
 * @returns {{ node: HTMLElement, sync: () => void }}  sync() updates the checkboxes from the settings.
 */
export function settingsFieldset(settings, names, onChange, labels = SETTING_LABELS) {
  const inputs = new Map();
  const toggles = names.map((name) => {
    const input = /** @type {HTMLInputElement} */ (el('input', { attrs: { type: 'checkbox' } }));
    input.checked = settings[name];
    input.addEventListener('change', () => onChange(name, input.checked));
    inputs.set(name, input);
    return el('label', { className: 'tv-ui-toggle' }, [input, el('span', { text: labels[name] })]);
  });
  const node = el('fieldset', { className: 'tv-ui-settings' }, [el('legend', { text: 'Settings' }), ...toggles]);
  return {
    node,
    sync() {
      for (const [name, input] of inputs) input.checked = settings[name];
    },
  };
}

/**
 * The start screen: the title, the content notice, the privacy message, the settings and Start.
 * @param {{ title: string, contentNotice: string, settings: HTMLElement, onStart: () => void }} options
 * @returns {HTMLDialogElement}
 */
export function startScreen({ title, contentNotice, settings, onStart }) {
  return screen('tv-ui-start', title, [
    { text: contentNotice, className: 'tv-ui-notice' },
    { text: PRIVACY_MESSAGE, className: 'tv-ui-muted' },
  ], [settings, actions([button('Start', onStart, { primary: true })])]);
}

/**
 * The settings screen during play, with Recalibrate when there's a calibrate function.
 * @param {{ settings: HTMLElement, onRecalibrate: (() => void) | null, onClose: () => void }} options
 * @returns {HTMLDialogElement}
 */
export function settingsScreen({ settings, onRecalibrate, onClose }) {
  const buttons = [button('Close', onClose, { primary: true })];
  if (onRecalibrate) buttons.unshift(button('Recalibrate', onRecalibrate));
  return screen('tv-ui-settings-screen', 'Settings', [], [settings, actions(buttons)]);
}

/** The text of each permission screen. */
const PERMISSIONS = {
  motion: { title: 'Motion sensors', text: MOTION_MESSAGE },
  camera: { title: 'Camera', text: PRIVACY_MESSAGE },
};

/**
 * A permission screen: why it's needed, Allow, and Not now.
 * @param {{ kind: 'motion' | 'camera', onAllow: () => void, onDecline: () => void }} options
 * @returns {HTMLDialogElement}
 */
export function permissionScreen({ kind, onAllow, onDecline }) {
  const { title, text } = PERMISSIONS[kind];
  return screen(`tv-ui-permission tv-ui-permission-${kind}`, title, [{ text }], [
    actions([button('Allow', onAllow, { primary: true }), button('Not now', onDecline)]),
  ]);
}

/**
 * The calibration prompt.
 * @param {{ text: string, onCalibrate: () => void }} options
 * @returns {HTMLDialogElement}
 */
export function calibrationScreen({ text, onCalibrate }) {
  return screen('tv-ui-calibration', 'Calibrate', [{ text }], [
    actions([button('Calibrate', onCalibrate, { primary: true })]),
  ]);
}

/**
 * The scenario menu: one button per scenario.
 * @param {{ scenarios: Array<{ id: string, title: string }>, onPick: (id: string) => void }} options
 * @returns {HTMLDialogElement}
 */
export function menuScreen({ scenarios, onPick }) {
  const items = scenarios.map(({ id, title }) => el('li', {}, [button(title, () => onPick(id))]));
  return screen('tv-ui-menu-screen', 'Choose a scenario', [], [el('ul', { className: 'tv-ui-menu' }, items)]);
}

/** A table of text, with a caption and column headings. */
function table(caption, headings, rows) {
  const head = el('thead', {}, [el('tr', {}, headings.map((text) => el('th', { text, attrs: { scope: 'col' } })))]);
  const body = el('tbody', {}, rows.map((cells) => el('tr', {}, cells.map((text) => el('td', { text })))));
  return el('div', { className: 'tv-ui-table-wrap' }, [
    el('table', { className: 'tv-ui-table' }, [el('caption', { text: caption }), head, body]),
  ]);
}

/**
 * The end screen: the result, the session report with its downloads, and what's next.
 * @param {{
 *   result: string,
 *   title?: string,
 *   text?: string,
 *   report: { totals: object, scenes: object[], timeline: object[] } | null,
 *   downloads: Array<{ text: string, url: string, filename: string }>,
 *   next: { text: string, onClick: () => void },
 * }} options  `title` and `text` are the ending's words, and the result's own title shows without them. `report` is what the session report's getReport() returns, or null without a report.
 * @returns {HTMLDialogElement}
 */
export function endScreen({ result, title = '', text = '', report, downloads, next }) {
  const children = [];
  if (report) {
    children.push(table('Your session', SCENE_HEADINGS, sceneRows(report)));
    const rows = timelineRows(report);
    if (rows.length > 0) {
      children.push(el('details', {}, [el('summary', { text: 'Timeline' }), table('What happened, in order', TIMELINE_HEADINGS, rows)]));
    }
  }
  const links = downloads.map(({ text, url, filename }) => el('a', {
    className: 'tv-ui-button',
    text,
    attrs: { href: url, download: filename },
  }));
  children.push(actions([...links, button(next.text, next.onClick, { primary: true })]));
  return screen('tv-ui-end', title || resultTitle(result), [{ text }], children);
}

/**
 * The error screen: what went wrong, and Reload.
 * @param {{ message: string, onReload: () => void }} options
 * @returns {HTMLDialogElement}
 */
export function errorScreen({ message, onReload }) {
  return screen('tv-ui-error', 'Something went wrong', [{ text: message }], [
    actions([button('Reload', onReload, { primary: true })]),
  ]);
}

/**
 * The upright message, for phones in landscape. It has no buttons: it
 * closes when the phone is upright again.
 * @returns {HTMLDialogElement}
 */
export function uprightScreen() {
  return screen('tv-ui-upright', UPRIGHT_MESSAGE, [{ text: 'This app works with your phone held upright.' }]);
}
