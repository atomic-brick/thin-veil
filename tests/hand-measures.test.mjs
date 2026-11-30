import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  isHand, mirrorLandmarks, pinchPoint, pinchRatio, wrapAngle, wristAngle,
} from '../sdk/hand/core.js';
import { ASPECT, BASE_TURN, OPEN, OPEN_RATIO, PINCHED, handLandmarks } from './fixtures/hand-make-fixtures.mjs';

const close = (actual, expected, tolerance = 1e-9) => {
  assert.ok(Math.abs(actual - expected) <= tolerance, `expected ${expected}, got ${actual}`);
};

test('pinch ratio is thumb-to-index distance over wrist-to-middle-base distance', () => {
  close(pinchRatio(handLandmarks(OPEN), ASPECT), OPEN_RATIO);
  close(pinchRatio(handLandmarks(PINCHED), ASPECT), 0.1);
  close(pinchRatio(handLandmarks({ ...OPEN, ratio: 0.3, size: 0.4 }), ASPECT), 0.3);
});

test('pinch ratio stays the same when the hand turns, once x is scaled by the video aspect', () => {
  for (const turn of [-1.2, -0.4, 0.5, 1.5]) {
    close(pinchRatio(handLandmarks({ ...PINCHED, turn }), ASPECT), 0.1);
  }
});

test('pinch ratio scales x by the video aspect', () => {
  // The wrist to middle base gap is vertical (0.2 tall) and the thumb to index gap is horizontal (0.1 wide).
  const landmarks = handLandmarks(OPEN).map(() => ({ x: 0.5, y: 0.5 }));
  landmarks[0] = { x: 0.5, y: 0.8 };
  landmarks[9] = { x: 0.5, y: 0.6 };
  landmarks[4] = { x: 0.4, y: 0.5 };
  landmarks[8] = { x: 0.5, y: 0.5 };
  close(pinchRatio(landmarks, 1), 0.5);
  close(pinchRatio(landmarks, 0.5), 0.25);
  close(pinchRatio(landmarks), 0.5);
});

test('pinch ratio is Infinity for a hand of zero size', () => {
  const flat = handLandmarks(OPEN).map(() => ({ x: 0.5, y: 0.5 }));
  assert.equal(pinchRatio(flat), Infinity);
});

test('wrist angle follows the index base to pinky base line', () => {
  close(wristAngle(handLandmarks(OPEN), ASPECT), BASE_TURN);
  close(wristAngle(handLandmarks({ ...OPEN, turn: 0.6 }), ASPECT), BASE_TURN + 0.6);
  close(wristAngle(handLandmarks({ ...OPEN, turn: -0.9 }), ASPECT), BASE_TURN - 0.9);
});

test('pinch point is the middle of the thumb tip and index tip, clamped to 0..1', () => {
  const landmarks = handLandmarks(PINCHED);
  const point = pinchPoint(landmarks);
  close(point.x, (landmarks[4].x + landmarks[8].x) / 2);
  close(point.y, (landmarks[4].y + landmarks[8].y) / 2);
  const outside = handLandmarks({ ...PINCHED, x: -0.5, y: 1.6 });
  assert.deepEqual(pinchPoint(outside), { x: 0, y: 1 });
});

test('mirroring flips x, keeps the pinch ratio and mirrors the wrist angle', () => {
  const landmarks = handLandmarks({ ...OPEN, x: 0.3, turn: 0.4 });
  const mirrored = mirrorLandmarks(landmarks);
  close(mirrored[0].x, 1 - landmarks[0].x);
  close(mirrored[0].y, landmarks[0].y);
  close(pinchRatio(mirrored, ASPECT), pinchRatio(landmarks, ASPECT));
  close(wristAngle(mirrored, ASPECT), wrapAngle(Math.PI - wristAngle(landmarks, ASPECT)));
  close(pinchPoint(mirrored).x, 1 - pinchPoint(landmarks).x);
});

test('wrapAngle keeps angles in -PI..PI', () => {
  close(wrapAngle(0.5), 0.5);
  close(wrapAngle(Math.PI * 1.5), -Math.PI / 2);
  close(wrapAngle(-Math.PI * 1.5), Math.PI / 2);
  close(wrapAngle(Math.PI * 4 + 0.1), 0.1);
  assert.equal(wrapAngle(-Math.PI), Math.PI);
});

test('isHand needs 21 landmarks with numeric x and y', () => {
  assert.equal(isHand(handLandmarks(OPEN)), true);
  assert.equal(isHand(null), false);
  assert.equal(isHand(handLandmarks(OPEN).slice(0, 20)), false);
  const broken = handLandmarks(OPEN);
  broken[3] = { x: Number.NaN, y: 0.5 };
  assert.equal(isHand(broken), false);
});
