# Watcher addon: integration notes

This window only touched `sdk/addons/watcher/`, `tests/watcher-*.test.mjs`, `tests/fixtures/watcher-demo/`, this spec folder, and one option in `tests/fixtures/space-demo/headless.mjs` (`--page`, so it can run the watcher demo). Everything below is for the owners of the other files.

## The space: `addActor(look)`

The watcher can't import Three.js (structure.md: only the space's browser files do), so it asks the space to draw its figure. The space needs one new method on the object `createSpace` returns, and `sdk/index.js` passes it as `sdk.space.addActor`:

```js
/**
 * Puts a figure in the scene that isn't an object: it can't be targeted, held or used.
 * @param {{ parts?: { shape, size, color?, position, rotation? }[], model?: string }} look
 *   parts: built-in shapes, each centered at `position` (metres from the figure's feet, +z its front),
 *   turned by `rotation` (degrees). model: an assets/ .glb, front +z, origin at its feet.
 * @returns {Promise<{ setPose(pose: { position: [number, number, number], yaw: number, opacity: number }): void, remove(): void }>}
 */
addActor(look)
```

- `yaw` is radians about +y, with 0 facing +z, like a glTF model. `opacity` is 0 to 1.
- Each actor needs its own materials, so fading one doesn't fade the scene's shapes. Turn `depthWrite` off below full opacity, and hide the figure at 0.
- Actors aren't part of a scene in `scene.js`, so `loadScene` must keep them. The watcher resets itself on `scene:loaded`.
- `tests/fixtures/watcher-demo/actor-host.js` is a working stand-in: it builds parts with the space's own `shapePose`, loads models with `GLTFLoader` and `SkeletonUtils.clone`, and frees geometries and materials in `remove()`. The space can take its `addActor` almost as it is, adding the figure to `world` instead of its own scene.
- A model actor's file should load through the same loader and errors as scene models, naming `addons.watcher.model`.

## `sdk/index.js`

- Start the watcher after `space.start()` has resolved, like the other addons in `scene.addons`:

  ```js
  import { start as startWatcher } from './addons/watcher/index.js';
  const sdk = { events, settings, movement, space: { addActor: space.addActor } };
  if (scene.addons?.watcher) addons.push(await startWatcher(sdk, scene.addons.watcher));
  ```

- `movement` is optional. Without it, the watcher treats the calibration spot as the player's position, which suits the escape room, played standing still.
- `settings` is the shared settings object. The watcher reads `calm` and `reduceMotion` at start, then follows `ui:setting-changed`.
- Call `watcher.stop()` when the SDK stops.

## The end screen

The timer emits `game:ended { result: 'timeout' }`, and the watcher's approach then takes `approach.seconds` (2 by default). The events-ui spec shows the end screen at `game:ended`, which would cover the reveal. Suggest: when the watcher addon is on and its approach is on, the ui waits for `watcher:approached` before showing the end screen for a timeout, with a fallback of `approach.seconds + 1` seconds in case the watcher was stopped. In calm mode there's no timeout, so nothing waits.

New event: `watcher:approached { arrived }`. `arrived` is true when the watcher reached the player, and false when calm mode turned on during the approach and stopped it.

## The scene check

`scripts/checks/scenes.mjs` can call `watcherProblems(scene.addons.watcher)` from `sdk/addons/watcher/core.js`, which is pure. Each problem is `{ where, message }`, with `where` such as `parts[2].color`, to report as `addons.watcher.${where}`. A `model` path should also go through the same `fileExists` lookup as scene models.

## Steering

- product.md's calm mode says "a softer ghost". In this addon, calm mode means it doesn't turn and doesn't approach, as asked. A softer look, such as lower opacity, would need a new setting.
- Cut 5 ("The watcher's animations. The ghost still sits in its corner, and when time runs out it slowly fades in in front of the player"): this is what the watcher already does with reduce motion on, so the cut would be `turnToPlayer: false` plus forcing the reduce-motion approach.
- The app interview's steering names the watcher addon. Its settings are `position`, `parts` or `model`, `turnToPlayer` and `approach`.

## Not tested here

Real phones, the figure inside the real space (the demo uses a stand-in host), and how the reveal feels at night in a dark room.

## Kiro usage

- **Spec first, build straight after.** As asked, Kiro committed the spec (`3056311`, details in `f856605`) and built without waiting for review.
- **A contract instead of a cross-component edit.** The steering lets only the space import Three.js, and this window couldn't edit `sdk/space/`. So Kiro defined `sdk.space.addActor(look)`, and built a stand-in host that follows it, reusing the space's pure `shapePose`, so the space can take it over.
- **Tests that pushed back.** The first headless run said the watcher turned at 366° per second. The addon was fine: the stand-in host stamped each pose with `performance.now()` at the call, while the addon steps by the animation frame's time. Stamping poses with the frame's time (`document.timeline.currentTime`) gave the real rate. In the core tests, one expectation was wrong: a player moved to x = −3 needs a turn under 50°. A later headless run on a busy machine drew only a few frames a second, and since the watcher counts each frame as at most 0.1 s, the glide took longer than 2 seconds of real time. The demo's checks now measure frame time, as the addon does, and wait for the approach to end instead of a fixed time.
- **Screenshots.** Kiro read a screenshot of the figure and moved the arms, which hung below the waist, up to the shoulders.
