// Tests for the hand marker's hold ring and for haptics.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RING_COLOR, RING_MARGIN, ringStyle } from '../sdk/hand/core/ring.js';
import { HAPTIC_EVENTS, PATTERNS, hapticFor, vibrationAllowed } from '../sdk/hand/core/haptics.js';
import { createHaptics } from '../sdk/hand/haptics.js';
import { createEvents } from '../sdk/events/core/bus.js';

const base = { visible: true, point: { x: 0.5, y: 0.25 }, grip: 'pinched', hold: 0, width: 400, height: 800 };

test('the ring shows only while the fingers are pinched and not yet held', () => {
  assert.equal(ringStyle({ ...base, grip: 'pinched' }).opacity, '1');
  assert.equal(ringStyle({ ...base, grip: 'open' }).opacity, '0');
  assert.equal(ringStyle({ ...base, grip: 'held', hold: 1 }).opacity, '0');
  assert.equal(ringStyle({ ...base, visible: false }).opacity, '0');
  assert.equal(ringStyle({ ...base, point: null }).opacity, '0');
});

test('the ring fills clockwise in step with the hold, from 0 to 360 degrees', () => {
  const fill = (hold) => ringStyle({ ...base, hold }).background;
  assert.match(fill(0), new RegExp(`conic-gradient\\(${RING_COLOR} 0deg,`));
  assert.match(fill(0.5), /180deg/);
  assert.match(fill(1), /360deg/);
  assert.match(fill(7), /360deg/, 'above 1 stops at a full ring');
  assert.match(fill(-1), /conic-gradient\(#ffd166 0deg/, 'below 0 stops at an empty one');
});

test('the ring is centered on the marker, and a bit bigger than it', () => {
  const style = ringStyle(base);
  const size = 22 + 2 * RING_MARGIN;
  assert.equal(style.width, `${size}px`);
  assert.equal(style.transform, `translate(${(200 - size / 2).toFixed(1)}px, ${(200 - size / 2).toFixed(1)}px)`);
});

test('the ring is a ring, not a disc: a mask cuts out the middle', () => {
  const style = ringStyle(base);
  assert.match(style.mask, /radial-gradient\(farthest-side, transparent/);
  assert.equal(style.webkitMask, style.mask);
});

test('tap is short, pick up is medium and success is a pattern', () => {
  assert.equal(hapticFor('hand:tapped'), PATTERNS.tap);
  assert.equal(hapticFor('object:picked'), PATTERNS.pickUp);
  assert.ok(PATTERNS.tap < PATTERNS.pickUp);
  const success = hapticFor('object:accepted');
  assert.ok(Array.isArray(success) && success.length > 1);
  for (const name of ['object:opened', 'object:pulled', 'object:completed']) assert.deepEqual(hapticFor(name), success, name);
});

test('only a win vibrates as a success when the game ends', () => {
  assert.deepEqual(hapticFor('game:ended', { result: 'win' }), hapticFor('object:accepted'));
  assert.equal(hapticFor('game:ended', { result: 'lose' }), null);
  assert.equal(hapticFor('game:ended', { result: 'timeout' }), null);
  assert.equal(hapticFor('game:ended'), null);
});

test('other events don\'t vibrate, and each answer is a copy', () => {
  for (const name of ['hand:held', 'object:rejected', 'object:turned', 'hint:shown', 'scene:loaded', 'toString']) assert.equal(hapticFor(name), null, name);
  const first = hapticFor('object:accepted');
  first.push(1);
  assert.equal(hapticFor('object:accepted').length, PATTERNS.success.length);
});

test('every vibrating event is a valid event name', () => {
  const events = createEvents();
  for (const name of Object.keys(HAPTIC_EVENTS)) assert.doesNotThrow(() => events.on(name, () => {}));
});

test('vibration needs support, and Vibration on, and Reduce motion off', () => {
  assert.equal(vibrationAllowed({ supported: true, settings: {} }), true);
  assert.equal(vibrationAllowed({ supported: true, settings: { vibration: true, reduceMotion: false } }), true);
  assert.equal(vibrationAllowed({ supported: false, settings: {} }), false);
  assert.equal(vibrationAllowed({ supported: true, settings: { vibration: false } }), false);
  assert.equal(vibrationAllowed({ supported: true, settings: { vibration: true, reduceMotion: true } }), false, 'reduce motion wins');
});

function haptics(settings = { vibration: true, reduceMotion: false }) {
  const events = createEvents();
  const buzzes = [];
  const made = createHaptics({ events, settings, vibrate: (pattern) => buzzes.push(pattern) });
  return { events, settings, buzzes, made };
}

test('createHaptics vibrates for a tap, a pick up and a success', () => {
  const { events, buzzes } = haptics();
  events.emit('hand:tapped', {});
  events.emit('object:picked', { id: 'key' });
  events.emit('object:accepted', { id: 'lock', item: 'key' });
  assert.deepEqual(buzzes, [PATTERNS.tap, PATTERNS.pickUp, [...PATTERNS.success]]);
});

test('createHaptics stays quiet with Vibration off or Reduce motion on, read at each event', () => {
  const { events, settings, buzzes } = haptics();
  settings.vibration = false;
  events.emit('hand:tapped', {});
  settings.vibration = true;
  settings.reduceMotion = true;
  events.emit('hand:tapped', {});
  assert.deepEqual(buzzes, []);
  settings.reduceMotion = false;
  events.emit('hand:tapped', {});
  assert.deepEqual(buzzes, [PATTERNS.tap]);
});

test('createHaptics cancels a buzz in progress when Reduce motion or Vibration is switched', () => {
  const { events, buzzes } = haptics();
  events.emit('ui:setting-changed', { name: 'reduceMotion', value: true });
  events.emit('ui:setting-changed', { name: 'vibration', value: false });
  events.emit('ui:setting-changed', { name: 'captions', value: false });
  events.emit('ui:setting-changed', { name: 'reduceMotion', value: false });
  assert.deepEqual(buzzes, [0, 0]);
});

test('createHaptics stop() stops listening and cancels a buzz', () => {
  const { events, buzzes, made } = haptics();
  made.stop();
  assert.deepEqual(buzzes, [0]);
  events.emit('hand:tapped', {});
  assert.deepEqual(buzzes, [0]);
});

test('createHaptics does nothing where the browser can\'t vibrate', () => {
  const events = createEvents();
  const made = createHaptics({ events, settings: {}, vibrate: null });
  assert.doesNotThrow(() => {
    events.emit('hand:tapped', {});
    made.stop();
  });
});
