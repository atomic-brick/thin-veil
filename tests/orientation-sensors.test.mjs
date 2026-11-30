// Tests for the sensor status in sdk/orientation/core/sensors.js.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createSensors, isValidReading, permissionAnswered, sensorsUnsupported, readingArrived, checkSensors,
  SENSOR_TIMEOUT_MS, GRACE_MS,
} from '../sdk/orientation/core/sensors.js';

const READING = { alpha: 10, beta: 80, gamma: -3 };

test('a reading with numbers makes the sensors available', () => {
  const sensors = readingArrived(permissionAnswered(createSensors(), 'not-needed', 0), READING);
  assert.equal(sensors.status, 'available');
  // A reading can also arrive before the permission answer, when permission was granted earlier.
  assert.equal(readingArrived(createSensors(), READING).status, 'available');
});

test('readings with null values, as desktop browsers send, don\'t count', () => {
  const empty = { alpha: null, beta: null, gamma: null };
  assert.equal(isValidReading(empty), false);
  assert.equal(isValidReading({ alpha: null, beta: 20, gamma: 5 }), false);
  assert.equal(isValidReading({ alpha: Number.NaN, beta: 20, gamma: 5 }), false);
  assert.equal(isValidReading(null), false);
  assert.equal(isValidReading({ alpha: 0, beta: 0, gamma: 0 }), true);
  const sensors = readingArrived(permissionAnswered(createSensors(), 'granted', 0), empty);
  assert.equal(sensors.status, 'waiting');
  assert.equal(checkSensors(sensors, SENSOR_TIMEOUT_MS).status, 'missing');
});

test('with no reading 1000 ms after permission, the sensors are missing', () => {
  for (const permission of ['granted', 'not-needed']) {
    const sensors = permissionAnswered(createSensors(), permission, 500);
    assert.equal(checkSensors(sensors, 1499).status, 'waiting', permission);
    assert.equal(checkSensors(sensors, 1500).status, 'missing', permission);
  }
});

test('denied permission or no sensors API means missing at once', () => {
  assert.equal(permissionAnswered(createSensors(), 'denied', 0).status, 'missing');
  assert.equal(sensorsUnsupported(createSensors()).status, 'missing');
});

test('while permission is unanswered, the status stays waiting', () => {
  const sensors = createSensors();
  assert.equal(checkSensors(sensors, 0).status, 'waiting');
  assert.equal(checkSensors(sensors, 60_000).status, 'waiting');
});

test('asking again doesn\'t push the deadline back', () => {
  const first = permissionAnswered(createSensors(), 'not-needed', 0);
  const again = permissionAnswered(first, 'not-needed', 900);
  assert.equal(again.deadline, SENSOR_TIMEOUT_MS);
});

test('once known, the status doesn\'t change', () => {
  const missing = checkSensors(permissionAnswered(createSensors(), 'granted', 0), SENSOR_TIMEOUT_MS);
  assert.equal(readingArrived(missing, READING).status, 'missing');
  const available = readingArrived(createSensors(), READING);
  assert.equal(permissionAnswered(available, 'denied', 0).status, 'available');
  assert.equal(sensorsUnsupported(available).status, 'available');
  assert.equal(checkSensors(available, 60_000).status, 'available');
});

test('a check that runs late gives queued readings one more chance', () => {
  // The page was busy loading, so the 1000 ms check runs at 2400 ms.
  const sensors = permissionAnswered(createSensors(), 'not-needed', 0);
  const late = checkSensors(sensors, 2400);
  assert.equal(late.status, 'waiting');
  assert.equal(late.deadline, 2400 + GRACE_MS);
  // The reading that was queued behind it arrives.
  assert.equal(readingArrived(late, READING).status, 'available');
  // Without one, the next check decides, even if it's late too.
  assert.equal(checkSensors(late, 2400 + GRACE_MS + 500).status, 'missing');
});
