# Space: requirements

The space component renders the virtual space described in an app's `scene.js`, drives the camera from orientation and movement, lets the player target and use objects, plays sounds with captions, and reports what happens as events. This spec also defines the scene format.

## 1. Three.js from our own site

**User story:** As a developer, I want Three.js served from the repo, so the apps keep working when a CDN is slow or down.

1.1 The repo SHALL contain Three.js r187 (npm `three@0.187.0`) in `vendor/three/`, in Three.js's own layout: `build/three.module.js`, `build/three.core.js`, `examples/jsm/loaders/GLTFLoader.js`, `examples/jsm/utils/BufferGeometryUtils.js`, `examples/jsm/utils/SkeletonUtils.js` and `LICENSE`, byte for byte as published, from a package that matches the npm registry's sha512 integrity.
1.2 WHEN the imports check follows these files from a page whose import map lists `three` and `three/addons/` THEN every import SHALL resolve.
1.3 Only the space component's browser files SHALL import Three.js.

## 2. Scene format

**User story:** As a developer, I want to describe my app's spaces as plain data in `scene.js`, so I can build an app without writing Three.js code, and so a Kiro workflow can generate it later.

2.1 `scene.js` SHALL export `scene`: a plain object with optional `title`, `notice`, `calmMode`, `walking` and `addons`, and `scenes`, a list of at least one scene. The first scene loads first.
2.2 Each scene SHALL have an `id` and a `room`, and MAY have `background`, `lighting`, `reach`, `objects` and `sounds`.
2.3 A room SHALL be either a plain room (`size`, and optional `walls` and `floor` colors) or a room model (`model` and walking `bounds`, and optional `position`, `rotation` and `scale`), such as a phone scan of a real room.
2.4 Each object SHALL have an `id` and a `position`, and MAY have a `model`, `rotation`, `scale`, `hidden` and `abilities`. An object without a model is a hotspot: an invisible box of `size` with a small marker.
2.5 The abilities SHALL be `pickUp`, `accept` (an `accepts` list and a reject `hint`), `turn` (`steps`, `axis`), `open` (`angle`, `axis`, `slide`, `locked`, `hint`) and `clue` (`text`).
2.6 Each sound SHALL have an `id`, a `file` and a `caption`, and MAY have `at` (an object id), `loop`, `autoplay` and `volume`.
2.7 WHEN `validateScene(scene)` runs THEN it SHALL return every problem, each naming the scene, the object or sound and the field, and saying how to fix it. Problems are: unknown fields and abilities, missing required fields, wrong types or ranges, ids that aren't kebab-case or that repeat, `accepts` and `at` naming objects that don't exist, `accepts` naming an object that can't be picked up, sounds without a caption, and file paths outside `assets/` or of the wrong type (.glb models, .jpg or .webp backgrounds, .mp3 sounds).
2.8 WHEN `validateScene` is given a `fileExists` function THEN it SHALL also report models, images and sounds that don't exist.
2.9 WHEN `validateScene` is given the list of addon names THEN it SHALL report unknown addons and addon settings that aren't objects.
2.10 `validateScene` SHALL be pure, so the scene check can run it in Node.

## 3. Rendering and camera

**User story:** As a player, I want the phone to show the space from where I stand and the way I face.

3.1 WHEN `start()` is called THEN the space SHALL validate the scene, render the first scene into the container at the container's size with a pixel ratio of at most 2, and resolve once that scene has loaded.
3.2 IF the scene has problems THEN `start()` SHALL reject with an error that lists every problem, and render nothing.
3.3 WHILE running, the camera SHALL take its rotation from `orientation.getRotation()` and its position from `movement.getPosition()` every frame, at eye height: 1.5 m, or 1.2 m in seated play.
3.4 WHEN `orientation` or `movement` isn't given THEN the camera SHALL look forward (−Z) from the center.
3.5 WHEN the position is outside the scene's walking bounds THEN the camera SHALL stay at the nearest point inside them.
3.6 WHEN the container changes size THEN the space SHALL resize the canvas and update the camera's aspect.
3.7 WHEN `stop()` is called THEN the space SHALL stop rendering and sounds, remove its listeners and canvas, and free GPU memory.
3.8 `createSpace(options)` SHALL take `scene`, `events`, `settings`, `container` and the optional `orientation`, `movement` and `hand`, and return `start()`, `stop()`, `loadScene(id)`, the actions in section 8, and the getters `getSceneId()`, `getTarget()`, `getHeld()` and `getBounds()`.

## 4. Rooms, background and lighting

**User story:** As a developer, I want a plain room for free, or my own room model, including a scan of a real room.

4.1 WHEN a room has a `size` THEN the space SHALL build a room of that width, height and depth, centered on the origin with the floor at y = 0, with walking bounds 0.3 m inside its walls.
4.2 WHEN a room has a `model` THEN the space SHALL load it with its `position`, `rotation` and `scale`, and use its `bounds` (width and depth, centered on the origin) as the walking bounds.
4.3 WHEN `background` is a color THEN the space SHALL fill the background with it. WHEN it's a .jpg or .webp path THEN the space SHALL show the image as a 360° background.
4.4 The space SHALL light each scene with its `ambient` light and its point and directional `lights`, and with a default light when `lighting` is missing.
4.5 `sdk/space/README.md` SHALL include a short guide to using a phone scan as the room: exporting it as .glb, shrinking it to the size guideline without Draco, meshopt or KTX2, and setting `position`, `rotation` and `bounds`.

## 5. Several scenes

**User story:** As a developer, I want several scenes in one app, such as the Fire Drill's scenarios, and to switch between them.

5.1 WHEN `loadScene(id)` is called THEN the space SHALL load that scene, replace the current one, reset every object's state, free the old scene's resources, and emit `scene:loaded { id }`.
5.2 WHEN `start()` has loaded the first scene THEN the space SHALL emit `scene:loaded { id }`.
5.3 IF `loadScene` gets an id that isn't in `scenes` THEN it SHALL reject with an error naming the id and the ids that exist, and keep the current scene.
5.4 IF a model, image or sound fails to load THEN the space SHALL reject with an error naming the file, the object or sound, and the scene, and keep the current scene.
5.5 WHILE a scene is loading, the space SHALL ignore gestures.

## 6. Targeting

**User story:** As a player, I want to point at an object with the center of the screen or with my hand.

6.1 WHILE `hand.getState().visible` is true, the target SHALL be the nearest targetable object along the ray through the hand's `point`. Otherwise it SHALL be the nearest one along the ray through the screen center.
6.2 An object SHALL be targetable only when it's visible, isn't held, has at least one ability, is in front of the camera, and is within the scene's `reach` (3 m by default).
6.3 Objects smaller than 0.2 m on a side SHALL be targeted as if they were 0.2 m on that side.
6.4 WHEN the target changes THEN the space SHALL outline the new target, and the center reticle SHALL change in shape and color. The reticle SHALL be hidden while the hand point is used. Hotspot markers SHALL pulse no faster than once every 2 seconds.

## 7. Abilities and events

**User story:** As a player, I want to pick up, use, open, turn and read objects. As a developer, I want an event for each of these.

7.1 WHEN `hand:held` arrives, nothing is held and the target can be picked up THEN the space SHALL show the object in front of the camera and emit `object:picked { id }`.
7.2 WHEN `hand:tapped` or `hand:used` arrives while holding an object and the target accepts objects THEN, IF its `accepts` lists the held object, the space SHALL emit `object:accepted { id, item }` and use the held object up (hide it). Otherwise it SHALL emit `object:rejected { id, item, hint }` and `hint:shown { id, text }`, and keep holding.
7.3 WHEN `hand:released` arrives while holding THEN the space SHALL let go. Over a target that accepts objects it SHALL act as in 7.2, except that a rejected object goes back to its place. Anywhere else the object SHALL go back to its place.
7.4 WHEN `hand:tapped` arrives and the target can be opened and is closed THEN, IF it's locked, the space SHALL emit `hint:shown { id, text }` with its hint. Otherwise it SHALL open it and emit `object:opened { id }`.
7.5 WHEN `hand:tapped` or `hand:used` arrives and the target turns THEN the space SHALL turn it one step and emit `object:turned { id, value }`, with `value` counting from 0 to `steps − 1` and then back to 0.
7.6 WHEN `hand:tapped` arrives and the target has a clue THEN the space SHALL emit `hint:shown { id, text }`.
7.7 A `hand:held` that doesn't pick an object up, and a `hand:used` that neither offers the held object nor turns the target, SHALL act as `hand:tapped`.
7.8 A tap SHALL never pick an object up. Gestures with no target, `hand:released` with nothing held, and `hand:lost` SHALL change nothing, and the held object SHALL stay held when the hand is lost.
7.9 WHILE `reduceMotion` is on, opening and turning SHALL jump to their end position, and hotspot markers SHALL not pulse.

## 8. Actions for apps

**User story:** As a developer, I want to change the space from `main.js` when the player solves something.

8.1 `show(id)` and `hide(id)` SHALL show and hide an object. Hiding a held object SHALL let go of it first.
8.2 `open(id)` SHALL unlock and open an object, and emit `object:opened { id }`.
8.3 `setText(id, text)` SHALL change a clue's text.
8.4 `playSound(id)` and `stopSound(id)` SHALL play and stop a sound.
8.5 `endGame(result)` SHALL emit `game:ended { result }`, with `result` either 'win' or 'lose'. After `game:ended`, from the space or any other component, the space SHALL ignore gestures.
8.6 IF an action gets an id that isn't in the current scene, or a wrong argument, THEN it SHALL throw an error naming the action, the id and the scene.

## 9. Sound and captions

**User story:** As a player with the sound off, I want a caption for every sound that carries meaning.

9.1 WHEN a sound plays, from `playSound` or `autoplay`, THEN the space SHALL emit `sound:played { id, caption }`, even when sound is off, so the ui can show the caption.
9.2 A sound with `at` SHALL play from that object's position.
9.3 WHEN `start()` is called during a tap THEN sound SHALL be allowed from then on. Otherwise the next tap or key press SHALL allow it.
9.4 WHEN `ui:setting-changed` arrives with `name: 'sound'` THEN the space SHALL mute (value `false`) or unmute (value `true`). WHEN `settings.sound` is `false` at start THEN the space SHALL start muted.
9.5 WHILE the tab is hidden, sound SHALL be paused.

## 10. Tests and notes

10.1 Scene validation, the ability state machine, targeting math, walking bounds and animation timing SHALL be pure files in `sdk/space/core/`, tested in `tests/space-*.test.mjs` with `node:test`, including what must not trigger.
10.2 `npm test` and `npm run check` SHALL pass.
10.3 `.kiro/specs/space/integration-notes.md` SHALL list what the scene check should validate, what `sdk/index.js` and the other components need from the space, the helpers to move to `sdk/shared/`, the contract additions, and the Kiro usage worth telling judges.
