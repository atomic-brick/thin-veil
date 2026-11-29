// CSP and import map hash. Every page needs a Content-Security-Policy that
// only allows our own site, placed in <head> before anything loads, and the
// policy's hash must match the page's inline import map.

import { createHash } from 'node:crypto';
import { parseHtml, parseCsp, isCspMeta, isImportMap } from './html.mjs';
import { webFiles, isHtml } from './project.mjs';

/** Sources each directive may use. Anything else could let a page reach another site. */
const ALLOWED_SOURCES = {
  'script-src': ["'self'", "'wasm-unsafe-eval'", 'hash'],
  'worker-src': ["'self'", 'blob:'],
  'img-src': ["'self'", 'blob:'],
  'connect-src': ["'self'", 'blob:'],
};
const DEFAULT_SOURCES = ["'self'", "'none'"];

/** Tags that load something, so the CSP must come before them. */
const LOADING_TAGS = new Set(['script', 'link', 'style', 'img', 'audio', 'video', 'source', 'iframe', 'object', 'embed']);

/**
 * The CSP source for an inline script's text, such as 'sha256-...'.
 * The browser hashes the text after normalizing newlines to LF.
 * @param {string} text
 */
export function scriptHash(text) {
  const normalized = text.replace(/\r\n?/g, '\n');
  return `'sha256-${createHash('sha256').update(normalized, 'utf8').digest('base64')}'`;
}

/**
 * Checks one page's CSP and import map.
 * @param {string} file  Project-relative path, for messages.
 * @param {string} source  The page's HTML.
 * @returns {import('./project.mjs').Problem[]}
 */
export function checkPageCsp(file, source) {
  const problems = [];
  const report = (line, message) => problems.push({ file, line, message });
  const elements = parseHtml(source);
  const metas = elements.filter(isCspMeta);

  if (metas.length === 0) {
    report(undefined, 'This page has no Content-Security-Policy. Add <meta http-equiv="Content-Security-Policy" content="default-src \'self\'"> at the top of <head>, plus the parts this page needs (see tech.md).');
    return problems;
  }
  if (metas.length > 1) {
    report(metas[1].line, 'This page has more than one CSP meta tag. Keep a single one, so the policy is easy to read.');
  }
  const meta = metas[0];
  const metaIndex = elements.indexOf(meta);

  // Placement: browsers only apply a CSP meta tag inside <head>, and only to what comes after it.
  const headStart = elements.findIndex((e) => e.tag === 'head' && !e.end);
  const headEnd = elements.findIndex((e) => (e.tag === 'head' && e.end) || (e.tag === 'body' && !e.end));
  if (headStart === -1 || metaIndex < headStart || (headEnd !== -1 && metaIndex > headEnd)) {
    report(meta.line, 'The CSP meta tag must be inside <head>, or the browser ignores it. Move it to the top of <head>.');
  }
  const firstLoad = elements.findIndex((e) => !e.end && LOADING_TAGS.has(e.tag));
  if (firstLoad !== -1 && firstLoad < metaIndex) {
    report(meta.line, `The CSP meta tag comes after a <${elements[firstLoad].tag}> on line ${elements[firstLoad].line}, so that element isn't covered. Move the CSP meta tag above it.`);
  }

  // Sources: only our own site, blob: where tech.md allows it, and hashes in script-src.
  const policy = parseCsp(meta.attrs.content ?? '');
  const defaults = policy.get('default-src');
  if (!defaults || defaults.length !== 1 || defaults[0].toLowerCase() !== "'self'") {
    report(meta.line, "The CSP must start with default-src 'self' and nothing else, so the page can't contact other sites.");
  }
  for (const [directive, sources] of policy) {
    if (directive === 'default-src') continue;
    const allowed = ALLOWED_SOURCES[directive] ?? DEFAULT_SOURCES;
    for (const source of sources) {
      const lower = source.toLowerCase();
      const isHash = /^'sha256-[A-Za-z0-9+/]+={0,2}'$/.test(source);
      const ok = allowed.includes(lower) || (isHash && allowed.includes('hash'));
      if (!ok) {
        report(meta.line, `The CSP allows ${source} in ${directive}. Our pages may only allow 'self', blob: (in worker-src, img-src and connect-src), 'wasm-unsafe-eval' and the import map hash (in script-src). Remove it.`);
      }
    }
  }

  // Hashes: each inline import map needs its hash in script-src, and no other hashes belong there.
  const scriptSources = policy.get('script-src') ?? [];
  const hashes = scriptSources.filter((source) => source.startsWith("'sha256-"));
  const needed = new Set();
  for (const map of elements.filter(isImportMap)) {
    const hash = scriptHash(map.text ?? '');
    needed.add(hash);
    if (!policy.has('script-src')) {
      report(map.line, `This page has an import map but its CSP has no script-src, so the browser blocks the map. Add: script-src 'self' ${hash}`);
    } else if (!hashes.includes(hash)) {
      report(map.line, `The import map's hash isn't in the CSP, so the browser will block it. Replace the old hash in script-src with ${hash}`);
    }
  }
  for (const hash of hashes) {
    if (!needed.has(hash)) {
      report(meta.line, `The CSP lists ${hash}, which matches no import map on this page. Remove it from script-src.`);
    }
  }
  return problems;
}

/**
 * Runs the CSP check on every page we wrote.
 * @param {import('./project.mjs').Project} project
 */
export function checkCsp(project) {
  const pages = webFiles(project, isHtml);
  const problems = pages.flatMap((file) => checkPageCsp(file, project.read(file)));
  return { problems, summary: `${pages.length} ${pages.length === 1 ? 'page' : 'pages'}` };
}
