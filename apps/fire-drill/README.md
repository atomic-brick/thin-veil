# Fire Drill

The second app built on ThinVeil: fire safety training. The player walks around a bright office kitchenette and practises putting out small fires, in scenarios picked from the scenario menu. A wrong choice shows a calm hint and counts as a mistake on the report card, never a scare. The specs are in [.kiro/specs/fire-drill/](../../.kiro/specs/fire-drill/) and [.kiro/specs/drill-restyle/](../../.kiro/specs/drill-restyle/).

The start screen shows the notice "Contains small simulated fires. No injuries are shown." There's no time limit unless the player turns on **Pressure mode**, which gives 90 seconds for each scenario. At the end, a report card shows how the drill went, with a way to the SDK's full session report, which has JSON and CSV downloads made on the device. Nothing is sent.

## The room

One office kitchenette, 5 × 2.8 × 5 m, made of built-in shapes with the SDK's texture presets, shared by every scenario. It is daylight bright: a tiled floor, light plaster walls, wood cabinets and a steel counter. A light fog hangs in it, because a fire is already burning in every scenario. Facing ahead at the start:

- ahead: the fridge in the corner, the sink, the stove with its four knobs and the range hood, the microwave, upper cabinets, a wall clock, the fire blanket and a fire safety poster. A smoke detector is on the ceiling, and the alarm sounds from it.
- right: the door, with an exit sign over it that glows green, and the extinguisher stations (see below)
- left: the desk with the bin beside it, a wall socket and the breaker box

Walk with real steps, or in seated play with the hold-to-walk button or the WASD keys.

## The fire

A fire is not a solid shape. It is the SDK's flame effect (particles of kind `flame`): three emitters on the fire, a tall one in the flame's own yellow, orange and red, a shorter, paler one and a small white-yellow core. Each is several camera-facing flame tongues that rise, sway, stretch and fade on their own random cycles, so the fire flickers like a real one. Around it: a glow halo on each of three invisible layers, an orange point light that flickers by 0.35, rising embers and rising smoke.

As the extinguisher works, `object:used` progress shrinks the fire together: the flame and the light dim in step with the progress (the flame stands on the fire's base, and the light follows it), the outer layer's halo, embers and smoke go at a third, the middle layer's at two thirds, and the rest when it's out. The smoke lingers for 3 seconds after that. In the grease fire the flame goes out the moment the pan is covered. With reduce motion on, the flame is a gentle steady glow, the light is steady and the particles stay still.

## The extinguishers

Every extinguisher is one cylinder: red for water, charcoal for carbon dioxide. Its detail is on the wall, and stays when the extinguisher is picked up: a bracket, a sign above it with its words drawn on it (WATER in white on red, CO2 in white on black, WET CHEMICAL in dark on yellow), and a hose beside it, with a horn on the carbon dioxide one. Round the body of each extinguisher on the wall is a thin label band: cream for water, black for carbon dioxide, yellow for wet chemical. The band is its own object, so it is hidden when the extinguisher is taken off the wall, and the one in your hand has none. The aiming label names the type, such as "Carbon dioxide extinguisher: pinch and hold to pick up".

The poster on the ahead wall has its title, "FIRE SAFETY: P.A.S.S.", drawn on its red header. The signs and the title use the SDK's text textures, so there are no image files.

Spray comes out while the player squeezes, and stops a moment after they stop.

## Scenarios

### Small fire

The bin is on fire. Use PASS, with a water extinguisher:

1. **Pull:** go to the extinguisher by the door and pull its pin: pinch the gold ring and move your hand toward you, or press it and drag down. The extinguisher can't be picked up until then.
2. Pick up the extinguisher: hold on it.
3. **Aim:** point at the base of the fire. The label says "Bin fire base: keep pinching to use the water extinguisher". Tapping the base shows a tip.
4. **Squeeze:** hold on the base of the fire.
5. **Sweep:** with your hand in front of the camera, move your wrist from side to side. With touch or the mouse, keep holding.

It takes 4 seconds of squeezing in all. The water jug on the counter is the wrong choice here.

### Kitchen grease fire

The pan on the stove is on fire. Pick up the pan lid or the fire blanket and offer it to the pan to smother the flames, and turn the stove knob off with a twist (pinch and turn your wrist, or press it and drag sideways). Do both, in either order. Water makes grease fires spread, so the pan refuses the water jug, and the water extinguisher on the wall too: that's a mistake. The wet chemical extinguisher on the wall can only be read: it is the kind made for cooking oil fires.

### Electrical fire

A wall socket by the desk is on fire. Cut the power first, then use the carbon dioxide extinguisher:

1. Pull the cover of the breaker box, on the left wall, toward you to slide it open. Then twist the switch behind it to turn the power off. The switch is upright when the power is on and lies flat when it's off.
2. While the power is on, the fire can't be put out, and tapping it says to switch off the power first.
3. With the power off, pull the pin on the carbon dioxide extinguisher (the black sign above it marks it), pick it up, and put the fire out with PASS, as in "Small fire".

Water is the wrong choice here too: once the power is off, the fire refuses the water jug and the water extinguisher next to the carbon dioxide one, with a calm hint.

## Sounds

Seven small mono 22.05 kHz `.wav` files in `assets/`, each with a caption, listed in `scene.js`: the smoke alarm beeping (loop, from the smoke detector), the fire crackling (loop, starting a moment after the alarm so both captions show), the extinguisher hiss (loop, while squeezing), the pin click, the knob click, the breaker clunk and a chime when the fire is out. The alarm and crackle stop when the game ends. They come to 351 KB in all.

`assets/make-sounds.mjs` makes them from sine waves and seeded noise, with no dependencies. To make them again, from the repo root:

```
node apps/fire-drill/assets/make-sounds.mjs
```

The same run gives the same bytes, and a test checks the committed files are what the script makes.

## Training UI

- **Checklist.** A panel at the left shows the scenario's steps, ticking as each happens: P, A, S, S (Pull, Aim, Squeeze, Sweep) for an extinguisher, with Cut the power first before them in the electrical fire, and Smother the pan and Turn the heat off in the grease fire. A tick is a check mark and a green badge, not only a colour, and it is announced to screen readers. The title opens and closes the panel. Under the steps is the instructor tip, such as "Never use water on a grease fire. Smother it."
- **Report card.** When the game ends, a card opens on top of the SDK's end screen: time taken, steps done, whether they were in the right order, the mistakes (such as "Used a water extinguisher on an electrical fire."), a short lesson, and buttons **Retry**, **Next** (after a win, to the next scenario) and **Full report**. Full report closes the card, which shows the SDK's end screen with the downloads. Esc does the same.
- **Theme.** `style.css` is a safety-training look: white on dark grey, with safety red and yellow, in a bold sans-serif, with a yellow and black hazard stripe on the screens. It sets the SDK's `--tv-*`, `--tv-timer-*` and `--tv-coach-*` variables. Text is at least 16 px, contrast at least 4.5:1, and buttons at least 44 × 44 px. Nothing animates.

Aiming has no SDK event, so `main.js` checks what the player holds and points at every 150 ms, and ticks Aim when it's the extinguisher on the base of the fire. Retry and Next open the SDK's scenario menu and press the scenario's button, so the SDK loads it as it does for a player.

## Files

- `scene.js`: the kitchen, each scenario's objects, abilities, lights, particles, sounds and endings, as plain data.
- `main.js`: the rules, such as swapping in the extinguisher once the pin is pulled, shrinking the flames, covering the pan, showing the breaker switch, swapping the live fire for the one the extinguisher works on, the sounds, and the wins. It also feeds the training UI.
- `core.js`: the training logic, pure: each scenario's steps, tip and lesson, which events tick which step, how a rejection reads as a mistake, and the report card's numbers.
- `panel.js`: the checklist panel and the report card, in the browser.
- `index.html` and `style.css`: the page and the theme.
- `assets/`: the sounds, and the script that makes them.

`tests/fire-drill.test.mjs` checks `scene.js`, and plays each scenario through on its data. `tests/fire-drill-training.test.mjs` checks `core.js`, the theme and what `panel.js` and `main.js` must not do. `tests/fire-drill-sounds.test.mjs` checks the sounds.

## Checked by hand

Nothing here is drawn in Node, so these need a look on a device (see the device checklist in the root README): the flames, glow and the fire light dimming as the fire goes out, the smoke lingering, the spray while squeezing, the extinguisher stations on the wall, the aiming labels, the panel and report card on a small portrait phone, and the sounds with their captions.

## Limits

- A light that follows an object stays where the object is written in `scene.js`.
- The fog is on from the start, because every scenario starts with a fire.
- The SDK's end screen is still there under the report card, for its downloads.
- Safari can't play `.ogg`, which is why the sounds are `.wav`.

## Optional upgrades

None of these are needed. Each would be a free-to-use file (CC0 or our own), credited in the root README.

- **Models**, as `.glb`: the extinguishers with a head, hose and pin on the one object, the bin, the pan and its lid, the stove, and the kitchen furniture.
- **A real room:** a phone scan of a real kitchen, exported as `.glb`, as the room. See the guide in [sdk/space/README.md](../../sdk/space/README.md).
