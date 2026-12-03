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
  assert.deepEqual(addonNamesOf(fixture('scenes')), ['ghost', 'timer']);
});

test('an addon that lists its problems, as the watcher does, has each reported with where it is', async () => {
  const messages = messagesFor((await checkScenes(fixture('scenes'))).problems, 'apps/broken/scene.js');
  assert.ok(messages.includes('scene.addons.ghost.position: is needed: [x, y, z] in metres, such as [1.5, 0, -1.8].'), messages.join('\n'));
});

test('a model an addon draws must exist, and a file named with different case is reported once', async () => {
  const messages = messagesFor((await checkScenes(fixture('scenes'))).problems, 'apps/broken/scene.js');
  const missing = messages.filter((message) => message.startsWith('scene.addons.ghost.model:'));
  assert.equal(missing.length, 1, messages.join('\n'));
  assert.match(missing[0], /^scene\.addons\.ghost\.model: "assets\/ghost\.glb" doesn't exist\. Add the file to the app's assets\/ folder, or fix the path\. File names must match exactly, including capitals\.$/);
});

test('addon settings that are valid pass, and the check leaves a valid app alone', async () => {
  assert.deepEqual(messagesFor((await checkScenes(fixture('scenes'))).problems, 'apps/big/scene.js'), []);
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
  // b.mp3 is 41 bytes, c.wav and d.ogg are 10 each: 61 in all. The longer notes.txt isn't an asset type, so it must not count.
  const { warnings } = await checkScenes(fixture('scenes'), { limitBytes: 60 });
  assert.equal(warnings.length, 1);
  assert.equal(warnings[0].file, 'apps/big/assets/');
  assert.match(warnings[0].message, /above the guideline/);
  assert.deepEqual((await checkScenes(fixture('scenes'), { limitBytes: 61 })).warnings, []);
});

test('.wav and .ogg sounds count toward the total, like .mp3', async () => {
  // The .mp3 alone is 41 bytes, so a limit of 50 only warns when the .wav and the .ogg are counted too.
  const { warnings } = await checkScenes(fixture('scenes'), { limitBytes: 50 });
  assert.equal(warnings.length, 1);
  assert.equal(warnings[0].file, 'apps/big/assets/');
});
