# Escape room: tasks

Every task waits for `sdk/index.js`, as the new-app interview steering says. Tasks 1 and 2 also need the `endings` option from the integration pull request, and task 6 waits for the watcher addon.

- [x] 1. `apps/escape-room/scene.js`: the title, notice, `calmMode`, the endings, the timer addon, and the `study` scene with its room, furniture, lighting and five objects. (1.1–1.4, 2.1–2.6, 3.1–3.4, 5.1, 5.2)
- [ ] 2. `tests/escape-room.test.mjs`: `validateScene` finds no problems, and the objects, abilities, texts and timer setting match the spec. (6.2)
- [ ] 3. `apps/escape-room/main.js`: start the SDK with the scene, and add the four puzzle rules. (2.3–2.5, 2.7, 3.2)
- [ ] 4. `apps/escape-room/index.html` and `style.css`: the page, its import map, and the CSP with the import map's hash. (6.1)
- [ ] 5. `apps/escape-room/README.md`: what the app is, how to play, and real models and sounds as optional later upgrades. (6.3)
- [ ] 6. The ghost: switch on the watcher addon in `scene.js`, with the settings its spec defines. (4.1–4.5)
- [ ] 7. Run `npm test` and `npm run check`, and play through by hand: the chain, a timeout and calm mode. (3.2–3.4, 5.2, 6.4)
