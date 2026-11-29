import { pinch } from '../hand/core.js';
import { Vector3 } from 'three';

// Fine: a property, a string and this comment that mention window.
export const label = { name: 'window' };
export const width = (options) => options.window;

export function countSteps(samples) {
  const started = Date.now();
  const precise = performance.now();
  const today = new Date();
  return { steps: samples.length, started, precise, today, height: window.innerHeight, pinch, Vector3 };
}
