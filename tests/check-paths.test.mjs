// Tests for the paths check.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkPaths } from '../scripts/checks/paths.mjs';
import { fixture, messagesFor } from './check-helpers.mjs';

test('the good fixture passes, and Node scripts are skipped', () => {
  const { problems } = checkPaths(fixture('good'));
  assert.deepEqual(problems, []);
});

test('pages: a path starting with /, another site and data: fail; a link to another site is fine', () => {
  const messages = messagesFor(checkPaths(fixture('bad')).problems, 'paths.html');
  assert.equal(messages.length, 3);
  assert.match(messages[0], /"\/style\.css" starts with \//);
  assert.match(messages[1], /loads from another site/);
  assert.match(messages[2], /data: URL/);
});

test('stylesheets: url() starting with / or pointing to another site fails', () => {
  const messages = messagesFor(checkPaths(fixture('bad')).problems, 'paths.css');
  assert.equal(messages.length, 2);
  assert.match(messages[0], /"\/img\/root\.png" starts with \//);
  assert.match(messages[1], /"https:\/\/example\.com\/remote\.png" loads from another site/);
});

test('browser JS: imports and strings starting with / or pointing to another site fail', () => {
  const messages = messagesFor(checkPaths(fixture('bad')).problems, 'paths.js');
  assert.equal(messages.length, 3, 'the SVG namespace and the lone "/" are fine');
  assert.match(messages[0], /Import "\/sdk\/a\.js" starts with \//);
  assert.match(messages[1], /"\/assets\/key\.glb" looks like a path starting with \//);
  assert.match(messages[2], /"https:\/\/example\.com\/a\.mp3" points to another site/);
});
