// The space component's public API: the virtual space from an app's
// scene.js, rendered with Three.js, with object abilities, actions and sound.
// Other components and sdk/index.js import only this file.

export { createSpace } from './web/space.js';
export { validateScene, formatProblems } from './core/scene-format.js';
export { walkingArea } from './core/room.js';
