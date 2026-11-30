// Tests for the step detector (sdk/steps/core/detector.js).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { countSteps, createStepDetector, detectorConfig, DETECTOR_DEFAULTS } from '../sdk/steps/core/detector.js';

const G = 9.81;

/** Loads a fixture from tests/fixtures/ and turns its rows into samples. */
function recording(name) {
  const json = JSON.parse(readFileSync(new URL(`./fixtures/steps-${name}.synthetic.json`, import.meta.url), 'utf8'));
  const [t, x, y, z] = ['t', 'x', 'y', 'z'].map((column) => json.columns.indexOf(column));
  return { ...json, samples: json.samples.map((row) => ({ t: row[t], x: row[x], y: row[y], z: row[z] })) };
}

/**
 * Samples a phone held upright at 100 Hz, with boxes of extra vertical
 * acceleration, each [startMs, lengthMs, m/s²].
 */
function trace(boxes, durationMs) {
  const samples = [];
  for (let t = 0; t <= durationMs; t += 10) {
    const extra = boxes.reduce((sum, [start, length, value]) => (t >= start && t < start + length ? sum + value : sum), 0);
    samples.push({ t, x: 0, y: G + extra, z: 0 });
  }
  return samples;
}

/** Step-shaped beats: a rise of `size` for 60 ms, then a dip of `dip` for 120 ms. */
const beats = (times, size = 2, dip = size / 2) => times.flatMap((t) => [[t, 60, size], [t + 60, 120, -dip]]);

/** Settings that make the signal follow the boxes closely. */
const sharp = { smoothMs: 1 };

/** Settings that also count every step at once, to test one rule at a time. */
const single = { smoothMs: 1, confirmSteps: 1 };

/** The steps each sample counted, as [time, count] pairs. */
function stepsAt(samples, config) {
  const detector = createStepDetector(config);
  return samples.flatMap((sample) => {
    const count = detector.push(sample);
    return count ? [[sample.t, count]] : [];
  });
}

const walk = recording('walk');

test('the defaults are the values in the spec', () => {
  assert.deepEqual({ ...DETECTOR_DEFAULTS }, {
    peakThreshold: 1.0, valleyThreshold: 0.5, minStepMs: 300, maxStepMs: 2000,
    confirmSteps: 2, maxGapMs: 500, smoothMs: 50, baselineMs: 1500,
  });
});

test('the 10-step walk counts 10 steps, give or take one', () => {
  assert.equal(walk.source, 'synthetic');
  assert.equal(walk.expectedSteps, 10);
  const steps = countSteps(walk.samples);
  assert.ok(Math.abs(steps - 10) <= 1, `counted ${steps} steps`);
});

test('standing still and turning in place count 0 steps', () => {
  for (const name of ['still', 'turn']) {
    const { source, expectedSteps, samples } = recording(name);
    assert.equal(source, 'synthetic');
    assert.equal(expectedSteps, 0);
    assert.equal(countSteps(samples), 0, name);
  }
});

test('the walk still counts 10 steps with every axis flipped, or at half the sample rate', () => {
  const flipped = walk.samples.map(({ t, x, y, z }) => ({ t, x: -x, y: -y, z: -z }));
  const half = walk.samples.filter((_, k) => k % 2 === 0);
  for (const [name, samples] of [['flipped', flipped], ['half rate', half]]) {
    const steps = countSteps(samples);
    assert.ok(Math.abs(steps - 10) <= 1, `${name}: counted ${steps} steps`);
  }
});

test('how the phone is held doesn\'t matter: the walk turned onto another axis counts the same', () => {
  // A 90 degree turn about the x axis, as if the phone lay flat in the hand.
  const flat = walk.samples.map(({ t, x, y, z }) => ({ t, x, y: -z, z: y }));
  assert.equal(countSteps(flat), countSteps(walk.samples));
});

test('replaying the same samples counts exactly the same steps at the same times', () => {
  const first = stepsAt(walk.samples);
  assert.deepEqual(stepsAt(walk.samples), first);
  const detector = createStepDetector();
  for (const sample of walk.samples) detector.push(sample);
  detector.reset();
  const again = walk.samples.flatMap((sample) => {
    const count = detector.push(sample);
    return count ? [[sample.t, count]] : [];
  });
  assert.deepEqual(again, first);
});

test('a step must rise more than peakThreshold above the baseline', () => {
  const times = [500, 1100, 1700, 2300];
  assert.equal(countSteps(trace(beats(times, 0.8, 0.6), 3000), single), 0);
  assert.equal(countSteps(trace(beats(times, 1.2, 0.6), 3000), single), 4);
});

test('a peak counts only after a dip of more than valleyThreshold since the last peak', () => {
  const samples = trace(beats([500, 1100, 1700, 2300], 2, 1), 3000);
  assert.equal(countSteps(samples, single), 4);
  assert.equal(countSteps(samples, { ...single, valleyThreshold: 1.5 }), 1);
});

test('a peak sooner than minStepMs after the last step is ignored', () => {
  const samples = trace(beats([500, 700, 900, 1100, 1300, 1500]), 2000);
  assert.deepEqual(stepsAt(samples, single).map(([t]) => t), [500, 900, 1300]);
  assert.equal(countSteps(samples, { ...single, minStepMs: 150 }), 6);
});

test('a new walk counts once a second step confirms it, and a lone step never counts', () => {
  assert.deepEqual(stepsAt(trace(beats([500]), 3000), sharp), []);
  assert.deepEqual(stepsAt(trace(beats([500, 1100]), 2000), sharp), [[1100, 2]]);
  assert.deepEqual(stepsAt(trace(beats([500, 3000]), 4000), sharp), []);
  assert.deepEqual(stepsAt(trace(beats([500, 3000, 3600]), 4500), sharp), [[3600, 2]]);
});

test('after a pause longer than maxStepMs, the next walk needs confirming again', () => {
  const walkAndPause = beats([500, 1100, 1700, 4500]);
  assert.deepEqual(stepsAt(trace(walkAndPause, 5000), sharp), [[1100, 2], [1700, 1]]);
  const walkAgain = beats([500, 1100, 1700, 4500, 5100]);
  assert.deepEqual(stepsAt(trace(walkAgain, 5500), sharp), [[1100, 2], [1700, 1], [5100, 2]]);
});

test('a gap in the samples restarts detection without counting a step', () => {
  const samples = trace(beats([500, 1300]), 2000);
  assert.equal(countSteps(samples, sharp), 2);
  const gap = samples.filter(({ t }) => t < 700 || t > 1250);
  assert.equal(countSteps(gap, sharp), 0);
});

test('time going backwards restarts detection without counting a step', () => {
  const samples = trace(beats([500, 1300]), 2000);
  // 5 ms back in time: short enough that the gap rule doesn't apply either way.
  const index = samples.findIndex(({ t }) => t === 1000);
  const rewound = [...samples.slice(0, index), { t: 985, x: 0, y: G, z: 0 }, ...samples.slice(index)];
  const detector = createStepDetector(sharp);
  const counts = rewound.map((sample) => detector.push(sample));
  assert.equal(counts[index], 0);
  // The held first step was forgotten, so the second one is held in turn.
  assert.equal(counts.reduce((sum, count) => sum + count, 0), 0);
});

test('samples with missing or non-numeric values are skipped', () => {
  const bad = [null, {}, { t: 5, x: 0, y: G }, { t: 5, x: Number.NaN, y: G, z: 0 }, { t: 5, x: 0, y: '9.81', z: 0 }, { t: Infinity, x: 0, y: G, z: 0 }];
  const detector = createStepDetector();
  for (const sample of bad) assert.equal(detector.push(sample), 0);
  const mixed = walk.samples.flatMap((sample, k) => (k % 10 === 0 ? [sample, bad[k % bad.length]] : [sample]));
  assert.equal(countSteps(mixed), countSteps(walk.samples));
});

test('settings in options.detector replace the defaults', () => {
  const config = detectorConfig({ peakThreshold: 1.2 });
  assert.equal(config.peakThreshold, 1.2);
  assert.equal(config.minStepMs, DETECTOR_DEFAULTS.minStepMs);
  assert.equal(countSteps(walk.samples, { peakThreshold: 6 }), 0);
  assert.equal(countSteps(walk.samples, { confirmSteps: 1 }), countSteps(walk.samples));
});

test('bad detector settings fail with the setting\'s name and a fix', () => {
  assert.throws(() => createStepDetector({ peakThreshold: -1 }), /detector\.peakThreshold must be a positive number, but it's -1\./);
  assert.throws(() => createStepDetector({ minStepMs: '300' }), /detector\.minStepMs must be a positive number, but it's "300"\./);
  assert.throws(() => createStepDetector({ minStep: 300 }), /detector\.minStep isn't a detector setting\. Use one of: peakThreshold/);
  assert.throws(() => createStepDetector({ confirmSteps: 1.5 }), /detector\.confirmSteps must be a whole number/);
  assert.throws(() => createStepDetector('fast'), /detector must be an object of settings/);
});
