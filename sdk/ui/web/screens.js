// Builds each of the SDK's screens as a dialog. The screens only build
// elements and call the functions they're given; ui.js opens and closes them.

import { SETTING_LABELS, PRIVACY_MESSAGE, MOTION_MESSAGE } from '../core.js';
import { el, button, actions, screen } from './dom.js';

/**
 * The settings toggles: a checkbox inside each label, so the whole row is the target.
 * @param {import('../core.js').Settings} settings
 * @param {string[]} names  The settings to show, in order.
 * @param {(name: string, value: boolean) => void} onChange
 * @returns {{ node: HTMLElement, sync: () => void }}  sync() updates the checkboxes from the settings.
 */
export function settingsFieldset(settings, names, onChange) {
  const inputs = new Map();
  const toggles = names.map((name) => {
    const input = /** @type {HTMLInputElement} */ (el('input', { attrs: { type: 'checkbox' } }));
    input.checked = settings[name];
    input.addEventListener('change', () => onChange(name, input.checked));
    inputs.set(name, input);
    return el('label', { className: 'tv-ui-toggle' }, [input, el('span', { text: SETTING_LABELS[name] })]);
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
