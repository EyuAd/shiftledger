import React, { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { randomUUID } from 'expo-crypto';
import { Entry, Shift, categories, dateKey, decimalMoney, parseMoney, payments, platforms, validateEntry, validateShift } from './domain';
import { useLedger } from './store';
import { Button, Choices, Field, Icon, colors, ui } from './ui';
export function Dialog({ title, onClose, children }: React.PropsWithChildren<{ title: string; onClose: () => void }>) {
  return <Modal transparent animationType="fade" onRequestClose={onClose}><KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: '#102d2b88', padding: 16, alignItems: 'center', justifyContent: 'center' }}><View style={{ width: '100%', maxWidth: 570, maxHeight: '93%', backgroundColor: '#fff', borderRadius: 22, overflow: 'hidden' }}><View style={[ui.between, { padding: 22, borderBottomWidth: 1, borderBottomColor: colors.border }]}><Text accessibilityRole="header" style={ui.section}>{title}</Text><Pressable accessibilityRole="button" accessibilityLabel="Close dialog" onPress={onClose} style={{ padding: 7 }}><Icon name="close" color={colors.ink} /></Pressable></View><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 22, gap: 18 }}>{children}</ScrollView></View></KeyboardAvoidingView></Modal>;
}
export function EntryEditor() {
  const { editor, setEditor } = useLedger();
  if (!editor) return null;
  return <EntryForm key={typeof editor === 'string' ? editor : editor.id} entry={typeof editor === 'string' ? null : editor} type={typeof editor === 'string' ? editor : editor.type} onClose={() => setEditor(null)} />;
}
function EntryForm({ entry, type, onClose }: { entry: Entry | null; type: Entry['type']; onClose: () => void }) {
  const { ledger, mutate, notify } = useLedger();
  const [date, setDate] = useState(entry?.date ?? dateKey()); const [platform, setPlatform] = useState(entry?.platform || 'Uber');
  const [category, setCategory] = useState(entry?.category || 'Fuel'); const [payment, setPayment] = useState(entry?.payment ?? 'Cash');
  const [amount, setAmount] = useState(entry ? decimalMoney(entry.amount) : ''); const [fees, setFees] = useState(entry ? decimalMoney(entry.fees) : '');
  const [tips, setTips] = useState(entry ? decimalMoney(entry.tips) : ''); const [note, setNote] = useState(entry?.note ?? '');
  const [error, setError] = useState(''); const [busy, setBusy] = useState(false); const [deleting, setDeleting] = useState(false);
  async function save() {
    setError(''); setBusy(true);
    try {
      const e: Entry = { id: entry?.id ?? randomUUID(), type, date, platform: type === 'income' ? platform : '', category: type === 'expense' ? category : '', amount: parseMoney(amount), fees: type === 'income' ? parseMoney(fees || '0') : 0, tips: type === 'income' ? parseMoney(tips || '0') : 0, payment, note };
      validateEntry(e);
      if (date > dateKey()) throw new Error('Records cannot be dated in the future.');
      await mutate(l => ({ ...l, entries: entry ? l.entries.map(item => item.id === e.id ? e : item) : [...l.entries, e] }));
      notify(entry ? 'Record updated.' : type === 'income' ? 'Earnings saved.' : 'Expense saved.'); onClose();
    } catch (e) { setError(e instanceof Error ? e.message : 'Record could not be saved.'); } finally { setBusy(false); }
  }
  async function remove() {
    setBusy(true); try { await mutate(l => ({ ...l, entries: l.entries.filter(e => e.id !== entry?.id) })); notify('Record deleted.'); onClose(); } catch { setError('Deletion failed. Please try again.'); } finally { setBusy(false); }
  }
  return <Dialog title={`${entry ? 'Edit' : 'Add'} ${type === 'income' ? 'earnings' : 'expense'}`} onClose={onClose}>
    <Text style={ui.subtitle}>{type === 'income' ? 'Record one ride or a daily platform total. Enter gross earnings before platform fees, excluding tips.' : 'Track a business cost. It will be deducted from your operating profit.'}</Text>
    {error ? <Text accessibilityRole="alert" style={ui.error}>{error}</Text> : null}
    <Field label={`Amount (${ledger.settings.currency})`} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="0.00" />
    {type === 'income' ? <><Text style={ui.label}>Platform</Text><Choices values={platforms} value={platform} onChange={setPlatform} /><View style={{ gap: 16 }}><Field label="Platform fees (amount)" value={fees} onChangeText={setFees} keyboardType="decimal-pad" placeholder="0.00" /><Field label="Tips (additional to gross earnings)" value={tips} onChangeText={setTips} keyboardType="decimal-pad" placeholder="0.00" /></View></> : <><Text style={ui.label}>Category</Text><Choices values={categories} value={category} onChange={setCategory} /></>}
    <Field label="Date (YYYY-MM-DD)" value={date} onChangeText={setDate} placeholder="2026-10-07" maxLength={10} />
    <Text style={ui.label}>Payment method</Text><Choices values={payments} value={payment} onChange={setPayment} />
    <Field label="Note (optional)" value={note} onChangeText={setNote} multiline maxLength={1000} placeholder="Airport trips, fuel receipt, or other details…" />
    <Button onPress={save} disabled={busy} icon="checkmark">{busy ? 'Saving…' : 'Save record'}</Button>
    {entry && <>{deleting ? <View style={{ gap: 12 }}><Text style={ui.error}>Delete this record? This changes your reports and cannot be undone.</Text><Button danger disabled={busy} onPress={remove}>Delete record</Button><Button secondary onPress={() => setDeleting(false)}>Keep record</Button></View> : <Button secondary onPress={() => setDeleting(true)} icon="trash-outline">Delete record</Button>}</>}
  </Dialog>;
}
export function ShiftForm({ shift, finishing, onClose }: { shift?: Shift; finishing?: boolean; onClose: () => void }) {
  const { ledger, mutate, notify } = useLedger(); const active = finishing ? ledger.activeShift : null;
  const [elapsed] = useState(() => active ? Math.max(1, Math.min(1440, Math.round((Date.now() - Date.parse(active.startedAt)) / 60000))) : 0);
  const [date, setDate] = useState(shift?.date ?? (active ? dateKey(new Date(active.startedAt)) : dateKey()));
  const [platform, setPlatform] = useState(shift?.platform ?? active?.platform ?? 'Uber');
  const [hours, setHours] = useState(shift ? String(shift.minutes / 60) : active ? (elapsed / 60).toFixed(2) : '');
  const [distance, setDistance] = useState(shift ? String(shift.distance) : ''); const [trips, setTrips] = useState(shift ? String(shift.trips) : '');
  const [note, setNote] = useState(shift?.note ?? ''); const [error, setError] = useState(''); const [busy, setBusy] = useState(false); const [deleting, setDeleting] = useState(false);
  async function save() {
    setError(''); setBusy(true);
    try {
      if (!/^\d+(\.\d+)?$/.test(hours) || (distance && !/^\d+(\.\d+)?$/.test(distance)) || (trips && !/^\d+$/.test(trips))) throw new Error('Enter valid numbers for hours, distance, and trips.');
      const s: Shift = { id: shift?.id ?? randomUUID(), date, platform, minutes: Math.round(Number(hours) * 60), distance: Number(distance || '0'), trips: Number(trips || '0'), note };
      validateShift(s); if (date > dateKey()) throw new Error('Shifts cannot be dated in the future.');
      await mutate(l => ({ ...l, activeShift: finishing ? null : l.activeShift, shifts: shift ? l.shifts.map(item => item.id === s.id ? s : item) : [...l.shifts, s] }));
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
    <Field label="Completed trips" value={trips} onChangeText={setTrips} keyboardType="number-pad" placeholder="0" />
    <Field label="Note (optional)" value={note} onChangeText={setNote} multiline maxLength={1000} />
    <Button disabled={busy} onPress={save}>{busy ? 'Saving…' : 'Save shift'}</Button>
    {shift && (deleting ? <><Text style={ui.error}>Delete this shift? This cannot be undone.</Text><Button danger disabled={busy} onPress={remove}>Delete shift</Button><Button secondary onPress={() => setDeleting(false)}>Keep shift</Button></> : <Button secondary onPress={() => setDeleting(true)} icon="trash-outline">Delete shift</Button>)}
  </Dialog>;
}
