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

## A realistic room (new direction)

- **`tools/polyhaven.mjs`:** reads `https://api.polyhaven.com/files/<id>`. For a model, it takes `gltf["1k"].gltf`: the `.gltf` url and its `include` list (the `.bin` and the texture `.jpg` files). It packs them into one `.glb`: the buffers joined into one `BIN` chunk with 4-byte padding, each `.jpg` as a bufferView of that chunk, the `buffers` and `images` entries rewritten (`uri` removed, `bufferView` and `mimeType` added). For `--texture`, it takes `Diffuse["1k"].jpg`. Output names are lowercase (`rockingchair_01.glb`), because the scene format only accepts lowercase asset paths. The packing is a pure function, `packGlb(gltf, files)`, tested with a tiny fixture glTF. The check scripts treat the tool as a Node file (like `scripts/`), because it holds the API's address.
- **Textures:** Poly Haven lists each texture's real size. `decrepit_wallpaper` is 2.5 m, `old_wooden_floor_01` 2 m and `worn_cracked_plaster` 1.8 m, so the walls repeat `[1.6, 1.12]` (one 4 m × 2.8 m wall), the floor `[2, 2]` and the ceiling `[2.22, 2.22]`.
- **Models:** each model's size comes from the accessor bounds in its glTF, so it can be placed at real size on the floor. The bookshelf with coloured spines, the candle and the puzzle objects stay. The desk drawer is a shape on top of the table model, if the table's front doesn't line up with it.
- **Budget:** about 10 MB for the app's models, textures and sounds. If it is over, the cabinet goes first.

## The photo ghost (watcher addon)

- `figure: { image, height }`: an `assets/…` path ending in `.png` or `.webp`, and a height in metres above 0 and up to 3. It replaces `parts` and `model`, so the three are exclusive.
- The figure is a plane the image is on, with its feet on the pose position. It needs Three.js, which only the space may import, so the addon passes `{ image, height }` to `sdk.space.addActor()`. **The space's `addActor` doesn't take an image figure yet.** The watcher can only ask the space for one, and `sdk/space` is the other window's. This needs a decision, listed in the pull request.
- **The fence:** the photo needs Three.js, and the watcher may not import it. So the watcher validates `figure`, turns the plane to face the player, and asks the space for it through `addActor({ image, height, tint, unlit, alphaTest, billboard })`. The space's `addActor` doesn't take that look yet, and `sdk/space` is out of this step's scope. Until it does, `addActor` throws for an image look, so a watcher with `figure` and `parts` falls back to `parts` with a console warning, and a watcher with only `figure` fails with that error. The pull request lists the change the space needs.
- **Using it in the study:** `scene.js` is plain data and can't test whether a file exists. `main.js` asks for `assets/ghost.png` before it starts the SDK and adds `figure` to the watcher's settings only when the file is there. Until then the shape ghost stays.
- **The halo, until then:** the nested shells go from the study's ghost (the addon keeps `glow`). One soft additive halo is the SDK's own scene `glow`, on a tiny object (`ghost-halo`) in her corner. `main.js` hides it when she leaves the corner to glide to the player.

## Smaller fixes

- The frame's plate is part of the frame, so it loses its glow.
- `gesturePhrase` in `sdk/space/core/label.js` says "locked, needs the brass key" for a locked object that accepts an item, unless that item is held.

## Actors can be a photo

`sdk/space/web/actor.js` takes `{ image, height, tint, unlit, alphaTest, billboard }`: a `PlaneGeometry` moved up so its feet are at the origin, scaled to the image's proportions, with an unlit `MeshBasicMaterial` (fogged, alpha-tested, tinted). With `billboard`, the plane turns about the vertical axis in `onBeforeRender`, which three.js calls just before it draws the plane, with the camera that draws it. An actor's alpha cut scales with its opacity. The checks and sizes are pure, in `core/actor-look.js`, and the tests give Node the page's import map so the real three.js builds the figure.

## A scary ghost (watcher addon and small space actions)

- **View.** `core/view.js` (pure): the player's forward direction from the quaternion, the angle to a point, and `inView` (within 50°). `web.js` passes the view's quaternion to the frame.
- **moveWhenUnseen.** A move waits until the spot she is at, and the spot she is going to, are both out of view. In view she stays, facing the player, turning at once.
- **jerkyMotion.** A walk from one place to another (when `moveWhenUnseen` is off), in snaps of 0.25 to 0.4 m every 0.3 to 0.8 s (seeded, from a count of snaps), with a slow tilt of up to 10° about her facing axis. `setPose` takes an optional `tilt`. With reduce motion she doesn't walk in view at all: she waits until unseen.
- **stages.** The watcher keeps its own countdown, from the timer addon's `seconds` (read from `sdk.scene`), started by `calibration:completed` and reset by `scene:loaded`, so it also runs in calm mode, where the timer is hidden. A stage is `{ at, position, calm? }`, with `position` a point, `'behind'`, `'corner'` (her `position`), `'mirror'`, `'hidden'`, or a name in `places`. Stages of `calm: false` are skipped in calm mode.
- **mirror.** `mirror: { position, facing, size, stands }`. A second actor, with the same look and `overlay: true` (drawn over everything, without depth), is placed at the image of her position across the mirror's plane. It shows only while the line from the eyes to the image crosses the glass. No real reflection.
- **Proximity.** Lights get an optional `id`, and `setLight(id, { intensity, flicker })` sets a scale for the light's intensity and a flicker. `watcher:distance { metres }` goes out every 250 ms while she is in the room.
- **3D sound.** An actor look can have an `id`. A sound's `at` can be an actor's id, which `validateScene` allows for `'watcher'` when the scene has the watcher. Its sound is a `PositionalAudio` on a point at her head, with HRTF panning.

## The haunted study

- `scene.js`: the watcher's stages, mirror, `moveWhenUnseen`; `approach: false` (the caught scare replaces the glide); the candle light has an id, and the flame is an object with a flame particle; a hidden `fallen-book` that slides off a shelf; the new sounds.
- `main.js`: the dimming and flicker from `watcher:distance`, the faster heartbeat and its haptic pulses, 3D breath, the random events, and the caught sequence (two overlays: a black one, and a face drawn with CSS gradients, or the photo when `assets/ghost.png` exists). With calm mode or reduce motion, a gentle fade.
- **A conflict with steering.** `product.md` says the ghost catches the player "never as a sudden jump scare", and the notice says "no jump scares". The user asked for one sudden scare, with the notice changed, so the code follows the request, and `product.md` was then updated to match: one sudden scare if the player is caught, which calm mode and reduce motion turn into a gentle fade.

## Testing

`npm test` and `npm run check`. `tests/escape-room.test.mjs` is updated for the new look and the sounds. A scratch script checks the aiming labels with the SDK's `gestureLabel`. The look, the sound and the ghost are checked by hand in a browser. The space demo's headless script only takes pages that follow its `?auto` convention, which the app doesn't, so it isn't run.
