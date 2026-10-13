import { Entry, Ledger, Period, categories, dateKey, inPeriod, netEntry, payments, periodStart } from './domain';

function totals(entries: Entry[]) {
  let gross = 0;
  let fees = 0;
  let expenses = 0;
  for (const entry of entries) {
    if (entry.type === 'income') {
      gross += entry.amount + entry.tips;
      fees += entry.fees;
    } else expenses += entry.amount;
  }
  return { gross, fees, expenses, profit: gross - fees - expenses, recordCount: entries.length };
}

function shiftDate(date: string, days: number) {
  const result = new Date(`${date}T12:00:00`);
  result.setDate(result.getDate() + days);
  return dateKey(result);
}

/** Compare Monday through today with the same calendar weekdays last week. */
export function compareWeeks(ledger: Ledger, now = new Date()) {
  const start = periodStart('week', now);
  const end = dateKey(now);
  const previousStart = shiftDate(start, -7);
  const previousEnd = shiftDate(end, -7);
  const current = totals(ledger.entries.filter(entry => entry.date >= start && entry.date <= end));
  const previous = totals(ledger.entries.filter(entry => entry.date >= previousStart && entry.date <= previousEnd));
  const hasComparison = current.recordCount > 0 && previous.recordCount > 0;
  const change = current.profit - previous.profit;
  return {
    current, previous, start, end, previousStart, previousEnd, hasComparison, change,
    // A zero or loss-making base does not have a useful percentage comparison.
    changePercent: hasComparison && previous.profit > 0 ? change / previous.profit * 100 : null,
    elapsedDays: (now.getDay() + 6) % 7 + 1,
  };
}

/** Goal arithmetic, not a forecast. Today remains an available earning day. */
export function weeklyPace(ledger: Ledger, now = new Date()) {
  const week = totals(ledger.entries.filter(entry => inPeriod(entry.date, 'week', now)));
  const goal = ledger.settings.weeklyGoal;
  const hasGoal = goal > 0;
  const daysRemaining = 7 - ((now.getDay() + 6) % 7);
  const remaining = hasGoal ? Math.max(0, goal - week.profit) : 0;
  return {
    ...week, goal, hasGoal, daysRemaining, remaining,
    reached: hasGoal && week.profit >= goal,
    progress: hasGoal ? Math.min(1, Math.max(0, week.profit / goal)) : 0,
    // Round up to one minor unit so the displayed daily amount covers the gap.
    neededPerDay: hasGoal ? Math.ceil(remaining / daysRemaining) : null,
  };
}

export function periodInsights(ledger: Ledger, period: Period, now = new Date()) {
  const entries = ledger.entries.filter(entry => inPeriod(entry.date, period, now));
  const summary = totals(entries);
  const days = new Map<string, number>();
  for (const entry of entries) days.set(entry.date, (days.get(entry.date) ?? 0) + netEntry(entry));
  // Latest day wins a tie; unrecorded dates never masquerade as zero-profit days.
  const bestDay = [...days].map(([date, profit]) => ({ date, profit }))
    .sort((a, b) => b.profit - a.profit || b.date.localeCompare(a.date))[0] ?? null;
  const costs = [
    { label: 'Platform fees', amount: summary.fees },
    ...categories.map(category => ({
      label: category,
      amount: entries.filter(entry => entry.type === 'expense' && entry.category === category).reduce((sum, entry) => sum + entry.amount, 0),
    })),
  ].filter(cost => cost.amount > 0).sort((a, b) => b.amount - a.amount || a.label.localeCompare(b.label));
  const totalCosts = summary.fees + summary.expenses;
  const costsWithShares = costs.map(cost => ({ ...cost, share: totalCosts > 0 ? cost.amount / totalCosts : 0 }));
  const paymentMix = payments.map(payment => {
    const income = entries.filter(entry => entry.type === 'income' && entry.payment === payment);
    return { payment, payout: income.reduce((sum, entry) => sum + netEntry(entry), 0), recordCount: income.length };
  }).filter(payment => payment.recordCount > 0).sort((a, b) => b.payout - a.payout || a.payment.localeCompare(b.payment));
  const totalPayout = summary.gross - summary.fees;
  return {
    recordCount: entries.length,
    incomeCount: entries.filter(entry => entry.type === 'income').length,
    expenseCount: entries.filter(entry => entry.type === 'expense').length,
    firstDate: entries.reduce<string | null>((first, entry) => first === null || entry.date < first ? entry.date : first, null),
    averageDailyProfit: days.size ? Math.round(summary.profit / days.size) : null,
    bestDay, recordedDays: days.size, costs: costsWithShares, topCost: costsWithShares[0] ?? null, totalCosts,
    paymentMix: paymentMix.map(payment => ({ ...payment, share: totalPayout > 0 ? payment.payout / totalPayout : 0 })),
    totalPayout,
  };
}
