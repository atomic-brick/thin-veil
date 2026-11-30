// Tests for the SDK demo page in tests/fixtures/sdk-demo/: it follows the
// same rules as an app page (CSP and import map hash, no inline code,
// relative paths, and imports that resolve through sdk/index.js into every
// component and vendor/three/), and its scene is valid. The flow itself runs
// in a browser: node tests/fixtures/sdk-demo/headless.mjs.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { checkCsp } from '../scripts/checks/csp.mjs';
import { checkInline } from '../scripts/checks/inline.mjs';
import { checkPaths } from '../scripts/checks/paths.mjs';
import { checkImports } from '../scripts/checks/imports.mjs';
import { validateScene } from '../sdk/space/core/scene-format.js';
import { watcherProblems } from '../sdk/addons/watcher/core.js';
import { checkTimerSettings } from '../sdk/addons/timer/core.js';
import { scene } from './fixtures/sdk-demo/scene.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const DEMO = 'tests/fixtures/sdk-demo';
/** The checks skip tests/fixtures/, so the demo is checked at a stand-in path at the same depth. */
const STAND_IN = 'demo/sdk/page';

function listFiles(dir) {
  return readdirSync(`${root}${dir}`, { withFileTypes: true }).flatMap((entry) => {
    const path = `${dir}/${entry.name}`;
    return entry.isDirectory() ? listFiles(path) : [path];
  });
}

/** A project for the checks with the demo at STAND_IN, plus sdk/, vendor/three/ and vendor/mediapipe/. */
function demoProject() {
  const sources = new Map();
  for (const file of listFiles(DEMO)) {
    if (/\.(html|css|js)$/.test(file)) sources.set(file.replace(DEMO, STAND_IN), file);
  }
  for (const file of [...listFiles('sdk'), ...listFiles('vendor/three'), ...listFiles('vendor/mediapipe')]) sources.set(file, file);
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

test('the demo page passes the CSP, inline code, paths and imports checks, through sdk/index.js', () => {
  const project = demoProject();
  assert.deepEqual(messages(checkCsp(project)), []);
  assert.deepEqual(messages(checkInline(project)), []);
  assert.deepEqual(messages(checkPaths(project)), []);
  const imports = checkImports(project);
  assert.deepEqual(messages(imports), []);
  assert.match(imports.summary, /vendor files followed/);
});

test('the demo page loads support.js before the import map and the modules', () => {
  const html = readFileSync(`${root}${DEMO}/index.html`, 'utf8');
  const support = html.indexOf('sdk/support.js');
  assert.ok(support > html.indexOf('Content-Security-Policy'), 'after the CSP');
  assert.ok(support < html.indexOf('type="importmap"'), 'before the import map');
  assert.ok(support < html.indexOf('type="module"'), 'before the modules');
});

test('the demo scene is valid, uses only shapes, and every file it names exists', () => {
  const exists = (path) => {
    try {
      readFileSync(`${root}${DEMO}/${path}`);
      return true;
    } catch {
      return false;
    }
  };
  assert.deepEqual(validateScene(scene, { fileExists: exists, addonNames: ['timer', 'watcher'] }), []);
  assert.deepEqual(watcherProblems(scene.addons.watcher), []);
  assert.deepEqual(checkTimerSettings(scene.addons.timer), { seconds: 600, optional: { label: 'Pressure mode', default: false } });
  for (const entry of scene.scenes) {
    for (const object of entry.objects ?? []) assert.equal(object.model, undefined, `${entry.id}/${object.id} is a shape`);
  }
  assert.ok(scene.scenes.length > 1, 'more than one scene, so the scenario menu shows');
});
