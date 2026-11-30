# Fire Drill

The second app built on ThinVeil: fire safety training. The player walks around an office kitchen and practises putting out small fires, in scenarios picked from the scenario menu. A wrong choice shows a calm hint and counts as a mistake in the session report, never a scare. The spec is in [.kiro/specs/fire-drill/](../../.kiro/specs/fire-drill/).

The start screen shows the notice "Contains small simulated fires. No injuries are shown." There's no time limit unless the player turns on **Pressure mode**, which gives 90 seconds for each scenario. The end screen shows the session report, with JSON and CSV downloads made on the device. Nothing is sent.

## The room

One office kitchen, 5 × 2.8 × 5 m, made of built-in shapes, shared by every scenario. Facing ahead at the start:

- ahead: the counter with the stove and its knob, the water jug and the pan lid, with the fire blanket on the wall beside it
- right: the door, with the fire extinguisher on the wall beside it
- left: the desk with the bin beside it, a wall socket and the breaker box

Walk with real steps, or in seated play with the hold-to-walk button or the WASD keys.

## Scenarios

### Small fire

The bin is on fire. Use PASS:

1. **Pull:** go to the extinguisher by the door and tap its pin to pull it out. The extinguisher can't be picked up until then.
2. Pick up the extinguisher: hold on it.
3. **Aim:** point at the base of the flames. Tapping the fire shows a tip.
4. **Squeeze:** hold on the base of the fire.
5. **Sweep:** with your hand in front of the camera, move your wrist from side to side. With touch or the mouse, keep holding.

The flames shrink as the fire goes out, which takes 4 seconds in total. The water jug is the wrong choice here.

### Kitchen grease fire

The pan on the stove is on fire. Pick up the pan lid or the fire blanket and offer it to the pan to smother the flames, and turn the stove knob off. Do both, in either order. Water makes grease fires spread, so the pan refuses the water jug.

### Electrical fire

A wall socket by the desk is on fire. Cut the power first, then use the CO2 extinguisher:

1. Tap the cover on the breaker box, on the left wall, to slide it open. Then tap the switch behind it to turn the power off. The switch is upright when the power is on and lies flat when it's off.
2. While the power is on, the fire can't be put out, and tapping it says to switch off the power first.
3. With the power off, pull the pin on the CO2 extinguisher (the black sign above it marks it), pick it up, and put the fire out with PASS, as in "Small fire".

Water is the wrong choice here too: once the power is off, the fire refuses the water jug with a calm hint.

## Files

- `scene.js`: the room, and each scenario's objects, abilities and endings, as plain data. Done.
- `main.js`: the rules, such as swapping in the extinguisher once the pin is out, shrinking the flames, covering the pan, showing the breaker switch, swapping the live fire for the one the extinguisher works on, and the wins. Not built yet: it waits for `sdk/index.js`.
- `index.html` and `style.css`: the page. Not built yet, for the same reason.
- `assets/`: empty. Everything is built-in shapes, and there are no sounds in this version.

`tests/fire-drill.test.mjs` checks `scene.js` against the spec.

## Optional upgrades

None of these are needed. Each would be a free-to-use file (CC0 or our own), credited in the root README.

- **Models**, as `.glb`: the fire extinguisher, the bin, the pan and its lid, the stove, the fire blanket, the water jug, and the kitchen furniture.
- **Sounds**, as `.mp3`, each with its caption:
  - fire crackling: "Fire crackles"
  - the pin coming out: "The pin clicks out"
  - the extinguisher spraying: "Extinguisher sprays"
  - the stove turning off: "The stove clicks off"
  - a smoke alarm: "Smoke alarm beeping"
- **A real room:** a phone scan of a real kitchen, exported as `.glb`, as the room. See the guide in [sdk/space/README.md](../../sdk/space/README.md).
