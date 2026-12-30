// Runs the built extension in Chromium against a stand-in for the portal. The real site is never contacted.
import test, { after, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:https';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import selfsigned from 'selfsigned';
import { billPage, formPage, notFoundPage } from '../fixtures/pitc.js';

const extension = fileURLToPath(new URL('../../dist/extension', import.meta.url));
const NUMBER = '1234567890';
const CODE = '4106';
let context;
let page;
let home;
let server;
let captcha;
const fresh = () => ({ posts: [], answers: [], hosts: new Set() });
let portal = fresh(); // What the stand-in answers, and what it was sent.

/** The portal's stand-in. Chromium is told that every host name is this server, so nothing gets out. */
async function answer(request, response) {
  portal.hosts.add(request.headers.host);
  if (portal.down) return request.socket.destroy();
  if (request.url.startsWith('/CaptchaImageHandler.ashx')) return response.setHeader('content-type', 'image/png').end(captcha);
  response.setHeader('content-type', 'text/html; charset=utf-8');
  if (request.method !== 'POST') return response.end(formPage());
  let body = '';
  for await (const chunk of request) body += chunk;
  portal.posts.push(Object.fromEntries(new URLSearchParams(body)));
  await portal.hold;
  return response.end(portal.answers.shift());
}

before(async () => {
  const pems = await selfsigned.generate([{ name: 'commonName', value: 'bill.pitc.com.pk' }]);
  server = createServer({ key: pems.private, cert: pems.cert }, answer);
  await new Promise((ready) => { server.listen(0, '127.0.0.1', ready); });
  context = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    args: [
      `--disable-extensions-except=${extension}`, `--load-extension=${extension}`,
      `--host-resolver-rules=MAP * 127.0.0.1:${server.address().port}`, '--ignore-certificate-errors',
      '--disable-features=AutofillServerCommunication', // Chrome's own request, which would blur the check on hosts.
    ],
  });
  context.setDefaultTimeout(8000);
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker');
  home = `chrome-extension://${new URL(worker.url()).host}/app.html`;

  const painter = await context.newPage();
  await painter.setViewportSize({ width: 200, height: 60 });
  await painter.setContent(`<body style="margin:0;background:#fff;font:bold 22px Arial,sans-serif">
    ${[...CODE].map((c, i) => `<span style="position:absolute;left:${25 + i * 28}px;top:${[16, 12, 20, 18][i]}px">${c}</span>`).join('')}`);
  captcha = await painter.screenshot();
  await painter.close();
});

after(async () => {
  await context?.close();
  server?.close();
});

beforeEach(async () => {
  portal = fresh();
  await page?.close();
  page = await context.newPage();
  await page.goto(home);
  await page.evaluate(() => chrome.storage.local.clear());
  await page.reload();
});

async function addAndCheck(number = NUMBER) {
  await page.goto(`${home}#add/iesco`);
  await page.getByLabel('Reference number or Customer ID').fill(number);
  await page.getByLabel('Nickname').fill('Home');
  await page.getByRole('button', { name: 'Save and check bill' }).click();
}

test('saves a number, checks it, and next time needs one click', async () => {
  portal.answers = [billPage(), billPage({ amount: '5,000', after: '5,400' })];
  await addAndCheck();
  await page.getByText('Rs 4,520').first().waitFor();
  assert.equal(portal.posts[0].captchaInput, CODE, 'the model read the image');
  assert.equal(portal.posts[0].searchTextBox, NUMBER);
  assert.equal(portal.posts[0].rbSearchByList, 'appno');
  await page.getByText('Test Customer').waitFor();
  assert.equal(context.pages().filter((p) => p.url().includes('pitc')).length, 0, 'the portal tab is closed');

  await page.goto('about:blank');
  await page.goto(home);
  const row = page.getByRole('link', { name: /Home.*IESCO.*1234567890.*Rs 4,520/ });
  await row.click();
  await page.getByText('Rs 5,000').first().waitFor();
  assert.equal(portal.posts.length, 2);

  await page.reload();
  await page.getByText('When last checked').waitFor();
  assert.equal(portal.posts.length, 2, 'reloading does not check again');
  assert.deepEqual([...portal.hosts], ['bill.pitc.com.pk'], 'no other site was contacted');
  const saved = await page.evaluate(async () => JSON.stringify(await chrome.storage.local.get(null)));
  assert.ok(!saved.includes('Test Customer'), 'the name is not kept');
});

test('retries a refused code', async () => {
  portal.answers = [formPage({ message: 'Invalid CAPTCHA code. Please try again.' }), billPage()];
  await addAndCheck();
  await page.getByText('2 of 3').waitFor();
  await page.getByText('Rs 4,520').first().waitFor();
  assert.equal(portal.posts.length, 2);
});

test('explains a wrong number and keeps the manual way open', async () => {
  portal.answers = [notFoundPage];
  await addAndCheck();
  await page.getByText('IESCO has no bill for this number').waitFor();
  assert.equal(await page.getByRole('link', { name: 'open official page' }).getAttribute('href'), 'https://bill.pitc.com.pk/iescobill');
  await page.getByRole('button', { name: 'Try again' }).waitFor();
});

test('says so when the portal cannot be reached', async () => {
  portal.down = true;
  await addAndCheck();
  await page.getByText('did not respond').waitFor();
});

test('stops when asked, and checks one bill at a time', async () => {
  let release;
  portal.hold = new Promise((r) => { release = r; });
  portal.answers = [billPage(), billPage()];
  await addAndCheck();
  await page.getByText('Fetching the bill').waitFor();

  const second = await context.newPage();
  await second.goto(home);
  await second.getByRole('link', { name: /Home/ }).first().click();
  await second.getByText('Another bill is being checked').waitFor();
  await second.close();

  await page.getByRole('button', { name: 'Stop' }).click();
  await page.getByRole('button', { name: 'Check bill' }).waitFor();
  release();
  assert.equal(context.pages().filter((p) => p.url().includes('pitc')).length, 0);
});
