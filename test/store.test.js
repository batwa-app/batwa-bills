import test from 'node:test';
import assert from 'node:assert/strict';
import { BILLERS, billerById, searchBillers } from '../public/billers.js';
import { KEY, Store, checkNumber, cleanNumber, numberToCopy } from '../public/store.js';

function setup() {
  const data = new Map();
  let next = 0;
  const storage = {
    getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v), removeItem: (k) => data.delete(k),
  };
  return { data, storage, store: new Store(storage, () => `id${next += 1}`) };
}

test('every biller is complete and uses its own https page', () => {
  assert.equal(new Set(BILLERS.map((b) => b.id)).size, BILLERS.length);
  for (const b of BILLERS) {
    assert.equal(new URL(b.url).protocol, 'https:', b.id);
    assert.ok(b.name && b.numberLabel && b.hint && b.steps.length, b.id);
  }
  assert.equal(BILLERS.filter((b) => b.auto === 'pitc').length, 13);
  assert.ok(BILLERS.filter((b) => b.auto).every((b) => b.url === `https://bill.pitc.com.pk/${b.id}bill`));
});

test('search finds a biller by name, city and type', () => {
  assert.deepEqual(searchBillers('sialkot').map((b) => b.id), ['gepco']);
  assert.ok(searchBillers('gas karachi').some((b) => b.id === 'ssgc'));
  assert.equal(searchBillers('zzz').length, 0);
});

test('numbers are cleaned and checked', () => {
  const iesco = billerById('iesco');
  assert.equal(cleanNumber(iesco, ' 01-23456 7890123 u'), '01234567890123U');
  assert.equal(cleanNumber(iesco, '۱۲۳۴۵۶۷۸۹۰'), '1234567890');
  assert.equal(checkNumber(iesco, '1234567890').label, 'Customer ID');
  assert.equal(checkNumber(iesco, '01234567890123R').label, 'Reference no.');
  assert.ok(checkNumber(iesco, '12345').error);
  assert.ok(checkNumber(iesco, '').error);
  assert.equal(checkNumber(billerById('ajk'), '012345678901234567').number, '012345678901234567');
  assert.equal(checkNumber(billerById('wasa-multan'), '123/123456').number, '123/123456');
  assert.equal(numberToCopy('01234567890123U'), '01234567890123');
});

test('a saved biller is still there for a new Store', () => {
  const { store, storage } = setup();
  const { entry } = store.save({ biller: 'iesco', number: '1234567890', nickname: ' Home ' });
  assert.deepEqual(new Store(storage).list(), [entry]);
  assert.equal(entry.nickname, 'Home');
});

test('the same bill is not saved twice', () => {
  const { store } = setup();
  const { entry } = store.save({ biller: 'iesco', number: '01234567890123U' });
  assert.equal(store.save({ biller: 'iesco', number: '01234567890123' }).existing.id, entry.id);
  assert.ok(store.save({ biller: 'lesco', number: '01234567890123' }).entry);
});

test('the last result follows its biller', () => {
  const { store } = setup();
  const { entry } = store.save({ biller: 'iesco', number: '1234567890' });
  const bill = { amount: 100, dueDate: '2027-01-12', month: 'DEC 26', name: 'Test Customer' };
  store.saveResult(entry.id, bill, 5);
  assert.deepEqual(store.results(), { [entry.id]: { amount: 100, dueDate: '2027-01-12', month: 'DEC 26', checkedAt: 5 } });
  assert.ok(!store.exportText().includes('2027-01-12'));

  store.save({ biller: 'iesco', number: '1234567890', nickname: 'Home' }, entry.id);
  assert.ok(store.results()[entry.id], 'renaming keeps it');
  store.save({ biller: 'iesco', number: '1234567891' }, entry.id);
  assert.deepEqual(store.results(), {}, 'a new number drops it');

  store.saveResult(entry.id, bill);
  store.remove(entry.id);
  assert.deepEqual(store.results(), {}, 'deleting drops it');
  store.saveResult(entry.id, bill);
  assert.deepEqual(store.results(), {}, 'a deleted biller gets no result');
});

test('a backup can be restored, and bad files are refused', () => {
  const from = setup().store;
  from.save({ biller: 'iesco', number: '1234567890', nickname: 'Home' });
  from.save({ biller: 'ptcl', number: '0510000000', extra: '100000001' });
  const text = from.exportText();
  const to = setup().store;
  assert.deepEqual(to.importText(text), { added: 2, duplicates: 0, invalid: 0 });
  assert.deepEqual(to.importText(text), { added: 0, duplicates: 2, invalid: 0 });
  assert.equal(to.list()[1].extra, '100000001');
  assert.ok(to.importText('not json').error);
  assert.ok(to.importText('{"app":"other"}').error);
  const odd = JSON.stringify({ app: 'batwa-bills', version: 1, billers: [null, { biller: 'x' }, { biller: 'iesco', number: '1' }] });
  assert.deepEqual(to.importText(odd), { added: 0, duplicates: 0, invalid: 3 });
});

test('unreadable data is kept aside, and clear removes everything', () => {
  const { store, storage, data } = setup();
  storage.setItem(KEY, '{broken');
  assert.deepEqual(store.list(), []);
  assert.equal(storage.getItem(`${KEY}:unreadable`), '{broken');
  store.save({ biller: 'iesco', number: '1234567890' });
  store.clear();
  assert.equal(data.size, 0);
});
