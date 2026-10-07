import React, { useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { randomUUID } from 'expo-crypto';
import { Entry, Period, inPeriod, money, netEntry } from '../domain';
import { exportCSV, importCSV, mergeEntries } from '../csv';
import { pickFile, saveFile } from '../files';
import { Dialog } from '../forms';
import { useLedger } from '../store';
import { Button, Card, Choices, Icon, Screen, colors, ui } from '../ui';
import { PeriodPicker, RecordList } from '../components';
export default function LedgerScreen() {
  const { ledger, mutate, notify, setEditor } = useLedger(); const [period, setPeriod] = useState<Period>('month'); const [type, setType] = useState('All'); const [query, setQuery] = useState(''); const [error, setError] = useState(''); const [incoming, setIncoming] = useState<Entry[] | null>(null); const [busy, setBusy] = useState(false);
  const entries = ledger.entries.filter(e => inPeriod(e.date, period) && (type === 'All' || e.type === (type === 'Earnings' ? 'income' : 'expense')) && `${e.note} ${e.platform} ${e.category} ${e.payment} ${e.date}`.toLowerCase().includes(query.toLowerCase()));
  async function exportRecords() { try { await saveFile('shiftledger-records.csv', exportCSV(entries, ledger.settings.currency), 'text/csv'); notify('CSV exported. It includes the current filters.'); } catch (e) { setError(e instanceof Error ? e.message : 'Export failed.'); } }
  async function chooseImport() { setError(''); try { const text = await pickFile(); if (text !== null) setIncoming(importCSV(text, ledger.settings.currency, randomUUID)); } catch (e) { setError(e instanceof Error ? e.message : 'Import failed.'); } }
  async function confirmImport() { if (!incoming) return; setBusy(true); try { let added = 0; let skipped = 0; await mutate(l => { const result = mergeEntries(l.entries, incoming); added = result.added; skipped = result.skipped; return { ...l, entries: result.entries }; }); setIncoming(null); notify(`${added} records imported. ${skipped} duplicate IDs skipped.`); } catch (e) { setError(e instanceof Error ? e.message : 'Import failed.'); } finally { setBusy(false); } }
  const preview = incoming ? mergeEntries(ledger.entries, incoming) : null;
  return <Screen title="My ledger" subtitle="Every ride, every cost. One clear record." action={<View style={ui.row}><Button compact secondary icon="arrow-down-outline" onPress={exportRecords}>Export</Button><Button compact secondary icon="arrow-up-outline" onPress={chooseImport}>Import</Button></View>}>
    {error ? <Text accessibilityRole="alert" style={ui.error}>{error}</Text> : null}
    <View style={[ui.between, { flexWrap: 'wrap' }]}><PeriodPicker value={period} onChange={setPeriod} /><View style={ui.row}><Button compact secondary onPress={() => setEditor('expense')} icon="add">Expense</Button><Button compact onPress={() => setEditor('income')} icon="add">Earnings</Button></View></View>
    <Card><View style={[ui.between, { flexWrap: 'wrap' }]}><Choices values={['All', 'Earnings', 'Expenses']} value={type} onChange={setType} /><View style={[ui.row, { borderWidth: 1, borderColor: colors.border, borderRadius: 12, paddingHorizontal: 12, minWidth: 210 }]}><Icon name="search" color={colors.muted} size={18} /><TextInput accessibilityLabel="Search records" value={query} onChangeText={setQuery} placeholder="Search your records…" placeholderTextColor={colors.muted} style={{ paddingVertical: 12, flex: 1, color: colors.ink, fontSize: 14 }} /></View></View><View style={ui.divider} /><View style={ui.between}><Text style={ui.small}>{entries.length} records</Text><Text style={ui.small}>Net total: {money(entries.reduce((sum, e) => sum + netEntry(e), 0), ledger.settings.currency)}</Text></View><RecordList entries={entries} /><Text style={ui.small}>Earnings are shown after platform fees, including tips. Tap any record to edit it.</Text></Card>
    <Text style={ui.small}>CSV imports use the ShiftLedger format. Export records to get the column template. Existing IDs are skipped; imports never overwrite records.</Text>
    {incoming && preview && <Dialog title="Review your import" onClose={() => setIncoming(null)}><Text style={ui.text}>{preview.added} new records will be added to your ledger. {preview.skipped} duplicate IDs will be skipped.</Text><Text style={ui.subtitle}>All records have passed validation. Review amounts and dates before confirming.</Text><RecordList interactive={false} entries={incoming.slice(0, 4)} /><Button disabled={busy} onPress={confirmImport}>{busy ? 'Importing…' : `Import ${preview.added} records`}</Button><Button secondary onPress={() => setIncoming(null)}>Cancel</Button></Dialog>}
  </Screen>;
}
