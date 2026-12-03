// Tests for Fire Drill's training UI: core.js (the checklist, the tips, which
// events tick which step, the mistakes and the report card), the safety theme
// in style.css (contrast, text size, touch targets), and what panel.js and
// main.js must not do. panel.js draws in a browser, so it is checked by hand.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { scene } from '../apps/fire-drill/scene.js';
import {
  SCENARIOS, SWEEP_PROGRESS, aimStep, cardRows, cardTitle, createTraining, formatTime, mistakeFor, stepsFor,
} from '../apps/fire-drill/core.js';

const read = (name) => readFileSync(new URL(`../apps/fire-drill/${name}`, import.meta.url), 'utf8');
const css = read('style.css');

test('every scenario has a checklist, a tip, a lesson and a place in the order, and they match scene.js', () => {
  assert.deepEqual(Object.keys(SCENARIOS), scene.scenes.map(({ id }) => id));
  assert.deepEqual(Object.values(SCENARIOS).map(({ next }) => next), ['grease-fire', 'electrical-fire', null]);
  for (const [id, scenario] of Object.entries(SCENARIOS)) {
    const objects = scene.scenes.find((entry) => entry.id === id).objects.map((object) => object.id);
    assert.ok(scenario.tip.length > 10 && scenario.lesson.length > 40, id);
    if (scenario.aim) for (const objectId of [scenario.aim.held, scenario.aim.base]) assert.ok(objects.includes(objectId), `${objectId} isn't in scene "${id}"`);
  }
});

test('the extinguisher scenarios list PASS: Pull, Aim, Squeeze, Sweep, with the power first in the electrical fire', () => {
  const pass = ['Pull the pin', 'Aim at the base of the fire', 'Squeeze the handle', 'Sweep side to side'];
  assert.deepEqual(SCENARIOS['small-fire'].steps.map(({ label }) => label), pass);
  assert.deepEqual(SCENARIOS['small-fire'].steps.map(({ key }) => key), ['P', 'A', 'S', 'S']);
  assert.equal(SCENARIOS['small-fire'].title, 'PASS');
  assert.deepEqual(SCENARIOS['electrical-fire'].steps.map(({ label }) => label), ['Cut the power first', ...pass]);
  assert.deepEqual(SCENARIOS['grease-fire'].steps.map(({ label }) => label), ['Smother the pan', 'Turn the heat off']);
});

test('each scenario has its instructor tip, with the one about water on a grease fire', () => {
  assert.equal(SCENARIOS['grease-fire'].tip, 'Never use water on a grease fire. Smother it.');
  assert.match(SCENARIOS['small-fire'].tip, /base of the fire/);
  assert.match(SCENARIOS['electrical-fire'].tip, /Cut the power first\. Never use water/);
  assert.match(SCENARIOS['grease-fire'].lesson, /spread/);
  assert.match(SCENARIOS['electrical-fire'].lesson, /carbon dioxide/);
});

test('the small fire: pulling the pin, squeezing and sweeping tick their steps, and aiming ticks Aim', () => {
  assert.deepEqual(stepsFor('small-fire', 'object:pulled', { id: 'extinguisher-pin' }), [{ step: 'pull', done: true }]);
  assert.deepEqual(stepsFor('small-fire', 'object:used', { id: 'bin-fire-base', progress: 0.1 }), [{ step: 'squeeze', done: true }]);
  assert.deepEqual(stepsFor('small-fire', 'object:used', { id: 'bin-fire-base', progress: SWEEP_PROGRESS }), [{ step: 'squeeze', done: true }, { step: 'sweep', done: true }]);
  assert.deepEqual(aimStep('small-fire', 'water-extinguisher', 'bin-fire-base'), [{ step: 'aim', done: true }]);
});

test('nothing ticks for what must not tick: other objects, other scenarios, no progress, and aiming without the extinguisher', () => {
  assert.deepEqual(stepsFor('small-fire', 'object:pulled', { id: 'breaker-cover' }), []);
  assert.deepEqual(stepsFor('grease-fire', 'object:pulled', { id: 'extinguisher-pin' }), [], 'the grease fire has no pin');
  assert.deepEqual(stepsFor('small-fire', 'object:used', { id: 'bin-fire-base', progress: 0 }), []);
  assert.deepEqual(stepsFor('small-fire', 'object:used', { id: 'socket-fire-base', progress: 0.5 }), []);
  assert.deepEqual(stepsFor('small-fire', 'object:opened', { id: 'extinguisher-pin' }), []);
  assert.deepEqual(stepsFor('nowhere', 'object:pulled', { id: 'extinguisher-pin' }), []);
  assert.deepEqual(stepsFor('small-fire', 'object:pulled'), []);
  assert.deepEqual(aimStep('small-fire', 'water-jug', 'bin-fire-base'), [], 'the jug is not the extinguisher');
  assert.deepEqual(aimStep('small-fire', 'water-extinguisher', 'water-jug'), [], 'not the base of the fire');
  assert.deepEqual(aimStep('small-fire', null, 'bin-fire-base'), []);
  assert.deepEqual(aimStep('small-fire', 'water-extinguisher', null), []);
  assert.deepEqual(aimStep('grease-fire', 'water-extinguisher', 'pan'), [], 'aiming has no place in the grease fire');
});

test('the grease fire: smothering the pan ticks a step, and the knob ticks Turn the heat off only when it is off', () => {
  assert.deepEqual(stepsFor('grease-fire', 'object:accepted', { id: 'pan', item: 'pan-lid' }), [{ step: 'smother', done: true }]);
  assert.deepEqual(stepsFor('grease-fire', 'object:turned', { id: 'stove-knob', value: 1 }), [{ step: 'heat', done: true }]);
  assert.deepEqual(stepsFor('grease-fire', 'object:turned', { id: 'stove-knob', value: 2 }), [{ step: 'heat', done: false }], 'back on unticks it');
  assert.deepEqual(stepsFor('grease-fire', 'object:turned', { id: 'stove-knob', value: 3 }), [{ step: 'heat', done: true }]);
});

test('the electrical fire: the power step follows the switch, and the PASS steps follow the extinguisher', () => {
  assert.deepEqual(stepsFor('electrical-fire', 'object:turned', { id: 'breaker-switch', value: 1 }), [{ step: 'power', done: true }]);
  assert.deepEqual(stepsFor('electrical-fire', 'object:turned', { id: 'breaker-switch', value: 0 }), [{ step: 'power', done: false }]);
  assert.deepEqual(stepsFor('electrical-fire', 'object:pulled', { id: 'extinguisher-pin' }), [{ step: 'pull', done: true }]);
  assert.deepEqual(stepsFor('electrical-fire', 'object:used', { id: 'socket-fire-base', progress: 0.5 }), [{ step: 'squeeze', done: true }, { step: 'sweep', done: true }]);
  assert.deepEqual(aimStep('electrical-fire', 'carbon-dioxide-extinguisher', 'socket-fire-base'), [{ step: 'aim', done: true }]);
  assert.deepEqual(aimStep('electrical-fire', 'water-extinguisher', 'socket-fire-base'), []);
});

test('mistakes are worded for what went wrong', () => {
  assert.equal(mistakeFor('electrical-fire', { id: 'socket-fire-base', item: 'water-extinguisher' }), 'Used a water extinguisher on an electrical fire.');
  assert.equal(mistakeFor('grease-fire', { id: 'pan', item: 'water-extinguisher' }), 'Used a water extinguisher on a grease fire.');
  assert.equal(mistakeFor('grease-fire', { id: 'pan', item: 'water-jug' }), 'Used water on a grease fire.');
  assert.equal(mistakeFor('electrical-fire', { id: 'socket-fire-base', item: 'water-jug' }), 'Used water on an electrical fire.');
  assert.equal(mistakeFor('small-fire', { id: 'bin-fire-base', item: 'water-jug' }), 'Tried a jug of water instead of the extinguisher.');
  assert.equal(mistakeFor('small-fire', { item: 'pan-lid' }), 'Chose the wrong item for the fire.');
  assert.equal(mistakeFor('small-fire'), 'Chose the wrong item for the fire.');
});

test('a training ticks each step once, unticks a switch turned back, and ignores steps it doesn\'t have', () => {
  const training = createTraining('grease-fire', 0);
  assert.equal(training.apply({ step: 'smother', done: true }, 1000), true);
  assert.equal(training.apply({ step: 'smother', done: true }, 2000), false, 'ticking twice changes nothing');
  assert.equal(training.apply({ step: 'pull', done: true }, 3000), false, 'a step from another scenario');
  assert.equal(training.apply({ step: 'heat', done: false }, 3000), false, 'unticking what was never ticked');
  assert.equal(training.apply({ step: 'heat', done: true }, 4000), true);
  assert.equal(training.apply({ step: 'heat', done: false }, 5000), true);
  assert.equal(training.isDone('smother'), true);
  assert.equal(training.isDone('heat'), false);
  assert.throws(() => createTraining('nowhere', 0), /no scenario with that id. Scenarios: small-fire, grease-fire, electrical-fire/);
});

test('the report card: time taken, steps done, in the right order, mistakes, the lesson and what comes next', () => {
  const training = createTraining('small-fire', 10_000);
  for (const [step, at] of [['pull', 12_000], ['aim', 15_000], ['squeeze', 16_000], ['sweep', 20_000]]) training.apply({ step, done: true }, at);
  const summary = training.summarise(52_000, 'win');
  assert.deepEqual(
    { title: summary.title, seconds: summary.seconds, stepsDone: summary.stepsDone, stepsTotal: summary.stepsTotal, inOrder: summary.inOrder, mistakes: summary.mistakes, next: summary.next },
    { title: 'Fire out', seconds: 42, stepsDone: 4, stepsTotal: 4, inOrder: true, mistakes: [], next: 'grease-fire' },
  );
  assert.equal(summary.lesson, SCENARIOS['small-fire'].lesson);
  assert.deepEqual(cardRows(summary), [['Time taken', '0:42'], ['Steps done', '4 of 4'], ['Steps in the right order', 'Yes'], ['Mistakes', '0']]);
});

test('steps done out of order say so, and a scenario with no right order says either is fine', () => {
  const wrong = createTraining('electrical-fire', 0);
  wrong.apply({ step: 'pull', done: true }, 1000);
  wrong.apply({ step: 'power', done: true }, 2000);
  const summary = wrong.summarise(30_000, 'timeout');
  assert.equal(summary.inOrder, false, 'the power comes first');
  assert.equal(cardRows(summary)[2][1], 'No');
  assert.equal(summary.title, "Time's up");
  assert.equal(summary.next, null, 'no next scenario without a win');

  const right = createTraining('electrical-fire', 0);
  for (const step of ['power', 'pull', 'aim', 'squeeze', 'sweep']) right.apply({ step, done: true }, 1000);
  assert.equal(right.summarise(2000, 'win').inOrder, true);
  assert.equal(right.summarise(2000, 'win').next, null, 'the electrical fire is the last scenario');

  const grease = createTraining('grease-fire', 0);
  grease.apply({ step: 'heat', done: true }, 1000);
  grease.apply({ step: 'smother', done: true }, 2000);
  const greaseSummary = grease.summarise(3000, 'win');
  assert.equal(greaseSummary.inOrder, null);
  assert.equal(cardRows(greaseSummary)[2][1], 'Either order is fine');
  assert.equal(greaseSummary.next, 'electrical-fire');
});

test('the report card counts the mistakes, and an unticked step is not counted as done', () => {
  const training = createTraining('grease-fire', 0);
  training.addMistake(mistakeFor('grease-fire', { item: 'water-jug' }));
  training.addMistake('');
  training.addMistake(undefined);
  training.apply({ step: 'heat', done: true }, 1000);
  training.apply({ step: 'heat', done: false }, 2000);
  const summary = training.summarise(5000, 'lose');
  assert.deepEqual(summary.mistakes, ['Used water on a grease fire.']);
  assert.equal(summary.stepsDone, 0);
  assert.equal(summary.title, 'Drill ended');
  assert.deepEqual(cardRows(summary).map(([label, value]) => `${label}: ${value}`), ['Time taken: 0:05', 'Steps done: 0 of 2', 'Steps in the right order: Either order is fine', 'Mistakes: 1']);
});

test('a card with the right steps in order but none done is not praised', () => {
  const summary = createTraining('small-fire', 0).summarise(1000, 'timeout');
  assert.equal(cardRows(summary)[2][1], 'No steps done');
});

test('summarise gives copies, so the card can\'t change the training', () => {
  const training = createTraining('small-fire', 0);
  training.addMistake('x');
  training.summarise(1000, 'win').mistakes.push('y');
  assert.deepEqual(training.summarise(1000, 'win').mistakes, ['x']);
});

test('formatTime and cardTitle', () => {
  assert.deepEqual([0, 5, 42, 60, 125, 3599.6, -3].map(formatTime), ['0:00', '0:05', '0:42', '1:00', '2:05', '60:00', '0:00']);
  assert.deepEqual(['win', 'timeout', 'lose', ''].map(cardTitle), ['Fire out', "Time's up", 'Drill ended', 'Drill ended']);
});

// The theme: contrast, text size and touch targets, read from style.css.

/** The value of a custom property in :root, such as --fd-red. */
function variable(name) {
  const match = css.match(new RegExp(`${name}:\\s*(#[0-9a-f]{6})`, 'i'));
  assert.ok(match, `style.css has no ${name}`);
  return match[1];
}

/** WCAG contrast ratio between two #rrggbb colors. */
function contrast(a, b) {
  const luminance = (hex) => {
    const [r, g, bl] = [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

test('the theme is white and dark grey with safety red, green and yellow', () => {
  assert.equal(variable('--fd-text'), '#ffffff');
  assert.equal(variable('--fd-grey'), '#22262a');
  assert.equal(variable('--fd-red'), '#c62828');
  assert.equal(variable('--fd-yellow'), '#ffc400');
  assert.match(css, /--fd-font: "Segoe UI", "Helvetica Neue", Arial, system-ui, sans-serif/);
});

test('every text color has at least 4.5:1 contrast on the background it sits on', () => {
  const [text, muted, grey, greyLight, red, green, yellow, ink] = ['--fd-text', '--fd-muted', '--fd-grey', '--fd-grey-light', '--fd-red', '--fd-green', '--fd-yellow', '--fd-ink'].map(variable);
  const pairs = [
    ['white on dark grey', text, grey], ['white on light grey', text, greyLight], ['muted on dark grey', muted, grey], ['muted on light grey', muted, greyLight],
    ['yellow on dark grey', yellow, grey], ['yellow on light grey', yellow, greyLight], ['ink on yellow', ink, yellow], ['white on red', text, red], ['white on green', text, green],
    ['the timer\'s low time on dark grey', '#ff8a80', grey],
  ];
  for (const [name, foreground, background] of pairs) assert.ok(contrast(foreground, background) >= 4.5, `${name}: ${contrast(foreground, background).toFixed(2)}`);
  assert.ok(css.includes('--tv-timer-low: #ff8a80'), 'the timer pair above is the one in the stylesheet');
  assert.ok(contrast(variable('--fd-focus'), grey) >= 3, 'the focus ring');
});

test('every font size is at least 16px', () => {
  // Every `font:` and `font-size:` declaration, but not the --fd-font variable.
  const sizes = [...css.matchAll(/(?<![-\w])font(?:-size)?:\s*([^;]+);/g)].map((match) => match[1]).filter((value) => value !== 'inherit');
  assert.ok(sizes.length >= 5, `found ${sizes.length} font declarations`);
  for (const value of sizes) {
    const inner = value.match(/max\(\s*(\d+)px/);
    assert.ok(inner && Number(inner[1]) >= 16, `font size "${value}" can be under 16px`);
  }
});

test('buttons and the checklist title are at least 44 x 44 px', () => {
  for (const selector of ['.fd-button', '.fd-title']) {
    const block = css.match(new RegExp(`${selector.replace('.', '\\.')} \\{([^}]*)\\}`));
    assert.ok(block, `no rule for ${selector}`);
    assert.match(block[1], /min-width:\s*44px/, selector);
    assert.match(block[1], /min-height:\s*44px/, selector);
  }
});

test('nothing in the stylesheet animates or flashes, and nothing loads from a file', () => {
  assert.doesNotMatch(css, /@keyframes|animation|transition/);
  assert.doesNotMatch(css, /url\(|@import/);
});

test('the theme sets the SDK\'s own variables, with selectors that win over the SDK\'s stylesheet', () => {
  for (const name of ['--tv-text', '--tv-muted', '--tv-bg', '--tv-surface', '--tv-accent', '--tv-accent-text', '--tv-focus']) assert.match(css, new RegExp(`body \\.tv-ui \\{[^}]*${name}:`), name);
  for (const name of ['--tv-timer-text', '--tv-timer-bg', '--tv-timer-low']) assert.match(css, new RegExp(`body \\.tv-timer \\{[^}]*${name}:`), name);
  for (const name of ['--tv-coach-text', '--tv-coach-bg', '--tv-coach-accent', '--tv-coach-muted']) assert.match(css, new RegExp(`body \\.tv-coach \\{[^}]*${name}:`), name);
});

test('the panel lets touches through to the space, except on its title', () => {
  assert.match(css, /\.fd-panel \{[^}]*pointer-events: none/);
  assert.match(css, /\.fd-title \{[^}]*pointer-events: auto/);
});

test('panel.js sets text with textContent only, and styles only through classes', () => {
  const source = read('panel.js');
  assert.doesNotMatch(source, /innerHTML|outerHTML|insertAdjacentHTML|document\.write/);
  assert.doesNotMatch(source, /\.style\b|setAttribute\(\s*['"]style/);
  assert.match(source, /textContent/);
});

test('main.js opens the card after the SDK\'s end screen, and ticks steps before the rules can end the game', () => {
  const source = read('main.js');
  assert.match(source, /CARD_DELAY_MS/);
  assert.ok(source.indexOf("on('object:rejected'") < source.indexOf("on('object:opened', 'extinguisher-pin'"), 'the training listeners come before the scenario rules');
  assert.ok(source.indexOf("on(name, (detail) => {") < source.indexOf('putOutWith(SCENARIOS'), 'the steps are ticked before the fire is put out');
});
