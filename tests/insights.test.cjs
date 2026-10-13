const fs = require('node:fs');
const ts = require('typescript');
const test = require('node:test');
const assert = require('node:assert/strict');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, filename);
const { emptyLedger } = require('../src/domain.ts');
const { compareWeeks, weeklyPace, periodInsights } = require('../src/insights.ts');

const now = new Date('2026-10-08T12:00:00');
const income = (id, date, amount, extra = {}) => ({ id, date, amount, type: 'income', platform: 'Taxi', category: '', fees: 0, tips: 0, payment: 'Cash', note: '', ...extra });
const expense = (id, date, amount, category = 'Fuel') => ({ ...income(id, date, amount), type: 'expense', platform: '', category });

test('comparison uses matching elapsed weekdays and includes fees, tips and costs', () => {
  const ledger = emptyLedger();
  ledger.entries = [
    income('current', '2026-10-05', 10000, { tips: 1000, fees: 2000 }), expense('cost', '2026-10-08', 2500),
    income('prior', '2026-09-28', 7000, { fees: 1000 }), expense('prior-cost', '2026-10-01', 1000),
    income('prior-late', '2026-10-02', 90000), income('future', '2026-10-09', 90000),
  ];
  const result = compareWeeks(ledger, now);
  assert.equal(result.previousEnd, '2026-10-01');
  assert.equal(result.elapsedDays, 4);
  assert.equal(result.current.profit, 6500);
  assert.equal(result.previous.profit, 5000);
  assert.equal(result.change, 1500);
  assert.equal(result.changePercent, 30);
  assert.equal(result.hasComparison, true);
});

test('comparison handles Monday and a year boundary without using a full prior week', () => {
  const ledger = emptyLedger();
  const result = compareWeeks(ledger, new Date('2027-01-04T08:00:00'));
  assert.equal(result.start, '2027-01-04');
  assert.equal(result.previousStart, '2026-12-28');
  assert.equal(result.previousEnd, '2026-12-28');
  assert.equal(result.elapsedDays, 1);
  assert.equal(result.hasComparison, false);
  assert.equal(result.changePercent, null);
});

test('comparison does not show misleading percentages from a loss or zero base', () => {
  const ledger = emptyLedger();
  ledger.entries = [expense('prior', '2026-09-28', 1000), income('current', '2026-10-05', 2000)];
  let result = compareWeeks(ledger, now);
  assert.equal(result.change, 3000);
  assert.equal(result.changePercent, null);
  assert.equal(result.hasComparison, true);
  ledger.entries.push(income('cancel-prior-loss', '2026-09-28', 1000));
  result = compareWeeks(ledger, now);
  assert.equal(result.previous.profit, 0);
  assert.equal(result.changePercent, null);
  ledger.entries = [income('prior-only', '2026-09-28', 2000)];
  assert.equal(compareWeeks(ledger, now).hasComparison, false);
  assert.equal(compareWeeks(ledger, now).changePercent, null);
});

test('goal pace includes today, rounds up cents and uses operating profit before reserve', () => {
  const ledger = emptyLedger();
  ledger.settings.weeklyGoal = 10002;
  ledger.settings.reserveRate = 50;
  ledger.entries = [income('current', '2026-10-08', 5000, { fees: 1000, tips: 1000 }), expense('cost', '2026-10-08', 1000), income('future', '2026-10-09', 100000)];
  const result = weeklyPace(ledger, now);
  assert.equal(result.profit, 4000);
  assert.equal(result.daysRemaining, 4);
  assert.equal(result.remaining, 6002);
  assert.equal(result.neededPerDay, 1501);
  assert.equal(result.reached, false);
  assert.equal(weeklyPace(ledger, new Date('2026-10-05T12:00:00')).daysRemaining, 7);
  assert.equal(weeklyPace(ledger, new Date('2026-10-11T12:00:00')).daysRemaining, 1);
});

test('goal pace handles a loss, an exceeded goal, no goal and no records', () => {
  const ledger = emptyLedger();
  ledger.settings.weeklyGoal = 10000;
  ledger.entries = [expense('cost', '2026-10-08', 2000)];
  assert.equal(weeklyPace(ledger, now).remaining, 12000);
  assert.equal(weeklyPace(ledger, now).progress, 0);
  ledger.entries.push(income('current', '2026-10-08', 20000));
  assert.equal(weeklyPace(ledger, now).reached, true);
  assert.equal(weeklyPace(ledger, now).progress, 1);
  assert.equal(weeklyPace(ledger, now).neededPerDay, 0);
  ledger.settings.weeklyGoal = 0;
  assert.equal(weeklyPace(ledger, now).neededPerDay, null);
  assert.equal(weeklyPace(ledger, now).hasGoal, false);
  assert.equal(weeklyPace(ledger, now).reached, false);
  ledger.entries = [];
  ledger.settings.weeklyGoal = 10000;
  assert.equal(weeklyPace(ledger, now).recordCount, 0);
  assert.equal(weeklyPace(ledger, now).neededPerDay, 2500);
});

test('report insights aggregate all costs and payment payouts without counting expenses as payouts', () => {
  const ledger = emptyLedger();
  ledger.entries = [
    income('cash', '2026-10-05', 10000, { fees: 2000, tips: 1000 }),
    income('mobile', '2026-10-06', 6000, { fees: 1000, payment: 'Mobile money' }),
    expense('fuel', '2026-10-05', 2500), expense('repair', '2026-10-06', 1000, 'Maintenance'),
    income('old', '2026-09-30', 90000), income('future', '2026-10-09', 90000),
  ];
  const result = periodInsights(ledger, 'week', now);
  assert.deepEqual(result.bestDay, { date: '2026-10-05', profit: 6500 });
  assert.equal(result.recordedDays, 2);
  assert.equal(result.totalCosts, 6500);
  assert.equal(result.topCost.label, 'Platform fees');
  assert.equal(result.topCost.amount, 3000);
  assert.equal(result.topCost.share, 3000 / 6500);
  assert.equal(result.totalPayout, 14000);
  assert.deepEqual(result.paymentMix.map(payment => [payment.payment, payment.payout]), [['Cash', 9000], ['Mobile money', 5000]]);
  assert.equal(result.paymentMix[0].share, 9000 / 14000);
});

test('best day ranks actual recorded losses and resolves ties consistently', () => {
  const ledger = emptyLedger();
  ledger.entries = [expense('first', '2026-10-05', 5000), expense('second', '2026-10-06', 1000), expense('third', '2026-10-07', 1000)];
  assert.deepEqual(periodInsights(ledger, 'week', now).bestDay, { date: '2026-10-07', profit: -1000 });
});

test('empty and zero-payout reports have no invalid ratios or invented best days', () => {
  const ledger = emptyLedger();
  let result = periodInsights(ledger, 'all', now);
  assert.equal(result.bestDay, null);
  assert.equal(result.topCost, null);
  assert.deepEqual(result.paymentMix, []);
  assert.equal(result.totalCosts, 0);
  ledger.entries = [income('zero-payout', '2026-10-05', 1000, { fees: 1000 })];
  result = periodInsights(ledger, 'all', now);
  assert.equal(result.paymentMix[0].payout, 0);
  assert.equal(result.paymentMix[0].share, 0);
  assert.equal(result.topCost.share, 1);
});

test('report coverage and daily average use actual recorded days and exclude future records', () => {
  const ledger = emptyLedger();
  ledger.entries = [
    income('one', '2026-10-05', 10000, { tips: 500, fees: 1000 }),
    expense('cost-one', '2026-10-05', 2000),
    expense('cost-two', '2026-10-07', 1000),
    income('future', '2026-10-09', 90000),
    income('old', '2026-09-30', 4000),
  ];
  const result = periodInsights(ledger, 'week', now);
  assert.equal(result.recordCount, 3);
  assert.equal(result.incomeCount, 1);
  assert.equal(result.expenseCount, 2);
  assert.equal(result.firstDate, '2026-10-05');
  assert.equal(result.recordedDays, 2);
  assert.equal(result.averageDailyProfit, 3250);
  assert.equal(periodInsights(ledger, 'all', now).firstDate, '2026-09-30');
});

test('report daily average keeps cents and represents empty periods without invented zeroes', () => {
  const ledger = emptyLedger();
  const empty = periodInsights(ledger, 'week', now);
  assert.equal(empty.firstDate, null);
  assert.equal(empty.averageDailyProfit, null);
  assert.equal(empty.recordCount, 0);
  ledger.entries = [expense('small-loss', '2026-10-05', 25)];
  assert.equal(periodInsights(ledger, 'week', now).averageDailyProfit, -25);
});
