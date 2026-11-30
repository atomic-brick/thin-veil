# Space: design

## Files

```
sdk/space/
├── index.js              public API: createSpace, validateScene, formatProblems
├── core/                 pure, tested in Node
│   ├── scene-format.js   JSDoc typedefs of the scene format, defaults, validateScene()
│   ├── abilities.js      ability state machine: gestures, holds, use progress and actions in; events and effects out
│   ├── targeting.js      ray through a screen point, ray against boxes, nearest target
│   ├── room.js           walking area, clamping, eye height
│   ├── motion.js         animation timing for open, turn and the marker pulse
│   └── math.js           vector and quaternion helpers (candidates for sdk/shared/math.js)
└── web/                  browser code, thin
    ├── space.js          createSpace: renderer, frame loop, camera, gestures, actions, events
    ├── build.js          builds and frees a scene: room, background, lights, objects, markers
    ├── overlay.js        reticle, target outline and the held object's view
    └── sound.js          sounds, positional audio, mute, captions
```

The code passes 300 lines, so the component uses `core/` and `web/` from the start, as structure.md says. `index.js` is the only file other components import.

## createSpace(options)

Options: `scene` (what `scene.js` exports), `events`, `settings`, `container` (default `document.body`), and optional `orientation`, `movement` and `hand`. It returns `start(sceneId?)`, `stop()`, `loadScene(id)`, the actions `show`, `hide`, `open`, `setText`, `playSound`, `stopSound` and `endGame`, and the getters `getSceneId()`, `getTarget()`, `getHeld()` and `getBounds()`.

`start()` first unlocks audio (so it works inside the Start tap), then validates the scene and rejects with every problem, then creates the WebGL renderer and loads the first scene. Each frame:

1. Camera rotation from `orientation.getRotation()`, which already uses Three.js's convention (−Z forward, +Y up). Position from `movement.getPosition()`, kept 0.3 m inside the walking area, at eye height. Settings are read live, since the ui updates the settings object in place.
2. Ray through `hand.getState().point` when the hand is visible, otherwise through the screen center. `pickTarget` returns the nearest targetable box. A change updates the outline and the reticle.
3. `updateUse` grows use progress while a hold is in progress, with the frame time.
4. Open and turn animations advance with `motion.js`. Then render the scene, clear the depth buffer, and render the overlay (reticle and held object), so the held object never disappears into a wall.

## Scene format

```js
/** @type {import('../../sdk/space/core/scene-format.js').SceneFile} */
export const scene = {
  title: 'Fire Drill', walking: true,               // also notice, calmMode, addons
  scenes: [{
    id: 'kitchen', title: 'Kitchen fire',
    room: { model: 'assets/kitchen.glb', bounds: [3.6, 3], rotation: [0, 90, 0] },  // or { size: [4, 2.6, 4] }
    background: '#101018',                           // or 'assets/sky.jpg'
    lighting: { ambient: 0.6, lights: [{ type: 'point', position: [0, 2.4, 0], intensity: 3 }] },
    reach: 2,
    objects: [
      { id: 'extinguisher', model: 'assets/extinguisher.glb', position: [1.2, 0, -1], abilities: { pickUp: true } },
      { id: 'fire', model: 'assets/fire.glb', position: [-1, 0.9, -1.4],
        abilities: { use: { items: ['extinguisher'], seconds: 4, sweep: true, wrongHint: 'Use the extinguisher.' } } },
      { id: 'exit-sign', position: [0, 2.1, 1.9], size: [0.4, 0.2, 0.1], abilities: { clue: { text: 'Exit this way.' } } },
    ],
    sounds: [{ id: 'alarm', file: 'assets/alarm.mp3', caption: 'Fire alarm ringing', loop: true, autoplay: true }],
  }],
};
```

Units are metres and degrees. The origin is the spot where the player calibrates, on the floor, with −Z ahead. Paths are relative to the app folder and start with `assets/`. `validateScene(scene, { fileExists, addonNames })` walks this shape with a table of known fields per level, suggests the closest name for a typo such as `positon`, and returns `{ where, message }` problems, such as `where: 'scene "kitchen", object "fire", abilities.use.items[0]'`.

## Abilities, holds and use

`abilities.js` keeps each object's state (`visible`, `open`, `locked`, `turns`, `text`, `progress`, `done`, `accepted`), the held object and the hold. `handleGesture(state, gesture, targetId, input)` and `applyAction(state, action, id, value)` return `{ events, effects }`. The browser code emits the events and plays the effects (`pick`, `return`, `consume`, `open`, `turn`, `show`, `hide`).

Holding an object and a hold in progress are separate. `hand:held` starts a hold and can pick an object up. The object stays held after the hold ends, until `hand:released` lets go, it's accepted, or another object is picked up in its place. A hold ends at `hand:released`, `hand:lost`, `hand:tapped`, a lifted pointer, or when the reported pinch falls from above 0.6 to below 0.4. The pinch rule only applies once the pinch has been seen above 0.6, so a hand component that reports no pinch for touch still works. So the camera player pinches to pick up the extinguisher and keeps pinching at the fire, and the touch player presses on the extinguisher, lets go of the screen, then presses and holds on the fire.

`updateUse(state, { now, targetId, hand })` runs each frame. While a hold is in progress, the held object is in the target's `use.items` and the use isn't complete, progress grows by `dt / seconds`. With `sweep`, while the camera sees the hand, it grows only if `wristTurn` moved at least 0.05 rad within the last 400 ms. That allows for detection at about 15 per second and ignores jitter. `object:used` goes out at most every 100 ms, and `object:completed` once, at 1. Frames longer than 0.1 s count as 0.1 s, so a tab switch can't complete a use.

Every hint carries its `kind`: `clue`, `locked` or `rejected`.

## Targeting and feedback

Each targetable object has a world-space box, from its model's bounds or its `size`, grown to at least 0.2 m on each side. `pickTarget` uses the slab test and keeps the nearest hit within `reach`. Objects with nothing left to do aren't targetable, and don't block targeting. The reticle is a ring fixed in front of the camera in the overlay. On a target it becomes a filled amber dot inside a larger ring. The target gets a box outline. Hotspot markers pulse once every 2 seconds, or not at all with `reduceMotion`. A held object moves to the lower right of the view, scaled to about 12 cm, and goes back to its place when let go.

## Rooms and scans

A plain room is a box of `MeshStandardMaterial` faces seen from inside. A room model is loaded like any object, with no abilities. Its `bounds` are the walking area's width and depth, centered on the origin. `getBounds()` returns that area as `{ minX, maxX, minZ, maxZ }`, which steps takes as `bounds.area`. The README guide covers cropping the scan, exporting a mesh as .glb (not a Gaussian splat), shrinking it with `gltf-transform` (`weld`, `simplify`, `resize`, `jpeg`, `center --pivot below`), and finding `rotation` and `bounds`.

## Loading, scenes and freeing memory

`GLTFLoader` loads each model file once per scene, and `SkeletonUtils.clone` makes the copies. A new scene is built completely before it replaces the old one, so a failed load keeps the current scene. The old scene's geometries, materials and textures are then disposed, and image bitmaps closed. A new scene also resets the ended game, so Fire Drill can run the next scenario.

## Sound

A Three.js `AudioListener` sits on the camera. Sounds with `at` are `PositionalAudio` attached to their object; the others are plain `Audio`. Buffers load with the scene. Each play emits `sound:played { id, caption, loop }`, even when muted, and stopping a loop emits `sound:stopped { id }`. Mute sets the listener's master volume to 0. A hidden tab suspends the audio context.

## Contract additions and conflicts

- New events: `sound:played { id, caption, loop }`, `sound:stopped { id }`, `object:used { id, item, progress }` and `object:completed { id, item }`.
- Every `object:*` event's `id` is the object the player acted on: `object:accepted { id, item }`, `object:rejected { id, item, hint }`, `object:turned { id, value }`.
- `hint:shown { id, text, kind }` comes from the space for clues, locked objects and rejections. The events-ui spec currently has the ui emit `hint:shown` itself (4.9), show hints from `object:rejected`, and count every `hint:shown` as a hint. It needs to show hints from `hint:shown` only, and count `kind: 'rejected'` as a mistake rather than a hint. This goes in the integration notes.
- The sound setting is `sound`. The events-ui settings list doesn't have it yet.
- product.md says "no moving between scenes". This spec adds `loadScene(id)` as requested for Fire Drill, so the steering needs an update.
- Steps takes `bounds` once, at creation. Several scenes need a way to change the bounds, and to reset the position, at `scene:loaded`.

## Built-in shapes

`{ shape, size, color }` takes the place of `model` on an object or a furniture item. `core/shapes.js` lists the shapes and, for each, the scale and rotation that turn Three.js's unit geometry into the given size. The unit geometries are a 1 m box, a cylinder of radius 0.5 and height 1 along y, a sphere of radius 0.5, and a 1 m plane facing +z. A plane's 0 size picks its facing: `[x, y, 0]` faces z, `[x, 0, z]` lies flat, and `[0, y, z]` faces x. The pure function is tested. `build.js` makes one geometry per shape kind for each scene, and one `MeshStandardMaterial` per color, with planes drawn on both sides. A shape mesh goes inside the turner, exactly where a model's copy goes. So abilities, targeting (the mesh's world box), the held view and sound anchors treat it as a model. Like a hotspot, a shape is centered on its position, so it turns and swings about its center. A swinging door made of a shape turns about its middle; for a hinge, use a model with its origin at the hinge, or `open: { slide }`. Furniture is built into the room group, so it's drawn and freed with the room and never targeted.

## Testing

`node:test` covers everything in `core/`, including what must not trigger: a tap never picks up, a hidden or held object can't be targeted, a lost hand keeps the held object, a hold without the right item makes no progress, a still wrist makes no sweep progress, nothing happens after the game ends, and an object just outside `reach` isn't targeted. A test runs the imports, CSP and inline checks on the demo page and the vendored files. The demo page in `tests/fixtures/space-demo/` has fake orientation, movement, hand and events, generated box models, and a scripted run (`?auto`) that writes the events it sees into the page, so a headless browser can check the browser code. Rendering, sound and the CSP on phones are tested by hand.
