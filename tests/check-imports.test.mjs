// Tests for the imports check.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkImports, mapSpecifier } from '../scripts/checks/imports.mjs';
import { fixture, messagesFor } from './check-helpers.mjs';

test('the good fixture passes, following the import map into vendor files', () => {
  const { problems, warnings, summary } = checkImports(fixture('good', { trackedFiles: [] }));
  assert.deepEqual(problems, []);
  assert.deepEqual(warnings, []);
  assert.match(summary, /4 vendor files followed/);
});

test('a relative import with the wrong case or no file fails', () => {
  const messages = messagesFor(checkImports(fixture('bad')).problems, 'imports.js');
  assert.match(messages.join('\n'), /"\.\/Helper\.js" doesn't match the case of "helper\.js"/);
  assert.match(messages.join('\n'), /"\.\/nowhere\.js" points to nowhere\.js, which doesn't exist/);
});

test('a bare import the page\'s import map doesn\'t list fails', () => {
  const messages = messagesFor(checkImports(fixture('bad')).problems, 'imports.js');
  assert.match(messages.join('\n'), /Imports "three", but the import map in imports\.html doesn't list it/);
});

test('page links with the wrong case, missing files and folders with no index.html fail', () => {
  const messages = messagesFor(checkImports(fixture('bad')).problems, 'imports.html').join('\n');
  assert.match(messages, /"Style\.css" doesn't match the case of "style\.css"/);
  assert.match(messages, /"missing\.js" points to missing\.js, which doesn't exist/);
  assert.match(messages, /"sub\/" is a folder with no index\.html/);
});

test('an import map path that doesn\'t exist fails', () => {
  const messages = messagesFor(checkImports(fixture('bad')).problems, 'csp-wrong-hash.html').join('\n');
  assert.match(messages, /Import map entry "three": "\.\/vendor\/three\.module\.js" points to vendor\/three\.module\.js, which doesn't exist/);
});

test('a vendor file that imports a file nobody copied fails', () => {
  const messages = messagesFor(checkImports(fixture('bad')).problems, 'vendor/lib/index.js').join('\n');
  assert.match(messages, /"\.\/gone\.js" points to vendor\/lib\/gone\.js, which doesn't exist/);
});

test('a name that differs from Git\'s only by case fails, with the git mv fix', () => {
  const messages = messagesFor(checkImports(fixture('bad', { trackedFiles: ['assets/Key.glb'] })).problems, 'assets/key.glb');
  assert.deepEqual(messages, ['Git tracks this file as "assets/Key.glb", and GitHub Pages will serve that name. Rename it in Git too: git mv "assets/Key.glb" "assets/key.glb"']);
});

test('the Git comparison is skipped when Git isn\'t available', () => {
  assert.deepEqual(messagesFor(checkImports(fixture('bad', { trackedFiles: null })).problems, 'assets/key.glb'), []);
});

test('mapSpecifier uses exact entries first, then the longest prefix', () => {
  const imports = { three: './t.js', 'three/addons/': './jsm/', 'three/addons/loaders/': './loaders/' };
  assert.equal(mapSpecifier(imports, 'three'), './t.js');
  assert.equal(mapSpecifier(imports, 'three/addons/utils/x.js'), './jsm/utils/x.js');
  assert.equal(mapSpecifier(imports, 'three/addons/loaders/GLTFLoader.js'), './loaders/GLTFLoader.js');
  assert.equal(mapSpecifier(imports, 'other'), null);
});
