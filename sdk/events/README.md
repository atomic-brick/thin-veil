# sdk/events

The events the SDK reports to apps, the `on()` rule helpers apps use in `main.js`, and the session report. Event names follow `area:past-tense-verb`, such as `object:accepted` and `ui:setting-changed`.

## Files

- `index.js`: the public API.
- `core/bus.js`: `createEvents()`, the events bus. Pure.
- `core/rules.js`: `createRules({ events, actions })`, the rule helpers. Pure.
- `core/report.js`: the session report's logic, and its JSON and CSV. Pure: time comes in with each event.
- `core/describe.js`: describes a value for error messages. Pure.
- `web.js`: `createSessionReport({ events })`, the report with the browser's clock.

## The bus

```js
const events = createEvents();
const stop = events.on('object:accepted', ({ id, item }) => { /* ... */ });
events.emit('object:accepted', { id: 'lock', item: 'brass-key' });
stop(); // or events.off('object:accepted', listener)
```

Listeners run in the order they were added. A listener that throws doesn't stop the others; its error goes to `createEvents({ onError })`, or is rethrown on its own by default, so it shows in the console.

## Rule helpers

```js
const { on, open, show, hide, setText, endGame } = createRules({ events, actions });
on('object:accepted', 'lock', () => open('door'));
on('object:opened', 'door', () => endGame('win'));
on('hint:shown', ({ text }) => { /* every hint */ });
```

`actions` holds the functions that do the work, from the space component: `show(id)`, `hide(id)`, `open(id)`, `setText(id, text)` and `endGame(result)`, with `'win'` or `'lose'`. `endGame` works once per scene, so a win and a timeout can't both end the game.

## Session report

`createSessionReport({ events })` records, for each scene, its time, result, training steps done (objects picked, accepted, opened or turned), mistakes (`object:rejected`), hints (`hint:shown`) and walking steps by source (`steps:taken { count, source }`), plus a timeline. `getReport()` returns it, and `toJson()` and `toCsv()` format it for the end screen's downloads. Nothing is sent anywhere.
