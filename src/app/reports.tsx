import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { Period, money, platforms, summarize } from '../domain';
import { periodInsights } from '../insights';
import { useLedger } from '../store';
import { exportCSV } from '../csv';
import { saveFile } from '../files';
import { Button, Card, Choices, Empty, Icon, Screen, useTheme } from '../ui';
import { PeriodPicker } from '../components';
import { FuelPanel } from '../fuel-panel';

export default function ReportsScreen() {
  const { colors, ui } = useTheme();
  const { ledger, notify } = useLedger();
  const [period, setPeriod] = useState<Period>('month');
  const [section, setSection] = useState('Financial overview');
  const [error, setError] = useState('');
  const now = new Date();
  const s = summarize(ledger, period, now);
  const insights = periodInsights(ledger, period, now);
  const m = (amount: number) => money(amount, ledger.settings.currency);
  const breakdown = platforms.map(platform => {
    const entries = s.entries.filter(entry => entry.type === 'income' && entry.platform === platform);
    return { platform, gross: entries.reduce((sum, entry) => sum + entry.amount + entry.tips, 0), fees: entries.reduce((sum, entry) => sum + entry.fees, 0) };
  }).filter(platform => platform.gross > 0).sort((a, b) => (b.gross - b.fees) - (a.gross - a.fees));

  async function exportReport() {
    setError('');
    try {
      await saveFile('shiftledger-report.csv', exportCSV(s.entries, ledger.settings.currency), 'text/csv');
      notify('Report records exported.');
    } catch (error) { setError(error instanceof Error ? error.message : 'Export failed.'); }
  }

  return <Screen title="Your driving, in focus" subtitle="Find your strongest days, understand your costs, and see what stays with you." action={<Button compact secondary onPress={exportReport} icon="download-outline">Export records</Button>}>
    {error ? <Text style={ui.error}>{error}</Text> : null}
    <Choices values={['Financial overview', 'Fuel & tanks']} value={section} onChange={setSection} />
    {section === 'Fuel & tanks' ? <FuelPanel /> : <>
    <PeriodPicker value={period} onChange={setPeriod} />
    <View style={ui.wrap}>
      <Card style={{ flex: 1, minWidth: 250, gap: 10 }}>
        <View style={ui.between}><Text style={ui.label}>BEST RECORDED DAY</Text><Icon name="sunny-outline" /></View>
        <Text style={{ color: colors.ink, fontSize: 24, fontWeight: '700', letterSpacing: -0.6 }}>{insights.bestDay ? new Date(`${insights.bestDay.date}T12:00:00`).toLocaleDateString('en', { weekday: 'short', month: 'short', day: 'numeric', ...(period === 'all' ? { year: 'numeric' } : {}) }) : 'Your next shift awaits'}</Text>
        <Text style={ui.subtitle}>{insights.bestDay ? `${m(insights.bestDay.profit)} operating profit · highest across ${insights.recordedDays} recorded ${insights.recordedDays === 1 ? 'day' : 'days'}.` : 'Add earnings and costs to discover your strongest day.'}</Text>
      </Card>
      <Card style={{ flex: 1, minWidth: 250, gap: 10 }}>
        <View style={ui.between}><Text style={ui.label}>LARGEST BUSINESS COST</Text><Icon name="pie-chart-outline" color={colors.amber} /></View>
        <Text style={{ color: colors.ink, fontSize: 24, fontWeight: '700', letterSpacing: -0.6 }}>{insights.topCost?.label ?? 'A clear view of your costs'}</Text>
        <Text style={ui.subtitle}>{insights.topCost ? `${m(insights.topCost.amount)} · ${(insights.topCost.share * 100).toFixed(0)}% of recorded costs, including platform fees.` : 'Record expenses or platform fees to see where your money goes.'}</Text>
      </Card>
    </View>
    <View style={ui.wrap}>
      <Card style={{ flex: 1.2, minWidth: 270 }}>
        <View style={ui.between}><Text style={ui.section}>From fares to take-home</Text><Icon name="wallet-outline" /></View>
        {[
          { label: 'Gross fares + tips', value: s.gross },
          { label: 'Platform fees', value: -s.fees },
          { label: 'Operating expenses', value: -s.expenses },
        ].map(row => <View key={row.label} style={[ui.between, { flexWrap: 'wrap' }]}><Text style={ui.text}>{row.label}</Text><Text style={ui.text}>{m(row.value)}</Text></View>)}
        <View style={ui.divider} />
        <View style={[ui.between, { flexWrap: 'wrap' }]}><Text style={{ color: colors.ink, fontWeight: '700', fontSize: 17 }}>Operating profit</Text><Text style={{ color: s.profit >= 0 ? colors.green : colors.red, fontSize: 23, fontWeight: '700' }}>{m(s.profit)}</Text></View>
        <View style={[ui.between, { flexWrap: 'wrap' }]}><Text style={ui.subtitle}>Your reserve ({ledger.settings.reserveRate}%)</Text><Text style={ui.text}>{m(-s.reserve)}</Text></View>
        <View style={[ui.between, { flexWrap: 'wrap', padding: 16, borderRadius: 12, backgroundColor: colors.mint }]}><Text style={{ color: colors.green, fontWeight: '700' }}>After your reserve</Text><Text style={{ color: s.available >= 0 ? colors.green : colors.red, fontWeight: '700', fontSize: 20 }}>{m(s.available)}</Text></View>
        <Text style={ui.small}>The reserve is a savings estimate you choose, not a calculation of tax owed. Profit reflects only the costs recorded here.</Text>
      </Card>
      <Card style={{ flex: 1, minWidth: 250 }}>
        <View style={ui.between}><Text style={ui.section}>The value of your time</Text><Icon name="time-outline" /></View>
        {[
          { label: 'Profit per working hour', value: s.hourly === null ? 'Log a shift to calculate' : m(s.hourly) },
          { label: `Profit per ${ledger.settings.unit}`, value: s.perDistance === null ? 'Log distance to calculate' : m(s.perDistance) },
          { label: 'Profit margin', value: s.gross ? `${(s.profit / s.gross * 100).toFixed(1)}%` : '—' },
          { label: 'Total working time', value: `${(s.minutes / 60).toFixed(1)} hours` },
          { label: 'Completed trips', value: String(s.trips) },
        ].map(row => <View key={row.label} style={{ gap: 5, paddingVertical: 5 }}><Text style={ui.label}>{row.label}</Text><Text style={{ color: colors.ink, fontWeight: '600', fontSize: 20 }}>{row.value}</Text></View>)}
        <Text style={ui.small}>Rates use all recorded income and costs for this period and completed shifts only.</Text>
      </Card>
    </View>
    <View style={ui.wrap}>
      <Card style={{ flex: 1, minWidth: 260 }}>
        <View style={ui.between}><Text style={ui.section}>Where your money goes</Text><Icon name="receipt-outline" /></View>
        <Text style={ui.small}>Operating expenses and platform fees in one view.</Text>
        {insights.costs.length ? insights.costs.map(cost => <View key={cost.label} style={{ gap: 8 }}>
          <View style={[ui.between, { flexWrap: 'wrap' }]}><Text style={ui.text}>{cost.label}</Text><Text style={{ color: colors.ink, fontWeight: '600' }}>{m(cost.amount)}</Text></View>
          <View style={{ height: 7, borderRadius: 5, backgroundColor: colors.border, overflow: 'hidden' }}><View style={{ width: `${cost.share * 100}%`, height: 7, borderRadius: 5, backgroundColor: cost.label === 'Platform fees' ? colors.amber : colors.green }} /></View>
          <Text style={ui.small}>{Math.round(cost.share * 100)}% of recorded business costs</Text>
        </View>) : <Empty title="No costs recorded" detail="Your cost breakdown will appear here." />}
        {insights.costs.length > 0 && <><View style={ui.divider} /><View style={[ui.between, { flexWrap: 'wrap' }]}><Text style={ui.label}>TOTAL BUSINESS COSTS</Text><Text style={{ color: colors.ink, fontWeight: '700', fontSize: 19 }}>{m(insights.totalCosts)}</Text></View></>}
      </Card>
      <Card style={{ flex: 1, minWidth: 260 }}>
        <View style={ui.between}><Text style={ui.section}>Your payouts</Text><Icon name="swap-horizontal-outline" /></View>
        <Text style={ui.small}>Fares + tips after platform fees, before operating costs.</Text>
        {breakdown.length ? <>
          <Text style={ui.label}>BY PLATFORM</Text>
          {breakdown.map(platform => <View key={platform.platform} style={{ gap: 5 }}><View style={[ui.between, { flexWrap: 'wrap' }]}><Text style={{ color: colors.ink, fontWeight: '600', fontSize: 16 }}>{platform.platform}</Text><Text style={{ color: colors.green, fontWeight: '700', fontSize: 18 }}>{m(platform.gross - platform.fees)}</Text></View><Text style={ui.small}>Gross {m(platform.gross)} · Fees {m(platform.fees)}</Text></View>)}
          <View style={ui.divider} />
          <Text style={ui.label}>BY PAYMENT METHOD</Text>
          {insights.paymentMix.map(payment => <View key={payment.payment} style={{ gap: 7 }}>
            <View style={[ui.between, { flexWrap: 'wrap' }]}><Text style={ui.text}>{payment.payment}</Text><Text style={{ color: colors.ink, fontWeight: '600' }}>{m(payment.payout)}</Text></View>
            <View style={{ height: 5, borderRadius: 5, backgroundColor: colors.border, overflow: 'hidden' }}><View style={{ width: `${payment.share * 100}%`, height: 5, borderRadius: 5, backgroundColor: colors.green }} /></View>
          </View>)}
          <Text style={ui.small}>Uses the payment method saved on each earnings record. These are recorded payouts, not live account balances.</Text>
        </> : <Empty title="No earnings yet" detail="Record rides to compare platforms and payment methods." />}
      </Card>
    </View>
    </>}
  </Screen>;
}
