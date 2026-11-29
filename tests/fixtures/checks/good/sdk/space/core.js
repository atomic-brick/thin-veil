import { clamp } from '../shared/math.js';

// Pure: time comes in as an argument. options.window is a property, not the global.
export function place(x, now, options = { window: 2 }) {
  return clamp(x + now, 0, options.window);
}
