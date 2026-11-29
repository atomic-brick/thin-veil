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

Ask these in order. Ask 10 and 11 only when the theme is spooky, such as ghosts, darkness or horror. If you can't tell, ask.

1. **Place and theme.** What place does the player see through the phone, and what's its mood? It doesn't have to be spooky.
   Example: "A cozy library at night, with warm lamps and tall shelves."
2. **Goal and time limit.** What is the player trying to do, and is there a time limit? A time limit uses the timer addon.
   Example: "Find the key and open the reading room. No time limit."
3. **Objects and abilities.** Which objects are in the space, and what can the player do with each? The abilities are pick up (the player carries it), accept (it takes an object, like a lock taking a key), turn (like a dial), open (like a drawer or a door) and clue (it gives the player a hint).
   Example: "A brass key (pick up), a desk drawer (open), a globe (turn), the door (accept: the brass key) and a note (clue: 'Where does the world turn?')."
4. **Puzzle chain.** What unlocks what, from the start to the win?
   Example: "Turning the globe opens the drawer. The drawer holds the key. The key opens the door, and that's the win."
5. **Watcher.** Should a character watch the player? If so, what is it, where is it, and what does it do? In spooky apps, its ending is a slow reveal, never a sudden jump scare (see product.md).
   Example: "No." Or: "A ghost in the far corner that slowly comes closer when time runs out."
6. **Standing or walking.** Does the player stand still in the middle of their room, or walk around? Walking apps also get the hold-to-walk button, and the arrow keys and WASD, for seated play.
   Example: "Walk. The exhibits are spread around a hall."
7. **Win and lose text.** What does the player read when they win? And when they lose, if they can lose?
   Example: "Win: 'The door creaks open.' Lose: 'The candles go out.'"
8. **Sounds.** Which sounds play, and what short caption goes with each? Every sound needs a caption, so the app works with the sound off.
   Example: "A lock clicking: 'Lock clicks.' Wind: 'Wind howls.'"
9. **Assets.** Which models, textures and sounds do you already have, and what are their licenses? Every asset must be free to use: CC0 or your own.
   Example: "key.glb and door.glb from Kenney (CC0). No sounds yet."
10. **Content notice** (spooky themes only). What one line should the start screen show about what the app contains?
    Example: "Contains a ghost, darkness and a countdown. No gore and no jump scares."
11. **Calm mode** (spooky themes only). What should calm mode soften? It also removes the countdown, if there is one, so the player can't lose.
    Example: "A softer ghost and slower darkening."

## Answers the SDK can't support

Check each answer against product.md, especially "Out of scope for this version", and against what the SDK supports. If an answer needs something outside these, such as physics, multiplayer or a second scene, say so in a sentence or two, suggest the closest thing that works, and ask the developer to change the answer. Never add scene fields or SDK features to make an answer fit.
