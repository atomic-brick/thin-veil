# sdk/addons/watcher

An optional addon: a watcher character, such as the escape room's ghost that sits in a corner and watches.

An app switches it on in `scene.js`. In calm mode the watcher is softer. When the escape room's time runs out, the ghost catches the player in a slow reveal with no loud sound, never a sudden jump scare. Like every addon, it exports `start(sdk, settings)` and uses only the SDK's public API.

Planned files: `index.js` (public API), `core.js` (pure logic) and `web.js` (browser code).

Not built yet.
