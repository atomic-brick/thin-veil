// The SDK demo's scene: two small scenes made only of built-in shapes, so
// the page needs no models. The study has a clue, a key, a box that takes
// something else, a chest that takes the key, and a locked door. The hall is
// for walking.

/** @type {import('../../../sdk/space/core/scene-format.js').SceneFile} */
export const scene = {
  title: 'SDK demo',
  notice: 'A test page made of shapes, with one silent sound and no scares.',
  calmMode: true,
  walking: true,
  // The countdown is the player's choice: the start screen has a Pressure mode toggle, off to start with.
  addons: {
    timer: { seconds: 600, optional: { label: 'Pressure mode', default: false } },
    // A pale figure in the back corner, built from shapes. When time runs out, she comes to the player.
    watcher: {
      position: [1.9, 0, 1.5],
      turnToPlayer: true,
      approach: { seconds: 2 },
      parts: [
        { shape: 'cylinder', size: [0.56, 0.95, 0.5], position: [0, 0.475, 0], color: '#6d6d72' },
        { shape: 'box', size: [0.34, 0.5, 0.22], position: [0, 1.2, 0], color: '#77777c' },
        { shape: 'sphere', size: [0.2, 0.25, 0.21], position: [0, 1.65, 0.01], color: '#ece8e1' },
      ],
    },
  },
  // The words on the end screen, with a 3 second pause for the player to see what happened.
  endings: {
    win: { title: 'You got out', text: 'The door swings open.' },
    timeout: { title: 'Out of time', text: 'The lights go out.' },
    delaySeconds: 3,
  },
  scenes: [
    {
      id: 'study',
      title: 'Study',
      background: '#101018',
      room: {
        size: [5, 2.6, 5],
        wallColor: '#3a3f4b',
        floorColor: '#5a4a3a',
        furniture: [
          { shape: 'box', size: [1.2, 0.75, 0.7], position: [0, 0.375, -1.6], color: '#6b4f36' },
          { shape: 'plane', size: [1.6, 0, 1.1], position: [0, 0.005, 0], color: '#7a2f2f' },
        ],
      },
      objects: [
        // Straight ahead at eye height: tap it to read the clue.
        { id: 'note', shape: 'plane', size: [0.5, 0.35, 0], position: [0, 1.5, -1.6], color: '#f2e8c9', abilities: { clue: { text: 'The key is on your left.' } } },
        // 45° to the left.
        { id: 'key', shape: 'sphere', size: [0.2, 0.2, 0.2], position: [-1.13, 1.5, -1.13], color: '#d4af37', abilities: { pickUp: true } },
        // 45° to the right: the chest takes the key.
        { id: 'chest', shape: 'box', size: [0.5, 0.4, 0.4], position: [1.13, 1.5, -1.13], color: '#8b5a2b', abilities: { accept: { accepts: ['key'], hint: 'The chest needs its key.' } } },
        // 90° to the right: a box that only takes the coin, so offering the key is a mistake.
        { id: 'box', shape: 'box', size: [0.4, 0.4, 0.4], position: [1.6, 1.5, 0], color: '#4a6fa5', abilities: { accept: { accepts: ['coin'], hint: 'This box takes a coin, not a key.' } } },
        { id: 'coin', shape: 'cylinder', size: [0.08, 0.02, 0.08], position: [-1.6, 1.0, 1.6], color: '#c0c0c0', hidden: true, abilities: { pickUp: true } },
        // Behind the player. main.js opens it when the chest takes the key.
        { id: 'door', shape: 'box', size: [0.9, 2, 0.08], position: [0, 1, 2.46], color: '#5c4033', abilities: { open: { locked: true, hint: 'The door is locked.', slide: [0.9, 0, 0] } } },
      ],
      sounds: [{ id: 'hum', file: 'assets/silent.mp3', caption: 'A quiet hum', autoplay: true }],
    },
    {
      id: 'hall',
      title: 'Hall',
      room: { size: [4, 2.6, 8], wallColor: '#4b4a3a' },
      // This scene's endings replace the app's: its own title for a win and no pause. The win's text still comes from the app's.
      endings: { win: { title: 'Hall cleared' }, delaySeconds: 0 },
      objects: [
        { id: 'sign', shape: 'plane', size: [0.6, 0.3, 0], position: [0, 1.6, -3.9], color: '#2e7d32', abilities: { clue: { text: 'Walk to the end of the hall.' } } },
      ],
    },
  ],
};
