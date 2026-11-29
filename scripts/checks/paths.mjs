// Paths. GitHub Pages serves the site from a subfolder
// (atomic-brick.github.io/thin-veil/), so a path starting with / points to
// the wrong place. And the privacy promise means nothing may load from
// another site. Covers our HTML, CSS and browser JS. Scripts and tests run in
// Node, so they're skipped.

import { parseHtml, htmlRefs, isImportMap, readImportMap } from './html.mjs';
import { cssRefs } from './css.mjs';
import { lexJs, jsImports } from './js.mjs';
import { classifyRef, webFiles, isHtml, isCss, isJs } from './project.mjs';

/** XML namespace names look like URLs but load nothing. */
const NAMESPACE = /^https?:\/\/www\.w3\.org\//i;

const ROOT_FIX = 'GitHub Pages serves the site from a subfolder, so use a relative path such as ./ or ../ instead.';
const SITE_FIX = "The CSP blocks other sites, and the privacy promise says the app contacts none. Copy the file into the repo and use a relative path.";
const DATA_FIX = 'The CSP blocks data: URLs. Put the file in the app\'s assets/ folder and use a relative path.';

/** Explains a reference that breaks the path rules, or returns null when it's fine. */
function pathProblem(ref, loads) {
  const kind = classifyRef(ref);
  if (kind === 'root') return `"${ref}" starts with /. ${ROOT_FIX}`;
  if (kind === 'other-site' && loads) return `"${ref}" loads from another site. ${SITE_FIX}`;
  if (kind === 'data' && loads) return `"${ref.slice(0, 40)}..." is a data: URL. ${DATA_FIX}`;
  return null;
}

/** Checks one page. */
export function checkPagePaths(file, source) {
  const problems = [];
  const elements = parseHtml(source);
  for (const element of elements) {
    if (element.tag === 'base' && !element.end) {
      problems.push({ file, line: element.line, message: '<base> changes how every relative path on the page resolves, so the path checks can\'t follow them. Remove it.' });
    }
  }
  for (const { ref, line, loads } of htmlRefs(elements)) {
    const message = pathProblem(ref, loads);
    if (message) problems.push({ file, line, message });
  }
  for (const map of elements.filter(isImportMap)) {
    for (const address of Object.values(readImportMap(map.text ?? '').imports)) {
      const message = pathProblem(address, true);
      if (message) problems.push({ file, line: map.line, message: `Import map: ${message}` });
    }
  }
  return problems;
}

/** Checks one stylesheet. */
export function checkCssPaths(file, source) {
  return cssRefs(source)
    .map(({ ref, line }) => ({ file, line, message: pathProblem(ref, true) }))
    .filter((problem) => problem.message);
}

/** Checks one browser JS file: its imports and its string literals. */
export function checkJsPaths(file, source) {
  const problems = [];
  const { tokens, error } = lexJs(source);
  if (error) return problems; // The imports check reports files it can't read.
  const specifierTokens = new Set();
  for (const { specifier, line, index } of jsImports(tokens)) {
    specifierTokens.add(index);
    const message = pathProblem(specifier, true);
    if (message) problems.push({ file, line, message: `Import ${message}` });
  }
  tokens.forEach((token, index) => {
    if (specifierTokens.has(index)) return;
    if (token.type !== 'str' && token.type !== 'tpl') return;
    const value = token.value;
    if (/^\/[\w.-]/.test(value)) {
      problems.push({ file, line: token.line, message: `The string "${value}" looks like a path starting with /. ${ROOT_FIX}` });
    } else if (/^(https?:)?\/\/[\w-]/i.test(value) && !NAMESPACE.test(value)) {
      problems.push({ file, line: token.line, message: `The string "${value}" points to another site. ${SITE_FIX}` });
    }
  });
  return problems;
}

/**
 * Runs the paths check on our HTML, CSS and browser JS.
 * @param {import('./project.mjs').Project} project
 */
export function checkPaths(project) {
  const pages = webFiles(project, isHtml);
  const styles = webFiles(project, isCss);
  const scripts = webFiles(project, isJs);
  const problems = [
    ...pages.flatMap((file) => checkPagePaths(file, project.read(file))),
    ...styles.flatMap((file) => checkCssPaths(file, project.read(file))),
    ...scripts.flatMap((file) => checkJsPaths(file, project.read(file))),
  ];
  const count = pages.length + styles.length + scripts.length;
  return { problems, summary: `${count} ${count === 1 ? 'file' : 'files'}` };
}
