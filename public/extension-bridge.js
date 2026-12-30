// Lets the website use the optional Chrome extension to fetch and show a bill.
// The request runs on this device: the extension opens the portal in a background tab and reads the
// code locally. If the extension is not installed, the app still offers the official page.

const EXTENSION_ID = 'bghcfbopeklmdefacghhanlhdclhhmcf';
const TIMEOUT = 120_000;
let counter = 0;
const newId = () => (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${(counter += 1)}`);

function missing(message = 'To check bills here, install the free Chrome extension. You can still copy your number and open the official page below.') {
  return Object.assign(new Error(message), { code: 'extension' });
}

function send(message) {
  return new Promise((resolve, reject) => {
    if (typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) {
      reject(missing());
      return;
    }
    let settled = false;
    const finish = (error, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (error) reject(error);
      else resolve(value);
    };
    const timer = setTimeout(() => finish(missing('The extension did not answer. Reload this page and try again.')), TIMEOUT);
    try {
      chrome.runtime.sendMessage(EXTENSION_ID, message, (response) => {
        const error = chrome.runtime.lastError;
        if (error || !response) finish(missing());
        else finish(null, response);
      });
    } catch {
      finish(missing());
    }
  });
}

export const checker = {
  canCheck: (biller) => Boolean(biller.auto),

  async check({ biller, entry, onStep, signal }) {
    onStep?.('Checking your bill on the official page…');
    const id = newId();
    const cancel = () => { send({ type: 'batwa-cancel', id }).catch(() => {}); };
    signal?.addEventListener('abort', cancel, { once: true });
    let response;
    try {
      response = await send({ type: 'batwa-check', id, billerId: biller.id, number: entry.number });
    } finally {
      signal?.removeEventListener('abort', cancel);
    }
    if (!response.ok) {
      const error = new Error(response.error?.message ?? 'Could not check this bill.');
      error.code = response.error?.code ?? 'unknown';
      if (response.error?.url) error.url = response.error.url;
      throw error;
    }
    onStep?.('Bill found.');
    return { bill: response.bill, url: response.url };
  },
};
