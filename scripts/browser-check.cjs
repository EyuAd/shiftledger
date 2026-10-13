const { chromium } = require(process.env.SHIFTLEDGER_PLAYWRIGHT || 'playwright');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const out = path.resolve(__dirname, '../qa'); fs.mkdirSync(out, { recursive: true });
const base = 'http://127.0.0.1:8082';
const errors = []; const checks = [];
const record = text => { checks.push(text); console.log(text); };
async function waitText(page, text) { await page.getByText(text, { exact: true }).first().waitFor(); }
async function snapshot(page) { return page.evaluate(() => JSON.parse(localStorage.getItem('shiftledger.v1'))); }
async function earnings(page, amount, fees, tips, note) {
  await page.getByRole('button', { name: 'Add earnings', exact: true }).first().click();
  await page.getByLabel(/Amount \(/).fill(amount); await page.getByLabel('Platform fees (amount)', { exact: true }).fill(fees);
  await page.getByLabel('Tips (additional to gross earnings)', { exact: true }).fill(tips); await page.getByRole('button', { name: 'Add a note', exact: true }).click(); await page.getByLabel('Note (optional)', { exact: true }).fill(note);
  await page.getByRole('button', { name: 'Save record', exact: true }).click(); await waitText(page, 'Earnings saved.');
}
(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.SHIFTLEDGER_BROWSER || undefined });
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, timezoneId: 'Africa/Nairobi' });
    const page = await context.newPage(); page.on('pageerror', e => errors.push(e.message));
    await page.goto(base); await waitText(page, 'Make it yours');
    await page.getByRole('button', { name: 'Explore the demo', exact: true }).click(); await waitText(page, 'Recent activity');
    await page.evaluate(() => document.fonts.ready); await page.screenshot({ path: path.join(out, 'desktop-demo.png') });
    await earnings(page, '100', '20', '5', 'QA sample');
    await page.getByRole('button', { name: 'My ledger', exact: true }).click(); await waitText(page, 'My ledger');
    await page.getByRole('button', { name: /Edit .*QA sample/ }).click();
    await page.getByLabel('Platform fees (amount)', { exact: true }).fill('999'); await page.getByRole('button', { name: 'Save record', exact: true }).click();
    await waitText(page, 'Platform fees cannot exceed earnings plus tips.');
    await page.getByRole('button', { name: 'Delete record', exact: true }).click(); await page.getByRole('button', { name: 'Delete record', exact: true }).click(); await waitText(page, 'Record deleted.');
    await page.reload(); await waitText(page, 'Make it yours'); assert.equal(await snapshot(page), null); record('Demo changes never persist into personal records.');
    await page.getByLabel('Your name', { exact: true }).fill('Test driver'); await page.getByRole('button', { name: 'USD', exact: true }).click(); await page.getByRole('button', { name: 'Create my ledger', exact: true }).click();
    await waitText(page, 'Recent activity'); await earnings(page, '100', '20', '5', 'QA income');
    await page.getByRole('button', { name: 'Add expense', exact: true }).click(); await page.getByLabel('Amount (USD)', { exact: true }).fill('25'); await page.getByRole('button', { name: 'Save record', exact: true }).click(); await waitText(page, 'Expense saved.');
    await page.getByRole('button', { name: 'Shift log', exact: true }).click(); await page.getByRole('button', { name: 'Log past shift', exact: true }).click();
    await page.getByLabel('Working hours', { exact: true }).fill('2'); await page.getByLabel('Business distance (km)', { exact: true }).fill('50'); await page.getByLabel('Completed trips', { exact: true }).fill('4');
    await page.getByRole('button', { name: 'Save shift', exact: true }).click(); await waitText(page, 'Shift saved.');
    await page.getByRole('button', { name: 'Reports', exact: true }).click(); await waitText(page, 'USD 60.00'); await waitText(page, 'USD 30.00');
    record('Forms produce USD 60 profit and USD 30/hour: 100 + 5 − 20 − 25.');
    await page.getByRole('button', { name: 'Settings', exact: true }).click(); await page.getByLabel('Reserve percentage', { exact: true }).fill('10'); await page.getByRole('button', { name: 'Save preferences', exact: true }).click(); await waitText(page, 'Preferences saved.');
    await page.reload(); await waitText(page, 'Driver & vehicle');
    let l = await snapshot(page); assert.equal(l.entries.length, 2); assert.equal(l.shifts.length, 1); assert.equal(l.settings.reserveRate, 10); record('Personal entries, shifts and preferences survive a reload.');
    await page.getByRole('button', { name: 'mi', exact: true }).click(); await page.getByRole('button', { name: 'Save preferences', exact: true }).click(); await waitText(page, 'Preferences saved.');
    l = await snapshot(page); assert.ok(Math.abs(l.shifts[0].distance - 50 / 1.609344) < 0.00001); record('Distance unit changes convert existing records.');
    const backupEvent = page.waitForEvent('download'); await page.getByRole('button', { name: 'Export full backup', exact: true }).click(); const backup = await backupEvent; const backupPath = path.join(out, 'test-backup.json'); await backup.saveAs(backupPath);
    assert.equal(JSON.parse(fs.readFileSync(backupPath, 'utf8')).entries.length, 2); record('Full backup export includes financial records and shifts.');
    const csvPath = path.join(out, 'test-import.csv'); const date = l.entries[0].date;
    fs.writeFileSync(csvPath, `id,type,date,platform,category,amount,fees,tips,payment,note,currency\nqa-import,income,${date},Bolt,,50.00,10.00,0.00,Cash,Imported ride,USD\n`);
    await page.getByRole('button', { name: 'My ledger', exact: true }).click();
    let fileEvent = page.waitForEvent('filechooser'); await page.getByRole('button', { name: 'Import', exact: true }).click(); await (await fileEvent).setFiles(csvPath); await page.getByRole('button', { name: 'Import 1 records', exact: true }).click();
    await waitText(page, '1 records imported. 0 duplicate IDs skipped.');
    fileEvent = page.waitForEvent('filechooser'); await page.getByRole('button', { name: 'Import', exact: true }).click(); await (await fileEvent).setFiles(csvPath); assert.equal(await page.getByRole('button', { name: 'Import 0 records', exact: true }).isDisabled(), true);
    await waitText(page, '0 new records will be added to your ledger. 1 duplicate IDs will be skipped.');
    await page.getByRole('button', { name: 'Cancel', exact: true }).click(); assert.equal((await snapshot(page)).entries.length, 3); record('CSV import validates records and skips reimported IDs.');
    await page.getByRole('button', { name: 'Settings', exact: true }).click(); fileEvent = page.waitForEvent('filechooser'); await page.getByRole('button', { name: 'Restore from file', exact: true }).click(); await (await fileEvent).setFiles(backupPath);
    await page.getByRole('button', { name: 'Replace workspace with backup', exact: true }).click(); await waitText(page, 'Backup restored.'); assert.equal((await snapshot(page)).entries.length, 2); record('Backup restore replaces the workspace only after confirmation.');
    await page.getByRole('button', { name: 'Reports', exact: true }).click(); await waitText(page, 'USD 54.00'); record('A 10% reserve leaves USD 54 from USD 60 profit.');
    const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, timezoneId: 'Africa/Nairobi', isMobile: true, hasTouch: true }); const mobile = await phone.newPage(); mobile.on('pageerror', e => errors.push(e.message));
    await mobile.goto(base); await mobile.getByRole('button', { name: 'Explore the demo', exact: true }).click(); await waitText(mobile, 'Recent activity'); await mobile.evaluate(() => document.fonts.ready);
    await mobile.screenshot({ path: path.join(out, 'mobile-demo.png') });
    const dimensions = await mobile.evaluate(() => ({ viewport: innerWidth, content: document.documentElement.scrollWidth })); assert.ok(dimensions.content <= dimensions.viewport + 1, JSON.stringify(dimensions));
    for (const route of ['My ledger', 'Shift log', 'Reports', 'Settings']) { await mobile.getByRole('button', { name: route, exact: true }).click(); const d = await mobile.evaluate(() => ({ viewport: innerWidth, content: document.documentElement.scrollWidth })); assert.ok(d.content <= d.viewport + 1, `${route}: ${JSON.stringify(d)}`); }
    record('All five screens render at a 390px phone viewport without horizontal document overflow.');
    assert.deepEqual(errors, []); record('No browser runtime errors.');
    fs.writeFileSync(path.join(out, 'browser-results.json'), JSON.stringify({ passed: true, checks, errors }, null, 2));
  } catch (error) {
    const page = browser.contexts().at(-1)?.pages().at(-1);
    if (page) { await page.screenshot({ path: path.join(out, 'failure.png') }).catch(() => {}); fs.writeFileSync(path.join(out, 'failure.html'), await page.content()); }
    throw error;
  } finally { await browser.close(); }
})().catch(e => { console.error(e); fs.writeFileSync(path.join(out, 'browser-results.json'), JSON.stringify({ passed: false, checks, errors, failure: e.message }, null, 2)); process.exitCode = 1; });
