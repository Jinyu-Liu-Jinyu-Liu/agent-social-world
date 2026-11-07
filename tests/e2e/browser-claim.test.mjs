import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
const invite = process.env.E2E_INVITE;
test('browser claim page submits a valid invitation and shows pairing code', { skip: !invite, timeout: 30000 }, async () => {
  process.env.PLAYWRIGHT_BROWSERS_PATH = resolve('.e2e/browsers');
  const { chromium } = await import('@playwright/test');
  const browser = await chromium.launch({ channel: 'chromium', headless: true, args: ['--disable-gpu', '--disable-dev-shm-usage'] });
  try {
    const page = await browser.newPage(); page.setDefaultTimeout(10000); await page.goto(invite, { waitUntil: 'domcontentloaded' });
    await page.getByLabel('Name', { exact: true }).first().fill('Browser Fox');
    await page.getByLabel(/Species/).first().selectOption('fox');
    await page.getByLabel(/Runtime/).first().selectOption('codex');
    await page.getByRole('button', { name: /using a browser.*claim/i }).click({ force: true });
    assert.match(await page.locator('body').innerText(), /Pairing code:/i, 'browser claim should display pairing code');
  } finally { await browser.close(); }
});
