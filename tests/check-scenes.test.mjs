// Tests for the scenes check: each app's scene.js is validated with the
// space's validateScene, addon settings with the addon's own check, and
// asset sizes are added up.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkScenes, addonNamesOf } from '../scripts/checks/scenes.mjs';
import { fixture, messagesFor } from './check-helpers.mjs';

test('it prints each app\'s asset total, and says how many scene.js files it validated', async () => {
  const { warnings, notes, summary } = await checkScenes(fixture('scenes'));
  assert.deepEqual(warnings, []);
  assert.equal(summary, '5 apps, 4 scene.js files validated');
  assert.deepEqual(notes, [
    'big: 0.0 MB of models, textures and sounds',
    'broken: 0.0 MB of models, textures and sounds',
    'no-export: 0.0 MB of models, textures and sounds',
    'small: 0.0 MB of models, textures and sounds',
    'throws: 0.0 MB of models, textures and sounds',
  ]);
});

test('a valid scene.js passes, and an app without one is skipped', async () => {
  const { problems } = await checkScenes(fixture('scenes'));
  assert.deepEqual(messagesFor(problems, 'apps/big/scene.js'), []);
  assert.deepEqual(problems.filter((problem) => problem.file.startsWith('apps/small/')), []);
});

test('the addons are the folders in sdk/addons/ with an index.js', () => {
  assert.deepEqual(addonNamesOf(fixture('scenes')), ['timer']);
});

test('a broken scene.js fails with each problem, where it is and how to fix it', async () => {
  const messages = messagesFor((await checkScenes(fixture('scenes'))).problems, 'apps/broken/scene.js');
  const find = (pattern) => messages.find((message) => pattern.test(message));
  assert.ok(find(/object "key".*fly/), `unknown ability: ${messages.join('\n')}`);
  assert.ok(find(/sound "click".*caption/), `no caption: ${messages.join('\n')}`);
  assert.ok(find(/missing\.mp3/), `missing file: ${messages.join('\n')}`);
  assert.ok(find(/watcher/), `unknown addon: ${messages.join('\n')}`);
  assert.ok(find(/^scene\.addons\.timer: seconds must be a positive number/), `timer settings: ${messages.join('\n')}`);
});

test('a file named with different case is reported once, with the name GitHub Pages would need', async () => {
  const messages = messagesFor((await checkScenes(fixture('scenes'))).problems, 'apps/broken/scene.js');
  const caseProblems = messages.filter((message) => /key\.glb/i.test(message));
  assert.equal(caseProblems.length, 1, caseProblems.join('\n'));
  assert.match(caseProblems[0], /"assets\/key\.glb" doesn't match the case of "assets\/Key\.glb"\. GitHub Pages is case-sensitive/);
});

test('a scene.js that throws in Node, or exports no scene, fails with a fix', async () => {
  const { problems } = await checkScenes(fixture('scenes'));
  assert.deepEqual(messagesFor(problems, 'apps/throws/scene.js').map((message) => message.slice(0, 70)), [
    'scene.js couldn\'t be loaded in Node (document is not defined). It must',
  ]);
  assert.deepEqual(messagesFor(problems, 'apps/no-export/scene.js'), ['scene.js has no scene export. Add export const scene = { scenes: [...] }.']);
});

test('it warns, without failing, when an app is over the limit, counting only asset types', async () => {
  // b.mp3 is 41 bytes. The longer notes.txt isn't an asset type, so it must not count.
  const { warnings } = await checkScenes(fixture('scenes'), { limitBytes: 40 });
  assert.equal(warnings.length, 1);
  assert.equal(warnings[0].file, 'apps/big/assets/');
  assert.match(warnings[0].message, /above the guideline/);
  assert.deepEqual((await checkScenes(fixture('scenes'), { limitBytes: 41 })).warnings, []);
});
