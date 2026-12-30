// The website, with the extension installed: the site asks the extension to fetch the bill and shows it.
// The portal is a local stand-in, so no real site is contacted.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:https';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import selfsigned from 'selfsigned';
import { billPage, formPage } from '../fixtures/pitc.js';
import { serve } from '../../scripts/serve.mjs';

const extension = fileURLToPath(new URL('../../dist/extension', import.meta.url));
const NUMBER = '1234567890';
const CODE = '4106';
const EXTENSION_ID = 'bghcfbopeklmdefacghhanlhdclhhmcf';
let context;
let page;
let portalServer;
let siteServer;
let base;
let captcha;
const posts = [];
const hosts = new Set();
const answers = [];

async function answer(request, response) {
  hosts.add(request.headers.host);
  if (request.url.startsWith('/CaptchaImageHandler.ashx')) return response.setHeader('content-type', 'image/png').end(captcha);
  response.setHeader('content-type', 'text/html; charset=utf-8');
  if (request.method !== 'POST') return response.end(formPage());
  let body = '';
  for await (const chunk of request) body += chunk;
  posts.push(Object.fromEntries(new URLSearchParams(body)));
  return response.end(answers.shift());
}

before(async () => {
  const pems = await selfsigned.generate([{ name: 'commonName', value: 'bill.pitc.com.pk' }]);
  portalServer = createServer({ key: pems.private, cert: pems.cert }, answer);
  await new Promise((ready) => { portalServer.listen(0, '127.0.0.1', ready); });
  siteServer = await serve(0);
  base = `http://127.0.0.1:${siteServer.address().port}`;

  context = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    args: [
      `--disable-extensions-except=${extension}`, `--load-extension=${extension}`,
      `--host-resolver-rules=MAP bill.pitc.com.pk 127.0.0.1:${portalServer.address().port}`,
      '--ignore-certificate-errors',
      '--disable-features=AutofillServerCommunication',
    ],
  });
  context.setDefaultTimeout(12000);
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker');
  assert.equal(new URL(worker.url()).host, EXTENSION_ID, 'the manifest key gives the extension a fixed id');

  const painter = await context.newPage();
  await painter.setViewportSize({ width: 200, height: 60 });
  await painter.setContent(`<body style="margin:0;background:#fff;font:bold 22px Arial,sans-serif">
    ${[...CODE].map((c, i) => `<span style="position:absolute;left:${25 + i * 28}px;top:${[16, 12, 20, 18][i]}px">${c}</span>`).join('')}`);
  captcha = await painter.screenshot();
  await painter.close();

  page = await context.newPage();
});

after(async () => {
  await context?.close();
  portalServer?.close();
  siteServer?.close();
});

test('the website fetches a bill through the extension and shows it on the page', async () => {
  answers.push(billPage(), billPage({ amount: '5,000', after: '5,400' }));
  await page.goto(base);
  await page.getByLabel('Search billers').fill('iesco');
  await page.getByRole('link', { name: 'IESCO' }).click();
  await page.getByLabel('Reference number or Customer ID').fill(NUMBER);
  await page.getByLabel('Nickname').fill('Home');
  await page.getByRole('button', { name: 'Save and check bill' }).click();

  await page.getByText('Rs 4,520').first().waitFor();
  await page.getByText('Test Customer').waitFor();
  assert.ok(page.url().startsWith(base), 'the page stays on the website');
  assert.equal(context.pages().filter((p) => p.url().includes('pitc')).length, 0, 'the portal tab is closed');
  assert.equal(posts[0].captchaInput, CODE, 'the model read the code inside the extension');
  assert.equal(posts[0].searchTextBox, NUMBER);
  assert.equal(posts[0].rbSearchByList, 'appno');
  assert.deepEqual([...hosts], ['bill.pitc.com.pk'], 'the bill went straight from this device to the official site');

  const stored = await page.evaluate(() => JSON.stringify(localStorage));
  assert.ok(!stored.includes('Test Customer'), 'the name is not kept');
  assert.ok(stored.includes('4520'), 'the last amount is kept for the list');

  await page.reload();
  await page.getByText('When last checked').waitFor();
  assert.equal(posts.length, 1, 'reloading does not check again');

  await page.goto(base);
  await page.getByRole('link', { name: /Home.*IESCO.*1234567890.*Rs 4,520/ }).click();
  await page.getByText('Rs 5,000').first().waitFor();
  assert.equal(posts.length, 2, 'one click checks a saved biller again');
  assert.ok(page.url().startsWith(base));
});
