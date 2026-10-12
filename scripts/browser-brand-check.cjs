const { chromium } = require(process.env.SHIFTLEDGER_PLAYWRIGHT || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');

(async () => {
  const browser = await chromium.launch({ headless: true, channel: 'msedge' });
  const errors = [];
  try {
    for (const colorScheme of ['light', 'dark']) {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme });
      const page = await context.newPage();
      page.on('pageerror', e => errors.push(e.message));
      // Add latency only to this isolated browser response, never to production code.
      await page.route('**/_expo/static/js/web/*.js', async route => {
        const response = await route.fetch();
        const source = await response.text();
        const signature = '.loadLedger=async function(){';
        assert.equal(source.split(signature).length, 2, 'Locate the single local-ledger loader');
        await route.fulfill({ response, body: source.replace(signature, signature + 'await new Promise(resolve=>setTimeout(resolve,4000));') });
      });
      await page.goto('http://127.0.0.1:8082');
      await page.getByText('Opening your ledger…', { exact: true }).waitFor();
      await page.getByText('ShiftLedger', { exact: true }).waitFor();
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
      await page.screenshot({ path: `qa/loading-${colorScheme}.png` });
      await page.getByLabel('Your name', { exact: true }).waitFor();
      assert.equal(await page.getByText('Opening your ledger…', { exact: true }).count(), 0);
      await page.evaluate(() => localStorage.setItem('shiftledger.v1', '{invalid'));
      await page.reload();
      await page.getByRole('alert').waitFor();
      assert.match(await page.getByRole('alert').innerText(), /saved data has been preserved/);
      assert.equal(await page.evaluate(() => localStorage.getItem('shiftledger.v1')), '{invalid');
      await page.screenshot({ path: `qa/loading-error-${colorScheme}.png` });
      await context.close();
    }
    assert.deepEqual(errors, []);
    const result = { passed: true, checks: ['Light and dark branded loading under simulated storage latency', 'Loading clears when local data is ready', 'Branded recovery state preserves unreadable saved data', '390px layout without horizontal overflow', 'No browser runtime errors'] };
    fs.writeFileSync('qa/brand-browser-results.json', JSON.stringify(result, null, 2));
    console.log(JSON.stringify(result));
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
