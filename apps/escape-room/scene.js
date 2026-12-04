// The Silent Study: a Victorian study at night, in a 4 × 2.8 × 4 m plain
// room centered on the calibration spot. The player faces −Z at the start:
// the door, the grandfather clock and a framed painting are ahead, the table,
// portrait, plaque and mirror on the left (−X), the bookshelves on the right
// (+X), and the window, the rocking chair and the ghost's corner behind. It's
// lit by one candle and the moon.
// The walls, floor and ceiling are photographed textures, and the clock, table,
// chair, frame and mirror are models, all CC0 from Poly Haven (see the README for
// the credits), in assets/. The bookshelves, the objects and the rest are built-in
// shapes. The sounds are in assets/ too, made by assets/make-sounds.mjs.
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

// The room is written in its "layout" frame: the door on the far wall (−Z) and the table on the
// left wall (−X). The player's first view would then be the dark door, with the candle behind
// them. `turnLayout` (end of this file) turns the whole room a quarter turn, so the exported
// `scene` has the table, candle, portrait and mirror ahead, the door on the right wall, the
// bookshelves behind and the window on the left. All coordinates below are in the layout frame.
/** @type {import('../../sdk/space/core/scene-format.js').SceneFile} */
export const layout = {
  title: 'The Silent Study',
  notice: 'Contains a ghost, darkness and a countdown. One sudden scare if you are caught. Calm mode turns it off.',
  calmMode: true,
  endings: {
    win: { title: 'You escaped', text: 'The key turns, the door gives, and you step out into the night. Behind you, very faintly, the music box begins to play again.' },
    // Being caught: main.js and style.css show this on a black screen, in the Creepster font with blood-red drips
    // (calm mode: just the second line, in the normal font, with no title).
    timeout: { title: 'YOU DIED', text: 'The candle burned out. She found you.' },
    delaySeconds: 2.5,
  },
  addons: {
    timer: { seconds: 300 },
    // The ghost: a pale woman with long dark hair and a long dress. She is half see-through,
    // floats slowly up and down, and flickers while the player looks straight at her (main.js
    // gives her the player's view). She only moves while the player isn't looking at her, and
    // freezes, facing them, when they do. She is hidden until 4:00 is left. Then she is placed
    // at each stage as time runs down, when the player isn't looking: at 4:00 only in the mirror
    // (her reflection is in the glass, and she isn't in the room), at 3:00 in her far corner, at
    // 1:30 inside the room, and in the last 30 s 1.2 m behind the player. Calm mode stops at the
    // corner (the stages with calm: false are skipped). There is no glide to the player at the end:
    // main.js has the candle go out, and her face fill the view. Her glow is the 'ghost-halo' object
    // below, and her whisper and breath are sounds `at: 'watcher'`, which come from her. Reduce motion
    // stops the float and the flicker. Her front is +z. When assets/ghost.png is there, main.js adds
    // `figure` to these settings, and she becomes that cut-out photo, with these shapes as what to
    // show if the photo can't be drawn.
    watcher: {
      // 0.1 m up, so the hem of her photo floats just above the floor, and the bob (±0.05 m) never sinks it into it.
      position: [1.4, 0.1, 1.5],
      turnToPlayer: true,
      approach: false,
      moveWhenUnseen: true,
      jerkyMotion: true,
      // Half see-through is too faint for a dark figure in a dark room, so she is mostly solid. The photo's thin pale
      // rim (baked into assets/ghost.png) is what keeps her outline readable, in the room and in the mirror.
      opacity: 0.75,
      bob: { height: 0.1, speed: 0.2 },
      flickerWhenSeen: true,
      // The glass of the mirror on the left wall (the model's frame is wider), facing +x. Her reflection stands at her corner.
      mirror: { position: [-1.98, 1, 0.55], facing: [1, 0], size: [0.36, 0.6] },
      stages: [
        { at: 240, position: 'mirror' },
        { at: 180, position: 'corner' },
        { at: 90, position: [1.1, 0.1, 1], calm: false },
        { at: 30, position: 'behind', calm: false },
      ],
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
        // The colors are a fallback: the photographed textures below are what shows. Poly Haven
        // lists each texture's real size: the wallpaper repeats every 2.5 m, the boards every 2 m and
        // the plaster every 1.8 m. A wall is 4 m wide and 2.8 m tall, and the floor and ceiling are 4 × 4 m,
        // so the repeats are 4 / 2.5, 2.8 / 2.5, 4 / 2, and 4 / 1.8. The tints only darken them a little.
        wallColor: wall,
        floorColor: floor,
        materials: {
          walls: { texture: 'assets/decrepit_wallpaper.jpg', repeat: [1.6, 1.12], color: '#a9bba9', roughness: 0.9 },
          floor: { texture: 'assets/old_wooden_floor_01.jpg', repeat: [2, 2], color: '#9a8878', roughness: 0.75 },
          ceiling: { texture: 'assets/worn_cracked_plaster.jpg', repeat: [2.22, 2.22], color: '#9a968e' },
        },
        furniture: [
          // Ahead (−Z): the dark doorway behind the door, its frame, and the grandfather clock beside it.
          // The frame stands just in front of the door, so the door slides behind it.
          { shape: 'plane', size: [0.9, 2, 0], position: [0, 1, -1.995], color: '#0d0b0a' },
          { shape: 'box', size: [0.08, 2.1, 0.04], position: [-0.49, 1.05, -1.88], material: { texture: 'wood', color: '#5a3b26' } },
          { shape: 'box', size: [0.08, 2.1, 0.04], position: [0.49, 1.05, -1.88], material: { texture: 'wood', color: '#5a3b26' } },
          { shape: 'box', size: [1.06, 0.08, 0.04], position: [0, 2.1, -1.88], material: { texture: 'wood', color: '#5a3b26' } },
          // The grandfather clock, 0.63 × 2.19 × 0.43 m, its back against the wall beside the door.
          // It stands on the left wall (in the turned room: ahead and to the right), so it shows in the first view.
          { model: 'assets/vintage_grandfather_clock_01.glb', position: [-1.78, 0, -1.3], rotation: [0, 90, 0] },
          // A small brass wall sconce beside the door, with a dim warm light, so the door, its frame and the floor read.
          { shape: 'box', size: [0.08, 0.14, 0.06], position: [0.85, 1.7, -1.96], material: { color: brass, metalness: 0.7, roughness: 0.4 }, glow: { color: '#ff9c50', size: 0.5 } },

          // Ahead, right of the door: a framed painting, 0.6 × 0.46 m, on the wall.
          { model: 'assets/fancy_picture_frame_01.glb', position: [1.55, 1.6, -1.998] },

          // Left (−X): a low table, 1.8 × 0.55 × 0.66 m, along the wall, with the candle on it, a few
          // books and a letter, and the portrait above it. Its top is 0.549 m up.
          { model: 'assets/woodentable_01.glb', position: [-1.6, 0, 0], rotation: [0, 90, 0] },
          { shape: 'cylinder', size: [0.11, 0.015, 0.11], position: [-1.6, 0.557, 0.66], material: { color: brass, metalness: 0.7, roughness: 0.4 } },
          { shape: 'box', size: [0.2, 0.05, 0.26], position: [-1.72, 0.574, 0.38], rotation: [0, 12, 0], color: '#4a1f1a' },
          { shape: 'box', size: [0.18, 0.04, 0.24], position: [-1.72, 0.62, 0.39], rotation: [0, -6, 0], color: '#2e3b2a' },
          { shape: 'plane', size: [0.21, 0, 0.29], position: [-1.45, 0.552, 0.4], rotation: [0, 20, 0], color: '#cbbd9a' },
          { shape: 'cylinder', size: [0.05, 0.16, 0.05], position: [-1.6, 0.644, 0.66], material: { color: '#efe6d2', roughness: 0.6 } },
          // (The flame is the 'candle-flame' object below, so it can go out.)
          // An ornate mirror on the wall where the candle shows in it: seen from the middle of the room,
          // the candle's image in the wall's plane is at x = −2.4, and the line from the eyes to it crosses the
          // wall at about z = 0.55, y = 0.88. The mirror, 0.49 × 0.74 m, is centered there, clear of the portrait.
          { model: 'assets/ornate_mirror_01.glb', position: [-1.995, 1.04, 0.55], rotation: [0, 90, 0] },
          // An old dark oil portrait: a worn gilt frame, a cracked, near-black canvas (the plaster texture, tinted
          // dark brown), and a faint figure in muted browns, so it reads as a painting going dim, not as shapes.
          { shape: 'box', size: [0.04, 0.7, 0.56], position: [-1.98, 1.65, 0], material: { color: '#33280f', metalness: 0.2, roughness: 0.85 } },
          { shape: 'plane', size: [0, 0.6, 0.46], position: [-1.955, 1.65, 0], material: { texture: 'plaster', color: '#1c150f', roughness: 0.9, repeat: [1.5, 2] } },
          // Dark hair and cap, behind the face.
          { shape: 'sphere', size: [0.01, 0.23, 0.17], position: [-1.951, 1.73, 0], color: '#0b0806' },
          // Her face, a dim, dusty brown, and two dark eye sockets. The candle is close and strong, so the colors are darker than they look.
          { shape: 'sphere', size: [0.012, 0.17, 0.12], position: [-1.947, 1.72, 0], color: '#3d3226' },
          { shape: 'sphere', size: [0.012, 0.018, 0.02], position: [-1.94, 1.74, -0.032], color: '#1c1510' },
          { shape: 'sphere', size: [0.012, 0.018, 0.02], position: [-1.94, 1.74, 0.032], color: '#1c1510' },
          // Her dark dress, and a dim collar.
          { shape: 'box', size: [0.01, 0.24, 0.3], position: [-1.949, 1.46, 0], color: '#0f0c09' },
          { shape: 'box', size: [0.012, 0.045, 0.14], position: [-1.944, 1.58, 0], color: '#312c24' },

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

          // Behind, on the left: a rocking chair, 0.71 × 1 × 0.83 m, turned toward the middle of the room.
          // The model's rockers are 0.102 m above its origin, so it sits that much lower, on the floor.
          { model: 'assets/rockingchair_01.glb', position: [-1, -0.102, 1.4], rotation: [0, 140, 0] },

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
        ambient: { color: '#3b4152', intensity: 0.3 },
        vignette: 0.6,
        grain: true,
      },
      lights: [
        // The candle on the desk: the main light, and the scene's one shadow.
        {
          id: 'candle', type: 'point', position: [-1.6, 0.83, 0.66], color: '#ffb066', intensity: 1.8, distance: 6,
          castShadow: true, flicker: { amount: 0.25, speed: 2 },
        },
        // Moonlight through the window on the back wall, falling across the ghost's corner.
        { type: 'spot', position: [-0.45, 2.3, 1.85], target: [1.1, 0.5, 1.2], color: '#9db4e6', intensity: 0.55, distance: 7 },
        // Readability lights. They cast no shadows and need no particles, so they still work when
        // the performance fallback turns shadows off and halves the particles.
        // The sconce beside the door: warm and dim, on the door, its frame and the floor in front.
        { id: 'sconce', type: 'point', position: [0.85, 1.7, -1.75], color: '#ffb066', intensity: 0.28, distance: 3.5 },
        // A very faint, nearly neutral moonlight spill from the window, so the floor is never black. It stays weak so it doesn't tint the floorboards blue.
        { id: 'moon-spill', type: 'point', position: [-0.3, 2.45, 0.8], color: '#a3a8bd', intensity: 0.05, distance: 7 },
      ],
      particles: [
        // Dust drifting slowly through the candlelight.
        { kind: 'dust', area: { min: [-1.9, 0.8, -0.5], max: [-0.7, 2.1, 1.2] }, count: 70, color: '#ffd9a0' },
        // A little pale dust in the moonbeam.
        { kind: 'dust', area: { min: [-0.8, 0.3, 0.6], max: [1.2, 2.2, 1.9] }, count: 35, color: '#b9c8e6' },
        // The candle's flame.
        { kind: 'flame', at: 'candle-flame', size: 0.14, count: 5, offset: [0, 0.03, 0] },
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
        // From her: they follow her, panned in 3D.
        { id: 'whisper', file: 'assets/whisper.wav', caption: 'A whisper, close behind you', at: 'watcher', volume: 0.8 },
        { id: 'breath', file: 'assets/breath.wav', caption: 'Slow breathing, very close', at: 'watcher', loop: true, volume: 0.6 },
        { id: 'heartbeat', file: 'assets/heartbeat.wav', caption: 'A heartbeat, slow and loud', loop: true, volume: 0.85 },
        { id: 'heartbeat-fast', file: 'assets/heartbeat-fast.wav', caption: 'Your heartbeat, fast', loop: true, volume: 0.9 },
        // Now and then, by themselves.
        { id: 'music-box-notes', file: 'assets/music-box-notes.wav', caption: 'The music box plays three notes by itself', at: 'music-box', volume: 0.8 },
        { id: 'book-thud', file: 'assets/book-thud.wav', caption: 'A book thuds to the floor', at: 'fallen-book' },
        // When time runs out.
        { id: 'caught-whisper', file: 'assets/caught-whisper.wav', caption: 'A whisper in your ear', volume: 0.9 },
      ],
      objects: [
        // The ghost's cold glow: one soft additive halo, at her chest in her corner. It's a tiny object with no
        // abilities, so it can't be targeted. It starts hidden, and main.js shows it while she stands in her corner
        // (the stage at 3:00), and hides it when she moves on, since the halo can't follow her.
        {
          id: 'ghost-halo',
          shape: 'plane',
          size: [0.02, 0.02, 0],
          position: [1.4, 1.1, 1.5],
          color: fogColor,
          // A faint cold haze behind her, not a lamp: dark enough that her photo, with its pale rim, is what you see.
          glow: { color: '#232f4a', size: 0.9 },
          hidden: true,
        },
        // The candle's flame, on the candle: a tiny object with a glow and a flame (particles). It can't be targeted,
        // and main.js hides it, and the candle's light, when the candle goes out.
        {
          id: 'candle-flame',
          shape: 'sphere',
          size: [0.03, 0.05, 0.03],
          position: [-1.6, 0.75, 0.66],
          color: '#ffcc66',
          glow: { color: '#ffb347', size: 0.7 },
        },
        // A book on a shelf of the right bookcase, that falls by itself now and then. It starts hidden. main.js shows it
        // and opens it, which slides it 1.2 m down to the floor, and a thud plays when it gets there.
        {
          id: 'fallen-book',
          shape: 'box',
          size: [0.16, 0.04, 0.12],
          position: [1.5, 1.22, 0.2],
          color: '#5a1f1a',
          hidden: true,
          abilities: { open: { slide: [0, -1.2, 0] } },
        },
        // Below the portrait. Its clue points at the music box.
        {
          id: 'portrait-plaque',
          shape: 'box',
          size: [0.03, 0.08, 0.28],
          position: [-1.97, 1.22, 0],
          // No glow: it's a dull, old brass plate, matte, so the candle doesn't make it shine like a lamp.
          material: { color: '#352b12', metalness: 0.1, roughness: 0.9 },
          abilities: { clue: { text: 'She played her song every night' } },
        },
        // On the table, by the candle. It turns, so a pinch and a wrist turn (or a
        // sideways drag) twist it live. One full turn of 4 steps opens the drawer (main.js).
        {
          id: 'music-box',
          shape: 'box',
          size: [0.2, 0.12, 0.14],
          position: [-1.55, 0.609, -0.55],
          color: '#6b2e24',
          glow: { color: '#5a3c1c', size: 0.36 },
          abilities: { turn: { steps: 4, axis: 'y' } },
        },
        // The table has no drawer of its own, so this is a small wooden drawer box on its top, with
        // its front toward the player. It slides 0.35 m toward the player when main.js opens it.
        {
          id: 'desk-drawer',
          shape: 'box',
          size: [0.4, 0.12, 0.4],
          position: [-1.6, 0.609, -0.05],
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
          position: [-1.25, 0.679, -0.05],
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

/** Negates a number without producing −0. @param {number} n */
const flip = (n) => (n === 0 ? 0 : -n);

/**
 * Turns a point or a vector a quarter turn: (x, y, z) becomes (−z, y, x). Height stays.
 * @param {number[]} p
 * @returns {[number, number, number]}
 */
export function turnPoint(p) {
  return [flip(p[2]), p[1], p[0]];
}

/**
 * Turns one furniture piece or object a quarter turn about the middle of the room.
 * A piece with a yaw turns its yaw by −90°. A model with no rotation gets −90°. A shape with no
 * rotation swaps its width and depth, so it keeps its place against the wall.
 * @param {Record<string, any>} item
 */
function turnItem(item) {
  const out = { ...item };
  if (item.position) out.position = turnPoint(item.position);
  if (item.rotation) {
    const [rx, ry, rz] = item.rotation;
    if (rx !== 0) throw new Error(`scene.js: cannot turn a piece with an x rotation of ${rx}. Use only y and z rotations.`);
    out.rotation = [0, ry - 90, rz];
  } else if (item.model) {
    out.rotation = [0, -90, 0];
  } else if (item.size) {
    out.size = [item.size[2], item.size[1], item.size[0]];
  }
  if (item.abilities?.open?.slide) {
    out.abilities = { ...item.abilities, open: { ...item.abilities.open, slide: turnPoint(item.abilities.open.slide) } };
  }
  return out;
}

/** @param {any} place A stage place: a name such as 'mirror', or a position. */
const turnPlace = (place) => (Array.isArray(place) ? turnPoint(place) : place);

/**
 * Turns a whole layout a quarter turn, so the player's first view (facing −Z) sees what was on the
 * layout's left wall. The layout is not changed.
 * @param {import('../../sdk/space/core/scene-format.js').SceneFile} source
 * @returns {import('../../sdk/space/core/scene-format.js').SceneFile}
 */
export function turnLayout(source) {
  /** @type {any} */
  const out = JSON.parse(JSON.stringify(source));
  const watcher = out.addons?.watcher;
  if (watcher) {
    watcher.position = turnPoint(watcher.position);
    if (watcher.mirror) {
      const [fx, fz] = watcher.mirror.facing;
      watcher.mirror = { ...watcher.mirror, position: turnPoint(watcher.mirror.position), facing: [flip(fz), fx] };
      // The glass is wider along the wall: its size is [width, height], so it needs no change.
    }
    if (watcher.stages) watcher.stages = watcher.stages.map((/** @type {any} */ s) => ({ ...s, position: turnPlace(s.position) }));
  }
  for (const scene of out.scenes) {
    scene.room.furniture = scene.room.furniture.map(turnItem);
    scene.objects = scene.objects.map(turnItem);
    if (scene.lighting?.lights) scene.lighting.lights = scene.lighting.lights.map(turnItem);
    scene.lights = scene.lights.map((/** @type {any} */ light) => {
      const turned = turnItem(light);
      if (light.target) turned.target = turnPoint(light.target);
      return turned;
    });
    scene.particles = scene.particles.map((/** @type {any} */ p) => {
      if (!p.area) return p;
      const a = turnPoint(p.area.min);
      const b = turnPoint(p.area.max);
      return { ...p, area: { min: a.map((v, i) => Math.min(v, b[i])), max: a.map((v, i) => Math.max(v, b[i])) } };
    });
  }
  return out;
}

/** The scene the app uses: the layout, turned so the table and candle are ahead. */
export const scene = turnLayout(layout);
