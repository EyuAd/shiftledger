import React, { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { randomUUID } from 'expo-crypto';
import { FuelFill, dateKey, decimalMoney, money, parseMoney, payments, validDate } from './domain';
import { fillExpense, tankReports } from './fuel';
import { useLedger } from './store';
import { Dialog } from './forms';
import { Button, Card, Choices, DateField, Disclosure, Field, Icon, useTheme } from './ui';

export function FuelPanel() {
  const { colors, ui } = useTheme();
  const { ledger, mutate, notify } = useLedger();
  const [editor, setEditor] = useState<FuelFill | 'new' | null>(null);
  const [selectedId, setSelectedId] = useState<string>();
  const [choosingTank, setChoosingTank] = useState(false);
  const [tankLimit, setTankLimit] = useState(20);
  const [fillLimit, setFillLimit] = useState(5);
  const fills = ledger.fuelFills ?? [];
  const reports = useMemo(() => tankReports(ledger), [ledger]);
  const tankNumbers = useMemo(() => new Map((ledger.fuelFills ?? []).filter(f => f.full).map((fill, index) => [fill.id, index + 1])), [ledger.fuelFills]);
  const selected = reports.find(r => r.start.id === selectedId) ?? reports.find(r => r.end) ?? reports[0];
  const tankNumber = (id: string) => tankNumbers.get(id) ?? 1;
  const m = (n: number) => money(n, ledger.settings.currency);
  return <>
    <View style={[ui.between, { flexWrap: 'wrap' }]}>
      <View style={{ gap: 5, flexShrink: 1 }}><Text style={ui.section}>Your fuel, further.</Text><Text style={ui.small}>Kilometres, fuel economy, and what you kept.</Text></View>
      <Button compact onPress={() => setEditor('new')} icon="add">Record fuel fill</Button>
    </View>
    {!fills.length && <Card style={{ gap: 22 }}>
      <View style={{ width: 54, height: 54, borderRadius: 18, backgroundColor: colors.mint, justifyContent: 'center', alignItems: 'center' }}><Icon name="water-outline" size={28} /></View>
      <View style={{ gap: 7 }}><Text style={[ui.section, { fontSize: 24 }]}>What does one tank earn?</Text><Text style={ui.subtitle}>Your first full fill starts the story. Your next full fill reveals the distance, fuel efficiency, and estimated profit.</Text></View>
      {[['1', 'Start with a full tank', 'Save your odometer, litres added, and cost.'], ['2', 'Keep the picture complete', 'Record every top-up and assign earnings to your tank.'], ['3', 'Fill up and see your results', 'The next full fill closes the report.']].map(([step, title, detail]) => <View key={step} style={[ui.row, { alignItems: 'flex-start' }]}><View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: colors.mint, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: colors.green, fontWeight: '700' }}>{step}</Text></View><View style={{ flex: 1, gap: 3 }}><Text style={{ color: colors.ink, fontWeight: '600' }}>{title}</Text><Text style={ui.small}>{detail}</Text></View></View>)}
    </Card>}
    {selected && <Card>
      <View style={[ui.between, { flexWrap: 'wrap' }]}>
        <View style={{ gap: 5 }}><Text style={ui.section}>Tank {tankNumber(selected.start.id)}</Text><Text style={ui.small}>{selected.start.date}{selected.end ? ` → ${selected.end.date}` : ' · Open tank'}</Text></View>
        <View style={{ backgroundColor: selected.end ? colors.mint : colors.amberBg, borderRadius: 10, paddingHorizontal: 11, paddingVertical: 7 }}><Text style={{ color: selected.end ? colors.green : colors.amber, fontWeight: '600', fontSize: 12 }}>{selected.end ? 'Completed' : 'In progress'}</Text></View>
      </View>
      {reports.length > 1 && <Button secondary compact onPress={() => setChoosingTank(true)} icon="layers-outline">Choose a tank</Button>}
      <View style={{ backgroundColor: colors.navy, borderRadius: 22, padding: 22, gap: 22 }}>
        <View style={ui.between}><Text style={{ color: '#BCD0DB', fontSize: 11, letterSpacing: 1.3, fontWeight: '600', flexShrink: 1 }}>ONE TANK. YOUR RESULTS.</Text><Icon name="water-outline" color="#7BE0BB" /></View>
        <View style={{ gap: 6 }}><Text style={{ color: '#BCD0DB', fontSize: 12 }}>Total distance travelled</Text><Text adjustsFontSizeToFit numberOfLines={selected.distance === null ? 3 : 1} style={{ color: '#fff', fontSize: selected.distance === null ? 26 : 44, fontWeight: '700', letterSpacing: -1 }}>{selected.distance === null ? 'Your next full fill completes the picture' : `${selected.distance.toFixed(1)} km`}</Text></View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 20 }}>
          {[{ label: 'Fuel efficiency', value: selected.efficiency === null ? 'Awaiting full refill' : `${selected.efficiency.toFixed(2)} km/L`, negative: false }, { label: 'Estimated tank profit', value: selected.profit === null ? 'Awaiting full refill' : m(selected.profit), negative: selected.profit !== null && selected.profit < 0 }].map(item => <View key={item.label} style={{ flex: 1, minWidth: 140, gap: 7 }}><Text style={{ color: '#BCD0DB', fontSize: 12 }}>{item.label}</Text><Text adjustsFontSizeToFit numberOfLines={1} style={{ color: item.negative ? '#FFB4B4' : '#7BE0BB', fontSize: 21, fontWeight: '700', fontVariant: ['tabular-nums'] }}>{item.value}</Text></View>)}
        </View>
      </View>
      {selected.distance !== null && selected.business !== null && <View style={{ gap: 10 }}>
        <View style={[ui.between, { flexWrap: 'wrap' }]}><Text style={{ color: colors.green, fontWeight: '600', fontSize: 13 }}>{selected.business.toFixed(1)} km business</Text><Text style={ui.small}>{selected.personal.toFixed(1)} km personal</Text></View>
        <View accessible accessibilityLabel={`${selected.business.toFixed(1)} business kilometres and ${selected.personal.toFixed(1)} personal kilometres`} style={{ height: 7, borderRadius: 4, backgroundColor: colors.border, overflow: 'hidden' }}><View style={{ height: '100%', width: `${Math.min(100, Math.max(0, selected.business / selected.distance * 100))}%`, backgroundColor: colors.green }} /></View>
      </View>}
      {selected.incomeRecords === 0 && <View style={{ backgroundColor: colors.amberBg, padding: 14, borderRadius: 14, gap: 5 }}><Text style={{ color: colors.amber, fontWeight: '600' }}>Add earnings to complete this report</Text><Text style={[ui.small, { color: colors.amber }]}>No earnings are assigned to this tank yet. In the ledger editor, choose Tank {tankNumber(selected.start.id)} under “Assign to tank”.</Text></View>}
      {selected.unassignedRecords > 0 && <Text style={ui.small}>{selected.unassignedRecords} unassigned {selected.unassignedRecords === 1 ? 'record falls' : 'records fall'} within this tank’s dates. Review them in the ledger to keep tank profit complete.</Text>}
      <View style={ui.wrap}>{[
        ['Earnings + tips', m(selected.gross)], ['Platform fees', m(selected.fees)],
        ['Business fuel cost', selected.businessFuel === null ? 'Awaiting full refill' : m(selected.businessFuel)],
        ['Other recorded costs', m(selected.other)],
        ['Profit per business km', selected.perKm === null ? '—' : m(selected.perKm)],
        ['Fuel cost per km', selected.distance ? m(Math.round(selected.fuelCost / selected.distance)) : '—'],
      ].map(([label, value]) => <View key={label} style={{ flexGrow: 1, flexBasis: 125, padding: 14, borderRadius: 14, gap: 7, backgroundColor: colors.bg }}><Text style={ui.label}>{label}</Text><Text style={{ fontSize: 18, color: colors.ink, fontWeight: '700', fontVariant: ['tabular-nums'] }}>{value}</Text></View>)}</View>
      <Disclosure title="Distance and fuel details"><View style={ui.wrap}>
        {[['Opening odometer', `${selected.start.odometerKm.toFixed(1)} km`], ['Closing odometer', selected.end ? `${selected.end.odometerKm.toFixed(1)} km` : 'Next full fill'], ['Litres added after opening', `${selected.litres.toFixed(2)} L`], ['Assigned financial records', String(selected.records)]].map(([label, value]) => <View key={label} style={{ flex: 1, minWidth: 140, gap: 5 }}><Text style={ui.label}>{label}</Text><Text style={ui.text}>{value}</Text></View>)}
      </View></Disclosure>
      <Disclosure title="How these numbers are calculated"><Text style={ui.small}>Assign earnings and other expenses to this tank in the ledger editor. Fuel cost uses top-ups and the closing refill, excludes the opening fill, and is allocated by business distance. This estimates consumed fuel cost; the overview uses fuel purchases on their payment dates. Unrecorded costs are not included.</Text></Disclosure>
    </Card>}
    {fills.length > 0 && <Card>
      <View style={ui.between}><Text style={ui.section}>Fuel history</Text><Text style={ui.small}>{fills.length} {fills.length === 1 ? 'fill' : 'fills'}</Text></View>
      {[...fills].reverse().slice(0, fillLimit).map((fill, i) => <View key={fill.id} style={{ gap: 9, borderTopWidth: i ? 1 : 0, borderTopColor: colors.border, paddingTop: i ? 14 : 0 }}><View style={[ui.between, { flexWrap: 'wrap' }]}><Text style={{ color: colors.ink, fontWeight: '600' }}>{fill.full ? 'Full tank' : 'Partial top-up'}</Text><Text style={{ color: colors.ink, fontWeight: '600', fontVariant: ['tabular-nums'] }}>{m(fill.cost)}</Text></View><Text style={ui.small}>{fill.date} · {fill.litres.toFixed(2)} L · {fill.odometerKm.toFixed(1)} km</Text></View>)}
      {fills.length > fillLimit && <Button secondary compact onPress={() => setFillLimit(limit => limit + 10)}>Show older fills</Button>}
      <Button secondary onPress={() => setEditor(fills[fills.length - 1])} icon="create-outline">Correct latest fill</Button>
      <Text style={ui.small}>Every fill already has a matching expense in your ledger. Correcting the latest fill updates that expense too.</Text>
    </Card>}
    <Card><Disclosure title="How tank reports work"><Text style={ui.small}>Record every top-up and your odometer. Mark personal kilometres separately. Readings are always in km and litres, even if shifts use miles. A report closes at your next full fill; no live fuel level is estimated.</Text></Disclosure></Card>
    {choosingTank && selected && <Dialog title="Choose a tank" onClose={() => setChoosingTank(false)}><Text style={ui.subtitle}>Your latest tanks appear first. Completed tanks include fuel efficiency and estimated profit.</Text>{reports.slice(0, tankLimit).map(report => <Pressable key={report.start.id} accessibilityRole="button" accessibilityState={{ selected: report.start.id === selected.start.id }} accessibilityLabel={`Tank ${tankNumber(report.start.id)} · ${report.end ? 'Completed' : 'In progress'}`} onPress={() => { setSelectedId(report.start.id); setChoosingTank(false); }} style={({ pressed }) => ({ padding: 16, borderRadius: 16, backgroundColor: report.start.id === selected.start.id ? colors.mint : colors.bg, opacity: pressed ? 0.7 : 1, gap: 6 })}><View style={ui.between}><Text style={ui.section}>Tank {tankNumber(report.start.id)}</Text><Icon name={report.start.id === selected.start.id ? 'checkmark-circle' : 'chevron-forward'} size={20} /></View><Text style={ui.small}>{report.start.date} · {report.end ? 'Completed' : 'In progress'}</Text></Pressable>)}{reports.length > tankLimit && <Button secondary onPress={() => setTankLimit(limit => limit + 20)}>Show older tanks</Button>}</Dialog>}
    {editor && <FuelForm fill={editor === 'new' ? undefined : editor} onClose={() => setEditor(null)} onSave={async fill => {
      await mutate(l => {
        const existing = l.fuelFills ?? [];
        if (editor !== 'new' && existing.at(-1)?.id !== fill.id) throw new Error('Only the latest fill can be corrected. Reopen this form.');
        return { ...l, fuelFills: editor === 'new' ? [...existing, fill] : existing.map(f => f.id === fill.id ? fill : f), entries: [...l.entries.filter(e => e.fuelFillId !== fill.id), fillExpense(fill)] };
      });
      notify('Fuel fill and its expense saved.'); setEditor(null);
    }} />}
  </>;
}

function FuelForm({ fill, onClose, onSave }: { fill?: FuelFill; onClose: () => void; onSave: (fill: FuelFill) => Promise<void> }) {
  const { colors, ui } = useTheme();
  const { ledger } = useLedger();
  const [date, setDate] = useState(fill?.date ?? dateKey());
  const [odo, setOdo] = useState(fill ? String(fill.odometerKm) : '');
  const [litres, setLitres] = useState(fill ? String(fill.litres) : '');
  const [cost, setCost] = useState(fill ? decimalMoney(fill.cost) : '');
  const [personal, setPersonal] = useState(fill ? String(fill.personalKm) : '0');
  const [full, setFull] = useState(fill?.full === false ? 'Partial top-up' : 'Full tank');
  const [payment, setPayment] = useState(fill?.payment ?? 'Cash');
  const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  const [initial] = useState(() => JSON.stringify([date, odo, litres, cost, personal, full, payment]));
  const dirty = JSON.stringify([date, odo, litres, cost, personal, full, payment]) !== initial;
  const previous = (ledger.fuelFills ?? []).filter(f => f.id !== fill?.id).at(-1);
  const travelled = previous && odo.trim() ? Number(odo) - previous.odometerKm : null;
  async function save() {
    if (busy) return;
    setBusy(true); setError('');
    try {
      if (!validDate(date)) throw new Error('Enter a valid fill date as YYYY-MM-DD.');
      if (date > dateKey()) throw new Error('Fuel fills cannot be in the future.');
      if (![odo, litres, personal].every(v => /^\d+(\.\d{1,3})?$/.test(v.trim()))) throw new Error('Enter odometer, litres, and personal distance as numbers with up to three decimal places.');
      if (Number(odo) > 10000000) throw new Error('Check the odometer reading. The maximum is 10,000,000 km.');
      if (Number(litres) <= 0 || Number(litres) > 1000) throw new Error('Litres added must be more than 0 and no more than 1,000.');
      const amount = parseMoney(cost);
      if (amount <= 0 || amount > 999999999) throw new Error('Enter a fuel cost greater than 0 and no more than 9,999,999.99.');
      if (previous && date < previous.date) throw new Error(`Record fills in order. Choose ${previous.date} or a later date.`);
      if (previous && Number(odo) <= previous.odometerKm) throw new Error(`Your odometer must be greater than the previous ${previous.odometerKm.toFixed(1)} km reading.`);
      if (previous && Number(personal) - (Number(odo) - previous.odometerKm) > 1e-7) throw new Error('Personal kilometres cannot exceed the distance since your previous fill.');
      if (!previous && Number(personal) !== 0) throw new Error('Use 0 personal kilometres for your first fill. It establishes your starting odometer.');
      await onSave({ id: fill?.id ?? randomUUID(), date, odometerKm: Number(odo), litres: Number(litres), cost: amount, personalKm: Number(personal), full: full === 'Full tank', payment });
    } catch (e) { setError(e instanceof Error ? e.message : 'Fuel fill could not be saved.'); } finally { setBusy(false); }
  }
  return <Dialog title={fill ? 'Correct latest fill' : 'Record fuel fill'} onClose={onClose} busy={busy} dirty={dirty}>
    <View style={{ backgroundColor: colors.mint, borderRadius: 14, padding: 14, gap: 5 }}><Text style={{ color: colors.green, fontWeight: '600' }}>Your fuel expense is included</Text><Text style={ui.small}>Saving this fill also saves its expense. Do not record the same purchase again in your ledger.</Text></View>
    {error ? <Text accessibilityRole="alert" style={ui.error}>{error}</Text> : null}
    {previous ? <><Text style={ui.label}>Did you fill the tank completely?</Text><Choices values={['Full tank', 'Partial top-up']} value={full} onChange={setFull} /></> : <Text style={ui.subtitle}>Start with a full tank to establish your baseline. The opening fill does not count as fuel consumed in your first tank report.</Text>}
    <DateField label="Fill date (YYYY-MM-DD)" value={date} onChangeText={setDate} />
    <Field label="Odometer reading (km)" value={odo} onChangeText={setOdo} keyboardType="decimal-pad" placeholder={previous ? `More than ${previous.odometerKm.toFixed(1)}` : 'e.g. 42500'} editable={!busy} />
    {previous && <Text style={ui.small}>Previous reading: {previous.odometerKm.toFixed(1)} km on {previous.date}. Record fills in order.</Text>}
    <Field label="Litres added" value={litres} onChangeText={setLitres} keyboardType="decimal-pad" placeholder="e.g. 35.5" editable={!busy} />
    <Field label={`Fuel cost (${ledger.settings.currency})`} value={cost} onChangeText={setCost} keyboardType="decimal-pad" placeholder="0.00" editable={!busy} />
    <Field label="Personal km since previous fill" value={personal} onChangeText={setPersonal} keyboardType="decimal-pad" editable={!busy} />
    <Text style={ui.small}>Use 0 for your first fill. Later, enter non-business distance since the previous fill, including partial fills. All remaining kilometres count as business driving.</Text>
    {travelled !== null && travelled > 0 && Number(personal) - travelled <= 1e-7 && <View style={{ padding: 14, borderRadius: 14, backgroundColor: colors.bg, gap: 5 }}><Text style={ui.label}>Since your previous fill</Text><Text style={{ color: colors.ink, fontWeight: '600' }}>{travelled.toFixed(1)} km total · {Math.max(0, travelled - Number(personal)).toFixed(1)} km business</Text></View>}
    <Text style={ui.label}>Payment method</Text><Choices values={payments} value={payment} onChange={setPayment} />
    <Button disabled={busy} onPress={save} icon="checkmark">{busy ? 'Saving…' : 'Save fuel fill'}</Button>
  </Dialog>;
}
