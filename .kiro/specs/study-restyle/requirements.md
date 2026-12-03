# The Silent Study restyle: requirements

Make the escape room look and sound haunting with the SDK features on main: atmosphere, flickering lights, texture presets, glow, particles, twist, the aiming label, haptics and the coach. Only `apps/escape-room/` changes. The SDK and `tests/` stay as they are, so `tests/escape-room.test.mjs` keeps passing unchanged.

## 1. Light and air

As a player, I want the study near-dark and lit by one candle, so it feels like night.

1. WHEN the study loads THEN the app SHALL light it mainly with one warm point light at the candle on the desk, with `flicker.amount` 0.25, `castShadow: true`, and a glow halo on the flame.
2. WHEN the study loads THEN the app SHALL add a faint cold blue spot light from the window side.
3. WHEN the study loads THEN the app SHALL show dark blue-grey fog, a vignette of 0.6 and film grain.
4. WHEN the study loads THEN the app SHALL show slow dust drifting through the candlelight.

## 2. Surfaces and furniture

As a player, I want an old, lived-in room where I can still find what matters.

1. WHEN the study loads THEN the walls SHALL be deep green damask wallpaper, the floor dark floorboards and the ceiling plaster.
2. WHEN the study loads THEN the desk and bookshelves SHALL be wood and the armchair fabric.
3. WHEN the study loads THEN the room SHALL have bookshelves with rows of book spines in varied dark colours, a curtained window with moonlight behind it, a picture frame, a rug, a grandfather clock and cobwebs in the corners.
4. WHEN the study loads THEN the plaque, music box, drawer, key and door SHALL each have a faint glow, so they can be found in the dark.

## 3. The ghost

As a player, I want the ghost to feel like a ghost and still read clearly as a woman.

1. WHEN the ghost shows THEN she SHALL be pale and translucent (opacity about 0.5), with a soft cold-blue glow, and a dark silhouette of long hair, a dress and hands. The watcher addon's new settings `opacity`, `glow`, `bob` and `flickerWhenSeen` SHALL provide this, with no drawing from `main.js`.
2. WHILE reduce motion is off THEN she SHALL drift slowly up and down.
3. WHILE the player looks straight at her and reduce motion is off THEN she SHALL flicker smoothly, at no more than 3 changes a second.
4. WHILE reduce motion is on THEN she SHALL neither drift nor flicker.
5. WHEN calm mode is on THEN she SHALL NOT flicker.
6. The watcher addon SHALL still decide where she stands, how she turns, and her approach when time runs out.

## 4. Gestures

As a player, I want each puzzle object to take a natural gesture.

1. WHEN the player aims at the music box THEN a pinch and twist (or a sideways drag) SHALL turn it live.
2. WHEN the player aims at the key THEN a pinch and hold SHALL pick it up.
3. WHEN the player brings the key to the door THEN the door SHALL accept it and open.
4. WHEN the player aims at any puzzle object THEN the aiming label SHALL read as a short, natural instruction.

## 5. Sound

As a player, I want sound that sets the mood, and captions for all of it.

1. The app SHALL include `assets/make-sounds.mjs`, a Node script with no dependencies that writes small mono 22,050 Hz `.wav` files: room tone (loop), candle crackle (loop), a music box melody, a drawer creak, a key clink, a door unlock, a whisper and a heartbeat (loop). Together they SHALL be under 2 MB.
2. WHEN the study loads THEN the room tone and candle loops SHALL play.
3. WHEN the player starts winding the music box, or it turns a step, THEN the melody SHALL play.
4. WHEN the drawer opens, the key is picked up, or the door takes the key THEN the matching sound SHALL play.
5. WHEN the ghost comes within 1.5 m of the player THEN the whisper SHALL play, once per game.
6. WHILE 60 seconds or less are left on the timer THEN the heartbeat SHALL loop, and it SHALL stop when the game ends.
7. WHEN any of these sounds plays THEN its caption SHALL show, through `sound:played`.
8. WHEN the player turns sound off THEN the app's sounds SHALL go silent, and captions SHALL still show.

## 6. Look of the screens

As a player, I want the screens to match the room.

1. The app SHALL theme the SDK's screens, the timer and the coach through their CSS variables: near-black backgrounds, warm parchment text and surfaces, a candle-gold accent, serif headings (Georgia or the system serif, no web fonts) and a soft text shadow, with text contrast of at least 4.5:1.
2. WHEN the start screen shows THEN it SHALL show the title, one eerie line of story and the content notice.
3. WHEN the game ends THEN the end screen SHALL show a short story line for escaping and for being caught.
4. WHILE the timer runs THEN it SHALL look like a candle that burns down with the time left.

## 7. Checks

1. `npm test` and `npm run check` SHALL pass.
2. The app README SHALL describe the new look, the sounds and how to remake them.
