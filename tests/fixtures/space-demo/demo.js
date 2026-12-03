// The space demo: a test page for sdk/space with fake orientation,
// movement, hand and events, so the space can be tried before the other
// components exist. With ?auto, it runs a scripted check and writes the
// result into #result, for a headless browser (see headless.mjs).

import { createSpace } from '../../../sdk/space/index.js';
import { axisAngle, multiply } from '../../../sdk/space/core/math.js';
import { scene } from './scene.js';

const $ = (selector) => document.querySelector(selector);
const query = new URLSearchParams(window.location.search);
const auto = query.has('auto');
/** The scene the scripted check ends on, for screenshots. */
const finalScene = query.get('scene') ?? 'study';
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
// `size` is the hand's size in the camera image, which grows as it comes closer, and `drag` is what a finger dragged on an object, in px.
const handState = { visible: false, pinch: 0, point: { x: 0.5, y: 0.5 }, wristTurn: 0, size: 0.2, drag: null };
const hand = {
  getState: () => ({
    visible: handState.visible, pinch: handState.pinch, point: { ...handState.point }, wristTurn: handState.wristTurn, size: handState.size, drag: handState.drag && { ...handState.drag },
  }),
};

const space = createSpace({ scene, events, settings, container: view, orientation, movement, hand, showMessage: (text) => ($('#hint').textContent = text) });
const gesture = (name, detail = {}) => events.emit(`hand:${name}`, detail);

// The demo's rules, as an app's main.js would write them.
events.on('object:accepted', ({ id }) => {
  if (id === 'chest') {
    space.open('door');
    space.show('prize');
  }
});
events.on('object:completed', ({ id }) => {
  if (id === 'fire') space.hide('fire');
});
events.on('hint:shown', ({ text }) => {
  $('#hint').textContent = text;
});
events.on('sound:played', ({ caption }) => {
  $('#caption').textContent = caption;
});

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

const count = (name, id) => seen.filter((event) => event.name === name && (id === undefined || event.detail.id === id)).length;
const failure = (promise) => promise.then(() => null, (error) => error);

async function checkScenes() {
  check('start() emits scene:loaded for the first scene', count('scene:loaded', 'study') === 1);
  const unknown = await failure(space.loadScene('attic'));
  check('loadScene() with an unknown id names the scenes that exist', /loadScene\("attic"\): there's no scene with that id\. Scenes: "study", "scan"/.test(unknown?.message), unknown?.message);
  const first = space.loadScene('scan');
  const again = space.loadScene('scan');
  const other = await failure(space.loadScene('study'));
  check('loadScene() of the scene that is loading returns the same promise', first === again);
  check('loadScene() of another scene while one loads says so', /scene "scan" is still loading/.test(other?.message), other?.message);
  await first;
  check('loadScene() swaps in the room model and emits scene:loaded', space.getSceneId() === 'scan' && count('scene:loaded', 'scan') === 1);
  check('a room model\'s walking area is its bounds', JSON.stringify(space.getBounds()) === JSON.stringify({ minX: -1.5, maxX: 1.5, minZ: -1.2, maxZ: 1.2 }), space.getBounds());

  const holder = document.createElement('div');
  holder.className = 'view';
  document.body.append(holder);
  const twoScenes = {
    scenes: [
      { id: 'ok', title: 'OK', room: { size: [3, 2.5, 3] } },
      { id: 'broken', title: 'Broken', room: { size: [3, 2.5, 3] }, objects: [{ id: 'ghost', model: 'assets/missing.glb', position: [0, 1, -1] }] },
    ],
  };
  const other2 = createSpace({ scene: twoScenes, events: createEvents(), container: holder });
  await other2.start();
  const broken = await failure(other2.loadScene('broken'));
  check('a model that fails to load names the file, the object and the scene', /"assets\/missing\.glb" for object "ghost" in scene "broken"/.test(broken?.message), broken?.message);
  check('a failed load keeps the current scene', other2.getSceneId() === 'ok');
  other2.stop();
  check('stop() removes the canvas', holder.querySelector('canvas') === null);
  const later = createSpace({ scene: twoScenes, events: createEvents(), container: holder });
  const missing = await failure(later.start('broken'));
  check('start(sceneId) loads that scene first', /object "ghost" in scene "broken"/.test(missing?.message), missing?.message);
  holder.remove();
}

const EYE = 1.5;
const FOV = 70;
const frames = async (n = 3) => {
  for (let k = 0; k < n; k++) await new Promise((done) => requestAnimationFrame(() => done()));
};
/** Turns the fake orientation to look at a point. */
function aimAt([x, y, z]) {
  const dx = x - position.x;
  const dz = z - position.z;
  look.yaw = Math.atan2(-dx, -dz);
  look.pitch = Math.atan2(y - EYE, Math.hypot(dx, dz));
}
/** Where a point shows on the screen, from 0 to 1 across and down, for the current look. */
function screenPoint([x, y, z]) {
  const [cx, cy, cz] = [x - position.x, y - EYE, z - position.z];
  // Undo the yaw, then the pitch.
  const ax = Math.cos(look.yaw) * cx - Math.sin(look.yaw) * cz;
  const az = Math.sin(look.yaw) * cx + Math.cos(look.yaw) * cz;
  const by = Math.cos(look.pitch) * cy + Math.sin(look.pitch) * az;
  const bz = -Math.sin(look.pitch) * cy + Math.cos(look.pitch) * az;
  const tanHalf = Math.tan((FOV * Math.PI) / 360);
  const aspect = view.clientWidth / view.clientHeight;
  return { x: 0.5 + ax / (-bz * tanHalf * aspect) / 2, y: 0.5 - by / (-bz * tanHalf) / 2 };
}
const AIM = {
  dial: [0, 1.45, -1.96],
  key: [1.45, 0.92, -1.6],
  chest: [-0.9, 0.2, -1.5],
  drawer: [1.5, 0.6, -1.36],
  note: [-1.97, 1.5, -0.5],
  door: [0, 1.2, 1.95],
  extinguisher: [1.6, 0.25, 0.8],
  fire: [1.3, 0.25, 1.5],
  bareWall: [-1, 2.2, -2],
  crank: [0.8, 1.45, -1.89],
  slider: [0.35, 0.8, -1.65],
  ball: [-1.2, 0.82, 0.3],
  bin: [-1.6, 0.2, 1.2],
  lever: [-1.2, 1.5, -1.96],
  poster: [1.99, 1.5, -0.6],
  table: [-1.2, 0.5, 0.3],
  candle: [0, 0.86, -1.4],
  can: [1.2, 0.15, 0.8],
  flame: [-1.2, 0.2, 0.9],
};
async function targetAt(point) {
  aimAt(point);
  await frames();
  return space.getTarget();
}

async function checkTargeting() {
  for (const id of ['dial', 'key', 'chest', 'drawer', 'note', 'door']) {
    const found = await targetAt(AIM[id]);
    check(`the center ray targets the ${id}`, found === id, found);
  }
  check('a bare wall is no target', (await targetAt(AIM.bareWall)) === null);
  check('the hidden prize in the chest isn\'t targeted', (await targetAt([-0.9, 0.5, -1.5])) === 'chest');
  aimAt(AIM.dial);
  handState.point = screenPoint(AIM.chest);
  handState.visible = true;
  await frames();
  check('while the camera sees the hand, its point targets what is under it', space.getTarget() === 'chest', { target: space.getTarget(), point: handState.point });
  handState.visible = false;
  await frames();
  check('without the hand, the center targets again', space.getTarget() === 'dial', space.getTarget());
}

const mark = () => seen.length;
/** Events since `start`, leaving out the hand:* events the demo itself sends, unless asked for by name. */
const since = (start, name) => seen.slice(start).filter((event) => (name === undefined ? !event.name.startsWith('hand:') : event.name === name));
const details = (start, name) => since(start, name).map((event) => event.detail);
async function gestureAt(id, name) {
  aimAt(AIM[id]);
  await frames();
  gesture(name);
  await frames(2);
}
/** Turns the fake wrist back and forth for `ms`, as a sweep. */
function sweep(ms) {
  const start = performance.now();
  return new Promise((done) => {
    const timer = setInterval(() => {
      const t = performance.now() - start;
      handState.wristTurn = 0.3 * Math.sin((2 * Math.PI * t) / 800);
      if (t >= ms) {
        clearInterval(timer);
        done();
      }
    }, 30);
  });
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

async function checkGestures() {
  let start = mark();
  await gestureAt('note', 'tapped');
  check('a tap on a clue shows its hint', same(details(start, 'hint:shown'), [{ id: 'note', text: 'The chest takes a brass key.', kind: 'clue' }]), details(start));

  start = mark();
  await gestureAt('drawer', 'tapped');
  check('a tap opens the drawer', same(details(start, 'object:opened'), [{ id: 'drawer' }]), details(start));
  await wait(700);
  check('an open drawer can\'t be targeted', (await targetAt(AIM.drawer)) !== 'drawer');

  start = mark();
  await gestureAt('dial', 'tapped');
  await gestureAt('dial', 'tapped');
  check('taps turn the dial a step at a time', same(details(start, 'object:turned'), [{ id: 'dial', value: 1 }, { id: 'dial', value: 2 }]), details(start));

  start = mark();
  await gestureAt('door', 'tapped');
  check('a locked door shows its hint', same(details(start, 'hint:shown'), [{ id: 'door', text: 'The door is locked. Try the chest.', kind: 'locked' }]), details(start));

  start = mark();
  await gestureAt('key', 'tapped');
  check('a tap never picks up', since(start).length === 0 && space.getHeld() === null, details(start));

  start = mark();
  await gestureAt('extinguisher', 'held');
  check('a hold picks up', same(details(start, 'object:picked'), [{ id: 'extinguisher' }]) && space.getHeld() === 'extinguisher');
  gesture('lost');
  check('a lost hand keeps the held object', space.getHeld() === 'extinguisher');
  start = mark();
  await gestureAt('chest', 'tapped');
  check('the wrong object is rejected, with the hint, and kept', same(since(start).map((event) => [event.name, event.detail]), [
    ['object:rejected', { id: 'chest', item: 'extinguisher', hint: 'The chest needs a key.' }],
    ['hint:shown', { id: 'chest', text: 'The chest needs a key.', kind: 'rejected' }],
  ]) && space.getHeld() === 'extinguisher', details(start));

  start = mark();
  await gestureAt('key', 'held');
  check('a hold on another object swaps them', space.getHeld() === 'key' && same(details(start, 'object:picked'), [{ id: 'key' }]));

  start = mark();
  await gestureAt('chest', 'tapped');
  check('the chest accepts the key, and the rules open the door and show the prize', same(since(start).map((event) => event.name), ['object:accepted', 'object:opened']) && same(details(start, 'object:accepted'), [{ id: 'chest', item: 'key' }]) && same(details(start, 'object:opened'), [{ id: 'door' }]), details(start));
  check('an accepted object is used up', space.getHeld() === null);
  check('show() makes the hidden prize targetable', (await targetAt([-0.9, 0.5, -1.5])) === 'prize', space.getTarget());

  await gestureAt('extinguisher', 'held');
  handState.pinch = 0.95;
  aimAt(AIM.fire);
  handState.point = { x: 0.5, y: 0.5 };
  handState.visible = true;
  handState.wristTurn = 0.1;
  start = mark();
  await wait(600);
  check('with sweep on, a still wrist makes no progress', since(start, 'object:used').length === 0, since(start, 'object:used').length);
  start = mark();
  const began = performance.now();
  await sweep(2600);
  const used = since(start, 'object:used');
  const seconds = (performance.now() - began) / 1000;
  check('Squeeze and Sweep completes the fire', same(details(start, 'object:completed'), [{ id: 'fire', item: 'extinguisher' }]), details(start, 'object:completed'));
  check('object:used goes out at most 10 times a second', used.length > 5 && used.length <= Math.ceil(seconds * 10), `${used.length} in ${seconds.toFixed(1)} s`);
  check('progress grows from 0 to 1', used.every((event, k) => k === 0 || event.detail.progress > used[k - 1].detail.progress) && used.every((event) => event.detail.progress > 0 && event.detail.progress <= 1));
  check('the rules hide the fire, so it can\'t be targeted', (await targetAt(AIM.fire)) !== 'fire');
  handState.visible = false;
  handState.pinch = 0;
  gesture('released');
  check('letting go puts the held object back', space.getHeld() === null);
}

async function checkActions() {
  space.setText('note', 'The code is 4 1 7.');
  let start = mark();
  await gestureAt('note', 'tapped');
  check('setText() changes a clue', details(start, 'hint:shown')[0]?.text === 'The code is 4 1 7.');
  space.hide('note');
  check('hide() makes an object untargetable', (await targetAt(AIM.note)) === null);
  space.show('note');
  check('show() brings it back', (await targetAt(AIM.note)) === 'note');
  const thrown = (fn) => {
    try {
      fn();
      return null;
    } catch (error) {
      return error.message;
    }
  };
  check('an action on an unknown id names the action, the id and the scene', /^show\("nope"\): there's no object "nope" in scene "study"/.test(thrown(() => space.show('nope'))), thrown(() => space.show('nope')));
  check('open() on an object that can\'t open says so', /can't be opened/.test(thrown(() => space.open('note'))));
  check('endGame() takes only win or lose', /must be 'win' or 'lose'/.test(thrown(() => space.endGame('draw'))));

  start = mark();
  space.endGame('win');
  space.endGame('lose');
  check('endGame() ends the game once', same(details(start, 'game:ended'), [{ result: 'win' }]), details(start));
  start = mark();
  await gestureAt('dial', 'tapped');
  check('gestures do nothing after the game ends', since(start).length === 0, details(start));

  await space.loadScene('study');
  start = mark();
  await gestureAt('dial', 'tapped');
  check('a new scene starts fresh, after the game ended', same(details(start, 'object:turned'), [{ id: 'dial', value: 1 }]), details(start));

  await gestureAt('extinguisher', 'held');
  aimAt(AIM.fire);
  window.dispatchEvent(new PointerEvent('pointerup'));
  start = mark();
  await wait(500);
  check('a lifted pointer ends the hold, so the fire gets no use', since(start, 'object:used').length === 0 && space.getHeld() === 'extinguisher');
  gesture('released');
}

async function checkSound() {
  let start = mark();
  await space.loadScene('scan');
  check('a playing loop stops with its scene, with sound:stopped', same(details(start, 'sound:stopped'), [{ id: 'hum' }]), details(start, 'sound:stopped'));
  start = mark();
  await space.loadScene('study');
  check('autoplay sounds play when their scene loads, with their caption', same(details(start, 'sound:played'), [{ id: 'hum', caption: 'A low hum', loop: true }]), details(start, 'sound:played'));
  start = mark();
  space.playSound('chime');
  space.stopSound('chime');
  check('playSound() emits the caption; stopping a sound that isn\'t a loop emits nothing', same(since(start).map((event) => [event.name, event.detail]), [['sound:played', { id: 'chime', caption: 'A chime rings', loop: false }]]), details(start));
  start = mark();
  space.stopSound('hum');
  space.stopSound('hum');
  check('stopSound() on a loop emits sound:stopped once', same(details(start, 'sound:stopped'), [{ id: 'hum' }]), details(start));
  events.emit('ui:setting-changed', { name: 'sound', value: false });
  start = mark();
  space.playSound('chime');
  check('with sound off, captions still come', details(start, 'sound:played').length === 1);
  events.emit('ui:setting-changed', { name: 'sound', value: true });
  let message = null;
  try {
    space.playSound('bell');
  } catch (error) {
    message = error.message;
  }
  check('playSound() with an unknown id names the sounds in the scene', /playSound\("bell"\): there's no sound "bell" in scene "study"\. Sounds in it: hum, chime\./.test(message), message);

  const holder = document.createElement('div');
  document.body.append(holder);
  const quiet = createSpace({
    scene: {
      scenes: [
        { id: 'ok', title: 'OK', room: { size: [3, 2.5, 3] } },
        { id: 'quiet', title: 'Quiet', room: { size: [3, 2.5, 3] }, sounds: [{ id: 'gone', file: 'assets/missing.mp3', caption: 'Nothing' }] },
      ],
    },
    events: createEvents(),
    container: holder,
  });
  await quiet.start();
  const failed = await failure(quiet.loadScene('quiet'));
  check('a sound that fails to load names the file, the sound and the scene', /"assets\/missing\.mp3" for sound "gone" in scene "quiet"/.test(failed?.message), failed?.message);
  quiet.stop();
  holder.remove();
}

async function checkShapes() {
  await space.loadScene('study');
  for (const id of ['ball', 'bin', 'lever', 'poster']) {
    const found = await targetAt(AIM[id]);
    check(`the center ray targets the ${id}, a built-in shape`, found === id, found);
  }
  check('furniture can\'t be targeted', (await targetAt(AIM.table)) === null, space.getTarget());
  let start = mark();
  await gestureAt('poster', 'tapped');
  check('a tap on a plane shows its clue', same(details(start, 'hint:shown'), [{ id: 'poster', text: 'Turn the lever twice.', kind: 'clue' }]), details(start));
  start = mark();
  await gestureAt('lever', 'tapped');
  await gestureAt('lever', 'tapped');
  check('a box shape turns a step at a time', same(details(start, 'object:turned'), [{ id: 'lever', value: 1 }, { id: 'lever', value: 2 }]), details(start));
  start = mark();
  await gestureAt('ball', 'held');
  check('a sphere can be picked up', space.getHeld() === 'ball' && same(details(start, 'object:picked'), [{ id: 'ball' }]), details(start));
  check('the held sphere can\'t be targeted', (await targetAt(AIM.ball)) !== 'ball');
  start = mark();
  await gestureAt('bin', 'tapped');
  check('a cylinder accepts the sphere', same(details(start, 'object:accepted'), [{ id: 'bin', item: 'ball' }]) && space.getHeld() === null, details(start));
  space.hide('lever');
  check('hide() works on a shape', (await targetAt(AIM.lever)) === null, space.getTarget());
  space.show('lever');
  check('show() works on a shape', (await targetAt(AIM.lever)) === 'lever', space.getTarget());
}

async function checkManipulation() {
  await space.loadScene('study');
  const label = () => view.querySelector('.tv-space-label')?.textContent;
  handState.pinch = 1;
  handState.point = { x: 0.5, y: 0.5 };
  handState.size = 0.2;
  handState.wristTurn = 0;

  // The aiming label, built from the target's abilities.
  aimAt(AIM.dial);
  handState.visible = true;
  await frames();
  check('the label names the dial and its gesture for the camera hand', label() === 'Dial: pinch and twist', label());
  handState.visible = false;
  await frames();
  check('the label uses touch words without the hand', label() === 'Dial: tap to turn, or press and drag sideways to twist', label());
  aimAt(AIM.bareWall);
  await frames();
  check('the label hides when nothing is targeted', !label(), label());

  // Twist: the wrist turns a little more than a quarter turn, and the dial snaps to one step.
  handState.visible = true;
  aimAt(AIM.dial);
  await frames();
  let start = mark();
  gesture('held');
  await frames(2);
  for (let k = 1; k <= 8; k++) {
    handState.wristTurn = 0.2 * k;
    await frames(1);
  }
  check('a twist emits nothing while it follows the wrist', since(start).length === 0, details(start));
  gesture('released');
  await frames(2);
  check('letting go after a quarter turn snaps the dial to one step', same(details(start, 'object:turned'), [{ id: 'dial', value: 1 }]), details(start));

  start = mark();
  gesture('held');
  await frames(2);
  handState.wristTurn += 0.5;
  await frames(2);
  gesture('released');
  await frames(2);
  check('less than half a step turns back and emits nothing', since(start).length === 0, details(start));

  start = mark();
  gesture('held');
  await frames(2);
  for (let k = 1; k <= 16; k++) {
    handState.wristTurn += 0.2;
    await frames(1);
  }
  gesture('lost');
  await frames(2);
  check('losing the hand snaps the twist too, and two quarter turns pass two steps', same(details(start, 'object:turned'), [{ id: 'dial', value: 2 }, { id: 'dial', value: 3 }]), details(start));

  // Pull with the camera hand: the hand grows in the image.
  aimAt(AIM.crank);
  await frames();
  check('the label names a pullable object and how to pull it', label() === 'Crank: pinch and pull toward you', label());
  start = mark();
  await gestureAt('crank', 'tapped');
  check('a tap on a pullable object shows its hint', same(details(start, 'hint:shown'), [{ id: 'crank', text: 'Pinch the crank and pull it toward you.', kind: 'pull' }]), details(start));
  start = mark();
  gesture('held');
  await frames(2);
  handState.size = 0.2 * 1.15;
  await frames(2);
  check('a pull that stops early emits nothing', since(start).length === 0, details(start));
  handState.size = 0.2;
  gesture('released');
  await frames(2);
  check('and the crank can be pulled again', (await targetAt(AIM.crank)) === 'crank');
  start = mark();
  gesture('held');
  await frames(2);
  handState.size = 0.2 * 1.4;
  await frames(2);
  check('growing 35 percent pulls the crank', same(details(start, 'object:pulled'), [{ id: 'crank' }]), details(start));
  gesture('released');
  handState.size = 0.2;
  await frames(2);
  check('a pulled crank is no longer a target', (await targetAt(AIM.crank)) !== 'crank');

  // Pull with touch: press on the slider and drag down. It is a drawer, so the pull opens it.
  handState.visible = false;
  aimAt(AIM.slider);
  await frames();
  start = mark();
  gesture('held', { drag: true, point: { x: 0.5, y: 0.5 } });
  handState.drag = { dx: 0, dy: 60 };
  await frames(2);
  check('half a drag down pulls nothing yet', since(start).length === 0, details(start));
  handState.drag = { dx: 0, dy: 130 };
  await frames(2);
  check('dragging down 120 px pulls the slider and opens it', same(since(start).map((event) => event.name), ['object:pulled', 'object:opened']), details(start));
  handState.drag = null;
  window.dispatchEvent(new PointerEvent('pointerup'));
  handState.pinch = 0;
  await wait(700);
  check('an opened slider is no longer a target', (await targetAt(AIM.slider)) !== 'slider');
}

/** The candlelit scene: atmosphere, materials, lights, glow and particles, with the page's own overlay. */
async function checkAtmosphere() {
  await space.loadScene('candlelit');
  check('a scene with an atmosphere, lights, materials, glow and particles loads', space.getSceneId() === 'candlelit', space.getSceneId());
  const layer = [...view.querySelectorAll('div')].find((div) => div.style.zIndex === '1');
  const [vignette, grain] = layer ? [...layer.children] : [];
  // The grain tile is made with canvas.toBlob(), which can take a moment on a busy page.
  for (let waited = 0; waited < 5000 && grain?.style.display !== 'block'; waited += 100) await wait(100);
  check('the vignette and grain overlay sits above the canvas and ignores the pointer', layer?.style.display === 'block' && layer.style.pointerEvents === 'none' && layer.getAttribute('aria-hidden') === 'true', layer?.style.cssText);
  check('the vignette is a radial gradient', /radial-gradient/.test(vignette?.style.background ?? ''), vignette?.style.background);
  check('the grain is a blob: image', grain?.style.display === 'block' && grain.style.backgroundImage.startsWith('url("blob:'), grain?.style.backgroundImage);
  events.emit('ui:setting-changed', { name: 'reduceMotion', value: true });
  check('reduce motion turns the grain off', grain?.style.display === 'none', grain?.style.display);
  await frames(5);
  events.emit('ui:setting-changed', { name: 'reduceMotion', value: false });
  await wait(100);
  check('turning reduce motion off brings the grain back', grain?.style.display === 'block', grain?.style.display);

  check('a glowing object is still targeted by its own box', (await targetAt(AIM.candle)) === 'candle', space.getTarget());
  let start = mark();
  await gestureAt('candle', 'tapped');
  check('a tap on the candle shows its clue', same(details(start, 'hint:shown'), [{ id: 'candle', text: 'The candle is nearly burnt down.', kind: 'clue' }]), details(start));

  start = mark();
  await gestureAt('can', 'held');
  check('a shape with a material can be picked up', space.getHeld() === 'can', space.getHeld());
  aimAt(AIM.flame);
  handState.point = { x: 0.5, y: 0.5 };
  handState.pinch = 0.95;
  handState.visible = true;
  await wait(1200);
  check('using the can on the flame, with the spray emitting, sends object:used', since(start, 'object:used').length > 0, since(start, 'object:used').length);
  handState.visible = false;
  handState.pinch = 0;
  gesture('released');
  await frames(5);
  await wait(300);
}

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

  await checkScenes();
  await space.loadScene('study');
  await checkTargeting();
  await checkGestures();
  await checkActions();
  await checkSound();
  await checkShapes();
  await checkManipulation();
  await checkAtmosphere();
  await space.loadScene(finalScene);
  if (finalScene === 'study') {
    await gestureAt('lever', 'tapped');
    await gestureAt('ball', 'held');
  }
  if (finalScene === 'scan') {
    look.yaw = -0.5;
    look.pitch = -0.1;
  } else if (finalScene === 'candlelit') {
    aimAt([0, 0.7, -1.4]);
  } else {
    aimAt(finalScene === 'study' ? [-1.2, 0.4, 0.9] : AIM.dial);
  }
  await frames(5);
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
  document.body.classList.add('auto');
  window.spaceDemoErrors = [];
  window.addEventListener('error', (event) => window.spaceDemoErrors.push(String(event.message)));
  window.addEventListener('unhandledrejection', (event) => window.spaceDemoErrors.push(String(event.reason)));
  runAll();
}
