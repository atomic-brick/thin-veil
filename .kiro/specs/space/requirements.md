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
2.2 Each scene SHALL have an `id`, a `title` (the scenario menu shows it) and a `room`, and MAY have `background`, `lighting`, `reach`, `objects` and `sounds`.
2.3 A room SHALL be either a plain room (`size`, and optional `wallColor` and `floorColor`) or a room model (`model` and walking `bounds`, and optional `position`, `rotation` and `scale`), such as a phone scan of a real room.
2.4 Each object SHALL have an `id` and a `position`, and MAY have a `model`, `rotation`, `scale`, `hidden` and `abilities`. An object without a model is a hotspot: an invisible box of `size` with a small marker.
2.5 The abilities SHALL be `pickUp`, `accept` (an `accepts` list and a reject `hint`), `use` (`items`, `seconds`, `sweep`, `wrongHint`), `turn` (`steps`, `axis`), `open` (`angle`, `axis`, `slide`, `locked`, `hint`) and `clue` (`text`).
2.6 Each sound SHALL have an `id`, a `file` and a `caption`, and MAY have `at` (an object id), `loop`, `autoplay` and `volume`.
2.7 WHEN `validateScene(scene)` runs THEN it SHALL return every problem, each naming the scene, the object or sound and the field, and saying how to fix it. Problems are: unknown fields and abilities, missing required fields, wrong types or ranges, ids that aren't kebab-case or that repeat, `accepts`, `items` and `at` naming objects that don't exist, `accepts` and `items` naming an object that can't be picked up, an item in both `accepts` and `items` of one object, sounds without a caption, and file paths outside `assets/` or of the wrong type (.glb models, .jpg or .webp backgrounds, .mp3 sounds).
2.8 WHEN `validateScene` is given a `fileExists` function THEN it SHALL also report models, images and sounds that don't exist.
2.9 WHEN `validateScene` is given the list of addon names THEN it SHALL report unknown addons and addon settings that aren't objects.
2.10 `validateScene` SHALL be pure, so the scene check can run it in Node.

## 3. Rendering and camera

**User story:** As a player, I want the phone to show the space from where I stand and the way I face.

3.1 WHEN `start()` is called THEN the space SHALL validate the scene, render the first scene into the container at the container's size with a pixel ratio of at most 2, and resolve once that scene has loaded. `start(sceneId)` MAY name another scene to load first, for a scenario picked before the start.
3.2 IF the scene has problems THEN `start()` SHALL reject with an error that lists every problem, and render nothing.
3.3 WHILE running, the camera SHALL take its rotation from `orientation.getRotation()` and its position from `movement.getPosition()` every frame, at eye height: 1.5 m, or 1.2 m in seated play.
3.4 WHEN `orientation` or `movement` isn't given THEN the camera SHALL look forward (−Z) from the center.
3.5 WHEN the position is less than 0.3 m (the player's radius, as steps uses) inside the scene's walking area THEN the camera SHALL stay at the nearest point that is.
3.6 WHEN the container changes size THEN the space SHALL resize the canvas and update the camera's aspect.
3.7 WHEN `stop()` is called THEN the space SHALL stop rendering and sounds, remove its listeners and canvas, and free GPU memory.
3.8 `createSpace(options)` SHALL take `scene`, `events`, `settings`, `container` and the optional `orientation`, `movement` and `hand`, and return `start()`, `stop()`, `loadScene(id)`, the actions in section 8, and the getters `getSceneId()`, `getTarget()`, `getHeld()` and `getBounds()`. `getBounds()` SHALL return the walking area as `{ minX, maxX, minZ, maxZ }`, the rectangle steps takes as `bounds.area`.

## 4. Rooms, background and lighting

**User story:** As a developer, I want a plain room for free, or my own room model, including a scan of a real room.

4.1 WHEN a room has a `size` THEN the space SHALL build a room of that width, height and depth, centered on the origin with the floor at y = 0, and its walking area SHALL be the floor inside its walls.
4.2 WHEN a room has a `model` THEN the space SHALL load it with its `position`, `rotation` and `scale`, and its walking area SHALL be `bounds` (width and depth, centered on the origin).
4.3 WHEN `background` is a color THEN the space SHALL fill the background with it. WHEN it's a .jpg or .webp path THEN the space SHALL show the image as a 360° background.
4.4 The space SHALL light each scene with its `ambient` light and its point and directional `lights`, and with a default light when `lighting` is missing.
4.5 `sdk/space/README.md` SHALL include a short guide to using a phone scan as the room: exporting it as .glb, shrinking it to the size guideline without Draco, meshopt or KTX2, and setting `position`, `rotation` and `bounds`.

## 5. Several scenes

**User story:** As a developer, I want several scenes in one app, such as the Fire Drill's scenarios, and to switch between them.

5.1 WHEN `loadScene(id)` is called THEN the space SHALL load that scene, replace the current one, reset every object's state and the ended game, free the old scene's resources, and emit `scene:loaded { id }`.
5.2 WHEN `start()` has loaded the first scene THEN the space SHALL emit `scene:loaded { id }`.
5.3 IF `loadScene` gets an id that isn't in `scenes` THEN it SHALL reject with an error naming the id and the ids that exist, and keep the current scene. WHILE a scene is loading, `loadScene` with the same id SHALL return the same promise, and with another id SHALL reject with an error saying a scene is still loading.
5.4 IF a model, image or sound fails to load THEN the space SHALL reject with an error naming the file, the object or sound, and the scene, and keep the current scene.
5.5 WHILE a scene is loading, the space SHALL ignore gestures.

## 6. Targeting

**User story:** As a player, I want to point at an object with the center of the screen or with my hand.

6.1 WHILE `hand.getState().visible` is true, the target SHALL be the nearest targetable object along the ray through the hand's `point`. Otherwise it SHALL be the nearest one along the ray through the screen center.
6.2 An object SHALL be targetable only when it's visible, isn't held, is in front of the camera, is within the scene's `reach` (3 m by default), and has an ability that can still act: `pickUp`, `turn` and `clue` always can, `open` while closed, `accept` while one of its items hasn't been accepted, and `use` until it's complete.
6.3 Objects smaller than 0.2 m on a side SHALL be targeted as if they were 0.2 m on that side.
6.4 WHEN the target changes THEN the space SHALL outline the new target, and the center reticle SHALL change in shape and color. The reticle SHALL be hidden while the hand point is used. Hotspot markers SHALL pulse no faster than once every 2 seconds, and SHALL be hidden while their hotspot isn't targetable.

## 7. Abilities and events

**User story:** As a player, I want to pick up, use, open, turn and read objects. As a developer, I want an event for each of these.

Holding and using:

7.1 WHEN `hand:held` arrives, the target can be picked up, and the target neither accepts nor uses the held object THEN the space SHALL put the held object back in its place, if there is one, show the target in front of the camera, and emit `object:picked { id }`.
7.2 WHEN `hand:tapped`, `hand:held` or `hand:used` arrives while holding an object, and the target's `accept` lists it, THEN the space SHALL emit `object:accepted { id, item }` and use the held object up (hide it).
7.3 WHEN `hand:tapped`, `hand:held`, `hand:used` or `hand:released` arrives while holding an object, and the target has `accept` or `use` but lists the object in neither, THEN the space SHALL emit `object:rejected { id, item, hint }` and `hint:shown { id, text, kind: 'rejected' }`, and keep holding, except after `hand:released` (7.4). The hint SHALL be the use `wrongHint` for `hand:held`, or when the target has no `accept`, and the accept `hint` otherwise.
7.4 WHEN `hand:released` arrives while holding THEN the space SHALL let go: an object the target accepts is used up as in 7.2, and any other object goes back to its place, after 7.3 when it was rejected.
7.5 A hold SHALL start at `hand:held` and end at `hand:released`, `hand:lost`, `hand:tapped`, a lifted pointer (`pointerup` or `pointercancel`), or when `hand.getState().pinch` drops below 0.4 after reaching 0.6 during the hold. Ending a hold SHALL NOT let go of the held object. Only `hand:released` lets go, so with touch and mouse the player can press and hold on a target while holding an item.
7.6 WHILE a hold is in progress, the player holds an object in the target's `use.items`, and the target's use isn't complete, the target's progress SHALL grow from 0 to 1 over `use.seconds`. Progress SHALL pause, without resetting, when any of these stops.
7.7 WHILE `sweep` is true and the camera sees the hand (`visible`), progress SHALL grow only while `wristTurn` is changing: by at least 0.05 rad within the last 400 ms. With touch and mouse (`visible` false), holding SHALL be enough.
7.8 WHILE progress grows, the space SHALL emit `object:used { id, item, progress }` at most 10 times a second. WHEN progress reaches 1 THEN it SHALL emit `object:completed { id, item }` once, and the target's use is complete.

Without holding:

7.9 WHEN `hand:tapped` arrives and the target can be opened and is closed THEN, IF it's locked, the space SHALL emit `hint:shown { id, text, kind: 'locked' }` with its hint. Otherwise it SHALL open it and emit `object:opened { id }`.
7.10 WHEN `hand:tapped` or `hand:used` arrives and the target turns THEN the space SHALL turn it one step and emit `object:turned { id, value }`, with `value` counting from 0 to `steps − 1` and then back to 0.
7.11 WHEN `hand:tapped` arrives and the target has a clue THEN the space SHALL emit `hint:shown { id, text, kind: 'clue' }`.
7.12 On a tap, the first of open (while closed), turn and clue that the target has SHALL act. A `hand:held` or `hand:used` that 7.1–7.4 and 7.10 don't cover SHALL act as a tap, except on a target that uses the held object, where it does nothing more.

What must not happen:

7.13 A tap SHALL never pick an object up. `hand:tapped`, `hand:held` and `hand:used` with no target, `hand:released` with nothing held, and `hand:lost` SHALL emit no events and change no object, other than starting or ending a hold. The held object SHALL stay held when the hand is lost.
7.14 WHILE `reduceMotion` is on, opening and turning SHALL jump to their end position, and hotspot markers SHALL not pulse.

## 8. Actions for apps

**User story:** As a developer, I want to change the space from `main.js` when the player solves something.

8.1 `show(id)` and `hide(id)` SHALL show and hide an object. Hiding a held object SHALL put it back first.
8.2 `open(id)` SHALL unlock and open an object, and emit `object:opened { id }`.
8.3 `setText(id, text)` SHALL change a clue's text.
8.4 `playSound(id)` and `stopSound(id)` SHALL play and stop a sound.
8.5 `endGame(result)` SHALL emit `game:ended { result }`, with `result` either 'win' or 'lose', once per scene. After `game:ended`, from the space or any other component, the space SHALL ignore gestures until the next scene loads.
8.6 IF an action gets an id that isn't in the current scene, or a wrong argument, THEN it SHALL throw an error naming the action, the id and the scene.

## 9. Sound and captions

**User story:** As a player with the sound off, I want a caption for every sound that carries meaning.

9.1 WHEN a sound plays, from `playSound` or `autoplay`, THEN the space SHALL emit `sound:played { id, caption, loop }`, even when sound is off, so the ui can show the caption. WHEN a looping sound stops, from `stopSound` or a scene change, THEN it SHALL emit `sound:stopped { id }`, so the ui can remove a caption it keeps up.
9.2 A sound with `at` SHALL play from that object's position.
9.3 WHEN `start()` is called during a tap THEN sound SHALL be allowed from then on. Otherwise the next tap or key press SHALL allow it.
9.4 The sound setting SHALL be named `sound`. WHEN `ui:setting-changed` arrives with `name: 'sound'` THEN the space SHALL mute (value `false`) or unmute (value `true`). WHEN `settings.sound` is `false` at start THEN the space SHALL start muted.
9.5 WHILE the tab is hidden, sound SHALL be paused.

## 11. Built-in shapes

**User story:** As a developer, I want simple shapes instead of model files, so I can build and play an app before any models exist.

11.1 An object MAY have a `shape` ('box', 'cylinder', 'sphere' or 'plane') with a `size` [x, y, z] in metres and an optional `color` ('#rrggbb'), instead of a `model`. Its `position` is the shape's center, as for a hotspot.
11.2 A plain room MAY have `furniture`: a list of items that are part of the room, each a shape or a model, with a `position` and an optional `rotation`, and a `scale` for models. Furniture SHALL NOT be targetable.
11.3 A box, a cylinder and a sphere SHALL fill their `size`: a cylinder stands along y, with x and z as its widths, and a sphere with unequal sizes is stretched. A plane SHALL have exactly one size of 0, across its flat side, and SHALL be visible from both sides.
11.4 Shape objects SHALL work like model objects with every ability, targeting, the held-object view, `show` and `hide`, and sounds with `at`. A shape turns and swings about its center.
11.5 WHEN `validateScene` runs THEN it SHALL also report: an unknown shape, with the closest name; an object or furniture item with both `model` and `shape`, or furniture with neither; a shape without a valid `size`; a plane without exactly one 0 in its `size`; `color` without a `shape`; and `scale` on a shape.
11.6 The README and the demo scene SHALL use shapes, and the demo's scripted check SHALL target, use and hold shape objects.

## 10. Tests and notes

10.1 Scene validation, the ability state machine (including holds and use progress), targeting math, walking bounds and animation timing SHALL be pure files in `sdk/space/core/`, tested in `tests/space-*.test.mjs` with `node:test`, including what must not trigger.
10.2 `npm test` and `npm run check` SHALL pass.
10.3 `.kiro/specs/space/integration-notes.md` SHALL list what the scene check should validate, what `sdk/index.js` and the other components need from the space, the helpers to move to `sdk/shared/`, the contract additions, and the Kiro usage worth telling judges.
