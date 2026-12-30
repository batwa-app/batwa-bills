// Saved billers, kept on this device: localStorage on the site, chrome.storage.local in the extension.
// Nothing here uses the network.
import { billerById } from './billers.js';

export const KEY = 'batwa-bills:v1';
export const RESULTS_KEY = `${KEY}:results`;
const FILE_APP = 'batwa-bills';
const MAX_NICKNAME = 40;
const MAX_ENTRIES = 500;

const asciiDigits = (s) => s
  .replace(/[۰-۹]/g, (d) => d.charCodeAt(0) - 0x06f0)
  .replace(/[٠-٩]/g, (d) => d.charCodeAt(0) - 0x0660);

export function cleanNumber(biller, raw) {
  const s = asciiDigits(String(raw ?? '')).replace(/[\s\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').toUpperCase();
  return biller.keep ? s : s.replace(/[-‐-―]/g, '');
}

/** Returns { number, label } or { error }. */
export function checkNumber(biller, raw) {
  const number = cleanNumber(biller, raw);
  if (!number) return { error: `Enter your ${lowerFirst(biller.numberLabel)}.` };
  if (biller.formats) {
    const match = biller.formats.find((f) => f.pattern.test(number));
    if (match) return { number, label: match.label };
    return { error: `That doesn’t look right (${number.length} characters). ${biller.hint}` };
  }
  if (!/^[A-Z0-9][A-Z0-9/-]{0,29}$/.test(number)) {
    return { error: 'Use only letters, digits, slashes and dashes, up to 30 characters.' };
  }
  return { number, label: biller.numberLabel };
}

const lowerFirst = (s) => s[0].toLowerCase() + s.slice(1);

/** What goes on the clipboard. The U/R printed after a reference number has its own box on the portal. */
export const numberToCopy = (number) => number.replace(/^(\d{14,18})[UR]$/, '$1');

/** Builds a valid entry from untrusted input, or returns { error }. */
export function makeEntry({ biller: billerId, number, extra, nickname }) {
  const biller = billerById(billerId);
  if (!biller) return { error: 'Unknown biller.' };
  const checked = checkNumber(biller, number);
  if (checked.error) return checked;
  const entry = {
    biller: biller.id,
    number: checked.number,
    nickname: String(nickname ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_NICKNAME),
  };
  if (biller.extra) {
    const value = asciiDigits(String(extra ?? '')).replace(/\s/g, '');
    if (value && !/^[A-Za-z0-9/-]{1,30}$/.test(value)) {
      return { error: `Check the ${biller.extra.label}: use only letters, digits, slashes and dashes.` };
    }
    if (value) entry.extra = value;
  }
  return { entry };
}

const sameBill = (a, b) => a.biller === b.biller && numberToCopy(a.number) === numberToCopy(b.number);
const validTime = (t) => (Number.isFinite(t) && t > 0 ? t : undefined);

export class Store {
  constructor(storage, newId = () => crypto.randomUUID()) {
    this.storage = storage;
    this.newId = newId;
  }

  /** Always reads fresh, so two open tabs do not overwrite each other. */
  list() {
    const text = this.storage.getItem(KEY);
    if (!text) return [];
    try {
      const data = JSON.parse(text);
      if (!Array.isArray(data)) throw new Error('not a list');
      return data;
    } catch {
      // Keep unreadable data instead of overwriting it on the next save.
      this.storage.setItem(`${KEY}:unreadable`, text);
      return [];
    }
  }

  get(id) {
    return this.list().find((e) => e.id === id);
  }

  #write(entries) {
    this.storage.setItem(KEY, JSON.stringify(entries));
  }

  /** Adds, or updates when id is given. Returns { entry } or { error, existing? }. */
  save(input, id) {
    const made = makeEntry(input);
    if (made.error) return made;
    const entries = this.list();
    const existing = entries.find((e) => e.id !== id && sameBill(e, made.entry));
    if (existing) return { error: 'You have already saved this number.', existing };
    const index = entries.findIndex((e) => e.id === id);
    if (id && index < 0) return { error: 'This biller was deleted in another tab.' };
    if (!id && entries.length >= MAX_ENTRIES) return { error: `You can save up to ${MAX_ENTRIES} numbers.` };
    const entry = { id: id ?? this.newId(), ...made.entry };
    if (index >= 0) {
      if (entries[index].openedAt) entry.openedAt = entries[index].openedAt;
      if (!sameBill(entries[index], entry)) this.#forgetResult(id);
      entries[index] = entry;
    } else {
      entries.push(entry);
    }
    this.#write(entries);
    return { entry };
  }

  markOpened(id, now = Date.now()) {
    this.#write(this.list().map((e) => (e.id === id ? { ...e, openedAt: now } : e)));
  }

  remove(id) {
    this.#write(this.list().filter((e) => e.id !== id));
    this.#forgetResult(id);
  }

  /** The last checked amount and dates per saved biller, by id. */
  results() {
    try {
      return JSON.parse(this.storage.getItem(RESULTS_KEY)) ?? {};
    } catch {
      return {};
    }
  }

  /** Remembers only what the list shows. The name and other details on the bill are not kept. */
  saveResult(id, { amount, dueDate, month }, now = Date.now()) {
    if (!this.get(id)) return;
    this.storage.setItem(RESULTS_KEY, JSON.stringify({ ...this.results(), [id]: { amount, dueDate, month, checkedAt: now } }));
  }

  #forgetResult(id) {
    const { [id]: gone, ...rest } = this.results();
    if (gone) this.storage.setItem(RESULTS_KEY, JSON.stringify(rest));
  }

  clear() {
    this.storage.removeItem(KEY);
    this.storage.removeItem(`${KEY}:unreadable`);
    this.storage.removeItem(RESULTS_KEY);
  }

  exportText(now = new Date()) {
    const billers = this.list().map(({ id, ...rest }) => rest);
    return JSON.stringify({ app: FILE_APP, version: 1, exportedAt: now.toISOString(), billers }, null, 2);
  }

  /** Merges a backup into what is already saved. Returns { added, duplicates, invalid } or { error }. */
  importText(text) {
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      return { error: 'That file is not a Batwa Bills backup.' };
    }
    if (data?.app !== FILE_APP || !Array.isArray(data.billers)) {
      return { error: 'That file is not a Batwa Bills backup.' };
    }
    if (data.version !== 1) return { error: 'That backup was made by a newer version of Batwa Bills.' };
    const entries = this.list();
    const result = { added: 0, duplicates: 0, invalid: 0 };
    for (const item of data.billers) {
      const { entry } = item && typeof item === 'object' ? makeEntry(item) : {};
      if (!entry || entries.length >= MAX_ENTRIES) result.invalid += 1;
      else if (entries.some((e) => sameBill(e, entry))) result.duplicates += 1;
      else {
        const openedAt = validTime(item.openedAt);
        entries.push({ id: this.newId(), ...entry, ...(openedAt && { openedAt }) });
        result.added += 1;
      }
    }
    if (result.added) this.#write(entries);
    return result;
  }
}
