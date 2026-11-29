// Imports. Every relative JS import, every local src and href in HTML, every
// import map path and every url() in CSS must point to a file that exists,
// with the exact filename case, because GitHub Pages is case-sensitive and
// Windows isn't. For each page, the check follows the scripts it loads,
// including vendor files, and makes sure the page's import map lists every
// bare name, such as `three`, that those scripts import.

import { parseHtml, htmlRefs, isImportMap, readImportMap } from './html.mjs';
import { cssRefs } from './css.mjs';
import { lexJs, jsImports } from './js.mjs';
import {
  classifyRef, resolveRef, lookup, describeLookup, gitCaseProblems,
  ourFiles, webFiles, isOurs, isHtml, isCss, isJs,
} from './project.mjs';

const isRelativeSpecifier = (specifier) => specifier.startsWith('./') || specifier.startsWith('../');

/**
 * Finds the import map address for a bare specifier, using the longest
 * matching "prefix/" entry when there's no exact entry, as browsers do.
 * @param {Record<string, string>} imports
 * @param {string} specifier
 * @returns {string | null}
 */
export function mapSpecifier(imports, specifier) {
  if (Object.hasOwn(imports, specifier)) return imports[specifier];
  let best = null;
  for (const key of Object.keys(imports)) {
    if (key.endsWith('/') && specifier.startsWith(key) && (best === null || key.length > best.length)) best = key;
  }
  return best === null ? null : imports[best] + specifier.slice(best.length);
}

/** Explains a broken relative import, or returns null when it resolves. */
function relativeImportProblem(project, file, specifier) {
  const resolved = resolveRef(file, specifier);
  if (!resolved) return `Import "${specifier}" points outside the project. Fix the path.`;
  const lower = resolved.path.toLowerCase();
  if (resolved.folder || (!project.lowerFiles.has(lower) && project.lowerDirs.has(lower))) {
    return `Import "${specifier}" names a folder. Browsers need the file name, such as ${specifier.replace(/\/*$/, '')}/index.js.`;
  }
  const result = lookup(project, resolved);
  return result.status === 'ok' ? null : `Import ${describeLookup(specifier, result)}`;
}

/** Checks a local reference from a page or stylesheet. Returns a message or null. */
function localRefProblem(project, file, ref) {
  const resolved = resolveRef(file, ref);
  if (!resolved) return `"${ref}" points outside the project. Fix the path.`;
  const result = lookup(project, resolved);
  return result.status === 'ok' ? null : describeLookup(ref, result);
}

/**
 * Runs the imports check.
 * @param {import('./project.mjs').Project} project
 */
export function checkImports(project) {
  const problems = [];
  const warnings = [];
  const seen = new Set();
  const add = (list, problem) => {
    const key = `${problem.file}|${problem.line}|${problem.message}`;
    if (!seen.has(key)) {
      seen.add(key);
      list.push(problem);
    }
  };

  const importCache = new Map();
  const importsOf = (file) => {
    if (!importCache.has(file)) {
      const { tokens, error } = lexJs(project.read(file));
      importCache.set(file, { imports: error ? [] : jsImports(tokens), error });
    }
    return importCache.get(file);
  };

  // 1. Relative imports in every JS file we wrote, including scripts and tests.
  const ourJs = ourFiles(project, isJs);
  for (const file of ourJs) {
    const { imports, error } = importsOf(file);
    if (error) {
      add(problems, { file, line: error.line, message: `The check couldn't read this file: ${error.message}. If node --check passes, the reader in scripts/checks/js.mjs needs fixing.` });
      continue;
    }
    for (const { specifier, line } of imports) {
      if (!isRelativeSpecifier(specifier)) continue;
      const message = relativeImportProblem(project, file, specifier);
      if (message) add(problems, { file, line, message });
    }
  }

  // 2. Pages: local src and href values, the import map, and every script the page loads.
  const pages = webFiles(project, isHtml);
  const vendorFollowed = new Set();
  for (const page of pages) {
    const elements = parseHtml(project.read(page));

    for (const { ref, line } of htmlRefs(elements)) {
      if (classifyRef(ref) !== 'relative') continue;
      const message = localRefProblem(project, page, ref);
      if (message) add(problems, { file: page, line, message });
    }

    let imports = {};
    for (const map of elements.filter(isImportMap)) {
      const parsed = readImportMap(map.text ?? '');
      if (parsed.error) {
        add(problems, { file: page, line: map.line, message: parsed.error });
        continue;
      }
      for (const [specifier, address] of Object.entries(parsed.imports)) {
        const report = (message) => add(problems, { file: page, line: map.line, message: `Import map entry "${specifier}": ${message}` });
        if (!isRelativeSpecifier(address)) {
          // Paths starting with / and other sites are reported by the paths check.
          if (classifyRef(address) === 'relative') report(`"${address}" must start with ./ or ../, or the browser ignores the entry.`);
          continue;
        }
        if (specifier.endsWith('/') !== address.endsWith('/')) {
          report(`the name and its path "${address}" must both end with /, or neither, or the browser ignores the entry.`);
          continue;
        }
        const resolved = resolveRef(page, address);
        if (!resolved) {
          report(`"${address}" points outside the project.`);
        } else if (specifier.endsWith('/')) {
          const actual = project.lowerDirs.get(resolved.path.toLowerCase());
          if (actual === undefined) report(`the folder "${address}" doesn't exist.`);
          else if (actual !== resolved.path) report(`"${address}" doesn't match the case of the folder "${actual}". GitHub Pages is case-sensitive, so fix the case.`);
        } else {
          const result = lookup(project, { path: resolved.path, folder: false });
          if (result.status !== 'ok') report(describeLookup(address, result));
        }
      }
      imports = { ...imports, ...parsed.imports };
    }

    // Follow the module graph from each script the page loads.
    const queue = [];
    for (const element of elements) {
      if (element.end || element.tag !== 'script' || element.attrs.src === undefined) continue;
      if (classifyRef(element.attrs.src) !== 'relative') continue;
      const resolved = resolveRef(page, element.attrs.src);
      const result = resolved && lookup(project, resolved);
      if (result && result.status === 'ok') queue.push(result.target);
    }
    const visited = new Set();
    while (queue.length > 0) {
      const file = queue.shift();
      if (visited.has(file) || !isJs(file)) continue;
      visited.add(file);
      if (!isOurs(file)) vendorFollowed.add(file);
      const { imports: specifiers, error } = importsOf(file);
      if (error) {
        if (!isOurs(file)) add(warnings, { file, line: error.line, message: `Couldn't read this vendor file to follow its imports (${error.message}).` });
        continue;
      }
      for (const { specifier, line } of specifiers) {
        if (isRelativeSpecifier(specifier)) {
          const message = relativeImportProblem(project, file, specifier);
          if (message) {
            // Our own files were already checked in step 1.
            if (!isOurs(file)) add(problems, { file, line, message });
            continue;
          }
          queue.push(lookup(project, resolveRef(file, specifier)).target);
          continue;
        }
        const kind = classifyRef(specifier);
        if (kind === 'root' || kind === 'other-site') continue; // Reported by the paths check.
        if (kind !== 'relative') {
          add(problems, { file, line, message: `Imports "${specifier}", which browsers can't load. ${page} loads this file.` });
          continue;
        }
        const address = mapSpecifier(imports, specifier);
        if (address === null) {
          add(problems, { file, line, message: `Imports "${specifier}", but the import map in ${page} doesn't list it. Add "${specifier}" to that page's import map.` });
          continue;
        }
        const resolved = resolveRef(page, address);
        const result = resolved && lookup(project, { path: resolved.path, folder: false });
        if (result && result.status === 'ok') {
          queue.push(result.target);
        } else if (isRelativeSpecifier(address)) {
          add(problems, { file, line, message: `Imports "${specifier}" through the import map in ${page}, but ${result ? describeLookup(address, result) : `"${address}" points outside the project.`}` });
        }
      }
    }
  }

  // 3. Stylesheets: url() and @import.
  const styles = webFiles(project, isCss);
  for (const file of styles) {
    for (const { ref, line } of cssRefs(project.read(file))) {
      if (classifyRef(ref) !== 'relative') continue;
      const message = localRefProblem(project, file, ref);
      if (message) add(problems, { file, line, message });
    }
  }

  // 4. Names on disk that differ only by case from the names Git tracks.
  for (const problem of gitCaseProblems(project)) add(problems, problem);

  const count = ourJs.length + pages.length + styles.length;
  const vendorNote = vendorFollowed.size > 0 ? `, ${vendorFollowed.size} vendor ${vendorFollowed.size === 1 ? 'file' : 'files'} followed` : '';
  return { problems, warnings, summary: `${count} ${count === 1 ? 'file' : 'files'}${vendorNote}` };
}
