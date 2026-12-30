// Small readers for the portal's HTML. No DOM, so the same code runs in the extension and in Node tests.

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

export const decode = (s) => s.replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (all, code) => {
  if (code[0] !== '#') return ENTITIES[code.toLowerCase()] ?? all;
  const n = /^#x/i.test(code) ? parseInt(code.slice(2), 16) : Number(code.slice(1));
  return n <= 0x10ffff ? String.fromCodePoint(n) : all;
});

/** The visible pieces of text, in page order. Each piece is the text between two tags. */
export function texts(html) {
  return html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(script|style|textarea|noscript|svg)\b[\s\S]*?<\/\1\s*>/gi, '')
    .split(/<[^>]*>/)
    .map((s) => decode(s).replace(/\s+/g, ' ').trim())
    .filter(Boolean);
}

/** Attributes of every <tag> in the page, with lower-case names. */
export function elements(html, tag) {
  const found = [];
  for (const [, body] of html.matchAll(new RegExp(`<${tag}\\b((?:"[^"]*"|'[^']*'|[^'">])*)>`, 'gi'))) {
    const attrs = {};
    for (const [, name, a, b, c] of body.matchAll(/([^\s=/"']+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"']+)))?/g)) {
      attrs[name.toLowerCase()] = decode(a ?? b ?? c ?? '');
    }
    found.push(attrs);
  }
  return found;
}
