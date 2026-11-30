// Tests for the hand marker's look: ring when open, filled when pinched,
// larger with a second ring when held, hidden when the hand isn't seen.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MARKER_FADE_MS, markerStyle } from '../sdk/hand/core.js';

const screen = { width: 400, height: 800 };
const at = (grip, point = { x: 0.5, y: 0.25 }, visible = true) => markerStyle({ visible, point, grip, ...screen });

test('the marker is centered on the point, in screen pixels', () => {
  const style = at('open');
  assert.equal(style.width, '28px');
  assert.equal(style.transform, 'translate(186.0px, 186.0px)');
  assert.equal(at('held', { x: 0, y: 1 }).transform, 'translate(-17.0px, 783.0px)');
});

test('open, pinched and held differ in size and fill, not only color', () => {
  const open = at('open');
  const pinched = at('pinched');
  const held = at('held');
  assert.equal(open.background, 'transparent', 'open is a ring');
  assert.notEqual(pinched.background, 'transparent', 'pinched is filled');
  assert.ok(parseInt(pinched.width, 10) < parseInt(open.width, 10), 'pinched is smaller than open');
  assert.ok(parseInt(held.width, 10) > parseInt(open.width, 10), 'held is larger than open');
  assert.notEqual(held.background, 'transparent', 'held is filled');
  assert.match(held.boxShadow, /0 0 0 7px/, 'held has a second ring');
  assert.doesNotMatch(open.boxShadow, /7px/);
  assert.doesNotMatch(pinched.boxShadow, /7px/);
});

test('the marker fades out when the hand is not visible or has no point', () => {
  assert.equal(at('open').opacity, '0.9');
  assert.equal(at('open', { x: 0.5, y: 0.5 }, false).opacity, '0');
  assert.equal(markerStyle({ visible: true, point: null, grip: 'open', ...screen }).opacity, '0');
  assert.equal(at('open', null, false).transform, undefined, 'a hidden marker stays where it was');
  assert.equal(MARKER_FADE_MS, 250);
});

test('an unknown grip looks open', () => {
  assert.deepEqual(at('waving'), at('open'));
});
