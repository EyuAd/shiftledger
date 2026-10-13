const fs = require('node:fs');
const ts = require('typescript');
const test = require('node:test');
const assert = require('node:assert/strict');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, filename);
const { emptyLedger, currencies, currencyNames, parseMoney, decimalMoney, money, validDate, summarize, periodStart, validateLedger, validateEntry, demoLedger } = require('../src/domain.ts');
const { exportCSV, importCSV, mergeEntries, parseCSV } = require('../src/csv.ts');
const now = new Date('2026-10-07T12:00:00');
const income = { id: 'trip-1', type: 'income', date: '2026-10-07', platform: 'Uber', category: '', amount: 10000, fees: 2000, tips: 1000, payment: 'Cash', note: 'Airport, "terminal 2"\nMorning shift' };
const expense = { ...income, id: 'fuel-1', type: 'expense', platform: '', category: 'Fuel', amount: 2500, fees: 0, tips: 0, note: 'Fuel' };

test('appearance accepts old backups and round-trips each saved theme without changing money', () => {
  const legacy = emptyLedger(); legacy.entries = [income];
  assert.equal(validateLedger(legacy).settings.appearance, undefined);
  for (const appearance of ['system', 'light', 'dark']) {
    const restored = validateLedger(JSON.parse(JSON.stringify({ ...legacy, settings: { ...legacy.settings, appearance } })));
    assert.equal(restored.settings.appearance, appearance);
    assert.deepEqual(restored.entries, legacy.entries);
  }
  for (const appearance of ['night', null, 1, {}]) assert.throws(() => validateLedger({ ...legacy, settings: { ...legacy.settings, appearance } }), /appearance/);
});

test('theme text and action labels maintain readable contrast on their surfaces', () => {
  const { darkColors, lightColors } = require('../src/palette.ts');
  const luminance = hex => {
    const channels = hex.slice(1).match(/../g).map(v => parseInt(v, 16) / 255).map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
  };
  for (const colors of [lightColors, darkColors]) {
    for (const [fg, bg] of [['ink', 'surface'], ['muted', 'surface'], ['ink', 'bg'], ['green', 'mint'], ['red', 'errorBg'], ['onAction', 'action'], ['onAction', 'dangerAction']]) {
      const a = luminance(colors[fg]), b = luminance(colors[bg]);
      assert.ok((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) >= 4.5, `${fg} on ${bg}`);
    }
  }
});
test('decimal money stays exact and rejects malformed amounts', () => {
  assert.equal(parseMoney('0.29'), 29); assert.equal(parseMoney('0123.4'), 12340);
  for (const value of ['-5', '1.999', '1e3', 'NaN', '5,000', '']) assert.throws(() => parseMoney(value));
});
test('ETB keeps minor units exact in entry amounts, profit and currency formatting', () => {
  assert.ok(currencies.includes('ETB'));
  assert.equal(currencyNames.ETB, 'Ethiopian birr');
  const l = emptyLedger(); l.settings.currency = 'ETB';
  l.entries = [
    { ...income, amount: parseMoney('1234.56'), fees: parseMoney('12.34'), tips: parseMoney('0.29') },
    { ...expense, amount: parseMoney('99.99') },
  ];
  assert.equal(summarize(l, 'week', now).profit, 112252);
  assert.equal(decimalMoney(l.entries[0].amount), '1234.56');
  const formatted = value => money(value, 'ETB').replace(/\s+/g, ' ');
  assert.equal(formatted(123456), 'ETB 1,234.56');
  assert.equal(formatted(29), 'ETB 0.29');
  assert.equal(formatted(-29), '-ETB 0.29');
  assert.equal(money(123456, 'ETB', true).replace(/\s+/g, ' '), 'ETB 1,235');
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

test('CSV round-trips formula-safe notes, leading apostrophes, whitespace and hyphenated IDs', () => {
  const notes = ["'=already quoted", "''two quotes", "'ordinary apostrophe", '\n=SUM(1,2)', '\t+SUM(1,2)', '  =SUM(1,2)', '-night shift', '@airport', '   keep this space'];
  const entries = notes.map((note, i) => ({ ...income, id: `-trip-${i}`, note }));
  const csv = exportCSV(entries, 'ETB');
  assert.deepEqual(importCSV(csv, 'ETB', () => 'unused'), entries);
  for (const row of parseCSV(csv).slice(1)) assert.ok(row[9].startsWith("'"));
});

test('CSV can reimport the app’s own exports above the former 2 MB and 10,000 record limits', () => {
  const entries = Array.from({ length: 10001 }, (_, i) => ({ ...income, id: `history-${i}`, note: 'A'.repeat(220) }));
  const csv = exportCSV(entries, 'ETB');
  assert.ok(csv.length > 2000000);
  const restored = importCSV(csv, 'ETB', () => 'unused');
  assert.equal(restored.length, entries.length);
  assert.deepEqual(restored.at(-1), entries.at(-1));
});
test('ETB CSV preserves fractional birr and refuses other workspace currencies', () => {
  const entries = [
    { ...income, amount: parseMoney('3456.78'), fees: parseMoney('24.65'), tips: parseMoney('0.29'), note: 'Addis Ababa, airport' },
    { ...expense, amount: parseMoney('450.07') },
  ];
  const csv = exportCSV(entries, 'ETB');
  assert.ok(csv.includes('"3456.78","24.65","0.29"'));
  assert.equal(parseCSV(csv)[1].at(-1), 'ETB');
  assert.deepEqual(importCSV(csv, 'ETB', () => 'unused'), entries);
  assert.throws(() => importCSV(csv, 'KES', () => 'unused'), /Currency must be KES/);
  assert.throws(() => importCSV(exportCSV(entries, 'USD'), 'ETB', () => 'unused'), /Currency must be ETB/);
});
test('CSV guards formulas, malformed files, currency mismatches and incomplete rows', () => {
  const attack = { ...income, note: '=HYPERLINK("https://example.com")' };
  const csv = exportCSV([attack], 'KES'); assert.ok(csv.includes("'=HYPERLINK")); assert.deepEqual(importCSV(csv, 'KES', () => 'unused'), [attack]);
  assert.throws(() => importCSV(csv, 'USD', () => 'new'), /Currency must be USD/);
  assert.throws(() => parseCSV('a,"unclosed')); assert.throws(() => parseCSV('"a"oops,b'));
  assert.throws(() => importCSV('type,date\nincome,2026-10-07', 'KES', () => 'new'), /Missing column/);
});

test('CSV parsing bounds malformed columns, cells and row counts before allocating an entire import', () => {
  assert.throws(() => parseCSV(','.repeat(101)), /too many columns/);
  assert.throws(() => parseCSV('"' + 'x'.repeat(10002) + '"'), /field is too long/);
  assert.throws(() => parseCSV('row\n'.repeat(50002)), /50,000 records/);
});
test('reimported IDs are skipped without overwriting existing records', () => {
  const result = mergeEntries([income], [{ ...income, amount: 99900 }, expense, expense]);
  assert.equal(result.added, 1); assert.equal(result.skipped, 2); assert.deepEqual(result.entries, [income, expense]);
});
test('full backups reject invalid settings, broken records and duplicate IDs', () => {
  const l = emptyLedger(); l.entries = [income]; assert.equal(validateLedger(JSON.parse(JSON.stringify(l))).entries.length, 1);
  assert.throws(() => validateLedger({ ...l, version: 2 })); assert.throws(() => validateLedger({ ...l, settings: { ...l.settings, reserveRate: 101 } })); assert.throws(() => validateLedger({ ...l, entries: [income, income] }));
});
test('ETB backups round-trip records, goals and an active shift without a schema change', () => {
  const l = emptyLedger();
  l.settings = { ...l.settings, currency: 'ETB', name: 'Hana', weeklyGoal: parseMoney('12500.75'), reserveRate: 12.5, onboarded: true };
  l.entries = [{ ...income, amount: parseMoney('1200.29') }, { ...expense, amount: parseMoney('300.08') }];
  l.shifts = [{ id: 'shift-etb', date: income.date, platform: 'Taxi', minutes: 75, distance: 35.5, trips: 3, note: 'Evening shift' }];
  l.activeShift = { platform: 'inDrive', startedAt: now.toISOString() };
  const restored = validateLedger(JSON.parse(JSON.stringify(l)));
  assert.deepEqual(restored, l);
  assert.equal(restored.version, 1);
  assert.equal(emptyLedger().settings.currency, 'KES');
  assert.throws(() => validateLedger({ ...l, settings: { ...l.settings, currency: 'XYZ' } }), /Invalid settings/);
});
test('demo contains only records through today and leaves a fresh ledger empty', () => {
  const demo = demoLedger(now); assert.ok(demo.entries.every(e => e.date <= '2026-10-07')); assert.equal(emptyLedger().entries.length, 0); assert.ok(demo.entries.length > 0); validateLedger(demo);
});
test('demo efficiency reports have matching shift coverage for every earning day', () => {
  for (const day of ['2026-10-05', '2026-10-08', '2026-11-01']) {
    const demo = demoLedger(new Date(`${day}T12:00:00`));
    const incomeDays = [...new Set(demo.entries.filter(e => e.type === 'income').map(e => e.date))].sort();
    const shiftDays = [...new Set(demo.shifts.map(s => s.date))].sort();
    assert.deepEqual(shiftDays, incomeDays);
    assert.ok(demo.shifts.every(s => s.minutes > 0 && s.distance > 0 && s.date <= day));
    validateLedger(demo);
  }
});
test('backups reject incorrect field types before a UI can render them', () => {
  const l = emptyLedger();
  assert.throws(() => validateLedger({ ...l, entries: [{ ...income, note: { invalid: true } }] }));
  assert.throws(() => validateLedger({ ...l, entries: [{ ...income, id: '=formula' }] }));
  assert.throws(() => validateLedger({ ...l, activeShift: { platform: 'Uber', startedAt: 1 } }));
});
