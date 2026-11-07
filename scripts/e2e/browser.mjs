import { resolve } from 'node:path';
process.env.PLAYWRIGHT_BROWSERS_PATH = resolve('.e2e/browsers');
const { chromium } = await import('@playwright/test');
let browser;
try {
  browser = await chromium.launch({ headless: true });
  console.log('PASS project-cached Chromium launches');
  throw new Error('Browser activity scenario blocked: production-mode local PGlite is unavailable and the browser scenario is not implemented');
} catch (error) {
  console.error(`FAIL browser E2E: ${error.message}`);
  process.exitCode = 1;
} finally { await browser?.close(); }
