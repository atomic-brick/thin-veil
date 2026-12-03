# The Silent Study restyle: design

Everything happens in `apps/escape-room/`, plus the watcher addon (`sdk/addons/watcher/`, its tests and README) for the ghost. `sdk/space/` and `sdk/index.js` don't change, because another window is editing them.

## Decisions made during review

- **Drawer:** no pull. It stays locked and opens when the music box is wound, and its test stays as it is.
- **Sounds:** `.wav` files listed in `scene.js` with captions, the normal SDK way. The scene format only accepts `.mp3` today. An SDK pull request that adds `.wav` is in another window. Until it merges, the scene check can reject the sound paths.
- **Ghost:** done in the watcher addon, as generic settings, not drawn from `main.js`.
- **Tests:** `tests/escape-room.test.mjs` may change where it pins the old look.

## Scene (`scene.js`)

- `atmosphere`: fog `#141a24` at density 0.16, a blue-grey ambient at 0.22, vignette 0.6, grain on. Background in the fog's color.
- `lights`: the candle, a point light just above the flame (`flicker: { amount: 0.25, speed: 2 }`, `castShadow`, 6 m reach), and the moonlight, a pale blue spot from the window on the back wall aimed across the ghost's corner. The old `lighting` point light stays as a dim fill.
- `particles`: dust through the candlelight, and a little pale dust in the moonbeam.
- `room.materials`: green `wallpaper`, dark `floorboards`, `plaster` ceiling. Furniture uses `wood` and `fabric`.
- Furniture made in `scene.js` by small functions, which still return plain data: two bookshelves with rows of book spines (a seeded sequence, so they look the same every time), a window with curtains, a sill and moonlight behind it, an armchair, a picture frame, a door frame, the clock's details and cobwebs in the top corners.
- Each puzzle object has a faint glow. An object can't have both `color` and `material`, so the objects keep plain colors and the furniture gets the textures.

## The ghost (watcher addon)

New generic settings under `addons.watcher`, checked by `watcherProblems`:

- `opacity`: how solid she is. The study uses 0.5.
- `glow: { color, size }`: three nested translucent ellipsoids around her, the outer ones dimmer. An actor has one opacity and no glow, so the edges are stepped and the halo fades with her.
- `bob: { height, speed }`: a slow float, at most 0.5 m and 1 cycle a second.
- `flickerWhenSeen`: her opacity dips while the player looks within 12° of her chest, as smooth noise with 2.5 new levels a second.
- Reduce motion turns the bob and the flicker off. Calm mode turns the flicker off.
- The flicker needs the player's view. `sdk/index.js` doesn't pass `orientation` to addons, so the addon has `setOrientation(source)`, and `main.js` calls `app.addons.watcher.setOrientation(app.orientation)` once.
- Her figure is in `scene.js`: long dark hair, a dark two-tier dress with a bodice, sleeves and pale hands.

## Gestures

The music box turns (no `pickUp`), so the SDK makes a hold on it a twist. The key has `pickUp`, and the door `accept`. The labels come from the SDK: "Music box: pinch and twist", "Brass key: pinch and hold to pick up", "Study door: pinch to give the brass key".

## Sound (`assets/make-sounds.mjs`)

- `make-sounds.mjs` writes 16-bit mono 22,050 Hz `.wav` files from seeded noise and sine waves, in `assets/`: room tone and candle crackle (loops, autoplay), the music box melody, a drawer creak, a key clink, a door unlock, a whisper, and a heartbeat (loop). The files are committed, under 2 MB in total.
- `scene.js` lists each one with a caption. The SDK shows the caption on `sound:played`.
- `main.js` plays them with `playSound` and `stopSound`: the melody when the music box turns, the creak when the drawer opens, the clink when the key is picked up, the unlock when the door takes the key, the whisper once when the ghost is within 1.5 m, and the heartbeat while 60 seconds or less are left. The ghost's distance comes from `app.addons.watcher.getPose()` and the player's position (the player stands still, at the origin). The time left comes from `app.addons.timer.getRemaining()`.

## Screens (`style.css`, `main.js`)

- The SDK's stylesheets load after the app's, so the app sets the variables on `html .tv-ui`, `html .tv-timer` and `html .tv-coach`, which win on specificity.
- The start screen has no field for a story line, so `main.js` adds one paragraph under the title when the start screen opens.
- The endings keep their texts in `scene.js`, and gain a story line each.
- The timer is drawn as a candle with `::before` (wax) and `::after` (flame). `main.js` sets `--study-candle`, the share of time left, on the timer element. The flame sways slowly and stays still with reduce motion.

## Testing

`npm test` and `npm run check`. `tests/escape-room.test.mjs` is updated for the new look and the sounds. A scratch script checks the aiming labels with the SDK's `gestureLabel`. The look, the sound and the ghost are checked by hand in a browser. The space demo's headless script only takes pages that follow its `?auto` convention, which the app doesn't, so it isn't run.
