---
inclusion: always
---

# ThinVeil: product

## What it is
ThinVeil is a browser SDK that turns a phone into a window into a virtual space. The player stands in their real room, looks around by moving the phone, walks by taking real steps, and interacts with virtual objects using their hand in front of the camera.

## Who it's for
Developers who want to build phone-based experiences in a virtual space, such as games, tours, training or education, without writing sensor, motion or computer-vision code.

## Who provides what
- The developer provides the virtual space (its background, look and objects) and what happens when the player interacts. An app describes its space in `scene.js`, as one scene or several, and reacts to SDK events in `main.js`.
- The SDK provides everything else: the sensors, calibration, movement, hand input and object interaction.

## Components
- **calibration:** the player stands in the center of their real room and taps Calibrate, or holds still for 2 seconds. Using the gyroscope and motion sensors, the SDK records the current heading as "forward" and the current tilt as "level". The center is the player's position by their word, not measured. Recalibrating resets drift at any time. The compass is optional and only helps with drift.
- **orientation:** the player looks around by moving the phone. On desktop, dragging with the mouse or pressing the arrow keys looks around. On phones, dragging with a finger does too, in seated play.
- **steps:** detects steps from the accelerometer and tracks the player's position.
- **hand:** hand gestures seen by the camera. Every gesture has a touch and mouse fallback.
  - tap (quick pinch): select
  - hold (pinch and keep): pick up
  - use (wrist turn, or bring to a target while holding): use
  - release (open hand): let go
- **space:** the virtual space, its room, background and objects, and the sounds it plays. The room is the built-in room, or a room scanned with a phone app and exported as `.glb`, with its walls set in `scene.js`. An app can have several scenes, and the player picks one from a scenario menu. Object abilities: pick up, accept, turn, open, clue and use (used over time with a held object, such as an extinguisher on a fire). An object can also reject an item with a hint, which apps hear as `object:rejected`.
- **events:** the events the SDK reports to apps.
- **ui:** the SDK's screens: start, scenario menu, calibrate, permission, messages and tips, captions, loading, errors and end. The end screen can show a session report: time, task steps, mistakes, hints and walking. The player can download it as JSON or CSV on the device, and nothing is sent. An app can set the end screen's title and text, and a pause before it, in `scene.js` (`endings`).
- **addons:** optional extras, kept separate from the core. An app switches them on in `scene.js`. Two so far: a timer and a watcher character.

## Hand input and privacy
- Phones use the rear camera. On desktop the mouse is the default, and webcam hand mode is opt-in and mirrored.
- Hand tracking loads only when it's needed: after calibration, when the player turns on hand mode or the app first needs it. Never on page load. A small loading indicator shows progress. Touch and mouse work fully until it's ready, and if it fails.
- The SDK asks for camera permission only at that moment, after this one-line explanation: "Your camera is processed on your device. This app sends nothing, and your browser blocks it from contacting any other site."
- Camera frames are processed on the device only, and never stored or sent. The camera image is never shown on screen.
- Hand marker: a visible marker in the scene, such as a soft ghostly hand or a cursor. It changes clearly, in shape as well as color, when a pinch is detected and when an object is held. It fades out when the hand leaves the camera's view.
- Low light: if tracking is lost often or confidence stays low, show "More light helps hand tracking" and remind the player that touch or mouse always works.
- The camera stops when the tab is hidden or the game ends.

## Accessibility and comfort
- **Seated play:** the start screen offers "Play seated". It turns on drag to look. In apps where the player walks, it also shows a hold-to-walk button that moves the player the way they're facing. These controls turn on automatically when motion sensors are missing. On desktop, mouse drag and the arrow keys look around, and in walking apps the WASD keys walk.
- **Screens:** real buttons that work with a keyboard and a screen reader. Tips are announced to screen readers. Text is at least 16 px, contrast is at least 4.5:1, and touch targets are at least 44 × 44 px.
- **Flashes and motion:** nothing flashes more than three times a second. With the device's reduce-motion setting on, sudden effects such as shakes or lunges become fades.
- **Captions:** every sound that carries meaning, such as the ghost, whispers, a lock clicking or time running out, shows a short caption, so apps work with the sound off. Each sound in `scene.js` has a required caption, which the SDK shows whenever the sound plays.
- **Content notice:** spooky apps and Fire Drill show a one-line content notice on the start screen. Its text is set in `scene.js`.
- **Calm mode:** spooky apps offer it on the start screen. An app that doesn't offer it shows no calm toggle, and calm mode is off. It keeps the story but turns off the scariest effects (no sudden scare at the end, a ghost who never goes past her corner and doesn't flicker, no breath or whisper from her, no odd happenings) and removes the countdown, so the player can't lose. The SDK tells the app and its addons when calm mode is on. With the device's reduce-motion setting on, the sudden scare is a gentle fade too, even outside calm mode.
- **Pressure mode:** the settings of an addon in `scene.js` can have `optional: { label, default }`, which adds a toggle with that label to the start screen. Fire Drill uses it for its timer: it has no calm mode, and its timer is a Pressure mode toggle, off to start with, so the countdown runs only when the player turns it on. With it off, the player can't run out of time, and a wrong choice is only a hint and a mistake.
- **Player settings:** calm mode (where offered), seated play, sound on or off, and an app's own toggles, such as Pressure mode, all on the start screen. They may be remembered on the device with localStorage, separately for each app. Nothing is sent.

## Apps
- **Escape room** (`apps/escape-room/`): the player calibrates in the middle of their real room and stands in a virtual locked room. It's played standing still. The player must solve puzzles and escape before a deadline. A ghost watches, and comes closer as time runs down. She only moves while the player isn't looking at her, and freezes, facing them, when they do. She is hidden at first, then only in a mirror, then in her corner, then inside the room, and in the last 30 seconds behind the player (stages set in `scene.js`). As she nears, the candle dims and flickers, the heartbeat quickens and her breath is heard from her. If time runs out, she catches them in one short, sudden scare: the candle goes out, the view is black for a second, her face fills it for a second and a half with a whisper, and then the ending shows. That is the only sudden scare in the app, there is no gore, and calm mode and reduce motion turn it into a gentle fade. The content notice says so: "Contains a ghost, darkness and a countdown. One sudden scare if you are caught. Calm mode turns it off." It offers calm mode.
- **Fire Drill** (`apps/fire-drill/`): fire safety training. Its scenarios share one room, and the player walks around it.
  - Scenario 1, small fire (must ship): walk to the extinguisher, pick it up, then PASS: Pull the pin, Aim at the base, Squeeze, Sweep.
  - Scenario 2, kitchen grease fire (ships if scenario 1 is done): choose the lid or the fire blanket, not the water jug, cover the pan, and turn the stove off.
  - Scenario 3, electrical fire (only if scenarios 1 and 2 are done by Dec 2 evening): open the breaker box, switch it off, choose CO2, not water, then PASS.
  - A gas leak scenario is for after the hackathon.
  - Fire Drill has no calm mode. Its timer is optional: a Pressure mode toggle on the start screen, off to start with, and the countdown runs only when it's on. A wrong choice shows a calm hint and counts as a mistake, never a scare.
  - Every sound has a caption, flames stay within 3 flashes per second, and the start screen shows a short content notice about fire.
  - The end screen shows a session report: time, task steps, mistakes, hints and walking. The player can download it as JSON or CSV on the device. Nothing is sent.
  - The room is the default built-in room, or a real room scanned with a phone app and exported as `.glb`, with its walls set in `scene.js`. Using a scan of a real room in the demo is a stretch goal for Dec 3 morning.

## New-app interview
- `/new-experience-interview` runs `.kiro/steering/new-experience-interview.md`, a manual steering file. Kiro interviews the developer one question at a time, confirms a summary, writes the app's spec, and after the spec is approved creates the app and its test.
- It takes the scene format from the SDK and never invents fields. Until the SDK defines a scene format, it stops after the app's spec.
- Keep the scene format and helpers easy to generate and read.

## Out of scope for this version
- No server: no backend, accounts, analytics or saved game progress. Only the player's settings are stored, on the device. The session report is saved only when the player downloads it.
- No camera image on screen and no AR. The space is fully virtual. No WebXR.
- One player per app, and no multiplayer.
- No physics engine. Objects move only through their abilities.
- Portrait only on phones. In landscape, the app asks the player to turn the phone upright. Desktop works with any window shape.
- English only.

## Hackathon
- Kiroween 2026, Skeleton Crew category.
- Deadline: Dec 4, 2026, 2:00 PM PT, which is Dec 5, 3:30 AM in UTC+5:30.
- Rules to meet:
  - `/.kiro` at the repo root with `specs/`, `hooks/` and `steering/`, never listed in `.gitignore`
  - an open-source license at the root (MIT, in `LICENSE`)
  - `README.md` at the root
  - two separate folders for the two separate apps built on the SDK
  - deployable as a static site to GitHub Pages, with relative paths only

## Schedule (UTC+5:30)
- **Nov 30:** all SDK components are built in parallel, each in its own git worktree and branch, with its own pull request: orientation (with calibration), steps, hand, space, and events and ui (with the timer addon).
- **Dec 1:** merge them, then integration (`sdk/index.js`, the scene check, README and KIRO_USAGE.md), then the escape room.
- **Dec 2:** the watcher addon, then Fire Drill: scenario 1, then 2, then 3.
- **Dec 3 morning:** the real-room stretch goal, and phone testing.
- **Dec 3, 12:00 PM:** code freeze. After that, only bug fixes, README, KIRO_USAGE.md, the demo video and the Devpost submission.
- **Dec 4, 9:00 PM:** final submission target, 6.5 hours before the deadline.

## If we fall behind
Tell the user what to cut, following this order. Ask the user before making cut 7, 8 or 9.

Never cut:
- calibration, and orientation with drag to look
- space with the abilities both apps use, and events
- touch and mouse input
- hand gestures on phones, which both apps need
- seated play: drag and the arrow keys to look, and the hold-to-walk button and WASD to walk
- the start, permission, error and end screens
- both apps, including Fire Drill's scenario 1
- the checks that keep the live site working: import map hash, inline code, imports and syntax
- README, KIRO_USAGE.md, the demo video and the submission

Cut order, first to last:
1. Desktop webcam hand mode. The mouse stays.
2. The compass drift helper and hold-still calibration. Tapping Calibrate stays.
3. The low-light tip and the in-app browser message. The "not supported" message stays.
4. Hand recording in the recorder. Hand tests stay synthetic.
5. The watcher's animations, and the sudden scare. The ghost still sits in its corner, and when time runs out the view fades slowly to black.
6. The real-room scan in the demo. The demo uses the built-in room.
7. Fire Drill's scenario 3, the electrical fire.
8. Walking by real steps. The hold-to-walk button and WASD stay.
9. Fire Drill's scenario 2, the kitchen grease fire.
