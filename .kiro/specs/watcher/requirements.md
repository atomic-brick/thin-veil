# Watcher addon: requirements

An optional addon: a character in the scene that watches the player, such as the escape room's ghost. When time runs out, it comes toward the player in a slow reveal. Like the timer, it exports `start(sdk, settings)` and uses only the SDK's public API.

## 1. Settings

**User story:** As a developer, I want to describe the watcher in `scene.js`, so I can make a simple figure without any model file.

1.1 The settings SHALL have a `position` ([x, y, z] in metres, where the figure stands) and a look: either `parts`, a list of built-in shapes (`{ shape, size, color, position, rotation }`, with `position` the part's center from the figure's feet), or a `model` ('assets/....glb').
1.2 The settings MAY have `turnToPlayer` (true or false, default false) and `approach` (`{ seconds }`, default `{ seconds: 2 }`, or `false` for none).
1.3 WHEN `watcherProblems(settings)` runs THEN it SHALL return every problem, each with the field and how to fix it: unknown fields (with the closest name), a missing or bad `position`, both or neither of `parts` and `model`, an empty `parts`, an unknown shape, a bad `size` (a plane has exactly one 0), a bad `color` or `rotation`, a `model` path outside `assets/` or not `.glb`, and a bad `turnToPlayer` or `approach`.
1.4 WHEN `start(sdk, settings)` gets settings with problems THEN it SHALL reject with an error that lists them all.

## 2. Watching

**User story:** As a player, I want the watcher to stand in its place and keep its eyes on me, slowly.

2.1 WHEN the watcher starts THEN it SHALL stand at its `position`, facing the calibration spot.
2.2 WHILE `turnToPlayer` is on, it SHALL turn toward the player's position, along the shorter way round, by at most 30° per second.
2.3 Turning SHALL use frame times, and a frame longer than 0.1 s SHALL count as 0.1 s, so the watcher never jumps after a tab switch.

## 3. The approach

**User story:** As a player whose time ran out, I want the watcher to come to me slowly, never as a jump scare.

3.1 WHEN `game:ended` arrives with `result: 'timeout'` and the approach is on THEN the watcher SHALL glide from where it is to the point 0.8 m from the player on the line between them, over `approach.seconds`. It SHALL turn to face the player on the way and after it stops, still by at most 30° per second.
3.2 The glide SHALL start and stop smoothly: its speed SHALL be 0 at both ends, with no sudden movement.
3.3 IF the watcher is already within 0.8 m of the player THEN it SHALL stay where it is and turn to face the player.
3.4 WHEN the approach ends THEN the addon SHALL emit `watcher:approached { arrived }`, once: `arrived` is true when it reached the stop point, and false when calm mode stopped it. The app or the ui can show the end screen after it.
3.5 The watcher SHALL never play a sound.
3.6 A second `game:ended` during or after the approach, or a `game:ended` with another result, SHALL change nothing.
3.7 WHEN `scene:loaded` arrives THEN the watcher SHALL be back in its place, facing the calibration spot, fully visible.

## 4. Calm mode and reduce motion

**User story:** As a player who chose calm mode or reduced motion, I want a softer watcher.

4.1 WHILE calm mode is on (`sdk.settings.calm`, then `ui:setting-changed { name: 'calm' }`), the watcher SHALL NOT turn and SHALL NOT approach. Calm mode turning on during an approach SHALL stop it where it is.
4.2 WHILE reduce motion is on (`sdk.settings.reduceMotion`, or the device setting when that's missing, then `ui:setting-changed { name: 'reduceMotion' }`), the watcher SHALL NOT turn.
4.3 WHEN the approach starts with reduce motion on THEN the watcher SHALL fade out in its place over the first third of `approach.seconds`, then fade in at the stop point, facing the player, over the rest. It SHALL never move while it can be seen.

## 5. The addon

**User story:** As the developer wiring the SDK, I want the watcher to follow the timer's pattern and need only the public API.

5.1 `start(sdk, settings)` SHALL return a Promise of `{ stop, getPose }`. `getPose()` SHALL return `{ position, yaw, opacity }`.
5.2 The addon SHALL need `sdk.events` and `sdk.space.addActor(look)`, which puts a figure in the scene and returns `{ setPose({ position, yaw, opacity }), remove() }`. `sdk.movement.getPosition()` and `sdk.settings` are optional. Without `sdk.space.addActor` or `sdk.events`, `start` SHALL reject with an error that says what's missing and where it comes from.
5.3 WHEN `stop()` is called THEN the addon SHALL remove the figure, its listeners and its frame loop.
5.4 The addon SHALL NOT import Three.js or another component. The turn limit, the approach path and timing, and the settings check SHALL be pure, in `core.js`, tested in `tests/watcher-*.test.mjs`.
5.5 A demo page in `tests/fixtures/watcher-demo/` SHALL show the watcher, with a stand-in for `addActor`, pass the CSP, inline, paths and imports checks in a test, and run a scripted check in a headless browser.
5.6 `.kiro/specs/watcher/integration-notes.md` SHALL describe the `addActor` contract the space needs, the wiring for `sdk/index.js`, the scene check and the end screen.
