// Tests for the rest of the hand classifier: use (wrist turn while held), lost,
// the low-light tip and the smoothed wrist turn.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  LOST_MS, LOW_LIGHT_MS, LOW_LIGHT_TEXT, TURN_SMOOTHING_MS, USE_TURN_RAD, createGestures, smoothAngle,
} from '../sdk/hand/core.js';
import {
  ASPECT, BASE_TURN, OPEN, OPEN_RATIO, PINCHED, SCREEN, handLandmarks, readFixture,
} from './fixtures/hand-make-fixtures.mjs';

const DEG = Math.PI / 180;

function play(name) {
  const fixture = readFixture(name);
  const gestures = createGestures({ mirrored: fixture.mirrored });
  const events = [];
  for (const frame of fixture.frames) {
    for (const event of gestures.update({ ...frame, ...fixture.screen, aspect: fixture.aspect })) {
      events.push({ ...event, time: frame.time });
    }
  }
  return { events, names: events.map((e) => e.name), fixture };
}

function frame(time, pose, extra = {}) {
  return { time, landmarks: pose && handLandmarks(pose), ...SCREEN, aspect: ASPECT, ...extra };
}

const names = (events) => events.map((e) => e.name);

const near = (actual, expected, tolerance) => {
  assert.ok(Math.abs(actual - expected) <= tolerance, `expected ${expected} +/- ${tolerance}, got ${actual}`);
};

/** A classifier that has held a pinch at `pose`, and the time of the next frame. */
function held(pose = PINCHED) {
  const gestures = createGestures();
  let t = 0;
  for (; t <= 400; t += 33) gestures.update(frame(t, pose));
  assert.equal(gestures.getGrip(), 'held');
  return { gestures, t };
}

/** Events while a held hand turns by `radians` from a turn of `base` and stays there for 12 frames. */
function turnBy(radians, base = 0) {
  const { gestures, t } = held({ ...PINCHED, turn: base });
  const found = [];
  for (let i = 0; i < 12; i++) found.push(...gestures.update(frame(t + i * 33, { ...PINCHED, turn: base + radians })));
  return found;
}

/** The same frame as the camera sees it in a mirror. */
function flip(f) {
  return f.landmarks ? { ...f, landmarks: f.landmarks.map((p) => ({ x: 1 - p.x, y: p.y })) } : f;
}

test('thresholds match the spec', () => {
  near(USE_TURN_RAD, 25 * DEG, 1e-12);
  assert.equal(LOST_MS, 500);
  assert.equal(LOW_LIGHT_MS, 3000);
  assert.equal(TURN_SMOOTHING_MS, 50);
  assert.equal(LOW_LIGHT_TEXT, 'More light helps hand tracking. Touch and mouse always work.');
});

test('a wrist turn of 40 degrees while held is one use between held and released', () => {
  const { names: found, events } = play('hand-wrist-turn');
  assert.deepEqual(found, ['hand:held', 'hand:used', 'hand:released']);
  const used = events[1];
  assert.ok(used.detail.turn > USE_TURN_RAD && used.detail.turn < 0.62, `turn was ${used.detail.turn}`);
  assert.ok(used.detail.point.x >= 0 && used.detail.point.x <= 1 && used.detail.point.y >= 0 && used.detail.point.y <= 1);
  assert.ok(used.time > events[0].time && used.time < events[2].time);
});

test('a turn over 25 degrees is used, and one under 25 degrees is not', () => {
  assert.deepEqual(names(turnBy(24 * DEG)), []);
  const over = turnBy(26 * DEG);
  assert.deepEqual(names(over), ['hand:used']);
  near(over[0].detail.turn, 26 * DEG, 1.5 * DEG);
});

test('turning the other way gives a negative turn', () => {
  const found = turnBy(-30 * DEG);
  assert.deepEqual(names(found), ['hand:used']);
  assert.ok(found[0].detail.turn < -USE_TURN_RAD);
});

test('each further 25 degrees of turning is another use', () => {
  const { gestures, t } = held();
  const found = [];
  for (let i = 0; i < 12; i++) found.push(...gestures.update(frame(t + i * 33, { ...PINCHED, turn: 0.5 })));
  for (let i = 12; i < 24; i++) found.push(...gestures.update(frame(t + i * 33, { ...PINCHED, turn: 1.0 })));
  assert.deepEqual(names(found), ['hand:used', 'hand:used']);
});

test('a turn is measured the short way round across the +/-PI edge', () => {
  const found = turnBy(0.5, Math.PI - 0.2 - BASE_TURN);
  assert.deepEqual(names(found), ['hand:used']);
  near(found[0].detail.turn, 0.5, 0.1);
});

test('a pinch that is not held yet is not used, and neither is an open hand', () => {
  const pinching = createGestures();
  pinching.update(frame(0, PINCHED));
  const found = [];
  for (let t = 33; t < 250; t += 33) found.push(...pinching.update(frame(t, { ...PINCHED, turn: 0.9 })));
  assert.deepEqual(names(found), []);
  assert.equal(pinching.getGrip(), 'pinched');

  const open = createGestures();
  const openFound = [];
  for (let i = 0; i < 30; i++) openFound.push(...open.update(frame(i * 33, { ...OPEN, turn: i * 0.1 })));
  assert.deepEqual(names(openFound), []);
});

test('a turn before the hold is not counted after it', () => {
  const gestures = createGestures();
  gestures.update(frame(0, PINCHED));
  for (let t = 33; t < 290; t += 33) gestures.update(frame(t, { ...PINCHED, turn: 0.8 }));
  const found = [];
  for (let t = 290; t < 700; t += 33) found.push(...gestures.update(frame(t, { ...PINCHED, turn: 0.8 })));
  assert.deepEqual(names(found), ['hand:held']);
});

test('a mirrored camera gives the same events as the scene it mirrors', () => {
  const plain = createGestures();
  const mirror = createGestures({ mirrored: true });
  const a = [];
  const b = [];
  for (let i = 0; i < 40; i++) {
    const pose = { ...PINCHED, turn: i < 14 ? 0 : 26 * DEG };
    const f = frame(i * 33, pose);
    a.push(...plain.update(f));
    b.push(...mirror.update(flip(f)));
  }
  assert.deepEqual(names(a), ['hand:held', 'hand:used']);
  assert.deepEqual(names(b), names(a));
  near(b[1].detail.turn, a[1].detail.turn, 1e-9);
  near(b[1].detail.point.x, a[1].detail.point.x, 1e-9);
  near(mirror.getState().wristTurn, plain.getState().wristTurn, 1e-9);
});

test('the hand is lost after 500 ms without a hand, once, and the state is cleared', () => {
  const gestures = createGestures();
  gestures.update(frame(0, OPEN));
  assert.deepEqual(names(gestures.update(frame(100, null))), []);
  assert.equal(gestures.getState().visible, true, 'one missed frame keeps the hand');
  assert.equal(gestures.getState().pinch, 0, 'the last values stay until the hand is lost');
  assert.deepEqual(names(gestures.update(frame(499, null))), []);
  const lost = gestures.update(frame(500, null));
  assert.deepEqual(names(lost), ['hand:lost']);
  assert.deepEqual(lost[0].detail, { held: false });
  assert.deepEqual(gestures.getState(), { visible: false, pinch: null, point: null, wristTurn: null, size: null, hold: 0 });
  assert.deepEqual(names(gestures.update(frame(533, null))), []);
  assert.deepEqual(names(gestures.update(frame(2000, null))).filter((n) => n === 'hand:lost'), []);
});

test('hand-lost fixture: one hand:lost, and the hand is seen again afterwards', () => {
  const { names: found, events, fixture } = play('hand-lost');
  assert.deepEqual(found, ['hand:lost']);
  const lastSeen = fixture.frames[14].time;
  const wait = events[0].time - lastSeen;
  assert.ok(wait >= LOST_MS && wait < LOST_MS + 34, `lost after ${wait} ms`);
});

test('a hand lost while held reports held, and does not report a release', () => {
  const { gestures, t } = held();
  const lost = [];
  for (let i = 0; i < 20; i++) lost.push(...gestures.update(frame(t + i * 33, null)));
  assert.deepEqual(names(lost), ['hand:lost']);
  assert.deepEqual(lost[0].detail, { held: true });
  assert.equal(gestures.getGrip(), 'open');
  const back = gestures.update(frame(t + 700, OPEN));
  assert.deepEqual(names(back), [], 'an open hand coming back is not a release');
  gestures.update(frame(t + 733, PINCHED));
  assert.deepEqual(names(gestures.update(frame(t + 766, OPEN))), ['hand:tapped'], 'the pinch works again');
});

test('a missed detection during a hold does not break it', () => {
  assert.deepEqual(play('hand-dropout-hold').names, ['hand:held', 'hand:released']);
});

test('a gap of 499 ms in a pinch keeps it, and 500 ms drops it', () => {
  const run = (gap) => {
    const gestures = createGestures();
    const found = [];
    found.push(...gestures.update(frame(0, PINCHED)));
    found.push(...gestures.update(frame(gap, null)));
    found.push(...gestures.update(frame(gap + 33, PINCHED)));
    found.push(...gestures.update(frame(gap + 66, OPEN)));
    return names(found);
  };
  assert.deepEqual(run(499), ['hand:held', 'hand:released'], 'the pinch had lasted 532 ms when the fingers opened');
  assert.deepEqual(run(500), ['hand:lost', 'hand:tapped'], 'the hand was lost, and the pinch that followed is a new quick pinch');
});

test('no hand for 3 seconds after the camera starts shows the low-light tip once', () => {
  const { names: found, events, fixture } = play('hand-no-hand');
  assert.deepEqual(found, ['hint:shown']);
  assert.deepEqual(events[0].detail, { kind: 'camera', text: LOW_LIGHT_TEXT });
  const wait = events[0].time - fixture.frames[0].time;
  assert.ok(wait >= LOW_LIGHT_MS && wait < LOW_LIGHT_MS + 34, `the tip came after ${wait} ms`);
});

test('the low-light tip counts from the first frame, whatever the clock says', () => {
  const gestures = createGestures();
  const found = [];
  for (let t = 50000; t < 54000; t += 33) found.push(...gestures.update(frame(t, null)).map((e) => ({ ...e, time: t })));
  assert.equal(found.length, 1);
  assert.ok(found[0].time >= 53000 && found[0].time < 53034, `the tip came at ${found[0].time}`);
});

test('the low-light tip counts from the last time a hand was seen', () => {
  const gestures = createGestures();
  gestures.update(frame(0, OPEN));
  const found = [];
  for (let t = 33; t < 3600; t += 33) found.push(...gestures.update(frame(t, null)).map((e) => ({ ...e, time: t })));
  assert.deepEqual(names(found), ['hand:lost', 'hint:shown']);
  assert.ok(found[1].time >= 3000 && found[1].time < 3034, `the tip came at ${found[1].time}`);
});

test('there is no low-light tip while the hand is seen, or after a short gap', () => {
  assert.deepEqual(play('hand-open-hand').names, []);
  assert.ok(!play('hand-lost').names.includes('hint:shown'));
  const gestures = createGestures();
  const found = [];
  for (let t = 0; t < 20000; t += 33) found.push(...gestures.update(frame(t, t % 2900 < 2400 ? OPEN : null)));
  assert.ok(!names(found).includes('hint:shown'), 'a hand seen every 2.9 s is not low light');
});

test('the low-light tip shows once, and again after a new start', () => {
  const gestures = createGestures();
  const first = [];
  for (let t = 0; t < 9000; t += 33) first.push(...gestures.update(frame(t, null)));
  assert.deepEqual(names(first), ['hint:shown']);
  gestures.reset();
  const second = [];
  for (let t = 20000; t < 24000; t += 33) second.push(...gestures.update(frame(t, null)));
  assert.deepEqual(names(second), ['hint:shown']);
});

test('smoothAngle follows the exponential filter', () => {
  assert.equal(smoothAngle(null, 1.2, 33), 1.2);
  assert.equal(smoothAngle(0.4, 1, 0), 0.4);
  assert.equal(smoothAngle(0.4, 1, -50), 0.4, 'time never runs backwards');
  near(smoothAngle(0, 1, 50), 1 - Math.exp(-1), 1e-12);
  near(smoothAngle(0, 1, 1000 / 30), 1 - Math.exp(-(1000 / 30) / TURN_SMOOTHING_MS), 1e-12);
  near(smoothAngle(0, 1, 5000), 1, 1e-6);
  near(smoothAngle(0, 1, 100, 100), 1 - Math.exp(-1), 1e-12);
});

test('smoothAngle crosses the +/-PI edge the short way', () => {
  const gap = 2 * Math.PI - 6; // from 3.0 to -3.0 through PI
  near(smoothAngle(3.0, -3.0, 5000), -3.0, 1e-6);
  near(smoothAngle(3.0, -3.0, 50 * Math.log(4 / 3)), 3.0 + 0.25 * gap, 1e-9);
  near(smoothAngle(3.0, -3.0, 50 * Math.log(4)), 3.0 + 0.75 * gap - 2 * Math.PI, 1e-9);
  near(smoothAngle(-3.0, 3.0, 5000), 3.0, 1e-6);
  near(smoothAngle(-3.0, 3.0, 50 * Math.log(4)), -3.0 - 0.75 * gap + 2 * Math.PI, 1e-9);
});

test('wristTurn in getState lags a sudden turn, then catches up', () => {
  const gestures = createGestures();
  gestures.update(frame(0, OPEN));
  near(gestures.getState().wristTurn, BASE_TURN, 1e-9);
  gestures.update(frame(1000 / 30, { ...OPEN, turn: 0.5 }));
  const first = gestures.getState().wristTurn - BASE_TURN;
  near(first, 0.5 * (1 - Math.exp(-(1000 / 30) / 50)), 1e-6);
  for (let i = 2; i < 20; i++) gestures.update(frame((i * 1000) / 30, { ...OPEN, turn: 0.5 }));
  near(gestures.getState().wristTurn - BASE_TURN, 0.5, 1e-3);
});
