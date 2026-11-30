// Tests for the built-in shapes: each pose turns the unit shape into a shape
// of the given size, and a plane faces across its 0 size.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SHAPES, shapePose } from '../sdk/space/core/shapes.js';
import { rotate, axisAngle, multiply } from '../sdk/space/core/math.js';

/** The corners of each unit shape's bounding box, and its facing for a plane. */
const UNIT_CORNERS = [-0.5, 0.5].flatMap((x) => [-0.5, 0.5].flatMap((y) => [-0.5, 0.5].map((z) => [x, y, z])));
const UNIT_PLANE = [-0.5, 0.5].flatMap((x) => [-0.5, 0.5].map((y) => [x, y, 0]));

/** Applies a pose the way Three.js does: scale first, then rotation about x, y and z (Euler order XYZ). */
function apply({ scale, rotation }, point) {
  const q = multiply(multiply(axisAngle([1, 0, 0], rotation[0]), axisAngle([0, 1, 0], rotation[1])), axisAngle([0, 0, 1], rotation[2]));
  return rotate(q, [point[0] * scale[0], point[1] * scale[1], point[2] * scale[2]]);
}

function extent(points) {
  return [0, 1, 2].map((axis) => Math.max(...points.map((p) => p[axis])) - Math.min(...points.map((p) => p[axis])));
}

const near = (actual, expected, message) => actual.forEach((value, k) => assert.ok(Math.abs(value - expected[k]) < 1e-9, `${message}: [${actual}] is not [${expected}]`));

test('the shapes are box, cylinder, sphere and plane', () => {
  assert.deepEqual([...SHAPES], ['box', 'cylinder', 'sphere', 'plane']);
});

test('a box, cylinder and sphere fill their size, centered, without turning', () => {
  for (const shape of ['box', 'cylinder', 'sphere']) {
    const pose = shapePose(shape, [0.4, 1.8, 0.25]);
    assert.deepEqual(pose.rotation, [0, 0, 0], shape);
    const corners = UNIT_CORNERS.map((point) => apply(pose, point));
    near(extent(corners), [0.4, 1.8, 0.25], shape);
    near(corners.reduce((sum, p) => sum.map((s, k) => s + p[k] / corners.length), [0, 0, 0]), [0, 0, 0], `${shape} center`);
  }
});

test('a plane faces across its 0 size, with its other sizes as given', () => {
  const cases = [
    { size: [0.6, 0.4, 0], facing: [0, 0, 1] },
    { size: [1.2, 0, 0.8], facing: [0, 1, 0] },
    { size: [0, 0.5, 0.4], facing: [1, 0, 0] },
  ];
  for (const { size, facing } of cases) {
    const pose = shapePose('plane', size);
    near(extent(UNIT_PLANE.map((point) => apply(pose, point))), size, `plane ${size}`);
    const normal = rotate(multiply(multiply(axisAngle([1, 0, 0], pose.rotation[0]), axisAngle([0, 1, 0], pose.rotation[1])), axisAngle([0, 0, 1], pose.rotation[2])), [0, 0, 1]);
    near(normal.map(Math.abs), facing, `plane ${size} facing`);
    assert.ok(pose.scale.every((s) => s > 0), 'no 0 scale, so the plane keeps a usable matrix');
  }
});
