// The watcher demo's settings: a pale woman in a grey dress, made only of
// built-in shapes, as an app would write them in scene.js under addons.watcher.
// Her front is +z. Part positions are centers, in metres from her feet.

const dress = '#6d6d72';
const sleeve = '#77777c';
const skin = '#ece8e1';
const hair = '#1f1c1a';

export const woman = {
  position: [1.2, 0, -2.6],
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
};
