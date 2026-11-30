// A valid scene, with a sound from the app's assets and two addons.
export const scene = {
  title: 'Big',
  addons: { timer: { seconds: 60 }, ghost: { position: [1, 0, -2] } },
  scenes: [{
    id: 'hall',
    title: 'Hall',
    room: { size: [4, 2.6, 4] },
    sounds: [{ id: 'bell', file: 'assets/b.mp3', caption: 'A bell rings' }],
  }],
};
