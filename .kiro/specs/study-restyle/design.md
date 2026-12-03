# The Silent Study restyle: design

Everything happens in `apps/escape-room/`. The SDK and the tests don't change.

## What the tests pin

`tests/escape-room.test.mjs` fixes parts of `scene.js` that this restyle keeps:

- `wallColor`, `floorColor`, `lighting.ambient` 0.35 and one `lighting` point light (`#ffb36b`, left of the player). The new `room.materials` replace the colors on screen, and `atmosphere.ambient` replaces `lighting.ambient`, so these stay as fallbacks. The `lighting` light stays as a dim warm fill.
- The five objects, their abilities and that each has a `color`. `validateScene` doesn't allow `color` and `material` together, so the objects keep plain colors and get a `glow`. Furniture gets the textures.
- No `assets/` path in `scene.js` and no `sounds`. The sounds are played by the app instead (below).
- The endings' words and the 2.5 second delay. They already tell a short story for escaping and for being caught, so they stay.

## Scene (`scene.js`)

- `atmosphere`: fog `#141a24` at density 0.14, a blue-grey ambient at 0.22, vignette 0.6, grain on. Background in the fog's color.
- `lights`: the candle, a point light just above the flame (`flicker: { amount: 0.25, speed: 2 }`, `castShadow`, 6 m reach), and the moonlight, a pale blue spot from the window on the back wall aimed across the ghost's corner.
- `particles`: dust around the desk and the candle, and a little pale dust in the moonbeam.
- `room.materials`: green-tinted `wallpaper`, dark `floorboards`, `plaster` ceiling. Furniture uses `wood` and `fabric`.
- New furniture: book spines made by a small seeded loop in `scene.js` (still plain data once evaluated), shelf boards, a window with curtains and a sill, an armchair, a picture frame, a door frame, the clock's details and cobweb planes at half opacity in the top corners.
- Each puzzle object gets a dim glow. The door's sits at its middle, where a keyhole would be.

## The ghost (`ghost.js`)

The watcher addon settings allow only plain shapes and colors, and the addon sets the figure's opacity to 1 every frame. So:

- `scene.addons.watcher` keeps its position, turning and approach, with a single tiny part, so the addon still runs her movement, calm mode, reduce motion and `watcher:approached`.
- `scene.js` also exports `ghostParts`, her real figure: long dark hair, a pale dress in two tiers, a bodice, sleeves and hands.
- `ghost.js` adds that figure with `app.space.addActor()` and copies `app.addons.watcher.getPose()` every frame. On top it adds a slow drift (5 cm over 4.5 s), opacity 0.5 (0.35 in calm mode), and a flicker while the camera points within 12° of her: smooth noise at 2.5 levels a second, between 45 and 100 percent of her opacity. Reduce motion turns the drift and the flicker off.
- The cold-blue glow is a glow halo on a small plane in her corner, plus the moonlight across her. Actors can't glow, so the halo stays in the corner during the approach.

## Gestures

The music box turns (no `pickUp`), so the SDK makes a hold on it a twist. The key has `pickUp`, and the door `accept`. The labels come from the SDK: "Music box: pinch and twist", "Brass key: pinch and hold to pick up", "Study door: pinch to give the brass key".

The drawer can't open with `pull` here. The test keeps it `locked: true`, and the SDK's only way to unlock it is `open(id)`, which also opens it. So winding the music box still opens it. An `unlock(id)` action in the SDK would make the pull possible later.

## Sound (`assets/make-sounds.mjs`, `audio.js`)

- The scene format only accepts `.mp3`, and the test forbids `sounds` in `scene.js`, so the app plays its own `.wav` files with Web Audio.
- `make-sounds.mjs` writes 16-bit mono 22,050 Hz WAV files from seeded noise and sine waves, about 1 MB in total.
- `audio.js` loads them, starts on the first tap, follows the Sound setting and the tab's visibility, and emits `sound:played { id, caption, loop }` and `sound:stopped { id }`, so the SDK shows each caption.
- `main.js` plays them from the SDK's events, the ghost's distance and `app.addons.timer.getRemaining()`.

## Screens (`style.css`, `main.js`)

- The SDK's styles load after the app's, so the app sets its variables on `html .tv-ui`, `html .tv-timer` and `html .tv-coach`, which win on specificity.
- The start screen has no field for a story line, so `main.js` adds one paragraph under the title once the start screen shows, and adds it to the dialog's description.
- The timer gets a candle drawn with `::before` (wax) and `::after` (flame). `main.js` sets `--study-candle`, the fraction of time left, on the timer element four times a second, and the wax shrinks with it. The flame sways slowly, never flashes, and stays still with reduce motion.

## Testing

`npm test` and `npm run check` (CSP, paths, imports, pure files, scenes). A scratch script checks the labels with the SDK's `gestureLabel` and the theme's contrast. The look, the sound and the ghost are checked by hand in a browser. The space demo's headless script needs a page that follows its `?auto` convention, which the app doesn't, so it isn't run.
