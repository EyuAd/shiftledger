import React, { useEffect, useState } from 'react';
import { Text, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { dateKey, money, summarize } from '../domain';
import { useLedger } from '../store';
import { Button, Card, Icon, Screen, useTheme } from '../ui';
import { RecordList, WeekChart } from '../components';
import { WeeklyPaceCard, WeekComparisonCard } from '../insight-cards';

export default function Overview() {
  const { colors, ui } = useTheme();
  const { ledger, setEditor } = useLedger();
  const { width } = useWindowDimensions();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const timer = setInterval(() => setNow(new Date()), 60000); return () => clearInterval(timer); }, []);
  const s = summarize(ledger, 'week', now);
  const today = dateKey(now);
  const daily = summarize({ ...ledger, entries: ledger.entries.filter(e => e.date === today), shifts: ledger.shifts.filter(shift => shift.date === today) }, 'week', now);
  const m = (n: number) => money(n, ledger.settings.currency, true);
  const compact = width < 600;
  const columns = width >= 1100;
  const elapsed = ledger.activeShift ? Math.max(0, Math.floor((now.getTime() - Date.parse(ledger.activeShift.startedAt)) / 60000)) : 0;
  const stats = [
    { title: 'Gross earnings', value: m(s.gross), note: 'Fares + tips, before fees', icon: 'wallet-outline' as const, tint: colors.mint },
    { title: 'Business costs', value: m(s.expenses + s.fees), note: `${m(s.fees)} in platform fees`, icon: 'receipt-outline' as const, tint: colors.amberBg },
    { title: 'Profit per hour', value: s.hourly === null ? '—' : m(s.hourly), note: `${(s.minutes / 60).toFixed(1)} working hours logged`, icon: 'time-outline' as const, tint: colors.blueBg },
    { title: 'Distance driven', value: `${s.distance.toFixed(0)} ${ledger.settings.unit}`, note: `${s.trips} completed trips logged`, icon: 'navigate-outline' as const, tint: colors.purpleBg },
  ];
  return <Screen title={`Let's go, ${ledger.settings.name.split(' ')[0] || 'driver'}`} subtitle="Your work. Your numbers. Your progress." action={
    <View style={[ui.row, { gap: 8 }]}><Icon name="calendar-outline" color={colors.muted} size={16} /><Text style={ui.small}>{now.toLocaleDateString('en', { weekday: 'short', month: 'short', day: 'numeric' })}</Text><View style={ui.badge}><Text style={{ fontSize: 11, fontWeight: '700', color: colors.green }}>{ledger.settings.currency}</Text></View></View>
  }>
    {ledger.activeShift && <Card style={{ padding: 16, backgroundColor: colors.mint, borderColor: '#C6E6D7' }}>
      <View style={[ui.between, { flexWrap: 'wrap' }]}><View style={[ui.row, { flexShrink: 1 }]}><Icon name="radio-button-on" /><View style={{ flexShrink: 1 }}><Text style={{ fontWeight: '700', color: colors.ink }}>{ledger.activeShift.platform} shift is running</Text><Text style={ui.small}>{Math.floor(elapsed / 60)}h {elapsed % 60}m elapsed · Your timer is saved</Text></View></View><Button compact secondary onPress={() => router.push('/shifts')}>View shift</Button></View>
    </Card>}
    <View style={{ flexDirection: columns ? 'row' : 'column', gap: 18 }}>
      <Card style={{ flex: columns ? 1 : undefined, backgroundColor: colors.navy, borderColor: colors.navy, padding: compact ? 22 : 27, gap: 22 }}>
        <View style={ui.between}><View style={[ui.row, { gap: 8 }]}><View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: '#4DDEAE' }} /><Text style={{ color: '#BCD0DB', fontSize: 10, fontWeight: '600', letterSpacing: 1.4 }}>OPERATING PROFIT</Text></View><View style={{ backgroundColor: '#264656', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8 }}><Text style={{ color: '#DDE9EF', fontSize: 11 }}>This week</Text></View></View>
        <View><Text adjustsFontSizeToFit numberOfLines={1} style={{ color: '#fff', fontSize: compact ? 43 : 54, fontWeight: '700', letterSpacing: -1.8, fontVariant: ['tabular-nums'] }}>{m(s.profit)}</Text><Text style={{ color: '#BCD0DB', fontSize: 12, lineHeight: 19, marginTop: 7 }}>After platform fees and recorded business costs</Text></View>
        <View style={{ height: 1, backgroundColor: '#345060' }} />
        <View style={[ui.between, { alignItems: 'flex-start', flexWrap: 'wrap' }]}><View style={{ gap: 6 }}><Text style={{ color: '#BCD0DB', fontSize: 12 }}>Your reserve · {ledger.settings.reserveRate}%</Text><Text style={{ color: '#fff', fontWeight: '600', fontSize: 20 }}>{m(s.reserve)}</Text></View><View style={{ gap: 6 }}><Text style={{ color: '#BCD0DB', fontSize: 12 }}>After your reserve</Text><Text style={{ color: '#7BE0BB', fontWeight: '700', fontSize: 20 }}>{m(s.available)}</Text></View></View>
      </Card>
      {!compact && <Card style={{ flex: columns ? 1.1 : undefined, padding: 24 }}><WeekChart /></Card>}
    </View>
    <View style={{ gap: 12 }}><View style={ui.between}><Text style={ui.section}>Today at a glance</Text><Text style={ui.small}>Saved shifts & records</Text></View><View style={{ flexDirection: 'row', backgroundColor: colors.surface, borderRadius: 22, paddingVertical: 20 }}>{[{ label: 'Distance', value: `${daily.distance.toFixed(1)} ${ledger.settings.unit}`, icon: 'navigate-outline' as const }, { label: 'Hours', value: `${(daily.minutes / 60).toFixed(1)} h`, icon: 'time-outline' as const }, { label: 'Expenses', value: m(daily.expenses), icon: 'receipt-outline' as const }].map((item, i) => <View key={item.label} style={{ flex: 1, alignItems: 'center', gap: 8, paddingHorizontal: 8, borderLeftWidth: i ? 1 : 0, borderLeftColor: colors.border }}><Icon name={item.icon} size={18} /><Text adjustsFontSizeToFit numberOfLines={1} style={{ color: colors.ink, fontSize: 19, fontWeight: '700', fontVariant: ['tabular-nums'] }}>{item.value}</Text><Text style={ui.small}>{item.label}</Text></View>)}</View></View>
    <View style={[ui.wrap, { gap: 10 }]}><View style={{ flex: 1, minWidth: 140 }}><Button icon="add" onPress={() => setEditor('income')}>Add earnings</Button></View><View style={{ flex: 1, minWidth: 140 }}><Button secondary icon="receipt-outline" onPress={() => setEditor('expense')}>Add expense</Button></View><View style={{ flex: 1, minWidth: 140 }}><Button secondary icon="play-outline" onPress={() => router.push('/shifts')}>{ledger.activeShift ? 'View shift' : 'Start driving'}</Button></View></View>
    {compact && <Card style={{ padding: 18 }}><WeekChart /></Card>}
    <Text style={ui.section}>This week in numbers</Text>
    <View style={[ui.wrap, { gap: 12 }]}>{stats.map(stat =>
      <Card key={stat.title} style={{ flexGrow: 1, flexBasis: compact ? '46%' : '22%', padding: compact ? 15 : 20, gap: 12 }}>
        <View style={{ width: 35, height: 35, borderRadius: 11, backgroundColor: stat.tint, alignItems: 'center', justifyContent: 'center' }}><Icon name={stat.icon} size={18} color={colors.ink} /></View>
        <View style={{ gap: 7 }}><Text style={[ui.label, { fontSize: 11, letterSpacing: 0 }]}>{stat.title}</Text><Text adjustsFontSizeToFit numberOfLines={1} style={{ color: colors.ink, fontSize: compact ? 22 : 25, fontWeight: '700', letterSpacing: -0.6, fontVariant: ['tabular-nums'] }}>{stat.value}</Text></View><Text style={[ui.small, { fontSize: 11 }]}>{stat.note}</Text>
      </Card>
    )}</View>
    <View style={{ flexDirection: columns ? 'row' : 'column', gap: 18 }}>
      <View style={{ flex: columns ? 1.35 : undefined, gap: 18 }}>
        <Card style={{ padding: compact ? 18 : 22 }}>
          <View style={ui.between}><View style={{ gap: 4, flex: 1 }}><Text style={ui.section}>Recent activity</Text><Text style={ui.small}>Every ride and every cost, accounted for.</Text></View><Button compact secondary onPress={() => router.push('/ledger')}>View all</Button></View>
          <RecordList entries={[...ledger.entries].reverse().sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5)} />
        </Card>
        <WeekComparisonCard now={now} />
      </View>
      <View style={{ flex: columns ? 1 : undefined, gap: 18 }}>
        <WeeklyPaceCard now={now} />
      </View>
    </View>
  </Screen>;
}
