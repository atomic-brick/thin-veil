# App interview: design

## Approach

The workflow is one manual steering file, `.kiro/steering/new-experience-interview.md`. It holds the whole interview as instructions to the agent. The developer starts it with `/new-experience-interview`, or by adding `#new-experience-interview` to a chat, because Kiro lists manual steering files as slash commands.

There's no hook. Kiro IDE 1.x can't create manual hooks: the v1 hook format has no manual trigger, and Kiro's docs say to use a manual steering file for an on-demand workflow instead (https://kiro.dev/docs/ide/whats-new-v1/hooks).

The SDK doesn't change.

## One source of truth

The interview file doesn't repeat rules that the always-on steering already has. It points the agent to:

- conventions.md: the spec format, the branch, commits, checks and pull request
- structure.md: the app folder layout, and what `scene.js` and `main.js` hold
- tech.md: the CSP, asset formats, the size guideline, and credits
- product.md: what's out of scope, captions, and the rules for spooky apps (content notice, calm mode and the slow reveal)

For the scene format and helpers, the interview file tells the agent to read the SDK's JSDoc types (`sdk/index.js` and what it exposes) and the existing apps' `scene.js` and `main.js`. That way the workflow stays right as the SDK grows, and the agent never invents a field, which structure.md forbids.

## Flow

1. Ask the nine questions one at a time, each with a short example. Ask the two spooky-only questions only for spooky themes. When an answer needs something out of scope, or something the SDK doesn't support, say so and ask for a change.
2. Show the summary, with a proposed kebab-case app name. Write nothing until the developer confirms.
3. Following conventions.md, create `feature/<app-name>` from main, write the spec, and show all three files for one review.
4. After approval, check the SDK. If it has no scene format yet, stop and say so. Otherwise create the app files and the test, one task at a time. List missing assets instead of faking them.
5. Run `npm run check` and `npm test`. Fix problems in the agent's own files and run them again. Stop when the same command fails twice in a row.

## Names

The interview uses the steering's names: the abilities pick up, accept, turn, open and clue; the timer addon for a time limit; the watcher addon for a character that watches the player; and `npm run check`, which includes the scene check.

## Testing

- `tests/steering.test.mjs` reads the steering front matter. The interview file must be `inclusion: manual`, with the front matter first in the file, and product, tech, structure and conventions must stay `inclusion: always`.
- By hand, in Kiro: run `/new-experience-interview`, answer for a made-up app, and check that each message asks one question, that the summary appears, and that declining it leaves `git status` clean.
- `npm test` and `npm run check` pass.

## Not in this spec

- Any app, including the graveyard. Until the space spec defines the scene format, the interview can run and write an app's spec, but it stops before app files (4.4).
- The scene format, helpers and addon settings, which come with the space, events and addon specs.
