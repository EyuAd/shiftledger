import { Entry, FuelFill, Ledger } from './domain';

export function currentTank(ledger: Ledger, date: string): string | undefined {
  return [...(ledger.fuelFills ?? [])].reverse().find(f => f.full && f.date <= date)?.id;
}
export function fillExpense(fill: FuelFill): Entry {
  return { id: `fuel-${fill.id}`, type: 'expense', date: fill.date, platform: '', category: 'Fuel', amount: fill.cost, fees: 0, tips: 0, payment: fill.payment, note: `${fill.litres} L · ${fill.full ? 'Full tank' : 'Partial refill'}`, fuelFillId: fill.id };
}
export function tankReports(ledger: Ledger) {
  const fills = ledger.fuelFills ?? [];
  const fullIndexes = fills.flatMap((fill, index) => fill.full ? [index] : []);
  const financials = new Map<string, { gross: number; fees: number; other: number; records: number; incomeRecords: number }>();
  const unassignedDates: string[] = [];
  for (const entry of ledger.entries) {
    if (entry.fuelFillId) continue;
    if (!entry.tankId) { unassignedDates.push(entry.date); continue; }
    const sum = financials.get(entry.tankId) ?? { gross: 0, fees: 0, other: 0, records: 0, incomeRecords: 0 };
    if (entry.type === 'income') { sum.gross += entry.amount + entry.tips; sum.incomeRecords++; }
    else sum.other += entry.amount;
    sum.fees += entry.fees; sum.records++;
    financials.set(entry.tankId, sum);
  }
  unassignedDates.sort();
  function recordsBefore(date: string, includeDate: boolean) {
    let low = 0, high = unassignedDates.length;
    while (low < high) {
      const mid = Math.floor((low + high) / 2);
      if (unassignedDates[mid] < date || (includeDate && unassignedDates[mid] === date)) low = mid + 1;
      else high = mid;
    }
    return low;
  }
  return fullIndexes.map((startIndex, index) => {
    const start = fills[startIndex];
    const endIndex = fullIndexes[index + 1];
    const refill = fills.slice(startIndex + 1, endIndex === undefined ? undefined : endIndex + 1);
    const end = endIndex === undefined ? undefined : fills[endIndex];
    const distance = end ? end.odometerKm - start.odometerKm : null;
    const personal = refill.reduce((sum, f) => sum + f.personalKm, 0);
    const business = distance === null ? null : Math.max(0, Math.round((distance - personal) * 1e6) / 1e6);
    const litres = refill.reduce((sum, f) => sum + f.litres, 0);
    const fuelCost = refill.reduce((sum, f) => sum + f.cost, 0);
    const businessFuel = distance && business !== null ? Math.round(fuelCost * business / distance) : null;
    const unassignedRecords = (end ? recordsBefore(end.date, true) : unassignedDates.length) - recordsBefore(start.date, false);
    const { gross, fees, other, records, incomeRecords } = financials.get(start.id) ?? { gross: 0, fees: 0, other: 0, records: 0, incomeRecords: 0 };
    const profit = businessFuel === null ? null : gross - fees - other - businessFuel;
    return { start, end, distance, personal, business, litres, fuelCost, businessFuel, gross, fees, other, profit, records, incomeRecords, unassignedRecords, efficiency: distance !== null && litres > 0 ? distance / litres : null, perKm: business && profit !== null ? Math.round(profit / business) : null };
  }).reverse();
}
