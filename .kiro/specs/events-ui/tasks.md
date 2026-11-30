# events-ui: tasks

One task per commit. Each commit ticks its own box. `npm.cmd test` and `npm.cmd run check` pass before each push.

- [x] 1. Events bus: `sdk/events/core/bus.js` with `createEvents()`, and `tests/events-bus.test.mjs`. Covers 1.1–1.9.
- [x] 2. Rule helpers: `sdk/events/core/rules.js` with `createRules({ events, actions })`, and `tests/events-rules.test.mjs`. Covers 2.1–2.9.
- [x] 3. Report core: `sdk/events/core/report.js` with the scenes, the timeline, walking by source, `summarize` and `trackReport({ events, now })`, and `tests/events-report.test.mjs` with a replayed event log. Covers 3.1–3.8.
- [x] 4. Report export: `reportToJson` and `reportToCsv` in `report.js`, with tests for quoting and the formula prefix. Covers 3.9–3.10.
- [x] 5. Events public API: `sdk/events/web.js` (browser clock and `generatedAt`), `sdk/events/index.js` and the README. Covers 3.8–3.9.
- [x] 6. UI core: `sdk/ui/core.js` with `parseSettings`, `serializeSettings`, `checkSetting`, display times, durations, result titles, report rows and texts, and `tests/ui-core.test.mjs`. Covers 4.4, 4.7, 4.9, 4.10, 5.1, 5.5.
- [x] 7. UI stylesheet: `sdk/ui/ui.css`, and `tests/ui-css.test.mjs` for 16 px text, 44 × 44 targets and 4.5:1 contrast. Covers 4.15, 4.16.
- [x] 8. Settings in the browser: `sdk/ui/web/settings.js` with `loadSettings()` and `saveSettings()`. Covers 5.1, 5.3, 5.4.
- [x] 9. Captions, hint toast and loading indicator: `sdk/ui/web/dom.js` and `sdk/ui/web/messages.js`. Covers 4.9–4.11, 4.14.
- [x] 10. Start screen, settings and permission prompts: `sdk/ui/web/screens.js` and `sdk/ui/web/ui.js`, with the settings button, the settings screen and Recalibrate. Covers 4.1–4.3, 4.5, 4.14, 5.2, 5.3.
- [x] 11. Calibration prompt, scenario menu and end screen with the report and downloads. Covers 4.4, 4.6–4.8.
- [ ] 12. Error screen and upright message, then `sdk/ui/index.js` and the README. Covers 4.12, 4.13.
- [ ] 13. Timer core: `sdk/addons/timer/core.js` with the settings check, the state machine and `formatClock`, and `tests/timer-core.test.mjs`. Covers 6.1–6.5.
- [ ] 14. Timer in the browser: `sdk/addons/timer/web.js`, `index.js`, `timer.css`, the README, and `tests/timer-css.test.mjs`. Covers 6.2–6.7.
- [ ] 15. Integration notes: `.kiro/specs/events-ui/integration-notes.md` with the wiring for `sdk/index.js`, the assumptions in design.md, the helpers that may move to `sdk/shared/`, and Kiro usage. Then the pull request.
