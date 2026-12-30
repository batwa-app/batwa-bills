// Small helpers for building the page. Text is always added as text, never as HTML.

const ICONS = {
  electricity: 'M13 3 5 13.5h6L10 21l8-10.5h-6z',
  gas: 'M12 3c.5 3.5 5.5 5.5 5.5 11a5.5 5.5 0 0 1-11 0c0-2.2 1-3.7 2.2-5 .3 1.5 1 2.3 1.8 2.7C10.3 8.5 10.5 5.5 12 3z',
  water: 'M12 3.5c3 3.7 6 7 6 10.7a6 6 0 0 1-12 0c0-3.7 3-7 6-10.7z',
  phone: 'M5 4h4l1.5 4.5L8.3 10a12 12 0 0 0 5.7 5.7l1.5-2.2L20 15v4a1.5 1.5 0 0 1-1.6 1.5A15.5 15.5 0 0 1 3.5 5.6 1.5 1.5 0 0 1 5 4z',
};

export function icon(type) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'icon');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', ICONS[type]);
  svg.append(path);
  return svg;
}

/** h('a', { href: '#', class: 'btn', onclick: fn }, 'Text', otherNode) */
export function h(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === false) continue;
    if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else node.setAttribute(key, value === true ? '' : value);
  }
  node.append(...children.flat().filter((c) => c !== undefined && c !== null && c !== false));
  return node;
}

export const outside = (href, props, ...children) => h('a', { href, target: '_blank', rel: 'noopener', ...props }, ...children);

export function rupees(amount) {
  const text = Math.abs(amount).toLocaleString('en-PK', { maximumFractionDigits: 2 });
  return amount < 0 ? `Rs ${text} credit` : `Rs ${text}`;
}

/** "2026-11-26" or a timestamp to "26 Nov 2026"; the year is left out for `short`. */
export function day(value, short) {
  const date = new Date(typeof value === 'string' ? `${value}T00:00` : value);
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(!short && { year: 'numeric' }) });
}

/** Whole days from today to an ISO date; negative when it has passed. */
export function daysUntil(iso, now = new Date()) {
  const [y, m, d] = iso.split('-').map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 86_400_000);
}

/** Copies at once, so it still works when the same click also opens another tab. */
export function copy(text) {
  const box = h('textarea', { readonly: true, class: 'offscreen' });
  box.value = text;
  const focused = document.activeElement;
  document.body.append(box);
  box.select();
  let done = false;
  try {
    done = document.execCommand('copy');
  } catch { /* Handled by the caller, which shows the number. */ }
  box.remove();
  focused?.focus?.({ preventScroll: true });
  return done;
}
