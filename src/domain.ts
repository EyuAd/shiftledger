export const platforms = ['Uber', 'Bolt', 'Lyft', 'inDrive', 'Taxi', 'Other'] as const;
export const categories = ['Fuel', 'Maintenance', 'Vehicle rental', 'Insurance', 'Parking & tolls', 'Phone & data', 'Other'] as const;
export const payments = ['Cash', 'Mobile money', 'Card', 'Bank'] as const;
export const currencies = ['KES', 'ETB', 'USD', 'EUR', 'GBP', 'ZAR', 'NGN', 'INR'] as const;
export type Currency = typeof currencies[number];
export const currencyNames: Record<Currency, string> = {
  KES: 'Kenyan shilling', ETB: 'Ethiopian birr', USD: 'US dollar', EUR: 'Euro',
  GBP: 'British pound', ZAR: 'South African rand', NGN: 'Nigerian naira', INR: 'Indian rupee',
};
export type Entry = {
  id: string; type: 'income' | 'expense'; date: string; platform: string;
  category: string; amount: number; fees: number; tips: number; payment: string; note: string; tankId?: string; fuelFillId?: string;
};
export type Shift = { id: string; date: string; platform: string; minutes: number; distance: number; trips: number; note: string };
export type AppearancePreference = 'system' | 'light' | 'dark';
export type Settings = { name: string; currency: Currency; unit: 'km' | 'mi'; vehicle: string; weeklyGoal: number; reserveRate: number; onboarded: boolean; appearance?: AppearancePreference };
export type FuelFill = { id: string; date: string; odometerKm: number; litres: number; cost: number; full: boolean; personalKm: number; payment: string };
export type Ledger = { version: 1; settings: Settings; entries: Entry[]; shifts: Shift[]; fuelFills?: FuelFill[]; activeShift: { startedAt: string; platform: string } | null };
export type Period = 'week' | 'month' | 'all';
export const emptyLedger = (): Ledger => ({ version: 1, settings: { name: '', currency: 'KES', unit: 'km', vehicle: '', weeklyGoal: 2000000, reserveRate: 0, onboarded: false }, entries: [], shifts: [], activeShift: null });
export function dateKey(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
export function validDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T12:00:00`);
  return !Number.isNaN(d.getTime()) && dateKey(d) === value;
}
export function periodStart(period: Period, now = new Date()): string {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (period === 'all') return '0000-01-01';
  if (period === 'month') d.setDate(1);
  else d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return dateKey(d);
}
export function inPeriod(date: string, period: Period, now = new Date()): boolean {
  return date >= periodStart(period, now) && date <= dateKey(now);
}
// All monetary values are stored as integer minor units, never floating-point amounts.
export function parseMoney(value: string): number {
  const text = value.trim();
  if (!/^\d{1,10}(\.\d{1,2})?$/.test(text)) throw new Error('Enter a positive amount with up to two decimal places.');
  const [whole, fraction = ''] = text.split('.');
  const result = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  if (!Number.isSafeInteger(result)) throw new Error('Amount is too large.');
  return result;
}
export const decimalMoney = (value: number) => (value / 100).toFixed(2);
export function money(value: number, currency: Currency, compact = false): string {
  return new Intl.NumberFormat('en', { style: 'currency', currency, currencyDisplay: 'code', maximumFractionDigits: compact ? 0 : 2, minimumFractionDigits: compact ? 0 : 2 }).format(value / 100);
}
export const netEntry = (entry: Entry) => entry.type === 'income' ? entry.amount + entry.tips - entry.fees : -entry.amount;
export function validateEntry(e: Entry): void {
  if (!e || typeof e !== 'object' || [e.id, e.type, e.date, e.platform, e.category, e.payment, e.note].some(value => typeof value !== 'string')) throw new Error('Invalid financial record fields.');
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(e.id)) throw new Error('Record ID must contain letters, numbers, hyphens or underscores.');
  if (!e.id || !validDate(e.date)) throw new Error('Choose a valid date in YYYY-MM-DD format.');
  if (e.type !== 'income' && e.type !== 'expense') throw new Error('Entry type must be income or expense.');
  for (const n of [e.amount, e.fees, e.tips]) if (!Number.isSafeInteger(n) || n < 0 || n > 999999999) throw new Error('Amounts must be less than 10 million currency units.');
  if (e.amount <= 0) throw new Error('Amount must be greater than zero.');
  if (e.fees > e.amount + e.tips) throw new Error('Platform fees cannot exceed earnings plus tips.');
  if (!payments.includes(e.payment as typeof payments[number])) throw new Error('Choose a supported payment method.');
  if (e.note.length > 1000) throw new Error('Notes must be 1,000 characters or fewer.');
  if (e.type === 'income' && !platforms.includes(e.platform as typeof platforms[number])) throw new Error('Choose a supported platform.');
  if (e.type === 'expense' && (!categories.includes(e.category as typeof categories[number]) || e.fees !== 0 || e.tips !== 0)) throw new Error('Choose an expense category. Expenses cannot include platform fees or tips.');
}
export function validateShift(s: Shift): void {
  if (!s || typeof s !== 'object' || [s.id, s.date, s.platform, s.note].some(value => typeof value !== 'string')) throw new Error('Invalid shift fields.');
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(s.id)) throw new Error('Invalid shift ID.');
  if (!s.id || !validDate(s.date)) throw new Error('Choose a valid date.');
  if (!platforms.includes(s.platform as typeof platforms[number])) throw new Error('Choose a platform.');
  if (!Number.isInteger(s.minutes) || s.minutes < 1 || s.minutes > 1440) throw new Error('Shift length must be between 1 minute and 24 hours.');
  if (!Number.isFinite(s.distance) || s.distance < 0 || s.distance > 5000) throw new Error('Enter a distance between 0 and 5,000.');
  if (!Number.isInteger(s.trips) || s.trips < 0 || s.trips > 1000) throw new Error('Enter a whole number of trips between 0 and 1,000.');
  if (s.note.length > 1000) throw new Error('Notes must be 1,000 characters or fewer.');
}
export function validateLedger(value: unknown): Ledger {
  if (!value || typeof value !== 'object') throw new Error('This backup is not a valid ledger.');
  const l = value as Ledger;
  if (l.version !== 1 || !l.settings || !Array.isArray(l.entries) || !Array.isArray(l.shifts)) throw new Error('Unsupported backup format.');
  const s = l.settings;
  if (s.appearance !== undefined && !['system', 'light', 'dark'].includes(s.appearance)) throw new Error('Invalid appearance preference in backup.');
  if (!currencies.includes(s.currency) || !['km', 'mi'].includes(s.unit) || typeof s.name !== 'string' || s.name.length > 60 || typeof s.vehicle !== 'string' || s.vehicle.length > 120 || typeof s.onboarded !== 'boolean' || !Number.isSafeInteger(s.weeklyGoal) || s.weeklyGoal < 0 || s.weeklyGoal > 999999999999 || !Number.isFinite(s.reserveRate) || s.reserveRate < 0 || s.reserveRate > 100) throw new Error('Invalid settings in backup.');
  if (l.entries.length > 50000 || l.shifts.length > 50000) throw new Error('A workspace supports up to 50,000 records and 50,000 shifts.');
  l.entries.forEach(validateEntry); l.shifts.forEach(validateShift);
  if (new Set(l.entries.map(e => e.id)).size !== l.entries.length || new Set(l.shifts.map(e => e.id)).size !== l.shifts.length) throw new Error('Backup contains duplicate IDs.');
  if (l.activeShift !== null && (!l.activeShift || typeof l.activeShift.startedAt !== 'string' || Number.isNaN(Date.parse(l.activeShift.startedAt)) || !platforms.includes(l.activeShift.platform as typeof platforms[number]))) throw new Error('Invalid active shift.');
  const fills = l.fuelFills ?? [];
  if (!Array.isArray(fills) || fills.length > 50000) throw new Error('Invalid fuel records.');
  let previous: FuelFill | undefined;
  for (const f of fills) {
    if (!f || typeof f.id !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(f.id) || !validDate(f.date) || typeof f.full !== 'boolean' || !payments.includes(f.payment as typeof payments[number]) || !Number.isFinite(f.odometerKm) || f.odometerKm < 0 || f.odometerKm > 10000000 || !Number.isFinite(f.litres) || f.litres <= 0 || f.litres > 1000 || !Number.isSafeInteger(f.cost) || f.cost <= 0 || f.cost > 999999999 || !Number.isFinite(f.personalKm) || f.personalKm < 0) throw new Error('Invalid fuel fill.');
    if (!previous && (!f.full || f.personalKm !== 0)) throw new Error('Start with a full tank and zero personal distance.');
    if (previous && (f.date < previous.date || f.odometerKm <= previous.odometerKm || f.personalKm > f.odometerKm - previous.odometerKm + 1e-7)) throw new Error('Fuel readings must increase in date and distance; personal distance cannot exceed distance driven.');
    previous = f;
  }
  const fillById = new Map(fills.map(f => [f.id, f]));
  if (fillById.size !== fills.length) throw new Error('Duplicate fuel fills.');
  const fullFills = fills.filter(f => f.full);
  const tankEnd = new Map(fullFills.map((f, i) => [f.id, fullFills[i + 1]?.date]));
  const expenseCounts = new Map<string, number>();
  for (const e of l.entries) {
    if (e.tankId !== undefined) {
      const tank = fillById.get(e.tankId);
      if (!tank?.full) throw new Error('Record refers to a missing tank.');
      const end = tankEnd.get(e.tankId);
      if (e.date < tank.date || (end && e.date > end)) throw new Error('Record date is outside this tank’s dates. Choose the matching tank or Unassigned.');
    }
    if (e.fuelFillId !== undefined) {
      const f = fillById.get(e.fuelFillId);
      if (!f || e.type !== 'expense' || e.category !== 'Fuel' || e.amount !== f.cost || e.date !== f.date || e.payment !== f.payment) throw new Error('Fuel expense does not match its refill.');
      expenseCounts.set(f.id, (expenseCounts.get(f.id) ?? 0) + 1);
    }
  }
  for (const f of fills) if (expenseCounts.get(f.id) !== 1) throw new Error('Each refill needs one matching fuel expense.');
  // A conservative character cap keeps exported UTF-8 backups below the 20 MB picker limit.
  if (JSON.stringify(l).length > 6000000) throw new Error('Workspace is too large. Archive older records before adding more.');
  return l;
}
export function summarize(ledger: Ledger, period: Period, now = new Date()) {
  const entries = ledger.entries.filter(e => inPeriod(e.date, period, now));
  const shifts = ledger.shifts.filter(s => inPeriod(s.date, period, now));
  const gross = entries.filter(e => e.type === 'income').reduce((t, e) => t + e.amount + e.tips, 0);
  const fees = entries.reduce((t, e) => t + e.fees, 0);
  const expenses = entries.filter(e => e.type === 'expense').reduce((t, e) => t + e.amount, 0);
  const profit = gross - fees - expenses;
  const reserve = Math.round(Math.max(0, profit) * ledger.settings.reserveRate / 100);
  const minutes = shifts.reduce((t, s) => t + s.minutes, 0);
  const distance = shifts.reduce((t, s) => t + s.distance, 0);
  const trips = shifts.reduce((t, s) => t + s.trips, 0);
  return { entries, shifts, gross, fees, expenses, profit, reserve, available: profit - reserve, minutes, distance, trips, hourly: minutes > 0 ? Math.round(profit / (minutes / 60)) : null, perDistance: distance > 0 ? Math.round(profit / distance) : null };
}
export function weeklyBars(ledger: Ledger, now = new Date()) {
  const start = new Date(`${periodStart('week', now)}T12:00:00`);
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(start); d.setDate(d.getDate() + i);
    const date = dateKey(d);
    const entries = ledger.entries.filter(e => e.date === date);
    return { date, label: ['M', 'T', 'W', 'T', 'F', 'S', 'S'][i], gross: entries.filter(e => e.type === 'income').reduce((t, e) => t + e.amount + e.tips, 0), profit: entries.reduce((t, e) => t + netEntry(e), 0) };
  });
}
export function demoLedger(now = new Date()): Ledger {
  const l = emptyLedger();
  l.settings = { ...l.settings, name: 'Alex', vehicle: 'Toyota Prius · My vehicle', reserveRate: 10, onboarded: true };
  const amounts = [6200, 8400, 7300, 9200, 6800, 11200, 7800];
  const start = new Date(`${periodStart('week', now)}T12:00:00`);
  const previousAmounts = [5800, 7600, 6500, 8200, 6700, 9900, 7300];
  for (let i = 0; i < 7; i++) {
    const d = new Date(start); d.setDate(d.getDate() - 7 + i);
    const date = dateKey(d);
    l.entries.push({ id: `demo-previous-income-${i}`, type: 'income', date, platform: i % 2 ? 'Bolt' : 'Uber', category: '', amount: previousAmounts[i] * 100, fees: previousAmounts[i] * 20, tips: 20000, payment: i % 2 ? 'Cash' : 'Mobile money', note: i % 2 ? 'Evening rides' : 'Morning & airport rides' });
    l.entries.push({ id: `demo-previous-fuel-${i}`, type: 'expense', date, platform: '', category: 'Fuel', amount: (1250 + i * 80) * 100, fees: 0, tips: 0, payment: 'Mobile money', note: 'Fuel refill' });
    l.shifts.push({ id: `demo-previous-shift-${i}`, date, platform: i % 2 ? 'Bolt' : 'Uber', minutes: 390 + i * 15, distance: 135 + i * 12, trips: 15 + i * 2, note: '' });
  }
  for (let i = 0; i < 7; i++) {
    const d = new Date(start); d.setDate(d.getDate() + i); if (dateKey(d) > dateKey(now)) break;
    const date = dateKey(d);
    l.entries.push({ id: `demo-income-${i}`, type: 'income', date, platform: i % 2 ? 'Bolt' : 'Uber', category: '', amount: amounts[i] * 100, fees: amounts[i] * 20, tips: 25000, payment: i % 2 ? 'Cash' : 'Mobile money', note: i % 2 ? 'Evening rides' : 'Morning & airport rides' });
    l.entries.push({ id: `demo-fuel-${i}`, type: 'expense', date, platform: '', category: 'Fuel', amount: (1200 + i * 90) * 100, fees: 0, tips: 0, payment: 'Mobile money', note: 'Fuel refill' });
    l.shifts.push({ id: `demo-shift-${i}`, date, platform: i % 2 ? 'Bolt' : 'Uber', minutes: 390 + i * 15, distance: 135 + i * 12, trips: 15 + i * 2, note: '' });
  }
  const date = dateKey(now);
  l.entries.push({ id: 'demo-wash', type: 'expense', date, platform: '', category: 'Maintenance', amount: 50000, fees: 0, tips: 0, payment: 'Cash', note: 'Car wash' });
  return l;
}
