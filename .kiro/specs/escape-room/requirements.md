# Escape room: requirements

The escape room app in `apps/escape-room/`, written from the new-app interview. The player stands in a Victorian study at night, solves a short puzzle chain and escapes through the door before the candle burns out, while a ghost watches from a corner. Everything is built-in shapes and colours, with no model, image or sound files in this version.

The app files wait for `sdk/index.js`, which doesn't exist yet, and for the `endings` option in `scene.js`, which the integration pull request is adding to the SDK. The ghost also waits for the watcher addon, which has no spec yet.

## 1. The study

**User story:** As a player, I want to stand in a quiet Victorian study at night, so that the room feels spooky but calm.

- 1.1 `scene.js` SHALL export one scene, `study`, titled "The study", in a plain room, with no model, image or sound files.
- 1.2 The study SHALL look dim and candlelit: dark walls and floor, low ambient light, and one warm point light near the desk.
- 1.3 The room SHALL have furniture shapes that the player can't target: the desk, the portrait, the grandfather clock and the bookshelves.
- 1.4 The app SHALL be played standing still, so `scene.js` SHALL NOT set `walking`, and every object SHALL be within the default reach of 3 m from the calibration spot.

## 2. The puzzle

**User story:** As a player, I want a short chain of clues and objects, so that I can work out how to open the door.

- 2.1 The five objects SHALL be coloured built-in shapes: the portrait plaque, the music box, the desk drawer, the brass key and the study door.
- 2.2 WHEN the player taps the portrait plaque THEN the app SHALL show its clue, "She played her song every night".
- 2.3 The music box SHALL turn through 4 steps, one per tap or wrist turn. WHEN it has turned all the way round once (`object:turned` with `value` 0) THEN `main.js` SHALL open the desk drawer, only the first time.
- 2.4 The desk drawer SHALL start locked, with the hint "It's locked.", and SHALL slide toward the player when `main.js` opens it.
- 2.5 The brass key SHALL start hidden in the drawer. WHEN the drawer opens (`object:opened`) THEN `main.js` SHALL show the key, and the player SHALL be able to pick it up.
- 2.6 The study door SHALL start locked, with the hint "Locked. Maybe a key fits.", and SHALL accept the brass key, with the same text as its hint for anything else offered.
- 2.7 WHEN the door accepts the key THEN `main.js` SHALL slide the door open. WHEN the door has opened THEN `main.js` SHALL end the game with a win.

## 3. Time limit and the end screen

**User story:** As a player, I want five minutes before the candle burns out, so that there's gentle pressure.

- 3.1 `scene.js` SHALL switch on the timer addon with 300 seconds.
- 3.2 WHEN the game ends with a win THEN the end screen SHALL show the title "You escaped" and the text "The door slides open. You're free."
- 3.3 WHEN time runs out THEN the timer SHALL end the game with `timeout`, and the end screen SHALL show the title "Time's up" and the text "The candle goes out. She's beside you now."
- 3.4 `scene.js` SHALL set both endings in `endings`, with `delaySeconds: 2.5`, so the end screen opens 2.5 seconds after the game ends and the ghost's 2-second glide plays first.

## 4. The ghost

**User story:** As a player, I want a ghost who watches me but never jumps out, so that the room feels haunted without a jump scare.

- 4.1 The watcher addon SHALL show a pale woman in a long grey dress, made of simple shapes, in the far corner opposite the door.
- 4.2 WHILE time is left, she SHALL only turn slowly to face the player.
- 4.3 WHEN time runs out THEN she SHALL glide toward the player over 2 seconds, with no loud sound and no jump scare.
- 4.4 WHILE calm mode is on, she SHALL stay in her corner and SHALL NOT turn.
- 4.5 `scene.js` SHALL switch the watcher on only once the watcher addon exists, with the settings its spec defines.

## 5. Start screen and calm mode

**User story:** As a player, I want to know what's in the app before I start, and to play without pressure if I prefer.

- 5.1 `scene.js` SHALL set the title "The Silent Study" and the notice "Contains a ghost, darkness and a countdown. No gore and no jump scares."
- 5.2 `scene.js` SHALL set `calmMode: true`, so the start screen offers calm mode. WHILE calm mode is on, there SHALL be no countdown, so the player can't lose.

## 6. Files and checks

**User story:** As the developer, I want the app to follow the repo's rules, so that it works on the live site.

- 6.1 `apps/escape-room/` SHALL have `index.html`, `scene.js`, `main.js`, `style.css`, `README.md` and `assets/`, following structure.md and the CSP in tech.md.
- 6.2 `tests/escape-room.test.mjs` SHALL import `scene.js`, check that `validateScene` finds no problems, and check the objects, their abilities, the hint, clue and end texts, and the timer setting against this spec.
- 6.3 The app's README SHALL list real models and sounds as optional later upgrades, each sound with a caption.
- 6.4 `npm test` and `npm run check` SHALL pass.
