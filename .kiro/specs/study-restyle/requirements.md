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

## 8. A realistic room (new direction)

As a player, I want the study to look like a real old room, not a room of boxes.

1. `tools/polyhaven.mjs <asset-id> <out-folder> [--texture]` SHALL download a Poly Haven (CC0) model, pack its 1k glTF and every file it includes into one binary `.glb`, or with `--texture` download only the 1k Diffuse `.jpg`, and print the file size and a CC0 credit line. It SHALL use no dependencies and no network in its tests.
2. WHEN the study loads THEN the walls, floor and ceiling SHALL use the textures `decrepit_wallpaper`, `old_wooden_floor_01` and `worn_cracked_plaster`, tiled so the pattern is as big as in life.
3. WHEN the study loads THEN the grandfather clock, an armchair-sized rocking chair, a table, a gothic cabinet, a picture frame and an ornate mirror SHALL be Poly Haven models at real size, standing on the floor or hanging on a wall. The mirror SHALL hang where the candle reflects in it.
4. The coloured-spine bookshelf, the candle and every puzzle object SHALL stay where the player can find them. The desk drawer SHALL still line up with the table it sits in, or stay a shape on top of it.
5. The app's models, textures and sounds SHALL stay around 10 MB in total. IF they go over THEN the cabinet SHALL be dropped first.
6. The app README SHALL credit every Poly Haven asset.

## 9. A photo ghost

As a developer, I want the watcher to show a cut-out photo, so a real ghost image can replace the shapes.

1. WHEN `addons.watcher.figure` is `{ image, height }` THEN the watcher SHALL show that `.png` or `.webp` as a cut-out on a plane, `height` metres tall, that always turns to face the player around the vertical axis.
2. The image SHALL be unlit, fogged like the scene, edge-cut with an alpha test, and tinted slightly cold. `opacity`, `bob` and `flickerWhenSeen` SHALL work on it as on the shapes.
3. WHEN `figure` is wrong THEN `watcherProblems` SHALL say which field, and how to fix it.
4. The study SHALL use the photo ghost only if `apps/escape-room/assets/ghost.png` exists. Otherwise it SHALL keep the shape ghost, with one soft additive halo sprite instead of the nested glow shells.

## 10. Smaller fixes

1. The picture frame's plate SHALL NOT glow.
2. WHILE an object that accepts an item is locked and the player isn't holding that item THEN its aiming label SHALL read "<Name>: locked, needs the <item>", such as "Study door: locked, needs the brass key". The label SHALL still read "pinch to give the brass key" while the player holds the key.

## 11. A ghost that is scary (new direction)

As a player, I want the ghost to threaten me, and as a developer I want generic watcher settings that do it.

1. WHEN `moveWhenUnseen` is on THEN the watcher SHALL move only while she is more than 50° off the player's look direction, and WHILE she is in view she SHALL freeze, facing the player.
2. WHEN `jerkyMotion` is on and she moves in view THEN she SHALL move in sudden small snaps, one every 0.3 to 0.8 s, with a slow head tilt, instead of gliding. WHEN reduce motion is on THEN she SHALL NOT snap or tilt, and SHALL NOT move in view at all.
3. WHEN `stages` are set THEN she SHALL be hidden until the first stage, and at each stage, counted in seconds left, be placed at its position (`'behind'` is 1.2 m behind the player) WHEN that spot and her old spot are out of view. A stage with `calm: false` SHALL be skipped in calm mode.
4. WHEN `mirror` is set THEN a second figure SHALL show her reflection, placed mirrored behind the mirror plane and drawn over the scene, only while the line from the player's eyes to it crosses the mirror's glass. A stage `'mirror'` SHALL show her only there.
5. Lights MAY have an `id`, and an action `setLight(id, { intensity, flicker })` SHALL change a light's brightness and flicker at any time. The watcher SHALL emit `watcher:distance { metres }` four times a second while she is in the room.
6. A sound with `at: 'watcher'` SHALL follow her position, panned in 3D (HRTF).

## 12. The study, haunted (new direction)

1. WHEN the timer has 4:00 left THEN she SHALL appear only in the mirror. At 3:00 she SHALL stand in her far corner, at 1:30 inside the room, and in the last 30 s behind the player. Before 4:00 she SHALL be hidden.
2. WHILE she is near THEN the candle SHALL dim to 40 percent and flicker harder, the heartbeat SHALL be faster below 3 m, the phone SHALL pulse on each beat, and her whisper and breath SHALL be 3D sounds from her. At random moments the music box SHALL play 3 notes by itself and a book SHALL fall, with a thud.
3. WHEN time runs out THEN the candle SHALL go out, the view SHALL be black for 1 s, her face SHALL fill the view for 1.5 s with a whisper, and then the ending text SHALL show. With calm mode or reduce motion on, that SHALL be a gentle fade instead. In calm mode there SHALL be no stages after the corner, and no 3D whispers or breath.
4. The content notice SHALL read "Contains a ghost, darkness and a countdown. One sudden scare if you are caught. Calm mode turns it off."


