// Optional browser integration test. Requires playwright and a Chromium installation.
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const browser = await chromium.launch({
  ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}),
  args: ['--no-sandbox']
});
const url = new URL('../index.html', import.meta.url).href;
const errors = [], externalRequests = [];
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', req => { if (/^https?:/i.test(req.url())) externalRequests.push(req.url()); });
  await page.goto(url);
  assert.equal(await page.title(), 'LinkLens — Look before you click');
  if (process.env.SCREENSHOT_DIR) await page.screenshot({ path: process.env.SCREENSHOT_DIR + '/linklens-ready.png', fullPage: true });
  await page.locator('[data-example=elevated]').click();
  assert.equal(await page.locator('#score-number').textContent(), '50');
  assert.equal(await page.locator('#findings .finding').count(), 4);
  assert.equal(await page.locator('#destination-title').textContent(), '192.0.2.10');
  if (process.env.SCREENSHOT_DIR) await page.screenshot({ path: process.env.SCREENSHOT_DIR + '/linklens-result.png', fullPage: true });
  await page.locator('#show-all').click();
  assert.equal(await page.locator('#findings .finding').count(), 13);
  const downloadPromise = page.waitForEvent('download');
  await page.locator('#download-report').click();
  const download = await downloadPromise;
  assert.equal(download.suggestedFilename(), 'linklens-report.json');
  const report = JSON.parse(await readFile(await download.path(), 'utf8'));
  assert.equal(report.result.score, 50);
  await page.locator('#copy-report').click();
  await page.locator('#toast').waitFor({ state: 'visible' });
  await page.locator('#url-input').fill('javascript:alert(1)');
  await page.locator('#scan-form button[type=submit]').click();
  assert.match(await page.locator('#input-error').textContent(), /Only HTTP/);
  assert.equal(await page.locator('#result-area').isVisible(), false);
  await page.locator('[data-example=simple]').click();
  assert.equal(await page.locator('#score-number').textContent(), '0');
  assert.equal(await page.locator('.no-findings').count(), 1);
  await page.locator('.nav-link[data-view=history]').click();
  assert.equal(await page.locator('#hist-total').textContent(), '2');
  assert.equal(await page.locator('.history-row').count(), 2);
  await page.locator('.history-row button').last().click();
  assert.equal(await page.locator('#score-number').textContent(), '50');
  assert.equal(await page.locator('#url-input').inputValue(), '');
  await page.locator('.nav-link[data-view=guide]').click();
  assert.equal(await page.locator('#view-guide').isVisible(), true);
  await page.locator('#view-guide [data-view=scan]').click();
  await page.locator('#theme-toggle').click();
  assert.equal(await page.locator('html').getAttribute('data-theme'), 'light');
  if (process.env.SCREENSHOT_DIR) await page.screenshot({ path: process.env.SCREENSHOT_DIR + '/linklens-light.png', fullPage: true });
  await page.locator('.nav-link[data-view=history]').click();
  await page.locator('#clear-history').click();
  assert.equal(await page.locator('#hist-total').textContent(), '0');
  await page.reload();
  assert.equal(await page.locator('#nav-count').textContent(), '0');
  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  mobile.on('pageerror', e => errors.push(e.message));
  await mobile.goto(url);
  await mobile.locator('[data-example=elevated]').click();
  assert.equal(await mobile.locator('#score-number').textContent(), '50');
  assert.equal(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  if (process.env.SCREENSHOT_DIR) await mobile.screenshot({ path: process.env.SCREENSHOT_DIR + '/linklens-mobile.png', fullPage: true });
  assert.deepEqual(errors, []);
  assert.deepEqual(externalRequests, []);
  console.log('Browser smoke checks passed: desktop, mobile, valid/invalid input, filters, JSON export, clipboard control, themes, guide, history, no external page requests or JS errors.');
} finally {
  await browser.close();
}
