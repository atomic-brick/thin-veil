# sdk/addons/watcher

An optional addon: a character in the scene that watches the player, such as the escape room's ghost. When time runs out, it comes toward the player in a slow reveal, with no sound and no sudden movement.

An app switches it on in `scene.js`. Like every addon, it exports `start(sdk, settings)` and uses only the SDK's public API. It doesn't import Three.js: it asks the space for a figure with `sdk.space.addActor(look)`.

## Settings

```js
addons: {
  watcher: {
    position: [1.2, 0, -2.6],          // where her feet are, in metres from the calibration spot
    turnToPlayer: true,                 // slowly turn to face the player
    approach: { seconds: 2 },           // when time runs out; the default, or false for none
    parts: [                            // a pale woman in a grey dress, made of built-in shapes
      { shape: 'cylinder', size: [0.56, 0.95, 0.5], position: [0, 0.475, 0], color: '#6d6d72' },
      { shape: 'box', size: [0.34, 0.5, 0.22], position: [0, 1.2, 0], color: '#77777c' },
      { shape: 'sphere', size: [0.2, 0.25, 0.21], position: [0, 1.65, 0.01], color: '#ece8e1' },
    ],
  },
},
```

| Field | What it is |
|---|---|
| `position` | Required. `[x, y, z]` of the figure's feet. |
| `parts` | The figure, as built-in shapes: `{ shape, size, color, position, rotation }`, as for objects in the scene format. A part's `position` is its center, in metres from the figure's feet, and its front faces +z. |
| `model` | Or a `.glb` in the app's `assets/` folder, instead of `parts`. Its front faces +z, with its origin at its feet. |
| `turnToPlayer` | Default `false`. Turns toward the player along the shorter way round, at most 30° per second. |
| `approach` | Default `{ seconds: 2 }`. `false` turns it off. |
| `opacity` | Default `1`. How solid she is, above 0 up to 1. About `0.5` makes a ghost. The approach's fade still goes from 0 to this. |
| `glow` | `{ color, size }`: a soft halo around her, `size` its width in metres (default 1, up to 5). Only with `parts`. See [The look](#the-look). |
| `bob` | `{ height, speed }`: a slow float. `height` is the total travel in metres (up to 0.5), `speed` is cycles a second (up to 1, default 0.2). |
| `flickerWhenSeen` | Default `false`. Her opacity flickers while the player looks straight at her. See [The look](#the-look). |
| `stages` | `[{ at, position, calm? }]`: where she is as the time runs down. She is hidden until the first. See [Stages](#stages). |
| `places` | `{ name: [x, y, z] }`: named places for stages, such as `{ doorway: [0.9, 0, -1.6] }`. |
| `mirror` | `{ position, facing, size, stands? }`: a mirror that can show her reflection, and where a `'mirror'` stage stands her reflection. See [Stages](#stages). |
| `jerkyMotion` | Default `false`. When she walks in view, she moves in sudden small snaps, one every 0.3 to 0.8 s, with a slow head tilt, instead of gliding. See [Walking and jerky motion](#walking-and-jerky-motion). |
| `moveWhenUnseen` | Default `false`. She moves only while she is more than 50° off the player's look direction. In view she freezes, facing the player, and what she was doing waits. See [Moving when unseen](#moving-when-unseen). |
| `figure` | `{ image, height }`: a cut-out photo instead of shapes. `image` is a `.png` or `.webp` in the app's `assets/` folder, `height` is how tall she is in metres (up to 3). See [A photo figure](#a-photo-figure). |

`watcherProblems(settings)` lists every problem with where it is and how to fix it, and `start` rejects with all of them. A full figure is in `tests/fixtures/watcher-demo/woman.js`. One of `parts`, `model` or `figure` is needed. `parts` and `model` can't go together, and neither can `figure` and `model`.

## What it does

- **Watching:** it stands at `position`, facing the calibration spot. With `turnToPlayer`, it turns toward the player's position at most 30° per second. Frames longer than 0.1 s count as 0.1 s, so it never jumps after a tab switch.
- **The approach:** at `game:ended { result: 'timeout' }`, it glides from where it is to 0.8 m from the player, over `approach.seconds`. The glide starts and stops at speed 0, and the figure keeps turning to face the player, still at most 30° per second. If it's already closer than 0.8 m, it stays and turns. When it arrives, it emits `watcher:approached { arrived: true }`, once, so the app can show the end screen after the reveal.
- **Nothing else ends it:** a win or a loss, a second timeout, or an approach that's already done changes nothing. `scene:loaded` puts it back in its place, fully visible, ready to approach again.
- **No sound:** it never plays a sound, so there's nothing to caption.

## The look

- **Glow:** an actor has one opacity and no glow of its own, so the halo is three nested translucent ellipsoids around the figure, the outer ones dimmer. On a dark scene they read as a soft glow with stepped edges. They fade with the figure.
- **Bob:** her height changes by `(height / 2) × sin(2π × speed × t)`. Only the pose changes, never the position the approach starts from.
- **Flicker when seen:** while the angle between the player's view and her chest is under 12°, her opacity dips by up to 60 percent of itself. It is smooth noise with a new level 2.5 times a second, so it never flashes more than 3 times a second. It eases in and out over about a third of a second. It needs the view: pass `orientation` to `start(sdk, settings)`, or call `watcher.setOrientation(orientation)` afterwards, where `orientation.getRotation()` has −Z forward and +Y up. Without a view she doesn't flicker.

## Moving when unseen

With `moveWhenUnseen: true`, she moves only while she is out of the player's view: more than 50° off the look direction, measured to her chest from the player's eyes (`VIEW_ANGLE` in `core/view.js`). While she is in view, she freezes and faces the player at once. The approach when time runs out waits too: its clock only runs while she is unseen, so the glide takes `approach.seconds` of unseen time, and `watcher:approached` comes after that. Stages and walks wait for her to be unseen in the same way (see below).

- **The view.** The addon needs where the player looks. Pass `orientation` to `start(sdk, settings)`, or call `watcher.setOrientation(orientation)` (see [The look](#the-look)). `orientation.getRotation()` is a quaternion with −Z forward and +Y up. With no view, she counts as out of view, so she moves.
- `core/view.js` has the pure helpers: `forwardOf(rotation)`, `groundForward(rotation)`, `viewAngle(rotation, eye, point)` and `isInView(angle)`. `watcherFrame` takes `rotation` (or a precomputed `gaze` angle) and returns `inView`.

## The mirror

```js
mirror: { position: [-1.99, 1, 0.55], facing: [1, 0], size: [0.49, 0.74], stands: [1.4, 0, 1.5] },
```

`position` is the middle of the glass, `facing` is the way it faces along the floor (`[x, z]`), `size` is the glass's width and height in metres, and `stands` is where her reflection stands when she is only in the mirror (default her `position`). It is not a real reflection. The addon adds a **second figure** with the same look, and `overlay: true` so the space draws it over everything, without a depth test, since the wall would otherwise hide it behind the mirror.

- **Where.** The second figure is at the image of her across the mirror's plane: as far behind the glass as she is in front, at the same height, turned to look at the player. It moves, floats and tilts with her.
- **When.** It shows only while the line from the player's eyes to it crosses the glass, a little inside its edges (90 percent), at her legs, waist or chest. So it appears when the player looks at the mirror from where the real reflection would be, and not otherwise. The player must be in front of the glass.
- **How solid.** 85 percent of her opacity, since a mirror shows a little less. Only in the mirror, she doesn't flicker.
- **Before she is in the room.** A stage with `position: 'mirror'` takes her out of the room and leaves only the reflection, at `stands`. Before the first stage, she is nowhere, so there is no reflection.
- `core/mirror.js` has the pure parts: `mirrorProblems`, `normalizeMirror`, `reflectPoint`, `seenInGlass` and `yawFrom`. `watcherFrame` returns `reflection: { position, yaw, opacity }`, or `null`.

## Stages

```js
watcher: {
  position: [1.4, 0, 1.5],            // her corner
  moveWhenUnseen: true,
  mirror: { position: [-1.99, 1, 0.55], facing: [1, 0], size: [0.49, 0.74] },
  places: { doorway: [0.9, 0, -1.6] },
  stages: [
    { at: 240, position: 'mirror' },                      // 4:00 left: only in the mirror
    { at: 180, position: 'corner' },                      // 3:00: in her corner
    { at: 90, position: [1.1, 0, 1], calm: false },       // 1:30: inside the room
    { at: 30, position: 'behind', calm: false },          // the last 30 s: behind the player
  ],
},
```

- **`at`** is the seconds left on the timer addon. She keeps her own count, from the timer's `seconds` (read from `sdk.scene.addons.timer.seconds`, so stages need the timer in `scene.js`). It starts at `calibration:completed`, starts again in full at `scene:loaded`, and stops at `game:ended`, the same events as the timer. Because it's her own count, it runs in calm mode, where the timer is hidden.
- **`position`** is `[x, y, z]`, `'behind'` (1.2 m behind where the player looks, on the floor), `'corner'` (her `position`), `'mirror'` (she isn't in the room, only in the mirror), `'hidden'`, or a name from `places`.
- **Hidden at first.** With stages she isn't in the room until the first one.
- **Placed when unseen.** At a new stage she goes to its place only when she can't be seen: the place she goes to, and the place she leaves, are both more than 50° off the look direction. Until then she waits where she is. With `moveWhenUnseen` or reduce motion she is placed at once; otherwise she walks there (see [Walking and jerky motion](#walking-and-jerky-motion)). She vanishes into the mirror or into nowhere only unseen, if she is careful.
- **A stage never goes back.** If two have come by the time she can move, she goes to the later one.
- **`calm: false`** skips a stage in calm mode: she stays at the last stage that calm mode allows. Turning calm mode on mid-game does the same, and if she is already past that stage, such as inside the room or behind the player, she goes back to it, by the same rules as any other stage: when she can't be seen, or by walking.
- **The approach** when time runs out only starts if she is in the room.
- `core/stages.js` has the pure parts: `stagesProblems`, `sortStages`, `stageAt`, `resolveStage` and the countdown.

## Sound from her

Her figure has the id `'watcher'`, so a sound in `scene.js` with `at: 'watcher'` comes from her, wherever she is, and follows her (see "Actors" in `sdk/space/README.md`): a whisper that you hear on the side where she stands, louder as she nears. The caption shows when it plays, as for every sound. The addon plays no sound itself.

## Stage events

`watcher:stage { stage, mode }` goes out when she is placed at a new stage, or comes into the room or leaves it: `stage` is the index of the stage she is at (−1 before the first), and `mode` is `'room'`, `'mirror'` or `'hidden'`. An app uses it to switch other things with her, such as a glow in her corner.

## Distance

While she is in the room (not hidden, and not only in the mirror), the addon emits `watcher:distance { metres }` four times a second (every 250 ms): how far she is from the player along the floor, to the centimetre, from where she stands, not counting her bob. An app can use it to dim a light with `setLight`, speed up a heartbeat, and so on.

## Walking and jerky motion

`watcherGoTo(state, position)` (in `core.js`) sends her walking to a place on the floor. Stages use it (below), and an app can too.

- **Glide.** She walks at 0.8 m a second, in view or not.
- **`jerkyMotion: true`.** When she walks in view, she doesn't glide. She waits, then jumps 0.25 to 0.4 m in one frame, then waits again: one snap every 0.3 to 0.8 seconds, from a seeded sequence, so a walk replays exactly. While she moves like that, her head tilts, a slow swing of up to 10° about her front-to-back axis (the pose's `tilt`, which the space turns into a lean of the whole figure). Out of view she just glides, since nobody sees it.
- **`moveWhenUnseen`** and **reduce motion** both keep her from walking in view. With reduce motion she waits until she is unseen, and there are no snaps and no tilt.
- `core/motion.js` has the pure parts: `snapInterval`, `snapStep`, `tiltAt` and `stepWalk`.

## A photo figure

```js
watcher: {
  position: [1.4, 0, 1.5],
  figure: { image: 'assets/ghost.png', height: 1.65 },
  opacity: 0.5,
  bob: { height: 0.1 },
  flickerWhenSeen: true,
  parts: [ /* shapes to show if the space can't show a photo */ ],
},
```

- **What it is:** a cut-out photo, such as a PNG with a see-through background, on a flat plane `height` metres tall, with its feet at the figure's position. It always turns to face the player around the vertical axis, at once, so it's never seen edge-on. Calm mode and reduce motion don't change that. The shapes still turn slowly, at most 30° a second.
- **How it looks:** unlit, so the candles and the moon don't change it, but fogged like the rest of the scene. It uses an alpha test (a pixel is either there or not), so its edge is clean, and a slight cold tint, `#c3d3f2`. `opacity`, `bob`, `flickerWhenSeen` and the approach work as for shapes.
- **What the addon asks for:** `sdk.space.addActor({ image, height, tint, unlit: true, alphaTest: 0.5, billboard: true })`. The addon draws nothing itself, and doesn't import Three.js.
- **The space draws it.** `addActor` in `sdk/space/web/actor.js` takes the image look (see "Actors" in `sdk/space/README.md`): a textured plane with alpha, standing on the floor, `height` tall, that faces the camera. If the image can't be loaded, `addActor` rejects with an error that names the file. With `parts` in the settings, the addon then uses them and writes a warning to the console. Without `parts`, `start` fails with that error.
- `glow` goes with `parts`, so a photo has none.

## Calm mode and reduce motion

- **Calm mode** (`sdk.settings.calm`, then `ui:setting-changed { name: 'calm' }`): it doesn't turn, doesn't approach and doesn't flicker. The bob stays. Turning calm mode on during an approach stops it where it is and emits `watcher:approached { arrived: false }`.
- **Reduce motion** (`sdk.settings.reduceMotion`, or the device setting, then `ui:setting-changed { name: 'reduceMotion' }`): it doesn't turn, bob or flicker. The approach becomes a fade: it fades out in its place over the first third of `approach.seconds`, then fades in at the stop point, already facing the player. It never moves while it can be seen.

## Use

```js
import { start } from './addons/watcher/index.js';

const watcher = await start(sdk, scene.addons.watcher);
watcher.getPose(); // { position, yaw, opacity }
watcher.stop();    // removes the figure, its listeners and its frame loop
```

`sdk` needs `events` and `space.addActor(look)`. `movement.getPosition()` and `settings` are optional: without movement, the player counts as standing at the calibration spot.

### `sdk.space.addActor(look)`

The space doesn't have this yet. The contract, which `tests/fixtures/watcher-demo/actor-host.js` follows:

```js
const actor = await sdk.space.addActor({ parts }); // or { model: 'assets/ghost.glb' }
actor.setPose({ position: [x, y, z], yaw, opacity }); // yaw in radians about +y, 0 faces +z; opacity 0 to 1
actor.remove();
```

## Files

- `index.js`: the public API, `start` and `watcherProblems`.
- `core.js`: the settings check, turning, the approach path and timing, and the watcher's state. Pure: time comes in as a parameter.
- `web.js`: `start(sdk, settings)`, which runs a frame loop, listens to the events and sets the figure's pose.

## Testing

`tests/watcher-core.test.mjs` covers `core.js`. `tests/watcher-demo.test.mjs` runs the page checks on the demo in `tests/fixtures/watcher-demo/`. `node tests/fixtures/space-demo/headless.mjs --page tests/fixtures/watcher-demo/` runs the demo's scripted check in headless Edge or Chrome: turning, the 30° per second limit, the approach and its timing, calm mode, reduce motion, `scene:loaded`, `stop()`, and that no sound plays.
