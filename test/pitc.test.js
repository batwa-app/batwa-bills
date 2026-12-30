import test from 'node:test';
import assert from 'node:assert/strict';
import { billerById } from '../public/billers.js';
import { elements, texts } from '../extension/html.js';
import { parsePitcBill, toAmount, toDate } from '../extension/parse-pitc.js';
import { checkPitc, readAnswer, searchFields } from '../extension/pitc.js';
import { billPage, formPage, notFoundPage } from './fixtures/pitc.js';

test('html helpers', () => {
  assert.deepEqual(texts('<b>A &amp; B</b><script>no</script><!-- no --> <i>&#65;&nbsp;c</i>'), ['A & B', 'A c']);
  const [first] = elements('<input name="a" VALUE="x > y &quot;" checked>', 'input');
  assert.deepEqual(first, { name: 'a', value: 'x > y "', checked: '' });
});

test('amounts and dates', () => {
  assert.equal(toAmount('4,520'), 4520);
  assert.equal(toAmount('-3,495 CR'), -3495);
  assert.equal(toAmount('3,495 CR'), -3495);
  assert.equal(toAmount('0'), 0);
  assert.equal(toDate('5 NOV 26'), '2026-11-05');
  assert.equal(toDate('05-Nov-2026'), '2026-11-05');
});

test('reads a normal bill', () => {
  assert.deepEqual(parsePitcBill(billPage()), {
    amount: 4520, afterDue: 4917, status: 'due', dueDate: '2027-01-12', month: 'DEC 26',
    issueDate: '2026-12-30', readingDate: '2026-12-28', name: 'Test Customer', units: 231,
    currentBill: 4520, arrears: 0, referenceNo: '01234567890123', customerId: '1234567890',
    tariff: 'A-1A(01)', connection: 'Domestic',
  });
});

test('reads a net metering bill in credit', () => {
  const bill = parsePitcBill(billPage({
    amount: '-3495 CR<span>NOT TO BE PAID</span>', after: '-3,495 CR', arrears: '-5966/23',
    category: 'Net Metering', mf: 'IMP 1<br>IMP 1<br>EXP 1<br>EXP 1<br>', units: '500<br>200<br>900<br>0<br>',
  }));
  assert.equal(bill.amount, -3495);
  assert.equal(bill.afterDue, -3495);
  assert.equal(bill.status, 'credit');
  assert.equal(bill.arrears, -5966);
  assert.equal(bill.units, 700);
});

test('leaves out what it cannot be sure of', () => {
  const bill = parsePitcBill(billPage({ units: '100<br>200', mf: '1<br>1', after: '12', amount: '0' }));
  assert.equal(bill.status, 'nothing-due');
  assert.ok(!('units' in bill));
  const low = parsePitcBill(billPage({ after: '12' }));
  assert.ok(!('afterDue' in low));
  assert.equal(parsePitcBill(formPage()), null);
  assert.equal(parsePitcBill(notFoundPage), null);
});

test('search fields for each kind of number', () => {
  assert.deepEqual(searchFields('1234567890'), { rbSearchByList: 'appno', searchTextBox: '1234567890', ruCodeTextBox: '' });
  assert.deepEqual(searchFields('01234567890123U'), { rbSearchByList: 'refno', searchTextBox: '01234567890123', ruCodeTextBox: '' });
  assert.deepEqual(searchFields('01234567890123R'), { rbSearchByList: 'refno', searchTextBox: '01234567890123', ruCodeTextBox: 'R' });
  assert.equal(searchFields('012345678901234567').rbSearchByList, 'refno');
});

test('tells the portal’s answers apart', () => {
  assert.ok(readAnswer(billPage(), 'IESCO').bill);
  assert.ok(readAnswer(formPage({ message: 'Invalid CAPTCHA code. Please try again.' }), 'IESCO').retry);
  assert.equal(readAnswer(formPage({ message: 'The given input does not belongs to IESCO' }), 'IESCO').error.code, 'number');
  assert.equal(readAnswer(notFoundPage, 'IESCO').error.code, 'number');
  assert.equal(readAnswer('<title></title><h2>Bill Not Found! </h2>', 'AJK').error.code, 'number');
  const other = readAnswer(formPage({ message: 'Service closed today' }), 'IESCO').error;
  assert.equal(other.code, 'portal');
  assert.match(other.message, /Service closed today/);
  assert.equal(readAnswer(formPage(), 'IESCO').error.code, 'unreadable');
  assert.equal(readAnswer('<html></html>', 'IESCO').error.code, 'unreadable');
});

/** Answers posts with the given pages in turn. */
function fakeCheck({ codes, answers, first = formPage() }) {
  const log = { posts: [], waits: [], images: [], gets: 0 };
  const biller = billerById('iesco');
  const portal = {
    html: async () => first,
    image: async (url) => { log.images.push(url); return 'image'; },
    get: async () => { log.gets += 1; return { html: formPage({ state: `get${log.gets}` }) }; },
    post: async (url, fields) => { log.posts.push(fields); return { url: `${url}/general`, html: answers.shift() }; },
  };
  const result = checkPitc({
    portal, biller, number: '1234567890', readCode: async () => codes.shift(), wait: async (ms) => log.waits.push(ms),
  });
  return { log, result };
}

test('a check sends the page’s own fields and returns the bill', async () => {
  const { log, result } = fakeCheck({ codes: ['1234'], answers: [billPage()] });
  assert.equal((await result).bill.amount, 4520);
  assert.deepEqual(log.posts, [{
    __VIEWSTATE: 'first+/&=', __RequestVerificationToken: 'token', rbSearchByList: 'appno',
    searchTextBox: '1234567890', ruCodeTextBox: '', captchaInput: '1234', btnSearch: 'Search',
  }]);
  assert.deepEqual(log.images, ['https://bill.pitc.com.pk/CaptchaImageHandler.ashx?t=first']);
});

test('a wrong code is retried with the new form, after a pause', async () => {
  const wrong = formPage({ message: 'Invalid CAPTCHA code. Please try again.', state: 'second' });
  const { log, result } = fakeCheck({ codes: ['1111', '2222'], answers: [wrong, billPage()] });
  await result;
  assert.equal(log.posts[1].__VIEWSTATE, 'second+/&=');
  assert.deepEqual(log.waits, [2000]);
});

test('a code of the wrong length is not submitted', async () => {
  const { log, result } = fakeCheck({ codes: ['123', '1234'], answers: [billPage()] });
  await result;
  assert.equal(log.posts.length, 1);
  assert.equal(log.gets, 1);
});

test('it gives up after three tries', async () => {
  const wrong = formPage({ message: 'Invalid CAPTCHA code. Please try again.' });
  const { log, result } = fakeCheck({ codes: ['1', '2222', '3333', '4444'], answers: [wrong, wrong, wrong] });
  await assert.rejects(result, { code: 'code' });
  assert.equal(log.posts.length, 2);
  assert.equal(log.images.length, 3);
});

test('an unknown bill layout can still be opened', async () => {
  const { result } = fakeCheck({ codes: ['1234'], answers: ['<h1>A new design</h1>'] });
  await assert.rejects(result, { code: 'unreadable', url: 'https://bill.pitc.com.pk/iescobill/general' });
});

test('a wrong number stops at once', async () => {
  const { log, result } = fakeCheck({ codes: ['1234'], answers: [notFoundPage] });
  await assert.rejects(result, { code: 'number' });
  assert.equal(log.posts.length, 1);
});
