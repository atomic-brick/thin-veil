# sdk/space

The virtual space. It renders the scenes an app describes in `scene.js`, moves the camera with the player's orientation and position, lets the player target and use objects, plays sounds with captions, and reports what happens as events. This is the only component that uses Three.js.

## Use

`sdk/index.js` creates the space and passes in the other components. Apps don't call it directly.

```js
import { createSpace } from './space/index.js';

const space = createSpace({ scene, events, settings, container, orientation, movement, hand });
startButton.addEventListener('click', () => space.start()); // in the tap, so sound can start
```

| Option | What it is |
|---|---|
| `scene` | What the app's `scene.js` exports as `scene`. Required. |
| `events` | The events bus, `{ on, off, emit }`. Required. |
| `settings` | The player's settings at the start: `reduceMotion`, `seated`, and `sound: false` to start muted. Changes arrive as `ui:setting-changed { name, value }`. |
| `container` | Where the canvas goes. Default `document.body`, where it fills the window. |
| `orientation` | `getRotation()`, a quaternion with −Z forward and +Y up. Without it, the camera looks ahead. |
| `movement` | `getPosition()`, `{ x, z }` in metres. Without it, the player stands at the center. |
| `hand` | `getState()`, `{ visible, pinch, point, wristTurn, size, drag }`. While `visible`, the hand point targets instead of the screen center, and a held object is drawn at it. `wristTurn` drives a twist, `size` and `point.y` a pull, and `drag` (`{ dx, dy }` in px, from touch or mouse) a twist or pull without the camera. |
| `showMessage` | `(text) => void`, where to say that effects were turned down for speed. At most once. |

The returned object has:

- `start(sceneId?)`: checks the scene and rejects with every problem, then shows the first scene, or the one named. `stop()` frees everything.
- `loadScene(id)`: builds another scene completely, then swaps it in with fresh object states, and emits `scene:loaded { id }`. A failed load keeps the current scene.
- Actions for `main.js`: `show(id)`, `hide(id)`, `open(id)`, `setText(id, text)`, `playSound(id)`, `stopSound(id)`, `setLight(id, { intensity, flicker })` and `endGame('win' | 'lose')`. A wrong id throws an error that names the action, the id and the scene.
- Getters: `getSceneId()`, `getTarget()`, `getHeld()` and `getBounds()`, the walking area `{ minX, maxX, minZ, maxZ }` that steps takes as `bounds.area`.
- `getDragKindAt({ x, y })`: what a press at that point on the view, from 0 to 1 across and down, would do: `'twist'` or `'pull'` for the object under it, or `null`. The pointer hand uses it to drag the object, and orientation uses it so the press doesn't also look around.
- `addActor(look)`: puts a figure in the space that isn't an object, such as the watcher addon's ghost. See [Actors](#actors).

`validateScene(scene, { fileExists, addonNames })` and `formatProblems(problems)` are exported too, for the scene check.

## The scene format

The full format, with every field and default, is in the JSDoc types at the top of [core/scene-format.js](core/scene-format.js). A short example:

```js
/** @type {import('../../sdk/space/core/scene-format.js').SceneFile} */
export const scene = {
  title: 'Fire Drill',
  walking: true,
  scenes: [{
    id: 'kitchen-fire',
    title: 'Kitchen fire',
    room: { size: [4, 2.6, 4], wallColor: '#d9d4ca' },
    objects: [
      { id: 'extinguisher', model: 'assets/extinguisher.glb', position: [1.2, 0, -1], abilities: { pickUp: true } },
      { id: 'pan-fire', model: 'assets/pan-fire.glb', position: [-1, 0.9, -1.4],
        abilities: { use: { items: ['extinguisher'], seconds: 4, sweep: true, wrongHint: 'Use the extinguisher, and sweep.' } } },
      { id: 'exit-sign', position: [0, 2.1, 1.9], size: [0.4, 0.2, 0.1], abilities: { clue: { text: 'Exit this way.' } } },
    ],
    sounds: [{ id: 'alarm', file: 'assets/alarm.mp3', caption: 'Fire alarm ringing', loop: true, autoplay: true }],
  }],
};
```

Metres and degrees. The origin is the spot where the player calibrates, on the floor, with −Z ahead. Paths start with `assets/` and are relative to the app folder. An object with neither a `model` nor a `shape` is a hotspot: an invisible box of `size` with a small marker.

Sounds are `.mp3`, `.wav` or `.ogg` files in `assets/`, each with a `caption`. The browser decodes them from their content, so a small synthesised `.wav` works like an `.mp3`. Safari can't play `.ogg`, so prefer `.mp3` or `.wav` where iPhones matter. Keep an eye on size: a `.wav` is much bigger than the same sound as an `.mp3`, so use it for short sounds, at a low sample rate and in mono.

### Shapes instead of models

An object, or a piece of furniture in a plain room, can be a built-in shape instead of a `.glb`, so an app works before it has any model files:

```js
room: {
  size: [4, 2.6, 4],
  furniture: [
    { shape: 'box', size: [1.2, 0.75, 0.7], position: [0, 0.375, -1.4], color: '#6b4f36' }, // a table
    { shape: 'plane', size: [1.6, 0, 1.1], position: [0, 0.005, 0], color: '#7a2f2f' },    // a rug
  ],
},
objects: [
  { id: 'ball', shape: 'sphere', size: [0.14, 0.14, 0.14], position: [0, 0.82, -1.4], color: '#2f6fd6', abilities: { pickUp: true } },
  { id: 'lever', shape: 'box', size: [0.3, 0.05, 0.04], position: [-1, 1.5, -1.96], abilities: { turn: { steps: 4 } } },
],
```

- The shapes are `box`, `cylinder`, `sphere` and `plane`. `size` is `[x, y, z]` in metres. A cylinder stands along y, and a cylinder or sphere with unequal sizes is stretched.
- A plane has exactly one size of 0, across its flat side: `[1.6, 0, 1.1]` lies flat, `[0.6, 0.4, 0]` faces ahead, and `[0, 0.5, 0.4]` faces sideways. It shows from both sides.
- A shape is centered on its `position`, like a hotspot, so a table 0.75 m tall has a y of 0.375. It also turns and swings about its center. For a door on a hinge, use a model with its origin at the hinge, or slide it open with `open: { slide }`.
- `color` is optional, `'#rrggbb'`, and grey by default. `scale` is for models only: a shape's `size` sets its dimensions.
- Shape objects work like model objects with every ability, targeting, the held view, `show` and `hide`, and sounds. Furniture is part of the room and can't be targeted. To make a piece of furniture do something, make it an object, with an id.

## Atmosphere, lights, materials, glow and particles

Each of these is a field on a scene in `scene.js`, checked by `validateScene`. The candlelit scene in [the space demo](../../tests/fixtures/space-demo/scene.js) uses all of them.

```js
{
  id: 'cellar', title: 'The cellar',
  room: {
    size: [4, 2.6, 4],
    materials: { walls: { texture: 'brick' }, floor: { texture: 'floorboards', repeat: [2, 2] } },
    furniture: [{ shape: 'box', size: [1.2, 0.75, 0.7], position: [0, 0.375, -1.4], material: { texture: 'wood' } }],
  },
  atmosphere: { fog: { color: '#0a0a10', density: 0.12 }, ambient: { color: '#2a3350', intensity: 0.35 }, vignette: 0.5, grain: true },
  lights: [{ type: 'point', position: [0, 1.2, -1.4], color: '#ffb066', distance: 7, castShadow: true, flicker: { amount: 0.25, speed: 2 } }],
  particles: [{ kind: 'dust', area: { min: [-1.9, 0.2, -1.9], max: [1.9, 2.4, 1.9] }, count: 120 }],
  objects: [{ id: 'candle', shape: 'cylinder', size: [0.05, 0.22, 0.05], position: [0, 0.86, -1.4], glow: { color: '#ffb347', size: 0.6 } }],
}
```

**`atmosphere`**

- `fog: { color, density }`: distant surfaces fade into the color. Density runs from 0 to 1: 0.05 is a light haze and 0.3 is thick. Set `background` to a similar color.
- `ambient: { color, intensity }`: the soft light from all sides. It replaces the light `lighting.ambient` makes.
- `vignette` (0 to 1) and `grain` (true or false): a dark edge and a faint film grain, as a CSS overlay above the canvas. The grain is off with reduce motion.

**`lights`**

- `{ type: 'point' | 'spot', position, color, intensity, distance, castShadow, flicker, target }`. `distance` is how far the light reaches, with 0 or no value meaning no limit. A spot light points straight down unless it has a `target`.
- `flicker: { amount, speed }`: the light dims by up to `amount` (0 to 0.4) with smooth noise, so it's never off. `speed` is at most 3 new levels a second, so nothing flashes. With reduce motion the light is steady.
- `id`: a kebab-case name, unique in the scene, such as `'candle'`. `setLight(id, options)` finds the light by it.
- **`setLight(id, { intensity, flicker })`** (an action, like `show`) changes a light while the app runs. `intensity` is a multiple of the light's own, from 0 (out) to 2: `0.4` is 40 percent. `flicker` is `{ amount, speed }` (amount up to 0.4, speed up to 3 new levels a second) in place of the light's own flicker, or `false` for steady. Leave a field out to leave it as scene.js says, and `{}` puts the light back. A wrong id throws an error that lists the lights that have one. With reduce motion the light is steady at the set brightness. It is in `sdk/index.js` as `setLight`, and in `main.js`'s rule helpers. The pure checks are in `core/light-control.js`.
- `follow: 'object-id'` (with an optional `offset: [x, y, z]`, in metres) makes the light follow an object in the same scene, such as a fire's light. It sits at the object's position plus the offset, so it needs no `position`. It is off while the object is hidden, and its intensity is multiplied by `1 - progress` as `object:used` reports the object's progress, never below 0, so it is dark when the object is done. The flicker still applies on top. `validateScene` checks that the id is an object in that scene, and that `offset` goes with `follow`. The candlelit scene in the demo has one that follows the flame. A light that is off stays in the scene at intensity 0, so Three.js doesn't rebuild its materials. The light follows the object's position as written in `scene.js`, not an open or pull that moves it.
- Only one light in a scene may have `castShadow: true`.
- A scene with `lights` and no `lighting` doesn't get the default light, since its own lights are the point. Use `lighting` as well to keep one.

**Materials**

- `room.materials: { walls, floor, ceiling }` for a plain room, and `material` on a furniture shape or a shape object. They take `{ texture, color, roughness, metalness, emissive, emissiveIntensity, opacity, repeat }`. A model has its own materials, so `material` is for shapes.
- `texture` is one of `'wallpaper'` (a damask), `'wood'`, `'floorboards'`, `'plaster'`, `'tiles'`, `'metal'`, `'brick'` and `'fabric'`, a path such as `'assets/stone.jpg'` (`.jpg` or `.webp`), or a **text texture**, below. The presets are drawn on a canvas of at most 512 px by seeded code, so they look the same on every device. Each is drawn once and shared by every surface and scene. An image that doesn't load fails with an error that names the file, what uses it and the scene.
- `color` tints the texture. With no texture, it's the surface's color, and it replaces `color` on a shape and `wallColor` and `floorColor` on a room.
- `repeat` is how many times the texture tiles across the surface, a number or `[across, down]`. Room surfaces default to one tile a metre, shapes to 1.

**Text textures.** A sign without an image file: `texture: { text, background, color, aspect }`.

```js
{ shape: 'box', size: [0.03, 0.22, 0.44], position: [2.485, 1.3, 0.1], material: { texture: { text: 'WET CHEMICAL', background: '#f9a825', color: '#212121', aspect: 2 } } }
```

- It draws `text` in bold, centered, in `color` (default near-black) on `background` (default white), with a thin frame, on a canvas at most 512 pixels wide and tall. `text` is up to 32 characters. Text with a space in it goes on two lines when that makes it clearly bigger, such as "WET" over "CHEMICAL".
- `aspect` is the picture's width divided by its height (0.5 to 8, default 2). Match it to the surface, so the text isn't stretched: a sign 0.44 m wide and 0.22 m tall is 2, and a banner 0.46 m by 0.1 m is 4.6.
- It is drawn on every face of a box, so put it on a thin plate against a wall, or on a plane. Each sign is drawn once and shared by every surface and scene that uses the same text, background, color and aspect. Everything else in a material still works with it: `color` tints it, and `emissive` makes it glow.

**`glow: { color, size }`** on any object or furniture item adds a soft additive halo of that color, `size` metres wide (default 0.4), at the item's center. The halo isn't part of the item for targeting, and it hides when the object is hidden or held.

**`particles`**

- `{ kind: 'dust' | 'embers' | 'smoke' | 'spray' | 'flame', area: { min, max } | at: 'object-id', count, color, rate }`. A `flame` is different, see below. Use `area` for a box in the room, or `at` to start from an object. `count` is at most 300. `rate` is new particles a second.
- They drift slowly. With reduce motion a few of them stay still.
- `whileUsed: true` with `at`: emits only while `object:used` events for that object keep arriving, and the particles fade out when they stop. The id is the object being used, such as the fire, not the item held.

**Flames.** `{ kind: 'flame', at: 'object-id', size, count, color, offset }` stands a fire on an object, so it doesn't look like a solid shape.

```js
particles: [{ kind: 'flame', at: 'bin-fire-base', size: 0.7, count: 8, offset: [0, 0.05, 0] }]
```

- It draws `count` flame tongues (default 6, at most 24) as camera-facing sprites with a flame picture drawn on a canvas: a teardrop with a white-yellow core, then orange, then a red edge that fades to transparent. They are added together, so overlapping tongues glow brighter, and they write no depth, so they don't cut holes in each other.
- Each tongue rises from the object's position (plus `offset`), sways, stretches and fades on its own random cycle of 0.5 to 1.2 seconds. Every cycle leans, climbs and stretches differently, so the fire flickers and never repeats. The randomness is a hash of the tongue and the cycle, so a test sees what a phone sees.
- `size` is how tall the tallest tongue is, in metres (0.05 to 3, default 0.5). `color` tints the flame, which is yellow, orange and red without it. `offset` moves the flame off the object, such as away from a wall.
- It shrinks and dies as the object's use progress (`object:used`) goes from 0 to 1, like a light that follows the object, and it is out while the object is hidden or held. To put a fire out in one step instead, hide the object.
- A flame has no `rate`, `whileUsed` or `area`. With reduce motion it is a gentle steady glow of 3 tongues, and a slow device halves the tongues.
- An emitter of another kind can't have `size` or `offset`.

**Speed.** The pixel ratio is capped at 2. If the frame rate stays under 30 fps for 3 seconds, the space turns shadows off and halves the particles for the rest of the session, and says so once through the `showMessage` option, which `sdk/index.js` connects to `ui.showMessage`. If a scene has no shadows or particles, nothing is turned down and nothing is said.

## What the player can do

| Gesture | Effect |
|---|---|
| Tap | Opens a closed object, or shows its hint if it's locked. Otherwise turns it one step, or shows its clue. A tap never picks anything up. |
| Hold | Picks the object up, putting back anything already held. Holding an object, it offers it to a target that takes it, and starts using it on a target with `use`. |
| Use | Turns the target, or offers the held object. |
| Let go | Offers the held object to the target, or puts it back in its place. |

### Twist and pull

A hold on an object that turns (`turn`, and not `pickUp`) starts a **twist**. A hold on an object with `pull` starts a **pull**. The object then follows the hand live until the player lets go.

| | Camera hand | Touch and mouse |
|---|---|---|
| Twist | Pinch and keep it, and turn the wrist. The object turns by the same angle, one to one, and clockwise on screen is the same way as a tap. | Press on the object and drag sideways. A drag on the object doesn't look around. |
| On release, hand lost or pointer lifted | It snaps to the nearest step and emits `object:turned { id, value }` once for each step passed, in order. Less than half a step turns it back and emits nothing. Turning the other way steps backwards, and `value` wraps from 0 to `steps − 1`. | The same. |
| Pull | Pinch and keep it, and move the hand toward the body: it grows 35 percent in the camera image, or its point moves down 20 percent of the screen. | Press on the object and drag down 120 px. |
| Complete | `object:pulled { id }` the moment the threshold is passed, even while still holding. An object that has `open` too opens (`object:opened` follows). | The same. |
| Let go early | The object springs back, and nothing is emitted. It can be pulled again. | The same. |

`pull: { distance, hint }`: `distance` in metres (above 0 up to 2, default 0.3) is how far an object with no `open` moves toward the player while pulled. With `open`, the pull is what opens it, following the open pose, and `distance` isn't used. A tap on a pullable object shows `hint`, with `kind: 'pull'`. A locked object (`open: { locked: true }`) shows its locked hint, and can't be pulled until `open(id)` unlocks it. `pull` can't go with `pickUp` or `turn`, which `validateScene` reports. A tap on a turner still turns it one step.

### The label and the held object

- A label near the aiming ring names the target and its gesture, built from its abilities: "Music box: pinch and twist", "Key: pinch and hold to pick up", "Drawer: pinch and pull toward you". The name is the id with its hyphens turned into spaces. With touch or mouse the label uses their words, such as "tap to open". A locked object that takes an item says what it needs, such as "Study door: locked, needs the brass key". Holding something a target takes or uses changes the label to "pinch to give the key". It is a text hint, hidden from screen readers.
- While the camera sees the hand, a held object is drawn at the hand point, smoothed with a 90 ms time constant. Without the camera hand it stays at the lower right.

Holding an object and a hold in progress are separate. A hold starts with `hand:held` and ends at `hand:released`, `hand:lost`, `hand:tapped`, a lifted pointer, or a relaxed pinch. The object stays held until `hand:released`. So a touch player presses on the extinguisher, lets go of the screen, then presses and holds on the fire. While a hold is in progress at a target with `use`, holding one of its `items`, progress grows over `seconds`. With `sweep`, the wrist must also turn while the camera sees the hand.

Only targets with something left to do can be targeted. With reduce motion on, doors and dials jump instead of moving, and hotspot markers don't pulse.

## Events

| Event | Detail |
|---|---|
| `scene:loaded` | `{ id }` |
| `object:picked` | `{ id }` |
| `object:accepted` | `{ id, item }`: `id` took `item`, which is used up |
| `object:rejected` | `{ id, item, hint }` |
| `object:opened` | `{ id }` |
| `object:turned` | `{ id, value }`: from 0 to `steps − 1`, then 0 again. A tap sends one, and a twist sends one for each step passed |
| `object:pulled` | `{ id }` |
| `object:used` | `{ id, item, progress }`: at most 10 a second |
| `object:completed` | `{ id, item }`: progress reached 1 |
| `hint:shown` | `{ id, text, kind }`: `kind` is `clue`, `locked`, `rejected` or `pull` |
| `sound:played` | `{ id, caption, loop }`, even with sound off |
| `sound:stopped` | `{ id }`, when a loop stops |
| `game:ended` | `{ result }`, from `endGame()` |

The space listens to `hand:tapped`, `hand:held` (a touch hold that begins a drag has `drag: true` and the `point` of the press), `hand:used`, `hand:released`, `hand:lost`, `game:ended` (gestures stop until the next scene) and `ui:setting-changed`.

## Actors

An actor is a figure in the space that isn't an object of the scene: it can't be targeted, held or used, and it isn't in `scene.js`. Addons use it, so they don't need Three.js.

```js
const actor = await space.addActor({ parts }); // or { model: 'assets/ghost.glb' }
actor.setPose({ position: [x, y, z], yaw, opacity, tilt }); // yaw in radians about +y, 0 faces +z; opacity 0 to 1; tilt (optional) a lean in radians about the figure's own front-to-back axis
actor.remove();
```

- `parts` are built-in shapes, `{ shape, size, color, position, rotation }`. Each part's `position` is its center in metres from the figure's feet, with +z the figure's front, and `rotation` is in degrees. A `model` is a `.glb` in the app's `assets/` folder, with its front at +z and its origin at its feet. A model that doesn't load fails with an error that names the file.
- A **photo** is a cut-out image on a plane: `{ image: 'assets/ghost.png', height: 1.65 }`. `image` is a `.png` or `.webp` in the app's `assets/` folder (a PNG can have a see-through background), and `height` is in metres, up to 10. The plane is as wide as the image's proportions say, stands on the floor with its feet at the figure's position, and has no thickness. It can have `tint` (`'#rrggbb'`, multiplied with the photo's colors), `unlit` (default `true`: the scene's lights don't change it, but the fog does), `alphaTest` (default 0.5: a pixel less than that there is cut, so the edge is clean) and `billboard` (default `true`: it turns about the vertical axis to face the camera each time it's drawn, so it's never seen edge-on, whatever the pose's `yaw`; with `false`, the `yaw` turns it). A photo is one of `parts`, `model` or `image`, never two.
- Any look can have an `id`, a kebab-case name such as `'watcher'`. A **3D sound**: a sound in `scene.js` with `at: 'watcher'` (or another actor's id) comes from that figure's voice, a point at its head (1.4 m up), and follows it as `setPose` moves it. It is a Three.js `PositionalAudio`, so it is panned in 3D with the HRTF panner, relative to the camera, and it gets quieter with distance. `validateScene` allows `at: 'watcher'` when the scene has the watcher addon. The figure must be added before the scene starts, which the addons do.
- Any look can have `overlay: true`: the figure is drawn after everything else, with no depth test, so a wall doesn't hide it. It is for a reflection in a mirror, which sits behind the wall's plane.
- Each figure has its own materials, so fading one doesn't fade the scene's shapes. Below full opacity it doesn't write depth, and at 0 it's hidden. A photo's alpha cut scales with the opacity, so a half see-through photo keeps its edge instead of vanishing.
- Actors stay when `loadScene()` swaps scenes, and `stop()` removes them. They can be added before `start()`, so addons can add theirs first. They're lit by the lights of the scene that's showing.

## Endings

`endings` in `scene.js`, for the whole app and for each scene, sets the words on the end screen and a pause before it. See [core/scene-format.js](core/scene-format.js) and `sdk/ui/README.md`.

```js
endings: { win: { title: 'You got out', text: 'The door swings open.' }, timeout: { title: 'Out of time' }, delaySeconds: 3 },
```

## A real room as the room

The room can be a `.glb` made with a phone scanning app, so the player sees their own room around them.

1. **Scan.** Use an app that exports a textured mesh, such as Scaniverse or Polycam. Export a mesh as `.glb`, not a Gaussian splat or a point cloud. If the app exports `.gltf`, convert it with `gltf-transform copy room.gltf room.glb`. Crop the scan to the room if the app can.
2. **Shrink.** Scans are large, and an app's models, textures and sounds should stay around 10 MB in total. Install the [glTF Transform](https://gltf-transform.dev/cli) command line tool (`npm install --global @gltf-transform/cli`; it's a tool on your computer, not a project dependency), then:

   ```
   gltf-transform inspect room.glb
   gltf-transform weld room.glb step-1.glb
   gltf-transform simplify step-1.glb step-2.glb --ratio 0.25 --error 0.01
   gltf-transform resize step-2.glb step-3.glb --width 1024 --height 1024
   gltf-transform jpeg step-3.glb step-4.glb --quality 80
   gltf-transform center step-4.glb my-room.glb --pivot below
   ```

   `inspect` shows the triangle count, texture sizes and file size. Aim for 5 MB or less, and run `simplify` again with a smaller `--ratio` if needed. `center --pivot below` puts the middle of the scan on the origin, with its lowest point at y = 0, which is usually the floor. Skip `optimize`, `draco`, `meshopt`, `etc1s` and `uastc`: `optimize` compresses with meshopt by default, and the SDK has no decoders for Draco, meshopt or KTX2.
3. **Place it.** Copy `my-room.glb` into the app's `assets/` folder, and in `scene.js`:

   ```js
   room: { model: 'assets/my-room.glb', bounds: [3.2, 2.8], rotation: [0, 90, 0], position: [0.3, 0, -0.2] },
   ```

   - `rotation`: turn the scan so the wall you face when you calibrate is ahead (−Z). Try 0, 90, 180 and −90 about y first, then fine-tune. Positive turns it to the left.
   - `position`: the scan's middle is now at the origin. If you'll calibrate somewhere else, move the model by the opposite of that offset. If the scan's floor ended up above y = 0, because of noise below it, lower it, for example with a y of −0.05.
   - `bounds`: the free floor you can walk on, `[width, depth]` in metres, centered on the calibration spot. Measure it in the real room. The camera stays 0.3 m inside it.
4. **Check it.** Open the app on the computer and look around, then on the phone in the room itself, after calibrating in the same spot.

A scan shows your room to everyone who opens the app, because the site is public. Clear away anything personal before you scan, and only publish scans you're happy to share. The demo's "A scanned room" scene uses `room-scan.glb`, a small stand-in made of boxes.

## Files

- `index.js`: the public API.
- `core/`: pure logic, tested in Node: `actor-look.js` (what an actor's look may be, a photo's size and the yaw that faces a point), `scene-format.js` (types, defaults, `validateScene`), `abilities.js` (the ability state machine, holds and use progress), `manipulation.js` (twist and pull), `label.js` (the aiming label's words), `held.js` (where the held object is drawn), `shapes.js` (the built-in shapes and their sizes), `targeting.js`, `room.js`, `motion.js` and `math.js`. For the atmosphere: `atmosphere-format.js` (the checks for atmosphere, lights, particles, materials and glow), `materials.js` (the presets and defaults), `flicker.js` (flicker and the seeded generator), `follow.js` (how bright and where a light that follows an object is), `flame.js` (the flame tongues' cycles and the flame picture), `particles.js` (the simulation) and `quality.js` (the frame-rate monitor).
- `web/`: browser code: `space.js` (`createSpace`), `build.js` (rooms, furniture, lights, models and shapes, and freeing them), `actor.js` (figures for addons), `overlay.js` (reticle, outline, the held object), `label.js` (the label on the screen) and `sound.js`. For the atmosphere: `materials.js` and `texture-paint.js` (the material library, and the drawn presets and text textures), `lights.js`, `glow.js`, `particles.js`, `atmosphere.js` (fog, vignette and grain) and `flames.js` (the flame sprites), `scene-effects.js` (builds and updates a scene's lights, glow, particles and flames).

## Testing

`npm test` runs `tests/space-*.test.mjs`, which cover `core/`, the vendored Three.js files and the demo page. [tests/fixtures/space-demo/](../../tests/fixtures/space-demo/) is a test page with fake orientation, movement, hand and events. `node tests/fixtures/space-demo/headless.mjs` runs its scripted check in a headless Edge or Chrome: targeting, every ability, Squeeze and Sweep, the actions, scene loading and sound events, and the candlelit scene with the atmosphere overlay, the grain and reduce motion, and the spray's use.
