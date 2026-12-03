// The Silent Study: a Victorian study at night, in a 4 × 2.8 × 4 m plain
// room centered on the calibration spot. The player faces −Z at the start:
// the door and the grandfather clock are ahead, the desk, portrait and plaque
// on the left (−X), the bookshelves on the right (+X), and the ghost's corner
// behind. Everything is built-in shapes, with no model, image or sound files.
// The puzzle chain itself is in main.js.

const wall = '#2b2622';
const floor = '#3a2a1f';
const darkWood = '#3b2618';
const wood = '#5a3b26';
const lightWood = '#6e4a30';
const brass = '#c9a227';
const dress = '#6d6d72';
const sleeve = '#77777c';
const skin = '#ece8e1';
const hair = '#1f1c1a';
const fogColor = '#141a24';

/** @type {import('../../sdk/space/core/scene-format.js').SceneFile} */
export const scene = {
  title: 'The Silent Study',
  notice: 'Contains a ghost, darkness and a countdown. No gore and no jump scares.',
  calmMode: true,
  endings: {
    win: { title: 'You escaped', text: "The door slides open. You're free." },
    timeout: { title: "Time's up", text: "The candle goes out. She's beside you now." },
    delaySeconds: 2.5,
  },
  addons: {
    timer: { seconds: 300 },
    // The ghost: a pale woman in a long grey dress, in the far corner opposite the door.
    // She only turns slowly to face the player. When time runs out, she glides to the
    // player over 2 seconds. In calm mode she stays in her corner. Her front is +z.
    watcher: {
      position: [1.4, 0, 1.5],
      turnToPlayer: true,
      approach: { seconds: 2 },
      parts: [
        { shape: 'cylinder', size: [0.56, 0.95, 0.5], position: [0, 0.475, 0], color: dress },
        { shape: 'box', size: [0.34, 0.5, 0.22], position: [0, 1.2, 0], color: sleeve },
        { shape: 'cylinder', size: [0.08, 0.42, 0.08], position: [-0.21, 1.22, 0.02], rotation: [0, 0, -8], color: sleeve },
        { shape: 'cylinder', size: [0.08, 0.42, 0.08], position: [0.21, 1.22, 0.02], rotation: [0, 0, 8], color: sleeve },
        { shape: 'sphere', size: [0.07, 0.08, 0.07], position: [-0.24, 0.99, 0.04], color: skin },
        { shape: 'sphere', size: [0.07, 0.08, 0.07], position: [0.24, 0.99, 0.04], color: skin },
        { shape: 'cylinder', size: [0.08, 0.1, 0.08], position: [0, 1.5, 0], color: skin },
        { shape: 'sphere', size: [0.2, 0.25, 0.21], position: [0, 1.65, 0.01], color: skin },
        { shape: 'sphere', size: [0.23, 0.3, 0.22], position: [0, 1.66, -0.035], color: hair },
        { shape: 'box', size: [0.2, 0.45, 0.06], position: [0, 1.4, -0.1], color: hair },
        { shape: 'sphere', size: [0.025, 0.02, 0.015], position: [-0.04, 1.67, 0.105], color: '#111111' },
        { shape: 'sphere', size: [0.025, 0.02, 0.015], position: [0.04, 1.67, 0.105], color: '#111111' },
      ],
    },
  },
  scenes: [
    {
      id: 'study',
      title: 'The study',
      background: fogColor,
      room: {
        size: [4, 2.8, 4],
        // The colors are a fallback: the materials below are what shows.
        wallColor: wall,
        floorColor: floor,
        materials: {
          walls: { texture: 'wallpaper', color: '#4f6e58', roughness: 0.9 },
          floor: { texture: 'floorboards', color: '#6a4c38', roughness: 0.8 },
          ceiling: { texture: 'plaster', color: '#6f6b63' },
        },
        furniture: [
          // Ahead (−Z): the dark doorway behind the door, and the grandfather clock beside it.
          { shape: 'plane', size: [0.9, 2, 0], position: [0, 1, -1.995], color: '#0d0b0a' },
          { shape: 'box', size: [0.5, 2, 0.3], position: [-1, 1, -1.83], color: darkWood },
          { shape: 'cylinder', size: [0.3, 0.02, 0.3], position: [-1, 1.65, -1.67], rotation: [90, 0, 0], color: '#e8dcc0' },
          { shape: 'box', size: [0.2, 0.6, 0.02], position: [-1, 0.95, -1.67], color: '#1a120c' },
          { shape: 'sphere', size: [0.1, 0.1, 0.02], position: [-1, 0.75, -1.655], color: brass },

          // Left (−X): the desk, the candle on it, and the portrait above it.
          { shape: 'box', size: [0.7, 0.76, 1.3], position: [-1.6, 0.38, 0], color: wood },
          { shape: 'cylinder', size: [0.05, 0.16, 0.05], position: [-1.6, 0.84, 0.4], material: { color: '#efe6d2', roughness: 0.6 } },
          {
            shape: 'sphere', size: [0.03, 0.05, 0.03], position: [-1.6, 0.945, 0.4],
            material: { color: '#ffcc66', emissive: '#ffb347', emissiveIntensity: 2 },
            glow: { color: '#ffb347', size: 0.7 },
          },
          { shape: 'box', size: [0.04, 0.7, 0.56], position: [-1.98, 1.65, 0], color: '#6b5420' },
          { shape: 'plane', size: [0, 0.6, 0.46], position: [-1.955, 1.65, 0], color: '#2a2f2a' },
          { shape: 'sphere', size: [0.01, 0.2, 0.15], position: [-1.948, 1.72, 0], color: '#d9d2c5' },
          { shape: 'box', size: [0.01, 0.22, 0.26], position: [-1.948, 1.48, 0], color: '#4a4a52' },

          // Right (+X): two bookshelves, each with three rows of books.
          { shape: 'box', size: [0.35, 2, 0.9], position: [1.8, 1, -0.6], color: darkWood },
          { shape: 'box', size: [0.02, 0.3, 0.8], position: [1.62, 0.5, -0.6], color: '#5c2a22' },
          { shape: 'box', size: [0.02, 0.28, 0.8], position: [1.62, 1.05, -0.6], color: '#2f3d2e' },
          { shape: 'box', size: [0.02, 0.3, 0.8], position: [1.62, 1.6, -0.6], color: '#4b3a5a' },
          { shape: 'box', size: [0.35, 2, 0.9], position: [1.8, 1, 0.4], color: darkWood },
          { shape: 'box', size: [0.02, 0.28, 0.8], position: [1.62, 0.5, 0.4], color: '#2f3d2e' },
          { shape: 'box', size: [0.02, 0.3, 0.8], position: [1.62, 1.05, 0.4], color: '#6a4a24' },
          { shape: 'box', size: [0.02, 0.28, 0.8], position: [1.62, 1.6, 0.4], color: '#5c2a22' },

          // The rug the player stands on.
          { shape: 'plane', size: [1.6, 0, 1.2], position: [0, 0.005, 0], color: '#4a1e1b' },
        ],
      },
      // A dim, steady warm fill near the candle. atmosphere.ambient replaces this ambient.
      lighting: {
        ambient: 0.35,
        lights: [{ type: 'point', position: [-1.45, 1.25, 0.35], color: '#ffb36b', intensity: 0.2 }],
      },
      atmosphere: {
        fog: { color: fogColor, density: 0.16 },
        ambient: { color: '#2c3850', intensity: 0.22 },
        vignette: 0.6,
        grain: true,
      },
      lights: [
        // The candle on the desk: the main light, and the scene's one shadow.
        {
          type: 'point', position: [-1.6, 1.02, 0.4], color: '#ffb066', intensity: 1.3, distance: 6,
          castShadow: true, flicker: { amount: 0.25, speed: 2 },
        },
        // Moonlight through the window on the back wall, falling across the ghost's corner.
        { type: 'spot', position: [-0.45, 2.3, 1.85], target: [1.1, 0.5, 1.2], color: '#9db4e6', intensity: 0.55, distance: 7 },
      ],
      particles: [
        // Dust drifting slowly through the candlelight.
        { kind: 'dust', area: { min: [-1.9, 0.8, -0.5], max: [-0.7, 2.1, 1.2] }, count: 70, color: '#ffd9a0' },
        // A little pale dust in the moonbeam.
        { kind: 'dust', area: { min: [-0.8, 0.3, 0.6], max: [1.2, 2.2, 1.9] }, count: 35, color: '#b9c8e6' },
      ],
      objects: [
        // Below the portrait. Its clue points at the music box.
        {
          id: 'portrait-plaque',
          shape: 'box',
          size: [0.03, 0.08, 0.28],
          position: [-1.97, 1.22, 0],
          color: brass,
          abilities: { clue: { text: 'She played her song every night' } },
        },
        // On the desk. One full turn of 4 steps opens the drawer (main.js).
        {
          id: 'music-box',
          shape: 'box',
          size: [0.2, 0.12, 0.14],
          position: [-1.55, 0.82, -0.35],
          color: '#6b2e24',
          abilities: { turn: { steps: 4, axis: 'y' } },
        },
        // In the desk's front, facing the player. It slides 0.35 m toward the player when main.js opens it.
        {
          id: 'desk-drawer',
          shape: 'box',
          size: [0.5, 0.14, 0.5],
          position: [-1.48, 0.6, 0],
          color: lightWood,
          abilities: { open: { slide: [0.35, 0, 0], locked: true, hint: "It's locked." } },
        },
        // Hidden until the drawer opens (main.js). The scene format has no parent field,
        // so the key sits where the open drawer ends up, on top of it.
        {
          id: 'brass-key',
          shape: 'box',
          size: [0.04, 0.02, 0.14],
          position: [-1.08, 0.68, 0],
          color: brass,
          hidden: true,
          abilities: { pickUp: true },
        },
        // Ahead, in front of the dark doorway. It slides 0.9 m along the wall when main.js opens it.
        {
          id: 'study-door',
          shape: 'box',
          size: [0.9, 2, 0.06],
          position: [0, 1, -1.95],
          color: '#4a3222',
          abilities: {
            accept: { accepts: ['brass-key'], hint: 'Locked. Maybe a key fits.' },
            open: { slide: [0.9, 0, 0], locked: true, hint: 'Locked. Maybe a key fits.' },
          },
        },
      ],
    },
  ],
};
