// Tests for the hand classifier: pinch, tap, hold, release and getState.
// Frames come from the synthetic fixtures or are made inline.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  HOLD_MS, PINCH_CLOSE, PINCH_OPEN, TAP_MOVE_PX, createGestures, pinchPoint, pinchStrength,
} from '../sdk/hand/core.js';
import {
  ASPECT, BASE_TURN, OPEN, OPEN_RATIO, PINCHED, SCREEN, handLandmarks, readFixture,
} from './fixtures/hand-make-fixtures.mjs';

function play(name) {
  const fixture = readFixture(name);
  const gestures = createGestures({ mirrored: fixture.mirrored });
  const events = [];
  for (const frame of fixture.frames) {
    const found = gestures.update({ ...frame, ...fixture.screen, aspect: fixture.aspect });
    for (const event of found) events.push({ ...event, time: frame.time });
  }
  return { events, names: events.map((e) => e.name), gestures, fixture };
}

function frame(time, pose, extra = {}) {
  return { time, landmarks: pose && handLandmarks(pose), ...SCREEN, aspect: ASPECT, ...extra };
}

const names = (events) => events.map((e) => e.name);

const near = (actual, expected, tolerance) => {
  assert.ok(Math.abs(actual - expected) <= tolerance, `expected ${expected} +/- ${tolerance}, got ${actual}`);
};

test('thresholds match the spec', () => {
  assert.equal(PINCH_CLOSE, 0.25);
  assert.equal(PINCH_OPEN, 0.4);
  assert.equal(HOLD_MS, 300);
  assert.equal(TAP_MOVE_PX, 8);
});

test('a quick pinch is one tap at the pinch point, with no hold or release', () => {
  const { names: found, events } = play('hand-quick-pinch');
  assert.deepEqual(found, ['hand:tapped']);
  const expected = pinchPoint(handLandmarks(OPEN));
  near(events[0].detail.point.x, expected.x, 0.01);
  near(events[0].detail.point.y, expected.y, 0.01);
});

test('a held pinch is held after 300 ms, then released when the hand opens', () => {
  const { names: found, events, fixture } = play('hand-held-pinch');
  assert.deepEqual(found, ['hand:held', 'hand:released']);
  // Frames 10 to 12 close the fingers. Frame 12 is the first one below 0.25.
  const wait = events[0].time - fixture.frames[12].time;
  assert.ok(wait >= HOLD_MS && wait < HOLD_MS + 34, `held should come 300 ms after the pinch, came after ${wait} ms`);
  for (const e of events) {
    assert.ok(e.detail.point.x >= 0 && e.detail.point.x <= 1 && e.detail.point.y >= 0 && e.detail.point.y <= 1, e.name);
  }
});

test('an open hand moving and turning triggers nothing', () => {
  assert.deepEqual(play('hand-open-hand').names, []);
});

test('a pinch that moves 8 px or more and opens quickly is not a tap', () => {
  assert.deepEqual(play('hand-drag-pinch').names, []);
});

test('fingers hovering between the two thresholds trigger nothing', () => {
  assert.deepEqual(play('hand-hover-pinch').names, []);
});

test('hysteresis: closes below 0.25, opens above 0.40, keeps its state between', () => {
  const gestures = createGestures();
  gestures.update(frame(0, { ...OPEN, ratio: 0.3 }));
  assert.equal(gestures.getGrip(), 'open');
  gestures.update(frame(33, { ...OPEN, ratio: 0.2 }));
  assert.equal(gestures.getGrip(), 'pinched');
  gestures.update(frame(66, { ...OPEN, ratio: 0.38 }));
  assert.equal(gestures.getGrip(), 'pinched');
  gestures.update(frame(99, { ...OPEN, ratio: 0.42 }));
  assert.equal(gestures.getGrip(), 'open');
  gestures.update(frame(132, { ...OPEN, ratio: 0.27 }));
  assert.equal(gestures.getGrip(), 'open');
});

test('a pinch opening before 300 ms is a tap, and one kept 300 ms is held then released', () => {
  const quick = createGestures();
  quick.update(frame(0, PINCHED));
  quick.update(frame(150, PINCHED));
  assert.deepEqual(names(quick.update(frame(299, OPEN))), ['hand:tapped']);

  const slow = createGestures();
  slow.update(frame(0, PINCHED));
  assert.deepEqual(names(slow.update(frame(299, PINCHED))), []);
  assert.deepEqual(names(slow.update(frame(300, PINCHED))), ['hand:held']);
  assert.equal(slow.getGrip(), 'held');
  assert.deepEqual(names(slow.update(frame(333, OPEN))), ['hand:released']);
  assert.equal(slow.getGrip(), 'open');
});

test('held and released are reported once, however long the pinch lasts', () => {
  const gestures = createGestures();
  const found = [];
  for (let t = 0; t <= 3000; t += 33) found.push(...names(gestures.update(frame(t, PINCHED))));
  found.push(...names(gestures.update(frame(3033, OPEN))));
  found.push(...names(gestures.update(frame(3066, OPEN))));
  assert.deepEqual(found, ['hand:held', 'hand:released']);
});

test('a tap needs the point to move less than 8 px', () => {
  const run = (px) => {
    const gestures = createGestures();
    gestures.update(frame(0, PINCHED));
    gestures.update(frame(50, { ...PINCHED, x: PINCHED.x + px / SCREEN.width }));
    return names(gestures.update(frame(100, { ...OPEN, x: OPEN.x + px / SCREEN.width })));
  };
  assert.deepEqual(run(7), ['hand:tapped']);
  assert.deepEqual(run(9), []);
});

test('a tap measures movement in screen pixels, so a tall screen counts vertical moves more', () => {
  const run = (screen) => {
    const gestures = createGestures();
    gestures.update(frame(0, PINCHED, screen));
    gestures.update(frame(50, { ...PINCHED, y: PINCHED.y + 0.01 }, screen));
    return names(gestures.update(frame(100, OPEN, screen)));
  };
  assert.deepEqual(run({ width: 390, height: 600 }), ['hand:tapped'], '6 px');
  assert.deepEqual(run({ width: 390, height: 1000 }), [], '10 px');
});

test('opening the fingers does not count as movement of the tap', () => {
  const gestures = createGestures();
  gestures.update(frame(0, PINCHED));
  assert.deepEqual(names(gestures.update(frame(50, { ...OPEN, x: OPEN.x + 0.2 }))), ['hand:tapped']);
});

test('getState starts hidden, then reports pinch, point and wrist turn', () => {
  const gestures = createGestures();
  assert.deepEqual(gestures.getState(), { visible: false, pinch: null, point: null, wristTurn: null, size: null, hold: 0 });
  gestures.update(frame(0, OPEN));
  const state = gestures.getState();
  assert.deepEqual(Object.keys(state), ['visible', 'pinch', 'point', 'wristTurn', 'size', 'hold']);
  assert.equal(state.visible, true);
  assert.equal(state.pinch, 0, 'an open hand is not pinching');
  near(state.wristTurn, BASE_TURN, 1e-9);
  assert.deepEqual(state.point, pinchPoint(handLandmarks(OPEN)));
  state.point.x = 99;
  assert.notEqual(gestures.getState().point.x, 99, 'getState returns a copy');
});

test('pinch strength is 1 at or below 0.25, 0 at or above 0.40, and a straight line between', () => {
  assert.equal(pinchStrength(0), 1);
  assert.equal(pinchStrength(0.1), 1);
  assert.equal(pinchStrength(PINCH_CLOSE), 1);
  assert.equal(pinchStrength(PINCH_OPEN), 0);
  assert.equal(pinchStrength(0.9), 0);
  assert.equal(pinchStrength(Infinity), 0);
  near(pinchStrength(0.325), 0.5, 1e-9);
  near(pinchStrength(0.3), (0.4 - 0.3) / 0.15, 1e-9);
});

test('getState().pinch is 0..1 and high when pinched', () => {
  const gestures = createGestures();
  const at = (ratio) => {
    gestures.update(frame(0, { ...OPEN, ratio }));
    return gestures.getState().pinch;
  };
  assert.equal(at(OPEN_RATIO), 0, 'open hand');
  assert.equal(at(0.5), 0);
  assert.equal(at(0.1), 1, 'pinched');
  near(at(0.325), 0.5, 1e-6);
  const state = play('hand-held-pinch');
  assert.equal(state.gestures.getState().pinch, 0, 'the fixture ends with an open hand');
});

test('pinch follows the fixtures: 1 while pinched, 0 while open, between 0 and 1 in the hover band', () => {
  const strengths = (name) => {
    const fixture = readFixture(name);
    const gestures = createGestures();
    return fixture.frames.map((f) => {
      gestures.update({ ...f, ...fixture.screen, aspect: fixture.aspect });
      return gestures.getState().pinch;
    });
  };
  const held = strengths('hand-held-pinch');
  assert.equal(Math.max(...held), 1);
  assert.equal(held[0], 0);
  assert.equal(held.filter((v) => v === 1).length >= 30, true);
  const hover = strengths('hand-hover-pinch').slice(14, 50);
  assert.ok(hover.every((v) => v > 0 && v < 1), 'inside the band the pinch is neither 0 nor 1');
});

test('a mirrored webcam mirrors the point', () => {
  const gestures = createGestures({ mirrored: true });
  gestures.update(frame(0, { ...OPEN, x: 0.3 }));
  const plain = pinchPoint(handLandmarks({ ...OPEN, x: 0.3 }));
  near(gestures.getState().point.x, 1 - plain.x, 1e-9);
  near(gestures.getState().point.y, plain.y, 1e-9);
});

test('frames without a valid hand are ignored before a hand is seen', () => {
  const gestures = createGestures();
  assert.deepEqual(gestures.update(frame(0, null)), []);
  assert.deepEqual(gestures.update({ time: 33, landmarks: [{ x: 0.5, y: 0.5 }] }), []);
  assert.equal(gestures.getState().visible, false);
});

test('reset forgets a pinch in progress', () => {
  const gestures = createGestures();
  gestures.update(frame(0, PINCHED));
  assert.equal(gestures.getGrip(), 'pinched');
  gestures.reset();
  assert.equal(gestures.getGrip(), 'open');
  assert.deepEqual(names(gestures.update(frame(50, OPEN))), []);
});
