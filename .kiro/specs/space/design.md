# Space: design

## Files

```
sdk/space/
├── index.js              public API: createSpace, validateScene
├── core/                 pure, tested in Node
│   ├── scene-format.js   JSDoc typedefs of the scene format, and validateScene()
│   ├── abilities.js      ability state machine: gestures and actions in, effects and events out
│   ├── targeting.js      ray through a screen point, ray against boxes, nearest target
│   ├── room.js           walking bounds, clamping, eye height
│   ├── motion.js         animation timing for open and turn
│   └── math.js           vector and quaternion helpers (candidates for sdk/shared/math.js)
└── web/                  browser code, thin
    ├── space.js          createSpace: renderer, frame loop, camera, gestures, actions, events
    ├── build.js          builds and frees a scene: room, background, lights, objects, markers
    └── sound.js          sounds, positional audio, mute, captions
```

The pure and browser code together pass 300 lines, so the component uses `core/` and `web/` from the start, as structure.md says. The shared contract's `createSpace(options)` lives in `web/space.js` and is exported from `index.js`, the only file other components import.

## createSpace(options)

Options: `scene` (the object `scene.js` exports), `events`, `settings`, `container` (default `document.body`), and optional `orientation`, `movement` and `hand`. It returns `start()`, `stop()`, `loadScene(id)`, the actions `show`, `hide`, `open`, `setText`, `playSound`, `stopSound` and `endGame`, and the getters `getSceneId()`, `getTarget()`, `getHeld()` and `getBounds()`.

`start()` first unlocks audio (so it works when called in the Start tap), then validates the scene and rejects with every problem if there are any, then creates the WebGL renderer and loads the first scene. Each frame:

1. Camera rotation from `orientation.getRotation()`, which already uses Three.js's convention (−Z forward, +Y up). Position from `movement.getPosition()`, clamped to the walking bounds, at eye height.
2. Ray through `hand.getState().point` when the hand is visible, otherwise through the screen center. `pickTarget` returns the nearest targetable box. A change updates the outline and the reticle.
3. Running open and turn animations advance with `motion.js`, using the frame time.
4. Render.

## Scene format

```js
/** @type {import('../../sdk/space/core/scene-format.js').SceneFile} */
export const scene = {
  title: 'Fire Drill', walking: true,              // also notice, calmMode, addons
  scenes: [{
    id: 'kitchen',
    room: { model: 'assets/kitchen.glb', bounds: [3.6, 3], rotation: [0, 90, 0] },  // or { size: [4, 2.6, 4] }
    background: '#101018',                          // or 'assets/sky.jpg'
    lighting: { ambient: 0.6, lights: [{ type: 'point', position: [0, 2.4, 0], intensity: 3 }] },
    reach: 1.5,
    objects: [
      { id: 'extinguisher', model: 'assets/extinguisher.glb', position: [1.2, 0, -1], abilities: { pickUp: true } },
      { id: 'fire', model: 'assets/fire.glb', position: [-1, 0.9, -1.4],
        abilities: { accept: { accepts: ['extinguisher'], hint: 'Use the extinguisher on the fire.' } } },
      { id: 'exit-sign', position: [0, 2.1, 1.9], size: [0.4, 0.2, 0.1], abilities: { clue: { text: 'Exit this way.' } } },
    ],
    sounds: [{ id: 'alarm', file: 'assets/alarm.mp3', caption: 'Fire alarm ringing', loop: true, autoplay: true }],
  }],
};
```

Units are metres and degrees. The origin is the spot where the player calibrates, on the floor, with −Z ahead. Paths are relative to the app folder and start with `assets/`. `validateScene(scene, { fileExists, addonNames })` walks this shape with a table of known fields per level, so typos such as `positon` are reported, and returns `{ where, message }` problems, such as `where: 'scene "kitchen", object "fire", abilities.accept.accepts[0]'`.

## Abilities

`abilities.js` keeps each object's state (`visible`, `open`, `locked`, `turns`, `text`) and the held object. `handleGesture(state, gesture, targetId)` and `applyAction(state, action, id, value)` return `{ events, effects }`. The browser code emits the events on the bus and plays the effects (`pick`, `return`, `consume`, `open`, `turn`, `show`, `hide`). On a tap, the first ability that applies wins: accept (only while holding), open (only while closed), turn, clue. A hold picks up, a use offers or turns, a release lets go, and anything else acts as a tap. Nothing happens while loading or after `game:ended`.

## Targeting and feedback

Each targetable object has a world-space box, from its model's bounds or its `size`, grown to at least 0.2 m on each side. `pickTarget` uses the slab test and keeps the nearest hit within `reach`. Objects without abilities don't block targeting. The reticle is a small ring fixed 0.5 m in front of the camera, drawn on top. On a target it becomes a filled dot inside a larger ring and turns amber. The target gets a box outline. Hotspot markers pulse once every 2 seconds, or not at all with `reduceMotion`. A held object moves to the lower right of the view, scaled to about 15 cm, and goes back to its place when let go.

## Rooms and scans

A plain room is a box of `MeshStandardMaterial` faces seen from inside. A room model is loaded like any object, with no abilities. Its `bounds` are the walking area's width and depth, centered on the origin. The README guide covers cropping the scan to the room, exporting a mesh as .glb (not a Gaussian splat), shrinking it with `gltf-transform` (`center --pivot below`, `weld`, `simplify`, `resize`, `jpeg`), and finding `rotation` and `bounds`.

## Loading, scenes and freeing memory

`GLTFLoader` loads each model file once per scene, and `SkeletonUtils.clone` makes the copies. A new scene is built completely before it replaces the old one, so a failed load keeps the current scene. The old scene's geometries, materials and textures are then disposed, and the image bitmaps closed.

## Sound

A Three.js `AudioListener` sits on the camera. Sounds with `at` are `PositionalAudio` attached to their object; the others are plain `Audio`. Buffers load with the scene. Each play emits `sound:played { id, caption }`, even when muted. Mute sets the listener's master volume to 0. A hidden tab suspends the audio context.

## Contract additions and open points

- New event `sound:played { id, caption }`, so the ui can show captions. The contract has no event for this.
- Every `object:*` event's detail has `id`, the object the player acted on, so `on('object:accepted', 'lock', ...)` can filter: `object:accepted { id, item }`, `object:rejected { id, item, hint }`, `object:turned { id, value }`.
- The space emits `hint:shown { id, text }` for clues, locked objects and rejected objects. The ui shows hints from this event only, so a rejection isn't shown twice.
- The settings contract has no sound setting, so the space reads `settings.sound` and `ui:setting-changed` with `name: 'sound'`. The ui window needs to confirm the name.
- product.md says "no moving between scenes". This spec adds `loadScene(id)` as requested for Fire Drill, so the steering needs an update.

## Testing

`node:test` covers everything in `core/`, including what must not trigger: a tap never picks up, a hidden or held object can't be targeted, a lost hand keeps the held object, nothing happens after the game ends, and an object just outside `reach` isn't targeted. A test also runs the imports check over `vendor/three/` from a virtual page with the standard import map. Rendering, loading, sound and the CSP are tested by hand in `tests/fixtures/space-demo/`, a page with fake orientation, hand and events, and also with a headless Edge screenshot when one is available.
