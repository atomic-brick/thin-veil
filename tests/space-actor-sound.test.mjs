// Tests for 3D sounds from an actor (spec study-restyle, 11.6): an actor can have an id, a sound in
// scene.js can come `at` it, and the sound follows the actor. The browser's audio can't run in Node,
// so these check the checks, and the point the figure's sounds come from, with the real Three.js.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as nodeModule from 'node:module';
import { actorLookProblem } from '../sdk/space/core/actor-look.js';
import { validateScene } from '../sdk/space/core/scene-format.js';
import { checkWatcherSettings } from '../sdk/addons/watcher/core.js';

const vendor = new URL('../vendor/three/', import.meta.url).href;
nodeModule.registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'three') return { url: `${vendor}build/three.module.js`, shortCircuit: true };
    if (specifier.startsWith('three/addons/')) return { url: `${vendor}examples/jsm/${specifier.slice('three/addons/'.length)}`, shortCircuit: true };
    return next(specifier, context);
  },
});
const THREE = await import('three');
const { buildActor, VOICE_HEIGHT } = await import('../sdk/space/web/actor.js');

const parts = [{ shape: 'sphere', size: [0.2, 0.25, 0.2], position: [0, 1.6, 0] }];

test('an actor look can have a kebab-case id, with parts, a model or an image', () => {
  assert.equal(actorLookProblem({ parts, id: 'watcher' }), null);
  assert.equal(actorLookProblem({ model: 'assets/ghost.glb', id: 'watcher' }), null);
  assert.equal(actorLookProblem({ image: 'assets/ghost.png', height: 1.65, id: 'watcher' }), null);
  assert.match(actorLookProblem({ parts, id: 'Watcher' }), /id must be a kebab-case name, such as 'watcher'/);
  assert.match(actorLookProblem({ parts, id: 4 }), /id must be a kebab-case name/);
  assert.match(actorLookProblem({ image: 'assets/ghost.png', height: 1, id: 'two words' }), /id must be a kebab-case name/);
});

test('a figure has a point its sounds come from, at its head, that moves and turns with it', async () => {
  const actor = await buildActor({ parts, id: 'watcher' });
  assert.equal(actor.voice.name, 'voice');
  assert.equal(actor.voice.parent, actor.figure);
  assert.equal(actor.voice.position.y, VOICE_HEIGHT);
  assert.equal(VOICE_HEIGHT, 1.4);
  actor.setPose({ position: [2, 0.05, -1], yaw: Math.PI / 2, opacity: 1 });
  actor.figure.updateMatrixWorld(true);
  const world = actor.voice.getWorldPosition(new THREE.Vector3());
  assert.deepEqual(world.toArray().map((n) => Math.round(n * 1e6) / 1e6), [2, 1.45, -1], 'at her head, wherever she is, and as high as she floats');
  actor.remove();
  assert.equal(actor.figure.parent, null);
});

test('scene.js can put a sound at the watcher, and nowhere else that is not an object', () => {
  const scene = (at, addons) => ({
    ...(addons ? { addons } : {}),
    scenes: [{
      id: 'study', title: 'The study', room: { size: [4, 2.8, 4] },
      objects: [{ id: 'music-box', shape: 'box', size: [0.2, 0.1, 0.1], position: [0, 1, -1] }],
      sounds: [{ id: 'whisper', file: 'assets/whisper.wav', caption: 'A whisper', at }],
    }],
  });
  const problems = (at, addons) => validateScene(scene(at, addons)).map(({ message }) => message).filter((message) => /sound|at|comes from/.test(message) && !/assets\//.test(message));
  const watcher = { watcher: checkWatcherSettings({ position: [1, 0, 1], parts }) };
  assert.deepEqual(problems('watcher', watcher), [], 'a scene with the watcher can use it');
  assert.deepEqual(problems('music-box', watcher), [], 'and still an object');
  assert.match(problems('watcher', undefined)[0], /must be the id of an object in this scene, which the sound comes from\. Got "watcher"/, 'without the watcher addon there is no such figure');
  assert.doesNotMatch(problems('watcher', undefined)[0], /the figure that addon adds/);
  assert.match(problems('ghost', watcher)[0], /or 'watcher', the figure that addon adds\. Got "ghost"/);
  assert.match(problems('watcer', watcher)[0], /Did you mean "watcher"\?/);
});
