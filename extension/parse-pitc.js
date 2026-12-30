// Reads a PITC electricity bill page. Each value is found by the label printed next to it.
// A value that cannot be read with confidence is left out rather than guessed.
import { texts } from './html.js';

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const AMOUNT = /^-?[\d,]+(?:\.\d+)?(?:\s*CR)?$/i;
const DATE = /^\d{1,2}[ -][A-Za-z]{3}[A-Za-z]*[ -]\d{2,4}$/;

/** "-3,495 CR" and "3,495 CR" both mean Rs 3,495 in the customer's favour. */
export function toAmount(text) {
  const n = Number(text.replace(/[^\d.]/g, ''));
  return n && /^-|CR$/i.test(text) ? -n : n;
}

/** "26 NOV 26" becomes "2026-11-26". */
export function toDate(text) {
  const [day, month, year] = text.split(/[ -]/);
  const m = MONTHS.indexOf(month.slice(0, 3).toLowerCase()) + 1;
  if (!m) return undefined;
  const pad = (n) => String(n).padStart(2, '0');
  return `${year.length === 2 ? `20${year}` : year}-${pad(m)}-${pad(day)}`;
}

/** Returns the bill, or null when the page has no readable amount. */
export function parsePitcBill(html) {
  // The tax certificate on the same page repeats some labels with other values.
  const page = texts(html.split(/<form\b[^>]*formTaxCertificate/i)[0]);

  /** First text matching `value` within `reach` places after a text matching `label`. */
  const after = (label, value, reach = 4) => {
    for (let i = 0; i < page.length; i += 1) {
      if (!label.test(page[i])) continue;
      const hit = page.slice(i + 1, i + 1 + reach).find((t) => value.test(t));
      if (hit) return hit;
    }
    return undefined;
  };
  /** All consecutive texts matching `value`, starting within 3 places after `label`. */
  const column = (label, value) => {
    const start = page.findIndex((t, i) => label.test(t) && page.slice(i + 1, i + 4).some((v) => value.test(v)));
    if (start < 0) return [];
    const first = page.findIndex((t, i) => i > start && value.test(t));
    const rest = page.slice(first);
    const end = rest.findIndex((t) => !value.test(t));
    return end < 0 ? rest : rest.slice(0, end);
  };
  const amount = (label, reach) => {
    const text = after(label, AMOUNT, reach);
    return text === undefined ? undefined : toAmount(text);
  };
  const date = (label) => {
    const text = after(label, DATE);
    return text && toDate(text);
  };

  // At the top of the bill the label is split over lines; on the payment slip it is one line.
  const payable = amount(/^PAYABLE WITHIN(?: DUE DATE)?$/i, 6);
  if (payable === undefined) return null;

  let afterDue = amount(/^PAYABLE AFTER DUE DATE$/i);
  // A late payment never costs less, so a smaller figure is some other number.
  if (afterDue < payable) afterDue = undefined;

  const name = after(/^NAME & ADDRESS$/i, /^[A-Za-z]/)?.split(',')[0].trim();
  const arrears = after(/^Arrears$/i, /^-?[\d,]+(?:\.\d+)?(?:\/\d+)?(?:\s*CR)?$/i);

  const bill = {
    amount: payable,
    afterDue,
    status: payable < 0 ? 'credit' : payable === 0 ? 'nothing-due' : 'due',
    dueDate: date(/(?:^|\W)DUE DATE$/i),
    month: after(/^BILL MONTH$/i, /^[A-Za-z]{3,9}[ -]?\d{2,4}$/),
    issueDate: date(/^ISSUE DATE$/i),
    readingDate: date(/^READING DATE$/i),
    name,
    units: units(column(/^UNITS$/i, /^-?\d[\d,]*(?:\.\d+)?$/), column(/^MF$/i, /^(?:IMP |EXP )?\d+(?:\.\d+)?$/i)),
    currentBill: amount(/^Current Bill$/i),
    arrears: arrears && toAmount(arrears.replace(/\/\d+/, '')),
    referenceNo: after(/^REFERENCE NO$/i, /^\d[\d ]{12,24}(?: ?[UR])?$/i)?.replace(/ /g, ''),
    customerId: after(/^CONSUMER ID$/i, /^\d{6,15}$/),
    tariff: after(/^TARIFF$/i, /^[A-Z]{1,3}-?\d/i),
    connection: after(/^TARIFF CATEGORY$/i, /^[A-Za-z]/),
  };
  return Object.fromEntries(Object.entries(bill).filter(([, v]) => v !== undefined && v !== ''));
}

/** Units used. With net metering, only what came from the grid. Unclear multi-row meters are left out. */
function units(rows, factors) {
  const numbers = rows.map((r) => Number(r.replace(/,/g, '')));
  if (numbers.length === 1) return numbers[0];
  if (numbers.length !== factors.length || !factors.every((f) => /^(IMP|EXP) /i.test(f))) return undefined;
  return numbers.reduce((sum, n, i) => (/^IMP/i.test(factors[i]) ? sum + n : sum), 0);
}
