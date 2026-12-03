// Hand input in the browser: loads MediaPipe Hand Landmarker on demand, opens
// the camera, runs detection and reports gestures. Browser code: the gesture
// logic lives in ./core.js. Camera frames go only to MediaPipe in this page.
// They are never drawn, stored or sent.

import {
  MARKER_FADE_MS, cameraErrorMessage, createDetectClock, createGestures, markerStyle,
} from './core.js';
import { ringStyle } from './core/ring.js';

const MODEL_URL = new URL('../../vendor/mediapipe/hand_landmarker.task', import.meta.url).href;
// FilesetResolver adds "/vision_wasm_internal.js" and ".wasm", so no trailing slash.
const WASM_URL = new URL('../../vendor/mediapipe/wasm', import.meta.url).href;
const HIDDEN_STATE = Object.freeze({ visible: false, pinch: null, point: null, wristTurn: null, size: null, hold: 0 });

/**
 * @typedef {object} HandOptions
 * @property {(name: string, detail: object) => void} emit  Reports hand:tapped, hand:held, hand:used, hand:released, hand:lost and hint:shown, such as events.emit.
 * @property {boolean} [phone]  Whether this is a phone, which uses the rear camera. By default, true for a coarse pointer.
 * @property {(error: Error) => void} [onError]  Called when the camera can't reopen after the tab is shown again. start() reports every other failure.
 */

/**
 * Creates hand input. Nothing loads and the camera stays off until start().
 * @param {HandOptions} options
 */
export function createHand(options) {
  const { emit, onError = (error) => console.warn(error) } = options ?? {};
  if (typeof emit !== 'function') {
    throw new TypeError('createHand: options.emit must be a function, such as events.emit, so the hand can report its gestures.');
  }
  const phone = options.phone ?? window.matchMedia('(pointer: coarse)').matches;
  const clock = createDetectClock();
  let landmarker = null;
  let loading = null;
  let starting = null;
  let wanted = false;
  let session = 0;
  let stream = null;
  let video = null;
  let gestures = null;
  let frameId = 0;
  let lastVideoTime = -1;

  let marker = null;
  /** The ring around the marker that fills while a pinch is kept. */
  let ring = null;

  const send = (list) => {
    for (const { name, detail } of list) emit(name, detail);
  };

  /** The hand marker: a small round element over the scene that never takes touches or clicks. */
  function showMarker() {
    if (!marker) {
      marker = document.createElement('div');
      marker.className = 'tv-hand-marker';
      marker.setAttribute('aria-hidden', 'true');
      Object.assign(marker.style, {
        position: 'fixed',
        left: '0',
        top: '0',
        zIndex: '20',
        borderRadius: '50%',
        boxSizing: 'border-box',
        pointerEvents: 'none',
        opacity: '0',
        transition: `opacity ${MARKER_FADE_MS}ms ease, width 120ms ease, height 120ms ease`,
      });
    }
    if (!marker.isConnected) document.body.append(marker);
    if (!ring) {
      ring = document.createElement('div');
      ring.className = 'tv-hand-ring';
      ring.setAttribute('aria-hidden', 'true');
      Object.assign(ring.style, {
        position: 'fixed', left: '0', top: '0', zIndex: '19', borderRadius: '50%', boxSizing: 'border-box', pointerEvents: 'none', opacity: '0',
      });
    }
    if (!ring.isConnected) document.body.append(ring);
  }

  function drawMarker() {
    if (!marker) return;
    const state = gestures && video ? gestures.getState() : null;
    Object.assign(marker.style, markerStyle({
      visible: Boolean(state?.visible),
      point: state?.point ?? null,
      grip: gestures?.getGrip() ?? 'open',
      width: window.innerWidth,
      height: window.innerHeight,
    }));
    if (ring) {
      Object.assign(ring.style, ringStyle({
        visible: Boolean(state?.visible),
        point: state?.point ?? null,
        grip: gestures?.getGrip() ?? 'open',
        hold: state?.hold ?? 0,
        width: window.innerWidth,
        height: window.innerHeight,
      }));
    }
  }

  async function loadLandmarker() {
    if (landmarker) return landmarker;
    loading ??= (async () => {
      const { FilesetResolver, HandLandmarker } = await import('../../vendor/mediapipe/vision_bundle.mjs');
      const fileset = await FilesetResolver.forVisionTasks(WASM_URL);
      const create = (delegate) => HandLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: MODEL_URL, delegate },
        runningMode: 'VIDEO',
        numHands: 1,
      });
      try {
        return await create('GPU');
      } catch (gpuError) {
        console.warn('Hand input: the GPU option failed, so hand tracking runs on the CPU.', gpuError);
        return create('CPU');
      }
    })();
    try {
      landmarker = await loading;
      return landmarker;
    } catch (error) {
      loading = null;
      throw new Error(cameraErrorMessage('load'), { cause: error });
    }
  }

  async function openCamera() {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error(cameraErrorMessage('unsupported'));
    let opened;
    try {
      opened = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: phone ? { ideal: 'environment' } : 'user',
          width: { ideal: 320 },
          height: { ideal: 240 },
        },
      });
    } catch (error) {
      throw new Error(cameraErrorMessage(error?.name), { cause: error });
    }
    const element = document.createElement('video');
    element.muted = true;
    element.playsInline = true;
    element.setAttribute('playsinline', '');
    element.setAttribute('aria-hidden', 'true');
    // In the page so every browser decodes it, but 1 px and transparent: the image is never shown.
    Object.assign(element.style, {
      position: 'fixed', left: '0', top: '0', width: '1px', height: '1px', opacity: '0', pointerEvents: 'none',
    });
    element.srcObject = opened;
    document.body.append(element);
    try {
      await element.play();
    } catch (error) {
      release(opened, element);
      throw new Error(cameraErrorMessage('play'), { cause: error });
    }
    return { opened, element };
  }

  function release(tracks, element) {
    for (const track of tracks?.getTracks() ?? []) track.stop();
    if (element) {
      element.srcObject = null;
      element.remove();
    }
  }

  /** Whether the camera image is mirrored: a front camera or a desktop webcam. */
  function isMirrored(tracks) {
    const facing = tracks.getVideoTracks()[0]?.getSettings?.().facingMode;
    return facing ? facing === 'user' : !phone;
  }

  function run(camera) {
    stream = camera.opened;
    video = camera.element;
    lastVideoTime = -1;
    clock.reset();
    showMarker();
    cancelAnimationFrame(frameId);
    frameId = requestAnimationFrame(tick);
  }

  function tick(now) {
    if (!video) return;
    frameId = requestAnimationFrame(tick);
    if (video.readyState < 2 || video.currentTime === lastVideoTime) return;
    if (!clock.ready(now)) return;
    lastVideoTime = video.currentTime;
    let result;
    try {
      result = landmarker.detectForVideo(video, now);
    } catch (error) {
      console.warn('Hand input: detection failed on a frame.', error);
      return;
    }
    send(gestures.update({
      time: now,
      landmarks: result?.landmarks?.[0] ?? null,
      // The handedness score is the detector's confidence that this is a hand.
      confidence: (result?.handedness ?? result?.handednesses)?.[0]?.[0]?.score,
      aspect: video.videoWidth / video.videoHeight || 1,
      width: window.innerWidth,
      height: window.innerHeight,
    }));
    drawMarker();
  }

  /** Stops the camera and the loop, and reports a visible hand as lost. */
  function halt() {
    cancelAnimationFrame(frameId);
    frameId = 0;
    release(stream, video);
    stream = null;
    video = null;
    if (gestures) send(gestures.drop());
    drawMarker();
  }

  async function begin(id) {
    // Load and ask for the camera together, so the permission prompt doesn't wait for 23 MB.
    const [loaded, opened] = await Promise.allSettled([loadLandmarker(), openCamera()]);
    const camera = opened.status === 'fulfilled' ? opened.value : null;
    const failure = loaded.status === 'rejected' ? loaded.reason : opened.reason;
    if (failure || id !== session) {
      if (camera) release(camera.opened, camera.element);
      if (failure && id === session) throw failure;
      return false;
    }
    gestures = createGestures({ mirrored: isMirrored(camera.opened), filter: true });
    if (document.hidden) {
      // The tab was hidden while loading: the camera reopens when it's shown again.
      release(camera.opened, camera.element);
      return true;
    }
    run(camera);
    return true;
  }

  async function resume() {
    const id = session;
    try {
      const camera = await openCamera();
      if (id !== session || !wanted || document.hidden || video || !gestures) {
        release(camera.opened, camera.element);
        return;
      }
      run(camera);
    } catch (error) {
      if (id === session) onError(error);
    }
  }

  function onVisibility() {
    if (!wanted) return;
    if (document.hidden) halt();
    // While start() is still loading, begin() sees the tab state when it finishes.
    else if (!video && !starting) resume();
  }
  document.addEventListener('visibilitychange', onVisibility);

  return {
    /**
     * Turns hand input on: loads MediaPipe, then opens the rear camera on a phone or the
     * webcam on a desktop. Call it from a tap, after explaining the camera. Calling it again
     * while it loads or runs reuses the same load and camera.
     * @param {{ optIn?: boolean }} [startOptions] optIn: the desktop player turned on webcam hand mode
     * @returns {Promise<boolean>} true when the camera runs, false on a desktop without optIn or if stop() came first
     * @throws {Error} a message for the player when MediaPipe or the camera fails. Touch and mouse keep working.
     */
    start(startOptions = {}) {
      if (!phone && !startOptions.optIn) return Promise.resolve(false);
      if (starting) return starting;
      if (wanted && (video || document.hidden)) return Promise.resolve(true);
      wanted = true;
      session += 1;
      gestures?.reset();
      const id = session;
      starting = begin(id)
        .catch((error) => {
          if (id === session) wanted = false;
          throw error;
        })
        .finally(() => {
          if (id === session) starting = null;
        });
      return starting;
    },

    /** Turns hand input off: stops the camera and detection. MediaPipe stays loaded for a quick restart. */
    stop() {
      wanted = false;
      session += 1;
      starting = null;
      halt();
    },

    /**
     * The hand's current values: whether it's visible, the pinch strength (0..1, high when pinched:
     * 1 at or below the pinch threshold, 0 at or above the release threshold), the pinch point in
     * 0..1 screen space, and the wrist turn in radians.
     * @returns {{ visible: boolean, pinch: number | null, point: { x: number, y: number } | null, wristTurn: number | null }}
     */
    getState() {
      return video && gestures ? gestures.getState() : { ...HIDDEN_STATE };
    },

    /**
     * Whether the camera is wanted on: true from start() until stop() or a failed start,
     * including while the tab is hidden and the camera is paused.
     * @returns {boolean}
     */
    isOn() {
      return wanted;
    },

    /** Stops everything and removes the page listener. The hand can't start again after this. */
    destroy() {
      this.stop();
      document.removeEventListener('visibilitychange', onVisibility);
      marker?.remove();
      marker = null;
      ring?.remove();
      ring = null;
    },
  };
}
