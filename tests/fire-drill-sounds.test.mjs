// Tests for Fire Drill's synthesised sounds: apps/fire-drill/assets/make-sounds.mjs
// makes small mono 22.05 kHz .wav files, and the committed files are exactly
// what the script makes.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { SAMPLE_RATE, encodeWav, makeSounds } from '../apps/fire-drill/assets/make-sounds.mjs';

const assets = new URL('../apps/fire-drill/assets/', import.meta.url);
const NAMES = ['smoke-alarm.wav', 'fire-crackle.wav', 'extinguisher-hiss.wav', 'pin-click.wav', 'knob-click.wav', 'breaker-clunk.wav', 'success-chime.wav'];

/** The samples of a 16-bit mono .wav, from -1 to 1. */
function samplesOf(bytes) {
  const out = new Float32Array((bytes.length - 44) / 2);
  for (let i = 0; i < out.length; i++) out[i] = bytes.readInt16LE(44 + i * 2) / 32768;
  return out;
}

test('the script makes the seven sounds', () => {
  assert.deepEqual([...makeSounds().keys()], NAMES);
});

test('each sound is a mono 16-bit PCM .wav at 22.05 kHz, with a header that matches its length', () => {
  assert.equal(SAMPLE_RATE, 22050);
  for (const [name, bytes] of makeSounds()) {
    assert.equal(bytes.toString('ascii', 0, 4), 'RIFF', name);
    assert.equal(bytes.toString('ascii', 8, 12), 'WAVE', name);
    assert.equal(bytes.toString('ascii', 12, 16), 'fmt ', name);
    assert.equal(bytes.readUInt16LE(20), 1, `${name} isn't PCM`);
    assert.equal(bytes.readUInt16LE(22), 1, `${name} isn't mono`);
    assert.equal(bytes.readUInt32LE(24), 22050, `${name} isn't 22.05 kHz`);
    assert.equal(bytes.readUInt16LE(34), 16, `${name} isn't 16-bit`);
    assert.equal(bytes.toString('ascii', 36, 40), 'data', name);
    assert.equal(bytes.readUInt32LE(40), bytes.length - 44, `${name}: data length`);
    assert.equal(bytes.readUInt32LE(4), bytes.length - 8, `${name}: RIFF length`);
  }
});

test('the sounds have the lengths a caption and a loop need, and are all together under 2 MB', () => {
  const seconds = Object.fromEntries([...makeSounds()].map(([name, bytes]) => [name, (bytes.length - 44) / 2 / SAMPLE_RATE]));
  assert.equal(seconds['smoke-alarm.wav'], 2, 'the alarm loops every 2 seconds');
  assert.equal(seconds['fire-crackle.wav'], 3);
  assert.equal(seconds['extinguisher-hiss.wav'], 1);
  for (const name of ['pin-click.wav', 'knob-click.wav']) assert.ok(seconds[name] < 0.2, `${name} is a click`);
  assert.ok(seconds['success-chime.wav'] > 1 && seconds['success-chime.wav'] < 2);
  const total = [...makeSounds().values()].reduce((sum, bytes) => sum + bytes.length, 0);
  assert.ok(total < 2 * 1024 * 1024, `${total} bytes`);
});

test('no sound clips, and none is silent', () => {
  for (const [name, bytes] of makeSounds()) {
    const samples = samplesOf(bytes);
    const peak = samples.reduce((max, s) => Math.max(max, Math.abs(s)), 0);
    assert.ok(peak > 0.3, `${name} is too quiet: ${peak}`);
    assert.ok(peak < 0.95, `${name} is too loud: ${peak}`);
  }
});

test('the loops start and end near silence, so they have no click at the seam', () => {
  const sounds = makeSounds();
  for (const name of ['smoke-alarm.wav', 'fire-crackle.wav', 'extinguisher-hiss.wav']) {
    const samples = samplesOf(sounds.get(name));
    assert.ok(Math.abs(samples[0]) < 0.02, `${name} starts at ${samples[0]}`);
    assert.ok(Math.abs(samples[samples.length - 1]) < 0.02, `${name} ends at ${samples[samples.length - 1]}`);
  }
});

test('the smoke alarm beeps three times and then pauses', () => {
  const samples = samplesOf(makeSounds().get('smoke-alarm.wav'));
  const loud = (from, to) => {
    let peak = 0;
    for (let i = Math.round(from * SAMPLE_RATE); i < Math.round(to * SAMPLE_RATE); i++) peak = Math.max(peak, Math.abs(samples[i]));
    return peak;
  };
  for (const start of [0, 0.5, 1]) assert.ok(loud(start + 0.03, start + 0.18) > 0.3, `no beep at ${start}`);
  for (const start of [0.27, 0.77, 1.27]) assert.ok(loud(start, start + 0.2) < 0.01, `no gap after the beep at ${start - 0.27}`);
  assert.ok(loud(1.5, 2) < 0.01, 'no pause at the end');
});

test('the same run gives the same bytes, and the committed files are exactly what the script makes', () => {
  const again = makeSounds();
  for (const [name, bytes] of makeSounds()) {
    assert.ok(bytes.equals(again.get(name)), `${name} changes between runs`);
    const committed = readFileSync(new URL(name, assets));
    assert.ok(committed.equals(bytes), `${name} isn't what make-sounds.mjs makes. Run: node apps/fire-drill/assets/make-sounds.mjs`);
  }
});

test('the assets folder holds only the script and the sounds, under 2 MB', () => {
  const names = readdirSync(fileURLToPath(assets)).filter((name) => name !== '.gitkeep');
  assert.deepEqual(names.sort(), [...NAMES, 'make-sounds.mjs'].sort());
  const total = NAMES.reduce((sum, name) => sum + statSync(new URL(name, assets)).size, 0);
  assert.ok(total < 2 * 1024 * 1024, `${total} bytes`);
});

test('encodeWav clips out-of-range samples instead of wrapping them', () => {
  const bytes = encodeWav(Float32Array.from([2, -2, 0.5]));
  assert.deepEqual([bytes.readInt16LE(44), bytes.readInt16LE(46), bytes.readInt16LE(48)], [32767, -32767, 16384]);
});
