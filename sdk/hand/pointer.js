// Touch and mouse as hand gestures: a press on the space becomes hand:tapped,
// hand:held or hand:released, the same events the camera hand sends, so a
// player without the camera can do everything. It always works, with hand
// tracking on or off. Browser code, kept thin: it only reads pointer events
// and listens on the element and the window it is given.

/** A press shorter than this is a tap, and one kept this long is a hold, in milliseconds. */
export const PRESS_HOLD_MS = 400;

/** A press that moves this far, in CSS pixels, is a drag to look, not a tap or a hold. */
export const PRESS_DRAG_PX = 8;

const clamp01 = (value) => Math.min(1, Math.max(0, value));

/**
 * @typedef {object} PointerHandOptions
 * @property {HTMLElement} element  The space's element. A press starts here.
 * @property {(name: string, detail: object) => void} emit  Reports the gestures, such as events.emit.
 * @property {() => string | null} [getTarget]  The object under the center, such as space.getTarget. It decides whether a hold lets go.
 * @property {() => string | null} [getHeld]  The held object, such as space.getHeld.
 * @property {Window} [win]  Where moves and lifts are heard. Default: the window.
 */

/**
 * Turns presses on the element into hand gestures.
 *
 * - A press that lifts within 400 ms without moving 8 px is hand:tapped.
 * - A press kept 400 ms is hand:held, which picks up, swaps or offers the held object.
 * - A press kept 400 ms on nothing, while holding an object, is hand:released: let go.
 * - A press that moves 8 px is a drag to look. It sends nothing.
 *
 * Lifting after a hold sends nothing: the space ends the hold by itself.
 * Each event has { point }, where the press was, from 0 to 1 across and down the element.
 * @param {PointerHandOptions} options
 * @returns {{ getState: () => { visible: boolean, pinch: number, point: { x: number, y: number }, wristTurn: number }, stop: () => void }}
 */
export function createPointerHand(options) {
  const { element, emit, getTarget = () => null, getHeld = () => null } = options ?? /** @type {any} */ ({});
  if (!element || typeof element.addEventListener !== 'function') {
    throw new TypeError('createPointerHand({ element }): element must be the space\'s element, such as the host div.');
  }
  if (typeof emit !== 'function') {
    throw new TypeError('createPointerHand({ emit }): emit must be a function, such as events.emit, so presses can be reported as gestures.');
  }
  const win = options.win ?? window;

  let press = null;
  let pinch = 0;

  const pointOf = (event) => {
    const rect = element.getBoundingClientRect();
    return {
      x: clamp01((event.clientX - rect.left) / (rect.width || 1)),
      y: clamp01((event.clientY - rect.top) / (rect.height || 1)),
    };
  };

  /** What a press kept long enough does: let go of the held object on nothing, or hold. */
  const holdGesture = (point) => {
    if (getHeld() !== null && getTarget() === null) {
      emit('hand:released', { point });
      return false;
    }
    emit('hand:held', { point });
    return true;
  };

  const end = (event) => {
    if (!press || event.pointerId !== press.id) return null;
    const ended = press;
    clearTimeout(ended.timer);
    press = null;
    pinch = 0;
    return ended;
  };
  const onDown = (event) => {
    if (press || event.isPrimary === false) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const started = {
      id: event.pointerId, x: event.clientX, y: event.clientY, at: event.timeStamp, point: pointOf(event), moved: false, held: false, timer: 0,
    };
    started.timer = setTimeout(() => {
      if (press !== started || started.moved) return;
      started.held = true;
      if (holdGesture(started.point)) pinch = 1;
    }, PRESS_HOLD_MS);
    press = started;
  };
  const onMove = (event) => {
    if (!press || event.pointerId !== press.id || press.moved) return;
    if (Math.hypot(event.clientX - press.x, event.clientY - press.y) < PRESS_DRAG_PX) return;
    press.moved = true;
    clearTimeout(press.timer);
  };
  const onUp = (event) => {
    const ended = end(event);
    if (!ended || ended.moved || ended.held) return;
    // How long the press lasted comes from the events' own times, not from
    // when the page got round to them, so a slow frame can't turn a tap into
    // a hold, or a long press into a tap.
    if (event.timeStamp - ended.at < PRESS_HOLD_MS) emit('hand:tapped', { point: ended.point });
    else holdGesture(ended.point);
  };
  const onCancel = (event) => {
    end(event);
  };

  element.addEventListener('pointerdown', onDown);
  win.addEventListener('pointermove', onMove);
  win.addEventListener('pointerup', onUp);
  win.addEventListener('pointercancel', onCancel);
  return {
    getState: () => ({ visible: false, pinch, point: { x: 0.5, y: 0.5 }, wristTurn: 0 }),
    stop() {
      if (press) clearTimeout(press.timer);
      press = null;
      pinch = 0;
      element.removeEventListener('pointerdown', onDown);
      win.removeEventListener('pointermove', onMove);
      win.removeEventListener('pointerup', onUp);
      win.removeEventListener('pointercancel', onCancel);
    },
  };
}
