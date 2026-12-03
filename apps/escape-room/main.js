// The Silent Study: starts the SDK with scene.js and adds the puzzle chain.
// Winding the music box opens the desk drawer, which shows the brass key.
// The door accepting the key opens it, and that wins. The timer addon ends
// the game with a timeout, and the ghost is the watcher addon, both set in scene.js.

import { startApp } from '../../sdk/index.js';
import { scene } from './scene.js';

/**
 * The puzzle rules, called once when the app starts.
 * @param {import('../../sdk/index.js').RuleHelpers} sdk
 */
function rules({ on, open, show, endGame }) {
  // One full turn of the music box (4 steps, back to value 0) opens the drawer, only the first time.
  const stopWinding = on('object:turned', 'music-box', ({ value }) => {
    if (value !== 0) return;
    stopWinding();
    open('desk-drawer');
  });
  on('object:opened', 'desk-drawer', () => show('brass-key'));
  on('object:accepted', 'study-door', () => open('study-door'));
  on('object:opened', 'study-door', () => endGame('win'));
}

const app = await startApp({ scene, rules });

// The ghost flickers while the player looks straight at her, so she needs the player's view.
app?.addons.watcher?.setOrientation(app.orientation);
