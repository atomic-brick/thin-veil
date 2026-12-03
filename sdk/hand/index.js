// The hand component's public API: hand input from the camera, as gestures on
// the event bus and a state the space reads every frame. Other components and
// sdk/index.js import only this file. MediaPipe loads only when start() runs.

export { createHand } from './web.js';
export { createPointerHand, PRESS_HOLD_MS, PRESS_DRAG_PX } from './pointer.js';
export { shouldStartHand } from './core.js';
export { createHaptics, canVibrate } from './haptics.js';
export { createCoachOverlay } from './coach.js';
export {
  PINCH_CLOSE, PINCH_OPEN, HOLD_MS, TAP_MOVE_PX, USE_TURN_RAD, LOST_MS, LOW_LIGHT_MS, LOW_LIGHT_TEXT,
} from './core.js';
