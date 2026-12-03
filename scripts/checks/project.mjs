// Loads a snapshot of a project folder for the checks: every file's exact
// name, plus helpers to read files and resolve paths the way a browser and
// GitHub Pages do (case-sensitive, folders serve their index.html).

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, posix } from 'node:path';

/** Folders never scanned. */
const SKIPPED = new Set(['.git', 'node_modules']);

/** Files we didn't write: vendored libraries, and fixtures that are broken on purpose. */
const NOT_OURS = ['vendor/', 'tests/fixtures/'];

/** Files that run in Node, not in the browser. tools/polyhaven.mjs is a command line tool that holds Poly Haven's address. */
const NODE_DIRS = ['scripts/', 'tests/', 'tools/polyhaven'];

/**
 * @typedef {object} Problem
 * @property {string} file  Path relative to the project root, with forward slashes.
 * @property {number} [line]  1-based line number, when there is one.
 * @property {string} message  What went wrong and how to fix it.
 */

/**
 * @typedef {object} Project
 * @property {string} root  Absolute path of the project folder.
 * @property {string[]} files  Every file, relative, with forward slashes and exact case.
 * @property {Set<string>} fileSet
 * @property {Set<string>} dirSet  Every folder, relative. The root is ''.
 * @property {Map<string, string>} lowerFiles  Lowercase path to the exact path.
 * @property {Map<string, string>} lowerDirs  Lowercase path to the exact path.
 * @property {string[] | null} trackedFiles  Paths Git tracks, or null to skip the Git comparison.
 * @property {(rel: string) => string} read  Reads a file as UTF-8 text.
 * @property {(rel: string) => number} size  A file's size in bytes.
 */

/**
 * Reads the folder tree under `root`.
 * @param {string} root  Absolute path of the project folder.
 * @param {{ trackedFiles?: string[] | null }} [options]
 * @returns {Project}
 */
export function loadProject(root, { trackedFiles = null } = {}) {
  const files = [];
  const dirs = [''];
  walk(root, '', files, dirs);
  files.sort();
  const cache = new Map();
  return {
    root,
    files,
    fileSet: new Set(files),
    dirSet: new Set(dirs),
    lowerFiles: byLowerCase(files),
    lowerDirs: byLowerCase(dirs),
    trackedFiles,
    read(rel) {
      if (!cache.has(rel)) cache.set(rel, readFileSync(join(root, rel), 'utf8'));
      return cache.get(rel);
    },
    size(rel) {
      return statSync(join(root, rel)).size;
    },
  };
}

function walk(root, rel, files, dirs) {
  for (const entry of readdirSync(join(root, rel), { withFileTypes: true })) {
    if (SKIPPED.has(entry.name)) continue;
    const path = rel ? `${rel}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      dirs.push(path);
      walk(root, path, files, dirs);
    } else if (entry.isFile()) {
      files.push(path);
    }
  }
}

function byLowerCase(paths) {
  const map = new Map();
  for (const path of paths) map.set(path.toLowerCase(), path);
  return map;
}

/** True for files we wrote, as opposed to vendor files and test fixtures. */
export function isOurs(rel) {
  return !NOT_OURS.some((prefix) => rel.startsWith(prefix));
}

/** True for scripts and tests, which run in Node. */
export function isNodeFile(rel) {
  return NODE_DIRS.some((prefix) => rel.startsWith(prefix));
}

const extensionOf = (rel) => posix.extname(rel).toLowerCase();
export const isHtml = (rel) => extensionOf(rel) === '.html' || extensionOf(rel) === '.htm';
export const isCss = (rel) => extensionOf(rel) === '.css';
export const isJs = (rel) => extensionOf(rel) === '.js' || extensionOf(rel) === '.mjs';

/**
 * Our files that pass `test`.
 * @param {Project} project
 * @param {(rel: string) => boolean} test
 */
export function ourFiles(project, test) {
  return project.files.filter((rel) => isOurs(rel) && test(rel));
}

/**
 * Our browser files (not scripts or tests) that pass `test`.
 * @param {Project} project
 * @param {(rel: string) => boolean} test
 */
export function webFiles(project, test) {
  return ourFiles(project, test).filter((rel) => !isNodeFile(rel));
}

/**
 * Sorts a path or URL found in a file into one of these kinds:
 * 'empty', 'fragment' (#id), 'relative', 'root' (starts with one slash),
 * 'other-site' (http:, https: or //), 'data', 'blob', 'javascript',
 * 'contact' (mailto: or tel:) or 'other-scheme'.
 * @param {string} ref
 */
export function classifyRef(ref) {
  const value = ref.trim();
  if (value === '') return 'empty';
  if (value.startsWith('#')) return 'fragment';
  if (value.startsWith('//')) return 'other-site';
  if (value.startsWith('/')) return 'root';
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(value);
  if (!scheme) return 'relative';
  const name = scheme[1].toLowerCase();
  if (name === 'http' || name === 'https') return 'other-site';
  if (name === 'data' || name === 'blob' || name === 'javascript') return name;
  if (name === 'mailto' || name === 'tel') return 'contact';
  return 'other-scheme';
}

/**
 * Resolves a relative reference against the file it appears in.
 * Returns null when the reference points outside the project.
 * @param {string} fromFile  Project-relative path of the file with the reference.
 * @param {string} ref  A relative reference, such as '../sdk/index.js' or 'apps/escape-room/'.
 * @returns {{ path: string, folder: boolean } | null}
 */
export function resolveRef(fromFile, ref) {
  let path = ref.trim().split(/[?#]/)[0];
  try {
    path = decodeURIComponent(path);
  } catch {
    // Keep the path as written if it has a stray % sign.
  }
  const folder = path === '' || path.endsWith('/') || /(^|\/)\.\.?$/.test(path);
  let joined = posix.normalize(posix.join(posix.dirname(fromFile), path)).replace(/\/+$/, '');
  if (joined === '.') joined = '';
  if (joined === '..' || joined.startsWith('../')) return null;
  return { path: joined, folder };
}

/**
 * Looks up a resolved path with exact case, as GitHub Pages does.
 * A folder resolves to its index.html.
 * @param {Project} project
 * @param {{ path: string, folder: boolean }} resolved
 * @returns {{ status: 'ok' | 'case' | 'missing' | 'no-index', target: string, actual?: string }}
 */
export function lookup(project, { path, folder }) {
  const lower = path.toLowerCase();
  const isFolder = folder || (!project.lowerFiles.has(lower) && project.lowerDirs.has(lower));
  if (isFolder) {
    const actual = project.lowerDirs.get(lower);
    if (actual === undefined) return { status: 'missing', target: path };
    if (actual !== path) return { status: 'case', target: path, actual };
    const index = path ? `${path}/index.html` : 'index.html';
    if (project.fileSet.has(index)) return { status: 'ok', target: index };
    return { status: 'no-index', target: index };
  }
  if (project.fileSet.has(path)) return { status: 'ok', target: path };
  const actual = project.lowerFiles.get(lower);
  if (actual !== undefined) return { status: 'case', target: path, actual };
  return { status: 'missing', target: path };
}

/**
 * Explains a failed lookup in one sentence, with the fix.
 * @param {string} ref  The reference as written.
 * @param {ReturnType<typeof lookup>} result
 */
export function describeLookup(ref, result) {
  if (result.status === 'case') {
    return `"${ref}" doesn't match the case of "${result.actual}". GitHub Pages is case-sensitive, so change the reference to match the file name exactly.`;
  }
  if (result.status === 'no-index') {
    return `"${ref}" is a folder with no index.html, so GitHub Pages has nothing to serve. Add ${result.target} or fix the link.`;
  }
  return `"${ref}" points to ${result.target}, which doesn't exist. Fix the path or add the file.`;
}

/**
 * Finds files whose name on disk differs only by case from the name Git
 * tracks. On Windows, renaming a file only by case doesn't change Git's
 * name, and GitHub Pages serves Git's name.
 * @param {Project} project
 * @returns {Problem[]}
 */
export function gitCaseProblems(project) {
  if (!project.trackedFiles) return [];
  const problems = [];
  for (const tracked of project.trackedFiles) {
    if (project.fileSet.has(tracked)) continue;
    const actual = project.lowerFiles.get(tracked.toLowerCase());
    if (actual !== undefined && actual !== tracked) {
      problems.push({
        file: actual,
        message: `Git tracks this file as "${tracked}", and GitHub Pages will serve that name. Rename it in Git too: git mv "${tracked}" "${actual}"`,
      });
    }
  }
  return problems;
}
