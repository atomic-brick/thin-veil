# Escape room

The Silent Study, the first app built on ThinVeil. The player calibrates in the middle of their real room and stands in a virtual Victorian study at night, lit by one candle and a little moonlight. They solve a short puzzle chain and escape through the door before the candle burns out, in 5 minutes. A ghost comes closer as time runs out, and if it does, she catches the player in a short, sudden scene. It's played standing still.

The start screen shows one line of story, the content notice ("Contains a ghost, darkness and a countdown. One sudden scare if you are caught. Calm mode turns it off.") and offers calm mode. In calm mode there's no countdown, so the player can't lose and nothing sudden can happen: the ghost stops at her corner and doesn't flicker, and there is no breath, no whisper from her, and no odd happenings. There is still no gore.

## How to play

Look around by moving the phone (or by dragging the mouse or pressing the arrow keys on a desktop). A label near the aiming ring names what you aim at and what to do with it.

1. Read the plaque below the portrait, straight ahead. It says: "She played her song every night".
2. Wind the music box on the desk. With the camera hand, pinch it, keep the pinch and turn your wrist, and the box turns with you. With touch or mouse, press on it and drag sideways, or tap it once per step. After a full turn of 4 steps, the locked desk drawer slides open.
3. Pinch and hold the brass key in the open drawer to pick it up.
4. Bring the key to the study door on your right and pinch to give it. The door slides open, and you escape.

If you offer the door anything else, or try the drawer or door while they're locked, a hint says what's wrong. The music box, drawer, key and door each have a very faint glow, so they can be found in the dark. The brass plaque has none: it is a dull, matte old brass, so the candle doesn't make it shine like a lamp. The portrait above it is an old dark oil painting: a worn frame, a cracked near-black canvas (the SDK's `plaster` texture, tinted dark brown) and a faint figure in dim browns.

## The room

The room is 4 × 2.8 × 4 m, centered on the calibration spot. You start facing the candle and the table, so the first view is the lit part of the room. `scene.js` writes the room with the door ahead (its "layout") and `turnLayout` turns the whole room a quarter turn, so everything stays lined up, including the mirror.

| Where | What |
|---|---|
| Ahead | A low table with the music box, a drawer box, a candle, a few books and a letter; the portrait and the plaque above it; an ornate mirror where the candle shows in it; and the grandfather clock, ahead on the right |
| Right | The study door in its frame, with a small warm wall sconce beside it, and a framed painting |
| Behind | Two bookshelves with rows of book spines, and the ghost's corner on the left |
| Left | The curtained window with moonlight behind it, and a rocking chair |

The walls are a worn wallpaper, the floor is old wooden boards and the ceiling is cracked plaster, all photographed textures tiled at life size. Cobwebs hang in the top corners. The bookshelves, the puzzle objects, the curtains and the rug are built-in shapes. The table has no drawer of its own, so the drawer is a small wooden box on its top.

## The look

The room uses photographed textures and models from Poly Haven (CC0), and the SDK's built-in shapes for the rest. The files are in `assets/`, and `tools/polyhaven.mjs` downloaded them (see `tools/README.md`).
- **Light:** the candle on the desk is the main light (a point light that flickers by 0.25 and casts the scene's one shadow, with a glow on the flame). A faint cold blue spot comes from the window. Two dim lights keep the room readable: a warm sconce beside the door, and a very faint, nearly neutral moonlight spill (intensity 0.05), weak enough that the floorboards still read as brown wood and not as blue. Neither casts a shadow or needs particles, so the room stays readable when the performance fallback ("Effects were turned down") turns shadows off and halves the particles. The floor is never black, and the ambient light is a little higher than before. The fog is dark blue-grey, the vignette is 0.6, and film grain is on. Dust drifts through the candlelight. Reduce motion makes the light steady and turns the grain off.
- **The ghost:** a pale woman with long dark hair and a long dress, made of shapes, which show only if the photo below can't. She is mostly solid (opacity 0.75, since a dark figure in a dark room needs it), floats slowly up and down, and flickers while you look straight at her. These are the watcher addon's `opacity`, `bob` and `flickerWhenSeen` settings in `scene.js`. Reduce motion turns the float and the flicker off, and calm mode turns the flicker off. `main.js` hands her the player's view with `app.addons.watcher.setOrientation(app.orientation)`, which she needs to know when she is looked at. Her outline is kept readable by a thin pale cold rim baked into the photo, so it shows in the room and in the mirror, since the photo is unlit and the candle can't light it. The watcher's own `glow` works only with shapes, so it isn't used. Behind her in her corner there is also a very faint, dark blue haze, one halo sprite, the `ghost-halo` object (the SDK's `glow` for objects), which `main.js` shows while she stands in the corner and hides when she moves on. See [The haunting](#the-haunting) for where she is, and when.
- **The photo ghost:** `assets/ghost.png` is a cut-out photo of a dark veiled figure (a PNG with a see-through background, 512 × 700 px: shrunk from the original, her black lifted to dark slate, with the thin pale rim added). `main.js` finds that file and adds `figure: { image: 'assets/ghost.png', height: 1.7 }` to the watcher's settings, and she becomes the photo: a plane that always faces you, unlit but fogged, with a slight cold tint. Her position is 0.1 m up, so her hem floats just above the floor. The mirror's reflection is the same photo. When she catches you, her hood and shoulders fill the view, from the same file. The shapes stay in `scene.js` to fall back on. The space draws it as a textured plane with alpha (see "Actors" in `sdk/space/README.md`). If the image can't be loaded, the shapes show and the console has a warning.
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
| `whisper.wav` | Once, when the ghost comes within 1.5 m. It comes from her, in 3D | A whisper, close behind you |
| `breath.wav` | Loops while she is within 3.5 m (until she is over 4.2 m). It comes from her, in 3D | Slow breathing, very close |
| `heartbeat.wav` | Loops in the last 60 seconds | A heartbeat, slow and loud |
| `heartbeat-fast.wav` | Replaces the slow heartbeat while she is within 3 m (until she is over 3.4 m) | Your heartbeat, fast |
| `music-box-notes.wav` | Now and then, by itself | The music box plays three notes by itself |
| `book-thud.wav` | When the book lands | A book thuds to the floor |
| `caught-whisper.wav` | When her face fills the view | A whisper in your ear |

`assets/make-sounds.mjs` makes them: mono, 22,050 Hz, 16-bit `.wav` files from sine waves and seeded noise, about 1.7 MB in all. They're our own work, so there's nothing to credit. To make them again, run `node apps/escape-room/assets/make-sounds.mjs` from the repo folder. It makes the same files every time.

## The haunting

She is the watcher addon, with `moveWhenUnseen`, `jerkyMotion`, `stages` and a `mirror` set in `scene.js`. She only moves while you aren't looking at her (more than 50° off where you look), and freezes, facing you, when you do. With the timer at 5:00:

| Time left | Where she is |
|---|---|
| 5:00 to 4:01 | Nowhere |
| 4:00 | Only in the mirror: her reflection is in the glass, and she isn't in the room |
| 3:00 | In her far corner (and the mirror shows her too) |
| 1:30 | Inside the room, 1.5 m from you |
| The last 30 s | 1.2 m behind you |

She is placed when the place and the one she leaves are out of view, so the way to see her is the mirror, and the way to meet her is to turn around too late. The reflection is not a real reflection: a second copy of her is drawn at the mirror image of her, over the scene, when you could see her in the glass from where you stand.

**As she nears** (all of it off in calm mode): from 4 m the candle dims, down to 40 percent, and flickers harder (the `candle` light, set with `setLight`). Under 3.5 m you hear her breath, from her. Under 3 m the heartbeat is the fast one, and on a phone that can vibrate, it pulses on each beat (not with Vibration off or reduce motion on). Within 1.5 m she whispers once.

**By themselves**, every 18 to 40 seconds once she is in the room: the music box plays three notes, or a book slides off the shelf and thuds to the floor (once).

**Caught.** When time runs out, the candle goes out, the view is black for 1 second, her face fills it for 1.5 seconds with a whisper, and then the ending shows. The face is drawn with CSS gradients, or is `assets/ghost.png` when that file is there. With calm mode or reduce motion, there is only a slow fade to black, with no face. `haunt.js` decides what and when, in plain functions that the tests run, and `main.js` does it.

**The YOU DIED screen.** After her face, the end screen is a full-screen black screen with a faint dark-red glow and a little grain (gradients, no image). "YOU DIED" is in Creepster, blood red (a gradient from `#c1121f` at the top of the letters to `#8b0000` at the bottom), with four thin red drips with round drops that grow under the letters once, over about 2 seconds, in CSS only. Under it, smaller: "The candle burned out. She found you.", then the usual buttons (the two report downloads and Play again), with the session report below. It is the scene's own `endings.timeout` text, and `style.css` dresses it when `main.js` has put `study-caught` on the body, so the win ending is unchanged. No gore: text and drips only.
- **Calm mode:** no "YOU DIED". The screen keeps the normal look and font, and `main.js` changes its words to "The candle burned out." The player can't lose in calm mode, since there is no countdown, so this is a safety net.
- **Reduce motion** (the app's setting or the device's): the same red text and drips, already grown, with no animation.
- **The font:** `assets/fonts/Creepster-Regular.ttf` (66 KB), loaded with `@font-face` from our own site, so the page's policy (`default-src 'self'`) already allows it. `main.js` asks for it when the page starts, so it is ready when the screen opens. If it can't load, the title is in Georgia. Its license is in `assets/fonts/OFL.txt`, next to it. The red on black is large text, so it meets the 3:1 contrast for large text (the brighter top of the letters is 3.4:1), not the 4.5:1 of body text.

## Files

- `scene.js`: the whole study as plain data: the title, notice, calm mode, endings, the timer (300 seconds), the ghost, the room with its materials, furniture, lights, atmosphere and dust, the five objects and the sounds. A few small functions build the bookshelves and cobwebs. The result is still plain data.
- `main.js`: the four puzzle rules, when each sound plays, the ghost's view, the haunting, the caught ending, the start screen's line of story and the candle timer.
- `haunt.js`: what the haunting does, as plain functions of numbers (how dim the candle is at a distance, which heartbeat, when something odd happens, the plan for the caught ending).
- `index.html` and `style.css`: the page and the theme.
- `assets/`: the textures, the models, the sounds, the ghost photo, the font in `fonts/`, and the script that makes the sounds. `npm run check` prints the size of the models, textures and sounds, which it keeps under 10 MB.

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

Ghost figure: Pixabay, Pixabay Content License (`ghost.png`, resized and tinted for this app).

Font: Creepster by Font Diner (Google Fonts), SIL Open Font License 1.1, in `assets/fonts/` with its `OFL.txt`. It is used only for "YOU DIED".

The sounds are made by `assets/make-sounds.mjs` and need no credit.
