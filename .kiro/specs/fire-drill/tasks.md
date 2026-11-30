# Fire Drill: tasks

Every task waits for `sdk/index.js`. Tasks that set `endings` or the timer also need the integration pull request. Tasks 9 and 10 are optional.

- [ ] 1. `apps/fire-drill/scene.js`: the title, notice and `walking`, the shared room with its furniture, and the "Small fire" scene with its objects and endings. (1.1–1.5, 2.1–2.6, 6.1, 7.1)
- [ ] 2. `tests/fire-drill.test.mjs`: the app settings, the shared room and "Small fire". (8.2)
- [ ] 3. `apps/fire-drill/main.js`: start the SDK, and the "Small fire" rules: Pull, the shrinking flames and the win. (2.2, 2.3, 2.7, 2.8)
- [ ] 4. `main.js`: the flame pulse, off with reduce motion and stopped when a fire is out. (6.2, 6.3)
- [ ] 5. `apps/fire-drill/index.html` and `style.css`: the page, its import map, and the CSP with the import map's hash. (8.1)
- [ ] 6. `apps/fire-drill/README.md`: what the app is, how to play each scenario, and real models and sounds as optional later upgrades. (8.3)
- [ ] 7. "Kitchen grease fire" in `scene.js`, with its tests. (3.1, 3.3, 3.4, 7.1, 8.2)
- [ ] 8. "Kitchen grease fire" rules in `main.js`: the cover and the win. (3.2, 3.5)
- [ ] 9. Optional: "Electrical fire" in `scene.js`, with its tests. (4.1, 4.2, 4.4, 4.6, 7.1, 8.2)
- [ ] 10. Optional: "Electrical fire" rules in `main.js`: the switch inside the box, the swap to `socket-fire`, and the win. (4.2, 4.3, 4.5)
- [ ] 11. Pressure mode in `scene.js`: the timer addon with 90 seconds and its optional "Pressure mode" switch, off by default, with no `calmMode`. Add its checks to the tests. (5.1–5.5, 8.2)
- [ ] 12. Run `npm test` and `npm run check`, and play each scenario by hand: mouse, touch, hand, seated and reduce motion. (6.4, 7.2, 8.4)
