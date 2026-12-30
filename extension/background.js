// Clicking the toolbar icon opens the app, or goes to it if it is already open.
chrome.action.onClicked.addListener(async () => {
  const [open] = await chrome.runtime.getContexts({ contextTypes: ['TAB'] });
  if (open) {
    await chrome.tabs.update(open.tabId, { active: true });
    await chrome.windows.update(open.windowId, { focused: true });
  } else {
    await chrome.tabs.create({ url: chrome.runtime.getURL('app.html') });
  }
});

// The website can ask the extension to check a bill. The request still runs on this device:
// the extension opens the portal's own page in a background tab, reads the code locally, and
// returns the result to the page. Nothing is sent to any server of ours.
import { billerById } from './billers.js';
import { checkNumber } from './store.js';
import { canCheck, check } from './check-core.js';
import { CheckError } from './pitc.js';

const SITE_ORIGIN = /^(https:\/\/batwa-bills\.vercel\.app|http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?)$/;
const checks = new Map();

const fail = (code, message, url) => ({ ok: false, error: { code, message, ...(url && { url }) } });

async function ensureOffscreen() {
  if (await chrome.offscreen.hasDocument?.()) return;
  try {
    await chrome.offscreen.createDocument({
      url: 'offscreen.html',
      reasons: ['DOM_SCRAPING'],
      justification: 'Read the code in the biller’s captcha image on this device.',
    });
  } catch (error) {
    // Another request may have created it a moment earlier.
    if (!/single offscreen document/i.test(String(error?.message ?? error))) throw error;
  }
}

async function readCode(base64) {
  await ensureOffscreen();
  const response = await chrome.runtime.sendMessage({ target: 'batwa-offscreen', type: 'read-code', base64 });
  if (!response?.ok) throw new Error(response?.error ?? 'The code reader did not answer.');
  return response.text;
}

chrome.runtime.onMessageExternal.addListener((message, sender, sendResponse) => {
  if (!SITE_ORIGIN.test(sender.origin ?? '')) return;
  if (message?.type === 'ping') {
    sendResponse({ ok: true, version: chrome.runtime.getManifest().version });
    return;
  }
  if (message?.type === 'batwa-cancel') {
    checks.get(String(message.id ?? ''))?.abort();
    sendResponse({ ok: true });
    return;
  }
  if (message?.type !== 'batwa-check') return;

  const biller = billerById(message.billerId);
  if (!biller || !canCheck(biller)) {
    sendResponse(fail('unsupported', 'This biller cannot be checked automatically.'));
    return;
  }
  if (typeof message.number !== 'string') {
    sendResponse(fail('number', 'Enter your number again.'));
    return;
  }
  const checked = checkNumber(biller, message.number);
  if (checked.error) {
    sendResponse(fail('number', checked.error));
    return;
  }

  const id = String(message.id ?? '');
  const controller = new AbortController();
  if (id) checks.set(id, controller);
  check({
    biller,
    entry: { id: 'external', biller: biller.id, number: checked.number },
    signal: controller.signal,
    readCode,
  })
    .then(({ bill, url }) => sendResponse({ ok: true, bill, url }))
    .catch((error) => {
      const known = error instanceof CheckError || typeof error?.code === 'string';
      if (!known) console.error(error);
      sendResponse(fail(
        known ? error.code : 'unknown',
        known ? error.message : 'Something went wrong while checking. You can still use the official page.',
        error?.url,
      ));
    })
    .finally(() => { if (id) checks.delete(id); });
  return true;
});
