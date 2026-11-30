# events-ui: tasks

One task per commit. Each commit ticks its own box. `npm.cmd test` and `npm.cmd run check` pass before each push.

- [ ] 1. Events bus: `sdk/events/core/bus.js` with `createEvents()`, and `tests/events-bus.test.mjs`. Covers 1.1–1.9.
- [ ] 2. Rule helpers: `sdk/events/core/rules.js` with `createRules({ events, actions })`, and `tests/events-rules.test.mjs`. Covers 2.1–2.9.
- [ ] 3. Report core: `sdk/events/core/report.js` with the scene entries, `recordEvent`, `summarize` and `createSessionReport({ events, now })`, and its tests in `tests/events-report.test.mjs`, including a replayed event log. Covers 3.1–3.7.
- [ ] 4. Report export: `toJson` and `toCsv` in `report.js`, with tests for quoting and the formula prefix. Covers 3.8–3.9.
- [ ] 5. Events public API: `sdk/events/web.js` (browser clock and `generatedAt`), `sdk/events/index.js` and the README. Covers 3.7–3.8.
- [ ] 6. UI core: `sdk/ui/core.js` with `parseSettings`, `serializeSettings`, `checkSetting`, display times, result titles, report rows and calibration text, and `tests/ui-core.test.mjs`. Covers 4.4, 4.6, 4.8, 4.9, 5.1, 5.5.
- [ ] 7. UI stylesheet: `sdk/ui/ui.css`, and `tests/ui-css.test.mjs` for 16 px text, 44 × 44 targets and 4.5:1 contrast. Covers 4.11, 4.12.
- [ ] 8. Settings in the browser: `sdk/ui/web/settings.js` with `loadSettings()` and saving. Covers 5.1, 5.3, 5.4.
- [ ] 9. Captions and hints: `sdk/ui/web/messages.js`. Covers 4.8, 4.9, 4.10.
- [ ] 10. Start screen, settings toggles and permission prompts in `sdk/ui/web/ui.js`. Covers 4.1–4.3, 4.10, 5.2, 5.3.
- [ ] 11. Calibration prompt, scenario menu and end screen with downloads in `sdk/ui/web/ui.js`, then `sdk/ui/index.js` and the README. Covers 4.4–4.7.
- [ ] 12. Timer core: `sdk/addons/timer/core.js` with the settings check, state machine and `formatClock`, and `tests/timer-core.test.mjs`. Covers 6.1–6.5.
- [ ] 13. Timer in the browser: `sdk/addons/timer/web.js`, `index.js`, `timer.css`, the README, and `tests/timer-css.test.mjs`. Covers 6.2–6.7.
- [ ] 14. Integration notes: `.kiro/specs/events-ui/integration-notes.md` with the wiring for `sdk/index.js`, the assumptions in design.md, the helpers that may move to `sdk/shared/`, and Kiro usage. Then the pull request.
