// Scenes. For now this adds up each app's models, textures and sounds and
// warns above about 10 MB, without failing. Validating scene.js itself
// (abilities, object references, captions, addon settings) comes with the
// space spec, because the scene format isn't designed yet.

import { posix } from 'node:path';

export const ASSET_LIMIT_BYTES = 10 * 1024 * 1024;
const ASSET_EXTENSIONS = new Set(['.glb', '.gltf', '.jpg', '.jpeg', '.png', '.webp', '.mp3']);

const megabytes = (bytes) => (bytes / (1024 * 1024)).toFixed(1);

/**
 * Runs the scenes check.
 * @param {import('./project.mjs').Project} project
 * @param {{ limitBytes?: number }} [options]
 */
export function checkScenes(project, { limitBytes = ASSET_LIMIT_BYTES } = {}) {
  const apps = [...project.dirSet].filter((dir) => /^apps\/[^/]+$/.test(dir)).sort();
  const notes = [];
  const warnings = [];
  for (const app of apps) {
    const name = app.slice('apps/'.length);
    const assets = project.files.filter((file) => file.startsWith(`${app}/assets/`) && ASSET_EXTENSIONS.has(posix.extname(file).toLowerCase()));
    const total = assets.reduce((sum, file) => sum + project.size(file), 0);
    notes.push(`${name}: ${megabytes(total)} MB of models, textures and sounds`);
    if (total > limitBytes) {
      warnings.push({ file: `${app}/assets/`, message: `${megabytes(total)} MB of models, textures and sounds, above the guideline of about ${megabytes(limitBytes)} MB. Prefer fewer, smaller assets.` });
    }
  }
  if (apps.some((app) => project.fileSet.has(`${app}/scene.js`))) {
    notes.push('scene.js validation comes with the space spec.');
  }
  return { problems: [], warnings, notes, summary: `${apps.length} ${apps.length === 1 ? 'app' : 'apps'}` };
}
