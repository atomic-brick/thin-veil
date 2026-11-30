// Tests for when the app asks for the camera (spec integration, 15.3, 15.5, 15.7).
// The camera itself, the permission screen and the loading indicator are browser
// code, checked by hand with the device checklist in the README.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { shouldStartHand } from '../sdk/hand/core.js';

const READY = { wanted: true, on: false, asking: false, calibrated: true, sceneShown: true, ended: false };

test('the camera is asked for once hand mode is on, the player calibrated and a scene shows', () => {
  assert.equal(shouldStartHand(READY), true);
});

test('the camera is never asked for while hand mode is off', () => {
  assert.equal(shouldStartHand({ ...READY, wanted: false }), false);
  assert.equal(shouldStartHand({ ...READY, wanted: undefined }), false);
});

test('the camera is not asked for before calibrating, or before a scene shows', () => {
  assert.equal(shouldStartHand({ ...READY, calibrated: false }), false);
  assert.equal(shouldStartHand({ ...READY, sceneShown: false }), false);
});

test('the camera is not asked for twice: while asking, or when it is on', () => {
  assert.equal(shouldStartHand({ ...READY, asking: true }), false);
  assert.equal(shouldStartHand({ ...READY, on: true }), false);
});

test('the camera is not asked for after the game ended, and is asked for again when a scene loads', () => {
  assert.equal(shouldStartHand({ ...READY, ended: true }), false);
  assert.equal(shouldStartHand({ ...READY, ended: false }), true);
});

test('a missing field never asks for the camera', () => {
  assert.equal(shouldStartHand({}), false);
  assert.equal(shouldStartHand({ wanted: true }), false);
});

test('sdk/index.js starts the camera only inside the permission screen, and never on page load', () => {
  const source = readFileSync(new URL('../sdk/index.js', import.meta.url), 'utf8');
  const starts = source.match(/cameraHand\.start\(/g) ?? [];
  assert.equal(starts.length, 1, 'one place starts the camera');
  const at = source.indexOf('cameraHand.start(');
  assert.ok(source.lastIndexOf("ui.askPermission('camera'", at) > source.lastIndexOf('async function askForCamera', at), 'inside ui.askPermission("camera")');
  assert.match(source, /optIn: true/);
});

test('the camera hint goes to showMessage, so the report does not count it', () => {
  const source = readFileSync(new URL('../sdk/index.js', import.meta.url), 'utf8');
  assert.match(source, /name === 'hint:shown' && detail\?\.kind === 'camera'\) ui\?\.showMessage\(detail\.text\)/);
});
