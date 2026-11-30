# Fire Drill: requirements

Fire safety training in `apps/fire-drill/`, as product.md describes it. The player walks around one shared office kitchen and puts out fires in scenarios picked from the scenario menu. It's training, not a scary app: there's no time limit unless the player turns on pressure mode, and wrong choices get calm hints. Everything is built-in shapes, with no model, image or sound files in this version.

The app files wait for `sdk/index.js`. Per-scene `endings` and the timer addon's optional switch come with the integration pull request. Scenario 3 is optional.

## 1. The app and the room

**User story:** As a trainee, I want an ordinary office kitchen to walk around in, so that the practice feels close to real life.

- 1.1 `scene.js` SHALL set the title "Fire Drill", the notice "Contains small simulated fires. No injuries are shown." and `walking: true`, and SHALL have no sounds and no model or image files.
- 1.2 Each scenario SHALL be its own scene in the same plain room, about 5 × 2.8 × 5 m, made of built-in shapes: a counter, a stove with a knob, a desk, a bin, a door, a fire extinguisher on the wall by the door, a fire blanket on the wall, a water jug and a breaker box.
- 1.3 The player SHALL walk with real steps, the hold-to-walk button or WASD, inside the room's bounds.
- 1.4 Anything a scenario doesn't use SHALL be scenery that the player can't target. The water jug SHALL be in every scenario, as the wrong choice.
- 1.5 The scenario menu SHALL list "Small fire", "Kitchen grease fire" and, once it's built, "Electrical fire".

## 2. Small fire

**User story:** As a trainee, I want to put out a bin fire with an extinguisher, following PASS, so that I learn the steps.

- 2.1 The scene SHALL start with a fire in the bin, and the extinguisher on the wall by the door with its pin in.
- 2.2 WHEN the player taps the pin THEN it SHALL slide out (Pull), and `main.js` SHALL hide it and make the extinguisher pickable in the same place.
- 2.3 WHILE the pin is in, the player SHALL NOT be able to pick up the extinguisher.
- 2.4 The fire's target SHALL be the base of the flames (Aim). WHILE the player holds the extinguisher and keeps pressing or pinching on the base (Squeeze), moving the wrist from side to side when the camera sees the hand (Sweep), the fire SHALL make progress, for 4 seconds in total.
- 2.5 WHEN the player taps the fire THEN the app SHALL show the clue "Aim at the base of the fire, then squeeze and sweep."
- 2.6 WHEN the player uses the water jug on the fire THEN the app SHALL show the calm hint "Try the fire extinguisher by the door.", and the session report SHALL count a mistake.
- 2.7 WHILE progress grows, the flames SHALL shrink: `main.js` SHALL hide one flame shape at a third of the progress and another at two thirds.
- 2.8 WHEN the fire is out (`object:completed`) THEN `main.js` SHALL hide the last flames and end the game with a win.

## 3. Kitchen grease fire

**User story:** As a trainee, I want to smother a pan fire instead of pouring water on it, so that I learn what to do with a grease fire.

- 3.1 The scene SHALL start with a fire in a pan on the stove, the stove on, the fire blanket on the wall, and a pan lid and the water jug on the counter. The extinguisher SHALL be scenery in this scenario.
- 3.2 The pan SHALL accept the fire blanket or the lid. WHEN it accepts one THEN `main.js` SHALL hide the flames and show that blanket or lid covering the pan.
- 3.3 WHEN the player offers the pan anything else, such as the water jug, THEN the app SHALL show the hint "Water makes grease fires spread. Try smothering it.", and the session report SHALL count a mistake.
- 3.4 The stove knob SHALL turn between on and off, starting on.
- 3.5 WHEN the pan is covered and the knob is off, in either order, THEN `main.js` SHALL end the game with a win.

## 4. Electrical fire (optional)

**User story:** As a trainee, I want to cut the power before using a CO2 extinguisher on an electrical fire, so that I learn why water is dangerous here.

- 4.1 The app SHALL include this scenario only if scenarios 1 and 2 are done by Dec 2 evening, as product.md says.
- 4.2 The scene SHALL start with a fire at a wall socket by the desk. The breaker box's cover SHALL slide open when tapped, and WHEN it opens THEN `main.js` SHALL show the switch inside.
- 4.3 The switch SHALL turn between on and off, starting on. WHILE the power is on, the extinguisher SHALL NOT put the fire out, and tapping the fire SHALL show "Switch off the power at the breaker box first."
- 4.4 The extinguisher SHALL have the same pin as in requirement 2.2, and a black sign on the wall above it that marks it as CO2. WHEN the player taps the extinguisher while it's on the wall THEN the app SHALL show "CO2 extinguisher: safe on electrical fires."
- 4.5 WHEN the power is off THEN the player SHALL put the fire out with PASS, as in 2.4 and 2.7, tapping the fire SHALL show the clue from 2.5, and WHEN it's out THEN `main.js` SHALL end the game with a win.
- 4.6 WHEN the player uses the water jug on the fire after the power is off THEN the app SHALL show "Never use water on an electrical fire.", and the session report SHALL count a mistake.

## 5. Pressure mode

**User story:** As a trainee, I want to practise without a time limit, and add one when I'm ready.

- 5.1 `scene.js` SHALL NOT offer calm mode, so it SHALL leave out `calmMode`.
- 5.2 `scene.js` SHALL switch on the timer addon as an optional switch, `timer: { seconds: 90, optional: { label: 'Pressure mode', default: false } }`, so the start screen offers "Pressure mode", off by default.
- 5.3 WHILE pressure mode is off, there SHALL be no countdown, and the player SHALL NOT be able to run out of time.
- 5.4 WHILE pressure mode is on, each scenario SHALL start with a full 90-second countdown.
- 5.5 The player's choice SHALL be saved on the device for Fire Drill only, since the SDK saves settings per app.

## 6. Flames and comfort

**User story:** As a trainee, I want fires that look alive but never flash, so that the app is comfortable to use.

- 6.1 Flames SHALL be orange and yellow stretched spheres, made of built-in shapes.
- 6.2 WHILE a fire burns and reduce motion is off, `main.js` SHALL make its flames pulse gently by swapping two flame shapes every 0.6 seconds, well under 3 flashes per second.
- 6.3 WHILE reduce motion is on, the flames SHALL NOT pulse.
- 6.4 Every hint for a wrong choice SHALL be calm, and nothing SHALL scare the player.

## 7. Endings and the report

**User story:** As a trainee, I want to know what I did right and see my report, so that I can improve.

- 7.1 Each scene SHALL set its own `endings` in its scene entry, with `delaySeconds: 0`, and `scene.js` SHALL set no app-level endings: a win titled "Fire out", with a text naming what the player did right, and a timeout titled "Time's up", with a calm tip, for pressure mode. The texts are in design.md.
- 7.2 WHEN a scenario ends THEN the end screen SHALL show the session report, with its JSON and CSV downloads made on the device, and "Back to scenarios".

## 8. Files and checks

**User story:** As the developer, I want the app to follow the repo's rules, so that it works on the live site.

- 8.1 `apps/fire-drill/` SHALL have `index.html`, `scene.js`, `main.js`, `style.css`, `README.md` and `assets/`, following structure.md and the CSP in tech.md.
- 8.2 `tests/fire-drill.test.mjs` SHALL import `scene.js`, check that `validateScene` finds no problems, and check the scenes, the shared room, the objects, their abilities, the hint and clue texts, the endings and the timer settings against this spec.
- 8.3 The app's README SHALL list real models and sounds as optional later upgrades, each sound with a caption.
- 8.4 `npm test` and `npm run check` SHALL pass.
