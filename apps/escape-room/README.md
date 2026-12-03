# Escape room

The Silent Study, the first app built on ThinVeil. The player calibrates in the middle of their real room and stands in a virtual Victorian study at night, lit by one candle and a little moonlight. They solve a short puzzle chain and escape through the door before the candle burns out, in 5 minutes. A ghost watches from a corner, and if time runs out, she glides to the player over 2 seconds, with no jump scare. It's played standing still.

The start screen shows one line of story, the content notice ("Contains a ghost, darkness and a countdown. No gore and no jump scares.") and offers calm mode. In calm mode there's no countdown, so the player can't lose, the ghost stays in her corner, and she doesn't flicker.

## How to play

Look around by moving the phone (or by dragging the mouse or pressing the arrow keys on a desktop). A label near the aiming ring names what you aim at and what to do with it.

1. Read the plaque below the portrait on the left. It says: "She played her song every night".
2. Wind the music box on the desk. With the camera hand, pinch it, keep the pinch and turn your wrist, and the box turns with you. With touch or mouse, press on it and drag sideways, or tap it once per step. After a full turn of 4 steps, the locked desk drawer slides open.
3. Pinch and hold the brass key in the open drawer to pick it up.
4. Bring the key to the study door ahead and pinch to give it. The door slides open, and you escape.

If you offer the door anything else, or try the drawer or door while they're locked, a hint says what's wrong. The music box, drawer, key and door each have a very faint glow, so they can be found in the dark. The brass plaque has none: it catches the candlelight.

## The room

The room is 4 × 2.8 × 4 m, centered on the calibration spot, and you face the door at the start.

| Where | What |
|---|---|
| Ahead | The study door in its frame, the grandfather clock, and a framed painting |
| Left | A low table with the music box, a drawer box, a candle, a few books and a letter; the portrait and the plaque above it; and an ornate mirror where the candle shows in it |
| Right | Two bookshelves with rows of book spines |
| Behind | The curtained window with moonlight behind it, a rocking chair, and the ghost's corner |

The walls are a worn wallpaper, the floor is old wooden boards and the ceiling is cracked plaster, all photographed textures tiled at life size. Cobwebs hang in the top corners. The bookshelves, the puzzle objects, the curtains and the rug are built-in shapes. The table has no drawer of its own, so the drawer is a small wooden box on its top.

## The look

The room uses photographed textures and models from Poly Haven (CC0), and the SDK's built-in shapes for the rest. The files are in `assets/`, and `tools/polyhaven.mjs` downloaded them (see `tools/README.md`).
- **Light:** the candle on the desk is the main light (a point light that flickers by 0.25 and casts the scene's one shadow, with a glow on the flame). A faint cold blue spot comes from the window. The fog is dark blue-grey, the vignette is 0.6, and film grain is on. Dust drifts through the candlelight. Reduce motion makes the light steady and turns the grain off.
- **The ghost:** a pale woman with long dark hair and a long dress, made of shapes. She is half see-through (opacity 0.5), floats slowly up and down, and flickers while you look straight at her. These are the watcher addon's `opacity`, `bob` and `flickerWhenSeen` settings in `scene.js`. Reduce motion turns the float and the flicker off, and calm mode turns the flicker off. `main.js` hands her the player's view with `app.addons.watcher.setOrientation(app.orientation)`. Her soft cold blue glow is one halo sprite, the `ghost-halo` object in her corner (the SDK's own `glow`), which `main.js` hides when she leaves the corner to glide to the player.
- **A photo ghost, when there is one:** put a cut-out photo of a ghost at `assets/ghost.png` (a PNG with a see-through background). When `main.js` finds that file, it adds `figure: { image: 'assets/ghost.png', height: 1.65 }` to the watcher's settings, and she becomes the photo: a plane that always faces you, unlit but fogged, with a slight cold tint. The shapes stay in `scene.js` to fall back on. The space draws it as a textured plane with alpha (see "Actors" in `sdk/space/README.md`). If the image can't be loaded, the shapes show and the console has a warning.
- **The screens:** `style.css` sets the SDK's CSS variables for near-black surfaces, warm parchment text and a candle-gold accent, with Georgia headings and a soft text shadow. No web fonts. The timer is a candle that burns down with the time left: `main.js` sets `--study-candle` on it, and `style.css` draws the wax and the flame. The flame sways slowly, and stays still with reduce motion.
- **Story lines:** one on the start screen, set by `main.js`, and one for each ending, in `scene.js`.

## The sounds

Every sound has a caption in `scene.js`, so the app works with sound off.

| File | When it plays | Caption |
|---|---|---|
| `room-tone.wav` | Loops from the start | A low hum fills the room |
| `candle-crackle.wav` | Loops from the start | The candle crackles |
| `music-box.wav` | When the music box is wound | A music box plays a slow, off-key tune |
| `drawer-creak.wav` | When the drawer opens | The drawer creaks open |
| `key-clink.wav` | When the key is picked up | A key clinks |
| `door-unlock.wav` | When the door takes the key | A lock turns, and the door unlocks |
| `whisper.wav` | Once, when the ghost comes within 1.5 m | A whisper, close behind you |
| `heartbeat.wav` | Loops in the last 60 seconds | A heartbeat, slow and loud |

`assets/make-sounds.mjs` makes them: mono, 22,050 Hz, 16-bit `.wav` files from sine waves and seeded noise, about 1.3 MB in all. They're our own work, so there's nothing to credit. To make them again, run `node apps/escape-room/assets/make-sounds.mjs` from the repo folder. It makes the same files every time.

## Files

- `scene.js`: the whole study as plain data: the title, notice, calm mode, endings, the timer (300 seconds), the ghost, the room with its materials, furniture, lights, atmosphere and dust, the five objects and the sounds. A few small functions build the bookshelves and cobwebs. The result is still plain data.
- `main.js`: the four puzzle rules, when each sound plays, the ghost's view, the start screen's line of story and the candle timer.
- `index.html` and `style.css`: the page and the theme.
- `assets/`: the textures, the models, the sounds, and the script that makes the sounds. About 10 MB in all.

## Credits

All the textures and models are CC0 from [Poly Haven](https://polyhaven.com), downloaded at 1k with `tools/polyhaven.mjs`. CC0 needs no credit, and we give it anyway.

| File | Asset |
|---|---|
| `decrepit_wallpaper.jpg` | Decrepit Wallpaper by Rob Tuytel: https://polyhaven.com/a/decrepit_wallpaper |
| `old_wooden_floor_01.jpg` | Old Wooden Floor 01 by Charlotte Baglioni and Dario Barresi: https://polyhaven.com/a/old_wooden_floor_01 |
| `worn_cracked_plaster.jpg` | Worn Cracked Plaster by Amal Kumar: https://polyhaven.com/a/worn_cracked_plaster |
| `vintage_grandfather_clock_01.glb` | Vintage Grandfather Clock 01 by Yann Kervran and James Ray Cock: https://polyhaven.com/a/vintage_grandfather_clock_01 |
| `rockingchair_01.glb` | Rockingchair 01 by Jorge Camacho: https://polyhaven.com/a/Rockingchair_01 |
| `woodentable_01.glb` | Wooden Table 01 by Ethan Place: https://polyhaven.com/a/WoodenTable_01 |
| `fancy_picture_frame_01.glb` | Fancy Picture Frame 01 by Rob Tuytel and Rico Cilliers: https://polyhaven.com/a/fancy_picture_frame_01 |
| `ornate_mirror_01.glb` | Ornate Mirror 01 by James Ray Cock: https://polyhaven.com/a/ornate_mirror_01 |

`GothicCabinet_01` was downloaded too, and left out: at real size (1.72 × 2.36 × 1.13 m) it doesn't fit a 4 × 4 m room with the door, the window, the bookshelves and the ghost's corner.

The sounds are made by `assets/make-sounds.mjs` and need no credit.
