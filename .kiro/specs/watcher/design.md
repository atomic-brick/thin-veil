# Watcher addon: design

## Files

```
sdk/addons/watcher/
├── index.js    export { start }
├── core.js     settings check, yaw toward the player, the turn limit, the approach path and timing, the watcher state (pure)
├── web.js      start(sdk, settings): the figure, the frame loop and the events
└── README.md
tests/watcher-core.test.mjs       the pure logic
tests/watcher-demo.test.mjs       the demo page passes the page checks
tests/fixtures/watcher-demo/      index.html, demo.js, demo.css, and actor-host.js, a stand-in for addActor
```

The demo has its own folder, so the space demo's test doesn't pick up its imports. It reuses the space demo's headless runner, which gets a `--page` option. That's the only change outside this addon's files.

## Why `sdk.space.addActor`

structure.md lets only the space import Three.js, and addons get only the public API. So the watcher can't draw itself. It asks the space for a figure through one small call:

```js
const actor = await sdk.space.addActor({ parts, model });  // parts as in the settings, or a model path
actor.setPose({ position: [x, y, z], yaw, opacity });       // yaw in radians about +y; 0 faces +z, as glTF models do
actor.remove();
```

The space doesn't have `addActor` yet, and this task can't change `sdk/space/`. The demo's `actor-host.js` is a stand-in that follows the contract, written so the space can take it over: it builds shape parts with the space's `shapePose`, gives each actor its own materials so opacity works, and keeps actors across scenes.

## Pure logic (`core.js`)

- `watcherProblems(settings)` returns `{ where, message }` for every problem. `checkWatcherSettings` throws them all as one error, and returns normalized settings with the defaults filled in. The shape list and plane rule mirror the space's, because pure files can't import another component's.
- `yawToward(from, player)` is `atan2(dx, dz)`, so 0 faces +z.
- `turnToward(yaw, target, seconds, maxRate)` moves along the shorter arc by at most `maxRate × seconds`, without overshooting.
- `planApproach(from, yaw, player, seconds)` returns the stop point 0.8 m from the player on the line between them, or the same point when it's already that close, and the yaw that faces the player from there.
- `approachPose(plan, elapsed)`: normally, the position follows a smoothstep ease (`3t² − 2t³`, whose speed is 0 at both ends), and the yaw keeps turning toward the player with `turnToward`, so it never turns faster than 30° per second. With reduce motion, fixed when the approach starts, opacity goes from 1 to 0 at the start point over the first third, then from 0 to 1 at the stop point, already facing the player, over the rest. Elapsed time adds up capped frame times, so a tab switch can't skip the glide.
- `createWatcher(settings, { calm, reduceMotion })`, `watcherFrame(state, { now, player })` and `watcherEvent(state, name, detail)` hold the state between frames. A frame returns `{ position, yaw, opacity, approached }`, where `approached` is true once, on the frame the approach ends. Frames over 0.1 s count as 0.1 s.

## Browser code (`web.js`)

`start` checks the settings and `sdk`, awaits `addActor`, and runs its own `requestAnimationFrame` loop. Each frame reads `sdk.movement.getPosition()` (or the calibration spot), steps the state and calls `setPose`. It listens to `game:ended` (`timeout` only), `scene:loaded` and `ui:setting-changed` (`calm`, `reduceMotion`), and emits `watcher:approached`. It plays no sound and adds nothing to the page except through the space.

## Testing

`tests/watcher-core.test.mjs` covers the settings, the turn limit (30° per second, shorter way round, the frame cap), the approach path (stop point, already close, speed 0 at both ends), the reduce-motion fade (it never moves while visible), calm mode, a second timeout, other results and `scene:loaded`. The demo page `tests/fixtures/watcher-demo/?auto` runs the addon against the stand-in host and a fake player, and checks the same behavior from the poses the host receives, plus that nothing plays a sound. `node tests/fixtures/space-demo/headless.mjs --page tests/fixtures/watcher-demo/` runs it in headless Edge, and screenshots show the figure.
