// Fire Drill: starts the SDK with scene.js and adds each scenario's rules.
// See .kiro/specs/fire-drill/design.md.
//   Small fire: pull the pin, which swaps in the extinguisher the player can
//     pick up, then use it on the base of the fire until it's out.
//   Kitchen grease fire: cover the pan with the lid or the blanket, and turn
//     the stove knob off.
//   Electrical fire: open the breaker box and switch the power off, which
//     makes the fire one the extinguisher works on, then put it out.
// The timer addon (pressure mode) ends a scene with a timeout, set in scene.js.

import { startApp } from '../../sdk/index.js';
import { scene } from './scene.js';

/** How often the flame tips swap, in milliseconds. */
const PULSE_MS = 600;

/** The flames of each scenario's fire. Each has two tips that swap to make it pulse. */
const FLAMES = {
  'small-fire': { tips: ['bin-flame-tip-a', 'bin-flame-tip-b'], rest: ['bin-flame-outer', 'bin-flame-middle', 'bin-flame-inner'] },
  'grease-fire': { tips: ['pan-flame-tip-a', 'pan-flame-tip-b'], rest: ['pan-flame-outer', 'pan-flame-inner'] },
  'electrical-fire': { tips: ['socket-flame-tip-a', 'socket-flame-tip-b'], rest: ['socket-flame-outer', 'socket-flame-middle', 'socket-flame-inner'] },
};

/** The cover that shows on the pan for each item it accepts. */
const PAN_COVERS = { 'fire-blanket': 'pan-cover-blanket', 'pan-lid': 'pan-cover-lid' };

/**
 * The scenario rules, called once when the app starts.
 * @param {import('../../sdk/index.js').RuleHelpers & { settings: { reduceMotion: boolean } }} sdk
 */
function rules({ on, show, hide, endGame, settings }) {
  let sceneId = null;
  let fireOut = false;
  let phase = 0;
  let pulse = null;

  // The knob turns the stove off at value 1 or 3, and the pan has a cover.
  let covered = false;
  let heatOff = false;

  function stopPulse() {
    if (pulse !== null) clearInterval(pulse);
    pulse = null;
  }

  /** Shows one tip and hides the other. */
  function showTip(next) {
    const flames = FLAMES[sceneId];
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

  /** Puts the flames out: hides every flame and stops the pulse. */
  function extinguish() {
    fireOut = true;
    stopPulse();
    const flames = FLAMES[sceneId];
    for (const id of [...flames.rest, ...flames.tips]) hide(id);
  }

  on('scene:loaded', ({ id }) => {
    sceneId = id;
    fireOut = false;
    phase = 0;
    covered = false;
    heatOff = false;
    startPulse();
  });
  on('game:ended', stopPulse);

  // Pull: the pin comes out at the wall, and the extinguisher the player can pick up takes its place.
  on('object:opened', 'pin', () => {
    hide('pin');
    hide('extinguisher-mount');
    show('extinguisher');
  });

  // The flames shrink as the extinguisher works, and the fire is out when it completes.
  function putOutWith(fireId, flames) {
    on('object:used', fireId, ({ progress }) => {
      if (progress >= 1 / 3) hide(flames[0]);
      if (progress >= 2 / 3) hide(flames[1]);
    });
    on('object:completed', fireId, () => {
      extinguish();
      hide(fireId);
      endGame('win');
    });
  }
  putOutWith('bin-fire', FLAMES['small-fire'].rest);
  putOutWith('socket-fire', FLAMES['electrical-fire'].rest);

  // Grease fire: the pan's cover and the stove knob both have to be done.
  function checkGreaseFire() {
    if (covered && heatOff) endGame('win');
  }
  on('object:accepted', 'pan', ({ item }) => {
    show(PAN_COVERS[item]);
    covered = true;
    extinguish();
    checkGreaseFire();
  });
  on('object:turned', 'stove-knob', ({ value }) => {
    heatOff = value % 2 === 1;
    checkGreaseFire();
  });

  // Electrical fire: the cover opens, the switch shows, and only with the power off can the extinguisher work.
  on('object:opened', 'breaker-cover', () => show('breaker-switch'));
  on('object:turned', 'breaker-switch', ({ value }) => {
    const off = value % 2 === 1;
    if (off) {
      hide('socket-fire-live');
      show('socket-fire');
    } else {
      hide('socket-fire');
      show('socket-fire-live');
    }
  });
}

await startApp({ scene, rules });
