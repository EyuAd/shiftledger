const { chromium } = require(process.env.SHIFTLEDGER_PLAYWRIGHT || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');

(async () => {
  const browser = await chromium.launch({ headless: true, channel: 'msedge' });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: 'dark' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const button = name => page.getByRole('button', { name, exact: true });
  const field = (name, value) => page.getByLabel(name, { exact: true }).fill(value);
  const mode = expected => page.waitForFunction(value => document.documentElement.style.colorScheme === value, expected);
  const ledger = () => page.evaluate(() => JSON.parse(localStorage.getItem('shiftledger.v1')));
  try {
    await page.goto('http://127.0.0.1:8082');
    await mode('dark');
    await field('Your name', 'Hana'); await button('ETB').click(); await button('Create my ledger').click();
    await button('Settings').click();
    await button('Dark').click();
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('shiftledger.v1')).settings.appearance === 'dark');
    await page.reload(); await mode('dark');
    await page.emulateMedia({ colorScheme: 'light' }); await mode('dark');
    await page.screenshot({ path: 'qa/dark-settings.png' });
    await field('Your name', 'Unsaved name'); await button('Light').click(); await mode('light');
    assert.equal(await page.getByLabel('Your name', { exact: true }).inputValue(), 'Unsaved name');
    await button('System').click(); await mode('light');
    await page.emulateMedia({ colorScheme: 'dark' }); await mode('dark');
    await button('Add').click(); await field('Amount (ETB)', '1250.75');
    await page.emulateMedia({ colorScheme: 'light' }); await mode('light');
    assert.equal(await page.getByLabel('Amount (ETB)', { exact: true }).inputValue(), '1250.75');
    await page.emulateMedia({ colorScheme: 'dark' }); await mode('dark');
    await page.screenshot({ path: 'qa/dark-entry.png' });
    await button('Save record').click();
    await page.getByLabel('Amount (ETB)', { exact: true }).waitFor({ state: 'hidden' });
    assert.equal((await ledger()).entries[0].amount, 125075);
    for (const route of ['Overview', 'My ledger', 'Shift log', 'Reports', 'Settings']) {
      await button(route).click();
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, route);
      const brightSurfaces = await page.evaluate(() => [...document.querySelectorAll('div, input')].filter(el => {
        const r = el.getBoundingClientRect();
        return r.width > 50 && r.height > 50 && r.top < innerHeight && r.bottom > 0 && getComputedStyle(el).backgroundColor === 'rgb(255, 255, 255)';
      }).map(el => el.textContent.slice(0, 50)));
      assert.deepEqual(brightSurfaces, [], route);
      await page.screenshot({ path: `qa/dark-${route.toLowerCase().replaceAll(' ', '-')}.png` });
    }
    await button('Reports').click(); await button('Fuel & tanks').click(); await button('Record fuel fill').click();
    await field('Odometer reading (km)', '1000'); await field('Litres added', '40'); await field('Fuel cost (ETB)', '4000');
    await button('Save fuel fill').click(); await page.getByLabel('Odometer reading (km)', { exact: true }).waitFor({ state: 'hidden' });
    await page.getByText('ONE TANK. YOUR RESULTS.', { exact: true }).evaluate(el => el.scrollIntoView({ block: 'start' }));
    await page.screenshot({ path: 'qa/dark-fuel.png' });
    await button('Shift log').click(); await button('Start shift').click(); await button('Start timer').click();
    await page.getByText('BUSINESS DISTANCE', { exact: true }).waitFor();
    await page.screenshot({ path: 'qa/dark-driving.png' });
    await button('Finish shift').click(); await field('Business distance (km)', '30'); await button('Save shift').click();
    await page.getByLabel('Business distance (km)', { exact: true }).waitFor({ state: 'hidden' });
    assert.equal((await ledger()).shifts[0].distance, 30);
    await button('Settings').click(); await button('Dark').click(); await mode('dark');
    await page.setViewportSize({ width: 1440, height: 1000 }); await button('Overview').click();
    await page.screenshot({ path: 'qa/dark-desktop.png' });
    await page.reload(); await mode('dark');
    assert.equal((await ledger()).entries[0].amount, 125075);
    assert.deepEqual(errors, []);
    fs.writeFileSync('qa/theme-browser-results.json', JSON.stringify({ passed: true, checks: ['System appearance on onboarding', 'Saved override survives reload and ignores system changes', 'System mode responds live', 'Open entry and unsaved preferences survive theme changes', 'All five mobile routes without white surfaces or overflow', 'ETB earnings, fuel fill and shift save in dark mode', 'Desktop dark layout'], errors }, null, 2));
    console.log('Theme browser checks passed.');
  } catch (error) {
    await page.screenshot({ path: 'qa/dark-failure.png' });
    throw error;
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
