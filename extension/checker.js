// Runs a check from start to finish: open the portal's tab, check, close the tab.
import { CheckError, checkPitc } from './pitc.js';
import { PortalTab } from './portal-tab.js';
import { loadModel, readCode } from './ocr.js';

const providers = { pitc: checkPitc };

export const canCheck = (biller) => biller.auto in providers;

/** One check at a time, across every open Batwa Bills tab. Only ever called from a click. */
export function check({ biller, entry, onStep, signal }) {
  return navigator.locks.request('check', { ifAvailable: true }, async (lock) => {
    if (!lock) throw new CheckError('busy', 'Another bill is being checked. Wait for it to finish.');
    const model = loadModel();
    model.catch(() => {}); // Reported by readCode below.
    onStep(`Opening the ${biller.name} page…`);
    const portal = await PortalTab.open(biller.url, signal);
    const close = () => portal.close();
    signal.addEventListener('abort', close);
    window.addEventListener('pagehide', close);
    try {
      return await providers[biller.auto]({ portal, biller, number: entry.number, readCode, onStep });
    } finally {
      signal.removeEventListener('abort', close);
      window.removeEventListener('pagehide', close);
      await close();
    }
  });
}
