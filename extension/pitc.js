// Checks one bill on bill.pitc.com.pk, the shared site of 13 electricity companies.
// `portal` is a tab open on that site (portal-tab.js), or a stand-in for it in tests.
import { elements, texts } from './html.js';
import { parsePitcBill } from './parse-pitc.js';

export const MAX_TRIES = 3;
export const RETRY_DELAY = 2000;

export class CheckError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

/** The form fields for a saved number: 10 digits is a Customer ID, anything longer a reference number. */
export function searchFields(number) {
  const digits = number.replace(/[UR]$/, '');
  return {
    rbSearchByList: digits.length === 10 ? 'appno' : 'refno',
    searchTextBox: digits,
    ruCodeTextBox: number.endsWith('R') ? 'R' : '',
  };
}

/** What the portal answered: { bill }, { retry: true }, or { error }. */
export function readAnswer(html, name) {
  const bill = parsePitcBill(html);
  if (bill) return { bill };
  if (/invalid captcha/i.test(html)) return { retry: true };
  if (/does not belongs? to/i.test(html)) {
    return { error: new CheckError('number', `${name} says this number is not theirs. Check the number and the company.`) };
  }
  if (/bill-not-found|>\s*Bill Not Found/i.test(html)) { // The portal has two page designs.
    return { error: new CheckError('number', `${name} has no bill for this number. Reference numbers sometimes change, so try the Customer ID on your bill.`) };
  }
  // The portal writes other messages in this element on the search form.
  const [message] = texts(html.match(/<div[^>]*\bid="ua"[^>]*>[\s\S]*?<\/div>/i)?.[0] ?? '');
  if (message) return { error: new CheckError('portal', `${name} says: ${message}`) };
  return { error: new CheckError('unreadable', `The answer from ${name} could not be read automatically. See it on the official page.`) };
}

/**
 * @param readCode turns captcha image bytes (base64) into text
 * @param onStep   called with a short progress message
 * @returns { bill, url } where url is the portal's own page for this bill
 */
export async function checkPitc({ portal, biller, number, readCode, onStep = () => {}, wait = pause }) {
  let html = await portal.html();
  for (let attempt = 1; attempt <= MAX_TRIES; attempt += 1) {
    onStep(attempt === 1 ? 'Reading the code…' : `The code was misread. Trying a new one (${attempt} of ${MAX_TRIES})…`);
    if (attempt > 1) await wait(RETRY_DELAY);

    const inputs = elements(html, 'input');
    const image = elements(html, 'img').find((i) => i.id === 'captchaImage')?.src;
    const box = inputs.find((i) => i.name === 'captchaInput');
    if (!image || !box) throw readAnswer('', biller.name).error;

    const code = await readCode(await portal.image(new URL(image, biller.url).href));
    // A code of the wrong length is certainly misread. Load a fresh one instead of submitting it.
    if (box.maxlength && code.length !== Number(box.maxlength)) {
      if (attempt < MAX_TRIES) html = (await portal.get(biller.url)).html;
      continue;
    }

    if (attempt === 1) onStep('Fetching the bill…');
    const hidden = inputs.filter((i) => i.type === 'hidden' && i.name).map((i) => [i.name, i.value ?? '']);
    const page = await portal.post(biller.url, {
      ...Object.fromEntries(hidden),
      ...searchFields(number),
      captchaInput: code,
      btnSearch: 'Search',
    });
    const answer = readAnswer(page.html, biller.name);
    if (answer.bill) return { bill: answer.bill, url: page.url };
    if (answer.error) {
      // Not back on the search form, so this is probably a bill in a layout the parser does not know.
      if (answer.error.code === 'unreadable' && page.url !== biller.url) answer.error.url = page.url;
      throw answer.error;
    }
    html = page.html; // The answer to a wrong code is a fresh form with a new code.
  }
  throw new CheckError('code', `The code could not be read after ${MAX_TRIES} tries. Try again, or open the official page.`);
}

const pause = (ms) => new Promise((done) => { setTimeout(done, ms); });
