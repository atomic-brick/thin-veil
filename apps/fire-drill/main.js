// Fire Drill: starts the SDK with scene.js and adds each scenario's rules.
// See .kiro/specs/fire-drill/design.md and .kiro/specs/drill-restyle/design.md.
//   Small fire: pull the pin, which swaps in the extinguisher the player can
//     pick up, then use it on the base of the fire until it's out.
//   Kitchen grease fire: cover the pan with the lid or the blanket, and turn
//     the stove knob off.
//   Electrical fire: pull the breaker cover open and switch the power off,
//     which makes the fire one the extinguisher works on, then put it out.
// The flames shrink as the fire goes out, its smoke lingers for a moment, and
// the sounds start and stop with what the player does. The timer addon
// (pressure mode) ends a scene with a timeout, set in scene.js.

import { startApp } from '../../sdk/index.js';
import { scene } from './scene.js';
import { aimStep, createTraining, mistakeFor, stepsFor } from './core.js';
import { createPanel } from './panel.js';

/** How often the flame tips swap, in milliseconds. */
const PULSE_MS = 600;

/** How long a fire's smoke lingers after the fire is out, in milliseconds. */
const LINGER_MS = 3000;

/** How long after the alarm the fire starts to crackle, so both captions show. */
const CRACKLE_DELAY_MS = 2500;

/** The hiss stops when no object:used event has come for this long, in milliseconds. */
const HISS_GAP_MS = 450;

/** How often to check whether the player is aiming the extinguisher at the base of the fire, in milliseconds. */
const AIM_MS = 150;

/** How long after the game ends the report card opens, so it opens after the SDK's end screen and is on top of it. */
const CARD_DELAY_MS = 80;

/** The running app, set once startApp() has resolved. The report card's buttons use it. */
let app = null;

/** The ids of one fire's flames: three layers, two tips that swap to make it pulse, and the smoke that lingers. */
const flamesOf = (name) => ({
  rest: [`${name}-flame-outer`, `${name}-flame-middle`, `${name}-flame-inner`],
  tips: [`${name}-flame-tip-a`, `${name}-flame-tip-b`],
  smoke: `${name}-smoke`,
});

/** Each scenario's fire, and the extinguisher it is put out with, if any. */
const SCENARIOS = {
  'small-fire': { ...flamesOf('bin'), base: 'bin-fire-base', mount: 'water-extinguisher-mount', held: 'water-extinguisher' },
  'grease-fire': { ...flamesOf('pan') },
  'electrical-fire': { ...flamesOf('socket'), base: 'socket-fire-base', mount: 'carbon-dioxide-extinguisher-mount', held: 'carbon-dioxide-extinguisher' },
};

/** The cover that shows on the pan for each item it accepts. */
const PAN_COVERS = { 'fire-blanket': 'pan-cover-blanket', 'pan-lid': 'pan-cover-lid' };

/** Does something with an id the scene may not have, such as stopping a sound it doesn't play, and carries on if it fails. */
function quietly(action, id) {
  try {
    action(id);
  } catch {
    // The scene has no such object or sound, or it changed meanwhile.
  }
}

/**
 * The scenario rules, called once when the app starts.
 * @param {import('../../sdk/index.js').RuleHelpers & { settings: { reduceMotion: boolean } }} sdk
 */
function rules({ on, show, hide, endGame, playSound, stopSound, settings }) {
  let sceneId = null;
  let fireOut = false;
  let phase = 0;
  let pulse = null;
  let crackleTimer = null;
  let hissTimer = null;
  let hissOn = false;
  let smokeTimer = null;

  // The knob turns the stove off at value 1 or 3, and the pan has a cover.
  let covered = false;
  let heatOff = false;

  const fire = () => SCENARIOS[sceneId];

  // The training panel and the report card. These listeners come first, so a step is ticked
  // before the rules below end the game, and the report card counts it.
  const panel = createPanel();
  const titles = Object.fromEntries(scene.scenes.map(({ id, title }) => [id, title]));
  let training = null;
  let aimTimer = null;
  let cardTimer = null;

  /** Ticks, or unticks, the checklist steps an event changes. */
  function tick(changes) {
    for (const change of changes) {
      if (training.apply(change, performance.now())) panel.update(change.step, change.done);
    }
  }

  function stopAiming() {
    clearInterval(aimTimer);
    aimTimer = null;
  }

  /**
   * Loads a scenario through the SDK's own menu: showMenu() closes the end screen and opens the menu, and
   * pressing the scenario's button loads it, with the loading indicator and everything else the SDK does.
   */
  function play(id) {
    panel.closeCard();
    if (!app || !id) return;
    app.ui.showMenu();
    const choice = [...document.querySelectorAll('.tv-ui-menu-screen button')].find((node) => node.textContent === titles[id]);
    choice?.click();
  }

  on('scene:loaded', ({ id }) => {
    clearTimeout(cardTimer);
    stopAiming();
    panel.closeCard();
    training = createTraining(id, performance.now());
    panel.show(training.scenario);
    // Aiming has no SDK event, so ask the space where the player points the extinguisher.
    if (training.scenario.aim) {
      aimTimer = setInterval(() => {
        if (app) tick(aimStep(id, app.space.getHeld(), app.space.getTarget()));
      }, AIM_MS);
    }
  });
  for (const name of ['object:pulled', 'object:turned', 'object:accepted', 'object:used']) {
    on(name, (detail) => {
      if (training) tick(stepsFor(training.sceneId, name, detail));
    });
  }
  on('object:rejected', (detail) => {
    if (training) training.addMistake(mistakeFor(training.sceneId, detail));
  });
  on('game:ended', ({ result }) => {
    stopAiming();
    panel.hide();
    if (!training) return;
    const summary = training.summarise(performance.now(), result);
    const { sceneId: ended } = training;
    cardTimer = setTimeout(() => panel.showCard(summary, {
      sceneTitle: titles[ended],
      nextTitle: summary.next ? titles[summary.next] : null,
      onRetry: () => play(ended),
      onNext: () => play(summary.next),
      onReport: () => panel.closeCard(),
    }), CARD_DELAY_MS);
  });

  function stopPulse() {
    if (pulse !== null) clearInterval(pulse);
    pulse = null;
  }

  /** Shows one tip and hides the other. */
  function showTip(next) {
    const flames = fire();
    if (!flames || fireOut) return;
    phase = next;
    show(flames.tips[next]);
    hide(flames.tips[1 - next]);
  }

  /** Swaps the tips every PULSE_MS. With reduce motion on, the tips stay still. */
  function startPulse() {
    stopPulse();
    pulse = setInterval(() => {
      if (fireOut) return;
      if (settings.reduceMotion === true) {
        if (phase !== 0) showTip(0);
        return;
      }
      showTip(1 - phase);
    }, PULSE_MS);
  }

  function stopHiss() {
    clearTimeout(hissTimer);
    hissTimer = null;
    if (hissOn) quietly(stopSound, 'extinguisher-hiss');
    hissOn = false;
  }

  /** The hiss plays while object:used events keep coming, and stops shortly after they don't. */
  function hiss() {
    if (!hissOn) {
      hissOn = true;
      quietly(playSound, 'extinguisher-hiss');
    }
    clearTimeout(hissTimer);
    hissTimer = setTimeout(stopHiss, HISS_GAP_MS);
  }

  /** Stops the alarm, the crackle and the hiss. */
  function silence() {
    clearTimeout(crackleTimer);
    crackleTimer = null;
    stopHiss();
    quietly(stopSound, 'fire-crackle');
    quietly(stopSound, 'smoke-alarm');
  }

  /** Puts the flames out: hides every flame, stops the pulse and the crackle, and lets the smoke linger. */
  function extinguish() {
    fireOut = true;
    stopPulse();
    const flames = fire();
    for (const id of [...flames.rest, ...flames.tips]) hide(id);
    clearTimeout(crackleTimer);
    quietly(stopSound, 'fire-crackle');
    const { smoke } = flames;
    smokeTimer = setTimeout(() => quietly(hide, smoke), LINGER_MS);
  }

  /** The player has put the fire out: the alarm stops, a chime rings, and the game is won. */
  function win() {
    silence();
    quietly(playSound, 'success-chime');
    endGame('win');
  }

  on('scene:loaded', ({ id }) => {
    // Anything left over from the scene before, such as smoke that was lingering, has no place in this one.
    clearTimeout(smokeTimer);
    clearTimeout(crackleTimer);
    stopHiss();
    sceneId = id;
    fireOut = false;
    phase = 0;
    covered = false;
    heatOff = false;
    startPulse();
    // The alarm starts with the scene. The fire crackles a moment later, so both captions are seen.
    crackleTimer = setTimeout(() => {
      if (!fireOut && sceneId === id) quietly(playSound, 'fire-crackle');
    }, CRACKLE_DELAY_MS);
  });
  // A timeout or a win: the loops stop. The smoke carries on for its moment.
  on('game:ended', () => {
    stopPulse();
    silence();
  });

  // Pull: the pin comes out at the wall, and the extinguisher the player can pick up takes its place.
  on('object:opened', 'extinguisher-pin', () => {
    const { mount, held } = fire();
    hide('extinguisher-pin');
    hide(mount);
    show(held);
    quietly(playSound, 'pin-click');
  });

  // Squeeze: the hiss plays while the player squeezes. The flames shrink as the extinguisher works: the outer
  // layer goes at a third of the progress and the middle one at two thirds, and the fire's light and the
  // layers' glow halos shrink with them. The fire is out when it completes.
  function putOutWith(base) {
    on('object:used', base, ({ progress }) => {
      const { rest } = fire();
      hiss();
      if (progress >= 1 / 3) hide(rest[0]);
      if (progress >= 2 / 3) hide(rest[1]);
    });
    on('object:completed', base, () => {
      extinguish();
      hide(base);
      win();
    });
  }
  putOutWith(SCENARIOS['small-fire'].base);
  putOutWith(SCENARIOS['electrical-fire'].base);

  // Grease fire: the pan's cover and the stove knob both have to be done.
  function checkGreaseFire() {
    if (covered && heatOff) win();
  }
  on('object:accepted', 'pan', ({ item }) => {
    show(PAN_COVERS[item]);
    covered = true;
    extinguish();
    checkGreaseFire();
  });
  on('object:turned', 'stove-knob', ({ value }) => {
    quietly(playSound, 'knob-click');
    heatOff = value % 2 === 1;
    checkGreaseFire();
  });

  // Electrical fire: the cover opens, the switch shows, and only with the power off can the extinguisher work.
  on('object:opened', 'breaker-cover', () => show('breaker-switch'));
  on('object:turned', 'breaker-switch', ({ value }) => {
    quietly(playSound, 'breaker-clunk');
    const off = value % 2 === 1;
    if (off) {
      hide('socket-fire-live');
      show('socket-fire-base');
    } else {
      hide('socket-fire-base');
      show('socket-fire-live');
    }
  });
}

app = await startApp({ scene, rules });
