// Inline code. The CSP blocks inline scripts, event handlers and styles, so
// pages must not use them. The import map is the one allowed inline script.

import { parseHtml, isImportMap } from './html.mjs';
import { classifyRef, webFiles, isHtml } from './project.mjs';

/**
 * Checks one page for inline code.
 * @param {string} file  Project-relative path, for messages.
 * @param {string} source  The page's HTML.
 * @returns {import('./project.mjs').Problem[]}
 */
export function checkPageInline(file, source) {
  const problems = [];
  const report = (line, message) => problems.push({ file, line, message });
  for (const element of parseHtml(source)) {
    if (element.end) continue;
    if (element.tag === 'script' && element.attrs.src === undefined && !isImportMap(element)) {
      report(element.line, 'Inline <script>. The CSP blocks it. Move the code into a .js file and load it with <script type="module" src="...">.');
    }
    if (element.tag === 'style') {
      report(element.line, 'Inline <style> block. The CSP blocks it. Move the CSS into a .css file and load it with <link rel="stylesheet">.');
    }
    for (const [name, value] of Object.entries(element.attrs)) {
      if (name === 'style') {
        report(element.line, `Inline style attribute on <${element.tag}>. The CSP blocks it. Move it into a .css file, or set the style from JavaScript.`);
      } else if (/^on[a-z]+$/.test(name)) {
        report(element.line, `Inline event handler ${name}= on <${element.tag}>. The CSP blocks it. Attach the handler in JavaScript with addEventListener.`);
      } else if (['src', 'href', 'action', 'formaction'].includes(name) && classifyRef(value) === 'javascript') {
        report(element.line, `javascript: URL in ${name}= on <${element.tag}>. The CSP blocks it. Use a button with a handler attached in JavaScript.`);
      }
    }
  }
  return problems;
}

/**
 * Runs the inline code check on every page we wrote.
 * @param {import('./project.mjs').Project} project
 */
export function checkInline(project) {
  const pages = webFiles(project, isHtml);
  const problems = pages.flatMap((file) => checkPageInline(file, project.read(file)));
  return { problems, summary: `${pages.length} ${pages.length === 1 ? 'page' : 'pages'}` };
}
