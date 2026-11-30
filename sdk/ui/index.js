// Public API of the ui component: the SDK's screens, and the player's
// settings, saved on this device.

export { createUi } from './web/ui.js';
export { loadSettings, saveSettings } from './web/settings.js';
export {
  SETTING_NAMES, DEFAULT_SETTINGS, PRIVACY_MESSAGE, endingFor, optionalSettingsOf, settingsKey,
} from './core.js';
