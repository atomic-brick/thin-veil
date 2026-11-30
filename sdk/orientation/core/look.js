// Seated look: dragging and the arrow keys turn the view, and the look mode
// decides what drives it. Pure: the browser code passes in pointer
// positions, key presses and elapsed time.

import { clamp, wrapAngle, multiply, rotationX, rotationY, toRadians } from './math.js';

/** A drag starts only after the pointer moves this far, in CSS pixels, so taps stay taps. */
export const DRAG_THRESHOLD_PX = 8;

/** How far a drag turns the view, in radians per CSS pixel. */
export const RADIANS_PER_PX = 0.005;

/** How fast a held arrow key turns or tilts the view, in radians per second (90°). */
export const KEY_SPEED = Math.PI / 2;

/** The furthest the seated view tilts up or down, in radians (85°). */
export const MAX_PITCH = toRadians(85);

/** The longest step the arrow keys take at once, in milliseconds, so a stalled frame doesn't jump. */
export const MAX_KEY_STEP_MS = 100;

/** Keys that move the seated view. */
const TURN_KEYS = new Set(['ArrowLeft', 'ArrowRight']);
const TILT_KEYS = new Set(['ArrowUp', 'ArrowDown']);

/** Input types that don't use the arrow keys themselves. */
const INPUTS_WITHOUT_ARROWS = new Set(['button', 'submit', 'reset', 'checkbox', 'image', 'file', 'color']);

/** ARIA roles whose controls move with the arrow keys. */
const ROLES_WITH_ARROWS = new Set([
  'slider', 'spinbutton', 'textbox', 'searchbox', 'combobox', 'listbox', 'option', 'menu', 'menubar',
  'menuitem', 'menuitemcheckbox', 'menuitemradio', 'radiogroup', 'radio', 'tablist', 'tab', 'tree',
  'treeitem', 'treegrid', 'grid', 'gridcell', 'scrollbar', 'toolbar',
]);

/**
 * What drives the view:
 * - 'sensors': the phone. Dragging and the arrow keys do nothing.
 * - 'sensors+seated': the phone, plus a turn from dragging and the Left and Right arrows.
 * - 'seated': dragging and all four arrows turn and tilt the view.
 * @typedef {'sensors' | 'sensors+seated' | 'seated'} LookMode
 */

/**
 * @typedef {object} Drag
 * @property {number} startX
 * @property {number} startY
 * @property {number} lastX
 * @property {number} lastY
 * @property {boolean} active  False until the pointer has moved DRAG_THRESHOLD_PX.
 */

/**
 * @typedef {object} Look
 * @property {number} yaw  Radians. Positive is turned left.
 * @property {number} pitch  Radians. Positive looks up. Used only in 'seated' mode.
 * @property {Drag | null} drag
 */

/**
 * A key press, as the browser code describes it.
 * @typedef {object} KeyPress
 * @property {string} key  KeyboardEvent.key, such as 'ArrowLeft'.
 * @property {boolean} [altKey]
 * @property {boolean} [ctrlKey]
 * @property {boolean} [metaKey]
 * @property {{ tagName?: string, type?: string, role?: string | null, isContentEditable?: boolean } | null} [target]
 *   The focused element: its tag name, its type attribute, its role attribute and whether it's editable.
 */

/**
 * Picks the look mode.
 * @param {'waiting' | 'available' | 'missing'} sensorStatus
 * @param {boolean} seated  Whether the player chose seated play.
 * @returns {LookMode}
 */
export function lookMode(sensorStatus, seated) {
  if (sensorStatus !== 'available') return 'seated';
  return seated ? 'sensors+seated' : 'sensors';
}

/**
 * A seated view looking forward, with no drag.
 * @returns {Look}
 */
export function createLook() {
  return { yaw: 0, pitch: 0, drag: null };
}

/**
 * Makes the current seated view forward and level, as calibration does.
 * @param {Look} look
 * @returns {Look}
 */
export function recenterLook(look) {
  return { ...look, yaw: 0, pitch: 0 };
}

/** Turns and tilts the seated view, with the tilt limited and the tilt used only in 'seated' mode. */
function turn(look, mode, yawBy, pitchBy) {
  if (mode === 'sensors') return look;
  const pitch = mode === 'seated' ? clamp(look.pitch + pitchBy, -MAX_PITCH, MAX_PITCH) : look.pitch;
  return { ...look, yaw: wrapAngle(look.yaw + yawBy), pitch };
}

/**
 * A pointer went down. In 'sensors' mode there's nothing to drag.
 * @param {Look} look
 * @param {number} x  CSS pixels.
 * @param {number} y  CSS pixels.
 * @param {LookMode} mode
 * @returns {Look}
 */
export function startDrag(look, x, y, mode) {
  if (mode === 'sensors') return look;
  return { ...look, drag: { startX: x, startY: y, lastX: x, lastY: y, active: false } };
}

/**
 * The pointer moved. The drag turns the view only once the pointer has
 * moved DRAG_THRESHOLD_PX from where it went down, and then from that point,
 * so the view doesn't jump. It moves as if grabbing the space: dragging
 * right turns left, and dragging down tilts up.
 * @param {Look} look
 * @param {number} x  CSS pixels.
 * @param {number} y  CSS pixels.
 * @param {LookMode} mode
 * @returns {Look}
 */
export function moveDrag(look, x, y, mode) {
  const drag = look.drag;
  if (!drag) return look;
  if (!drag.active) {
    if (Math.hypot(x - drag.startX, y - drag.startY) < DRAG_THRESHOLD_PX) return look;
    return { ...look, drag: { ...drag, lastX: x, lastY: y, active: true } };
  }
  const turned = turn(look, mode, (x - drag.lastX) * RADIANS_PER_PX, (y - drag.lastY) * RADIANS_PER_PX);
  return { ...turned, drag: { ...drag, lastX: x, lastY: y } };
}

/**
 * The pointer went up, was cancelled or lost.
 * @param {Look} look
 * @returns {Look}
 */
export function endDrag(look) {
  return look.drag ? { ...look, drag: null } : look;
}

/**
 * True when the focused element moves with the arrow keys itself, such as a
 * text field, a select, a slider or a listbox.
 * @param {KeyPress['target']} target
 * @returns {boolean}
 */
export function usesArrowKeys(target) {
  if (!target) return false;
  if (target.isContentEditable) return true;
  const tag = String(target.tagName ?? '').toLowerCase();
  if (tag === 'textarea' || tag === 'select') return true;
  if (tag === 'input') return !INPUTS_WITHOUT_ARROWS.has(String(target.type || 'text').toLowerCase());
  return ROLES_WITH_ARROWS.has(String(target.role ?? '').toLowerCase());
}

/**
 * Decides whether a key press moves the seated view. In 'sensors+seated'
 * mode only Left and Right count, because the phone sets the tilt.
 * @param {KeyPress} press
 * @param {LookMode} mode
 * @returns {boolean}
 */
export function isLookKey(press, mode) {
  if (mode === 'sensors') return false;
  const counts = TURN_KEYS.has(press.key) || (mode === 'seated' && TILT_KEYS.has(press.key));
  if (!counts) return false;
  if (press.altKey || press.ctrlKey || press.metaKey) return false;
  return !usesArrowKeys(press.target ?? null);
}

/**
 * Turns the view for the arrow keys held during `elapsed` milliseconds, at
 * KEY_SPEED, taking at most MAX_KEY_STEP_MS at once.
 * @param {Look} look
 * @param {Iterable<string>} heldKeys  KeyboardEvent.key values.
 * @param {number} elapsed  Milliseconds since the last step.
 * @param {LookMode} mode
 * @returns {Look}
 */
export function holdKeys(look, heldKeys, elapsed, mode) {
  const held = new Set(heldKeys);
  if (held.size === 0 || !(elapsed > 0)) return look;
  const step = KEY_SPEED * (Math.min(elapsed, MAX_KEY_STEP_MS) / 1000);
  const yawBy = (held.has('ArrowLeft') ? step : 0) - (held.has('ArrowRight') ? step : 0);
  const pitchBy = (held.has('ArrowUp') ? step : 0) - (held.has('ArrowDown') ? step : 0);
  return turn(look, mode, yawBy, pitchBy);
}

/**
 * The view rotation for a look mode.
 * - 'seated', or no phone reading yet: rotationY(yaw) × rotationX(pitch).
 * - 'sensors+seated': rotationY(yaw) × the phone's rotation.
 * - 'sensors': the phone's rotation.
 * Dragging and the arrow keys aren't smoothed.
 * @param {LookMode} mode
 * @param {Look} look
 * @param {import('./math.js').Quaternion | null} phone  The calibrated, smoothed phone rotation.
 * @returns {import('./math.js').Quaternion}
 */
export function viewRotation(mode, look, phone) {
  if (mode === 'seated' || !phone) return multiply(rotationY(look.yaw), rotationX(look.pitch));
  if (mode === 'sensors+seated') return multiply(rotationY(look.yaw), phone);
  return phone;
}
