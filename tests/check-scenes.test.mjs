// Tests for the scenes check. For now it only adds up asset sizes.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkScenes } from '../scripts/checks/scenes.mjs';
import { fixture } from './check-helpers.mjs';

test('it prints each app\'s asset total and never fails', () => {
  const { problems, warnings, notes, summary } = checkScenes(fixture('scenes'));
  assert.deepEqual(problems, []);
  assert.deepEqual(warnings, []);
  assert.equal(summary, '2 apps');
  assert.deepEqual(notes, [
    'big: 0.0 MB of models, textures and sounds',
    'small: 0.0 MB of models, textures and sounds',
    'scene.js validation comes with the space spec.',
  ]);
});

test('it warns, without failing, when an app is over the limit, counting only asset types', () => {
  // b.mp3 is 41 bytes. The longer notes.txt isn't an asset type, so it must not count.
  const { problems, warnings } = checkScenes(fixture('scenes'), { limitBytes: 40 });
  assert.deepEqual(problems, []);
  assert.equal(warnings.length, 1);
  assert.equal(warnings[0].file, 'apps/big/assets/');
  assert.match(warnings[0].message, /above the guideline/);
  assert.deepEqual(checkScenes(fixture('scenes'), { limitBytes: 41 }).warnings, []);
});
