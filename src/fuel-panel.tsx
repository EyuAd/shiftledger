import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { randomUUID } from 'expo-crypto';
import { FuelFill, dateKey, decimalMoney, money, parseMoney, payments } from './domain';
import { fillExpense, tankReports } from './fuel';
import { useLedger } from './store';
import { Dialog } from './forms';
import { Button, Card, Choices, Disclosure, Field, Icon, useTheme } from './ui';

export function FuelPanel() {
  const { colors, ui } = useTheme();
  const { ledger, mutate, notify } = useLedger();
  const [editor, setEditor] = useState<FuelFill | 'new' | null>(null);
  const [selectedId, setSelectedId] = useState<string>();
  const fills = ledger.fuelFills ?? [];
  const reports = tankReports(ledger);
  const selected = reports.find(r => r.start.id === selectedId) ?? reports.find(r => r.end) ?? reports[0];
  const m = (n: number) => money(n, ledger.settings.currency);
  return <>
    <View style={{ gap: 14 }}><View style={[ui.between, { flexWrap: 'wrap' }]}><Text style={ui.section}>Your fuel, further.</Text><Button compact onPress={() => setEditor('new')} icon="add">Record fuel fill</Button></View>
      {!fills.length && <Text style={ui.subtitle}>Start with a full tank. Record every top-up and your odometer; the next full fill completes your report.</Text>}
      {reports.length > 0 && <View style={ui.wrap}>{reports.map(r => <Button key={r.start.id} compact secondary={selected?.start.id !== r.start.id} onPress={() => setSelectedId(r.start.id)}>{`Tank ${fills.filter(f => f.full).findIndex(f => f.id === r.start.id) + 1} · ${r.end ? 'Completed' : 'In progress'}`}</Button>)}</View>}
    </View>
    {(selected ? [selected] : []).map(r => <Card key={r.start.id} style={{ borderColor: '#a6d4c2' }}>
      <View style={[ui.between, { flexWrap: 'wrap' }]}><Text style={ui.section}>Tank {fills.filter(f => f.full).findIndex(f => f.id === r.start.id) + 1} · {r.start.date}</Text><Text style={{ color: r.end ? colors.green : colors.amber, fontWeight: '600' }}>{r.end ? `Completed ${r.end.date}` : 'In progress'}</Text></View>
      <View style={{ backgroundColor: colors.navy, borderRadius: 22, padding: 24, gap: 20 }}><View style={ui.between}><Text style={{ color: '#BCD0DB', fontSize: 11, letterSpacing: 1.5, fontWeight: '600' }}>ONE TANK. YOUR RESULTS.</Text><Icon name="water-outline" color="#7BE0BB" /></View><Text style={{ color: '#fff', fontSize: r.distance === null ? 24 : 44, fontWeight: '700', letterSpacing: -1 }}>{r.distance === null ? 'Your next full fill completes the picture' : `${r.distance.toFixed(1)} km`}</Text><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 20 }}>{[{ label: 'Fuel efficiency', value: r.efficiency === null ? 'Awaiting full refill' : `${r.efficiency.toFixed(2)} km/L` }, { label: 'Net operating profit', value: r.profit === null ? 'Awaiting full refill' : m(r.profit) }].map(item => <View key={item.label} style={{ flex: 1, minWidth: 160, gap: 7 }}><Text style={{ color: '#BCD0DB', fontSize: 12 }}>{item.label}</Text><Text adjustsFontSizeToFit numberOfLines={1} style={{ color: '#7BE0BB', fontSize: 21, fontWeight: '700', fontVariant: ['tabular-nums'] }}>{item.value}</Text></View>)}</View><View style={{ height: 1, backgroundColor: '#345060' }} /><View style={ui.between}><View style={{ gap: 5 }}><Text style={{ color: '#BCD0DB', fontSize: 11 }}>OPENING ODOMETER</Text><Text style={{ color: '#fff', fontWeight: '600' }}>{r.start.odometerKm.toFixed(1)} km</Text></View><Icon name="arrow-forward" color="#7BE0BB" /><View style={{ gap: 5 }}><Text style={{ color: '#BCD0DB', fontSize: 11 }}>CLOSING ODOMETER</Text><Text style={{ color: '#fff', fontWeight: '600' }}>{r.end ? `${r.end.odometerKm.toFixed(1)} km` : 'Next full fill'}</Text></View></View></View>
      <View style={ui.wrap}>{[
        ['Business distance', r.business === null ? 'Awaiting full refill' : `${r.business.toFixed(1)} km`],
        ['Earnings + tips', m(r.gross)], ['Platform fees', m(r.fees)],
        ['Business fuel cost', r.businessFuel === null ? 'Awaiting full refill' : m(r.businessFuel)],
        ['Other recorded costs', m(r.other)],
        ['Profit per business km', r.perKm === null ? '—' : m(r.perKm)],
        ['Fuel cost per km', r.distance ? m(Math.round(r.fuelCost / r.distance)) : '—'],
      ].map(([label, value]) => <View key={label} style={{ flexGrow: 1, flexBasis: 130, padding: 12, borderRadius: 12, gap: 7, backgroundColor: label === 'Net operating profit' ? colors.mint : colors.bg }}><Text style={ui.label}>{label}</Text><Text style={{ fontSize: 18, color: colors.ink, fontWeight: '700' }}>{value}</Text></View>)}</View>
      <Text style={ui.small}>{r.records} assigned financial records · {r.personal.toFixed(1)} personal km recorded · {r.litres.toFixed(2)} L added since opening fill.</Text>
      <Disclosure title="How these numbers are calculated"><Text style={ui.small}>Assign earnings and other expenses to this tank in the ledger editor. Fuel cost uses top-ups and the closing refill, excludes the opening fill, and is allocated by business distance. This is an estimate of consumed fuel cost; the overview uses fuel purchases on their payment dates. Unrecorded costs are not included.</Text></Disclosure>
    </Card>)}
    <Card><Disclosure title="How tank reports work"><Text style={ui.small}>Record every top-up and your odometer. Mark personal kilometres separately. Readings are always in km and litres. A report closes at your next full fill; no live fuel level is estimated.</Text></Disclosure>{fills.length > 0 && <Button secondary onPress={() => setEditor(fills[fills.length - 1])}>Correct latest fill</Button>}</Card>
    {editor && <FuelForm fill={editor === 'new' ? undefined : editor} onClose={() => setEditor(null)} onSave={async fill => {
      await mutate(l => {
        const existing = l.fuelFills ?? [];
        if (editor !== 'new' && existing.at(-1)?.id !== fill.id) throw new Error('Only the latest fill can be corrected. Reopen this form.');
        return { ...l, fuelFills: editor === 'new' ? [...existing, fill] : existing.map(f => f.id === fill.id ? fill : f), entries: [...l.entries.filter(e => e.fuelFillId !== fill.id), fillExpense(fill)] };
      }); notify('Fuel fill and its expense saved.'); setEditor(null);
    }} />}
  </>;
}
function FuelForm({ fill, onClose, onSave }: { fill?: FuelFill; onClose: () => void; onSave: (fill: FuelFill) => Promise<void> }) {
  const { ui } = useTheme();
  const { ledger } = useLedger();
  const [date, setDate] = useState(fill?.date ?? dateKey());
  const [odo, setOdo] = useState(fill ? String(fill.odometerKm) : '');
  const [litres, setLitres] = useState(fill ? String(fill.litres) : '');
  const [cost, setCost] = useState(fill ? decimalMoney(fill.cost) : '');
  const [personal, setPersonal] = useState(fill ? String(fill.personalKm) : '0');
  const [full, setFull] = useState(fill?.full === false ? 'Partial top-up' : 'Full tank');
  const [payment, setPayment] = useState(fill?.payment ?? 'Cash');
  const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  const previous = (ledger.fuelFills ?? []).filter(f => f.id !== fill?.id).at(-1);
  async function save() {
    setBusy(true); setError('');
    try {
      if (![odo, litres, personal].every(v => /^\d+(\.\d{1,3})?$/.test(v))) throw new Error('Enter positive numbers, with up to three decimal places.');
      if (date > dateKey()) throw new Error('Fuel fills cannot be in the future.');
      await onSave({ id: fill?.id ?? randomUUID(), date, odometerKm: Number(odo), litres: Number(litres), cost: parseMoney(cost), personalKm: Number(personal), full: full === 'Full tank', payment });
    } catch (e) { setError(e instanceof Error ? e.message : 'Fuel fill could not be saved.'); } finally { setBusy(false); }
  }
  return <Dialog title={fill ? 'Correct latest fill' : 'Record fuel fill'} onClose={onClose}>
    <Text style={ui.subtitle}>A Fuel expense is saved automatically. Do not add the same purchase again in your ledger.</Text>
    {error ? <Text style={ui.error}>{error}</Text> : null}
    <Choices values={['Full tank', 'Partial top-up']} value={full} onChange={setFull} />
    <Field label="Fill date (YYYY-MM-DD)" value={date} onChangeText={setDate} maxLength={10} />
    <Field label="Odometer reading (km)" value={odo} onChangeText={setOdo} keyboardType="decimal-pad" />
    {previous && <Text style={ui.small}>Previous reading: {previous.odometerKm.toFixed(1)} km on {previous.date}. Record fills in order.</Text>}
    <Field label="Litres added" value={litres} onChangeText={setLitres} keyboardType="decimal-pad" />
    <Field label={`Fuel cost (${ledger.settings.currency})`} value={cost} onChangeText={setCost} keyboardType="decimal-pad" />
    <Field label="Personal km since previous fill" value={personal} onChangeText={setPersonal} keyboardType="decimal-pad" />
    <Text style={ui.small}>Use 0 for your first fill. Later, enter non-business distance since the previous fill, including partial fills. All remaining kilometres are treated as business driving.</Text>
    <Choices values={payments} value={payment} onChange={setPayment} />
    <Button disabled={busy} onPress={save}>{busy ? 'Saving…' : 'Save fuel fill'}</Button>
  </Dialog>;
}
