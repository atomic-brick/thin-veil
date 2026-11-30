// Sound: each scene's sounds, from the object they belong to when they have
// `at`, and a caption event every time one plays, even with sound off.
// Browser code.

import { Audio, AudioListener, AudioLoader, PositionalAudio } from 'three';
import { DEFAULTS } from '../core/scene-format.js';
import { assetUrl, loadError } from './build.js';

const webAudio = () => typeof window.AudioContext === 'function' || typeof window.webkitAudioContext === 'function';

/**
 * @typedef {object} PreparedSounds  A scene's decoded sounds, ready to swap in.
 * @property {import('../core/scene-format.js').SceneEntry} entry
 * @property {Map<string, AudioBuffer>} buffers  By file.
 */

/**
 * @param {object} options
 * @param {import('three').Camera} options.camera  The listener goes on it.
 * @param {(name: string, detail: object) => void} options.emit
 * @param {boolean} options.muted
 */
export function createSound({ camera, emit, muted }) {
  /** @type {AudioListener | null} */
  let listener = null;
  let wanted = false;
  let sceneId = '';
  /** @type {Map<string, { def: import('../core/scene-format.js').SceneSound, audio: Audio | PositionalAudio | null }>} */
  let sounds = new Map();

  const resume = () => {
    if (wanted && listener && listener.context.state !== 'running' && document.visibilityState === 'visible') {
      listener.context.resume().catch(() => {});
    }
  };
  const onVisibility = () => {
    if (!listener) return;
    if (document.visibilityState === 'hidden') listener.context.suspend().catch(() => {});
    else resume();
  };
  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('pointerdown', resume, { capture: true, passive: true });
  window.addEventListener('keydown', resume, { capture: true, passive: true });

  function find(action, id) {
    const sound = sounds.get(id);
    if (!sound) {
      const ids = [...sounds.keys()];
      throw new Error(`${action}(${JSON.stringify(id) ?? 'nothing'}): there's no sound ${JSON.stringify(id) ?? 'nothing'} in scene "${sceneId}". ${ids.length > 0 ? `Sounds in it: ${ids.join(', ')}.` : 'It has no sounds.'}`);
    }
    return sound;
  }

  function stopAll() {
    for (const [id, { def, audio }] of sounds) {
      if (audio?.isPlaying) {
        audio.stop();
        if (def.loop) emit('sound:stopped', { id });
      }
      audio?.removeFromParent();
      audio?.disconnect();
    }
    sounds = new Map();
  }

  return {
    /** Starts sound. Call it inside a tap: browsers only allow sound after one. */
    unlock() {
      wanted = true;
      if (!listener && webAudio()) {
        try {
          listener = new AudioListener();
          listener.setMasterVolume(muted ? 0 : 1);
          camera.add(listener);
        } catch {
          listener = null;
        }
      }
      resume();
    },

    /**
     * Loads and decodes a scene's sounds, each file once.
     * @param {import('../core/scene-format.js').SceneEntry} entry
     * @returns {Promise<PreparedSounds>}
     */
    async prepare(entry) {
      const buffers = new Map();
      const defs = entry.sounds ?? [];
      if (defs.length === 0 || !webAudio()) return { entry, buffers };
      const loader = new AudioLoader();
      const files = [...new Set(defs.map((def) => def.file))];
      await Promise.all(files.map(async (file) => {
        try {
          buffers.set(file, await loader.loadAsync(assetUrl(file)));
        } catch (error) {
          const users = defs.filter((def) => def.file === file).map((def) => `sound "${def.id}"`);
          throw loadError(file, users.join(' and '), entry.id, error);
        }
      }));
      return { entry, buffers };
    },

    /**
     * Swaps in a scene's sounds. The old scene's sounds stop.
     * @param {PreparedSounds} prepared
     * @param {Map<string, import('three').Object3D>} anchors  Where each object's sounds come from, by object id.
     */
    activate({ entry, buffers }, anchors) {
      stopAll();
      sceneId = entry.id;
      for (const def of entry.sounds ?? []) {
        let audio = null;
        const buffer = buffers.get(def.file);
        if (listener && buffer) {
          audio = def.at ? new PositionalAudio(listener) : new Audio(listener);
          audio.setBuffer(buffer);
          audio.setLoop(def.loop === true);
          audio.setVolume(def.volume ?? DEFAULTS.volume);
          if (def.at) anchors.get(def.at)?.add(audio);
        }
        sounds.set(def.id, { def, audio });
      }
    },

    /** Plays the scene's autoplay sounds. */
    autoplay() {
      for (const [id, { def }] of sounds) if (def.autoplay) this.play(id);
    },

    /** Plays a sound from the start, and emits its caption. A loop that is playing carries on. */
    play(id) {
      const { def, audio } = find('playSound', id);
      emit('sound:played', { id, caption: def.caption, loop: def.loop === true });
      if (!audio) return;
      if (audio.isPlaying) {
        if (def.loop) return;
        audio.stop();
      }
      audio.play();
    },

    /** Stops a sound. Stopping a loop emits sound:stopped, so a caption kept up can go. */
    stop(id) {
      const { def, audio } = find('stopSound', id);
      if (!audio?.isPlaying) return;
      audio.stop();
      if (def.loop) emit('sound:stopped', { id });
    },

    /** @param {boolean} value */
    setMuted(value) {
      muted = value;
      listener?.setMasterVolume(value ? 0 : 1);
    },

    isMuted: () => muted,

    dispose() {
      stopAll();
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pointerdown', resume, { capture: true });
      window.removeEventListener('keydown', resume, { capture: true });
      if (listener) {
        // Three.js shares one audio context, so it stays open for any other space.
        listener.removeFromParent();
        listener = null;
      }
      wanted = false;
    },
  };
}
