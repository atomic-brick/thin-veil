// Tests for the gesture coach: its steps, what ticks them, what is saved, and its stylesheet.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  COACH_EVENTS, HAND_STEPS, TOUCH_STEPS, coachKey, createCoach, parseSeen, serializeSeen,
} from '../sdk/hand/core/coach.js';
import { EVENT_NAME } from '../sdk/events/core/bus.js';

const doneIds = (coach) => coach.steps().filter((step) => step.done).map((step) => step.id);

test('the hand practice is show, pinch, hold and twist; the touch practice is tap, hold and drag', () => {
  assert.deepEqual(HAND_STEPS.map((step) => step.id), ['show', 'pinch', 'hold', 'twist']);
  assert.deepEqual(TOUCH_STEPS.map((step) => step.id), ['tap', 'hold', 'drag']);
  for (const step of [...HAND_STEPS, ...TOUCH_STEPS]) assert.ok(step.label.length > 0 && step.label.length < 50, step.id);
});

test('every event a practice listens to is a valid event name', () => {
  for (const name of COACH_EVENTS) assert.match(name, EVENT_NAME);
  for (const step of [...HAND_STEPS, ...TOUCH_STEPS]) assert.ok(step.event === '' || COACH_EVENTS.includes(step.event), step.id);
});

test('a hand practice starts with nothing done, and the first step next', () => {
  const coach = createCoach('hand');
  assert.deepEqual(doneIds(coach), []);
  assert.equal(coach.next().id, 'show');
  assert.equal(coach.isDone(), false);
});

test('each gesture ticks its own step, and the practice is done when all are', () => {
  const coach = createCoach('hand');
  assert.deepEqual(coach.setHandVisible(true), ['show']);
  assert.deepEqual(coach.handleEvent('hand:tapped'), ['pinch']);
  assert.deepEqual(coach.handleEvent('hand:held'), ['hold']);
  assert.equal(coach.next().id, 'twist');
  assert.deepEqual(coach.handleEvent('hand:used'), ['twist']);
  assert.equal(coach.isDone(), true);
  assert.equal(coach.next(), null);
});

test('a step ticks once, and the hand leaving doesn\'t untick "show"', () => {
  const coach = createCoach('hand');
  coach.setHandVisible(true);
  assert.deepEqual(coach.setHandVisible(true), []);
  assert.deepEqual(coach.setHandVisible(false), []);
  assert.deepEqual(doneIds(coach), ['show']);
  coach.handleEvent('hand:tapped');
  assert.deepEqual(coach.handleEvent('hand:tapped'), []);
});

test('steps can be done in any order, and the next one is the first left', () => {
  const coach = createCoach('hand');
  coach.handleEvent('hand:held');
  assert.equal(coach.next().id, 'show');
  coach.handleEvent('hand:used');
  assert.deepEqual(doneIds(coach), ['hold', 'twist']);
});

test('events that no step wants change nothing', () => {
  const coach = createCoach('hand');
  assert.deepEqual(coach.handleEvent('hand:dragged'), []);
  assert.deepEqual(coach.handleEvent('hand:released'), []);
  assert.deepEqual(coach.handleEvent('object:picked'), []);
  assert.deepEqual(doneIds(coach), []);
});

test('the touch practice ticks on tap, hold and drag, and ignores the camera hand', () => {
  const coach = createCoach('touch');
  assert.deepEqual(coach.setHandVisible(true), []);
  assert.deepEqual(coach.handleEvent('hand:used'), []);
  assert.deepEqual(coach.handleEvent('hand:tapped'), ['tap']);
  assert.deepEqual(coach.handleEvent('hand:dragged'), ['drag']);
  assert.equal(coach.isDone(), false);
  assert.deepEqual(coach.handleEvent('hand:held'), ['hold']);
  assert.equal(coach.isDone(), true);
});

test('steps() gives copies, so changing them changes nothing', () => {
  const coach = createCoach('touch');
  coach.steps()[0].done = true;
  assert.deepEqual(doneIds(coach), []);
});

test('the coach is saved per app, next to its settings', () => {
  assert.equal(coachKey('thin-veil:settings:apps/fire-drill'), 'thin-veil:settings:apps/fire-drill:coach');
  assert.notEqual(coachKey('thin-veil:settings:apps/fire-drill'), coachKey('thin-veil:settings:apps/escape-room'));
});

test('what was seen is read back, and anything odd counts as not seen', () => {
  assert.deepEqual(parseSeen(serializeSeen({ hand: true, touch: false })), { hand: true, touch: false });
  assert.deepEqual(parseSeen(serializeSeen({ hand: false, touch: true })), { hand: false, touch: true });
  for (const text of [null, '', 'nope', '[]', '3', '{"hand":"yes","touch":1}', '{}']) {
    assert.deepEqual(parseSeen(text), { hand: false, touch: false }, String(text));
  }
});

test('only true or false is saved', () => {
  assert.equal(serializeSeen({ hand: true, touch: undefined }), '{"hand":true,"touch":false}');
});

// The stylesheet

const css = readFileSync(new URL('../sdk/hand/coach.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

function cssRules(source) {
  return [...source.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((match) => ({
    selector: match[1].trim().replace(/\s+/g, ' '),
    declarations: Object.fromEntries(match[2].split(';').map((part) => part.trim()).filter(Boolean).map((part) => {
      const colon = part.indexOf(':');
      return [part.slice(0, colon).trim(), part.slice(colon + 1).trim()];
    })),
  }));
}

function contrast(a, b) {
  const luminance = (hex) => {
    const [r, g, b2] = [1, 3, 5]
      .map((start) => parseInt(hex.slice(start, start + 2), 16) / 255)
      .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b2;
  };
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

const rules = cssRules(css);
const rule = (selector) => rules.find((item) => item.selector === selector);
const card = rule('.tv-coach');

test('the coach\'s text colors have at least 4.5:1 contrast on its background', () => {
  for (const name of ['tv-coach-text', 'tv-coach-muted', 'tv-coach-accent']) {
    assert.match(card.declarations[`--${name}`], /^#[0-9a-f]{6}$/, name);
    const ratio = contrast(card.declarations[`--${name}`], card.declarations['--tv-coach-bg']);
    assert.ok(ratio >= 4.5, `${name} on the background is ${ratio.toFixed(2)}:1`);
  }
  const button = rule('.tv-coach-skip');
  assert.ok(contrast(card.declarations['--tv-coach-bg'], card.declarations['--tv-coach-accent']) >= 4.5, 'button text on the button');
  assert.equal(button.declarations.color, 'var(--tv-coach-bg)');
  assert.equal(button.declarations.background, 'var(--tv-coach-accent)');
});

test('the coach\'s text is at least 16px', () => {
  for (const { selector, declarations } of rules) {
    const size = declarations['font-size'];
    if (size !== undefined) assert.match(size, /^max\(16px, [\d.]+rem\)$/, selector);
  }
  assert.match(card.declarations['font-size'], /^max\(16px,/);
  assert.equal(rule('.tv-coach-skip').declarations.font, 'inherit', 'the button takes the card\'s size');
});

test('the Skip button is at least 44 x 44 px and takes touches, while the card lets them through', () => {
  const button = rule('.tv-coach-skip');
  assert.equal(button.declarations['min-width'], '44px');
  assert.equal(button.declarations['min-height'], '44px');
  assert.equal(button.declarations['pointer-events'], 'auto');
  assert.equal(card.declarations['pointer-events'], 'none');
});

test('a step that is done differs in weight as well as color', () => {
  assert.equal(rule('.tv-coach-done').declarations['font-weight'], '700');
});

test('nothing flashes or animates', () => {
  assert.doesNotMatch(css, /animation|transition|@keyframes|blink/);
});
