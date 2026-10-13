const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const { chromium } = require(process.env.SHIFTLEDGER_PLAYWRIGHT || 'playwright');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, filename);
const { demoLedger, emptyLedger, dateKey } = require('../src/domain.ts');
const results = [];
const errors = [];

async function checkWidth(page, label) {
  const outside = await page.evaluate(() => [...document.querySelectorAll('div, button, input, [role="button"]')].flatMap(el => {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height || r.right <= 0 || r.bottom <= 0) return [];
    return r.left < -1 || r.right > innerWidth + 1 ? [{ text: (el.getAttribute('aria-label') || el.textContent).slice(0, 70), left: r.left, right: r.right }] : [];
  }));
  assert.deepEqual(outside, [], label);
  results.push(label);
}
(async () => {
  const browser = await chromium.launch({ headless: true, channel: 'msedge' });
  try {
    for (const [width, scheme] of [[320, 'dark'], [390, 'light'], [1440, 'dark']]) {
      const ledger = demoLedger(); ledger.settings.currency = 'ETB'; ledger.settings.appearance = scheme;
      ledger.entries[0].amount += 25;
      const context = await browser.newContext({ viewport: { width, height: width > 1000 ? 1000 : 850 }, colorScheme: scheme, timezoneId: 'Africa/Nairobi' });
      await context.addInitScript(data => localStorage.setItem('shiftledger.v1', JSON.stringify(data)), ledger);
      const page = await context.newPage(); page.on('pageerror', e => errors.push(e.message));
      const button = name => page.getByRole('button', { name, exact: true });
      await page.goto('http://127.0.0.1:8082');
      await page.getByRole('heading', { name: /Let's go/ }).waitFor();
      await page.evaluate(() => document.fonts.ready);
      await checkWidth(page, `Overview at ${width}px ${scheme}`);
      await page.screenshot({ path: `qa/ship-overview-${width}-${scheme}.png` });
      await page.getByRole('heading', { name: 'This week in numbers', exact: true }).scrollIntoViewIfNeeded();
      await page.screenshot({ path: `qa/ship-overview-stats-${width}-${scheme}.png` });
      await button('Reports').click();
      await page.getByRole('heading', { name: 'Your driving, in focus' }).waitFor();
      await checkWidth(page, `Reports at ${width}px ${scheme}`);
      await page.screenshot({ path: `qa/ship-reports-${width}-${scheme}.png` });
      for (const title of ['Profit breakdown', 'The value of your time', 'Your payouts']) {
        await page.getByRole('heading', { name: title, exact: true }).scrollIntoViewIfNeeded();
        await checkWidth(page, `${title} at ${width}px ${scheme}`);
        if (width === 320) await page.screenshot({ path: `qa/ship-${title.toLowerCase().replaceAll(' ', '-')}-320.png` });
      }
      if (width === 390) {
        const [download] = await Promise.all([page.waitForEvent('download'), button('Export records').click()]);
        assert.equal(download.suggestedFilename(), `shiftledger-month-${dateKey()}.csv`);
        await button('Fuel & tanks').click();
        assert.equal(await button('Export records').count(), 0);
        results.push('Report CSV is named for selected period and export is hidden on Fuel tab');
      }
      await context.close();
    }
    for (const kind of ['empty', 'shift-only', 'loss']) {
      const ledger = emptyLedger(); ledger.settings = { ...ledger.settings, name: 'Hana', onboarded: true, currency: 'ETB', weeklyGoal: 0 };
      if (kind === 'shift-only') ledger.shifts = [{ id: 'one', date: dateKey(), platform: 'Taxi', minutes: 60, distance: 20, trips: 2, note: '' }];
      if (kind === 'loss') ledger.entries = [{ id: 'one', date: dateKey(), type: 'expense', category: 'Fuel', platform: '', amount: 25, tips: 0, fees: 0, payment: 'Cash', note: '' }];
      const context = await browser.newContext({ viewport: { width: 320, height: 850 }, timezoneId: 'Africa/Nairobi' });
      await context.addInitScript(data => localStorage.setItem('shiftledger.v1', JSON.stringify(data)), ledger);
      const page = await context.newPage(); page.on('pageerror', e => errors.push(e.message));
      await page.goto('http://127.0.0.1:8082/reports');
      await page.getByRole('heading', { name: 'Your driving, in focus' }).waitFor();
      await checkWidth(page, `${kind} report at 320px`);
      if (kind !== 'loss') {
        await page.getByText('Your next insight starts here', { exact: true }).waitFor();
        assert.equal(await page.getByRole('button', { name: 'Export records', exact: true }).count(), 0);
      } else {
        assert.ok((await page.locator('body').innerText()).includes('0.25'));
        assert.equal(/-ETB\s*0\.00/.test(await page.locator('body').innerText()), false, 'Zero deductions must not display negative zero');
        await page.getByText('Your smallest recorded daily loss in this period.', { exact: true }).waitFor();
      }
      if (kind === 'shift-only') await page.getByText('20.0 km', { exact: true }).waitFor();
      await page.screenshot({ path: `qa/ship-report-${kind}-320.png` });
      await context.close();
    }
    assert.deepEqual(errors, []);
    fs.writeFileSync('qa/ship-dashboard-reports-results.json', JSON.stringify({ passed: true, checks: results, errors }, null, 2));
    console.log(JSON.stringify({ passed: true, checks: results.length, errors }));
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
