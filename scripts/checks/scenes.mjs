// Scenes. Validates each app's scene.js with the space's validateScene():
// unknown fields and abilities, references to objects that don't exist,
// missing models, textures and sounds, sounds without captions, and unknown
// addons. Each addon's settings are checked by its own check function, such
// as the timer's checkTimerSettings. It also adds up each app's models,
// textures and sounds, and warns above about 10 MB without failing.

import { join, posix } from 'node:path';
import { pathToFileURL } from 'node:url';
import { validateScene } from '../../sdk/space/core/scene-format.js';
import { describeLookup } from './project.mjs';

export const ASSET_LIMIT_BYTES = 10 * 1024 * 1024;
const ASSET_EXTENSIONS = new Set(['.glb', '.gltf', '.jpg', '.jpeg', '.png', '.webp', '.mp3', '.wav', '.ogg']);

const megabytes = (bytes) => (bytes / (1024 * 1024)).toFixed(1);

/** Each import gets its own query, so a scene.js changed since the last run is read again. */
let loadCount = 0;
const load = (project, rel) => import(`${pathToFileURL(join(project.root, rel)).href}?check=${++loadCount}`);

const pascal = (addon) => addon.split('-').map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join('');

/** 'timer' → 'checkTimerSettings', 'night-light' → 'checkNightLightSettings': an addon's check that throws on bad settings. */
const checkFunctionName = (addon) => `check${pascal(addon)}Settings`;

/** 'watcher' → 'watcherProblems': an addon's check that lists every problem, each with where it is. */
const problemsFunctionName = (addon) => `${pascal(addon).charAt(0).toLowerCase()}${pascal(addon).slice(1)}Problems`;

/**
 * The addons that exist: the folders in sdk/addons/ with an index.js, which
 * sdk/index.js can start. A folder with only a README isn't built yet.
 * @param {import('./project.mjs').Project} project
 * @returns {string[]}
 */
export function addonNamesOf(project) {
  return [...project.dirSet]
    .filter((dir) => /^sdk\/addons\/[^/]+$/.test(dir) && project.fileSet.has(`${dir}/index.js`))
    .map((dir) => dir.slice('sdk/addons/'.length))
    .sort();
}

/**
 * Checks each addon's settings with what its core.js exports: `<name>Problems(settings)`, which lists
 * every problem as { where, message }, such as the watcher's, or `check<Name>Settings(settings)`, which
 * throws on the first, such as the timer's. An addon whose settings name a model file also gets the
 * same exact-case file lookup as the scene's own models.
 * @param {(path: string) => boolean} fileExists  The scene's lookup, which reports a name with the wrong case.
 */
async function checkAddonSettings(project, file, scene, addonNames, fileExists) {
  const problems = [];
  const addons = scene?.addons;
  if (addons === null || typeof addons !== 'object' || Array.isArray(addons)) return problems;
  for (const [name, settings] of Object.entries(addons)) {
    // validateScene already says when an addon's settings aren't an object.
    if (settings === null || typeof settings !== 'object' || Array.isArray(settings)) continue;
    const core = `sdk/addons/${name}/core.js`;
    if (!addonNames.includes(name) || !project.fileSet.has(core)) continue;
    let module;
    try {
      module = await load(project, core);
    } catch (error) {
      problems.push({ file, message: `scene.addons.${name}: ${core} couldn't be loaded to check the settings (${error instanceof Error ? error.message : error}).` });
      continue;
    }
    const listProblems = module[problemsFunctionName(name)];
    const check = module[checkFunctionName(name)];
    if (typeof listProblems === 'function') {
      for (const { where, message } of listProblems(settings)) problems.push({ file, message: `scene.addons.${name}.${where}: ${message}` });
    } else if (typeof check === 'function') {
      try {
        check(settings);
      } catch (error) {
        problems.push({ file, message: `scene.addons.${name}: ${error instanceof Error ? error.message : error}` });
      }
    }
    // A model the addon draws must be in assets/, with exactly the right case. A path the addon's own check
    // already found wrong isn't looked up, so one mistake is reported once.
    const modelProblem = problems.some((problem) => problem.message.startsWith(`scene.addons.${name}.model`));
    if (typeof settings.model === 'string' && !modelProblem && !fileExists(settings.model)) {
      problems.push({ file, message: `scene.addons.${name}.model: "${settings.model}" doesn't exist. Add the file to the app's assets/ folder, or fix the path. File names must match exactly, including capitals.` });
    }
  }
  return problems;
}

/**
 * Checks one app's scene.js.
 * @param {import('./project.mjs').Project} project
 * @param {string} app  Such as 'apps/escape-room'.
 * @param {string[]} addonNames
 * @returns {Promise<import('./project.mjs').Problem[]>}
 */
export async function checkSceneFile(project, app, addonNames) {
  const file = `${app}/scene.js`;
  let scene;
  try {
    ({ scene } = await load(project, file));
  } catch (error) {
    return [{ file, message: `scene.js couldn't be loaded in Node (${error instanceof Error ? error.message : error}). It must be plain data, such as export const scene = { scenes: [...] }, with no browser code.` }];
  }
  if (scene === undefined) {
    return [{ file, message: 'scene.js has no scene export. Add export const scene = { scenes: [...] }.' }];
  }
  const problems = [];
  // A path that differs from the file only by case is reported once, here, with the file's real name.
  const fileExists = (path) => {
    const rel = `${app}/${path}`;
    if (project.fileSet.has(rel)) return true;
    const actual = project.lowerFiles.get(rel.toLowerCase());
    if (actual === undefined) return false;
    problems.push({ file, message: describeLookup(path, { status: 'case', target: rel, actual: actual.slice(app.length + 1) }) });
    return true;
  };
  for (const { where, message } of validateScene(scene, { fileExists, addonNames })) {
    problems.push({ file, message: `${where}: ${message}` });
  }
  problems.push(...await checkAddonSettings(project, file, scene, addonNames, fileExists));
  return problems;
}

/**
 * Runs the scenes check.
 * @param {import('./project.mjs').Project} project
 * @param {{ limitBytes?: number }} [options]
 */
export async function checkScenes(project, { limitBytes = ASSET_LIMIT_BYTES } = {}) {
  const apps = [...project.dirSet].filter((dir) => /^apps\/[^/]+$/.test(dir)).sort();
  const addonNames = addonNamesOf(project);
  const notes = [];
  const warnings = [];
  const problems = [];
  for (const app of apps) {
    const name = app.slice('apps/'.length);
    const assets = project.files.filter((file) => file.startsWith(`${app}/assets/`) && ASSET_EXTENSIONS.has(posix.extname(file).toLowerCase()));
    const total = assets.reduce((sum, file) => sum + project.size(file), 0);
    notes.push(`${name}: ${megabytes(total)} MB of models, textures and sounds`);
    if (total > limitBytes) {
      warnings.push({ file: `${app}/assets/`, message: `${megabytes(total)} MB of models, textures and sounds, above the guideline of about ${megabytes(limitBytes)} MB. Prefer fewer, smaller assets.` });
    }
    if (project.fileSet.has(`${app}/scene.js`)) problems.push(...await checkSceneFile(project, app, addonNames));
  }
  const checked = apps.filter((app) => project.fileSet.has(`${app}/scene.js`)).length;
  return {
    problems,
    warnings,
    notes,
    summary: `${apps.length} ${apps.length === 1 ? 'app' : 'apps'}, ${checked} scene.js ${checked === 1 ? 'file' : 'files'} validated`,
  };
}
