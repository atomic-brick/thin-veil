# Integration: tasks

One task per commit, with its box ticked in that commit. `npm test` and `npm run check` pass before the push.

- [ ] 1. Feature check: `sdk/support.js`
  - Covers 1.1, 1.2
- [ ] 2. Fixes from the integration notes
  - ui shows hints from `hint:shown`. The report counts clues, skips rejection hints and gets the new columns. The ui shows the Clues column. Movement gets `setBounds()` and `setPosition()`.
  - Tests: `tests/events-report.test.mjs`, `tests/ui-core.test.mjs`, `tests/steps-movement.test.mjs`
  - Covers 6.1, 6.2, 6.3, 6.4
- [ ] 3. `sdk/index.js`: `startApp()`, the flow, addons, rules, the hand plug-in point and the touch and mouse fallback
  - Covers 1.3, 2.1–2.5, 3.1–3.7, 4.1–4.4, 5.1–5.4, 6.5
- [ ] 4. Scene check with `validateScene`
  - `scripts/checks/scenes.mjs`, `tests/check-scenes.test.mjs` and its fixtures. The Scenes row in `scripts/README.md` isn't in this task's files, so it's listed in the pull request.
  - Covers 7.1–7.4
- [ ] 5. Test page `tests/fixtures/sdk-demo/`, its headless run, and `tests/integration-demo.test.mjs`
  - Covers 8.1–8.3
- [ ] 6. Root landing page: `index.html` and `index.css`
  - Covers 8.4
- [ ] 7. Docs: `product.md`, README "Using the SDK", `KIRO_USAGE.md`
  - Covers 9.1–9.3
