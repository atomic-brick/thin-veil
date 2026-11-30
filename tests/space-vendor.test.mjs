// Tests for vendor/three: the files are byte for byte the published r187
// files, and the imports check can follow every import in them from a page
// with the standard import map.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { checkImports } from '../scripts/checks/imports.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));

/** sha256 of each file in three@0.187.0, from the tarball whose sha512 matches the npm registry. */
const PUBLISHED = {
  'vendor/three/build/three.module.js': '104f56145899722094556490d787aae0617cc2fc3382f31df02d724ea1aee341',
  'vendor/three/build/three.core.js': '613e370f76638fdef83926642bf256dc9615684922de1ce1f63a8583e5d78578',
  'vendor/three/examples/jsm/loaders/GLTFLoader.js': '532ac726e120039acbcd6cf54328c57acbf7b438176afaa6951257126d11bff1',
  'vendor/three/examples/jsm/utils/BufferGeometryUtils.js': '7bda2a8ba836b2bcf67cb938d4b9e1bb5d1b1bc616817103ed858c0b58296ce7',
  'vendor/three/examples/jsm/utils/SkeletonUtils.js': 'b1632a703206c3d830de9fcbe515696770d04b71a15ee6b50afa6d2c3298c86f',
  'vendor/three/LICENSE': '8b378ebe60e2fe500158cb0ac71cb5e8b7d92953c2abcc63a0eb90499653b5bc',
};

const readRepo = (rel) => readFileSync(`${root}${rel}`);

/**
 * A project for the checks made of in-memory files plus files read from the
 * repo, so a test page can sit next to the real vendor files.
 * @param {Record<string, string>} virtual  Path to text.
 * @param {string[]} fromRepo  Paths to read from the repo.
 */
function virtualProject(virtual, fromRepo) {
  const sources = { ...virtual };
  for (const rel of fromRepo) sources[rel] = readRepo(rel).toString('utf8');
  const files = Object.keys(sources).sort();
  const dirs = new Set(['']);
  for (const file of files) {
    const parts = file.split('/');
    for (let k = 1; k < parts.length; k++) dirs.add(parts.slice(0, k).join('/'));
  }
  const byLowerCase = (paths) => new Map(paths.map((path) => [path.toLowerCase(), path]));
  return {
    root,
    files,
    fileSet: new Set(files),
    dirSet: dirs,
    lowerFiles: byLowerCase(files),
    lowerDirs: byLowerCase([...dirs]),
    trackedFiles: null,
    read: (rel) => sources[rel],
    size: (rel) => Buffer.byteLength(sources[rel]),
  };
}

const page = (imports) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Probe</title>
<script type="importmap">${JSON.stringify({ imports })}</script>
<script type="module" src="./probe.js"></script>
</head>
<body></body>
</html>
`;

const PROBE = `import { Scene } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
export const used = [Scene, GLTFLoader, clone, mergeVertices];
`;

const STANDARD_MAP = {
  three: './vendor/three/build/three.module.js',
  'three/addons/': './vendor/three/examples/jsm/',
};

const JS_FILES = Object.keys(PUBLISHED).filter((rel) => rel.endsWith('.js'));

test('each vendored file is byte for byte the published r187 file', () => {
  for (const [rel, hash] of Object.entries(PUBLISHED)) {
    assert.equal(createHash('sha256').update(readRepo(rel)).digest('hex'), hash, `${rel} differs from three@0.187.0. Copy it again from the package, unchanged.`);
  }
});

test('every vendored file is under GitHub\'s 50 MB warning limit', () => {
  for (const rel of Object.keys(PUBLISHED)) assert.ok(readRepo(rel).length < 50 * 1024 * 1024, rel);
});

test('the imports check follows every import from a page with the standard import map', () => {
  const project = virtualProject({ 'index.html': page(STANDARD_MAP), 'probe.js': PROBE }, JS_FILES);
  const { problems, warnings, summary } = checkImports(project);
  assert.deepEqual(problems, []);
  assert.deepEqual(warnings, []);
  assert.match(summary, /5 vendor files followed/);
});

test('without three/addons/ in the import map, the check reports the addon imports', () => {
  const project = virtualProject({ 'index.html': page({ three: STANDARD_MAP.three }), 'probe.js': PROBE }, JS_FILES);
  const messages = checkImports(project).problems.map((problem) => problem.message);
  assert.ok(messages.some((message) => /Imports "three\/addons\/loaders\/GLTFLoader\.js", but the import map in index\.html doesn't list it/.test(message)), messages.join('\n'));
});
