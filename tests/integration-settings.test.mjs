// Tests for an app's own toggles, such as the timer's pressure mode, and for
// settings saved per app (spec integration, 12.2, 12.4, 12.5).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  SETTING_NAMES, DEFAULT_SETTINGS, STORAGE_PREFIX, visibleSettings, optionalSettingsOf, settingsKey, parseSettings,
  serializeSettings, checkSetting,
} from '../sdk/ui/core.js';
import { SETTING_NAME } from '../sdk/addons/timer/core.js';

const PRESSURE = { name: 'timer', label: 'Pressure mode', default: false };

test('an app that offers no calm mode shows no calm toggle', () => {
  assert.deepEqual(visibleSettings(), ['reduceMotion', 'seated', 'captions', 'sound']);
  assert.deepEqual(visibleSettings({ offerCalm: false }), ['reduceMotion', 'seated', 'captions', 'sound']);
  assert.deepEqual(visibleSettings({ offerCalm: true }), [...SETTING_NAMES]);
});

test('an app\'s own toggles come after the built-in ones, with or without calm mode', () => {
  assert.deepEqual(visibleSettings({ extra: [PRESSURE] }), ['reduceMotion', 'seated', 'captions', 'sound', 'timer']);
  assert.deepEqual(visibleSettings({ offerCalm: true, extra: [PRESSURE] }), [...SETTING_NAMES, 'timer']);
});

test('an addon whose settings have optional gets a toggle named after the addon', () => {
  const addons = { timer: { seconds: 600, optional: { label: 'Pressure mode', default: false } }, watcher: { position: [0, 0, -2] } };
  assert.deepEqual(optionalSettingsOf(addons), [PRESSURE]);
  assert.equal(optionalSettingsOf(addons)[0].name, SETTING_NAME, 'the name the timer listens for');
  assert.deepEqual(optionalSettingsOf({ timer: { seconds: 60, optional: { label: 'Timer', default: true } } }), [{ name: 'timer', label: 'Timer', default: true }]);
  assert.deepEqual(optionalSettingsOf({ timer: { seconds: 60, optional: { label: 'Timer' } } })[0].default, false);
});

test('no addons, or addons with no optional, give no toggles', () => {
  for (const addons of [undefined, null, {}, [], 'timer', { timer: { seconds: 5 } }, { timer: null }]) {
    assert.deepEqual(optionalSettingsOf(addons), [], JSON.stringify(addons));
  }
});

test('a bad optional fails with where it is in scene.js and how to fix it', () => {
  const wrong = (optional) => () => optionalSettingsOf({ timer: { seconds: 5, optional } });
  assert.throws(wrong(null), /^TypeError: scene\.js addons\.timer\.optional is null\. Set it to \{ label: 'Pressure mode', default: false \}, or leave it out\./);
  assert.throws(wrong('on'), /addons\.timer\.optional is "on"\./);
  assert.throws(wrong({}), /^TypeError: scene\.js addons\.timer\.optional\.label is undefined\. Set it to the toggle's text on the start screen, such as 'Pressure mode'\./);
  assert.throws(wrong({ label: '  ' }), /optional\.label is "  "\./);
  assert.throws(wrong({ label: 'Pressure mode', default: 1 }), /^TypeError: scene\.js addons\.timer\.optional\.default is 1\. Set it to true to start with timer on, or false\./);
  assert.throws(() => optionalSettingsOf({ calm: { optional: { label: 'Calm' } } }), /an addon called "calm" can't have a toggle, because the name is one of the built-in settings/);
});

test('a toggle starts with the saved value, then the app\'s default, then off', () => {
  const extra = [PRESSURE, { name: 'night', label: 'Night', default: true }];
  assert.deepEqual(
    { timer: parseSettings(null, DEFAULT_SETTINGS, extra).timer, night: parseSettings(null, DEFAULT_SETTINGS, extra).night },
    { timer: false, night: true },
  );
  const saved = JSON.stringify({ timer: true, night: false });
  const settings = parseSettings(saved, DEFAULT_SETTINGS, extra);
  assert.equal(settings.timer, true);
  assert.equal(settings.night, false);
  // Something that isn't true or false is ignored, like the built-in settings.
  assert.equal(parseSettings(JSON.stringify({ timer: 'yes' }), DEFAULT_SETTINGS, extra).timer, false);
  // Without toggles, a saved one is dropped, as before.
  assert.equal('timer' in parseSettings(saved), false);
});

test('a toggle is saved with the other settings, and nothing else is', () => {
  const extra = [PRESSURE];
  const settings = { ...DEFAULT_SETTINGS, timer: true, secret: 'x' };
  const text = serializeSettings(settings, extra);
  assert.deepEqual(JSON.parse(text), { calm: false, reduceMotion: false, seated: false, captions: true, sound: true, timer: true });
  assert.equal(parseSettings(text, DEFAULT_SETTINGS, extra).timer, true);
  assert.deepEqual(JSON.parse(serializeSettings(settings)), { calm: false, reduceMotion: false, seated: false, captions: true, sound: true });
});

test('a toggle can be changed like any setting, and the error lists it', () => {
  assert.doesNotThrow(() => checkSetting('timer', true, [PRESSURE]));
  assert.throws(() => checkSetting('timer', true), /there's no setting "timer"\. Use calm, reduceMotion, seated, captions, sound\./);
  assert.throws(() => checkSetting('volume', true, [PRESSURE]), /Use calm, reduceMotion, seated, captions, sound, timer\./);
  assert.throws(() => checkSetting('timer', 'on', [PRESSURE]), /setSetting\("timer", value\): value is "on"\. Use true or false\./);
});

test('each app has its own settings key, with the app\'s folder in it', () => {
  assert.equal(settingsKey('/apps/fire-drill/'), 'thin-veil:settings:apps/fire-drill');
  assert.equal(settingsKey('/apps/fire-drill/index.html'), 'thin-veil:settings:apps/fire-drill');
  assert.equal(settingsKey('/thin-veil/apps/escape-room/index.html'), 'thin-veil:settings:apps/escape-room');
  assert.equal(settingsKey('/thin-veil/apps/escape-room'), 'thin-veil:settings:apps/escape-room');
  assert.notEqual(settingsKey('/thin-veil/apps/escape-room/'), settingsKey('/thin-veil/apps/fire-drill/'));
});

test('a page outside apps/ uses its own folder, and a page at the root uses the shared key', () => {
  assert.equal(settingsKey('/tests/fixtures/sdk-demo/index.html'), 'thin-veil:settings:tests/fixtures/sdk-demo');
  assert.equal(settingsKey('/tests/fixtures/sdk-demo/'), 'thin-veil:settings:tests/fixtures/sdk-demo');
  assert.equal(settingsKey('/index.html'), STORAGE_PREFIX);
  assert.equal(settingsKey('/'), STORAGE_PREFIX);
  assert.equal(settingsKey(undefined), STORAGE_PREFIX);
  assert.equal(STORAGE_PREFIX, 'thin-veil:settings');
});
