# App interview: requirements

A Kiro workflow that creates a new ThinVeil app by interviewing the developer. This spec covers the workflow only. It doesn't build an app.

## 1. Starting the interview

**User story:** As a developer, I want to start the interview from the chat, so that I can make an app without learning the SDK first.

- 1.1 WHEN the developer runs `/new-experience-interview`, or adds `#new-experience-interview` to a chat, THEN Kiro SHALL load `.kiro/steering/new-experience-interview.md`, and the agent SHALL ask the first question.
- 1.2 The interview file SHALL use `inclusion: manual`, so it never loads in other chats.

## 2. The questions

**User story:** As a developer, I want one question at a time, each with an example, so that every answer is easy to give.

- 2.1 The agent SHALL ask one question per message, and wait for the answer before asking the next.
- 2.2 The agent SHALL ask about these topics, in this order:
  1. the place and theme, which doesn't have to be spooky
  2. the goal, and whether there's a time limit
  3. the scenarios: one scene, or several scenarios the player picks from a menu, each with its title, its goal and what's different
  4. the objects and their abilities: pick up, accept, turn, open and clue
  5. the puzzle chain: what unlocks what
  6. whether a character watches the player (the watcher addon), and its settings
  7. whether the player stands still or walks
  8. the win text, and the lose text if the player can lose
  9. the sounds, each with a short caption
  10. the models, textures and sounds the developer already has, and their licenses
- 2.3 WHEN the theme is spooky THEN the agent SHALL also ask for the one-line content notice, and what calm mode softens.
- 2.4 Each question SHALL include a short example answer.
- 2.5 WHEN an answer needs something that product.md lists as out of scope, or something the SDK doesn't support, THEN the agent SHALL say so and ask the developer to change the answer. It SHALL NOT add scene fields or SDK features.

## 3. The summary

**User story:** As a developer, I want to check all my answers before any file is written, so that nothing is built on a misunderstanding.

- 3.1 WHEN the last question is answered THEN the agent SHALL show a summary of the answers, with a proposed app name in kebab-case, and ask the developer to confirm it.
- 3.2 WHEN the developer asks for changes THEN the agent SHALL update the summary and ask again.
- 3.3 The agent SHALL NOT create or change any file before the developer confirms the summary.

## 4. Creating the app

**User story:** As a developer, I want my answers turned into a reviewed spec and then an app, so that the app follows the same rules as the rest of the repo.

- 4.1 WHEN the developer confirms the summary THEN the agent SHALL write `.kiro/specs/<app-name>/` (`requirements.md`, `design.md` and `tasks.md`, as conventions.md describes) and show all three for one review.
- 4.2 WHEN the developer approves the spec THEN the agent SHALL create `apps/<app-name>/` with `index.html`, `scene.js`, `main.js`, `style.css`, `README.md` and `assets/`, plus `tests/<app-name>.test.mjs`.
- 4.3 The agent SHALL take the scene format and the SDK's helpers from the SDK's JSDoc types and the existing apps at that time, and SHALL NOT invent fields or helpers.
- 4.4 WHEN the SDK doesn't define a scene format yet THEN the agent SHALL say so, and stop before creating any app file.
- 4.5 WHEN an asset from the summary isn't in the repo THEN the agent SHALL list the missing files in its message and in the app's README, instead of creating placeholder files.
- 4.6 `tests/<app-name>.test.mjs` SHALL import the app's `scene.js` and check that its objects, their abilities and the addon settings match the confirmed summary.

## 5. Checking the result

- 5.1 WHEN the app files are written THEN the agent SHALL run `npm run check` and `npm test`, fix the problems in the files it wrote, and run them again.
- 5.2 WHEN the same command fails twice in a row THEN the agent SHALL stop and show the error.

## 6. Docs

- 6.1 README.md SHALL have a short "Build your own with Kiro" section that says how to start the interview, what it creates, and that it needs the SDK's scene format.
- 6.2 product.md SHALL list the interview as built, not planned, and structure.md and the README's folder layout SHALL list the new steering file.
- 6.3 KIRO_USAGE.md SHALL describe the workflow and how this spec was used.
