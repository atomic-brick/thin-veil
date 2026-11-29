// Runs every project check (npm run check). See tech.md for what each one
// enforces. Exits with code 1 when any check finds a problem; warnings
// don't fail the run.

import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { loadProject } from './checks/project.mjs';
import { checkCsp } from './checks/csp.mjs';
import { checkInline } from './checks/inline.mjs';
import { checkPaths } from './checks/paths.mjs';
import { checkImports } from './checks/imports.mjs';
import { checkPure } from './checks/pure.mjs';
import { checkSyntax } from './checks/syntax.mjs';
import { checkScenes } from './checks/scenes.mjs';

/** The paths Git tracks, or null when Git isn't available here. */
function gitTrackedFiles(root) {
  try {
    const output = execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    return output.split('\0').filter(Boolean);
  } catch {
    return null;
  }
}

const format = ({ file, line, message }) => `      ${file}${line ? `:${line}` : ''}: ${message}`;

const root = fileURLToPath(new URL('..', import.meta.url));
const trackedFiles = gitTrackedFiles(root);
const project = loadProject(root, { trackedFiles });

const checks = [
  ['CSP and import map hash', () => checkCsp(project)],
  ['Inline code', () => checkInline(project)],
  ['Paths', () => checkPaths(project)],
  ['Imports', () => checkImports(project)],
  ['Pure files', () => checkPure(project)],
  ['Syntax', () => checkSyntax(project)],
  ['Scenes', () => checkScenes(project)],
];

console.log('ThinVeil checks\n');
if (trackedFiles === null) {
  console.log('WARN  Git isn\'t available, so file names weren\'t compared with the names Git tracks.\n');
}

let problemCount = 0;
let failedChecks = 0;
const width = Math.max(...checks.map(([name]) => name.length));
for (const [name, run] of checks) {
  const { problems, warnings = [], notes = [], summary } = await run();
  const status = problems.length > 0 ? 'FAIL' : 'PASS';
  console.log(`${status}  ${name.padEnd(width)}  (${summary})`);
  for (const problem of problems) console.log(format(problem));
  for (const warning of warnings) console.log(format({ ...warning, message: `Warning: ${warning.message}` }));
  for (const note of notes) console.log(`      ${note}`);
  problemCount += problems.length;
  if (problems.length > 0) failedChecks++;
}

if (problemCount === 0) {
  console.log(`\nAll ${checks.length} checks passed.`);
} else {
  console.log(`\n${failedChecks} of ${checks.length} checks failed, with ${problemCount} ${problemCount === 1 ? 'problem' : 'problems'}.`);
  process.exitCode = 1;
}
