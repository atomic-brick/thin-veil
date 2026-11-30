// Tests for the watcher demo page in tests/fixtures/watcher-demo/: it follows
// the same rules as an app page, and its figure passes the settings check.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { checkCsp } from '../scripts/checks/csp.mjs';
import { checkInline } from '../scripts/checks/inline.mjs';
import { checkPaths } from '../scripts/checks/paths.mjs';
import { checkImports } from '../scripts/checks/imports.mjs';
import { watcherProblems } from '../sdk/addons/watcher/core.js';
import { woman } from './fixtures/watcher-demo/woman.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const DEMO = 'tests/fixtures/watcher-demo';
/** The checks skip tests/fixtures/, so the demo is checked at a stand-in path at the same depth. */
const STAND_IN = 'demo/watcher/page';

function listFiles(dir) {
  return readdirSync(`${root}${dir}`, { withFileTypes: true }).flatMap((entry) => {
    const path = `${dir}/${entry.name}`;
    return entry.isDirectory() ? listFiles(path) : [path];
  });
}

function demoProject() {
  const sources = new Map();
  for (const file of listFiles(DEMO)) sources.set(file.replace(DEMO, STAND_IN), file);
  for (const file of [...listFiles('sdk/addons/watcher'), ...listFiles('sdk/space'), ...listFiles('vendor/three')]) sources.set(file, file);
  const files = [...sources.keys()].sort();
  const dirs = new Set(['']);
  for (const file of files) {
    const parts = file.split('/');
    for (let k = 1; k < parts.length; k++) dirs.add(parts.slice(0, k).join('/'));
  }
  const byLowerCase = (paths) => new Map(paths.map((path) => [path.toLowerCase(), path]));
  const cache = new Map();
  const read = (rel) => {
    if (!cache.has(rel)) cache.set(rel, readFileSync(`${root}${sources.get(rel)}`, 'utf8'));
    return cache.get(rel);
  };
  return {
    root, files, fileSet: new Set(files), dirSet: dirs, lowerFiles: byLowerCase(files), lowerDirs: byLowerCase([...dirs]),
    trackedFiles: null, read, size: (rel) => Buffer.byteLength(read(rel)),
  };
}

const messages = (result) => result.problems.map((problem) => `${problem.file}:${problem.line ?? ''} ${problem.message}`);

test('the watcher demo page passes the CSP, inline code, paths and imports checks', () => {
  const project = demoProject();
  assert.deepEqual(messages(checkCsp(project)), []);
  assert.deepEqual(messages(checkInline(project)), []);
  assert.deepEqual(messages(checkPaths(project)), []);
  const imports = checkImports(project);
  assert.deepEqual(messages(imports), []);
  assert.match(imports.summary, /vendor files followed/);
});

test('the pale woman in a grey dress is valid watcher settings, made only of shapes', () => {
  assert.deepEqual(watcherProblems(woman), []);
  assert.equal(woman.model, undefined);
  assert.ok(woman.parts.length >= 5);
});

test('the watcher addon\'s own files never import Three.js', () => {
  for (const file of listFiles('sdk/addons/watcher').filter((path) => path.endsWith('.js'))) {
    assert.doesNotMatch(readFileSync(`${root}${file}`, 'utf8'), /from ['"]three/, file);
  }
});
