// Tests for vendor/mediapipe: the files are the ones we checked against the npm
// registry and Google's model bucket, and vendor/mediapipe/README.md says so.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const dir = `${root}vendor/mediapipe/`;

/** Size and sha256 of each vendored file, from @mediapipe/tasks-vision 1.2.3 and the float16 hand model. */
const PINNED = {
  'vision_bundle.mjs': { bytes: 155990, sha256: 'fb0c02c296f44ce0cc324ba16bd646d8773eb4a7847db4019cc4d0430db7a9b5' },
  'wasm/vision_wasm_internal.js': { bytes: 336624, sha256: '2aa5fd3fdd3d8208cd7587df0bb19fb6925c4ea16a76dd025aedc1f64d6a6309' },
  'wasm/vision_wasm_internal.wasm': { bytes: 14665716, sha256: '225bc06c0f51a9cf31fea0e9e0b0243e9e01fb5ef332cc1a7fa6656dbdfdaabf' },
  'hand_landmarker.task': { bytes: 7819105, sha256: 'fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1' },
  LICENSE: { bytes: 12331, sha256: '8707eef0533987efc5b155d64761eeb6e20793f50b9bd1a68dad1cf4719d0ed8' },
};

const read = (rel) => readFileSync(`${dir}${rel}`);
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

function listFiles(folder, prefix = '') {
  return readdirSync(folder).flatMap((name) => {
    const path = `${folder}${name}`;
    return statSync(path).isDirectory() ? listFiles(`${path}/`, `${prefix}${name}/`) : [`${prefix}${name}`];
  });
}

test('each vendored file has the pinned size and sha256', () => {
  for (const [rel, pin] of Object.entries(PINNED)) {
    const bytes = read(rel);
    assert.equal(bytes.length, pin.bytes, `${rel} has a different size. Copy it again from the package, unchanged, and update the pins.`);
    assert.equal(sha256(bytes), pin.sha256, `${rel} differs from the pinned file. Copy it again from the package, unchanged, and update the pins.`);
  }
});

test('vendor/mediapipe holds only the pinned files and the README', () => {
  assert.deepEqual(listFiles(dir).sort(), [...Object.keys(PINNED), 'README.md'].sort());
});

test('every vendored file is under GitHub\'s 50 MB warning limit', () => {
  for (const rel of Object.keys(PINNED)) assert.ok(read(rel).length < 50 * 1024 * 1024, rel);
});

test('the README lists each file with its size and sha256', () => {
  const lines = read('README.md').toString('utf8').split('\n');
  for (const [rel, pin] of Object.entries(PINNED)) {
    const row = lines.find((line) => line.startsWith(`| \`${rel}\` |`));
    assert.ok(row, `vendor/mediapipe/README.md has no table row for ${rel}`);
    assert.ok(row.includes(` ${pin.bytes} `), `README row for ${rel} should say ${pin.bytes} bytes: ${row}`);
    assert.ok(row.includes(`\`${pin.sha256}\``), `README row for ${rel} should say sha256 ${pin.sha256}: ${row}`);
  }
});

test('the README names the pinned package version', () => {
  assert.match(read('README.md').toString('utf8'), /@mediapipe\/tasks-vision` 1\.2\.3 \(Apache-2\.0\)/);
});

test('the bundle exports the classes the hand component uses', () => {
  const bundle = read('vision_bundle.mjs').toString('utf8');
  assert.match(bundle, /\b\w+ as HandLandmarker\b/);
  assert.match(bundle, /\b\w+ as FilesetResolver\b/);
});

test('the WebAssembly file is a WebAssembly module', () => {
  assert.deepEqual([...read('wasm/vision_wasm_internal.wasm').subarray(0, 4)], [0x00, 0x61, 0x73, 0x6d]);
});

test('the license is the Apache License 2.0', () => {
  const text = read('LICENSE').toString('utf8');
  assert.match(text, /Apache License\s+Version 2\.0, January 2004/);
});
