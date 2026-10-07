const fs = require('node:fs');
const ts = require('typescript');
const test = require('node:test');
const assert = require('node:assert/strict');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, filename);
const { emptyLedger, parseMoney, validDate, summarize, periodStart, validateLedger, validateEntry, demoLedger } = require('../src/domain.ts');
const { exportCSV, importCSV, mergeEntries, parseCSV } = require('../src/csv.ts');
const now = new Date('2026-10-07T12:00:00');
const income = { id: 'trip-1', type: 'income', date: '2026-10-07', platform: 'Uber', category: '', amount: 10000, fees: 2000, tips: 1000, payment: 'Cash', note: 'Airport, "terminal 2"\nMorning shift' };
const expense = { ...income, id: 'fuel-1', type: 'expense', platform: '', category: 'Fuel', amount: 2500, fees: 0, tips: 0, note: 'Fuel' };
test('decimal money stays exact and rejects malformed amounts', () => {
  assert.equal(parseMoney('0.29'), 29); assert.equal(parseMoney('0123.4'), 12340);
  for (const value of ['-5', '1.999', '1e3', 'NaN', '5,000', '']) assert.throws(() => parseMoney(value));
});
test('profit accounts for fees, tips, costs, reserves and full shift hours', () => {
  const l = emptyLedger(); l.entries = [income, expense]; l.settings.reserveRate = 10;
  l.shifts = [{ id: 'shift-1', date: income.date, platform: 'Uber', minutes: 120, distance: 50, trips: 4, note: '' }];
  const s = summarize(l, 'week', now);
  assert.deepEqual([s.gross, s.fees, s.expenses, s.profit, s.reserve, s.available, s.hourly, s.perDistance], [11000, 2000, 2500, 6500, 650, 5850, 3250, 130]);
});
test('a loss never creates a negative reserve and zero hours has no hourly rate', () => {
  const l = emptyLedger(); l.entries = [expense]; l.settings.reserveRate = 25;
  const s = summarize(l, 'all', now); assert.equal(s.profit, -2500); assert.equal(s.reserve, 0); assert.equal(s.hourly, null); assert.equal(s.perDistance, null);
});
test('periods start on Monday and include month boundaries correctly', () => {
  assert.equal(periodStart('week', new Date('2026-11-01T12:00:00')), '2026-10-26');
  assert.equal(periodStart('month', now), '2026-10-01');
  const l = emptyLedger(); l.entries = [income, { ...income, id: 'old', date: '2026-10-04' }];
  assert.equal(summarize(l, 'week', now).entries.length, 1); assert.equal(summarize(l, 'month', now).entries.length, 2);
});
test('invalid dates and fees are rejected', () => {
  assert.equal(validDate('2026-02-29'), false); assert.equal(validDate('2024-02-29'), true); assert.equal(validDate('2026-13-01'), false);
  assert.throws(() => validateEntry({ ...income, fees: 11001 })); assert.throws(() => validateEntry({ ...expense, tips: 1 }));
});
test('CSV round-trips quoted commas, escaped quotes, multiline notes and minor units', () => {
  assert.deepEqual(importCSV(exportCSV([income, expense], 'KES'), 'KES', () => 'unused'), [income, expense]);
});
test('CSV guards formulas, malformed files, currency mismatches and incomplete rows', () => {
  const attack = { ...income, note: '=HYPERLINK("https://example.com")' };
  const csv = exportCSV([attack], 'KES'); assert.ok(csv.includes("'=HYPERLINK")); assert.deepEqual(importCSV(csv, 'KES', () => 'unused'), [attack]);
  assert.throws(() => importCSV(csv, 'USD', () => 'new'), /Currency must be USD/);
  assert.throws(() => parseCSV('a,"unclosed')); assert.throws(() => parseCSV('"a"oops,b'));
  assert.throws(() => importCSV('type,date\nincome,2026-10-07', 'KES', () => 'new'), /Missing column/);
});
test('reimported IDs are skipped without overwriting existing records', () => {
  const result = mergeEntries([income], [{ ...income, amount: 99900 }, expense, expense]);
  assert.equal(result.added, 1); assert.equal(result.skipped, 2); assert.deepEqual(result.entries, [income, expense]);
});
test('full backups reject invalid settings, broken records and duplicate IDs', () => {
  const l = emptyLedger(); l.entries = [income]; assert.equal(validateLedger(JSON.parse(JSON.stringify(l))).entries.length, 1);
  assert.throws(() => validateLedger({ ...l, version: 2 })); assert.throws(() => validateLedger({ ...l, settings: { ...l.settings, reserveRate: 101 } })); assert.throws(() => validateLedger({ ...l, entries: [income, income] }));
});
test('demo contains only records through today and leaves a fresh ledger empty', () => {
  const demo = demoLedger(now); assert.ok(demo.entries.every(e => e.date <= '2026-10-07')); assert.equal(emptyLedger().entries.length, 0); assert.ok(demo.entries.length > 0); validateLedger(demo);
});
test('backups reject incorrect field types before a UI can render them', () => {
  const l = emptyLedger();
  assert.throws(() => validateLedger({ ...l, entries: [{ ...income, note: { invalid: true } }] }));
  assert.throws(() => validateLedger({ ...l, entries: [{ ...income, id: '=formula' }] }));
  assert.throws(() => validateLedger({ ...l, activeShift: { platform: 'Uber', startedAt: 1 } }));
});
