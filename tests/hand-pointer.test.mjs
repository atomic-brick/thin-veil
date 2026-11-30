// Tests for touch and mouse as hand gestures (spec integration, 14.1 to 14.6).
// sdk/hand/pointer.js has no top-level browser code, so Node drives it with
// plain event targets and Node's fake timers.

import { test, mock, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createPointerHand, PRESS_HOLD_MS } from '../sdk/hand/pointer.js';

afterEach(() => mock.timers.reset());

/** An element and a window that are event targets, an emit that logs, and a hand over them. */
function setup({ target = null, held = null } = {}) {
  mock.timers.enable({ apis: ['setTimeout'] });
  const element = Object.assign(new EventTarget(), { getBoundingClientRect: () => ({ left: 10, top: 20, width: 200, height: 400 }) });
  const win = new EventTarget();
  const log = [];
  const scene = { target, held };
  const hand = createPointerHand({
    element,
    win,
    emit: (name, detail) => log.push({ name, detail }),
    getTarget: () => scene.target,
    getHeld: () => scene.held,
  });
  const fire = (to, type, props) => {
    const values = { pointerId: 1, isPrimary: true, pointerType: 'touch', button: 0, clientX: 110, clientY: 220, timeStamp: 0, ...props };
    // Event.timeStamp is read-only, so every field is defined on the event.
    const event = Object.defineProperties(new Event(type), Object.fromEntries(Object.entries(values).map(([key, value]) => [key, { value }])));
    to.dispatchEvent(event);
  };
  return { hand, element, win, log, scene, fire };
}

test('a short press is a tap, with the press position in the element', () => {
  const { element, win, log, fire } = setup();
  fire(element, 'pointerdown', { timeStamp: 1000 });
  fire(win, 'pointerup', { timeStamp: 1150 });
  assert.deepEqual(log, [{ name: 'hand:tapped', detail: { point: { x: 0.5, y: 0.5 } } }]);
});

test('a press kept 400 ms is a hold, and lifting it sends nothing more', () => {
  const { hand, element, win, log, fire } = setup();
  fire(element, 'pointerdown', { timeStamp: 0, clientX: 10, clientY: 20 });
  mock.timers.tick(PRESS_HOLD_MS - 1);
  assert.equal(log.length, 0);
  assert.equal(hand.getState().pinch, 0);
  mock.timers.tick(1);
  assert.deepEqual(log, [{ name: 'hand:held', detail: { point: { x: 0, y: 0 } } }]);
  assert.equal(hand.getState().pinch, 1, 'a hold reads as a pinch until the pointer lifts');
  fire(win, 'pointerup', { timeStamp: 900 });
  assert.equal(log.length, 1);
  assert.equal(hand.getState().pinch, 0);
});

test('a press that moves 8 px is a drag to look, and sends nothing', () => {
  const { element, win, log, fire } = setup();
  fire(element, 'pointerdown');
  fire(win, 'pointermove', { clientX: 117 });
  fire(win, 'pointermove', { clientX: 118 });
  mock.timers.tick(1000);
  fire(win, 'pointerup', { timeStamp: 1100 });
  assert.deepEqual(log, []);
});

test('a press that moves less than 8 px is still a tap', () => {
  const { element, win, log, fire } = setup();
  fire(element, 'pointerdown', { timeStamp: 0 });
  fire(win, 'pointermove', { clientX: 117 });
  fire(win, 'pointerup', { timeStamp: 100 });
  assert.deepEqual(log.map((event) => event.name), ['hand:tapped']);
});

test('a hold on nothing while holding an object lets go of it', () => {
  const { hand, element, win, log, fire } = setup({ target: null, held: 'key' });
  fire(element, 'pointerdown');
  mock.timers.tick(PRESS_HOLD_MS);
  assert.deepEqual(log.map((event) => event.name), ['hand:released']);
  assert.equal(hand.getState().pinch, 0);
  fire(win, 'pointerup', { timeStamp: 900 });
  assert.equal(log.length, 1);
});

test('a hold on a target while holding an object is a hold, so it can offer the object', () => {
  const { element, log, fire } = setup({ target: 'lock', held: 'key' });
  fire(element, 'pointerdown');
  mock.timers.tick(PRESS_HOLD_MS);
  assert.deepEqual(log.map((event) => event.name), ['hand:held']);
});

test('a hold on nothing while holding nothing is a hold, which the space ignores', () => {
  const { element, log, fire } = setup({ target: null, held: null });
  fire(element, 'pointerdown');
  mock.timers.tick(PRESS_HOLD_MS);
  assert.deepEqual(log.map((event) => event.name), ['hand:held']);
});

test('a press lifted after 400 ms by the events\' own times is a hold, even if the timer was late', () => {
  const { element, win, log, fire } = setup();
  fire(element, 'pointerdown', { timeStamp: 0 });
  fire(win, 'pointerup', { timeStamp: 500 });
  assert.deepEqual(log.map((event) => event.name), ['hand:held']);
});

test('a tap is a tap even when the timer is late, because the events\' own times decide', () => {
  const { element, win, log, fire } = setup();
  fire(element, 'pointerdown', { timeStamp: 0 });
  mock.timers.tick(PRESS_HOLD_MS - 1);
  fire(win, 'pointerup', { timeStamp: 399 });
  assert.deepEqual(log.map((event) => event.name), ['hand:tapped']);
});

test('only the first finger and the left mouse button start a press', () => {
  const { element, win, log, fire } = setup();
  fire(element, 'pointerdown', { pointerType: 'mouse', button: 2 });
  fire(win, 'pointerup', { timeStamp: 50 });
  fire(element, 'pointerdown', { isPrimary: false, pointerId: 2 });
  fire(win, 'pointerup', { pointerId: 2, timeStamp: 50 });
  assert.deepEqual(log, []);
});

test('a second pointer during a press changes nothing', () => {
  const { element, win, log, fire } = setup();
  fire(element, 'pointerdown', { timeStamp: 0 });
  fire(element, 'pointerdown', { pointerId: 2, isPrimary: false, timeStamp: 10 });
  fire(win, 'pointerup', { pointerId: 2, timeStamp: 50 });
  fire(win, 'pointerup', { timeStamp: 100 });
  assert.deepEqual(log.map((event) => event.name), ['hand:tapped']);
});

test('a cancelled press sends nothing, and the timer is stopped', () => {
  const { element, win, log, fire } = setup();
  fire(element, 'pointerdown');
  fire(win, 'pointercancel');
  mock.timers.tick(1000);
  assert.deepEqual(log, []);
});

test('the state is a hand that is never visible, with the center as its point', () => {
  const { hand } = setup();
  assert.deepEqual(hand.getState(), { visible: false, pinch: 0, point: { x: 0.5, y: 0.5 }, wristTurn: 0 });
});

test('stop() removes the listeners and the timer', () => {
  const { hand, element, win, log, fire } = setup();
  fire(element, 'pointerdown');
  hand.stop();
  mock.timers.tick(1000);
  fire(element, 'pointerdown', { timeStamp: 0 });
  fire(win, 'pointerup', { timeStamp: 10 });
  assert.deepEqual(log, []);
});

test('bad options fail with what to pass', () => {
  assert.throws(() => createPointerHand({ emit: () => {} }), /element must be the space's element/);
  assert.throws(() => createPointerHand({ element: new EventTarget() }), /emit must be a function, such as events\.emit/);
});
