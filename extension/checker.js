// Runs a check inside the extension's own app page, reading the code in that page.
import { check as run, canCheck } from './check-core.js';
import { loadModel, readCode } from './ocr.js';

export { canCheck };

export function check({ biller, entry, onStep, signal }) {
  const model = loadModel();
  model.catch(() => {}); // Reported by readCode below.
  return run({ biller, entry, onStep, signal, readCode });
}
