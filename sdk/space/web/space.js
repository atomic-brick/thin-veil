// createSpace(options): the virtual space from an app's scene.js. It renders
// the current scene into the container, with the camera driven by
// orientation and movement, and targets objects with the screen center or
// the hand point. Browser code: the logic lives in ../core/.

import { Box3, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three';
import { validateScene, formatProblems, DEFAULTS } from '../core/scene-format.js';
import {
  createAbilityState, targetableIds, handleGesture, updateUse, applyAction, endGame as endGameState, markEnded,
} from '../core/abilities.js';
import { screenRay, pickTarget, growBox } from '../core/targeting.js';
import { clampToArea, eyeHeight } from '../core/room.js';
import { pulseScale, progressAt, openPose, turnAngle, OPEN_MS, TURN_MS, AXES } from '../core/motion.js';
import { buildScene } from './build.js';
import { createOverlay } from './overlay.js';

const FOV = 70;
const CENTER = Object.freeze({ x: 0.5, y: 0.5 });

/**
 * @typedef {object} SpaceOptions
 * @property {import('../core/scene-format.js').SceneFile} scene  What the app's scene.js exports as `scene`.
 * @property {{ on: (name: string, fn: (detail: any) => void) => () => void, off: Function, emit: (name: string, detail?: object) => void }} events  The events bus, from createEvents().
 * @property {{ calm?: boolean, reduceMotion?: boolean, seated?: boolean, captions?: boolean, sound?: boolean }} [settings]  The player's settings. The ui changes this object in place, so the space reads it every frame.
 * @property {HTMLElement} [container]  Where the canvas goes. Default document.body, where it fills the window.
 * @property {{ getRotation: () => { x: number, y: number, z: number, w: number } }} [orientation]  The camera's rotation: −Z forward and +Y up after calibration.
 * @property {{ getPosition: () => { x: number, z: number } }} [movement]  The player's position in metres.
 * @property {{ getState: () => { visible: boolean, pinch: number, point: { x: number, y: number }, wristTurn: number } }} [hand]  The hand, for targeting with the hand point and for sweeping.
 */

/**
 * @typedef {object} Space
 * @property {(sceneId?: string) => Promise<void>} start  Validates the scene and shows the first scene, or the one named. Call it in the Start tap, so sound can play.
 * @property {() => void} stop  Stops rendering and frees everything.
 * @property {(id: string) => Promise<void>} loadScene  Builds another scene from scene.js and replaces the current one, with fresh object states. Emits scene:loaded { id }.
 * @property {() => string | null} getSceneId  The current scene's id.
 * @property {(id: string) => void} show  Shows a hidden object.
 * @property {(id: string) => void} hide  Hides an object. A held object goes back to its place first.
 * @property {(id: string) => void} open  Unlocks and opens an object with the open ability. Emits object:opened { id }.
 * @property {(id: string, text: string) => void} setText  Changes a clue's text.
 * @property {(result: 'win' | 'lose') => void} endGame  Emits game:ended { result }, once per scene. Gestures do nothing after it until the next scene loads.
 * @property {() => string | null} getTarget  The id of the object the player is pointing at.
 * @property {() => string | null} getHeld  The id of the object the player holds.
 * @property {() => import('../core/room.js').Area | null} getBounds  The current walking area, which steps takes as `bounds.area`.
 */

const describe = (value) => JSON.stringify(value) ?? String(value);

/** True when the camera sees the hand and reports a usable point. */
const handPointOf = (state) => (state?.visible && Number.isFinite(state.point?.x) && Number.isFinite(state.point?.y) ? state.point : null);

/**
 * Creates the space. Nothing is drawn until start().
 * @param {SpaceOptions} options
 * @returns {Space}
 */
export function createSpace(options) {
  const { scene: file, events, settings = {}, container = document.body, orientation = null, movement = null, hand = null } = options ?? {};
  if (file === null || typeof file !== 'object') {
    throw new TypeError("createSpace(options): options.scene is needed: the object your scene.js exports, from import { scene } from './scene.js'.");
  }
  if (!events || typeof events.on !== 'function' || typeof events.emit !== 'function') {
    throw new TypeError('createSpace(options): options.events is needed: the events bus from createEvents().');
  }
  if (!(container instanceof HTMLElement)) {
    throw new TypeError(`createSpace(options): options.container must be an element, such as document.body. Got ${describe(container)}.`);
  }

  const world = new Scene();
  const camera = new PerspectiveCamera(FOV, 1, 0.05, 100);
  world.add(camera);
  const overlay = createOverlay(world);
  const scratchBox = new Box3();

  /** @type {WebGLRenderer | null} */
  let renderer = null;
  /**
   * @type {{ entry: import('../core/scene-format.js').SceneEntry, built: import('./build.js').BuiltScene,
   *   state: import('../core/abilities.js').AbilityState } | null}
   */
  let current = null;
  /** @type {string | null} */
  let target = null;
  /** The targetable boxes from the last targeting pass, grown to the minimum size, by id. */
  let targetBoxes = new Map();
  /** Open and turn animations in progress, by object id and kind. */
  const animations = new Map();
  const axis = new Vector3();
  let startPromise = null;
  /** @type {{ id: string, promise: Promise<void> } | null} */
  let loading = null;
  let generation = 0;
  const cleanups = [];

  const entryById = (id) => file.scenes.find((entry) => entry.id === id);
  const sceneIds = () => file.scenes.map((entry) => `"${entry.id}"`).join(', ');

  function resize() {
    if (!renderer) return;
    const width = container === document.body ? window.innerWidth : container.clientWidth;
    const height = container === document.body ? window.innerHeight : container.clientHeight;
    if (width === 0 || height === 0) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    overlay.setView(camera.fov, camera.aspect);
  }

  const reduceMotion = () => settings.reduceMotion ?? window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const readHand = () => {
    const state = hand?.getState?.();
    return state && typeof state === 'object' ? state : null;
  };

  /** The nearest targetable object along the ray through the hand point, or the screen center. */
  function findTarget(handState) {
    targetBoxes = new Map();
    if (!current || loading || current.state.ended) return null;
    const ray = screenRay({ position: camera.position.toArray(), rotation: camera.quaternion, fov: camera.fov, aspect: camera.aspect }, handPointOf(handState) ?? CENTER);
    const boxes = [];
    for (const id of targetableIds(current.state)) {
      const object = current.built.objects.get(id);
      if (!object) continue;
      scratchBox.setFromObject(object.holder);
      if (scratchBox.isEmpty()) continue;
      const box = { id, min: scratchBox.min.toArray(), max: scratchBox.max.toArray() };
      boxes.push(box);
      targetBoxes.set(id, growBox(box.min, box.max));
    }
    return pickTarget(ray, boxes, current.entry.reach ?? DEFAULTS.reach)?.id ?? null;
  }

  function updateTargeting(handState) {
    target = findTarget(handState);
    overlay.setReticle({ visible: handPointOf(handState) === null, active: target !== null });
    overlay.setOutline(target === null ? null : targetBoxes.get(target) ?? null);
  }

  function updateMarkers(now) {
    const ids = new Set(targetableIds(current.state));
    const scale = pulseScale(now, reduceMotion());
    for (const [id, object] of current.built.objects) {
      if (!object.marker) continue;
      object.marker.visible = ids.has(id);
      object.marker.scale.setScalar(scale);
    }
  }

  function placeCamera() {
    const rotation = orientation?.getRotation?.();
    if (rotation && [rotation.x, rotation.y, rotation.z, rotation.w].every(Number.isFinite)) {
      camera.quaternion.set(rotation.x, rotation.y, rotation.z, rotation.w).normalize();
    } else {
      camera.quaternion.identity();
    }
    const position = clampToArea(movement?.getPosition?.(), current.built.area);
    camera.position.set(position.x, eyeHeight(settings), position.z);
    camera.updateMatrixWorld();
  }

  function animate(key, duration, step) {
    const start = performance.now();
    const reduce = reduceMotion();
    step(progressAt(start, start, duration, reduce));
    animations.set(key, { start, duration, reduce, step });
  }

  function runAnimations(now) {
    for (const [key, { start, duration, reduce, step }] of animations) {
      const t = progressAt(start, now, duration, reduce);
      step(t);
      if (t >= 1) animations.delete(key);
    }
  }

  /** Shows what a state change looks like. */
  function play(effect) {
    const object = current.built.objects.get(effect.id);
    if (!object) return;
    const { holder, opener, turner, def } = object;
    switch (effect.type) {
      case 'pick':
        overlay.hold(holder);
        break;
      case 'return':
        overlay.release();
        break;
      case 'consume':
        overlay.release();
        holder.visible = false;
        break;
      case 'show':
        holder.visible = true;
        break;
      case 'hide':
        holder.visible = false;
        break;
      case 'open': {
        const ability = def.abilities.open;
        // A slide is in metres along the object's own axes, whatever its scale.
        const scale = typeof def.scale === 'number' ? [def.scale, def.scale, def.scale] : def.scale ?? [1, 1, 1];
        animate(`${def.id}:open`, OPEN_MS, (t) => {
          const pose = openPose(ability, t);
          opener.position.set(pose.offset[0] / scale[0], pose.offset[1] / scale[1], pose.offset[2] / scale[2]);
          opener.quaternion.setFromAxisAngle(axis.fromArray(pose.axis), pose.angle);
        });
        break;
      }
      case 'turn': {
        const { steps, axis: name = DEFAULTS.turnAxis } = def.abilities.turn;
        const turnAxis = new Vector3().fromArray(AXES[name]);
        animate(`${def.id}:turn`, TURN_MS, (t) => turner.quaternion.setFromAxisAngle(turnAxis, turnAngle(steps, effect.from, effect.to, t)));
        break;
      }
      default:
        break;
    }
  }

  /** Shows the effects, then emits the events, so listeners see the space as it now is. */
  function apply({ events: list, effects }) {
    for (const effect of effects) play(effect);
    for (const { name, detail } of list) events.emit(name, detail);
  }

  function onGesture(gesture) {
    if (!current || loading) return;
    let targetId = null;
    if (gesture !== 'lost' && gesture !== 'lifted') {
      placeCamera();
      targetId = findTarget(readHand());
    }
    apply(handleGesture(current.state, gesture, targetId));
  }

  function frame(now) {
    if (!current || !renderer) return;
    placeCamera();
    const handState = readHand();
    updateTargeting(handState);
    if (!loading) apply(updateUse(current.state, { now, targetId: target, hand: handState }));
    if (!current || !renderer) return;
    runAnimations(now);
    updateMarkers(now);
    renderer.clear();
    renderer.render(world, camera);
    renderer.clearDepth();
    renderer.render(overlay.scene, overlay.camera);
  }

  function swapIn(built) {
    overlay.release();
    animations.clear();
    if (current) {
      world.remove(current.built.root);
      current.built.dispose();
    }
    target = null;
    current = { entry: built.entry, built, state: createAbilityState(built.entry) };
    world.add(built.root);
    world.background = built.background;
    renderer.domElement.setAttribute('aria-label', [file.title, built.entry.title].filter(Boolean).join(': '));
  }

  function createRenderer() {
    try {
      renderer = new WebGLRenderer({ antialias: true });
    } catch (error) {
      throw new Error(`The space needs WebGL2, and this browser couldn't start it (${error instanceof Error ? error.message : error}). Try current Chrome, Edge, Firefox or Safari, with hardware acceleration on.`);
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.autoClear = false;
    const canvas = renderer.domElement;
    canvas.setAttribute('role', 'img');
    Object.assign(canvas.style, { display: 'block', width: '100%', height: '100%', touchAction: 'none', userSelect: 'none', webkitUserSelect: 'none', webkitTouchCallout: 'none' });
    if (container === document.body) Object.assign(canvas.style, { position: 'fixed', inset: '0' });
    container.append(canvas);
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(container);
    window.addEventListener('resize', resize);
    cleanups.push(() => {
      observer.disconnect();
      window.removeEventListener('resize', resize);
    });
  }

  /** Builds the scene completely, then swaps it in. A failed build keeps the current scene. */
  function load(entry, mine) {
    const promise = (async () => {
      let built;
      try {
        built = await buildScene(entry);
      } finally {
        if (loading?.promise === promise) loading = null;
      }
      if (mine !== generation) {
        built.dispose();
        return;
      }
      swapIn(built);
      events.emit('scene:loaded', { id: entry.id });
    })();
    loading = { id: entry.id, promise };
    return promise;
  }

  async function run(sceneId, mine) {
    const problems = validateScene(file);
    if (problems.length > 0) {
      const error = new Error(formatProblems(problems));
      error.name = 'SceneError';
      Object.assign(error, { problems });
      throw error;
    }
    const entry = sceneId === undefined ? file.scenes[0] : entryById(sceneId);
    if (!entry) throw new Error(`start(${describe(sceneId)}): there's no scene with that id. Scenes: ${sceneIds()}.`);
    createRenderer();
    listen();
    await load(entry, mine);
    if (mine === generation) renderer.setAnimationLoop(frame);
  }

  /** Listens on the bus until stop(). */
  function subscribe(name, fn) {
    const off = events.on(name, fn);
    cleanups.push(typeof off === 'function' ? off : () => events.off?.(name, fn));
  }

  function listen() {
    for (const gesture of ['tapped', 'held', 'used', 'released', 'lost']) subscribe(`hand:${gesture}`, () => onGesture(gesture));
    subscribe('game:ended', () => {
      if (current) markEnded(current.state);
    });
    const lifted = () => onGesture('lifted');
    window.addEventListener('pointerup', lifted, { passive: true });
    window.addEventListener('pointercancel', lifted, { passive: true });
    cleanups.push(() => {
      window.removeEventListener('pointerup', lifted);
      window.removeEventListener('pointercancel', lifted);
    });
  }

  /** Runs an action from main.js on the current scene. */
  function act(name, id, text) {
    if (!current) throw new Error(`${name}(${describe(id)}): the space hasn't started. Call start() first, and wait for it.`);
    if (typeof id !== 'string' || id === '') {
      throw new TypeError(`${name}(id): id must be the id of an object in scene.js, such as 'brass-key'. Got ${describe(id)}.`);
    }
    apply(applyAction(current.state, name, id, text));
  }

  /** @type {Space['endGame']} */
  function endGame(result) {
    if (!current) throw new Error(`endGame(${describe(result)}): the space hasn't started. Call start() first, and wait for it.`);
    apply(endGameState(current.state, result));
  }

  /** @type {Space['loadScene']} */
  function loadScene(id) {
    if (!current || !renderer) return Promise.reject(new Error(`loadScene(${describe(id)}): the space hasn't started. Call start() first, and wait for it.`));
    const entry = entryById(id);
    if (!entry) return Promise.reject(new Error(`loadScene(${describe(id)}): there's no scene with that id. Scenes: ${sceneIds()}.`));
    if (loading) {
      if (loading.id === id) return loading.promise;
      return Promise.reject(new Error(`loadScene(${describe(id)}): scene "${loading.id}" is still loading. Wait for that loadScene() to finish first.`));
    }
    return load(entry, generation);
  }

  /** @type {Space['start']} */
  function start(sceneId) {
    if (!startPromise) {
      const mine = ++generation;
      startPromise = run(sceneId, mine).catch((error) => {
        if (mine === generation) stop();
        throw error;
      });
    }
    return startPromise;
  }

  /** @type {Space['stop']} */
  function stop() {
    generation++;
    startPromise = null;
    loading = null;
    renderer?.setAnimationLoop(null);
    for (const cleanup of cleanups.splice(0)) cleanup();
    overlay.dispose();
    if (current) {
      world.remove(current.built.root);
      current.built.dispose();
      current = null;
    }
    target = null;
    if (renderer) {
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
      renderer = null;
    }
  }

  return {
    start,
    stop,
    loadScene,
    show: (id) => act('show', id),
    hide: (id) => act('hide', id),
    open: (id) => act('open', id),
    setText: (id, text) => act('setText', id, text),
    endGame,
    getSceneId: () => current?.entry.id ?? null,
    getTarget: () => target,
    getHeld: () => current?.state.held ?? null,
    getBounds: () => (current ? { ...current.built.area } : null),
  };
}
