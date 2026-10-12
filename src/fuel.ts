import { Entry, FuelFill, Ledger } from './domain';

export function currentTank(ledger: Ledger, date: string): string | undefined {
  return [...(ledger.fuelFills ?? [])].reverse().find(f => f.full && f.date <= date)?.id;
}
export function fillExpense(fill: FuelFill): Entry {
  return { id: `fuel-${fill.id}`, type: 'expense', date: fill.date, platform: '', category: 'Fuel', amount: fill.cost, fees: 0, tips: 0, payment: fill.payment, note: `${fill.litres} L · ${fill.full ? 'Full tank' : 'Partial refill'}`, fuelFillId: fill.id };
}
export function tankReports(ledger: Ledger) {
  const fills = ledger.fuelFills ?? [];
  return fills.filter(f => f.full).map(start => {
    const startIndex = fills.indexOf(start);
    const endIndex = fills.findIndex((f, i) => i > startIndex && f.full);
    const refill = fills.slice(startIndex + 1, endIndex < 0 ? undefined : endIndex + 1);
    const end = endIndex < 0 ? undefined : fills[endIndex];
    const distance = end ? end.odometerKm - start.odometerKm : null;
    const personal = refill.reduce((sum, f) => sum + f.personalKm, 0);
    const business = distance === null ? null : distance - personal;
    const litres = refill.reduce((sum, f) => sum + f.litres, 0);
    const fuelCost = refill.reduce((sum, f) => sum + f.cost, 0);
    const businessFuel = distance && business !== null ? Math.round(fuelCost * business / distance) : null;
    const entries = ledger.entries.filter(e => e.tankId === start.id && !e.fuelFillId);
    const gross = entries.filter(e => e.type === 'income').reduce((sum, e) => sum + e.amount + e.tips, 0);
    const fees = entries.reduce((sum, e) => sum + e.fees, 0);
    const other = entries.filter(e => e.type === 'expense').reduce((sum, e) => sum + e.amount, 0);
    const profit = businessFuel === null ? null : gross - fees - other - businessFuel;
    return { start, end, distance, personal, business, litres, fuelCost, businessFuel, gross, fees, other, profit, records: entries.length, efficiency: distance !== null && litres > 0 ? distance / litres : null, perKm: business && profit !== null ? Math.round(profit / business) : null };
  }).reverse();
}
