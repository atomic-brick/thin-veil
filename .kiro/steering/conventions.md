---
inclusion: always
---

# ThinVeil: conventions

## Code style
- 2-space indentation, single quotes, semicolons and LF line endings. `.gitattributes` keeps LF line endings on every machine.
- No linter or formatter. `npm run check` catches syntax errors with `node --check`.
- Named exports only, so each function keeps the same name in the SDK, the apps and the docs.
- JSDoc with parameter and return types on every exported function of the public API (`sdk/index.js` and what it exposes). JSDoc typedefs also describe the scene format, and a one-line type comment above the scene object in `scene.js` gives editor hints without loading any code.

## Naming
- kebab-case for files, folders and scene ids, such as `brass-key`.
- camelCase for functions and variables, and PascalCase for classes.
- Events: `area:past-tense-verb`, such as `object:accepted` and `timer:ended`.

## Pure and browser code
- Pure files never use browser APIs: no `window`, `document`, `navigator`, DOM, WebGL, camera or sensors. Tests import them in Node.
- Pure code takes time from its input, such as each sample's timestamp, never from the clock. A recorded walk then replays in a test exactly as it happened on the phone.
- Browser files stay thin and call pure files for the logic.

## Error messages
- Say what went wrong and how to fix it. Say where it happened: the file, object and field, when there is one.

## Workflow
- **Specs first.** Each feature starts as a spec in `.kiro/specs/<feature>/`:
  - `requirements.md`: user stories with numbered acceptance criteria in EARS form ("WHEN ... THEN the SDK SHALL ..."), covering only what the feature must do now
  - `design.md`: the approach, in about a page
  - `tasks.md`: small numbered tasks, each under an hour and linked to the criteria it covers
- Write `requirements.md`, `design.md` and `tasks.md` together, and show all three at once for a single review. No code is written before the user approves the spec.
- A spec covers one feature that can be tested on its own and finished in about a day.
- **Branches:** `feature/<feature>` for each spec, `fix/<topic>` for fixes, and `docs/<topic>` for changes that only touch docs and steering. Work reaches main through a pull request. The only exception is a setup step the user explicitly says to push to main.
- **Pull requests:** create each pull request with `gh pr create`, with a title and description covering the spec, the changes and how they were tested, and show the user its link. Merge it only after the user approves, with a merge commit (`gh pr merge --merge`), not squash or rebase.
- **Main is the live site:** `npm test` and `npm run check` must pass before every push.
- **Commits:** one task per commit. Use a Conventional Commits prefix (`feat:`, `fix:`, `test:`, `docs:`, `chore:`) and a short lowercase summary, such as `chore: license and steering`. Commit the spec before its code, and tick each task's box in `tasks.md` in that task's commit.

## Docs
- Root `README.md`: the project name, the one-sentence pitch, the folder layout, how to run the tests and checks, local and phone testing, the device checklist, the GitHub Pages setup reminder, and asset credits.
- `KIRO_USAGE.md`: how specs, steering and hooks were used for each feature. Describe only what actually happened in this project, with no invented claims. Each entry names the real spec, hook or commit it describes.

## Working with the user
- When something isn't decided, ask, with a recommendation. Don't invent decisions.
- If a request conflicts with this steering, point out the conflict and ask before deciding.
- If a terminal command fails twice in a row, stop and show the error instead of retrying.
- Never change git config or credentials. If a browser sign-in appears on push, wait for the user to sign in as atomic-brick.
