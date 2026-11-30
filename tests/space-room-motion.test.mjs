// Tests for the walking area, clamping, eye height and animation timing.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { walkingArea, clampToArea, eyeHeight, PLAYER_RADIUS } from '../sdk/space/core/room.js';
import { easeInOut, progressAt, openPose, turnAngle, pulseScale, OPEN_MS, PULSE_MS } from '../sdk/space/core/motion.js';

const near = (actual, expected, message) => assert.ok(Math.abs(actual - expected) < 1e-9, `${message ?? ''} ${actual} is not ${expected}`);

test('the walking area is the floor inside a plain room, or a room model\'s bounds', () => {
  assert.deepEqual(walkingArea({ size: [4, 2.6, 3] }), { minX: -2, maxX: 2, minZ: -1.5, maxZ: 1.5 });
  assert.deepEqual(walkingArea({ model: 'assets/scan.glb', bounds: [3.6, 3], position: [1, 0, 1] }), { minX: -1.8, maxX: 1.8, minZ: -1.5, maxZ: 1.5 });
});

test('the camera stays 0.3 m inside the walking area', () => {
  const area = walkingArea({ size: [4, 2.6, 3] });
  assert.equal(PLAYER_RADIUS, 0.3);
  assert.deepEqual(clampToArea({ x: 0.5, z: -1 }, area), { x: 0.5, z: -1 });
  assert.deepEqual(clampToArea({ x: 5, z: -9 }, area), { x: 1.7, z: -1.2 });
  assert.deepEqual(clampToArea({ x: -1.75, z: 1.25 }, area), { x: -1.7, z: 1.2 });
  assert.deepEqual(clampToArea({ x: 1, z: 1 }, { minX: -0.2, maxX: 0.2, minZ: -1, maxZ: 1 }), { x: 0, z: 0.7 }, 'too narrow: the middle');
  assert.deepEqual(clampToArea({ x: Number.NaN, z: undefined }, area), { x: 0, z: 0 });
  assert.deepEqual(clampToArea(null, area), { x: 0, z: 0 });
});

test('eye height is 1.5 m standing and 1.2 m seated', () => {
  assert.equal(eyeHeight({ seated: false }), 1.5);
  assert.equal(eyeHeight({ seated: true }), 1.2);
  assert.equal(eyeHeight(undefined), 1.5);
});

test('easing starts and stops smoothly and stays between 0 and 1', () => {
  assert.equal(easeInOut(0), 0);
  assert.equal(easeInOut(1), 1);
  near(easeInOut(0.5), 0.5);
  assert.equal(easeInOut(-1), 0);
  assert.equal(easeInOut(2), 1);
  let previous = 0;
  for (let t = 0.05; t <= 1; t += 0.05) {
    assert.ok(easeInOut(t) >= previous);
    previous = easeInOut(t);
  }
  assert.ok(easeInOut(0.1) < 0.1, 'slow at the start');
});

test('animations take their time, and reduce motion jumps to the end', () => {
  assert.equal(progressAt(1000, 1000, OPEN_MS), 0);
  near(progressAt(1000, 1000 + OPEN_MS / 2, OPEN_MS), 0.5);
  assert.equal(progressAt(1000, 1000 + OPEN_MS, OPEN_MS), 1);
  assert.equal(progressAt(1000, 500, OPEN_MS), 0, 'before it starts');
  assert.equal(progressAt(1000, 1000, OPEN_MS, true), 1);
});

test('a door swings about its axis, and a drawer slides along its own axes', () => {
  const door = openPose({}, 1);
  assert.deepEqual(door.axis, [0, 1, 0]);
  near(door.angle, Math.PI / 2);
  assert.deepEqual(door.offset, [0, 0, 0]);
  near(openPose({ angle: -120, axis: 'x' }, 0.5).angle, -Math.PI / 3);
  assert.deepEqual(openPose({ angle: -120, axis: 'x' }, 1).axis, [1, 0, 0]);
  assert.equal(openPose({}, 0).angle, 0);
  const drawer = openPose({ slide: [0, 0, 0.3] }, 0.5);
  assert.equal(drawer.angle, 0);
  near(drawer.offset[2], 0.15);
});

test('a turn goes one step clockwise and keeps going the same way when the value wraps', () => {
  near(turnAngle(4, 0, 1, 1), -Math.PI / 2);
  near(turnAngle(4, 0, 1, 0.5), -Math.PI / 4);
  near(turnAngle(4, 3, 4, 0), (-3 * Math.PI) / 2);
  near(turnAngle(4, 3, 4, 1), -2 * Math.PI, 'from value 3 on to 0, still clockwise');
  near(turnAngle(4, 4, 5, 0), 0, 'the next turn starts where the last one ended, a full turn later');
});

test('a hotspot marker swells once every 2 seconds, and not at all with reduce motion', () => {
  assert.equal(PULSE_MS, 2000);
  near(pulseScale(0), 1);
  near(pulseScale(PULSE_MS / 2), 1.25);
  near(pulseScale(PULSE_MS), 1);
  near(pulseScale(300), pulseScale(300 + PULSE_MS));
  for (let t = 0; t < 4000; t += 50) {
    assert.ok(pulseScale(t) >= 1 && pulseScale(t) <= 1.25);
    assert.equal(pulseScale(t, true), 1);
  }
});
