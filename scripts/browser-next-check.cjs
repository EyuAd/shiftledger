const { chromium } = require(process.env.SHIFTLEDGER_PLAYWRIGHT || 'playwright');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const out = path.resolve(__dirname, '../qa');
fs.mkdirSync(out, { recursive: true });
const base = process.env.SHIFTLEDGER_URL || 'http://127.0.0.1:8082';
const errors = [];
const checks = [];
const dimensions = [];
const accessibilityIssues = [];
let activePage;
const record = text => { checks.push(text); console.log(text); };
const button = (page, name) => page.getByRole('button', { name, exact: true });
const waitText = (page, text) => page.getByText(text, { exact: true }).first().waitFor();
const snapshot = page => page.evaluate(() => JSON.parse(localStorage.getItem('shiftledger.v1')));
const formatETB = amount => new Intl.NumberFormat('en', { style: 'currency', currency: 'ETB', currencyDisplay: 'code', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(amount / 100).replace(/\s+/g, ' ');
const report = result => fs.writeFileSync(path.join(out, 'next-browser-results.json'), JSON.stringify({ ...result, checks, errors, dimensions, accessibilityIssues }, null, 2));

async function noOverflow(page, route) {
  const measurement = await page.evaluate(() => {
    const viewport = document.documentElement.clientWidth;
    const outside = [...document.querySelectorAll('button, input, [role="button"], [role="progressbar"]')].flatMap(element => {
      const rect = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      if (!rect.width || !rect.height || style.visibility === 'hidden' || style.display === 'none' || rect.bottom < 0 || rect.top > innerHeight) return [];
      return rect.left < -1 || rect.right > viewport + 1 ? [{ text: element.getAttribute('aria-label') || element.textContent?.slice(0, 60), left: rect.left, right: rect.right }] : [];
    });
    return { viewport, content: document.documentElement.scrollWidth, outside };
  });
  dimensions.push({ route, ...measurement });
  assert.ok(measurement.content <= measurement.viewport + 1, `${route} document overflows: ${JSON.stringify(measurement)}`);
  assert.deepEqual(measurement.outside, [], `${route} has controls outside the viewport`);
}

async function saveEntry(page, kind, values) {
  await button(page, kind === 'income' ? 'Add earnings' : 'Add expense').first().click();
  await page.getByLabel('Amount (ETB)', { exact: true }).fill(values.amount);
  if (kind === 'income') {
    await page.getByLabel('Platform fees (amount)', { exact: true }).fill(values.fees);
    await page.getByLabel('Tips (additional to gross earnings)', { exact: true }).fill(values.tips);
  }
  await button(page, values.payment).click();
  await button(page, 'Add a note').click();
  await page.getByLabel('Note (optional)', { exact: true }).fill(values.note);
  await button(page, 'Save record').click();
  await waitText(page, kind === 'income' ? 'Earnings saved.' : 'Expense saved.');
}

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.SHIFTLEDGER_BROWSER || undefined });
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1100 }, timezoneId: 'Africa/Nairobi' });
    const page = activePage = await context.newPage();
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(base);
    await waitText(page, 'Make it yours');
    await page.getByLabel('Your name', { exact: true }).fill('Hana');
    await button(page, 'ETB').click();
    await waitText(page, 'Ethiopian birr · ETB. All records use this currency.');
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: path.join(out, 'next-etb-onboarding.png'), animations: 'disabled' });
    await button(page, 'Create my ledger').click();
    await waitText(page, 'Recent activity');
    let ledger = await snapshot(page);
    assert.equal(ledger.settings.currency, 'ETB');
    assert.equal(ledger.settings.weeklyGoal, 0);
    assert.equal(ledger.settings.name, 'Hana');
    await button(page, 'Set a weekly goal').waitFor();
    record('ETB onboarding creates a personal birr ledger and invites the driver to choose a weekly goal.');

    await saveEntry(page, 'income', { amount: '1200.29', fees: '100.01', tips: '20.02', payment: 'Cash', note: 'Next QA airport income' });
    await saveEntry(page, 'expense', { amount: '300.08', payment: 'Mobile money', note: 'Next QA fuel original' });
    ledger = await snapshot(page);
    assert.equal(ledger.entries.length, 2);
    assert.deepEqual(ledger.entries.map(({ amount, fees, tips }) => ({ amount, fees, tips })), [
      { amount: 120029, fees: 10001, tips: 2002 },
      { amount: 30008, fees: 0, tips: 0 },
    ]);
    await page.reload();
    await waitText(page, 'Recent activity');
    assert.deepEqual(await snapshot(page), ledger);
    record('ETB earnings, fees, tips and expenses preserve their exact minor units after a reload.');

    await button(page, 'Settings').click();
    await waitText(page, 'Ethiopian birr · ETB');
    await waitText(page, 'Fixed while records exist. Historical amounts are never converted or relabeled.');
    assert.equal(await button(page, 'USD').count(), 0);
    await page.getByLabel('Weekly operating profit goal (ETB)', { exact: true }).fill('5000.00');
    await button(page, 'Save preferences').click();
    await waitText(page, 'Preferences saved.');
    ledger = await snapshot(page);
    assert.equal(ledger.settings.currency, 'ETB');
    assert.equal(ledger.settings.weeklyGoal, 500000);
    await button(page, 'Overview').click();
    await waitText(page, 'Your weekly goal');
    const daysRemaining = await page.evaluate(() => 7 - ((new Date().getDay() + 6) % 7));
    await waitText(page, `${formatETB(Math.ceil((500000 - 82022) / daysRemaining))} / day`);
    await waitText(page, `${formatETB(82022)} profit`);
    await waitText(page, `of ${formatETB(500000)}`);
    const progress = page.getByRole('progressbar');
    const progressValue = await progress.getAttribute('aria-valuenow');
    const progressText = (await progress.getAttribute('aria-valuetext'))?.replace(/\s+/g, ' ');
    if (progressValue !== '16') accessibilityIssues.push(`Weekly goal progressbar aria-valuenow: expected 16, received ${progressValue}`);
    if (progressText !== `${formatETB(82022)} operating profit toward a ${formatETB(500000)} goal`) accessibilityIssues.push(`Weekly goal progressbar aria-valuetext: ${progressText ?? 'missing'}`);
    await waitText(page, `Average profit needed to close the ${formatETB(417978)} gap by Sunday.`);
    await page.screenshot({ path: path.join(out, 'next-etb-overview.png'), fullPage: true, animations: 'disabled' });
    record('Currency remains locked with records; an ETB goal shows exact profit, remaining gap and daily pacing through Sunday.');

    await button(page, 'My ledger').click();
    await waitText(page, '2 records in this period');
    const original = ledger.entries.find(entry => entry.note === 'Next QA fuel original');
    const repeatOriginal = () => button(page, 'Repeat Fuel, Next QA fuel original as a new record');
    await button(page, 'Actions for Fuel, Next QA fuel original').click();
    await repeatOriginal().click();
    await waitText(page, 'Repeat expense');
    await waitText(page, 'A new record for today');
    assert.equal(await page.getByLabel('Amount (ETB)', { exact: true }).inputValue(), '300.08');
    assert.equal(await page.getByLabel('Note (optional)', { exact: true }).inputValue(), original.note);
    assert.equal(await button(page, 'Delete record').count(), 0);
    await page.screenshot({ path: path.join(out, 'next-repeat-editor.png'), animations: 'disabled' });
    await button(page, 'Close dialog').click();
    assert.deepEqual(await snapshot(page), ledger);
    await button(page, 'Actions for Fuel, Next QA fuel original').click();
    await repeatOriginal().click();
    await waitText(page, 'Repeat expense');
    const today = await page.evaluate(() => {
      const now = new Date();
      return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    });
    assert.equal(await page.getByLabel('Date (YYYY-MM-DD)', { exact: true }).inputValue(), today);
    await page.getByLabel('Amount (ETB)', { exact: true }).fill('305.17');
    await page.getByLabel('Note (optional)', { exact: true }).fill('Next QA fuel repeat');
    await button(page, 'Save record').click();
    await waitText(page, 'Expense saved.');
    ledger = await snapshot(page);
    assert.equal(ledger.entries.length, 3);
    const repeated = ledger.entries.find(entry => entry.note === 'Next QA fuel repeat');
    assert.ok(repeated);
    assert.notEqual(repeated.id, original.id);
    assert.deepEqual(repeated, { ...original, id: repeated.id, date: today, amount: 30517, note: 'Next QA fuel repeat' });
    assert.deepEqual(ledger.entries.find(entry => entry.id === original.id), original);
    await page.reload();
    await waitText(page, '3 records in this period');
    assert.deepEqual(await snapshot(page), ledger);
    record('Repeat opens an editable unsaved draft; cancel changes nothing, and save persists an independent record without changing the original.');

    await button(page, 'Filters').click();
    await waitText(page, 'Expense category');
    await button(page, 'Fuel').click();
    await button(page, 'Mobile money').click();
    await page.getByLabel('Search records', { exact: true }).fill('Next QA fuel repeat');
    await waitText(page, /^1 record match(?:es)? your filters$/);
    assert.equal(await page.getByRole('button', { name: /^Edit Fuel,.*Next QA fuel repeat$/ }).count(), 1);
    assert.equal(await page.getByRole('button', { name: /^Edit Fuel,.*Next QA fuel original$/ }).count(), 0);
    assert.equal(await page.getByRole('button', { name: /^Edit Uber earnings,.*Next QA airport income$/ }).count(), 0);
    await waitText(page, formatETB(-30517));
    const downloadPromise = page.waitForEvent('download');
    await button(page, 'Export').click();
    const csvPath = path.join(out, 'next-filtered-etb.csv');
    await (await downloadPromise).saveAs(csvPath);
    const csv = fs.readFileSync(csvPath, 'utf8');
    assert.equal(csv.trim().split(/\r?\n/).length, 2);
    assert.ok(csv.includes('Next QA fuel repeat'));
    assert.ok(csv.includes('"305.17"'));
    assert.ok(csv.includes('"ETB"'));
    assert.ok(!csv.includes('Next QA fuel original'));
    await button(page, 'Clear filters').click();
    assert.equal(await page.getByLabel('Search records', { exact: true }).inputValue(), '');
    await waitText(page, '3 records in this period');
    await button(page, 'Uber').click();
    await button(page, 'Cash').click();
    await waitText(page, /^1 record match(?:es)? your filters$/);
    assert.equal(await page.getByRole('button', { name: /^Edit Uber earnings,.*Next QA airport income$/ }).count(), 1);
    assert.equal(await page.getByRole('button', { name: /^Edit Fuel,/ }).count(), 0);
    record('Category, payment and search filters combine correctly; platform filters isolate earnings and CSV export follows the filtered ETB records.');

    const phone = await browser.newContext({ viewport: { width: 360, height: 800 }, deviceScaleFactor: 1, timezoneId: 'Africa/Nairobi', isMobile: true, hasTouch: true });
    const mobile = activePage = await phone.newPage();
    mobile.on('pageerror', error => errors.push(error.message));
    await mobile.goto(base);
    await waitText(mobile, 'Make it yours');
    await noOverflow(mobile, '360px onboarding');
    await mobile.evaluate(value => localStorage.setItem('shiftledger.v1', JSON.stringify(value)), ledger);
    await mobile.reload();
    await waitText(mobile, 'Recent activity');
    await mobile.evaluate(() => document.fonts.ready);
    await noOverflow(mobile, '360px overview');
    await mobile.screenshot({ path: path.join(out, 'next-etb-mobile-overview.png'), animations: 'disabled' });
    await mobile.getByText('Your weekly goal', { exact: true }).scrollIntoViewIfNeeded();
    await waitText(mobile, `${formatETB(Math.ceil((500000 - 51505) / daysRemaining))} / day`);
    await noOverflow(mobile, '360px goal pacing');
    await mobile.screenshot({ path: path.join(out, 'next-etb-mobile-goal.png'), animations: 'disabled' });
    for (const route of ['My ledger', 'Shift log', 'Reports', 'Settings']) {
      await button(mobile, route).click();
      await mobile.getByRole('heading', { name: route === 'Reports' ? 'Your driving, in focus' : route, exact: true }).waitFor();
      await noOverflow(mobile, `360px ${route}`);
      await mobile.screenshot({ path: path.join(out, `next-etb-mobile-${route.toLowerCase().replace(/ /g, '-')}.png`), animations: 'disabled' });
    }
    await button(mobile, 'My ledger').click();
    await mobile.getByText('Next QA fuel original', { exact: true }).scrollIntoViewIfNeeded();
    await noOverflow(mobile, '360px ledger records');
    await mobile.screenshot({ path: path.join(out, 'next-etb-mobile-records.png'), animations: 'disabled' });
    await button(mobile, 'Filters').click();
    await waitText(mobile, 'Expense category');
    await noOverflow(mobile, '360px expanded filters');
    await button(mobile, 'Actions for Fuel, Next QA fuel original').click();
    await button(mobile, 'Repeat Fuel, Next QA fuel original as a new record').click();
    await waitText(mobile, 'Repeat expense');
    await noOverflow(mobile, '360px repeat editor');
    await mobile.screenshot({ path: path.join(out, 'next-etb-mobile-repeat.png'), animations: 'disabled' });
    await button(mobile, 'Close dialog').click();
    assert.deepEqual(await snapshot(mobile), ledger);
    record('Onboarding, all five screens, expanded filters and the repeat editor fit a 360px phone viewport without horizontal overflow.');
    assert.deepEqual(errors, []);
    assert.deepEqual(accessibilityIssues, []);
    record('No browser runtime errors.');
    for (const name of ['next-failure.png', 'next-failure.html']) fs.rmSync(path.join(out, name), { force: true });
    report({ passed: true });
  } catch (error) {
    if (activePage) {
      await activePage.screenshot({ path: path.join(out, 'next-failure.png'), animations: 'disabled' }).catch(() => {});
      fs.writeFileSync(path.join(out, 'next-failure.html'), await activePage.content());
    }
    throw error;
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); report({ passed: false, failure: error.message }); process.exitCode = 1; });
