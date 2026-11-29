// Tests for the pure-file check.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkPure, isPureFile, componentOf } from '../scripts/checks/pure.mjs';
import { fixture, messagesFor } from './check-helpers.mjs';

test('pure files are core.js, core/ folders, sdk/shared/ and each app\'s scene.js', () => {
  const pure = ['sdk/steps/core.js', 'sdk/hand/core/gestures.js', 'sdk/shared/math.js', 'sdk/addons/timer/core.js', 'apps/escape-room/scene.js'];
  const browser = ['sdk/steps/web.js', 'sdk/index.js', 'apps/escape-room/main.js', 'tools/recorder/core.js', 'sdk/steps/core.css'];
  for (const file of pure) assert.equal(isPureFile(file), true, file);
  for (const file of browser) assert.equal(isPureFile(file), false, file);
});

test('components include addons and apps', () => {
  assert.equal(componentOf('sdk/steps/core/count.js'), 'sdk/steps');
  assert.equal(componentOf('sdk/addons/timer/core.js'), 'sdk/addons/timer');
  assert.equal(componentOf('apps/escape-room/scene.js'), 'apps/escape-room');
});

test('the good fixture passes: properties, keys, strings and comments that say window are fine', () => {
  const { problems, summary } = checkPure(fixture('good'));
  assert.deepEqual(problems, []);
  assert.equal(summary, '3 files');
});

test('browser APIs, clock reads and forbidden imports fail', () => {
  const problems = checkPure(fixture('bad')).problems.filter((p) => p.file === 'sdk/steps/core.js');
  assert.deepEqual(problems.map((p) => p.line), [9, 10, 11, 12, 1, 2]);
  const messages = problems.map((p) => p.message);
  assert.match(messages[0], /Date\.now\(\)/);
  assert.match(messages[1], /performance/);
  assert.match(messages[2], /new Date\(\)/);
  assert.match(messages[3], /Uses window, a browser API/);
  assert.match(messages[4], /Imports "\.\.\/hand\/core\.js"\. Pure files may import only pure files from their own component \(sdk\/steps\)/);
  assert.match(messages[5], /Imports "three"/);
});

test('a scene.js that uses the DOM fails, and browser files may use it', () => {
  const { problems } = checkPure(fixture('bad'));
  assert.match(messagesFor(problems, 'apps/demo/scene.js').join(), /Uses document/);
  assert.deepEqual(messagesFor(problems, 'sdk/steps/web.js'), []);
  assert.deepEqual(messagesFor(problems, 'sdk/hand/core.js'), []);
});
