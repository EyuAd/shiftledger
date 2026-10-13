import React from 'react';
import { Text, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { dateKey, money, periodStart, summarize } from '../domain';
import { useLedger } from '../store';
import { Button, Card, Icon, Screen, useTheme } from '../ui';
import { RecordList, WeekChart } from '../components';
import { WeeklyPaceCard, WeekComparisonCard } from '../insight-cards';
import { useCurrentDate } from '../use-current-date';

export default function Overview() {
  const { colors, ui } = useTheme();
  const { ledger, setEditor } = useLedger();
  const { width, fontScale } = useWindowDimensions();
  const now = useCurrentDate();
  const s = summarize(ledger, 'week', now);
  const today = dateKey(now);
  const daily = summarize({ ...ledger, entries: ledger.entries.filter(e => e.date === today), shifts: ledger.shifts.filter(shift => shift.date === today) }, 'week', now);
  const m = (n: number) => money(n, ledger.settings.currency);
  const compact = width < 600;
  const columns = width >= 1100;
  const stackStats = width < 350 || fontScale > 1.3;
  const firstRecord = ledger.entries.length === 0;
  const elapsed = ledger.activeShift ? Math.max(0, Math.floor((now.getTime() - Date.parse(ledger.activeShift.startedAt)) / 60000)) : 0;
  const shortDate = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString('en', { month: 'short', day: 'numeric' });
  const stats = [
    { title: 'Gross earnings', value: m(s.gross), note: 'Fares + tips, before fees', icon: 'wallet-outline' as const, tint: colors.mint },
    { title: 'Business costs', value: m(s.expenses + s.fees), note: `${m(s.fees)} in platform fees`, icon: 'receipt-outline' as const, tint: colors.amberBg },
    { title: 'Profit per hour', value: s.hourly === null || !s.entries.length ? '—' : m(s.hourly), note: !s.entries.length ? 'Add earnings and costs' : !s.minutes ? 'Save a shift to calculate' : `${(s.minutes / 60).toFixed(1)} working hours logged`, icon: 'time-outline' as const, tint: colors.blueBg },
    { title: 'Distance driven', value: `${s.distance.toFixed(1)} ${ledger.settings.unit}`, note: `${s.trips} completed ${s.trips === 1 ? 'trip' : 'trips'} logged`, icon: 'navigate-outline' as const, tint: colors.purpleBg },
  ];

  return <Screen title={`Let's go, ${ledger.settings.name.trim().split(/\s+/)[0] || 'driver'}`} subtitle="Your work. Your numbers. Your progress." action={
    <View style={[ui.row, { gap: 8, flexWrap: 'wrap' }]}>
      <Icon name="calendar-outline" color={colors.muted} size={16} />
      <Text style={ui.small}>{now.toLocaleDateString('en', { weekday: 'short', month: 'short', day: 'numeric' })}</Text>
      <View style={ui.badge}><Text style={{ fontSize: 11, fontWeight: '700', color: colors.green }}>{ledger.settings.currency}</Text></View>
    </View>
  }>
    {ledger.activeShift && <Card style={{ padding: 16, backgroundColor: colors.mint }}>
      <View style={[ui.between, { flexWrap: 'wrap' }]}>
        <View style={[ui.row, { flex: 1, minWidth: 180 }]}><Icon name="radio-button-on" /><View style={{ flex: 1, gap: 3 }}>
          <Text style={{ fontWeight: '700', color: colors.ink }}>{ledger.activeShift.platform} shift in progress</Text>
          <Text style={ui.small}>{Math.floor(elapsed / 60)}h {elapsed % 60}m elapsed · Finish to add it to your totals</Text>
        </View></View>
        <Button compact secondary onPress={() => router.push('/shifts')}>View shift</Button>
      </View>
    </Card>}

    <View style={{ flexDirection: columns ? 'row' : 'column', gap: 18 }}>
      <Card style={{ flex: columns ? 1 : undefined, backgroundColor: colors.navy, padding: compact ? 22 : 27, gap: 21 }}>
        <View style={[ui.between, { flexWrap: 'wrap' }]}>
          <View style={[ui.row, { gap: 8 }]}><View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: s.profit < 0 ? '#FFAAA4' : '#7BE0BB' }} /><Text style={{ color: '#D2E0E8', fontSize: 11, fontWeight: '700', letterSpacing: 1.2 }}>OPERATING PROFIT</Text></View>
          <Text style={{ color: '#BCD0DB', fontSize: 12 }}>This week</Text>
        </View>
        <View style={{ gap: 7 }}>
          <Text accessibilityLabel={`This week's operating profit: ${m(s.profit)}`} adjustsFontSizeToFit numberOfLines={1} style={{ color: s.profit < 0 ? '#FFAAA4' : '#FFFFFF', fontSize: compact ? 37 : 48, fontWeight: '700', letterSpacing: -1.2, fontVariant: ['tabular-nums'] }}>{m(s.profit)}</Text>
          <Text style={{ color: '#BCD0DB', fontSize: 12, lineHeight: 19 }}>{shortDate(periodStart('week', now))}–{shortDate(today)} · {s.profit < 0 ? 'Recorded costs exceed earnings' : 'After fees and recorded business costs'}</Text>
        </View>
        <View style={{ height: 1, backgroundColor: '#345060' }} />
        <View style={[ui.wrap, { gap: 18 }]}>
          <View style={{ flexGrow: 1, gap: 6 }}><Text style={{ color: '#BCD0DB', fontSize: 12 }}>Your reserve · {ledger.settings.reserveRate}%</Text><Text style={{ color: '#FFFFFF', fontWeight: '600', fontSize: 18, fontVariant: ['tabular-nums'] }}>{m(s.reserve)}</Text></View>
          <View style={{ flexGrow: 1, gap: 6 }}><Text style={{ color: '#BCD0DB', fontSize: 12 }}>After your reserve</Text><Text style={{ color: s.available < 0 ? '#FFAAA4' : '#7BE0BB', fontWeight: '700', fontSize: 18, fontVariant: ['tabular-nums'] }}>{m(s.available)}</Text></View>
        </View>
      </Card>
      {columns && <Card style={{ flex: 1.1, padding: 24 }}><WeekChart /></Card>}
    </View>

    <View style={[ui.wrap, { gap: 10 }]}>
      <View style={{ flex: 1, minWidth: 140 }}><Button icon="add" onPress={() => setEditor('income')}>Add earnings</Button></View>
      <View style={{ flex: 1, minWidth: 140 }}><Button secondary icon="receipt-outline" onPress={() => setEditor('expense')}>Add expense</Button></View>
      <View style={{ flex: 1, minWidth: 140 }}><Button secondary icon="play-outline" onPress={() => router.push('/shifts')}>{ledger.activeShift ? 'View shift' : 'Start driving'}</Button></View>
    </View>

    {firstRecord && <Card style={{ backgroundColor: colors.mint, gap: 12, padding: 20 }}>
      <View style={[ui.row, { alignItems: 'flex-start' }]}><Icon name="sparkles-outline" size={24} /><View style={{ flex: 1, gap: 6 }}>
        <Text accessibilityRole="header" style={ui.section}>Make your first shift count</Text>
        <Text style={ui.subtitle}>Add your earnings and costs after a ride. Save your shift time and distance to discover what each hour and {ledger.settings.unit === 'km' ? 'kilometer' : 'mile'} earns you.</Text>
      </View></View>
      <Text style={ui.small}>Your ledger starts at zero. Only the records you save appear in these totals.</Text>
    </Card>}

    <View style={{ gap: 12 }}>
      <View style={[ui.between, { flexWrap: 'wrap' }]}><Text accessibilityRole="header" style={ui.section}>Today at a glance</Text><Text style={ui.small}>Completed shifts & saved records</Text></View>
      <View style={[ui.wrap, { gap: 10 }]}>{[
        { label: 'Today’s profit', value: m(daily.profit), icon: 'trending-up-outline' as const, negative: daily.profit < 0 },
        { label: 'Distance', value: `${daily.distance.toFixed(1)} ${ledger.settings.unit}`, icon: 'navigate-outline' as const },
        { label: 'Working time', value: `${Math.floor(daily.minutes / 60)}h ${daily.minutes % 60}m`, icon: 'time-outline' as const },
      ].map(item => <Card key={item.label} style={{ flexGrow: 1, flexBasis: stackStats ? '100%' : compact ? '45%' : '30%', padding: 17, gap: 9 }}>
        <View style={[ui.row, { gap: 7 }]}><Icon name={item.icon} color={item.negative ? colors.red : colors.green} size={16} /><Text style={[ui.small, { flexShrink: 1 }]}>{item.label}</Text></View>
        <Text style={{ color: item.negative ? colors.red : colors.ink, fontSize: compact ? 20 : 23, fontWeight: '700', fontVariant: ['tabular-nums'], letterSpacing: -0.4 }}>{item.value}</Text>
      </Card>)}</View>
    </View>

    {!columns && <Card style={{ padding: compact ? 18 : 24 }}><WeekChart /></Card>}

    <View style={{ gap: 12 }}>
      <Text accessibilityRole="header" style={ui.section}>This week in numbers</Text>
      <View style={[ui.wrap, { gap: 12 }]}>{stats.map(stat => <Card key={stat.title} style={{ flexGrow: 1, flexBasis: stackStats ? '100%' : compact ? '46%' : '22%', padding: compact ? 16 : 20, gap: 12 }}>
        <View style={{ width: 35, height: 35, borderRadius: 11, backgroundColor: stat.tint, alignItems: 'center', justifyContent: 'center' }}><Icon name={stat.icon} size={18} color={colors.ink} /></View>
        <View style={{ gap: 7 }}><Text style={[ui.label, { letterSpacing: 0 }]}>{stat.title}</Text><Text style={{ color: colors.ink, fontSize: compact ? 21 : 24, fontWeight: '700', letterSpacing: -0.5, fontVariant: ['tabular-nums'] }}>{stat.value}</Text></View>
        <Text style={ui.small}>{stat.note}</Text>
      </Card>)}</View>
    </View>

    <View style={{ flexDirection: columns ? 'row' : 'column', gap: 18 }}>
      <View style={{ flex: columns ? 1 : undefined, gap: 18 }}><WeeklyPaceCard now={now} /><WeekComparisonCard now={now} /></View>
      <Card style={{ flex: columns ? 1.35 : undefined, padding: compact ? 18 : 22, alignSelf: columns ? 'flex-start' : undefined }}>
        <View style={[ui.between, { flexWrap: 'wrap' }]}><View style={{ gap: 4, flex: 1, minWidth: 150 }}><Text accessibilityRole="header" style={ui.section}>Recent activity</Text><Text style={ui.small}>Your latest saved earnings and costs.</Text></View><Button compact secondary onPress={() => router.push('/ledger')}>View all</Button></View>
        <RecordList entries={[...ledger.entries].reverse().sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5)} />
      </Card>
    </View>
  </Screen>;
}
