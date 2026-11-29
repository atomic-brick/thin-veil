# tests/fixtures

Test data.

- Real samples recorded with `tools/recorder/`, saved as JSON.
- Synthetic samples, used until real ones are recorded. Their file names end in `.synthetic.json`, and they contain `"source": "synthetic"`.
- `checks/`: small example projects for the check tests. `good/` passes every check. `bad/` breaks each rule on purpose, so `npm run check` skips this whole folder. `scenes/` holds tiny assets for the size totals.
