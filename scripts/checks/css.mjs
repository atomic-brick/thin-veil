// Finds the paths a stylesheet loads: url(...) values and @import rules.

/**
 * Lists the paths in a stylesheet, with their line numbers.
 * Comments are skipped.
 * @param {string} source
 * @returns {{ ref: string, line: number }[]}
 */
export function cssRefs(source) {
  const text = source
    .replace(/\r\n?/g, '\n')
    .replace(/\/\*[\s\S]*?\*\//g, (comment) => comment.replace(/[^\n]/g, ' '));
  const refs = [];
  const patterns = [
    /url\(\s*(?:"([^"]*)"|'([^']*)'|([^)\s"']*))\s*\)/gi,
    /@import\s+(?:"([^"]*)"|'([^']*)')/gi,
  ];
  for (const pattern of patterns) {
    for (const match of text.matchAll(pattern)) {
      const ref = (match[1] ?? match[2] ?? match[3] ?? '').trim();
      const line = text.slice(0, match.index).split('\n').length;
      refs.push({ ref, line });
    }
  }
  return refs.sort((a, b) => a.line - b.line);
}
