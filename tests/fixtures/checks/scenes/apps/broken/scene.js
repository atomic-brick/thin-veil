// Broken on purpose: an unknown ability, a model named with the wrong case, a
// sound with no caption and no file, an addon that isn't built, timer
// settings the timer's own check rejects, and an addon whose settings are
// missing a field and name a model that doesn't exist.
export const scene = {
  addons: { timer: { seconds: 0 }, watcher: {}, ghost: { model: 'assets/ghost.glb' } },
  scenes: [{
    id: 'room',
    title: 'Room',
    room: { size: [4, 2.6, 4] },
    objects: [{ id: 'key', model: 'assets/key.glb', position: [0, 1, -1], abilities: { pickUp: true, fly: true } }],
    sounds: [{ id: 'click', file: 'assets/missing.mp3' }],
  }],
};
