// Fire Drill: fire safety training in one shared office kitchen, made of
// built-in shapes. Each scenario is its own scene in the same room. Plain
// data: main.js adds the rules, such as swapping in the extinguisher once the
// pin is pulled. See .kiro/specs/fire-drill/.
//
// Layout, with the player facing -Z at the start:
// ahead (-Z wall): the counter with the stove, the water jug and the pan lid,
//   and the fire blanket on the wall to the right of the counter
// right (+X wall): the door, with the fire extinguisher on the wall beside it
// left (-X wall): the desk with the bin beside it, a wall socket and the breaker box

const ORANGE = '#ff8f00';
const AMBER = '#ffb300';
const YELLOW = '#ffe082';

/** The office kitchen every scenario shares. */
const room = {
  size: [5, 2.8, 5],
  wallColor: '#e4e1da',
  floorColor: '#8a8d91',
  furniture: [
    { shape: 'box', size: [2.4, 0.9, 0.6], position: [0, 0.45, -2.2], color: '#c8c3b8' }, // counter
    { shape: 'box', size: [0.6, 0.02, 0.5], position: [0.5, 0.91, -2.2], color: '#2b2b2b' }, // stove top
    { shape: 'box', size: [0.6, 0.75, 1.2], position: [-2.2, 0.375, -0.4], color: '#8b6a4a' }, // desk
    { shape: 'cylinder', size: [0.35, 0.45, 0.35], position: [-2.1, 0.225, -1.4], color: '#5a5f66' }, // bin
    { shape: 'box', size: [0.02, 0.1, 0.1], position: [-2.49, 0.35, 0.5], color: '#f5f5f5' }, // wall socket
    { shape: 'box', size: [0.06, 0.45, 0.35], position: [-2.47, 1.5, 1.2], color: '#b8bcc2' }, // breaker box
    { shape: 'box', size: [0.05, 2.05, 0.9], position: [2.47, 1.025, 0.9], color: '#9c7b5b' }, // door
    { shape: 'box', size: [0.04, 0.3, 0.3], position: [2.48, 2.35, 0.9], color: '#2e7d32' }, // exit sign
  ],
};

// Things that are props in one scenario and scenery in another. Scenery is
// an object with no abilities, so the player can't target it.
const EXTINGUISHER = { shape: 'cylinder', size: [0.16, 0.5, 0.16], position: [2.38, 0.75, 0.1], color: '#c62828' };
const PIN = { shape: 'cylinder', size: [0.03, 0.08, 0.03], position: [2.27, 1.02, 0.1], rotation: [0, 0, 90], color: '#ffd54f' };
const FIRE_BLANKET = { shape: 'box', size: [0.3, 0.4, 0.06], position: [1.7, 1.4, -2.46], color: '#d32f2f' };
const WATER_JUG = { shape: 'cylinder', size: [0.14, 0.24, 0.14], position: [-0.6, 1.02, -2.2], color: '#4fc3f7' };
const PAN = { shape: 'cylinder', size: [0.28, 0.06, 0.28], position: [0.5, 0.95, -2.2], color: '#424242' };
const PAN_LID = { shape: 'cylinder', size: [0.3, 0.02, 0.3], position: [-0.05, 0.91, -2.2], color: '#9e9e9e' };
const STOVE_KNOB = { shape: 'box', size: [0.03, 0.09, 0.03], position: [0.5, 0.75, -1.88], color: '#212121' };

/** @type {import('../../sdk/space/core/scene-format.js').SceneFile} */
export const scene = {
  title: 'Fire Drill',
  notice: 'Contains small simulated fires. No injuries are shown.',
  walking: true,
  // No calm mode. Pressure mode is the timer's optional switch on the start
  // screen, off by default: 90 seconds for each scenario while it's on.
  addons: {
    timer: { seconds: 90, optional: { label: 'Pressure mode', default: false } },
  },
  scenes: [
    {
      id: 'small-fire',
      title: 'Small fire',
      room,
      endings: {
        win: { title: 'Fire out', text: 'You pulled the pin, aimed at the base, squeezed and swept. The bin fire is out.' },
        timeout: { title: "Time's up", text: 'Take your time: pull the pin, aim at the base of the fire, then squeeze and sweep.' },
        delaySeconds: 0,
      },
      objects: [
        // Pull: the pin slides out at the wall. main.js then hides the pin and
        // the mounted extinguisher, and shows the one the player can pick up.
        { id: 'extinguisher-mount', ...EXTINGUISHER },
        { id: 'pin', ...PIN, abilities: { open: { slide: [-0.15, 0, 0] } } },
        { id: 'extinguisher', ...EXTINGUISHER, hidden: true, abilities: { pickUp: true } },

        // Aim, Squeeze, Sweep: the target is the base of the flames.
        {
          id: 'bin-fire',
          shape: 'cylinder',
          size: [0.3, 0.06, 0.3],
          position: [-2.1, 0.48, -1.4],
          color: '#e65100',
          abilities: {
            use: { items: ['extinguisher'], seconds: 4, sweep: true, wrongHint: 'Try the fire extinguisher by the door.' },
            clue: { text: 'Aim at the base of the fire, then squeeze and sweep.' },
          },
        },
        // The flames shrink as the fire goes out: main.js hides the outer one
        // at a third of the progress, the middle one at two thirds, and the
        // rest when it's out. It swaps the two tips to make them pulse.
        { id: 'bin-flame-outer', shape: 'sphere', size: [0.34, 0.55, 0.34], position: [-2.1, 0.75, -1.4], color: ORANGE },
        { id: 'bin-flame-middle', shape: 'sphere', size: [0.24, 0.42, 0.24], position: [-2.1, 0.7, -1.4], color: AMBER },
        { id: 'bin-flame-inner', shape: 'sphere', size: [0.14, 0.3, 0.14], position: [-2.1, 0.66, -1.4], color: YELLOW },
        { id: 'bin-flame-tip-a', shape: 'sphere', size: [0.1, 0.22, 0.1], position: [-2.08, 1.04, -1.4], color: AMBER },
        { id: 'bin-flame-tip-b', shape: 'sphere', size: [0.1, 0.2, 0.1], position: [-2.12, 1.0, -1.38], color: ORANGE, hidden: true },

        // The wrong choice.
        { id: 'water-jug', ...WATER_JUG, abilities: { pickUp: true } },

        // Scenery in this scenario.
        { id: 'fire-blanket', ...FIRE_BLANKET },
        { id: 'pan', ...PAN },
        { id: 'pan-lid', ...PAN_LID },
        { id: 'stove-knob', ...STOVE_KNOB },
      ],
    },
    {
      id: 'grease-fire',
      title: 'Kitchen grease fire',
      room,
      endings: {
        win: { title: 'Fire out', text: 'You smothered the pan instead of using water, and turned off the heat.' },
        timeout: { title: "Time's up", text: 'Cover the pan with the lid or the fire blanket, then turn off the heat. Never use water.' },
        delaySeconds: 0,
      },
      objects: [
        // The pan takes the lid or the fire blanket. Anything else, such as
        // the water jug, shows the hint, which counts as a mistake.
        {
          id: 'pan',
          ...PAN,
          abilities: { accept: { accepts: ['fire-blanket', 'pan-lid'], hint: 'Water makes grease fires spread. Try smothering it.' } },
        },
        // main.js hides the flames when the pan is covered, and swaps the tips to pulse.
        { id: 'pan-flame-outer', shape: 'sphere', size: [0.26, 0.4, 0.26], position: [0.5, 1.15, -2.2], color: ORANGE },
        { id: 'pan-flame-inner', shape: 'sphere', size: [0.16, 0.28, 0.16], position: [0.5, 1.11, -2.2], color: YELLOW },
        { id: 'pan-flame-tip-a', shape: 'sphere', size: [0.09, 0.2, 0.09], position: [0.52, 1.4, -2.2], color: AMBER },
        { id: 'pan-flame-tip-b', shape: 'sphere', size: [0.09, 0.18, 0.09], position: [0.48, 1.37, -2.18], color: ORANGE, hidden: true },
        // An accepted item is used up, so main.js shows a matching cover on the pan.
        { id: 'pan-cover-blanket', shape: 'box', size: [0.44, 0.03, 0.44], position: [0.5, 0.995, -2.2], color: FIRE_BLANKET.color, hidden: true },
        { id: 'pan-cover-lid', ...PAN_LID, position: [0.5, 0.99, -2.2], hidden: true },

        { id: 'fire-blanket', ...FIRE_BLANKET, abilities: { pickUp: true } },
        { id: 'pan-lid', ...PAN_LID, abilities: { pickUp: true } },
        { id: 'water-jug', ...WATER_JUG, abilities: { pickUp: true } },
        // Upright is on. A quarter turn lays it flat, which is off: value 1 or 3.
        { id: 'stove-knob', ...STOVE_KNOB, abilities: { turn: { steps: 4 } } },

        // Scenery in this scenario.
        { id: 'extinguisher-mount', ...EXTINGUISHER },
        { id: 'pin', ...PIN },
      ],
    },
  ],
};
