// Shared helpers for the check tests. Not a test file itself.

import { fileURLToPath } from 'node:url';
import { loadProject } from '../scripts/checks/project.mjs';

/**
 * Loads a fixture project from tests/fixtures/checks/<name>/.
 * @param {string} name
 * @param {{ trackedFiles?: string[] | null }} [options]
 */
export function fixture(name, options) {
  return loadProject(fileURLToPath(new URL(`./fixtures/checks/${name}/`, import.meta.url)), options);
}

/**
 * The messages reported for one file.
 * @param {{ file: string, message: string }[]} problems
 * @param {string} file
 */
export function messagesFor(problems, file) {
  return problems.filter((problem) => problem.file === file).map((problem) => problem.message);
}
