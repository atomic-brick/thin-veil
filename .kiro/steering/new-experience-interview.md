---
inclusion: manual
---

# Create a new ThinVeil experience

This is the new-app interview. A developer starts it with `/new-experience-interview`, or by adding `#new-experience-interview` to a chat. Interview them, then turn their answers into a spec and an app that follow the rest of the steering.

## How the interview runs

- Ask one question per message, and wait for the answer before asking the next.
- Give a short example answer with each question. If the developer doesn't know an answer, suggest one and ask them to accept or change it.
- Use the steering's names: the abilities pick up, accept, turn, open and clue; the timer addon for a time limit; and the watcher addon for a character that watches the player.
- Don't change the repo in any way, including files, branches and commits, until the developer confirms the summary.
- Before the first question, look for the scene format: the JSDoc typedefs that describe it (see conventions.md), in `sdk/index.js` and the files it exposes. If there are none, say in one sentence that the interview and the app's spec can be done now, but the app files must wait until the SDK defines a scene format. Then ask question 1.

## Questions

Ask these in order. Ask 11 and 12 only when the theme is spooky, such as ghosts, darkness or horror. If you can't tell, ask.

1. **Place and theme.** What place does the player see through the phone, and what's its mood? It doesn't have to be spooky.
   Example: "A cozy library at night, with warm lamps and tall shelves."
2. **Goal and time limit.** What is the player trying to do, and is there a time limit? A time limit uses the timer addon.
   Example: "Find the key and open the reading room. No time limit."
3. **Scenarios.** Is it one scene, or several scenarios the player picks from a menu? For each: its title, its goal and what's different.
   Example: "One scene." Or: "Two scenarios in the same library. 'The lost key': find the key and open the reading room. 'Lights out': the same goal, in the dark, with the key hidden somewhere else."
4. **Objects and abilities.** Which objects are in the space, and what can the player do with each? The abilities are pick up (the player carries it), accept (it takes an object, like a lock taking a key), turn (like a dial), open (like a drawer or a door) and clue (it gives the player a hint).
   Example: "A brass key (pick up), a desk drawer (open), a globe (turn), the door (accept: the brass key) and a note (clue: 'Where does the world turn?')."
5. **Puzzle chain.** What unlocks what, from the start to the win?
   Example: "Turning the globe opens the drawer. The drawer holds the key. The key opens the door, and that's the win."
6. **Watcher.** Should a character watch the player? If so, what is it, where is it, and what does it do? In spooky apps, its ending is a slow reveal, never a sudden jump scare (see product.md).
   Example: "No." Or: "A ghost in the far corner that slowly comes closer when time runs out."
7. **Standing or walking.** Does the player stand still in the middle of their room, or walk around? Walking apps also get the hold-to-walk button and the WASD keys, for seated play.
   Example: "Walk. The exhibits are spread around a hall."
8. **Win and lose text.** What does the player read when they win? And when they lose, if they can lose?
   Example: "Win: 'The door creaks open.' Lose: 'The candles go out.'"
9. **Sounds.** Which sounds play, and what short caption goes with each? Every sound needs a caption, so the app works with the sound off.
   Example: "A lock clicking: 'Lock clicks.' Wind: 'Wind howls.'"
10. **Assets.** Which models, textures and sounds do you already have, and what are their licenses? Every asset must be free to use: CC0 or your own.
    Example: "key.glb and door.glb from Kenney (CC0). No sounds yet."
11. **Content notice** (spooky themes only). What one line should the start screen show about what the app contains?
    Example: "Contains a ghost, darkness and a countdown. No gore and no jump scares."
12. **Calm mode** (spooky themes only). What should calm mode soften? It also removes the countdown, if there is one, so the player can't lose.
    Example: "A softer ghost and slower darkening."

## Answers the SDK can't support

Check each answer against product.md, especially "Out of scope for this version", and against what the SDK supports. If an answer needs something outside these, such as physics or multiplayer, say so in a sentence or two, suggest the closest thing that works, and ask the developer to change the answer. Never add scene fields or SDK features to make an answer fit.

## Summary

After the last question, show a summary and ask the developer to confirm it:

- the app name: propose one in kebab-case, such as `night-library`, and say if `apps/` already has a folder with that name
- the place and theme
- the goal, and the time limit or "none"
- the scenarios: "one scene", or each scenario's title, goal and what's different
- each object, with its abilities
- the puzzle chain, as numbered steps, for each scenario when there are several
- the watcher, or "none"
- standing or walking
- the win text, and the lose text or "can't lose"
- each sound, with its caption
- the assets the developer has, and the ones still missing
- for spooky themes, the content notice and what calm mode softens

End with: "Is this right? Reply yes, or tell me what to change." If the developer asks for changes, update the summary and ask again. Write nothing until they confirm.

## After the developer confirms

1. **Branch.** Create `feature/<app-name>` from an up-to-date main, as conventions.md describes.
2. **Spec.** Write `.kiro/specs/<app-name>/requirements.md`, `design.md` and `tasks.md` from the confirmed answers, in the format conventions.md describes. When there are several scenarios, the spec covers each one: its title, its goal and what's different. Show all three for one review, and revise them until the developer approves. Then commit the spec.
3. **SDK check.** Look for the scene format again, as described above. If the SDK still doesn't define one, say so and stop, without creating any app file.
4. **App files.** Work through the tasks, with one commit per task, as conventions.md describes. Create `apps/<app-name>/` with the files structure.md lists: `index.html`, `scene.js`, `main.js`, `style.css`, `README.md` and `assets/`.
   - Take the scene format and helpers from the SDK's JSDoc types, and use the existing apps' `scene.js` and `main.js` as examples. Don't invent fields or helpers.
   - Follow tech.md for the CSP, asset formats and the size guideline, and product.md for captions and the rules for spooky apps.
   - If `apps/<app-name>/` already exists, read what's in it, and ask before replacing any of its files.
   - Put only the developer's real assets in `assets/`. List each missing file in your message and in the app's README, instead of making a placeholder. Credit each asset in the root README.
5. **Test.** Write `tests/<app-name>.test.mjs`. It imports the app's `scene.js` and checks that the objects, their abilities and the addon settings match the confirmed summary.
6. **Checks.** Run `npm run check` and `npm test`. Fix the problems in the files you wrote, and run them again. If the same command fails twice in a row, stop and show the error. A missing asset is for the developer to add, so list it rather than working around it.
7. **Finish** with the push and the pull request, as conventions.md describes.
