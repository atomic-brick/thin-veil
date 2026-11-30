// The demo's scene, in the same format as an app's scene.js.

/** @type {import('../../../sdk/space/core/scene-format.js').SceneFile} */
export const scene = {
  title: 'Space demo',
  walking: true,
  scenes: [
    {
      id: 'study',
      title: 'The study',
      room: { size: [4, 2.6, 4], wallColor: '#8c8279', floorColor: '#5a4636' },
      background: '#101018',
      lighting: { ambient: 0.8, lights: [{ type: 'point', position: [0, 2.3, 0], color: '#ffe2b8', intensity: 1 }] },
    },
  ],
};
