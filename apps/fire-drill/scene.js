// Fire Drill: fire safety training in one bright office kitchenette, made of
// built-in shapes with the SDK's texture presets. Each scenario is its own
// scene in the same room. Plain data: main.js adds the rules, such as swapping
// in the extinguisher once the pin is pulled. See .kiro/specs/fire-drill/ and
// .kiro/specs/drill-restyle/.
//
// Layout, with the player facing -Z at the start:
// ahead (-Z wall): the fridge, the counter with the sink, the stove (with its
//   knobs and the range hood) and the microwave, upper cabinets, the wall
//   clock, the fire blanket and the fire safety poster
// right (+X wall): the door with the exit sign above it, and the
//   extinguisher stations: a bracket, a coloured type sign and a hose each
// left (-X wall): the desk with the bin beside it, a wall socket and the breaker box
// ceiling: the smoke detector, and the light fitting
//
// Every extinguisher is one cylinder. Its detail is wall furniture, which
// stays when the extinguisher is picked up. Object ids carry the type, so the
// aiming label reads "Water extinguisher" or "Carbon dioxide extinguisher".

// Colours of the fire and the safety signs.
const FLAME_ORANGE = '#ff6d00';
const FLAME_CORE = '#ffe082';
const SAFETY_RED = '#c62828';
const DARK = '#25282c';
const STEEL = '#cfd4d9';

// Shorthand for the furniture and objects below. All sizes and positions are in metres.
const box = (size, position, material, more = {}) => ({ shape: 'box', size, position, material, ...more });
const cylinder = (size, position, material, more = {}) => ({ shape: 'cylinder', size, position, material, ...more });
const sphere = (size, position, material, more = {}) => ({ shape: 'sphere', size, position, material, ...more });

/** A steel surface, or a dark one. */
const steel = (color = STEEL) => ({ texture: 'metal', color });
const plain = (color, more = {}) => ({ color, ...more });

/** A lit surface that gives off light of its own colour. */
const glowing = (color, emissive, emissiveIntensity = 1.5, more = {}) => ({ color, emissive, emissiveIntensity, ...more });

/** The kitchen's fixed furniture: it is the same in every scenario. */
const KITCHEN = [
  // Cabinets and counter, along the ahead wall.
  box([2.4, 0.86, 0.6], [0, 0.43, -2.2], { texture: 'wood', repeat: [2, 1] }),
  box([2.44, 0.04, 0.64], [0, 0.88, -2.2], steel('#c9ced3')),
  box([2.4, 0.5, 0.02], [0, 1.15, -2.49], { texture: 'tiles', repeat: [3, 1] }),
  box([1.4, 0.7, 0.35], [-0.5, 1.85, -2.32], { texture: 'wood', repeat: [2, 1] }),
  box([0.02, 0.14, 0.02], [-0.9, 1.6, -2.14], steel()),
  box([0.02, 0.14, 0.02], [-0.1, 1.6, -2.14], steel()),

  // The sink and its tap, left of the counter's middle.
  box([0.4, 0.02, 0.4], [-0.95, 0.905, -2.2], steel('#8d949b')),
  cylinder([0.025, 0.25, 0.025], [-0.95, 1.03, -2.42], steel()),
  box([0.025, 0.025, 0.16], [-0.95, 1.14, -2.34], steel()),

  // The stove: front panel, oven window and handle, cooktop with four burners, knob bases and the range hood.
  box([0.6, 0.8, 0.02], [0.5, 0.43, -1.89], steel('#8d949b')),
  box([0.4, 0.3, 0.01], [0.5, 0.35, -1.875], plain('#1d2126', { roughness: 0.2 })),
  box([0.4, 0.02, 0.02], [0.5, 0.55, -1.865], steel()),
  box([0.6, 0.02, 0.5], [0.5, 0.91, -2.2], plain(DARK)),
  ...[[0.34, -2.07], [0.66, -2.07], [0.34, -2.33], [0.66, -2.33]].map(([x, z]) => cylinder([0.14, 0.006, 0.14], [x, 0.923, z], plain('#3a3f45'))),
  ...[0.3, 0.4, 0.5, 0.6].map((x) => cylinder([0.06, 0.012, 0.06], [x, 0.75, -1.883], plain('#2b2e33'), { rotation: [90, 0, 0] })),
  box([0.62, 0.12, 0.45], [0.5, 1.7, -2.27], steel('#9aa1a8')),
  box([0.25, 0.7, 0.2], [0.5, 2.2, -2.35], steel('#9aa1a8')),
  box([0.18, 0.02, 0.03], [0.74, 0.95, -2.2], plain(DARK)),

  // The microwave, at the right end of the counter.
  box([0.46, 0.28, 0.34], [0.98, 1.04, -2.28], steel('#d8dadd')),
  box([0.28, 0.2, 0.01], [0.93, 1.04, -2.105], plain('#1d2126', { roughness: 0.15 })),
  box([0.1, 0.2, 0.01], [1.1, 1.04, -2.105], plain('#4a4f55')),

  // The fridge in the left corner, with its door seam and handles.
  box([0.7, 1.8, 0.65], [-1.95, 0.9, -2.15], steel('#d4d9de')),
  box([0.7, 0.012, 0.01], [-1.95, 1.25, -1.82], plain('#6b7077')),
  box([0.025, 0.35, 0.03], [-1.7, 1.5, -1.805], steel('#9aa1a8')),
  box([0.025, 0.35, 0.03], [-1.7, 0.85, -1.805], steel('#9aa1a8')),

  // The wall clock, with its rim and two hands.
  cylinder([0.38, 0.02, 0.38], [-1.7, 2.15, -2.495], plain(DARK), { rotation: [90, 0, 0] }),
  cylinder([0.34, 0.03, 0.34], [-1.7, 2.15, -2.485], plain('#f3f1ea'), { rotation: [90, 0, 0] }),
  box([0.012, 0.11, 0.006], [-1.7, 2.2, -2.462], plain(DARK)),
  box([0.09, 0.012, 0.006], [-1.66, 2.15, -2.462], plain(DARK)),

  // The fire safety poster: a red header, a flame, grey lines of text and a row of coloured squares.
  box([0.46, 0.64, 0.012], [2.0, 1.55, -2.494], plain('#f6f4ee')),
  box([0.46, 0.1, 0.006], [2.0, 1.8, -2.487], { texture: { text: 'FIRE SAFETY: P.A.S.S.', background: SAFETY_RED, color: '#ffffff', aspect: 4.6 } }),
  box([0.12, 0.16, 0.006], [1.88, 1.58, -2.487], plain(FLAME_ORANGE)),
  box([0.06, 0.09, 0.006], [1.88, 1.56, -2.483], plain(FLAME_CORE)),
  box([0.2, 0.02, 0.006], [2.08, 1.62, -2.487], plain('#8a8f96')),
  box([0.2, 0.02, 0.006], [2.08, 1.56, -2.487], plain('#8a8f96')),
  box([0.2, 0.02, 0.006], [2.08, 1.5, -2.487], plain('#8a8f96')),
  ...[['#c62828', 1.84], ['#f9a825', 1.94], ['#1565c0', 2.04], ['#2e7d32', 2.14]].map(([color, x]) => box([0.07, 0.07, 0.006], [x, 1.38, -2.487], plain(color))),

  // The door, its frame, window and handle, and the exit sign over it. The sign glows green.
  box([0.03, 2.1, 1.0], [2.485, 1.05, 0.9], plain('#5b4636')),
  box([0.05, 2.05, 0.9], [2.47, 1.025, 0.9], { texture: 'wood', color: '#c9a77c' }),
  box([0.01, 0.4, 0.3], [2.444, 1.5, 0.9], plain('#9fc3d6', { opacity: 0.6, roughness: 0.1 })),
  box([0.06, 0.03, 0.12], [2.42, 1.0, 0.6], steel('#9aa1a8')),
  box([0.06, 0.2, 0.5], [2.46, 2.4, 0.9], glowing('#1fbf5b', '#22cc66', 1.6), { glow: { color: '#35e07a', size: 1.0 } }),
  ...[0.77, 0.85, 0.95, 1.03].map((z) => box([0.01, 0.1, 0.03], [2.428, 2.4, z], plain('#f4fff7', { emissive: '#f4fff7', emissiveIntensity: 0.6 }))),

  // The desk and its monitor, the bin, the wall socket and the breaker box on the left wall.
  box([0.6, 0.75, 1.2], [-2.2, 0.375, -0.4], { texture: 'wood', color: '#b98a58' }),
  box([0.04, 0.3, 0.4], [-2.4, 0.95, -0.4], plain(DARK)),
  cylinder([0.35, 0.45, 0.35], [-2.1, 0.225, -1.4], plain('#5a5f66', { roughness: 0.5 })),
  box([0.02, 0.1, 0.1], [-2.49, 0.35, 0.5], plain('#f5f5f5')),
  box([0.06, 0.45, 0.35], [-2.47, 1.5, 1.2], steel('#b8bcc2')),
  box([0.005, 0.06, 0.2], [-2.435, 1.66, 1.2], plain('#fbc02d')),

  // The ceiling: the light fitting, and the smoke detector's red light.
  box([0.8, 0.03, 0.3], [0, 2.78, 0.3], glowing('#ffffff', '#fff3d6', 1.2)),
  sphere([0.02, 0.02, 0.02], [0.04, 2.76, -0.4], glowing('#e53935', '#ff3b30', 2), { glow: { color: '#ff3b30', size: 0.12 } }),
];

/** The type signs: the words, the colour of the plate and the colour of the words. */
const SIGNS = {
  water: { text: 'WATER', background: '#c62828', color: '#ffffff' },
  'carbon-dioxide': { text: 'CO2', background: '#1b1b1b', color: '#ffffff' },
  'wet-chemical': { text: 'WET CHEMICAL', background: '#f9a825', color: '#212121' },
};

/**
 * The wall furniture of an extinguisher station on the right wall: a back plate, two straps, a type sign with
 * its words drawn on it, and a hose beside it. A carbon dioxide station has a horn at the end of its hose. The
 * extinguisher itself is an object, so it can be picked up while all of this stays on the wall.
 * @param {'water' | 'carbon-dioxide' | 'wet-chemical'} type
 * @param {number} z  Where the station is along the wall.
 */
function stationFurniture(type, z) {
  const hose = plain('#1c1c1c', { roughness: 0.6 });
  return [
    box([0.03, 0.56, 0.14], [2.485, 0.75, z], plain(DARK)),
    box([0.12, 0.03, 0.2], [2.43, 0.55, z], plain('#3a3f45')),
    box([0.12, 0.03, 0.2], [2.43, 0.95, z], plain('#3a3f45')),
    // The sign is 0.44 m wide and 0.22 m tall, so its picture has an aspect of 2.
    box([0.03, 0.22, 0.44], [2.485, 1.3, z], { texture: { ...SIGNS[type], aspect: 2 }, roughness: 0.5 }),
    cylinder([0.035, 0.55, 0.035], [2.46, 0.7, z - 0.13], hose),
    type === 'carbon-dioxide'
      ? cylinder([0.09, 0.16, 0.09], [2.455, 0.46, z - 0.13], hose)
      : box([0.05, 0.06, 0.05], [2.46, 1.0, z - 0.13], plain('#3a3f45')),
  ];
}

/** An extinguisher: one cylinder, red for water and wet chemical, near-black for carbon dioxide. */
const EXTINGUISHER_LOOK = {
  water: { color: '#d32f2f', roughness: 0.35, metalness: 0.3 },
  'carbon-dioxide': { color: '#2e3135', roughness: 0.4, metalness: 0.4 },
  'wet-chemical': { color: '#d32f2f', roughness: 0.35, metalness: 0.3 },
};
const extinguisher = (type, z) => ({ shape: 'cylinder', size: [0.16, 0.5, 0.16], position: [2.38, 0.75, z], material: EXTINGUISHER_LOOK[type] });

/** The colour of the label band round an extinguisher's body: cream for water, black for carbon dioxide, yellow for wet chemical. */
const BAND_COLOURS = { water: '#f3ead2', 'carbon-dioxide': '#050505', 'wet-chemical': '#f9d71c' };

/**
 * The label band round the body of the extinguisher `id`: a thin cylinder ring, a little wider than the body.
 * It is its own object, `<id>-band`, because an object is one shape. It is scenery on the wall: main.js hides it
 * when the extinguisher is taken off the wall.
 */
const band = (id, type, z) => ({
  id: `${id}-band`,
  shape: 'cylinder',
  size: [0.17, 0.07, 0.17],
  position: [2.38, 0.8, z],
  material: { color: BAND_COLOURS[type], roughness: 0.5 },
});

/** The pin: a flat gold ring on the extinguisher's top, pulled out toward the player. */
const pin = (z) => ({
  id: 'extinguisher-pin',
  shape: 'cylinder',
  size: [0.07, 0.012, 0.07],
  position: [2.3, 1.03, z],
  rotation: [0, 0, 90],
  material: { color: '#ffc107', roughness: 0.3, metalness: 0.7 },
  abilities: {
    pull: { hint: 'Pinch the pin and pull it toward you.' },
    open: { slide: [-0.15, 0, 0] },
  },
});

// Where the stations are along the right wall, nearest the door first.
const STATION_A = 0.1;
const STATION_B = -0.7;

// Things that are props in one scenario and scenery in another. Scenery is an
// object with no abilities, so the player can't target it.
const FIRE_BLANKET = { shape: 'box', size: [0.3, 0.4, 0.06], position: [1.5, 1.4, -2.46], material: { texture: 'fabric', color: '#d32f2f' } };
const WATER_JUG = { shape: 'cylinder', size: [0.14, 0.24, 0.14], position: [-0.5, 1.02, -2.2], material: { color: '#4fc3f7', opacity: 0.85, roughness: 0.15 } };
const PAN = { shape: 'cylinder', size: [0.28, 0.06, 0.28], position: [0.5, 0.95, -2.2], material: { color: '#2a2d31', roughness: 0.4, metalness: 0.6 } };
const PAN_LID = { shape: 'cylinder', size: [0.3, 0.02, 0.3], position: [-0.05, 0.91, -2.2], material: steel('#b0b6bb') };
const STOVE_KNOB = { shape: 'box', size: [0.03, 0.09, 0.03], position: [0.5, 0.75, -1.865], material: plain('#111315') };
const SMOKE_DETECTOR = { id: 'smoke-detector', shape: 'cylinder', size: [0.14, 0.04, 0.14], position: [0, 2.78, -0.4], material: plain('#f4f4f2') };

/**
 * One fire's anchors: three tiny, invisible objects, an outer, a middle and an inner one, that carry the glow
 * halos (big on the outer one, small on the inner one) and the embers and the smoke. The flames themselves are
 * not shapes: they are the SDK's flame effect (see `flameParticles`), so the fire doesn't look like a solid
 * object. main.js hides the layers as the fire goes out, so the halos and the particles shrink with it. A
 * `-smoke` anchor stays after the fire is out, so its smoke can linger. `scale` is 1 for a bin fire. Ids are
 * `<name>-flame-outer`, `-middle` and `-inner`, and `<name>-smoke`.
 * @param {string} name
 * @param {[number, number, number]} base  Where the flames start.
 * @param {number} scale
 */
function flames(name, [x, y, z], scale) {
  const s = (n) => Math.round(n * scale * 1000) / 1000;
  const anchor = (id, height, glow) => ({ id, shape: 'sphere', size: [0.02, 0.02, 0.02], position: [x, y + s(height), z], material: { color: '#000000', opacity: 0 }, glow });
  return [
    anchor(`${name}-flame-outer`, 0.27, { color: '#ff7a1a', size: s(1.2) }),
    anchor(`${name}-flame-middle`, 0.22, { color: '#ffa726', size: s(0.75) }),
    anchor(`${name}-flame-inner`, 0.18, { color: '#ffe082', size: s(0.4) }),
    { id: `${name}-smoke`, shape: 'sphere', size: [0.02, 0.02, 0.02], position: [x, y + s(0.6), z], material: { color: '#555555', opacity: 0 } },
  ];
}

/**
 * The flame of a fire: three flame emitters on the object `at`, which are layers of one fire, a tall outer one
 * in the flame's own colours, a shorter, paler middle one and a small, white-yellow core. They shrink and die
 * as `at`'s use progress goes from 0 to 1, and are out while it is hidden. `offset` moves them off the object.
 * @param {string} at
 * @param {number} scale  1 for a bin fire.
 * @param {[number, number, number]} [offset]
 */
const flameParticles = (at, scale, offset = [0, 0, 0]) => [
  { kind: 'flame', at, size: Math.round(0.7 * scale * 1000) / 1000, count: 7, offset },
  { kind: 'flame', at, size: Math.round(0.5 * scale * 1000) / 1000, count: 5, color: '#ffd27a', offset },
  { kind: 'flame', at, size: Math.round(0.3 * scale * 1000) / 1000, count: 4, color: '#fff6cf', offset },
];

/** The embers, the smoke and the lingering smoke of one fire. */
const fireParticles = (name) => [
  { kind: 'embers', at: `${name}-flame-middle`, count: 16, rate: 8 },
  { kind: 'smoke', at: `${name}-flame-outer`, count: 14, rate: 4 },
  { kind: 'smoke', at: `${name}-smoke`, count: 10, rate: 3 },
];

/** A fire's light: orange, flickering by 0.35, and following `id`, so it dims as the fire is used up and goes off when the fire is hidden. */
const fireLight = (follow, offset) => ({
  type: 'point',
  follow,
  offset,
  color: '#ff7a1a',
  intensity: 1.1,
  distance: 4.5,
  castShadow: false,
  flicker: { amount: 0.35, speed: 2.5 },
});

// Daylight from the windows, and the ceiling light. A light fog, because a fire is already burning.
const ATMOSPHERE = {
  ambient: { color: '#f5f1e8', intensity: 1.0 },
  fog: { color: '#b9b4ab', density: 0.04 },
};
const CEILING_LIGHT = { type: 'point', position: [0, 2.55, 0.3], color: '#fff4e0', intensity: 1.4, distance: 10 };

/** The room every scenario shares, with extra furniture for the scenario's extinguisher stations. */
const roomWith = (stations) => ({
  size: [5, 2.8, 5],
  materials: {
    walls: { texture: 'plaster', color: '#f1eee6' },
    floor: { texture: 'tiles', color: '#d5d8d8' },
    ceiling: { texture: 'plaster', color: '#f7f5ef' },
  },
  furniture: [...KITCHEN, ...stations],
});

/** A sound for the scene, with its caption. */
const sound = (id, file, caption, more = {}) => ({ id, file: `assets/${file}`, caption, ...more });
const ALARM = sound('smoke-alarm', 'smoke-alarm.wav', 'Smoke alarm beeping', { at: 'smoke-detector', loop: true, autoplay: true, volume: 0.7 });
const CHIME = sound('success-chime', 'success-chime.wav', 'A chime rings: well done');

const crackle = (at) => sound('fire-crackle', 'fire-crackle.wav', 'Fire crackles', { at, loop: true, volume: 0.8 });
const hiss = (at) => sound('extinguisher-hiss', 'extinguisher-hiss.wav', 'Extinguisher sprays', { at, loop: true, volume: 0.9 });
const PIN_CLICK = sound('pin-click', 'pin-click.wav', 'The pin clicks out', { at: 'extinguisher-pin' });

const CO2_CLUE = 'Carbon dioxide extinguisher: safe on electrical fires.';
const AIM = 'Aim at the base of the fire, then squeeze and sweep.';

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
      room: roomWith(stationFurniture('water', STATION_A)),
      background: '#d8d4cb',
      atmosphere: ATMOSPHERE,
      lights: [CEILING_LIGHT, fireLight('bin-fire-base', [0.15, 0.45, 0])],
      particles: [
        // The flame stands on the fire's base, so it shrinks and dies with the extinguisher's progress.
        ...flameParticles('bin-fire-base', 1, [0, 0.02, 0]),
        ...fireParticles('bin'),
        { kind: 'spray', at: 'bin-fire-base', whileUsed: true, count: 90, rate: 70, color: '#f4f8ff' },
      ],
      endings: {
        win: { title: 'Fire out', text: 'You pulled the pin, aimed at the base, squeezed and swept. The bin fire is out.' },
        timeout: { title: "Time's up", text: 'Take your time: pull the pin, aim at the base of the fire, then squeeze and sweep.' },
        delaySeconds: 0,
      },
      objects: [
        // Pull: the pin slides out at the wall. main.js then hides the pin and
        // the mounted extinguisher, and shows the one the player can pick up.
        { id: 'water-extinguisher-mount', ...extinguisher('water', STATION_A) },
        band('water-extinguisher-mount', 'water', STATION_A),
        pin(STATION_A),
        { id: 'water-extinguisher', ...extinguisher('water', STATION_A), hidden: true, abilities: { pickUp: true } },

        // Aim, Squeeze, Sweep: the target is the base of the flames, glowing coals in the bin.
        {
          id: 'bin-fire-base',
          shape: 'cylinder',
          size: [0.3, 0.06, 0.3],
          position: [-2.1, 0.48, -1.4],
          material: glowing('#4a2a12', '#ff5a00', 1.4),
          abilities: {
            use: { items: ['water-extinguisher'], seconds: 4, sweep: true, wrongHint: 'A jug of water is not enough. Use the extinguisher by the door.' },
            clue: { text: AIM },
          },
        },
        // The flames shrink as the fire goes out: main.js hides the outer layer at
        // a third of the progress, the middle one at two thirds, and the rest when
        // it's out, and swaps the two tips to make them pulse.
        ...flames('bin', [-2.1, 0.48, -1.4], 1),

        // The wrong choice.
        { id: 'water-jug', ...WATER_JUG, abilities: { pickUp: true } },

        // Scenery in this scenario.
        SMOKE_DETECTOR,
        { id: 'fire-blanket', ...FIRE_BLANKET },
        { id: 'pan', ...PAN },
        { id: 'pan-lid', ...PAN_LID },
        { id: 'stove-knob', ...STOVE_KNOB },
      ],
      sounds: [ALARM, crackle('bin-flame-outer'), hiss('bin-fire-base'), PIN_CLICK, CHIME],
    },
    {
      id: 'grease-fire',
      title: 'Kitchen grease fire',
      room: roomWith([...stationFurniture('water', STATION_A), ...stationFurniture('wet-chemical', STATION_B)]),
      background: '#d8d4cb',
      atmosphere: ATMOSPHERE,
      // The light follows the outer flame, which main.js hides when the pan is covered.
      lights: [CEILING_LIGHT, fireLight('pan-flame-outer', [0, 0.2, 0.12])],
      // The flame stands on the pan, and goes out with the inner layer's anchor when main.js hides it.
      particles: [...flameParticles('pan-flame-inner', 0.75, [0, -0.135, 0]), ...fireParticles('pan')],
      endings: {
        win: { title: 'Fire out', text: 'You smothered the pan instead of using water, and turned off the heat.' },
        timeout: { title: "Time's up", text: 'Cover the pan with the lid or the fire blanket, then turn off the heat. Never use water.' },
        delaySeconds: 0,
      },
      objects: [
        // The pan takes the lid or the fire blanket. Anything else, such as a
        // water extinguisher or the water jug, shows the hint, which counts as a mistake.
        {
          id: 'pan',
          ...PAN,
          abilities: { accept: { accepts: ['fire-blanket', 'pan-lid'], hint: 'Water makes grease fires spread. Smother it with the lid or the fire blanket.' } },
        },
        // main.js hides the flames when the pan is covered, and swaps the tips to pulse.
        ...flames('pan', [0.5, 0.98, -2.2], 0.75),
        // An accepted item is used up, so main.js shows a matching cover on the pan.
        { id: 'pan-cover-blanket', shape: 'box', size: [0.44, 0.03, 0.44], position: [0.5, 0.995, -2.2], material: FIRE_BLANKET.material, hidden: true },
        { id: 'pan-cover-lid', ...PAN_LID, position: [0.5, 0.99, -2.2], hidden: true },

        { id: 'fire-blanket', ...FIRE_BLANKET, abilities: { pickUp: true } },
        { id: 'pan-lid', ...PAN_LID, abilities: { pickUp: true } },
        { id: 'water-jug', ...WATER_JUG, abilities: { pickUp: true } },
        // Upright is on. A quarter turn lays it flat, which is off: value 1 or 3.
        { id: 'stove-knob', ...STOVE_KNOB, abilities: { turn: { steps: 4 } } },

        // The wrong extinguisher, a real trap: water makes a grease fire spread. The wet chemical one is made for it.
        { id: 'water-extinguisher', ...extinguisher('water', STATION_A), abilities: { pickUp: true } },
        band('water-extinguisher', 'water', STATION_A),
        { id: 'wet-chemical-extinguisher', ...extinguisher('wet-chemical', STATION_B), abilities: { clue: { text: 'Wet chemical extinguisher: made for cooking oil fires. In this drill, smother the pan.' } } },
        band('wet-chemical-extinguisher', 'wet-chemical', STATION_B),

        SMOKE_DETECTOR,
      ],
      sounds: [
        ALARM,
        crackle('pan-flame-outer'),
        sound('knob-click', 'knob-click.wav', 'The stove knob clicks', { at: 'stove-knob' }),
        CHIME,
      ],
    },
    {
      id: 'electrical-fire',
      title: 'Electrical fire',
      room: roomWith([...stationFurniture('carbon-dioxide', STATION_A), ...stationFurniture('water', STATION_B)]),
      background: '#d8d4cb',
      atmosphere: ATMOSPHERE,
      // Only one of the two fires shows at a time, so each has its own light.
      lights: [CEILING_LIGHT, fireLight('socket-fire-live', [0.3, 0.3, 0]), fireLight('socket-fire-base', [0.3, 0.3, 0])],
      particles: [
        // Only one of the two fires shows at a time, so each has its own flame, off the wall a little.
        ...flameParticles('socket-fire-live', 0.6, [0.1, 0.02, 0]),
        ...flameParticles('socket-fire-base', 0.6, [0.1, 0.02, 0]),
        ...fireParticles('socket'),
        { kind: 'spray', at: 'socket-fire-base', whileUsed: true, count: 90, rate: 70, color: '#e6f0ff' },
      ],
      endings: {
        win: { title: 'Fire out', text: 'You cut the power first, then used the carbon dioxide extinguisher, not water.' },
        timeout: { title: "Time's up", text: 'Switch off the power at the breaker box first, then use the carbon dioxide extinguisher.' },
        delaySeconds: 0,
      },
      objects: [
        // The carbon dioxide extinguisher has its own pin, pulled at the wall as
        // in "Small fire". A black sign above it marks it, and tapping it on the
        // wall says what it is.
        { id: 'carbon-dioxide-extinguisher-mount', ...extinguisher('carbon-dioxide', STATION_A), abilities: { clue: { text: CO2_CLUE } } },
        band('carbon-dioxide-extinguisher-mount', 'carbon-dioxide', STATION_A),
        pin(STATION_A),
        { id: 'carbon-dioxide-extinguisher', ...extinguisher('carbon-dioxide', STATION_A), hidden: true, abilities: { pickUp: true, clue: { text: CO2_CLUE } } },
        // The wrong extinguisher: water on an electrical fire.
        { id: 'water-extinguisher', ...extinguisher('water', STATION_B), abilities: { pickUp: true } },
        band('water-extinguisher', 'water', STATION_B),

        // Power first. The cover is pulled open along the wall, and main.js then
        // shows the switch behind it. The switch is a lever on the wall: upright
        // is on, and a quarter turn lays it flat, which is off: value 1 or 3.
        { id: 'breaker-cover', shape: 'box', size: [0.02, 0.4, 0.3], position: [-2.43, 1.5, 1.2], material: steel('#9aa0a6'), abilities: { pull: { hint: 'Pinch the cover and pull it toward you.' }, open: { slide: [0, 0, 0.35] } } },
        { id: 'breaker-switch', shape: 'box', size: [0.03, 0.14, 0.03], position: [-2.41, 1.5, 1.2], material: plain('#e53935'), hidden: true, abilities: { turn: { steps: 4, axis: 'x' } } },

        // The fire at the wall socket. While the power is on, it's the live
        // fire, which only shows a clue, so nothing can put it out. When the
        // switch is off, main.js swaps it for the fire the extinguisher works
        // on, and turns it back if the power goes on again.
        {
          id: 'socket-fire-live',
          shape: 'box',
          size: [0.06, 0.12, 0.14],
          position: [-2.46, 0.38, 0.5],
          material: glowing('#3a2a1c', '#ff6d00', 1.4),
          abilities: { clue: { text: 'Switch off the power at the breaker box first.' } },
        },
        {
          id: 'socket-fire-base',
          shape: 'box',
          size: [0.06, 0.12, 0.14],
          position: [-2.46, 0.38, 0.5],
          material: glowing('#3a2a1c', '#ff6d00', 1.4),
          hidden: true,
          abilities: {
            use: { items: ['carbon-dioxide-extinguisher'], seconds: 4, sweep: true, wrongHint: 'Never use water on an electrical fire.' },
            clue: { text: AIM },
          },
        },
        // The flames shrink as in "Small fire", and the two tips pulse.
        ...flames('socket', [-2.4, 0.4, 0.5], 0.6),

        // The wrong choice.
        { id: 'water-jug', ...WATER_JUG, abilities: { pickUp: true } },

        // Scenery in this scenario.
        SMOKE_DETECTOR,
        { id: 'fire-blanket', ...FIRE_BLANKET },
        { id: 'pan', ...PAN },
        { id: 'pan-lid', ...PAN_LID },
        { id: 'stove-knob', ...STOVE_KNOB },
      ],
      sounds: [
        ALARM,
        crackle('socket-flame-outer'),
        hiss('socket-fire-base'),
        PIN_CLICK,
        sound('breaker-clunk', 'breaker-clunk.wav', 'The breaker clunks off', { at: 'breaker-switch' }),
        CHIME,
      ],
    },
  ],
};
