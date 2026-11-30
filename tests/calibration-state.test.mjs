// Tests for the calibration state and events in sdk/calibration/core.js.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCalibrationState, completeCalibration, isCalibrated, COMPLETED, RESET } from '../sdk/calibration/core.js';

test('the first calibration emits calibration:completed', () => {
  const state = createCalibrationState();
  assert.equal(isCalibrated(state), false);
  const first = completeCalibration(state, { permission: 'granted', sensorStatus: 'available' });
  assert.equal(COMPLETED, 'calibration:completed');
  assert.deepEqual(first.event, { name: 'calibration:completed', detail: { sensors: true } });
  assert.deepEqual(first.result, { permission: 'granted', sensors: true, recalibrated: false });
  assert.equal(isCalibrated(first.state), true);
});

test('every calibration after the first emits calibration:reset', () => {
  let state = completeCalibration(createCalibrationState(), { permission: 'not-needed', sensorStatus: 'available' }).state;
  for (let k = 0; k < 3; k++) {
    const again = completeCalibration(state, { permission: 'not-needed', sensorStatus: 'available' });
    assert.equal(RESET, 'calibration:reset');
    assert.deepEqual(again.event, { name: 'calibration:reset', detail: { sensors: true } });
    assert.equal(again.result.recalibrated, true);
    state = again.state;
  }
  assert.equal(state.count, 4);
});

test('without sensors, the event says so, and the permission answer is passed on', () => {
  const denied = completeCalibration(createCalibrationState(), { permission: 'denied', sensorStatus: 'missing' });
  assert.deepEqual(denied.event.detail, { sensors: false });
  assert.deepEqual(denied.result, { permission: 'denied', sensors: false, recalibrated: false });
  const desktop = completeCalibration(createCalibrationState(), { permission: 'not-needed', sensorStatus: 'missing' });
  assert.deepEqual(desktop.result, { permission: 'not-needed', sensors: false, recalibrated: false });
});

test('completing a calibration doesn\'t change the state it was given', () => {
  const state = createCalibrationState();
  completeCalibration(state, { permission: 'granted', sensorStatus: 'available' });
  assert.equal(state.count, 0);
});
