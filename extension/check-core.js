// Runs a check from start to finish: open the portal's tab, check, close the tab.
// The code reader is passed in, so the extension's service worker can ask its offscreen page to read it.
import { CheckError, checkPitc } from './pitc.js';
import { PortalTab } from './portal-tab.js';

const providers = { pitc: checkPitc };

export const canCheck = (biller) => biller.auto in providers;

let localBusy = false;

/** One check at a time, across the extension's pages and its service worker. Only ever called from a click. */
export function check({ biller, entry, onStep = () => {}, signal, readCode }) {
  const run = async (lock) => {
    if (!lock) throw new CheckError('busy', 'Another bill is being checked. Wait for it to finish.');
    onStep(`Opening the ${biller.name} page…`);
    // A service worker can be stopped after half a minute without Chrome API calls.
    const keepAlive = setInterval(() => { chrome.runtime.getPlatformInfo().catch(() => {}); }, 15_000);
    let portal;
    try {
      portal = await PortalTab.open(biller.url, signal);
      const close = () => portal.close();
      signal.addEventListener('abort', close);
      if (typeof window !== 'undefined') window.addEventListener('pagehide', close);
      try {
        return await providers[biller.auto]({ portal, biller, number: entry.number, readCode, onStep });
      } finally {
        signal.removeEventListener('abort', close);
        if (typeof window !== 'undefined') window.removeEventListener('pagehide', close);
        await close();
      }
    } finally {
      clearInterval(keepAlive);
    }
  };
  if (navigator.locks) {
    return navigator.locks.request('check', { ifAvailable: true }, run);
  }
  if (localBusy) {
    return Promise.reject(new CheckError('busy', 'Another bill is being checked. Wait for it to finish.'));
  }
  localBusy = true;
  return run(true).finally(() => { localBusy = false; });
}
