# Integration: tasks

One task per commit, with its box ticked in that commit. `npm test` and `npm run check` pass before the push.

- [x] 1. Feature check: `sdk/support.js`
  - Covers 1.1, 1.2
- [x] 2. Fixes from the integration notes
  - ui shows hints from `hint:shown`. The report counts clues, skips rejection hints and gets the new columns. The ui shows the Clues column. Movement gets `setBounds()` and `setPosition()`.
  - Tests: `tests/events-report.test.mjs`, `tests/ui-core.test.mjs`, `tests/steps-movement.test.mjs`
  - Covers 6.1, 6.2, 6.3, 6.4
- [x] 3. `sdk/index.js`: `startApp()`, the flow, addons, rules, the hand plug-in point and the touch and mouse fallback
  - Covers 1.3, 2.1–2.5, 3.1–3.7, 4.1–4.4, 5.1–5.4, 6.5
- [x] 4. Scene check with `validateScene`
  - `scripts/checks/scenes.mjs`, `tests/check-scenes.test.mjs` and its fixtures. The Scenes row in `scripts/README.md` isn't in this task's files, so it's listed in the pull request.
  - Covers 7.1–7.4
- [x] 5. Test page `tests/fixtures/sdk-demo/`, its headless run, and `tests/integration-demo.test.mjs`
  - Covers 8.1–8.3
- [x] 6. Custom endings and the end screen delay
  - `endings` in `validateScene`, `endingFor()` in the ui, the end screen's title and text, the delay with input blocked, and the demo's checks for them
  - Tests: `tests/integration-endings.test.mjs`
  - Covers 10.1–10.4, 11.1–11.4
- [x] 7. The optional timer, and settings for each app
  - `optional` in the timer, extra toggles in the ui, per-app storage keys, calm off when the app doesn't offer it, and the demo's checks for them
  - Tests: `tests/timer-core.test.mjs`, `tests/integration-settings.test.mjs`
  - Covers 12.1–12.5
- [x] 8. The watcher: `addActor` in the space, the addon started from `scene.addons`, the end screen waiting for it, and the scenes check
  - `sdk/space/web/actor.js`, `sdk/space/web/space.js`, `sdk/index.js`, `scripts/checks/scenes.mjs`, the demo's checks, and the scenes check tests
  - Covers 11.5, 13.1, 13.2, 13.3
- [x] 9. Root landing page: `index.html` and `index.css`
  - Covers 8.4
- [ ] 10. Docs: `product.md`, README "Using the SDK", `KIRO_USAGE.md`
  - Covers 9.1–9.3
