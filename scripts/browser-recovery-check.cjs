const { chromium } = require(process.env.SHIFTLEDGER_PLAYWRIGHT || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const url = process.env.SHIFTLEDGER_URL || 'http://127.0.0.1:8082';
const seededLedger = {
  version: 1,
  settings: { name: 'Recovery Driver', currency: 'ETB', unit: 'km', vehicle: '', weeklyGoal: 0, reserveRate: 0, onboarded: true },
  entries: [{ id: 'recovery-income', type: 'income', date: '2026-10-07', platform: 'Taxi', category: '', amount: 50025, fees: 0, tips: 0, payment: 'Cash', note: 'Keep this earning' }],
  shifts: [], activeShift: null,
};

(async () => {
  const browser = await chromium.launch({ headless: true, channel: 'msedge' });
  const errors = [];
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: 'dark' });
    const page = await context.newPage();
    page.on('pageerror', error => errors.push(error.message));
    const button = name => page.getByRole('button', { name, exact: true });
    await page.addInitScript(ledger => {
      if (sessionStorage.getItem('recovery-test-initialized')) return;
      sessionStorage.setItem('recovery-test-initialized', 'yes');
      localStorage.setItem('shiftledger.v1', JSON.stringify(ledger));
      const read = Storage.prototype.getItem;
      let fail = true;
      Storage.prototype.getItem = function (key) {
        if (key === 'shiftledger.v1' && fail) { fail = false; throw new Error('Temporary device storage failure'); }
        return read.call(this, key);
      };
    }, seededLedger);
    await page.goto(url);
    await page.getByRole('alert').filter({ hasText: 'Temporary device storage failure' }).waitFor();
    assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('shiftledger.v1'))), seededLedger);
    await button('Try again').click();
    await button('Settings').waitFor();

    // Fail a real editor save, then retry without losing the draft or prior records.
    await button('Add').click();
    await page.getByLabel('Amount (ETB)', { exact: true }).fill('25.75');
    await page.evaluate(() => {
      const write = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        if (key === 'shiftledger.v1') throw new DOMException('Quota exceeded', 'QuotaExceededError');
        return write.call(this, key, value);
      };
      window.restoreStorageWrites = () => { Storage.prototype.setItem = write; };
    });
    await button('Save record').click();
    await page.getByText(/Browser storage is full/).waitFor();
    assert.equal(await page.getByLabel('Amount (ETB)', { exact: true }).inputValue(), '25.75');
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('shiftledger.v1')).entries.length), 1);
    await page.evaluate(() => window.restoreStorageWrites());
    await button('Save record').click();
    await page.getByLabel('Amount (ETB)', { exact: true }).waitFor({ state: 'hidden' });
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('shiftledger.v1')).entries.length), 2);

    // A second tab can update storage; this tab must never overwrite its records.
    const second = await context.newPage();
    await second.goto(url);
    await second.getByRole('button', { name: 'Settings', exact: true }).waitFor();
    await second.evaluate(() => {
      const ledger = JSON.parse(localStorage.getItem('shiftledger.v1'));
      ledger.settings.vehicle = 'Changed in another tab';
      localStorage.setItem('shiftledger.v1', JSON.stringify(ledger));
    });
    await button('Add').click();
    await page.getByLabel('Amount (ETB)', { exact: true }).fill('99');
    await button('Save record').click();
    await page.getByText(/Your ledger changed in another tab/).waitFor();
    const unchanged = await page.evaluate(() => JSON.parse(localStorage.getItem('shiftledger.v1')));
    assert.equal(unchanged.settings.vehicle, 'Changed in another tab');
    assert.equal(unchanged.entries.length, 2);
    await page.reload();
    await button('Settings').waitFor();

    // Recovery keeps unreadable data until a validated backup is explicitly accepted.
    await page.evaluate(() => localStorage.setItem('shiftledger.v1', '{unreadable originals'));
    await page.reload();
    await button('Recover from a backup').waitFor();
    const choose = async payload => {
      const chooserPromise = page.waitForEvent('filechooser');
      await button('Recover from a backup').click();
      await (await chooserPromise).setFiles({ name: 'recovery.json', mimeType: 'application/json', buffer: Buffer.from(payload) });
    };
    await choose('{invalid backup');
    await page.getByText(/JSON/).last().waitFor();
    assert.equal(await page.evaluate(() => localStorage.getItem('shiftledger.v1')), '{unreadable originals');
    await choose(JSON.stringify(seededLedger));
    await button('Replace ledger with this backup').waitFor();
    assert.equal(await page.evaluate(() => localStorage.getItem('shiftledger.v1')), '{unreadable originals');
    await button('Cancel recovery').click();
    assert.equal(await page.evaluate(() => localStorage.getItem('shiftledger.v1')), '{unreadable originals');
    await choose(JSON.stringify(seededLedger));
    await button('Replace ledger with this backup').click();
    await button('Settings').waitFor();
    assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('shiftledger.v1'))), seededLedger);
    await page.reload();
    await button('Settings').waitFor();
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('shiftledger.v1')).entries[0].amount), 50025);
    assert.deepEqual(errors, []);
    const result = { passed: true, checks: ['Startup retry preserves and reopens stored ETB records', 'Failed save keeps the draft and prior data; retry succeeds', 'Stale browser tab cannot overwrite newer records', 'Invalid recovery backup preserves unreadable data', 'Review and cancel recovery preserve original data', 'Confirmed backup recovery persists after restart'], errors };
    fs.writeFileSync('qa/recovery-browser-results.json', JSON.stringify(result, null, 2));
    console.log(JSON.stringify(result));
    await context.close();
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
