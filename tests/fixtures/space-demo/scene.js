// The demo's scene, in the same format as an app's scene.js. The models in
// assets/ come from make-assets.mjs, and room-scan.glb stands in for a phone
// scan of a real room: a floor, four walls, a desk and a sofa, and no ceiling.
// The table, the rug, the ball, the bin, the lever and the poster are
// built-in shapes, with no model files.

/** @type {import('../../../sdk/space/core/scene-format.js').SceneFile} */
export const scene = {
  title: 'Space demo',
  walking: true,
  scenes: [
    {
      id: 'study',
      title: 'The study',
      room: {
        size: [4, 2.6, 4],
        wallColor: '#8c8279',
        floorColor: '#5a4636',
        furniture: [
          { shape: 'box', size: [1, 0.75, 0.6], position: [-1.2, 0.375, 0.3], color: '#6b4f36' },
          { shape: 'plane', size: [1.4, 0, 1], position: [0, 0.005, 0.2], color: '#7a2f2f' },
        ],
      },
      background: '#101018',
      lighting: { ambient: 0.8, lights: [{ type: 'point', position: [0, 2.3, 0], color: '#ffe2b8', intensity: 1 }] },
      objects: [
        { id: 'cabinet', model: 'assets/cabinet.glb', position: [1.5, 0, -1.65] },
        { id: 'key', model: 'assets/key.glb', position: [1.45, 0.92, -1.6], rotation: [0, 30, 0], abilities: { pickUp: true } },
        { id: 'drawer', model: 'assets/drawer.glb', position: [1.5, 0.6, -1.39], abilities: { open: { slide: [0, 0, 0.3] } } },
        { id: 'chest', model: 'assets/chest.glb', position: [-0.9, 0, -1.5], abilities: { accept: { accepts: ['key'], hint: 'The chest needs a key.' } } },
        { id: 'dial', model: 'assets/dial.glb', position: [0, 1.45, -1.97], abilities: { turn: { steps: 4 } } },
        { id: 'door', model: 'assets/door.glb', position: [0.45, 0, 1.97], rotation: [0, 180, 0], abilities: { open: { locked: true, hint: 'The door is locked. Try the chest.' } } },
        { id: 'note', position: [-1.97, 1.5, -0.5], size: [0.04, 0.3, 0.4], abilities: { clue: { text: 'The chest takes a brass key.' } } },
        { id: 'extinguisher', model: 'assets/extinguisher.glb', position: [1.6, 0, 0.8], abilities: { pickUp: true } },
        { id: 'fire', model: 'assets/fire.glb', position: [1.3, 0, 1.5], abilities: { use: { items: ['extinguisher'], seconds: 2, sweep: true, wrongHint: 'Use the extinguisher, and sweep.' } } },
        { id: 'prize', model: 'assets/key.glb', position: [-0.9, 0.5, -1.5], scale: 2, hidden: true, abilities: { clue: { text: 'You found the way out.' } } },
        { id: 'ball', shape: 'sphere', size: [0.14, 0.14, 0.14], position: [-1.2, 0.82, 0.3], color: '#2f6fd6', abilities: { pickUp: true } },
        { id: 'bin', shape: 'cylinder', size: [0.3, 0.4, 0.3], position: [-1.6, 0.2, 1.2], color: '#4a4a4f', abilities: { accept: { accepts: ['ball'], hint: 'The bin takes the ball.' } } },
        { id: 'lever', shape: 'box', size: [0.3, 0.05, 0.04], position: [-1.2, 1.5, -1.96], color: '#c0392b', abilities: { turn: { steps: 4 } } },
        { id: 'poster', shape: 'plane', size: [0, 0.5, 0.4], position: [1.99, 1.5, -0.6], color: '#e8dcc0', abilities: { clue: { text: 'Turn the lever twice.' } } },
        // Pull: the crank comes toward the player. The slider is a drawer that a pull opens.
        { id: 'crank', shape: 'box', size: [0.2, 0.2, 0.1], position: [0.8, 1.45, -1.94], color: '#d98e04', abilities: { pull: { distance: 0.4, hint: 'Pinch the crank and pull it toward you.' } } },
        { id: 'slider', shape: 'box', size: [0.4, 0.2, 0.3], position: [0.35, 0.8, -1.8], color: '#3a7d44', abilities: { open: { slide: [0, 0, 0.3] }, pull: { hint: 'Pinch the slider and pull it toward you.' } } },
      ],
      sounds: [
        { id: 'hum', file: 'assets/silent.mp3', caption: 'A low hum', loop: true, autoplay: true },
        { id: 'chime', file: 'assets/silent.mp3', caption: 'A chime rings', at: 'dial' },
      ],
    },
    {
      id: 'scan',
      title: 'A scanned room',
      room: { model: 'assets/room-scan.glb', bounds: [3, 2.4] },
      background: 'assets/sky.jpg',
      lighting: { ambient: 1, lights: [{ type: 'directional', position: [2, 4, 3], intensity: 1 }] },
      objects: [
        { id: 'desk-note', position: [1.1, 0.88, -1], size: [0.3, 0.2, 0.3], abilities: { clue: { text: 'This room stands in for a phone scan.' } } },
      ],
    },
  ],
};
