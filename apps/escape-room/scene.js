// The Silent Study: a Victorian study at night, in a 4 × 2.8 × 4 m plain
// room centered on the calibration spot. The player faces −Z at the start:
// the door and the grandfather clock are ahead, the desk, portrait and plaque
// on the left (−X), the bookshelves on the right (+X), and the window, the
// armchair and the ghost's corner behind. It's lit by one candle and the moon.
// Everything is built-in shapes and the SDK's texture presets, with no model
// or image files. The sounds are in assets/, made by assets/make-sounds.mjs.
// The puzzle chain, and when each sound plays, are in main.js.

const wall = '#2b2622';
const floor = '#3a2a1f';
const lightWood = '#6e4a30';
const brass = '#c9a227';
// The ghost's colors: a dark, cold dress and hair, and pale skin, so her
// silhouette still reads at half opacity in a dark room.
const dress = '#4d5266';
const bodice = '#585d72';
const skin = '#e6e4ea';
const hair = '#101015';
const fogColor = '#141a24';

/** Dark leather and cloth colors for the book spines. */
const SPINES = ['#4a1f1a', '#2e3b2a', '#3a2a44', '#5a3a1c', '#1f2a3a', '#4b4032', '#62261f', '#2a2420', '#394a3f', '#5b4a2a'];

/**
 * One bookshelf on the right wall, centered at `z`: the case, four shelf
 * boards, and three rows of book spines with varied widths, heights and
 * colors. The variety comes from a small seeded sequence, so the shelf looks
 * the same every time. Pure: it only returns furniture.
 * @param {number} z  The shelf's center along the wall.
 * @param {number} seed  A different seed gives a different row of books.
 */
function bookshelf(z, seed) {
  let value = seed * 7919;
  const next = () => {
    value = (value * 16807) % 2147483647;
    return value / 2147483647;
  };
  const wood = { texture: 'wood', color: '#4a3020' };
  const pieces = [{ shape: 'box', size: [0.35, 2, 0.9], position: [1.8, 1, z], material: wood }];
  for (const base of [0.14, 0.66, 1.18, 1.7]) {
    pieces.push({ shape: 'box', size: [0.07, 0.025, 0.9], position: [1.59, base - 0.0125, z], material: wood });
  }
  for (const base of [0.14, 0.66, 1.18]) {
    let at = z - 0.42;
    while (at < z + 0.38) {
      const width = 0.06 + next() * 0.045;
      const height = 0.22 + next() * 0.12;
      // Now and then a gap, where a book has been taken out.
      if (next() < 0.08) {
        at += width;
        continue;
      }
      if (at + width > z + 0.42) break;
      const color = SPINES[Math.floor(next() * SPINES.length)];
      pieces.push({ shape: 'box', size: [0.04, height, width - 0.004], position: [1.6, base + height / 2, at + width / 2], color });
      at += width;
    }
  }
  return pieces;
}

/**
 * A cobweb: a thin pale plane across a top corner, turned `yaw` degrees.
 * @param {[number, number, number]} position
 * @param {number} yaw
 */
function cobweb(position, yaw) {
  return { shape: 'plane', size: [0.55, 0.38, 0], position, rotation: [0, yaw, 0], material: { color: '#d8d4cc', opacity: 0.22, roughness: 1 } };
}

/** @type {import('../../sdk/space/core/scene-format.js').SceneFile} */
export const scene = {
  title: 'The Silent Study',
  notice: 'Contains a ghost, darkness and a countdown. No gore and no jump scares.',
  calmMode: true,
  endings: {
    win: { title: 'You escaped', text: 'The key turns, the door gives, and you step out into the night. Behind you, very faintly, the music box begins to play again.' },
    timeout: { title: "Time's up", text: 'The candle gutters out. In the dark, something cold settles beside you, and at last the song stops.' },
    delaySeconds: 2.5,
  },
  addons: {
    timer: { seconds: 300 },
    // The ghost: a pale woman with long dark hair and a long dress, in the far corner
    // opposite the door. She is half see-through, with a cold blue glow, floats slowly
    // up and down, and flickers while the player looks straight at her (main.js gives
    // her the player's view). She turns slowly to face the player. When time runs out,
    // she glides to the player over 2 seconds. In calm mode she stays in her corner and
    // doesn't flicker. Reduce motion stops the float and the flicker. Her front is +z.
    watcher: {
      position: [1.4, 0, 1.5],
      turnToPlayer: true,
      approach: { seconds: 2 },
      opacity: 0.5,
      glow: { color: '#6f8fd6', size: 0.95 },
      bob: { height: 0.1, speed: 0.2 },
      flickerWhenSeen: true,
      parts: [
        // The dress: a wide hem, a narrower skirt, and a bodice.
        { shape: 'cylinder', size: [0.64, 0.5, 0.56], position: [0, 0.25, 0], color: dress },
        { shape: 'cylinder', size: [0.5, 0.5, 0.42], position: [0, 0.74, 0], color: dress },
        { shape: 'box', size: [0.32, 0.46, 0.2], position: [0, 1.2, 0], color: bodice },
        // Sleeves hanging at her sides, and her pale hands.
        { shape: 'cylinder', size: [0.08, 0.5, 0.08], position: [-0.22, 1.1, 0.03], rotation: [0, 0, -6], color: bodice },
        { shape: 'cylinder', size: [0.08, 0.5, 0.08], position: [0.22, 1.1, 0.03], rotation: [0, 0, 6], color: bodice },
        { shape: 'sphere', size: [0.08, 0.1, 0.06], position: [-0.25, 0.8, 0.04], color: skin },
        { shape: 'sphere', size: [0.08, 0.1, 0.06], position: [0.25, 0.8, 0.04], color: skin },
        // Her neck, face and eyes.
        { shape: 'cylinder', size: [0.08, 0.1, 0.08], position: [0, 1.48, 0], color: skin },
        { shape: 'sphere', size: [0.19, 0.24, 0.2], position: [0, 1.65, 0.015], color: skin },
        { shape: 'sphere', size: [0.025, 0.02, 0.015], position: [-0.04, 1.67, 0.105], color: '#0a0a0e' },
        { shape: 'sphere', size: [0.025, 0.02, 0.015], position: [0.04, 1.67, 0.105], color: '#0a0a0e' },
        // Long dark hair: the crown, a fringe, two curtains at the sides and a long fall down her back.
        { shape: 'sphere', size: [0.23, 0.29, 0.23], position: [0, 1.68, -0.03], color: hair },
        { shape: 'box', size: [0.19, 0.05, 0.05], position: [0, 1.77, 0.08], color: hair },
        { shape: 'box', size: [0.05, 0.62, 0.12], position: [-0.115, 1.42, 0], color: hair },
        { shape: 'box', size: [0.05, 0.62, 0.12], position: [0.115, 1.42, 0], color: hair },
        { shape: 'box', size: [0.26, 0.95, 0.06], position: [0, 1.2, -0.11], color: hair },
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
          // Ahead (−Z): the dark doorway behind the door, its frame, and the grandfather clock beside it.
          // The frame stands just in front of the door, so the door slides behind it.
          { shape: 'plane', size: [0.9, 2, 0], position: [0, 1, -1.995], color: '#0d0b0a' },
          { shape: 'box', size: [0.08, 2.1, 0.04], position: [-0.49, 1.05, -1.88], material: { texture: 'wood', color: '#5a3b26' } },
          { shape: 'box', size: [0.08, 2.1, 0.04], position: [0.49, 1.05, -1.88], material: { texture: 'wood', color: '#5a3b26' } },
          { shape: 'box', size: [1.06, 0.08, 0.04], position: [0, 2.1, -1.88], material: { texture: 'wood', color: '#5a3b26' } },
          { shape: 'box', size: [0.5, 2, 0.3], position: [-1, 1, -1.83], material: { texture: 'wood', color: '#4a3020' } },
          { shape: 'box', size: [0.58, 0.14, 0.36], position: [-1, 2.07, -1.82], material: { texture: 'wood', color: '#3b2618' } },
          { shape: 'cylinder', size: [0.3, 0.02, 0.3], position: [-1, 1.65, -1.67], rotation: [90, 0, 0], color: '#cfc3a6' },
          { shape: 'box', size: [0.012, 0.11, 0.006], position: [-1, 1.69, -1.657], rotation: [0, 0, -35], color: '#1a120c' },
          { shape: 'box', size: [0.01, 0.08, 0.006], position: [-1.02, 1.64, -1.657], rotation: [0, 0, 70], color: '#1a120c' },
          { shape: 'box', size: [0.2, 0.6, 0.02], position: [-1, 0.95, -1.67], color: '#1a120c' },
          { shape: 'sphere', size: [0.1, 0.1, 0.02], position: [-1, 0.75, -1.655], material: { color: brass, metalness: 0.7, roughness: 0.35 } },

          // Ahead, right of the door: a small dark landscape in a gilt frame.
          { shape: 'box', size: [0.5, 0.4, 0.03], position: [1.55, 1.6, -1.985], material: { color: '#6b5420', metalness: 0.5, roughness: 0.5 } },
          { shape: 'plane', size: [0.42, 0.32, 0], position: [1.55, 1.6, -1.968], color: '#1c2622' },
          { shape: 'plane', size: [0.42, 0.1, 0], position: [1.55, 1.49, -1.967], color: '#141a16' },

          // Left (−X): the desk, the candle on it, a few books, and the portrait above it.
          { shape: 'box', size: [0.7, 0.76, 1.3], position: [-1.6, 0.38, 0], material: { texture: 'wood', color: '#6a4a32' } },
          { shape: 'box', size: [0.74, 0.03, 1.34], position: [-1.6, 0.775, 0], material: { texture: 'wood', color: '#4a3020' } },
          { shape: 'cylinder', size: [0.11, 0.015, 0.11], position: [-1.6, 0.798, 0.4], material: { color: brass, metalness: 0.7, roughness: 0.4 } },
          { shape: 'box', size: [0.2, 0.05, 0.26], position: [-1.72, 0.815, 0.12], rotation: [0, 12, 0], color: '#4a1f1a' },
          { shape: 'box', size: [0.18, 0.04, 0.24], position: [-1.72, 0.86, 0.13], rotation: [0, -6, 0], color: '#2e3b2a' },
          { shape: 'plane', size: [0.21, 0, 0.29], position: [-1.45, 0.792, 0.2], rotation: [0, 20, 0], color: '#cbbd9a' },
          { shape: 'cylinder', size: [0.05, 0.16, 0.05], position: [-1.6, 0.885, 0.4], material: { color: '#efe6d2', roughness: 0.6 } },
          {
            shape: 'sphere', size: [0.03, 0.05, 0.03], position: [-1.6, 0.99, 0.4],
            material: { color: '#ffcc66', emissive: '#ffb347', emissiveIntensity: 2 },
            glow: { color: '#ffb347', size: 0.7 },
          },
          { shape: 'box', size: [0.04, 0.7, 0.56], position: [-1.98, 1.65, 0], color: '#6b5420' },
          { shape: 'plane', size: [0, 0.6, 0.46], position: [-1.955, 1.65, 0], color: '#2a2f2a' },
          { shape: 'sphere', size: [0.01, 0.2, 0.15], position: [-1.948, 1.72, 0], color: '#d9d2c5' },
          { shape: 'box', size: [0.01, 0.22, 0.26], position: [-1.948, 1.48, 0], color: '#4a4a52' },

          // Right (+X): two bookshelves, each with shelf boards and three rows of book spines.
          ...bookshelf(-0.6, 1),
          ...bookshelf(0.4, 2),

          // Behind (+Z): the window, with moonlight behind the glass and heavy curtains either side.
          {
            shape: 'plane', size: [0.8, 1.1, 0], position: [-0.45, 1.55, 1.995],
            material: { color: '#1b2a44', emissive: '#2a3c60', emissiveIntensity: 0.7 },
            glow: { color: '#4a6290', size: 1.1 },
          },
          { shape: 'box', size: [0.04, 1.1, 0.03], position: [-0.45, 1.55, 1.98], material: { texture: 'wood', color: '#2a1c12' } },
          { shape: 'box', size: [0.8, 0.04, 0.03], position: [-0.45, 1.6, 1.98], material: { texture: 'wood', color: '#2a1c12' } },
          { shape: 'box', size: [0.96, 0.05, 0.14], position: [-0.45, 0.98, 1.93], material: { texture: 'wood', color: '#3b2618' } },
          { shape: 'box', size: [0.32, 1.95, 0.07], position: [-0.97, 1.47, 1.93], material: { texture: 'fabric', color: '#5a1c22' } },
          { shape: 'box', size: [0.32, 1.95, 0.07], position: [0.07, 1.47, 1.93], material: { texture: 'fabric', color: '#5a1c22' } },
          { shape: 'cylinder', size: [0.025, 1.45, 0.025], position: [-0.45, 2.47, 1.91], rotation: [0, 0, 90], material: { color: '#6b5420', metalness: 0.6, roughness: 0.5 } },

          // Behind, on the left: an old armchair facing into the room.
          { shape: 'box', size: [0.6, 0.42, 0.62], position: [-1.6, 0.21, 1.35], material: { texture: 'fabric', color: '#5c1f25' } },
          { shape: 'box', size: [0.16, 0.66, 0.62], position: [-1.86, 0.75, 1.35], material: { texture: 'fabric', color: '#5c1f25' } },
          { shape: 'box', size: [0.6, 0.2, 0.12], position: [-1.6, 0.52, 1.08], material: { texture: 'fabric', color: '#4e1a20' } },
          { shape: 'box', size: [0.6, 0.2, 0.12], position: [-1.6, 0.52, 1.62], material: { texture: 'fabric', color: '#4e1a20' } },

          // The rug the player stands on.
          { shape: 'plane', size: [1.6, 0, 1.2], position: [0, 0.005, 0], material: { texture: 'fabric', color: '#6a2421', repeat: [3, 2] } },

          // Cobwebs across the four top corners.
          ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz]) => cobweb([sx * 1.8, 2.6, sz * 1.8], sx === sz ? 45 : -45)),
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
          type: 'point', position: [-1.6, 1.07, 0.4], color: '#ffb066', intensity: 1.3, distance: 6,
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
      // Made by assets/make-sounds.mjs. Every sound has a caption. The room tone and the
      // candle start with the scene, and main.js plays the rest at the right moments.
      sounds: [
        { id: 'room-tone', file: 'assets/room-tone.wav', caption: 'A low hum fills the room', loop: true, autoplay: true, volume: 0.55 },
        { id: 'candle-crackle', file: 'assets/candle-crackle.wav', caption: 'The candle crackles', loop: true, autoplay: true, volume: 0.45 },
        { id: 'music-box', file: 'assets/music-box.wav', caption: 'A music box plays a slow, off-key tune', at: 'music-box', volume: 0.85 },
        { id: 'drawer-creak', file: 'assets/drawer-creak.wav', caption: 'The drawer creaks open', at: 'desk-drawer' },
        { id: 'key-clink', file: 'assets/key-clink.wav', caption: 'A key clinks', at: 'brass-key' },
        { id: 'door-unlock', file: 'assets/door-unlock.wav', caption: 'A lock turns, and the door unlocks', at: 'study-door' },
        { id: 'whisper', file: 'assets/whisper.wav', caption: 'A whisper, close behind you', volume: 0.7 },
        { id: 'heartbeat', file: 'assets/heartbeat.wav', caption: 'A heartbeat, slow and loud', loop: true, volume: 0.85 },
      ],
      objects: [
        // Below the portrait. Its clue points at the music box.
        {
          id: 'portrait-plaque',
          shape: 'box',
          size: [0.03, 0.08, 0.28],
          position: [-1.97, 1.22, 0],
          color: brass,
          glow: { color: '#4a3c14', size: 0.32 },
          abilities: { clue: { text: 'She played her song every night' } },
        },
        // On the desk, by the candle. It turns, so a pinch and a wrist turn (or a
        // sideways drag) twist it live. One full turn of 4 steps opens the drawer (main.js).
        {
          id: 'music-box',
          shape: 'box',
          size: [0.2, 0.12, 0.14],
          position: [-1.55, 0.85, -0.35],
          color: '#6b2e24',
          glow: { color: '#5a3c1c', size: 0.36 },
          abilities: { turn: { steps: 4, axis: 'y' } },
        },
        // In the desk's front, facing the player. It slides 0.35 m toward the player when main.js opens it.
        {
          id: 'desk-drawer',
          shape: 'box',
          size: [0.5, 0.14, 0.5],
          position: [-1.48, 0.6, 0],
          color: lightWood,
          glow: { color: '#3e2c14', size: 0.45 },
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
          glow: { color: '#7a5c1c', size: 0.26 },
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
          // At the door's middle, where the keyhole would be.
          glow: { color: '#4a3818', size: 0.34 },
          abilities: {
            accept: { accepts: ['brass-key'], hint: 'Locked. Maybe a key fits.' },
            open: { slide: [0.9, 0, 0], locked: true, hint: 'Locked. Maybe a key fits.' },
          },
        },
      ],
    },
  ],
};
