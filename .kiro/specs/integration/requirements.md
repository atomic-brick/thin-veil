# Integration: requirements

## Introduction

This spec joins the SDK components into the one file apps import, `sdk/index.js`. It also adds the feature check in `sdk/support.js`, the scene check, a test page that runs the whole flow, and the root landing page, and it makes the fixes the components' integration notes ask for. It follows `.kiro/specs/{orientation,steps,events-ui,space}/integration-notes.md`.

Out of scope: hand tracking (the hand branch is open, so a small touch and mouse fallback stands in for it), the watcher addon, the apps themselves, changes to `sdk/space/` and `sdk/hand/`, and moving helpers into `sdk/shared/`. The notes say to move them later, once a second component needs them.

## Requirements

### Requirement 1: Feature check

**User story:** As a player on a browser that can't run ThinVeil, I want to be told why, instead of seeing a blank page.

1. WHEN a page loads `sdk/support.js` THEN it SHALL check for WebGL2, import maps and ES modules, using no modules itself.
2. WHEN any of them is missing THEN it SHALL show a message that ThinVeil can't run in this browser, naming what's missing and suggesting current Chrome, Edge, Firefox or Safari.
3. WHEN the check fails THEN `startApp()` SHALL not start the app.

### Requirement 2: One call starts an app

**User story:** As an app developer, I want one call in `main.js` that runs the whole experience.

1. `sdk/index.js` SHALL export `startApp({ scene, rules, container })`, and it SHALL be the only file apps import.
2. WHEN `startApp()` runs THEN it SHALL create the events bus, the settings, the ui, the session report, orientation, calibration, the space, the addons in `scene.addons`, and movement, but movement only when `scene.walking` is true.
3. WHEN `scene.js` is invalid THEN the error screen SHALL list each problem with where it is, and nothing else SHALL start.
4. WHEN `scene.addons` names an addon that doesn't exist, such as the watcher today, THEN the error screen SHALL name it and say how to fix it.
5. Each addon SHALL start with `start(sdk, settings)`, where `sdk` gives it the events bus, the settings, the scene and the rule helpers.

### Requirement 3: The flow

**User story:** As a player, I want to go from the start screen to play to the report without any setup.

1. The start screen SHALL show the title, the privacy message, the content notice from `scene.notice`, and calm mode when `scene.calmMode` is true.
2. WHEN the player taps Start THEN the SDK SHALL ask for motion permission in that tap, then show the calibration prompt.
3. WHEN the player taps Calibrate in an app with one scene THEN the SDK SHALL calibrate and start the space in that tap, so sound can play, and show the loading indicator until `scene:loaded`.
4. WHEN the app has several scenes THEN after calibration the SDK SHALL show the scenario menu, and the player's pick SHALL start that scene, or load it when the space is already running.
5. WHEN a sound plays THEN its caption SHALL show.
6. WHEN the game ends THEN the end screen SHALL show the session report, with "Back to scenarios" in apps with several scenes.
7. WHEN the space fails to start or load a scene THEN the error screen SHALL show the reason.

### Requirement 4: Rules for apps

**User story:** As an app developer, I want to write `on('object:accepted', 'lock', () => open('door'))` in `main.js`.

1. `sdk/index.js` SHALL re-export `on`, `show`, `hide`, `open`, `setText` and `endGame`.
2. WHEN `on()` is called before `startApp()` THEN the rule SHALL be kept and added when the app starts.
3. WHEN an action is called before the space has started THEN it SHALL throw an error that says so.
4. `startApp({ rules })` SHALL also accept a function, called once with the helpers.

### Requirement 5: Input until hand tracking arrives

**User story:** As a player on any device, I want to tap and hold objects with touch or the mouse.

1. WHEN the player presses and lifts within 400 ms without moving more than 8 px THEN the SDK SHALL emit `hand:tapped`.
2. WHEN the player keeps a press for 400 ms without moving more than 8 px THEN the SDK SHALL emit `hand:held`.
3. WHEN the press moves more than 8 px THEN it SHALL count as a drag to look, not a tap or a hold.
4. `sdk/index.js` SHALL mark one place where the hand component plugs in later, replacing this fallback.

### Requirement 6: Fixes from the integration notes

1. The ui SHALL show hints only from `hint:shown`. `ui.showHint(text)` SHALL emit `hint:shown { text }`, and the hint SHALL show once.
2. The report SHALL count mistakes from `object:rejected`, clues read from `hint:shown` with `kind: 'clue'`, and other hints from `hint:shown` without kind `rejected`. No event SHALL count twice.
3. The settings SHALL include `sound`.
4. Movement SHALL have `setBounds(bounds)` and `setPosition(point)`.
5. WHEN `scene:loaded` arrives THEN `sdk/index.js` SHALL give movement the space's walking area and put the player back at the center.

### Requirement 7: Scene check

1. WHEN `npm run check` runs THEN it SHALL validate each `apps/<app>/scene.js` with the space's `validateScene`, with exact-case file lookups and the addon folders.
2. WHEN `scene.js` can't be imported, or has no `scene` export THEN the check SHALL report it.
3. WHEN an addon has a settings check, as the timer does THEN the check SHALL report its problems.
4. The asset size note and warning SHALL stay as they are.

### Requirement 8: Test page and landing page

1. `tests/fixtures/sdk-demo/` SHALL be a page with a small scene made of built-in shapes, run with the real `sdk/index.js`.
2. A headless Edge or Chrome script SHALL run the whole flow on it with real clicks, drags and presses, and print each check.
3. `npm test` SHALL check that the demo page passes the CSP, inline code, paths and imports checks, and that its scene is valid.
4. The root `index.html` SHALL be a landing page titled ThinVeil, with a CSP that allows only what it uses, and it SHALL list both apps.

### Requirement 9: Docs

1. `product.md` SHALL list `use` among the object abilities.
2. `README.md` SHALL have a short "Using the SDK" section with a minimal example.
3. `KIRO_USAGE.md` SHALL have an entry for integration.
