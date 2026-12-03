// Tests for the pure helpers behind sdk/hand/web.js: the detection clock,
// camera error messages, and forgetting the hand when the camera stops.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DETECT_RATE, LOW_LIGHT_MS, cameraErrorMessage, createDetectClock, createGestures,
} from '../sdk/hand/core.js';
import { ASPECT, OPEN, PINCHED, SCREEN, handLandmarks } from './fixtures/hand-make-fixtures.mjs';

const frame = (time, pose) => ({ time, landmarks: pose && handLandmarks(pose), ...SCREEN, aspect: ASPECT });
const names = (events) => events.map((e) => e.name);

/** Detections the clock allows in `seconds` of frames at `hz`, with optional jitter in ms. */
function count(hz, seconds = 10, jitter = 0) {
  const clock = createDetectClock();
  let n = 0;
  for (let i = 0; i < hz * seconds; i++) {
    const wobble = jitter ? (i % 2 ? jitter : -jitter) : 0;
    if (clock.ready(1000 + (i * 1000) / hz + wobble)) n++;
  }
  return n;
}

test('the detection clock allows at most 30 detections a second', () => {
  assert.equal(DETECT_RATE, 30);
  for (const hz of [30, 60, 90, 120, 144, 165, 240]) {
    const n = count(hz);
    assert.ok(n <= 301, `${hz} Hz gave ${n} detections in 10 s`);
  }
});

test('the detection clock gives a steady 30 a second on 60 and 120 Hz screens, even with jitter', () => {
  for (const hz of [60, 120]) {
    assert.ok(count(hz) >= 295, `${hz} Hz gave ${count(hz)}`);
    assert.ok(count(hz, 10, 1.5) >= 295, `${hz} Hz with jitter gave ${count(hz, 10, 1.5)}`);
    assert.ok(count(hz, 10, 1.5) <= 301);
  }
});

test('the detection clock lets every frame through when frames are slower than 30 a second', () => {
  assert.equal(count(24), 240);
  assert.equal(count(15), 150);
});

test('after a pause the detection clock does not catch up in a burst', () => {
  const clock = createDetectClock();
  assert.equal(clock.ready(0), true);
  assert.equal(clock.ready(5000), true);
  assert.equal(clock.ready(5016.7), false);
  assert.equal(clock.ready(5033.3), true);
});

test('reset lets the next frame through', () => {
  const clock = createDetectClock();
  clock.ready(0);
  assert.equal(clock.ready(10), false);
  clock.reset();
  assert.equal(clock.ready(10), true);
});

test('each camera error says what went wrong and that touch and mouse still work', () => {
  const kinds = ['NotAllowedError', 'NotFoundError', 'NotReadableError', 'unsupported', 'load', 'play', 'SomethingElse', undefined];
  const messages = kinds.map(cameraErrorMessage);
  for (const message of messages) {
    assert.match(message, /^Hand input: /);
    assert.match(message, /Touch and mouse still work\.$/);
  }
  assert.equal(new Set(messages).size, messages.length, 'each cause has its own message');
  assert.match(cameraErrorMessage('NotAllowedError'), /blocked.*allow the camera/i);
  assert.equal(cameraErrorMessage('SecurityError'), cameraErrorMessage('NotAllowedError'));
  assert.equal(cameraErrorMessage('OverconstrainedError'), cameraErrorMessage('NotFoundError'));
  assert.match(cameraErrorMessage('load'), /vendor\/mediapipe\//);
  assert.match(cameraErrorMessage('unsupported'), /HTTPS/);
  assert.match(cameraErrorMessage('SomethingElse'), /\(SomethingElse\)/);
});

test('drop reports a visible hand as lost, with whether it was held', () => {
  const gestures = createGestures();
  for (let t = 0; t <= 400; t += 33) gestures.update(frame(t, PINCHED));
  assert.equal(gestures.getGrip(), 'held');
  const lost = gestures.drop();
  assert.deepEqual(names(lost), ['hand:lost']);
  assert.deepEqual(lost[0].detail, { held: true });
  assert.deepEqual(gestures.getState(), { visible: false, pinch: null, point: null, wristTurn: null, size: null, hold: 0 });
  assert.equal(gestures.getGrip(), 'open');
  assert.deepEqual(gestures.drop(), [], 'nothing to drop the second time');
});

test('after drop, the hand comes back without a release or a stray tap', () => {
  const gestures = createGestures();
  gestures.update(frame(0, PINCHED));
  gestures.drop();
  assert.deepEqual(names(gestures.update(frame(9000, OPEN))), []);
});

test('drop keeps the low-light tip shown once, and restarts its count at the next frame', () => {
  const gestures = createGestures();
  const first = [];
  for (let t = 0; t < 3500; t += 33) first.push(...gestures.update(frame(t, null)));
  assert.deepEqual(names(first), ['hint:shown']);
  gestures.drop();
  const later = [];
  for (let t = 60000; t < 66000; t += 33) later.push(...gestures.update(frame(t, null)));
  assert.deepEqual(names(later), [], 'the tip shows at most once per start');

  const fresh = createGestures();
  for (let t = 0; t < 2000; t += 33) fresh.update(frame(t, null));
  fresh.drop();
  const resumed = [];
  for (let t = 50000; t < 50000 + LOW_LIGHT_MS + 100; t += 33) resumed.push(...fresh.update(frame(t, null)).map((e) => ({ ...e, t })));
  assert.equal(resumed.length, 1);
  assert.ok(resumed[0].t >= 50000 + LOW_LIGHT_MS, 'the count starts again after the camera comes back');
});
