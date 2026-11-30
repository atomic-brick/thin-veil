# Watcher addon: tasks

One task per commit, with its box ticked in that commit. `npm.cmd test` and `npm.cmd run check` pass before the push.

- [x] 1. **Watcher core.** Write `sdk/addons/watcher/core.js`: the settings check, `yawToward`, `turnToward`, `planApproach`, `approachPose` and the watcher state. Test them in `tests/watcher-core.test.mjs`, including what must not happen: turning faster than 30° per second, in calm mode or with reduce motion; moving while visible with reduce motion; a sudden start or stop; approaching in calm mode, twice, or for a result other than timeout. _Covers 1.1–1.3, 2.1–2.3, 3.1–3.3, 3.6, 3.7, 4.1–4.3, 5.4._
- [x] 2. **Watcher in the browser.** Write `web.js` and `index.js` with `start(sdk, settings)`. Add the demo in `tests/fixtures/watcher-demo/`, with `actor-host.js` and a pale woman in a grey dress made of shapes, and `tests/watcher-demo.test.mjs` for the page checks. Give the space demo's `headless.mjs` a `--page` option, run the scripted check headless, and look at screenshots. _Covers 1.4, 3.4, 3.5, 5.1–5.3, 5.5._
- [x] 3. **Docs.** Rewrite `sdk/addons/watcher/README.md`, and write `integration-notes.md`: the `addActor` contract for the space, the wiring for `sdk/index.js`, the scene check, the end screen after `watcher:approached`, and the Kiro usage. _Covers 5.6._
