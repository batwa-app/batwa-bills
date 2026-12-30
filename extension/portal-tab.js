// A background tab on the biller's own site. Requests are made from inside that tab, so the browser
// treats them exactly like the site's own form: straight from this device, with the site's cookies.
import { CheckError } from './pitc.js';

const LOAD_TIMEOUT = 45_000;

export class PortalTab {
  #id;
  #closed = false;

  static async open(url, signal) {
    if (signal.aborted) throw cancelled();
    const tab = new PortalTab();
    tab.#id = (await chrome.tabs.create({ url, active: false })).id;
    try {
      await tab.#loaded(signal);
      return tab;
    } catch (error) {
      await tab.close();
      throw error;
    }
  }

  #loaded(signal) {
    return new Promise((resolve, reject) => {
      const finish = (settle, value) => {
        clearTimeout(timer);
        chrome.tabs.onUpdated.removeListener(onUpdated);
        chrome.tabs.onRemoved.removeListener(onRemoved);
        signal.removeEventListener('abort', onAbort);
        settle(value);
      };
      const onUpdated = (id, change) => { if (id === this.#id && change.status === 'complete') finish(resolve); };
      const onRemoved = (id) => { if (id === this.#id) finish(reject, cancelled()); };
      const onAbort = () => finish(reject, cancelled());
      const timer = setTimeout(() => finish(reject, unreachable()), LOAD_TIMEOUT);
      chrome.tabs.onUpdated.addListener(onUpdated);
      chrome.tabs.onRemoved.addListener(onRemoved);
      signal.addEventListener('abort', onAbort);
      if (signal.aborted) onAbort();
      chrome.tabs.get(this.#id).then((tab) => { if (tab.status === 'complete' && tab.url) finish(resolve); }, () => {});
    });
  }

  async #run(func, ...args) {
    let result;
    try {
      [{ result }] = await chrome.scripting.executeScript({ target: { tabId: this.#id }, func, args });
    } catch {
      // Either the tab is gone, or it shows the browser's own "can't reach this page".
      const open = !this.#closed && await chrome.tabs.get(this.#id).catch(() => null);
      throw open ? unreachable() : cancelled();
    }
    if (!result || result.failed) throw unreachable();
    return result;
  }

  async html() {
    return (await this.#run(() => ({ html: document.documentElement.outerHTML }))).html;
  }

  get(url) {
    return this.#run(fetchPage, url, null);
  }

  post(url, fields) {
    return this.#run(fetchPage, url, fields);
  }

  /** Image bytes as base64, because results from the tab must be JSON. */
  async image(url) {
    return (await this.#run(fetchImage, url)).base64;
  }

  async close() {
    if (this.#closed) return;
    this.#closed = true;
    await chrome.tabs.remove(this.#id).catch(() => {});
  }
}

const cancelled = () => new CheckError('cancelled', 'Stopped.');
const unreachable = () => new CheckError('network', 'The official page did not respond. Check your connection and try again.');

// The two functions below run inside the portal's tab, so they cannot use anything defined outside them.

async function fetchPage(url, fields) {
  try {
    const response = await fetch(url, {
      credentials: 'same-origin',
      cache: 'no-store',
      signal: AbortSignal.timeout(30_000),
      ...(fields && { method: 'POST', body: new URLSearchParams(fields) }),
    });
    if (response.status >= 500) return { failed: true };
    return { url: response.url, html: await response.text() };
  } catch {
    return { failed: true };
  }
}

async function fetchImage(url) {
  try {
    const response = await fetch(url, {
      credentials: 'same-origin', cache: 'no-store', signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok) return { failed: true };
    const bytes = new Uint8Array(await response.arrayBuffer());
    return { base64: btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join('')) };
  } catch {
    return { failed: true };
  }
}
