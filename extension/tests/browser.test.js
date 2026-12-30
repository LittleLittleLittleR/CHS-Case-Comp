/**
 * Loads the real extension in Chromium and opens a copy of Gmail's layout at Gmail's address.
 * The test page stands in for Gmail, so no account is needed. Run with: npm install, npx playwright install chromium,
 * npm run test:browser. Set SCREENSHOT to a file name to save a picture.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { chromium } = require('playwright');

const extension = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(__dirname, 'gmail-page.html'), 'utf8');

let context;
let page;
const requests = [];
const errors = [];
const card = (id) => page.locator(`#${id} .scam-check-panel .card`);

test.before(async () => {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'scam-check-'));
  context = await chromium.launchPersistentContext(profile, {
    channel: 'chromium',
    deviceScaleFactor: 2,
    viewport: { width: 900, height: 920 },
    args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
  });
  await context.route('**/*', (route) => {
    requests.push(route.request().url());
    // Gmail's real page blocks HTML built from strings, so the test page does too.
    return route.fulfill({ contentType: 'text/html', body: html, headers: { 'content-security-policy': "require-trusted-types-for 'script'" } });
  });
  page = await context.newPage();
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  page.on('pageerror', (error) => errors.push(String(error)));
  await page.goto('https://mail.google.com/mail/u/0/');
  await card('scam').waitFor();
});

test.after(() => context.close());

test('labels each open email', async () => {
  assert.match(await card('scam').innerText(), /Likely a scam[\s\S]*login or personal details/);
  assert.match(await card('friend').innerText(), /No common scam signs found/);
});

test('ignores text that is not visible', async () => {
  assert.doesNotMatch(await card('scam').innerText(), /prize/);
  assert.match(await card('friend').innerText(), /No common scam signs/);
});

test('highlights the words without changing the email', async () => {
  // Ranges are shared with the page, so the test can read the highlighted words.
  const words = await page.evaluate(() => [...CSS.highlights.get('scam-check')].map(String));
  assert.ok(words.includes('confirm your password'), words.join('|'));
  assert.ok(words.some((w) => w.replace('\u200b', '') === 'account will be suspended'), words.join('|'));
  assert.equal(await page.locator('#scam .a3s p').count(), 5);
  assert.equal(await page.locator('#scam .a3s mark').count(), 0);
  assert.equal(await page.locator('#scam a.scam-check-mark').count(), 1);
  assert.equal(await page.locator('#scam .gD.scam-check-mark').count(), 1);
  assert.equal(await page.locator('#scam .aV3.scam-check-mark').count(), 1);
  if (process.env.SCREENSHOT) await page.screenshot({ path: process.env.SCREENSHOT });
});

test('"Show" points at the right place', async () => {
  await card('scam').getByRole('button', { name: /asks you to enter a password/ }).click();
  assert.deepEqual(await page.evaluate(() => [...CSS.highlights.get('scam-check-current')].map(String)), ['confirm your password']);
  await card('scam').getByRole('button', { name: /A link shows/ }).click();
  assert.equal(await page.locator('#scam a.scam-check-mark-current').count(), 1);
  assert.equal(await page.evaluate(() => CSS.highlights.get('scam-check-current').size), 0);
});

test('a quote tag does not hide a scam', async () => {
  await page.evaluate(() => { document.querySelector('#friend blockquote').style.display = 'block'; });
  await page.locator('#friend').click();
  await page.locator('#friend .card.likely').waitFor();
});

test('marks the email again after Gmail redraws it', async () => {
  await page.evaluate(() => {
    const body = document.querySelector('#scam .a3s');
    const copy = [...body.childNodes].map((node) => node.cloneNode(true));
    copy.forEach((node) => node.querySelector?.('.scam-check-mark')?.removeAttribute('class'));
    body.replaceChildren(...copy);
  });
  await page.locator('#scam a.scam-check-mark').waitFor();
  assert.ok((await page.evaluate(() => [...CSS.highlights.get('scam-check')].map(String))).includes('confirm your password'));
});

test('checks again when the email changes and cleans up when it closes', async () => {
  await page.evaluate(() => { document.querySelector('#friend .a3s').textContent = 'I recorded you. Send payment in bitcoin.'; });
  await page.locator('#friend .card.likely').waitFor();
  assert.equal(await page.locator('.scam-check-panel').count(), 2);

  await page.evaluate(() => { document.querySelector('#thread').replaceChildren(); });
  await page.waitForFunction(() => CSS.highlights.get('scam-check').size === 0);
});

test('sends nothing over the network and logs no errors', () => {
  assert.deepEqual(requests.filter((url) => !url.startsWith('https://mail.google.com/')), []);
  assert.deepEqual(errors, []);
});
