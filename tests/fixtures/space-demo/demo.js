// The space demo: a test page for sdk/space with fake orientation,
// movement, hand and events, so the space can be tried before the other
// components exist. With ?auto, it runs a scripted check and writes the
// result into #result, for a headless browser (see headless.mjs).

import { createSpace } from '../../../sdk/space/index.js';
import { axisAngle, multiply } from '../../../sdk/space/core/math.js';
import { scene } from './scene.js';

const $ = (selector) => document.querySelector(selector);
const auto = new URLSearchParams(window.location.search).has('auto');
const view = $('#view');

// Events: the shared contract's bus, logging every event.
const seen = [];
function createEvents() {
  const listeners = new Map();
  return {
    on(name, fn) {
      if (!listeners.has(name)) listeners.set(name, new Set());
      listeners.get(name).add(fn);
      return () => listeners.get(name)?.delete(fn);
    },
    off(name, fn) {
      listeners.get(name)?.delete(fn);
    },
    emit(name, detail = {}) {
      seen.push({ name, detail });
      const item = document.createElement('li');
      item.textContent = `${name} ${JSON.stringify(detail)}`;
      $('#log').prepend(item);
      while ($('#log').children.length > 40) $('#log').lastElementChild.remove();
      for (const fn of [...(listeners.get(name) ?? [])]) if (listeners.get(name).has(fn)) fn(detail);
    },
  };
}
const events = createEvents();
const settings = { calm: false, reduceMotion: false, seated: false, captions: true, sound: true };

// Orientation: drag to look, or the arrow keys, as the seated controls do.
const look = { yaw: 0, pitch: 0 };
const clampPitch = () => {
  look.pitch = Math.max(-1.48, Math.min(1.48, look.pitch));
};
const orientation = {
  getRotation: () => multiply(axisAngle([0, 1, 0], look.yaw), axisAngle([1, 0, 0], look.pitch)),
  getHeading: () => look.yaw,
};

// Movement: W A S D at 1.2 m/s, relative to the heading.
const position = { x: 0, z: 0 };
const movement = { getPosition: () => ({ x: position.x, z: position.z }) };

// Hand: off unless "hand point follows the mouse" is on. Moving the mouse sideways turns the wrist.
const handState = { visible: false, pinch: 0, point: { x: 0.5, y: 0.5 }, wristTurn: 0 };
const hand = {
  getState: () => ({ visible: handState.visible, pinch: handState.pinch, point: { ...handState.point }, wristTurn: handState.wristTurn }),
};

const space = createSpace({ scene, events, settings, container: view, orientation, movement, hand });
const gesture = (name) => events.emit(`hand:${name}`, {});

// Drag to look, and a tap or a long press on the view.
let press = null;
view.addEventListener('pointerdown', (event) => {
  press = { x: event.clientX, y: event.clientY, dragging: false, held: false };
  press.timer = setTimeout(() => {
    if (press && !press.dragging) {
      press.held = true;
      handState.pinch = 1;
      gesture('held');
    }
  }, 400);
});
window.addEventListener('pointermove', (event) => {
  const rect = view.getBoundingClientRect();
  if ($('#hand-mode').checked) {
    handState.point = { x: (event.clientX - rect.left) / rect.width, y: (event.clientY - rect.top) / rect.height };
    handState.wristTurn = handState.point.x * Math.PI;
  }
  if (!press || press.held || $('#hand-mode').checked) return;
  const dx = event.clientX - press.x;
  const dy = event.clientY - press.y;
  if (!press.dragging && Math.hypot(dx, dy) < 8) return;
  press.dragging = true;
  look.yaw += dx * 0.005;
  look.pitch += dy * 0.005;
  clampPitch();
  press.x = event.clientX;
  press.y = event.clientY;
});
window.addEventListener('pointerup', () => {
  if (!press) return;
  clearTimeout(press.timer);
  if (!press.dragging && !press.held) gesture('tapped');
  handState.pinch = 0;
  press = null;
});

const keys = new Set();
const KEY_GESTURES = { KeyT: 'tapped', KeyU: 'used', KeyR: 'released', KeyL: 'lost' };
window.addEventListener('keydown', (event) => {
  if (event.repeat || event.target instanceof HTMLSelectElement) return;
  if (KEY_GESTURES[event.code]) gesture(KEY_GESTURES[event.code]);
  if (event.code === 'KeyH') {
    handState.pinch = 1;
    gesture('held');
  }
  keys.add(event.code);
});
window.addEventListener('keyup', (event) => {
  if (event.code === 'KeyH') handState.pinch = 0;
  keys.delete(event.code);
});
window.addEventListener('blur', () => keys.clear());

let last = performance.now();
function tick(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  const turn = Math.PI / 2 * dt;
  if (keys.has('ArrowLeft')) look.yaw += turn;
  if (keys.has('ArrowRight')) look.yaw -= turn;
  if (keys.has('ArrowUp')) look.pitch += turn;
  if (keys.has('ArrowDown')) look.pitch -= turn;
  clampPitch();
  const forward = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0);
  const right = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
  const length = Math.hypot(forward, right) || 1;
  const step = (1.2 * dt) / length;
  position.x += (-Math.sin(look.yaw) * forward + Math.cos(look.yaw) * right) * step;
  position.z += (-Math.cos(look.yaw) * forward - Math.sin(look.yaw) * right) * step;
  const area = space.getBounds();
  if (area) {
    position.x = Math.max(area.minX + 0.3, Math.min(area.maxX - 0.3, position.x));
    position.z = Math.max(area.minZ + 0.3, Math.min(area.maxZ - 0.3, position.z));
  }
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);

// Controls
for (const button of document.querySelectorAll('[data-gesture]')) {
  button.addEventListener('click', () => gesture(button.dataset.gesture));
}
$('#hand-mode').addEventListener('change', (event) => {
  handState.visible = event.target.checked;
});
$('#reduce-motion').addEventListener('change', (event) => {
  settings.reduceMotion = event.target.checked;
  events.emit('ui:setting-changed', { name: 'reduceMotion', value: settings.reduceMotion });
});
for (const entry of scene.scenes) {
  const option = document.createElement('option');
  option.value = entry.id;
  option.textContent = entry.title;
  $('#scene-picker').append(option);
}

const showError = (error) => {
  $('#hint').textContent = error instanceof Error ? error.message : String(error);
};
$('#start').addEventListener('click', () => {
  $('#start').disabled = true;
  space.start($('#scene-picker').value).catch(showError);
});

// The scripted check
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const report = { ok: true, checks: [] };
const check = (name, pass, details) => {
  report.checks.push(details === undefined ? { name, pass: Boolean(pass) } : { name, pass: Boolean(pass), details });
  if (!pass) report.ok = false;
};

async function runAuto() {
  await space.start();
  check('start() shows the first scene', space.getSceneId() === 'study', space.getSceneId());
  check('the walking area is the room\'s floor', JSON.stringify(space.getBounds()) === JSON.stringify({ minX: -2, maxX: 2, minZ: -2, maxZ: 2 }), space.getBounds());
  const canvas = view.querySelector('canvas');
  check('the canvas fills the container', canvas && canvas.width > 0 && Math.abs(canvas.clientWidth - view.clientWidth) <= 1, canvas && `${canvas.width}x${canvas.height}`);
  check('the canvas has a label', canvas?.getAttribute('aria-label') === 'Space demo: The study', canvas?.getAttribute('aria-label'));
  look.yaw = Math.PI / 4;
  await wait(200);

  const broken = createSpace({ scene: { scenes: [{ id: 'Bad', room: {} }] }, events: createEvents(), container: document.createElement('div') });
  const problem = await broken.start().then(() => null, (error) => error);
  check('a broken scene rejects start() with every problem', problem?.problems?.length === 3 && /scene\.js has 3 problems/.test(problem.message), problem?.message);
  check('a broken scene draws nothing', !document.querySelector('canvas + canvas'));
}

async function runAll() {
  try {
    await runAuto();
  } catch (error) {
    check('the scripted check ran without errors', false, error instanceof Error ? `${error.message}\n${error.stack}` : String(error));
  }
  check('nothing was logged as an error', !window.spaceDemoErrors?.length, window.spaceDemoErrors);
  $('#result').textContent = JSON.stringify({ ...report, events: seen.map(({ name, detail }) => `${name} ${JSON.stringify(detail)}`) }, null, 2);
  document.title = report.ok ? 'PASS' : 'FAIL';
}

if (auto) {
  window.spaceDemoErrors = [];
  window.addEventListener('error', (event) => window.spaceDemoErrors.push(String(event.message)));
  window.addEventListener('unhandledrejection', (event) => window.spaceDemoErrors.push(String(event.reason)));
  runAll();
}
