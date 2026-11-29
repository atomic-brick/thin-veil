# scripts

Node scripts for working on the project. They need Node 22 or later and have no dependencies.

- `check.mjs`: runs every project check (`npm run check`). It exits with code 1 when a check finds a problem. Warnings don't fail the run.
- `checks/`: one module per check, plus the readers they share (`project.mjs`, `html.mjs`, `js.mjs`, `css.mjs`). The rules come from `.kiro/steering/tech.md`.
- `serve.mjs`: a local server for testing (`npm run serve`, or `node scripts/serve.mjs 8081` for another port). Like GitHub Pages, it's case-sensitive and serves a folder's index.html. It listens only on localhost, serves only files inside the repo, never serves `.git`, and sends the right content types for `.wasm`, `.glb`, `.mjs` and `.task` files.

## The checks

| Check | What fails it |
|---|---|
| CSP and import map hash | A page with no CSP meta tag, a CSP outside `<head>` or after something that loads, a CSP that allows anything besides `'self'`, `blob:` (worker-src, img-src, connect-src), `'wasm-unsafe-eval'` and import map hashes (script-src), or a hash that doesn't match the page's import map |
| Inline code | An inline script other than the import map, an `on...=` handler, a `<style>` block, a `style=` attribute or a `javascript:` URL |
| Paths | A path starting with `/`, a file loaded from another site, a `data:` URL, or `<base>`. Covers HTML, CSS and browser JS |
| Imports | A relative import, `src`, `href`, import map path or CSS `url()` that doesn't exist or has the wrong case, a bare import such as `three` that the page's import map doesn't list, a missing file that a vendor file imports, or a file whose name differs from Git's only by case |
| Pure files | A pure file that uses a browser API, reads the clock, or imports anything except pure files from its own component and `sdk/shared/` |
| Syntax | `node --check` fails on a JS file we wrote |
| Scenes | Never fails. Prints each app's total size of models, textures and sounds, and warns above about 10 MB. Validating `scene.js` comes with the space spec |

The checks skip `vendor/` (except where the imports check follows imports into it) and `tests/fixtures/`, which holds example projects that are broken on purpose.
