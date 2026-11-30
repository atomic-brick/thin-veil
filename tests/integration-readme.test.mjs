// The README's "Using the SDK" example must keep working: its scene.js is a
// valid scene, and everything its main.js imports is exported by sdk/index.js.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateScene } from '../sdk/space/core/scene-format.js';

const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8').replace(/\r\n?/g, '\n');
const section = readme.slice(readme.indexOf('## Using the SDK'), readme.indexOf('## Folder layout'));
const blocks = [...section.matchAll(/```js\n([\s\S]*?)```/g)].map((match) => match[1]);

test('the README has a scene.js example and a main.js example', () => {
  assert.equal(blocks.length, 2);
  assert.match(blocks[0], /^export const scene = \{/);
  assert.match(blocks[1], /^import \{[^}]*\} from '\.\.\/\.\.\/sdk\/index\.js';/m);
});

test('the example scene is valid', () => {
  const literal = blocks[0].replace(/^export const scene = /, '').replace(/;\s*$/, '');
  const scene = new Function(`return ${literal};`)();
  assert.deepEqual(validateScene(scene, { addonNames: ['timer', 'watcher'] }), []);
});

test('the example main.js imports only names that sdk/index.js exports', () => {
  const imported = /import \{([^}]*)\} from '\.\.\/\.\.\/sdk\/index\.js';/.exec(blocks[1])[1].split(',').map((name) => name.trim()).filter(Boolean);
  assert.ok(imported.length >= 3);
  const source = readFileSync(new URL('../sdk/index.js', import.meta.url), 'utf8');
  for (const name of imported) {
    assert.match(source, new RegExp(`export (async )?(function|const) ${name}\\b`), `${name} is exported by sdk/index.js`);
  }
});

test('the example\'s rules name objects the example scene has', () => {
  const literal = blocks[0].replace(/^export const scene = /, '').replace(/;\s*$/, '');
  const ids = new Set(new Function(`return ${literal};`)().scenes[0].objects.map((object) => object.id));
  for (const [, , id] of blocks[1].matchAll(/on\('([a-z:]+)', '([a-z-]+)'/g)) assert.ok(ids.has(id), `${id} is in the example scene`);
  for (const [, id] of blocks[1].matchAll(/open\('([a-z-]+)'\)/g)) assert.ok(ids.has(id), `${id} is in the example scene`);
});
