import React, { useRef, useState } from 'react';
import { Text, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { Period, dateKey, money, periodStart, platforms, summarize } from '../domain';
import { periodInsights } from '../insights';
import { useLedger } from '../store';
import { exportCSV } from '../csv';
import { saveFile } from '../files';
import { Button, Card, Choices, Disclosure, Empty, Icon, Screen, useTheme } from '../ui';
import { PeriodPicker } from '../components';
import { FuelPanel } from '../fuel-panel';
import { useCurrentDate } from '../use-current-date';

export default function ReportsScreen() {
  const { colors, ui } = useTheme();
  const { ledger, notify, setEditor } = useLedger();
  const { width, fontScale } = useWindowDimensions();
  const [period, setPeriod] = useState<Period>('month');
  const [section, setSection] = useState('Financial overview');
  const [error, setError] = useState('');
  const [exporting, setExporting] = useState(false);
  const exportLock = useRef(false);
  const now = useCurrentDate();
  const s = summarize(ledger, period, now);
  const insights = periodInsights(ledger, period, now);
  const compact = width < 600;
  const columns = width >= 1100;
  const m = (amount: number) => money(amount, ledger.settings.currency);
  const hasRecords = s.entries.length > 0;
  const dateLabel = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString('en', { month: 'short', day: 'numeric', year: 'numeric' });
  const periodLabel = period === 'all' ? 'All time' : period === 'week' ? 'This week' : 'This month';
  const rangeLabel = period === 'all'
    ? insights.firstDate ? `${dateLabel(insights.firstDate)}–${dateLabel(dateKey(now))}` : `Through ${dateLabel(dateKey(now))}`
    : `${dateLabel(periodStart(period, now))}–${dateLabel(dateKey(now))}`;
  const breakdown = platforms.map(platform => {
    const entries = s.entries.filter(entry => entry.type === 'income' && entry.platform === platform);
    return { platform, gross: entries.reduce((sum, entry) => sum + entry.amount + entry.tips, 0), fees: entries.reduce((sum, entry) => sum + entry.fees, 0) };
  }).filter(platform => platform.gross > 0).sort((a, b) => (b.gross - b.fees) - (a.gross - a.fees));
  const metrics = [
    { label: 'Profit per working hour', value: hasRecords && s.hourly !== null ? m(s.hourly) : '—', note: !hasRecords ? 'Add financial records' : !s.minutes ? 'Save a completed shift' : 'Across completed shifts' },
    { label: `Profit per ${ledger.settings.unit}`, value: hasRecords && s.perDistance !== null ? m(s.perDistance) : '—', note: !hasRecords ? 'Add financial records' : !s.distance ? 'Log distance to calculate' : 'Across logged distance' },
    { label: 'Working time', value: `${Math.floor(s.minutes / 60)}h ${s.minutes % 60}m`, note: `${s.shifts.length} completed ${s.shifts.length === 1 ? 'shift' : 'shifts'}` },
    { label: 'Distance driven', value: `${s.distance.toFixed(1)} ${ledger.settings.unit}`, note: `${s.trips} completed ${s.trips === 1 ? 'trip' : 'trips'}` },
    { label: 'Profit margin', value: s.gross ? `${(s.profit / s.gross * 100).toFixed(1)}%` : '—', note: 'Profit as a share of gross' },
    { label: 'Profit per recorded day', value: insights.averageDailyProfit === null ? '—' : m(insights.averageDailyProfit), note: `${insights.recordedDays} ${insights.recordedDays === 1 ? 'day' : 'days'} with financial records` },
  ];

  async function exportReport() {
    if (exportLock.current || !s.entries.length) return;
    exportLock.current = true;
    setExporting(true);
    setError('');
    try {
      await saveFile(`shiftledger-${period}-${dateKey(now)}.csv`, exportCSV(s.entries, ledger.settings.currency), 'text/csv');
      notify('Report records are ready to save or share.');
    } catch (error) { setError(error instanceof Error ? error.message : 'Export failed. Please try again.'); }
    finally { exportLock.current = false; setExporting(false); }
  }

  return <Screen title="Your driving, in focus" subtitle="See what you earned, what you spent, and what stays with you." action={section === 'Financial overview' && hasRecords ? <Button compact secondary disabled={exporting} onPress={exportReport} icon="download-outline">{exporting ? 'Preparing export…' : 'Export records'}</Button> : undefined}>
    {error ? <Text accessibilityRole="alert" style={ui.error}>{error}</Text> : null}
    <Choices values={['Financial overview', 'Fuel & tanks']} value={section} onChange={value => { setSection(value); setError(''); }} />
    {section === 'Fuel & tanks' ? <FuelPanel /> : <>
      <View style={{ gap: 10 }}>
        <PeriodPicker value={period} onChange={value => { setPeriod(value); setError(''); }} />
        <Text style={ui.small}>{rangeLabel} · {ledger.settings.currency}</Text>
      </View>

      {!hasRecords ? <Card style={{ padding: compact ? 18 : 24 }}>
        <Empty title="Your next insight starts here" detail={`No earnings or expenses ${period === 'all' ? 'have been saved yet' : `are recorded ${periodLabel.toLowerCase()}`}. Add a record to see your profit and cost breakdown.`} action={<View style={[ui.wrap, { justifyContent: 'center' }]}><Button icon="add" onPress={() => setEditor('income')}>Add earnings</Button><Button secondary onPress={() => setEditor('expense')}>Add expense</Button></View>} />
        {period !== 'all' && ledger.entries.length > 0 && <Button secondary compact onPress={() => setPeriod('all')}>View all-time records</Button>}
      </Card> : <>
        <Card style={{ backgroundColor: colors.navy, padding: compact ? 22 : 27, gap: 20 }}>
          <View style={[ui.between, { flexWrap: 'wrap' }]}><Text style={{ color: '#D2E0E8', fontSize: 11, letterSpacing: 1.2, fontWeight: '700' }}>OPERATING PROFIT</Text><Text style={{ color: '#BCD0DB', fontSize: 12 }}>{periodLabel}</Text></View>
          <View style={{ gap: 7 }}>
            <Text adjustsFontSizeToFit numberOfLines={1} style={{ color: s.profit < 0 ? '#FFAAA4' : '#FFFFFF', fontSize: compact ? 36 : 46, fontWeight: '700', letterSpacing: -1, fontVariant: ['tabular-nums'] }}>{m(s.profit)}</Text>
            <Text style={{ color: '#BCD0DB', fontSize: 12, lineHeight: 19 }}>{s.profit < 0 ? 'Recorded costs exceed earnings in this period.' : 'Fares + tips, less platform fees and recorded expenses.'}</Text>
          </View>
          <View style={{ height: 1, backgroundColor: '#345060' }} />
          <View style={[ui.wrap, { gap: 18 }]}>{[
            { label: 'Gross earnings', value: m(s.gross) },
            { label: 'Business costs', value: m(insights.totalCosts) },
            { label: 'Profit margin', value: s.gross ? `${(s.profit / s.gross * 100).toFixed(1)}%` : '—' },
          ].map(item => <View key={item.label} style={{ flexGrow: 1, gap: 6 }}><Text style={{ color: '#BCD0DB', fontSize: 12 }}>{item.label}</Text><Text style={{ color: '#FFFFFF', fontSize: 18, fontWeight: '600', fontVariant: ['tabular-nums'] }}>{item.value}</Text></View>)}</View>
        </Card>

        <View style={[ui.wrap, { gap: 10 }]}>
          <View style={[ui.badge, ui.row, { gap: 6 }]}><Icon name="document-text-outline" size={14} /><Text style={{ color: colors.green, fontSize: 12 }}>{insights.recordCount} saved {insights.recordCount === 1 ? 'record' : 'records'}</Text></View>
          <View style={[ui.badge, ui.row, { gap: 6 }]}><Icon name="calendar-outline" size={14} /><Text style={{ color: colors.green, fontSize: 12 }}>{insights.recordedDays} recorded {insights.recordedDays === 1 ? 'day' : 'days'}</Text></View>
          <Text style={[ui.small, { alignSelf: 'center' }]}>Totals reflect the records you enter.</Text>
        </View>

        <View style={{ flexDirection: columns ? 'row' : 'column', gap: 18 }}>
          <Card style={{ flex: columns ? 1 : undefined, gap: 12, padding: compact ? 20 : 24 }}>
            <View style={ui.between}><Text style={[ui.label, { flexShrink: 1 }]}>BEST RECORDED DAY</Text><Icon name="sunny-outline" /></View>
            <Text style={{ color: colors.ink, fontSize: 24, fontWeight: '700', letterSpacing: -0.6 }}>{insights.bestDay && new Date(`${insights.bestDay.date}T12:00:00`).toLocaleDateString('en', { weekday: 'long', month: 'short', day: 'numeric', ...(period === 'all' ? { year: 'numeric' } : {}) })}</Text>
            <Text style={{ color: (insights.bestDay?.profit ?? 0) < 0 ? colors.red : colors.green, fontSize: 22, fontWeight: '700', fontVariant: ['tabular-nums'] }}>{m(insights.bestDay?.profit ?? 0)}</Text>
            <Text style={ui.small}>{(insights.bestDay?.profit ?? 0) < 0 ? 'Your smallest recorded daily loss in this period.' : `Highest daily operating profit across ${insights.recordedDays} recorded ${insights.recordedDays === 1 ? 'day' : 'days'}.`}</Text>
          </Card>
          <Card style={{ flex: columns ? 1 : undefined, gap: 12, padding: compact ? 20 : 24 }}>
            <View style={ui.between}><Text style={[ui.label, { flexShrink: 1 }]}>LARGEST BUSINESS COST</Text><Icon name="pie-chart-outline" color={colors.amber} /></View>
            <Text style={{ color: colors.ink, fontSize: 24, fontWeight: '700', letterSpacing: -0.6 }}>{insights.topCost?.label ?? 'No costs recorded'}</Text>
            {insights.topCost ? <><Text style={{ color: colors.amber, fontSize: 22, fontWeight: '700', fontVariant: ['tabular-nums'] }}>{m(insights.topCost.amount)}</Text><Text style={ui.small}>{Math.round(insights.topCost.share * 100)}% of recorded costs, including platform fees.</Text></> : <Text style={ui.small}>Add expenses and fees for a fuller picture of your profit.</Text>}
          </Card>
        </View>
      </>}

      {(hasRecords || s.shifts.length > 0) && <View style={{ flexDirection: columns ? 'row' : 'column', gap: 18 }}>
        {hasRecords && <Card style={{ flex: columns ? 1 : undefined, padding: compact ? 20 : 24 }}>
          <View style={ui.between}><Text accessibilityRole="header" style={ui.section}>Profit breakdown</Text><Icon name="wallet-outline" /></View>
          {[
            { label: 'Gross fares + tips', value: s.gross },
            { label: 'Platform fees', value: s.fees ? -s.fees : 0 },
            { label: 'Operating expenses', value: s.expenses ? -s.expenses : 0 },
          ].map(row => <View key={row.label} style={[ui.between, { flexWrap: 'wrap' }]}><Text style={ui.text}>{row.label}</Text><Text style={[ui.text, { fontVariant: ['tabular-nums'], fontWeight: '600' }]}>{m(row.value)}</Text></View>)}
          <View style={ui.divider} />
          <View style={[ui.between, { flexWrap: 'wrap' }]}><Text style={{ color: colors.ink, fontWeight: '700', fontSize: 16 }}>Operating profit</Text><Text style={{ color: s.profit < 0 ? colors.red : colors.green, fontSize: 22, fontWeight: '700', fontVariant: ['tabular-nums'] }}>{m(s.profit)}</Text></View>
          <View style={[ui.between, { flexWrap: 'wrap' }]}><Text style={ui.subtitle}>Your reserve ({ledger.settings.reserveRate}%)</Text><Text style={ui.text}>{m(s.reserve ? -s.reserve : 0)}</Text></View>
          <View style={{ padding: 16, borderRadius: 16, backgroundColor: s.available < 0 ? colors.errorBg : colors.mint, gap: 7 }}><Text style={{ color: s.available < 0 ? colors.red : colors.green, fontWeight: '600', fontSize: 12 }}>After your reserve</Text><Text style={{ color: s.available < 0 ? colors.red : colors.green, fontWeight: '700', fontSize: 25, fontVariant: ['tabular-nums'] }}>{m(s.available)}</Text></View>
          <Disclosure title="How these totals work">
            <Text style={ui.small}>Operating profit subtracts fees and expenses recorded in this period. Fuel purchases count on their purchase date. For consumed fuel estimates, open Fuel & tanks.</Text>
            <Text style={ui.small}>Your reserve is a savings amount you choose, not a calculation of tax owed. It is applied only to positive operating profit.</Text>
            <Text style={ui.small}>Export records downloads the financial entries in the selected period. Create a full backup in Settings to include shifts, fuel fills, and preferences.</Text>
          </Disclosure>
        </Card>}
        <Card style={{ flex: columns ? 1 : undefined, padding: compact ? 20 : 24 }}>
          <View style={ui.between}><Text accessibilityRole="header" style={ui.section}>The value of your time</Text><Icon name="time-outline" /></View>
          <View style={[ui.wrap, { columnGap: 18, rowGap: 22 }]}>{metrics.map(metric => <View key={metric.label} style={{ flexGrow: 1, flexBasis: width < 380 || fontScale > 1.3 ? '100%' : '44%', gap: 6 }}>
            <Text style={[ui.label, { letterSpacing: 0 }]}>{metric.label}</Text>
            <Text style={{ color: colors.ink, fontWeight: '700', fontSize: 21, fontVariant: ['tabular-nums'] }}>{metric.value}</Text>
            <Text style={ui.small}>{metric.note}</Text>
          </View>)}</View>
          <View style={ui.divider} />
          <Text style={ui.small}>Rates use all recorded income and costs for this period, divided by completed shift time or distance. An active shift is included after you finish it.</Text>
          {!s.shifts.length && <Button compact secondary icon="time-outline" onPress={() => router.push('/shifts')}>Log a shift</Button>}
        </Card>
      </View>}

      {hasRecords && <View style={{ flexDirection: columns ? 'row' : 'column', gap: 18 }}>
        <Card style={{ flex: columns ? 1 : undefined, padding: compact ? 20 : 24 }}>
          <View style={ui.between}><Text accessibilityRole="header" style={ui.section}>Where your money goes</Text><Icon name="receipt-outline" /></View>
          <Text style={ui.small}>Operating expenses and platform fees in one view.</Text>
          {insights.costs.length ? insights.costs.map(cost => <View key={cost.label} style={{ gap: 8, paddingVertical: 3 }}>
            <View style={[ui.between, { flexWrap: 'wrap' }]}><Text style={ui.text}>{cost.label}</Text><Text style={{ color: colors.ink, fontWeight: '600', fontVariant: ['tabular-nums'] }}>{m(cost.amount)}</Text></View>
            <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ height: 7, borderRadius: 5, backgroundColor: colors.border, overflow: 'hidden' }}><View style={{ width: `${cost.share * 100}%`, height: 7, borderRadius: 5, backgroundColor: cost.label === 'Platform fees' ? colors.amber : colors.green }} /></View>
            <Text style={ui.small}>{Math.round(cost.share * 100)}% of recorded business costs</Text>
          </View>) : <Empty title="No costs recorded" detail="Add business expenses to see what your driving really costs." action={<Button secondary compact onPress={() => setEditor('expense')}>Add expense</Button>} />}
          {insights.costs.length > 0 && <><View style={ui.divider} /><View style={[ui.between, { flexWrap: 'wrap' }]}><Text style={ui.label}>TOTAL BUSINESS COSTS</Text><Text style={{ color: colors.ink, fontWeight: '700', fontSize: 20, fontVariant: ['tabular-nums'] }}>{m(insights.totalCosts)}</Text></View></>}
        </Card>
        <Card style={{ flex: columns ? 1 : undefined, padding: compact ? 20 : 24 }}>
          <View style={ui.between}><Text accessibilityRole="header" style={ui.section}>Your payouts</Text><Icon name="swap-horizontal-outline" /></View>
          <Text style={ui.small}>Fares + tips after platform fees, before operating costs.</Text>
          {breakdown.length ? <>
            <View style={{ padding: 16, borderRadius: 16, backgroundColor: colors.mint, gap: 6 }}><Text style={{ color: colors.green, fontSize: 12, fontWeight: '600' }}>Total recorded payouts</Text><Text style={{ color: colors.green, fontSize: 25, fontWeight: '700', fontVariant: ['tabular-nums'] }}>{m(insights.totalPayout)}</Text></View>
            <Text style={ui.label}>BY PLATFORM</Text>
            {breakdown.map(platform => <View key={platform.platform} style={{ gap: 5, paddingVertical: 3 }}><View style={[ui.between, { flexWrap: 'wrap' }]}><Text style={{ color: colors.ink, fontWeight: '600', fontSize: 16 }}>{platform.platform}</Text><Text style={{ color: colors.green, fontWeight: '700', fontSize: 18, fontVariant: ['tabular-nums'] }}>{m(platform.gross - platform.fees)}</Text></View><Text style={ui.small}>Gross {m(platform.gross)} · Fees {m(platform.fees)}</Text></View>)}
            <View style={ui.divider} />
            <Text style={ui.label}>BY PAYMENT METHOD</Text>
            {insights.paymentMix.map(payment => <View key={payment.payment} style={{ gap: 7 }}>
              <View style={[ui.between, { flexWrap: 'wrap' }]}><Text style={ui.text}>{payment.payment}</Text><Text style={{ color: colors.ink, fontWeight: '600', fontVariant: ['tabular-nums'] }}>{m(payment.payout)}</Text></View>
              <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ height: 5, borderRadius: 5, backgroundColor: colors.border, overflow: 'hidden' }}><View style={{ width: `${payment.share * 100}%`, height: 5, borderRadius: 5, backgroundColor: colors.green }} /></View>
            </View>)}
            <Text style={ui.small}>Uses the payment method saved on each earnings record. Recorded payouts are not live account balances.</Text>
          </> : <Empty title="No earnings recorded" detail="Add your fares and tips to compare platforms and payment methods." action={<Button compact secondary onPress={() => setEditor('income')}>Add earnings</Button>} />}
        </Card>
      </View>}
    </>}
  </Screen>;
}
