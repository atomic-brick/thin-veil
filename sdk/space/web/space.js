// createSpace(options): the virtual space from an app's scene.js. It renders
// the current scene into the container, with the camera driven by
// orientation and movement, and targets objects with the screen center or
// the hand point. Browser code: the logic lives in ../core/.

import { Box3, Object3D, PCFSoftShadowMap, PerspectiveCamera, Quaternion, Scene, Vector3, WebGLRenderer } from 'three';
import { validateScene, formatProblems, DEFAULTS } from '../core/scene-format.js';
import {
  createAbilityState, targetableIds, handleGesture, updateUse, applyAction, endGame as endGameState, markEnded,
} from '../core/abilities.js';
import { beginDrag, updateDrag, endDrag, dragKind } from '../core/manipulation.js';
import { HELD_CORNER, followPoint } from '../core/held.js';
import { screenRay, pickTarget, growBox } from '../core/targeting.js';
import { clampToArea, eyeHeight } from '../core/room.js';
import { pulseScale, progressAt, openPose, turnAngle, OPEN_MS, TURN_MS, AXES } from '../core/motion.js';
import { buildScene } from './build.js';
import { buildActor } from './actor.js';
import { createOverlay } from './overlay.js';
import { createLabel } from './label.js';
import { gestureLabel } from '../core/label.js';
import { createSound } from './sound.js';
import { createAtmosphere } from './atmosphere.js';
import { FULL_QUALITY } from './scene-effects.js';
import { lightControlProblem } from '../core/light-control.js';
import { createFrameMonitor } from '../core/quality.js';

/** What the player is told when the space turns effects down. */
export const TURNED_DOWN_MESSAGE = 'Effects were turned down to keep things smooth.';

const FOV = 70;
const CENTER = Object.freeze({ x: 0.5, y: 0.5 });
/** How long a pull takes to spring back when the player lets go early, in ms. */
const PULL_BACK_MS = 250;

/**
 * @typedef {object} SpaceOptions
 * @property {import('../core/scene-format.js').SceneFile} scene  What the app's scene.js exports as `scene`.
 * @property {{ on: (name: string, fn: (detail: any) => void) => () => void, off: Function, emit: (name: string, detail?: object) => void }} events  The events bus, from createEvents().
 * @property {{ calm?: boolean, reduceMotion?: boolean, seated?: boolean, captions?: boolean, sound?: boolean }} [settings]  The player's settings at the start. Changes arrive as ui:setting-changed { name, value }. `sound: false` starts muted.
 * @property {HTMLElement} [container]  Where the canvas goes. Default document.body, where it fills the window.
 * @property {{ getRotation: () => { x: number, y: number, z: number, w: number } }} [orientation]  The camera's rotation: −Z forward and +Y up after calibration.
 * @property {{ getPosition: () => { x: number, z: number } }} [movement]  The player's position in metres.
 * @property {{ getState: () => { visible: boolean, pinch: number, point: { x: number, y: number }, wristTurn: number, size?: number | null, drag?: { dx: number, dy: number } | null } }} [hand]
 *   The hand, for targeting with the hand point, for sweeping, for twisting (`wristTurn`) and pulling (`size`, `point`, or the touch `drag`), and for drawing the held object at the hand point.
 * @property {(text: string) => void} [showMessage]  Where to say that effects were turned down for speed, such as `ui.showMessage`. Called at most once.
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
 * @property {(id: string) => void} playSound  Plays a sound of the current scene and emits sound:played { id, caption, loop }, even with sound off.
 * @property {(id: string) => void} stopSound  Stops a sound. Stopping a loop emits sound:stopped { id }.
 * @property {(id: string, options: import('../core/light-control.js').LightControl) => void} setLight  Sets the brightness and flicker of a light of the current scene by its `id` in scene.js: `{ intensity: 0.4, flicker: { amount: 0.35, speed: 3 } }`. `{}` puts it back.
 * @property {(result: 'win' | 'lose') => void} endGame  Emits game:ended { result }, once per scene. Gestures do nothing after it until the next scene loads.
 * @property {() => string | null} getTarget  The id of the object the player is pointing at.
 * @property {() => string | null} getHeld  The id of the object the player holds.
 * @property {(point: { x: number, y: number }) => 'twist' | 'pull' | null} getDragKindAt  What a press at this point on the view, from 0 to 1 across and down, would do: twist or pull the object under it, or nothing. The pointer hand and drag to look use it, so a drag on such an object doesn't look around.
 * @property {() => import('../core/room.js').Area | null} getBounds  The current walking area, which steps takes as `bounds.area`.
 * @property {(look: import('./actor.js').ActorLook) => Promise<import('./actor.js').Actor>} addActor
 *   Puts a figure in the space that isn't an object: it can't be targeted, held or used. It stays when another scene loads, and stop() removes it. Works before start(), so addons can add their figures first.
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
  const { scene: file, events, settings = {}, container = document.body, orientation = null, movement = null, hand = null, showMessage = null } = options ?? {};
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
  /** The figures added with addActor(), which live in the world, so a scene swap leaves them alone. */
  const actors = new Set();
  /** The point each named actor's sounds come from, by the actor's id. */
  const actorVoices = new Map();
  /** @type {{ id: string, promise: Promise<void> } | null} */
  let loading = null;
  let generation = 0;
  const cleanups = [];

  /** The player's settings: the starting values, then each ui:setting-changed. */
  const prefs = { ...settings };
  /** @type {ReturnType<typeof createSound> | null} */
  let sound = null;
  /** @type {ReturnType<typeof createAtmosphere> | null} */
  let atmosphere = null;
  /** What's turned on. A slow device turns shadows and half the particles off, for good. */
  let quality = FULL_QUALITY;
  const frameMonitor = createFrameMonitor();
  let told = false;
  /** Where each object's sounds come from, by object id. They stay in the scene while the object is held. */
  let anchors = new Map();
  /** The aiming label, while the space runs. */
  let label = null;
  /** The view's size in px, for placing the label. */
  const viewSize = { width: 1, height: 1 };
  /** Where the held object is drawn, smoothed, in 0..1 screen space, or null while nothing is held. */
  let heldPoint = null;
  let lastFrameAt = null;

  const entryById = (id) => file.scenes.find((entry) => entry.id === id);
  const sceneIds = () => file.scenes.map((entry) => `"${entry.id}"`).join(', ');

  function resize() {
    if (!renderer) return;
    const width = container === document.body ? window.innerWidth : container.clientWidth;
    const height = container === document.body ? window.innerHeight : container.clientHeight;
    if (width === 0 || height === 0) return;
    viewSize.width = width;
    viewSize.height = height;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    overlay.setView(camera.fov, camera.aspect);
  }

  const reduceMotion = () => prefs.reduceMotion ?? window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const readHand = () => {
    const state = hand?.getState?.();
    return state && typeof state === 'object' ? state : null;
  };

  /** The nearest targetable object along the ray through `point`, the hand point, or the screen center. */
  function findTarget(handState, point) {
    targetBoxes = new Map();
    if (!current || loading || current.state.ended) return null;
    const ray = screenRay({ position: camera.position.toArray(), rotation: camera.quaternion, fov: camera.fov, aspect: camera.aspect }, point ?? handPointOf(handState) ?? CENTER);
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
    const point = handPointOf(handState);
    overlay.setReticle({ visible: point === null, active: target !== null });
    overlay.setOutline(target === null ? null : targetBoxes.get(target) ?? null);
    const aim = point ?? CENTER;
    label?.set(target === null ? '' : gestureLabel(current.state, target, point ? 'hand' : 'touch'), aim.x * viewSize.width, aim.y * viewSize.height);
  }

  /** Where the held object is drawn: at the hand point while the camera sees the hand, smoothed. */
  function updateHeld(now, handState) {
    const dt = lastFrameAt === null ? 0 : Math.min(100, now - lastFrameAt);
    lastFrameAt = now;
    if (current.state.held === null) {
      heldPoint = null;
      return;
    }
    const goal = handPointOf(handState) ?? HELD_CORNER;
    heldPoint = heldPoint === null ? { ...goal } : followPoint(heldPoint, goal, dt);
    overlay.setHeldPoint(heldPoint);
  }

  /** The hand's values for twisting and pulling. */
  function dragInput(handState) {
    return {
      wrist: handState?.wristTurn,
      size: handState?.size,
      y: handState?.point?.y,
      dx: handState?.drag?.dx,
      dy: handState?.drag?.dy,
    };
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
    camera.position.set(position.x, eyeHeight(prefs), position.z);
    camera.updateMatrixWorld();
  }

  /** A held object's sounds come from the player. */
  function placeAnchors() {
    for (const [id, anchor] of anchors) {
      if (current.state.held === id) anchor.position.copy(camera.position);
      else anchor.position.copy(anchor.userData.home);
    }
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

  /** A slide is in metres along the object's own axes, whatever its scale. */
  const scaleOf = (def) => (typeof def.scale === 'number' ? [def.scale, def.scale, def.scale] : def.scale ?? [1, 1, 1]);

  /** Poses an object's opener, 0 closed to 1 open. */
  function poseOpener({ def, opener }, t) {
    const pose = openPose(def.abilities.open, t);
    const scale = scaleOf(def);
    opener.position.set(pose.offset[0] / scale[0], pose.offset[1] / scale[1], pose.offset[2] / scale[2]);
    opener.quaternion.setFromAxisAngle(axis.fromArray(pose.axis), pose.angle);
  }

  const pullWorld = new Vector3();
  const pullRotation = new Quaternion();

  /** Shows an object pulled, 0 where it was to 1 all the way: an object that opens opens, any other comes toward the player. */
  function setPull(object, progress) {
    const { def, holder, opener } = object;
    if (def.abilities.open) {
      poseOpener(object, progress);
      return;
    }
    const metres = (def.abilities.pull.distance ?? DEFAULTS.pullDistance) * progress;
    holder.getWorldPosition(pullWorld);
    pullWorld.set(camera.position.x - pullWorld.x, 0, camera.position.z - pullWorld.z);
    if (pullWorld.lengthSq() < 1e-6) pullWorld.set(0, 0, 1);
    pullWorld.normalize().multiplyScalar(metres);
    holder.getWorldQuaternion(pullRotation).invert();
    pullWorld.applyQuaternion(pullRotation);
    const scale = scaleOf(def);
    opener.position.set(pullWorld.x / scale[0], pullWorld.y / scale[1], pullWorld.z / scale[2]);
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
        // After a pull it is already part way open.
        const from = effect.from ?? 0;
        animations.delete(`${def.id}:pull`);
        animate(`${def.id}:open`, OPEN_MS, (t) => poseOpener(object, from + (1 - from) * t));
        break;
      }
      case 'twist': {
        // Follows the wrist, one to one, so it replaces any turn still settling.
        const { steps, axis: name = DEFAULTS.turnAxis } = def.abilities.turn;
        animations.delete(`${def.id}:turn`);
        turner.quaternion.setFromAxisAngle(axis.fromArray(AXES[name]), (-2 * Math.PI * effect.turns) / steps);
        break;
      }
      case 'pulling':
        animations.delete(`${def.id}:pull`);
        setPull(object, effect.progress);
        break;
      case 'pull':
        animations.delete(`${def.id}:pull`);
        setPull(object, 1);
        break;
      case 'unpull':
        animate(`${def.id}:pull`, PULL_BACK_MS, (t) => setPull(object, effect.from * (1 - t)));
        break;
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

  /**
   * @param {string} gesture  tapped, held, used, released or lost, from hand:*, or lifted.
   * @param {{ drag?: boolean, point?: { x: number, y: number } }} [detail]  A hold from a press that began on an object to twist or pull has `drag: true` and the press point: the object is the one under the point.
   */
  function onGesture(gesture, detail = {}) {
    if (!current || loading) return;
    const { state } = current;
    // A twist follows the wrist itself, so the wrist-turn "use" gesture does nothing to it.
    if (gesture === 'used' && state.drag) return;
    const touchDrag = gesture === 'held' && detail.drag === true && Number.isFinite(detail.point?.x) && Number.isFinite(detail.point?.y);
    let targetId = null;
    if (gesture !== 'lost' && gesture !== 'lifted') {
      placeCamera();
      targetId = findTarget(readHand(), touchDrag ? detail.point : undefined);
    }
    // Holding a dial or something to pull starts a twist or a pull, which the frame loop carries on.
    if (gesture === 'held' && beginDrag(state, targetId, detail.drag === true ? 'touch' : 'hand')) return;
    if (gesture === 'released' || gesture === 'lost' || gesture === 'lifted') apply(endDrag(state));
    apply(handleGesture(state, gesture, targetId));
  }

  /** The frame rate stayed under 30 fps for 3 seconds: shadows off, half the particles, and say so once. */
  function turnDown() {
    const { effects } = current.built;
    quality = Object.freeze({ shadows: false, halved: true });
    renderer.shadowMap.enabled = false;
    effects.setQuality(quality);
    if (effects.canTurnDown) tell();
  }

  /** Says once that effects were turned down, and only when something was actually dropped. */
  function tell() {
    if (told) return;
    told = true;
    showMessage?.(TURNED_DOWN_MESSAGE);
  }

  function frame(now) {
    if (!current || !renderer) return;
    // A scene that is loading builds on the main thread, so its frames don't count.
    if (!loading && quality === FULL_QUALITY && frameMonitor.sample(now)) turnDown();
    placeCamera();
    const handState = readHand();
    updateTargeting(handState);
    if (!loading) {
      apply(updateUse(current.state, { now, targetId: target, hand: handState }));
      // The pinch relaxing ends the hold, and with it a twist or a pull.
      if (current?.state.drag) apply(current.state.hold ? updateDrag(current.state, dragInput(handState)) : endDrag(current.state));
    }
    if (!current || !renderer) return;
    updateHeld(now, handState);
    runAnimations(now);
    updateMarkers(now);
    current.built.effects.update(now, reduceMotion());
    placeAnchors();
    renderer.clear();
    renderer.render(world, camera);
    renderer.clearDepth();
    renderer.render(overlay.scene, overlay.camera);
  }

  function swapIn(built, sounds) {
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
    atmosphere.apply(built.entry.atmosphere);
    renderer.shadowMap.enabled = built.effects.hasShadows && quality.shadows;
    if (quality !== FULL_QUALITY && built.effects.canTurnDown) tell();
    renderer.domElement.setAttribute('aria-label', [file.title, built.entry.title].filter(Boolean).join(': '));
    anchors = new Map();
    for (const def of built.entry.sounds ?? []) {
      // A sound `at` an actor, such as the watcher, has no anchor here: it comes from the actor's voice, below.
      if (!def.at || anchors.has(def.at) || !built.objects.has(def.at)) continue;
      const anchor = new Object3D();
      anchor.userData.home = built.objects.get(def.at).holder.position.clone();
      anchor.position.copy(anchor.userData.home);
      built.root.add(anchor);
      anchors.set(def.at, anchor);
    }
    sound.activate(sounds, new Map([...anchors, ...actorVoices]));
  }

  function createRenderer() {
    try {
      renderer = new WebGLRenderer({ antialias: true });
    } catch (error) {
      throw new Error(`The space needs WebGL2, and this browser couldn't start it (${error instanceof Error ? error.message : error}). Try current Chrome, Edge, Firefox or Safari, with hardware acceleration on.`);
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.type = PCFSoftShadowMap;
    renderer.autoClear = false;
    const canvas = renderer.domElement;
    canvas.setAttribute('role', 'img');
    Object.assign(canvas.style, { display: 'block', width: '100%', height: '100%', touchAction: 'none', userSelect: 'none', webkitUserSelect: 'none', webkitTouchCallout: 'none' });
    if (container === document.body) Object.assign(canvas.style, { position: 'fixed', inset: '0' });
    container.append(canvas);
    label = createLabel(container);
    atmosphere = createAtmosphere({ world, container });
    atmosphere.setReduceMotion(reduceMotion());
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
      let results;
      try {
        results = await Promise.allSettled([buildScene(entry, quality), sound.prepare(entry)]);
      } finally {
        if (loading?.promise === promise) loading = null;
      }
      const [built, sounds] = results;
      if (built.status === 'rejected' || sounds.status === 'rejected' || mine !== generation) {
        if (built.status === 'fulfilled') built.value.dispose();
        if (built.status === 'rejected') throw built.reason;
        if (sounds.status === 'rejected') throw sounds.reason;
        return;
      }
      swapIn(built.value, sounds.value);
      events.emit('scene:loaded', { id: entry.id });
      if (mine === generation && current?.entry === entry) sound.autoplay();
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
    // Everything up to the first await runs inside the caller's tap, so sound can start.
    sound = createSound({ camera, emit: (name, detail) => events.emit(name, detail), muted: prefs.sound === false });
    sound.unlock();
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
    for (const gesture of ['tapped', 'held', 'used', 'released', 'lost']) subscribe(`hand:${gesture}`, (detail) => onGesture(gesture, detail));
    subscribe('game:ended', () => {
      if (current) markEnded(current.state);
    });
    subscribe('ui:setting-changed', (detail) => {
      if (!detail || typeof detail.name !== 'string') return;
      prefs[detail.name] = detail.value;
      if (detail.name === 'sound') sound?.setMuted(detail.value === false);
      if (detail.name === 'reduceMotion') atmosphere?.setReduceMotion(reduceMotion());
    });
    // Emitters with whileUsed keep going while their object keeps being used.
    subscribe('object:used', (detail) => current?.built.effects.noteUsed(detail?.id, performance.now(), detail?.progress));
    // Lights that follow an object dim with its use progress, so a finished object is fully dark.
    subscribe('object:completed', (detail) => current?.built.effects.noteCompleted(detail?.id));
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

  /** Plays or stops one of the current scene's sounds. */
  function soundAction(name, id) {
    if (!current || !sound) throw new Error(`${name}(${describe(id)}): the space hasn't started. Call start() first, and wait for it.`);
    if (name === 'playSound') sound.play(id);
    else sound.stop(id);
  }

  /** @type {Space['setLight']} */
  function setLight(id, options) {
    if (!current) throw new Error(`setLight(${describe(id)}): the space hasn't started. Call start() first, and wait for it.`);
    if (typeof id !== 'string' || id === '') {
      throw new TypeError(`setLight(id, options): id must be the id of a light in scene.js, such as 'candle'. Got ${describe(id)}.`);
    }
    const problem = lightControlProblem(options);
    if (problem) throw new TypeError(`setLight(${describe(id)}, options): ${problem}`);
    if (!current.built.effects.setLight(id, options)) {
      const ids = current.built.effects.lightIds();
      throw new Error(`setLight(${describe(id)}): there's no light with that id in scene "${current.entry.id}". ${ids.length > 0 ? `Lights with an id: ${ids.join(', ')}.` : 'No light in it has an id. Add id: \'candle\' to a light in scene.js.'}`);
    }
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

  /** @type {Space['addActor']} */
  async function addActor(look) {
    const actor = await buildActor(look);
    world.add(actor.figure);
    actors.add(actor);
    // A sound in scene.js with `at: <this id>` comes from the figure's voice, and follows it.
    if (typeof look.id === 'string') actorVoices.set(look.id, actor.voice);
    return {
      setPose: actor.setPose,
      remove() {
        actor.remove();
        actors.delete(actor);
        if (typeof look.id === 'string' && actorVoices.get(look.id) === actor.voice) actorVoices.delete(look.id);
      },
    };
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
    sound?.dispose();
    sound = null;
    anchors = new Map();
    overlay.dispose();
    label?.dispose();
    label = null;
    atmosphere?.dispose();
    atmosphere = null;
    for (const actor of [...actors]) actor.remove();
    actors.clear();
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
    playSound: (id) => soundAction('playSound', id),
    stopSound: (id) => soundAction('stopSound', id),
    setLight,
    endGame,
    getSceneId: () => current?.entry.id ?? null,
    getTarget: () => target,
    getHeld: () => current?.state.held ?? null,
    getDragKindAt(point) {
      if (!current || loading || !Number.isFinite(point?.x) || !Number.isFinite(point?.y)) return null;
      placeCamera();
      return dragKind(current.state, findTarget(readHand(), point));
    },
    getBounds: () => (current ? { ...current.built.area } : null),
    addActor,
  };
}
