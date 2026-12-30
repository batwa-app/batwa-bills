// Runs the website in a phone-sized Chromium, without the extension.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, devices } from 'playwright';
import { serve } from '../../scripts/serve.mjs';

const NUMBER = '01234567890123';
let browser;
let context;
let page;
let server;
let base;
const requests = [];

before(async () => {
  server = await serve(0);
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch();
  context = await browser.newContext({ ...devices['Pixel 7'], permissions: ['clipboard-read', 'clipboard-write'] });
  context.setDefaultTimeout(8000);
  await context.route('https://bill.pitc.com.pk/**', (route) => route.fulfill({ contentType: 'text/html', body: '<title>Portal</title>' }));
  context.on('request', (r) => requests.push(`${r.url()} ${r.postData() ?? ''}`));
  page = await context.newPage();
});

after(async () => {
  await browser?.close();
  server?.close();
});

test('saves a biller, asks for the extension, and keeps the official page one click away', async () => {
  await page.goto(base);
  await page.getByLabel('Search billers').fill('rawalpindi');
  await page.getByRole('link', { name: 'IESCO' }).click();
  await page.getByLabel('Reference number or Customer ID').fill('123');
  await page.getByRole('button', { name: 'Save and check bill' }).click();
  await page.getByText('That doesn’t look right').waitFor();
  await page.getByLabel('Reference number or Customer ID').fill(`${NUMBER} U`);
  await page.getByRole('button', { name: 'Save and check bill' }).click();
  await page.getByRole('heading', { name: 'IESCO' }).waitFor();
  await page.getByText('install the free Chrome extension').waitFor();
  assert.equal(await page.getByRole('link', { name: 'Install the extension' }).getAttribute('href'), '/extension/');

  await page.goto('about:blank');
  await page.goto(base);
  await page.getByRole('link', { name: 'Details' }).click();
  const opened = context.waitForEvent('page');
  await page.getByRole('link', { name: 'Copy number and open official page' }).click();
  const portal = await opened;
  assert.equal(portal.url(), 'https://bill.pitc.com.pk/iescobill');
  await portal.close();
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), NUMBER);
  assert.ok(!requests.some((r) => r.includes(NUMBER)), 'the number is in no request');
  assert.ok(requests.every((r) => r.startsWith(base) || r.startsWith('https://bill.pitc.com.pk/iescobill')));
});

test('opens offline with the list intact', async () => {
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  await context.setOffline(true);
  await page.reload();
  await page.getByText(NUMBER).waitFor();
  await page.goto(`${base}/privacy/`);
  await page.getByRole('heading', { name: 'Privacy' }).first().waitFor();
  await context.setOffline(false);
});

test('edits, and deletes only after asking', async () => {
  await page.goto(base);
  await page.getByRole('link', { name: 'Details' }).click();
  await page.getByRole('link', { name: 'Edit' }).click();
  await page.getByLabel('Nickname').fill('<b>Home</b>');
  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByRole('heading', { name: '<b>Home</b>' }).waitFor();
  await page.getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await page.getByRole('heading', { name: '<b>Home</b>' }).waitFor();
  await page.getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('heading', { name: 'Choose your biller' }).waitFor();
});
