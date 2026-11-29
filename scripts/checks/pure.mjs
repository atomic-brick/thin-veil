// Pure files. Every core.js, every file in a core/ folder, every file in
// sdk/shared/ and each app's scene.js must run in Node: no browser APIs, no
// clock reads, and imports only from pure files in the same component or in
// sdk/shared/.

import { lexJs, jsImports, isGlobalReference } from './js.mjs';
import { resolveRef, ourFiles, isJs } from './project.mjs';

/** Browser globals that pure files must not use. */
export const BROWSER_GLOBALS = new Set([
  // window, document and navigator
  'window', 'document', 'navigator', 'location', 'history', 'localStorage', 'sessionStorage', 'indexedDB',
  'requestAnimationFrame', 'cancelAnimationFrame', 'requestIdleCallback', 'matchMedia', 'getComputedStyle',
  'alert', 'confirm', 'prompt',
  // DOM
  'Element', 'HTMLElement', 'HTMLCanvasElement', 'HTMLVideoElement', 'HTMLImageElement', 'HTMLAudioElement',
  'Image', 'Audio', 'DOMParser', 'MutationObserver', 'ResizeObserver', 'IntersectionObserver',
  // WebGL
  'OffscreenCanvas', 'WebGLRenderingContext', 'WebGL2RenderingContext',
  // Camera, sound and sensors
  'MediaStream', 'MediaStreamTrack', 'ImageCapture', 'AudioContext', 'webkitAudioContext',
  'DeviceOrientationEvent', 'DeviceMotionEvent', 'Accelerometer', 'Gyroscope', 'Magnetometer',
  'AbsoluteOrientationSensor', 'RelativeOrientationSensor', 'LinearAccelerationSensor', 'GravitySensor',
  // Network
  'fetch', 'XMLHttpRequest', 'WebSocket',
]);

/**
 * True for files that must stay pure.
 * @param {string} rel  Project-relative path.
 */
export function isPureFile(rel) {
  if (!isJs(rel)) return false;
  if (/^apps\/[^/]+\/scene\.js$/.test(rel)) return true;
  if (!rel.startsWith('sdk/')) return false;
  if (rel.startsWith('sdk/shared/')) return true;
  const parts = rel.split('/');
  return parts[parts.length - 1] === 'core.js' || parts.slice(0, -1).includes('core');
}

/**
 * The component a file belongs to, such as sdk/steps, sdk/addons/timer or apps/escape-room.
 * @param {string} rel
 */
export function componentOf(rel) {
  const parts = rel.split('/');
  if (parts[0] === 'sdk' && parts[1] === 'addons') return parts.slice(0, 3).join('/');
  return parts.slice(0, 2).join('/');
}

/**
 * Checks one pure file.
 * @param {string} file  Project-relative path.
 * @param {string} source
 * @returns {import('./project.mjs').Problem[]}
 */
export function checkPureSource(file, source) {
  const problems = [];
  const report = (line, message) => problems.push({ file, line, message });
  const { tokens, error } = lexJs(source);
  if (error) {
    report(error.line, `The check couldn't read this file: ${error.message}.`);
    return problems;
  }
  const valueAt = (k) => tokens[k]?.value;
  tokens.forEach((token, k) => {
    if (token.type !== 'name' || !isGlobalReference(tokens, k)) return;
    if (BROWSER_GLOBALS.has(token.value)) {
      report(token.line, `Uses ${token.value}, a browser API. Pure files must also run in Node, so move this code into a browser file (web.js) and pass the result in.`);
    } else if (token.value === 'Date' && valueAt(k + 1) === '.' && valueAt(k + 2) === 'now') {
      report(token.line, 'Reads the clock with Date.now(). Pure code takes time from its input, such as a sample\'s timestamp, so tests replay exactly. Pass the time in instead.');
    } else if (token.value === 'performance') {
      report(token.line, 'Uses performance, which reads the clock. Pure code takes time from its input, such as a sample\'s timestamp, so tests replay exactly. Pass the time in instead.');
    } else if (token.value === 'new' && valueAt(k + 1) === 'Date' && valueAt(k + 2) === '(' && valueAt(k + 3) === ')') {
      report(token.line, 'Reads the clock with new Date(). Pure code takes time from its input, such as a sample\'s timestamp, so tests replay exactly. Pass the time in instead.');
    }
  });
  const component = componentOf(file);
  for (const { specifier, line } of jsImports(tokens)) {
    const relative = specifier.startsWith('./') || specifier.startsWith('../');
    const target = relative ? resolveRef(file, specifier)?.path : null;
    const allowed = target && isPureFile(target) && (componentOf(target) === component || target.startsWith('sdk/shared/'));
    if (!allowed) {
      report(line, `Imports "${specifier}". Pure files may import only pure files from their own component (${component}) and from sdk/shared/, so they keep running in Node.`);
    }
  }
  return problems;
}

/**
 * Runs the pure-file check.
 * @param {import('./project.mjs').Project} project
 */
export function checkPure(project) {
  const files = ourFiles(project, isPureFile);
  const problems = files.flatMap((file) => checkPureSource(file, project.read(file)));
  return { problems, summary: `${files.length} ${files.length === 1 ? 'file' : 'files'}` };
}
