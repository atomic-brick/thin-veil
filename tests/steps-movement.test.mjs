// Tests for moving the player (sdk/steps/core/walk.js).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  forwardOf, rightOf, checkBounds, moveWithin, createWalker, inputFromKeys, walkKeyOf, controlsFor,
  WALK_DEFAULTS, MAX_FRAME_SECONDS,
} from '../sdk/steps/core/walk.js';

/** Asserts that two points are the same to within a micrometre. */
function near(actual, expected, message = '') {
  const close = Math.abs(actual.x - expected.x) < 1e-6 && Math.abs(actual.z - expected.z) < 1e-6;
  assert.ok(close, `${message} expected (${expected.x}, ${expected.z}), got (${actual.x}, ${actual.z})`);
}

const R = 0.3;

/** A 10 × 10 m room with one wall from x 2 to 3 and z -1 to 1. */
const room = checkBounds({
  area: { minX: -5, maxX: 5, minZ: -5, maxZ: 5 },
  walls: [{ minX: 2, maxX: 3, minZ: -1, maxZ: 1 }],
});

test('heading 0 faces -Z with +X on the right, and a positive heading turns left', () => {
  near(forwardOf(0), { x: 0, z: -1 });
  near(rightOf(0), { x: 1, z: 0 });
  near(forwardOf(Math.PI / 2), { x: -1, z: 0 });
  near(rightOf(Math.PI / 2), { x: 0, z: -1 });
  near(forwardOf(Math.PI), { x: 0, z: 1 });
});

test('the player stays inside the area, radius from its edges', () => {
  near(moveWithin({ x: 0, z: 3 }, 20, 20, room, R), { x: 4.7, z: 4.7 });
  near(moveWithin({ x: 0, z: 3 }, -20, -20, room, R), { x: -4.7, z: -4.7 });
});

test('a start position outside the area is brought inside', () => {
  near(moveWithin({ x: 9, z: -9 }, 0, 0, room, R), { x: 4.7, z: -4.7 });
});

test('an area smaller than the player keeps them at its centre', () => {
  const closet = checkBounds({ area: { minX: 0, maxX: 0.4, minZ: 0, maxZ: 0.4 } });
  near(moveWithin({ x: 0, z: 0 }, 1, 1, closet, R), { x: 0.2, z: 0.2 });
});

test('a wall stops the player radius away from it, from every side', () => {
  near(moveWithin({ x: 0, z: 0 }, 5, 0, room, R), { x: 1.7, z: 0 });
  near(moveWithin({ x: 4.5, z: 0 }, -5, 0, room, R), { x: 3.3, z: 0 });
  near(moveWithin({ x: 2.5, z: -3 }, 0, 5, room, R), { x: 2.5, z: -1.3 });
  near(moveWithin({ x: 2.5, z: 3 }, 0, -5, room, R), { x: 2.5, z: 1.3 });
});

test('no move passes through a wall, however long it is', () => {
  near(moveWithin({ x: 0, z: 0 }, 1000, 0, room, R), { x: 1.7, z: 0 });
  const thin = checkBounds({ walls: [{ minX: 1, maxX: 1, minZ: -10, maxZ: 10 }] });
  const stopped = moveWithin({ x: 0, z: 0 }, 50, 0, thin, R);
  near(stopped, { x: 0.7, z: 0 });
  near(moveWithin(stopped, 50, 0, thin, R), { x: 0.7, z: 0 }, 'pushing against it again:');
});

test('a move at an angle slides along a wall', () => {
  const stopped = moveWithin({ x: 0, z: 0 }, 5, 0.5, room, R);
  near(stopped, { x: 1.7, z: 0.5 });
  near(moveWithin(stopped, 0.2, 0.4, room, R), { x: 1.7, z: 0.9 });
});

test('a move at an angle past a wall\'s corner stops beside the wall, not inside it', () => {
  near(moveWithin({ x: 1, z: -2 }, 2, 2, room, R), { x: 3, z: -1.3 });
});

test('a player who starts inside a wall can walk out of it', () => {
  near(moveWithin({ x: 2.5, z: 0 }, 1, 0, room, R), { x: 3.5, z: 0 });
  near(moveWithin({ x: 2.5, z: 0 }, -1, 0, room, R), { x: 1.5, z: 0 });
});

test('a move that isn\'t a number leaves the player where they are', () => {
  near(moveWithin({ x: 1, z: 1 }, Number.NaN, Infinity, room, R), { x: 1, z: 1 });
});

test('without bounds, nothing limits the player', () => {
  near(moveWithin({ x: 0, z: 0 }, 100, -100, checkBounds(), R), { x: 100, z: -100 });
});

test('checkBounds copies good bounds', () => {
  const input = { area: { minX: -1, maxX: 1, minZ: -2, maxZ: 2, color: 'red' } };
  const checked = checkBounds(input);
  assert.deepEqual(checked, { area: { minX: -1, maxX: 1, minZ: -2, maxZ: 2 }, walls: [] });
  assert.notEqual(checked.area, input.area);
  assert.deepEqual(checkBounds(), { area: null, walls: [] });
});

test('bad bounds fail with the field\'s name and a fix', () => {
  const wall = { minX: 0, maxX: 1, minZ: 0, maxZ: 1 };
  assert.throws(() => checkBounds({ walls: [wall, wall, { ...wall, maxX: 'abc' }] }),
    /bounds\.walls\[2\]\.maxX must be a number of metres, but it's "abc"\./);
  assert.throws(() => checkBounds({ area: { minX: -1, maxX: 1, minZ: -1 } }),
    /bounds\.area\.maxZ is missing\. Give each rectangle minX, maxX, minZ and maxZ/);
  assert.throws(() => checkBounds({ walls: [{ ...wall, minX: 3 }] }),
    /bounds\.walls\[0\]\.maxX \(1\) is smaller than bounds\.walls\[0\]\.minX \(3\)\. Swap the two values\./);
  assert.throws(() => checkBounds({ walls: wall }), /bounds\.walls must be a list of rectangles/);
  assert.throws(() => checkBounds({ walls: [null] }), /bounds\.walls\[0\] must be a rectangle in metres/);
  assert.throws(() => checkBounds([wall]), /bounds must be an object such as/);
});

/** Runs `frames` updates of `seconds` each, and adds up the steps they return. */
function run(walker, frames, seconds, heading, input) {
  let steps = 0;
  for (let k = 0; k < frames; k++) steps += walker.update(seconds, heading, input);
  return steps;
}

const keys = (...codes) => inputFromKeys(codes, false);

test('the movement defaults are the values in the spec', () => {
  assert.deepEqual({ ...WALK_DEFAULTS }, { stepLength: 0.6, stepSeconds: 0.3, walkSpeed: 1.2, radius: 0.3 });
  assert.equal(MAX_FRAME_SECONDS, 0.1);
});

test('a real step glides the player one step length along the heading, over stepSeconds', () => {
  const walker = createWalker();
  walker.addStep(0);
  near(walker.getPosition(), { x: 0, z: 0 }, 'before the first frame:');
  walker.update(0.1, 0);
  near(walker.getPosition(), { x: 0, z: -0.2 }, 'after 0.1 s:');
  run(walker, 2, 0.1, 0);
  near(walker.getPosition(), { x: 0, z: -0.6 }, 'after 0.3 s:');
  run(walker, 5, 0.1, 0);
  near(walker.getPosition(), { x: 0, z: -0.6 }, 'and then it stops:');
});

test('each step goes along the heading at the moment it was taken', () => {
  const walker = createWalker();
  walker.addStep(0);
  run(walker, 5, 0.1, Math.PI / 2);
  walker.addStep(Math.PI / 2);
  run(walker, 5, 0.1, 0);
  near(walker.getPosition(), { x: -0.6, z: -0.6 });
});

test('real steps don\'t count as button or key steps', () => {
  const walker = createWalker();
  walker.addStep(0);
  walker.addStep(0);
  assert.equal(run(walker, 10, 0.1, 0), 0);
});

test('W walks forward at walkSpeed, S back, and A and D sideways, relative to the heading', () => {
  const cases = [['KeyW', { x: 0, z: -1.2 }], ['KeyS', { x: 0, z: 1.2 }], ['KeyA', { x: -1.2, z: 0 }], ['KeyD', { x: 1.2, z: 0 }]];
  for (const [code, expected] of cases) {
    const walker = createWalker();
    run(walker, 20, 0.05, 0, keys(code));
    near(walker.getPosition(), expected, `${code}:`);
  }
  const turned = createWalker();
  run(turned, 20, 0.05, Math.PI / 2, keys('KeyW'));
  near(turned.getPosition(), { x: -1.2, z: 0 }, 'facing left:');
});

test('walking on a diagonal is no faster', () => {
  const walker = createWalker();
  run(walker, 20, 0.05, 0, keys('KeyW', 'KeyD'));
  const { x, z } = walker.getPosition();
  assert.ok(Math.abs(Math.hypot(x, z) - 1.2) < 1e-9, `moved ${Math.hypot(x, z)} m`);
  assert.ok(Math.abs(x + z) < 1e-9, `went to (${x}, ${z}), not forward and right equally`);
});

test('the hold-to-walk button walks forward', () => {
  const walker = createWalker();
  run(walker, 10, 0.05, 0, inputFromKeys([], true));
  near(walker.getPosition(), { x: 0, z: -0.6 });
});

test('the source is keys while a walk key is held, and button otherwise', () => {
  assert.deepEqual(inputFromKeys([], false), { forward: 0, right: 0, source: null });
  assert.deepEqual(inputFromKeys([], true), { forward: 1, right: 0, source: 'button' });
  assert.deepEqual(inputFromKeys(['KeyD'], false), { forward: 0, right: 1, source: 'keys' });
  assert.deepEqual(inputFromKeys(['KeyW'], true), { forward: 1, right: 0, source: 'keys' });
  assert.deepEqual(inputFromKeys(['KeyS'], true), { forward: 0, right: 0, source: 'keys' });
  assert.deepEqual(inputFromKeys(new Set(['ArrowUp', 'Space', 'constructor']), false), { forward: 0, right: 0, source: null });
});

test('the button and keys count one step per step length actually walked', () => {
  const walker = createWalker();
  assert.equal(run(walker, 20, 0.05, 0, keys('KeyW')), 2, '1.2 m/s for 1 s is two step lengths');
  const blocked = createWalker({ bounds: { walls: [{ minX: -1, maxX: 1, minZ: -0.4, maxZ: -0.3 }] } });
  assert.equal(run(blocked, 20, 0.05, 0, keys('KeyW')), 0, 'pushing against a wall covers no distance');
  near(blocked.getPosition(), { x: 0, z: 0 });
});

test('a long frame moves the player no further than MAX_FRAME_SECONDS allows', () => {
  const walker = createWalker();
  walker.update(5, 0, keys('KeyW'));
  near(walker.getPosition(), { x: 0, z: -0.12 });
  const stepping = createWalker();
  stepping.addStep(0);
  stepping.update(5, 0);
  near(stepping.getPosition(), { x: 0, z: -0.2 });
});

test('frames with a bad or negative length don\'t move the player', () => {
  const walker = createWalker();
  for (const seconds of [-1, Number.NaN, undefined]) walker.update(seconds, 0, keys('KeyW'));
  near(walker.getPosition(), { x: 0, z: 0 });
});

test('the walker starts at options.position, inside the bounds', () => {
  near(createWalker({ position: { x: 1, z: 2 } }).getPosition(), { x: 1, z: 2 });
  const area = { minX: -5, maxX: 5, minZ: -5, maxZ: 5 };
  near(createWalker({ position: { x: 9, z: 0 }, bounds: { area } }).getPosition(), { x: 4.7, z: 0 });
});

test('bounds stop real steps too', () => {
  const walker = createWalker({ bounds: { area: { minX: -1, maxX: 1, minZ: -1, maxZ: 1 } } });
  for (let k = 0; k < 5; k++) walker.addStep(0);
  run(walker, 30, 0.1, 0);
  near(walker.getPosition(), { x: 0, z: -0.7 });
});

test('setBounds changes where the player may walk, as when another scene loads', () => {
  const walker = createWalker({ bounds: { area: { minX: -5, maxX: 5, minZ: -5, maxZ: 5 } } });
  run(walker, 40, 0.05, 0, keys('KeyW'));
  near(walker.getPosition(), { x: 0, z: -2.4 });
  // A smaller room brings the player inside it at once.
  walker.setBounds({ area: { minX: -1, maxX: 1, minZ: -1, maxZ: 1 } });
  near(walker.getPosition(), { x: 0, z: -0.7 });
  run(walker, 20, 0.05, 0, keys('KeyW'));
  near(walker.getPosition(), { x: 0, z: -0.7 }, 'and walking on stops at its edge:');
  walker.setBounds();
  run(walker, 20, 0.05, 0, keys('KeyW'));
  near(walker.getPosition(), { x: 0, z: -1.9 }, 'without bounds, nothing limits the player:');
  assert.throws(() => walker.setBounds({ area: { minX: 1 } }), /bounds\.area\.maxX is missing/);
});

test('setPosition puts the player at a point inside the bounds, and drops a step still gliding', () => {
  const walker = createWalker({ bounds: { area: { minX: -2, maxX: 2, minZ: -2, maxZ: 2 } } });
  walker.addStep(0);
  walker.update(0.1, 0);
  walker.setPosition({ x: 0, z: 0 });
  run(walker, 5, 0.1, 0);
  near(walker.getPosition(), { x: 0, z: 0 }, 'the glide is gone:');
  walker.setPosition({ x: 9, z: 1 });
  near(walker.getPosition(), { x: 1.7, z: 1 });
  walker.setPosition();
  near(walker.getPosition(), { x: 0, z: 0 }, 'with no point, the centre:');
  assert.throws(() => walker.setPosition({ x: 'left' }), /position must be a point in metres/);
});

test('getPosition returns a new object each time', () => {
  const walker = createWalker();
  const first = walker.getPosition();
  first.x = 99;
  assert.notEqual(walker.getPosition(), first);
  near(walker.getPosition(), { x: 0, z: 0 });
});

test('bad movement options fail with the option\'s name', () => {
  assert.throws(() => createWalker({ stepLength: 0 }), /stepLength must be a positive number of metres, but it's 0\./);
  assert.throws(() => createWalker({ walkSpeed: 'fast' }), /walkSpeed must be a positive number of metres a second, but it's "fast"\./);
  assert.throws(() => createWalker({ radius: -1 }), /radius must be a number of metres, but it's -1\./);
  assert.throws(() => createWalker({ position: { x: 0 } }), /position must be a point in metres/);
  assert.throws(() => createWalker({ bounds: { walls: [{}] } }), /bounds\.walls\[0\]\.minX is missing/);
});

test('W, A, S and D walk, and other keys or keys with Ctrl, Alt or Meta don\'t', () => {
  assert.equal(walkKeyOf({ code: 'KeyW' }), 'KeyW');
  assert.equal(walkKeyOf({ code: 'KeyD', shiftKey: true }), 'KeyD');
  for (const code of ['ArrowUp', 'Space', 'KeyQ', undefined]) assert.equal(walkKeyOf({ code }), null, String(code));
  for (const modifier of ['ctrlKey', 'altKey', 'metaKey']) assert.equal(walkKeyOf({ code: 'KeyW', [modifier]: true }), null, modifier);
});

test('keys typed into a text field don\'t walk', () => {
  for (const tagName of ['INPUT', 'TEXTAREA', 'SELECT', 'input']) {
    assert.equal(walkKeyOf({ code: 'KeyW', target: { tagName } }), null, tagName);
  }
  assert.equal(walkKeyOf({ code: 'KeyW', target: { tagName: 'DIV', isContentEditable: true } }), null);
  assert.equal(walkKeyOf({ code: 'KeyW', target: { tagName: 'BUTTON', isContentEditable: false } }), 'KeyW');
  assert.equal(walkKeyOf({ code: 'KeyW', target: null }), 'KeyW');
});

test('real steps listen to the sensor, and the button shows whenever they can\'t be used', () => {
  assert.deepEqual(controlsFor({ realSteps: true, seated: false, sensorsMissing: false }), { listen: true, button: false });
  assert.deepEqual(controlsFor({ realSteps: true, seated: true, sensorsMissing: false }), { listen: false, button: true });
  assert.deepEqual(controlsFor({ realSteps: true, seated: false, sensorsMissing: true }), { listen: true, button: true });
  assert.deepEqual(controlsFor({ realSteps: false, seated: false, sensorsMissing: false }), { listen: false, button: true });
});
