import React, { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { randomUUID } from 'expo-crypto';
import { Entry, Shift, categories, dateKey, decimalMoney, parseMoney, payments, platforms, validateEntry, validateShift } from './domain';
import { useLedger } from './store';
import { currentTank } from './fuel';
import { Button, Choices, Disclosure, Field, Icon, useTheme } from './ui';
export function Dialog({ title, onClose, children }: React.PropsWithChildren<{ title: string; onClose: () => void }>) {
  const { colors, ui } = useTheme();
  const mobile = useWindowDimensions().width < 600;
  const insets = useSafeAreaInsets();
  return <Modal transparent animationType="slide" onRequestClose={onClose}><KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: colors.overlay, padding: mobile ? 0 : 24, paddingTop: insets.top + 12, alignItems: 'center', justifyContent: mobile ? 'flex-end' : 'center' }}><View accessibilityViewIsModal style={{ width: '100%', maxWidth: 570, maxHeight: '95%', backgroundColor: colors.surface, borderRadius: 28, borderBottomLeftRadius: mobile ? 0 : 28, borderBottomRightRadius: mobile ? 0 : 28, overflow: 'hidden' }}>{mobile && <View style={{ width: 36, height: 4, borderRadius: 2, backgroundColor: colors.border, alignSelf: 'center', marginTop: 12 }} />}<View style={[ui.between, { paddingHorizontal: 24, paddingVertical: 14 }]}><Text accessibilityRole="header" style={[ui.section, { fontSize: 22 }]}>{title}</Text><Pressable accessibilityRole="button" accessibilityLabel="Close dialog" onPress={onClose} style={{ minWidth: 44, minHeight: 44, borderRadius: 22, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }}><Icon name="close" color={colors.ink} /></Pressable></View><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 24, paddingTop: 8, paddingBottom: 24 + insets.bottom, gap: 18 }}>{children}</ScrollView></View></KeyboardAvoidingView></Modal>;
}
export function EntryEditor() {
  const { editor, setEditor } = useLedger();
  if (!editor) return null;
  return <EntryForm key={typeof editor === 'string' ? editor : editor.id} entry={typeof editor === 'string' ? null : editor} type={typeof editor === 'string' ? editor : editor.type} onClose={() => setEditor(null)} />;
}
function EntryForm({ entry, type, onClose }: { entry: Entry | null; type: Entry['type']; onClose: () => void }) {
  const { colors, ui } = useTheme();
  const { ledger, mutate, notify } = useLedger();
  // A repeated record carries a new ID and is only a draft until explicitly saved.
  const [editing] = useState(() => !!entry && ledger.entries.some(item => item.id === entry.id));
  const repeating = !!entry && !editing;
  const recent = [...ledger.entries].reverse().find(item => item.type === type);
  const [date, setDate] = useState(entry?.date ?? dateKey()); const [platform, setPlatform] = useState(entry?.platform || recent?.platform || 'Uber');
  const [category, setCategory] = useState(entry?.category || recent?.category || 'Fuel'); const [payment, setPayment] = useState(entry?.payment ?? recent?.payment ?? 'Cash');
  const [amount, setAmount] = useState(entry ? decimalMoney(entry.amount) : ''); const [fees, setFees] = useState(entry ? decimalMoney(entry.fees) : '');
  const [tips, setTips] = useState(entry ? decimalMoney(entry.tips) : ''); const [note, setNote] = useState(entry?.note ?? '');
  const [tankId, setTankId] = useState(editing ? entry?.tankId : currentTank(ledger, date));
  const [error, setError] = useState(''); const [busy, setBusy] = useState(false); const [deleting, setDeleting] = useState(false);
  async function save() {
    setError(''); setBusy(true);
    try {
      const e: Entry = { id: entry?.id ?? randomUUID(), type, date, platform: type === 'income' ? platform : '', category: type === 'expense' ? category : '', amount: parseMoney(amount), fees: type === 'income' ? parseMoney(fees || '0') : 0, tips: type === 'income' ? parseMoney(tips || '0') : 0, payment, note, tankId };
      validateEntry(e);
      if (date > dateKey()) throw new Error('Records cannot be dated in the future.');
      await mutate(l => {
        if (editing && !l.entries.some(item => item.id === e.id)) throw new Error('This record is no longer available. Close this form and try again.');
        return { ...l, entries: editing ? l.entries.map(item => item.id === e.id ? e : item) : [...l.entries, e] };
      });
      notify(editing ? 'Record updated.' : type === 'income' ? 'Earnings saved.' : 'Expense saved.'); onClose();
    } catch (e) { setError(e instanceof Error ? e.message : 'Record could not be saved.'); } finally { setBusy(false); }
  }
  async function remove() {
    setBusy(true); try { await mutate(l => ({ ...l, entries: l.entries.filter(e => e.id !== entry?.id) })); notify('Record deleted.'); onClose(); } catch { setError('Deletion failed. Please try again.'); } finally { setBusy(false); }
  }
  return <Dialog title={`${editing ? 'Edit' : repeating ? 'Repeat' : 'Add'} ${type === 'income' ? 'earnings' : 'expense'}`} onClose={onClose}>
    {entry?.fuelFillId ? <Text style={ui.error}>This expense is linked to a fuel fill. Correct it using Reports → Correct latest fill.</Text> : null}
    {repeating && <View style={{ padding: 14, borderRadius: 12, backgroundColor: colors.mint, gap: 4 }}><Text style={{ color: colors.green, fontWeight: '700' }}>A new record for today</Text><Text style={ui.small}>Your previous details are filled in. Review the amount and date, then save to add this record.</Text></View>}
    <Text style={ui.subtitle}>{type === 'income' ? 'Record one ride or a daily platform total. Enter gross earnings before platform fees, excluding tips.' : 'Track a business cost. It will be deducted from your operating profit.'}</Text>
    {error ? <Text accessibilityRole="alert" style={ui.error}>{error}</Text> : null}
    <Field label={`Amount (${ledger.settings.currency})`} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="0.00" style={[ui.field, { fontSize: 38, fontWeight: '700', minHeight: 84, backgroundColor: colors.bg, borderWidth: 0, borderRadius: 20, fontVariant: ['tabular-nums'] }]} />
    {type === 'income' ? <><Text style={ui.label}>Platform</Text><Choices values={platforms} value={platform} onChange={setPlatform} /><View style={{ gap: 16 }}><Field label="Platform fees (amount)" value={fees} onChangeText={setFees} keyboardType="decimal-pad" placeholder="0.00" /><Field label="Tips (additional to gross earnings)" value={tips} onChangeText={setTips} keyboardType="decimal-pad" placeholder="0.00" /></View></> : <><Text style={ui.label}>Category</Text><Choices values={categories} value={category} onChange={setCategory} /></>}
    <Field label="Date (YYYY-MM-DD)" value={date} onChangeText={value => { setDate(value); if (!editing) setTankId(currentTank(ledger, value)); }} placeholder="2026-10-07" maxLength={10} />
    <Text style={ui.label}>Payment method</Text><Choices values={payments} value={payment} onChange={setPayment} />
    {!entry?.fuelFillId && (ledger.fuelFills?.length ?? 0) > 0 && <View style={{ gap: 8 }}><Text style={ui.label}>Assign to tank</Text><View style={ui.wrap}><Button secondary onPress={() => setTankId(undefined)}>{!tankId ? '✓ Unassigned' : 'Unassigned'}</Button>{(ledger.fuelFills ?? []).filter(f => f.full).map((f, i) => <Button key={f.id} secondary={tankId !== f.id} onPress={() => setTankId(f.id)}>{`Tank ${i + 1} · ${f.date}`}</Button>)}</View><Text style={ui.small}>{tankId ? `Tank opened ${ledger.fuelFills?.find(f => f.id === tankId)?.date}` : 'Excluded from tank reports. Included in overall profit.'}</Text></View>}
    <Disclosure title="Add a note" initiallyOpen={!!note}><Field label="Note (optional)" value={note} onChangeText={setNote} multiline maxLength={1000} placeholder="Airport trips, fuel receipt, or other details…" /></Disclosure>
    <Button onPress={save} disabled={busy || !!entry?.fuelFillId} icon="checkmark">{busy ? 'Saving…' : 'Save record'}</Button>
    {editing && !entry?.fuelFillId && <>{deleting ? <View style={{ gap: 12 }}><Text style={ui.error}>Delete this record? This changes your reports and cannot be undone.</Text><Button danger disabled={busy} onPress={remove}>Delete record</Button><Button secondary onPress={() => setDeleting(false)}>Keep record</Button></View> : <Button secondary onPress={() => setDeleting(true)} icon="trash-outline">Delete record</Button>}</>}
  </Dialog>;
}
export function ShiftForm({ shift, finishing, initialDistance, onClose }: { shift?: Shift; finishing?: boolean; initialDistance?: number; onClose: () => void }) {
  const { ui } = useTheme();
  const { ledger, mutate, notify } = useLedger(); const active = finishing ? ledger.activeShift : null;
  const [elapsed] = useState(() => active ? Math.max(1, Math.min(1440, Math.round((Date.now() - Date.parse(active.startedAt)) / 60000))) : 0);
  const [date, setDate] = useState(shift?.date ?? (active ? dateKey(new Date(active.startedAt)) : dateKey()));
  const [platform, setPlatform] = useState(shift?.platform ?? active?.platform ?? 'Uber');
  const [hours, setHours] = useState(shift ? String(shift.minutes / 60) : active ? (elapsed / 60).toFixed(2) : '');
  const [distance, setDistance] = useState(shift ? String(shift.distance) : initialDistance !== undefined ? initialDistance.toFixed(2) : ''); const [trips, setTrips] = useState(shift ? String(shift.trips) : '');
  const [note, setNote] = useState(shift?.note ?? '');
  const [error, setError] = useState(''); const [busy, setBusy] = useState(false); const [deleting, setDeleting] = useState(false);
  async function save() {
    setError(''); setBusy(true);
    try {
      if (!/^\d+(\.\d+)?$/.test(hours) || (distance && !/^\d+(\.\d+)?$/.test(distance)) || (trips && !/^\d+$/.test(trips))) throw new Error('Enter valid numbers for hours, distance, and trips.');
      const s: Shift = { id: shift?.id ?? randomUUID(), date, platform, minutes: Math.round(Number(hours) * 60), distance: Number(distance || '0'), trips: Number(trips || '0'), note };
      validateShift(s); if (date > dateKey()) throw new Error('Shifts cannot be dated in the future.');
      await mutate(l => {
        if (finishing && l.activeShift?.startedAt !== active?.startedAt) throw new Error('This shift has already ended.');
        return { ...l, activeShift: finishing ? null : l.activeShift, shifts: shift ? l.shifts.map(item => item.id === s.id ? s : item) : [...l.shifts, s] };
      });
      notify(finishing ? 'Shift finished and saved.' : 'Shift saved.'); onClose();
    } catch (e) { setError(e instanceof Error ? e.message : 'Shift could not be saved.'); } finally { setBusy(false); }
  }
  async function remove() { setBusy(true); try { await mutate(l => ({ ...l, shifts: l.shifts.filter(s => s.id !== shift?.id) })); notify('Shift deleted.'); onClose(); } catch { setError('Deletion failed.'); } finally { setBusy(false); } }
  return <Dialog title={finishing ? 'Finish your shift' : shift ? 'Edit shift' : 'Log a shift'} onClose={onClose}>
    <Text style={ui.subtitle}>Log your full working time, including time waiting for rides. Add earnings separately to keep daily totals accurate.</Text>
    {error ? <Text style={ui.error}>{error}</Text> : null}
    <Text style={ui.label}>Platform</Text><Choices values={platforms} value={platform} onChange={setPlatform} />
    <Field label="Date (YYYY-MM-DD)" value={date} onChangeText={setDate} maxLength={10} />
    <Field label="Working hours" value={hours} onChangeText={setHours} keyboardType="decimal-pad" placeholder="7.5" />
    <Field label={`Business distance (${ledger.settings.unit})`} value={distance} onChangeText={setDistance} keyboardType="decimal-pad" placeholder="0" />
    {initialDistance !== undefined && <Text style={ui.small}>GPS is paused while you review. Correct missed distance using your odometer and exclude any personal driving. Closing without saving leaves GPS paused.</Text>}
    <Field label="Completed trips" value={trips} onChangeText={setTrips} keyboardType="number-pad" placeholder="0" />
    <Field label="Note (optional)" value={note} onChangeText={setNote} multiline maxLength={1000} />
    <Button disabled={busy} onPress={save}>{busy ? 'Saving…' : 'Save shift'}</Button>
    {shift && (deleting ? <><Text style={ui.error}>Delete this shift? This cannot be undone.</Text><Button danger disabled={busy} onPress={remove}>Delete shift</Button><Button secondary onPress={() => setDeleting(false)}>Keep shift</Button></> : <Button secondary onPress={() => setDeleting(true)} icon="trash-outline">Delete shift</Button>)}
  </Dialog>;
}



