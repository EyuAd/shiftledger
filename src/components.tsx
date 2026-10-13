import React, { useState } from 'react';
import { Pressable, Text, View, useWindowDimensions } from 'react-native';
import { randomUUID } from 'expo-crypto';
import { Entry, Period, dateKey, money, netEntry, weeklyBars } from './domain';
import { useLedger } from './store';
import { useCurrentDate } from './use-current-date';
import { Button, Choices, Empty, Icon, useTheme } from './ui';

export function PeriodPicker({ value, onChange }: { value: Period; onChange: (p: Period) => void }) {
  const display = { week: 'This week', month: 'This month', all: 'All time' };
  return <Choices values={['This week', 'This month', 'All time']} value={display[value]} onChange={s => onChange(s === 'This week' ? 'week' : s === 'This month' ? 'month' : 'all')} />;
}

export function RecordList({ entries, interactive = true, repeatable = false, emptyTitle = 'A fresh start', emptyDetail = 'Add your first earnings or expense to start seeing your business clearly.' }: { entries: Entry[]; interactive?: boolean; repeatable?: boolean; emptyTitle?: string; emptyDetail?: string }) {
  const { colors, ui } = useTheme();
  const { ledger, setEditor } = useLedger();
  const [menu, setMenu] = useState<string | null>(null);
  const [limit, setLimit] = useState(40);
  const positions = new Map(ledger.entries.map((entry, index) => [entry.id, index]));
  const sorted = [...entries].sort((a, b) => b.date.localeCompare(a.date) || (positions.get(b.id) ?? -1) - (positions.get(a.id) ?? -1));
  const totals = new Map<string, number>();
  for (const entry of entries) totals.set(entry.date, (totals.get(entry.date) ?? 0) + netEntry(entry));
  if (!entries.length) return <Empty title={emptyTitle} detail={emptyDetail} />;
  return <View>{sorted.slice(0, repeatable ? limit : sorted.length).map((e, i) => {
    const income = e.type === 'income';
    const title = income ? `${e.platform} earnings` : e.category;
    const date = new Date(`${e.date}T12:00:00`).toLocaleDateString('en', { month: 'short', day: 'numeric', year: 'numeric' });
    return <View key={e.id} style={{ paddingVertical: 14, borderTopWidth: i ? 1 : 0, borderTopColor: colors.border, gap: 3, zIndex: menu === e.id ? 1 : 0 }}>
      {repeatable && sorted[i - 1]?.date !== e.date && <View style={[ui.between, { paddingBottom: 14, flexWrap: 'wrap' }]}><Text style={[ui.label, { color: colors.ink }]}>{e.date === dateKey() ? 'Today' : date}</Text><Text style={ui.small}>Day net · {money(totals.get(e.date) ?? 0, ledger.settings.currency)}</Text></View>}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}><Pressable accessibilityRole={interactive ? 'button' : 'text'} accessibilityLabel={`${interactive ? 'Edit ' : ''}${title}, ${money(netEntry(e), ledger.settings.currency)}, ${date}, ${e.payment}${e.note ? `, ${e.note}` : ''}`} disabled={!interactive} onPress={() => setEditor(e)} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, flex: 1, minWidth: 0, opacity: pressed ? 0.6 : 1 })}>
        <View style={{ width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: income ? colors.mint : colors.amberBg }}><Icon name={income ? 'arrow-down-outline' : e.category === 'Fuel' ? 'water-outline' : 'receipt-outline'} color={income ? colors.green : colors.amber} size={20} /></View>
        <View style={{ flex: 1, minWidth: 0, gap: 5 }}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', columnGap: 12, rowGap: 4 }}><Text numberOfLines={1} style={{ flexGrow: 1, flexShrink: 1, minWidth: 100, color: colors.ink, fontWeight: '600', fontSize: 14 }}>{title}</Text><Text style={{ color: income ? colors.green : colors.ink, fontWeight: '700', fontSize: 14, flexShrink: 1, fontVariant: ['tabular-nums'] }}>{income ? '+' : '−'}{money(Math.abs(netEntry(e)), ledger.settings.currency)}</Text></View>
          <Text numberOfLines={1} style={ui.small}>{date} · {e.payment}</Text>
          {e.note ? <Text numberOfLines={1} style={[ui.small, { color: colors.ink }]}>{e.note}</Text> : null}
        </View>
        {interactive && !repeatable && <Icon name="chevron-forward" size={14} color={colors.muted} />}
      </Pressable>
      {interactive && repeatable && !e.fuelFillId && <View style={{ alignItems: 'flex-end', alignSelf: 'stretch', justifyContent: 'center' }}><Pressable accessibilityRole="button" accessibilityLabel={`Actions for ${title}${e.note ? `, ${e.note}` : ''}`} accessibilityState={{ expanded: menu === e.id }} onPress={() => setMenu(menu === e.id ? null : e.id)} style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}><Icon name="ellipsis-horizontal" color={colors.muted} /></Pressable>{menu === e.id && <Pressable accessibilityRole="button" accessibilityLabel={`Repeat ${title}${e.note ? `, ${e.note}` : ''} as a new record`} onPress={() => { setMenu(null); setEditor({ ...e, id: randomUUID(), date: dateKey(), tankId: undefined }); }} style={({ pressed }) => ({ position: 'absolute', top: 44, right: 0, minWidth: 120, borderWidth: 1, borderColor: colors.border, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', minHeight: 48, paddingHorizontal: 14, borderRadius: 12, backgroundColor: pressed ? colors.mint : colors.surface })}><Icon name="repeat-outline" size={16} /><Text style={{ fontSize: 12, color: colors.green, fontWeight: '600' }}>Repeat</Text></Pressable>}</View>}</View>
    </View>;
  })}{repeatable && sorted.length > limit && <View style={{ gap: 10, paddingTop: 18 }}><Text style={ui.small}>Showing {limit} of {sorted.length} records. Your totals and exports include all matches.</Text><Button secondary onPress={() => setLimit(value => value + 40)}>Show more records</Button></View>}</View>;
}

export function WeekChart() {
  const { colors, ui } = useTheme();
  const { ledger } = useLedger();
  const [selected, setSelected] = useState<string | null>(null);
  const today = dateKey(useCurrentDate());
  const { width, fontScale } = useWindowDimensions();
  const shortLabels = width < 380 || fontScale > 1.25;
  const bars = weeklyBars({ ...ledger, entries: ledger.entries.filter(entry => entry.date <= today) });
  const max = Math.max(...bars.map(b => Math.max(b.gross, Math.abs(b.profit))), 1);
  const selectedBar = bars.find(b => b.date === selected);
  return <View style={{ gap: 16 }}>
    <View style={[ui.between, { flexWrap: 'wrap' }]}><Text style={ui.section}>Your week on the road</Text><Icon name="bar-chart-outline" /></View>
    <View style={[ui.row, { flexWrap: 'wrap', gap: 14 }]}><View style={[ui.row, { gap: 6 }]}><View style={{ width: 9, height: 9, borderRadius: 3, backgroundColor: colors.chartGross }} /><Text style={ui.small}>Gross earnings</Text></View><View style={[ui.row, { gap: 6 }]}><View style={{ width: 9, height: 9, borderRadius: 3, backgroundColor: colors.green }} /><Text style={ui.small}>Profit</Text></View></View>
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', minHeight: 150, gap: 2 }}>{bars.map((b, i) => <Pressable accessibilityRole="button" disabled={b.date > today} accessibilityState={{ selected: b.date === selected, disabled: b.date > today }} accessibilityLabel={`${new Date(`${b.date}T12:00:00`).toLocaleDateString('en', { weekday: 'long', month: 'short', day: 'numeric' })}${b.date > today ? ' (upcoming)' : ''}: gross ${money(b.gross, ledger.settings.currency)}, profit ${money(b.profit, ledger.settings.currency)}`} key={b.date} onPress={() => setSelected(b.date === selected ? null : b.date)} style={({ pressed }) => ({ flex: 1, minWidth: 0, minHeight: 150, justifyContent: 'flex-end', alignItems: 'center', gap: 9, paddingHorizontal: 3, paddingTop: 5, borderRadius: 8, backgroundColor: b.date === selected ? colors.mint : 'transparent', opacity: b.date > today ? 0.35 : pressed ? 0.7 : 1 })}>
      <View style={{ height: 114, width: '100%', alignItems: 'flex-end', justifyContent: 'center', flexDirection: 'row', gap: 3, borderBottomWidth: 1, borderBottomColor: colors.border }}><View style={{ width: '34%', height: b.gross === 0 ? 2 : Math.max(4, b.gross / max * 108), borderTopLeftRadius: 4, borderTopRightRadius: 4, backgroundColor: b.gross === 0 ? colors.border : colors.chartGross }} /><View style={{ width: '34%', height: b.profit === 0 ? 2 : Math.max(4, Math.abs(b.profit) / max * 108), borderTopLeftRadius: 4, borderTopRightRadius: 4, backgroundColor: b.profit === 0 ? colors.border : b.profit < 0 ? colors.red : colors.green }} /></View>
      <Text style={[ui.small, { color: b.date === today ? colors.green : colors.muted, fontWeight: b.date === today ? '700' : '400' }]}>{(shortLabels ? ['M', 'T', 'W', 'T', 'F', 'S', 'S'] : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'])[i]}</Text>
    </Pressable>)}</View>
    {selectedBar ? <View style={{ padding: 12, borderRadius: 12, backgroundColor: colors.bg, gap: 6 }}><Text style={[ui.small, { fontWeight: '700', color: colors.ink }]}>{new Date(`${selectedBar.date}T12:00:00`).toLocaleDateString('en', { weekday: 'long', month: 'short', day: 'numeric' })}</Text><View style={[ui.between, { flexWrap: 'wrap' }]}><Text style={ui.small}>Gross {money(selectedBar.gross, ledger.settings.currency)}</Text><Text style={{ fontSize: 12, color: selectedBar.profit < 0 ? colors.red : colors.green, fontWeight: '700' }}>Profit {money(selectedBar.profit, ledger.settings.currency)}</Text></View></View> : <Text style={ui.small}>{bars.every(b => b.gross === 0 && b.profit === 0) ? 'Add earnings or an expense to bring your week into focus.' : 'Tap a day for details · Red bars show losses.'}</Text>}
  </View>;
}
