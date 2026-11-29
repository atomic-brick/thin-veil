// Syntax. Runs `node --check` on every JS file we wrote. Tests never import
// browser files, so this is what catches their syntax errors before a phone
// does. Vendor files and test fixtures are skipped.

import { execFile } from 'node:child_process';
import { join } from 'node:path';
import { ourFiles, isJs } from './project.mjs';

/** Runs `node --check` on one file. Resolves to null, or to the error text. */
function nodeCheck(path) {
  return new Promise((resolve) => {
    execFile(process.execPath, ['--check', path], { timeout: 30_000, windowsHide: true }, (error, _stdout, stderr) => {
      resolve(error ? String(stderr || error.message) : null);
    });
  });
}

/**
 * Turns `node --check` output into a one-line message with a line number.
 * @param {string} output
 * @returns {{ line?: number, message: string }}
 */
export function summarizeNodeCheck(output) {
  const lines = output.replace(/\r\n?/g, '\n').split('\n');
  const where = /:(\d+)\s*$/.exec(lines[0] ?? '');
  const error = lines.find((text) => /^\w*Error\b/.test(text.trim())) ?? lines.find((text) => text.trim()) ?? 'node --check failed';
  return { line: where ? Number(where[1]) : undefined, message: `${error.trim()}. Fix the syntax error.` };
}

/**
 * Runs the syntax check, a few files at a time.
 * @param {import('./project.mjs').Project} project
 * @param {{ concurrency?: number }} [options]
 */
export async function checkSyntax(project, { concurrency = 8 } = {}) {
  const files = ourFiles(project, isJs);
  const problems = [];
  let next = 0;
  const worker = async () => {
    while (next < files.length) {
      const file = files[next++];
      const output = await nodeCheck(join(project.root, file));
      if (output !== null) problems.push({ file, ...summarizeNodeCheck(output) });
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, files.length) }, worker));
  problems.sort((a, b) => a.file.localeCompare(b.file));
  return { problems, summary: `${files.length} ${files.length === 1 ? 'file' : 'files'}` };
}
