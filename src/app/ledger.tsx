import React, { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { randomUUID } from 'expo-crypto';
import { Entry, Period, categories, inPeriod, money, netEntry, payments, platforms } from '../domain';
import { exportCSV, importCSV, mergeEntries } from '../csv';
import { pickFile, saveFile } from '../files';
import { Dialog } from '../forms';
import { useLedger } from '../store';
import { useCurrentDate } from '../use-current-date';
import { Button, Card, Choices, Icon, Screen, useTheme } from '../ui';
import { PeriodPicker, RecordList } from '../components';

export default function LedgerScreen() {
  const { colors, ui, dark } = useTheme();
  const now = useCurrentDate();
  const { ledger, mutate, notify, setEditor } = useLedger();
  const [period, setPeriod] = useState<Period>('month');
  const [type, setType] = useState('All');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All categories');
  const [platform, setPlatform] = useState('All platforms');
  const [payment, setPayment] = useState('All payments');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [error, setError] = useState('');
  const [incoming, setIncoming] = useState<Entry[] | null>(null);
  const [busy, setBusy] = useState(false);
  const detailFilters = [category !== 'All categories' ? category : '', platform !== 'All platforms' ? platform : '', payment !== 'All payments' ? payment : ''].filter(Boolean);
  const hasFilters = !!query || type !== 'All' || detailFilters.length > 0;
  const entries = ledger.entries.filter(e => inPeriod(e.date, period, now)
    && (type === 'All' || e.type === (type === 'Earnings' ? 'income' : 'expense'))
    && (category === 'All categories' || e.category === category)
    && (platform === 'All platforms' || e.platform === platform)
    && (payment === 'All payments' || e.payment === payment)
    && `${e.note} ${e.platform} ${e.category} ${e.payment} ${e.date}`.toLowerCase().includes(query.trim().toLowerCase()));
  const earned = entries.filter(e => e.type === 'income').reduce((sum, e) => sum + netEntry(e), 0);
  const spent = entries.filter(e => e.type === 'expense').reduce((sum, e) => sum + e.amount, 0);
  function clearFilters() { setQuery(''); setType('All'); setCategory('All categories'); setPlatform('All platforms'); setPayment('All payments'); }
  function changeType(value: string) { setType(value); if (value === 'Earnings') setCategory('All categories'); if (value === 'Expenses') setPlatform('All platforms'); }
  async function exportRecords() { setBusy(true); setError(''); try { await saveFile('shiftledger-records.csv', exportCSV(entries, ledger.settings.currency), 'text/csv'); notify('CSV exported. It includes the current filters.'); } catch (e) { setError(e instanceof Error ? e.message : 'Export failed.'); } finally { setBusy(false); } }
  async function chooseImport() { setError(''); setBusy(true); try { const text = await pickFile(); if (text !== null) setIncoming(importCSV(text, ledger.settings.currency, randomUUID)); } catch (e) { setError(e instanceof Error ? e.message : 'Import failed.'); } finally { setBusy(false); } }
  async function confirmImport() { if (!incoming) return; setBusy(true); try { let added = 0; let skipped = 0; await mutate(l => { const result = mergeEntries(l.entries, incoming); added = result.added; skipped = result.skipped; return { ...l, entries: result.entries }; }); setIncoming(null); notify(`${added} records imported. ${skipped} duplicate IDs skipped.`); } catch (e) { setError(e instanceof Error ? e.message : 'Import failed.'); } finally { setBusy(false); } }
  const preview = incoming ? mergeEntries(ledger.entries, incoming) : null;
  return <Screen title="My ledger" subtitle="Every ride, every cost. One clear record." action={<View style={ui.row}><Button compact secondary disabled={busy || !entries.length} icon="arrow-down-outline" onPress={exportRecords}>Export</Button><Button compact secondary disabled={busy} icon="arrow-up-outline" onPress={chooseImport}>Import</Button></View>}>
    {error ? <Text accessibilityRole="alert" style={ui.error}>{error}</Text> : null}
    <View style={[ui.between, { flexWrap: 'wrap' }]}><PeriodPicker value={period} onChange={setPeriod} /><View style={ui.row}><Button compact secondary onPress={() => setEditor('expense')} icon="add">Expense</Button><Button compact onPress={() => setEditor('income')} icon="add">Earnings</Button></View></View>
    <Card>
      <View style={[ui.between, { flexWrap: 'wrap' }]}><Choices values={['All', 'Earnings', 'Expenses']} value={type} onChange={changeType} /><Pressable accessibilityRole="button" accessibilityLabel={detailFilters.length ? `Filters · ${detailFilters.length}` : 'Filters'} accessibilityState={{ expanded: filtersOpen }} onPress={() => setFiltersOpen(!filtersOpen)} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 44, paddingHorizontal: 12, borderRadius: 10, backgroundColor: filtersOpen || detailFilters.length ? colors.mint : colors.bg, opacity: pressed ? 0.7 : 1 })}><Icon name="options-outline" size={18} /><Text style={{ color: colors.green, fontSize: 13, fontWeight: '600' }}>{detailFilters.length ? `Filters · ${detailFilters.length}` : 'Filters'}</Text><Icon name={filtersOpen ? 'chevron-up' : 'chevron-down'} size={14} /></Pressable></View>
      <View style={[ui.row, { borderWidth: 1, borderColor: colors.border, borderRadius: 12, paddingHorizontal: 12, backgroundColor: colors.bg }]}><Icon name="search" color={colors.muted} size={18} /><TextInput keyboardAppearance={dark ? 'dark' : 'light'} autoCorrect={false} returnKeyType="search" accessibilityLabel="Search records" value={query} onChangeText={setQuery} placeholder="Search notes, dates, or records…" placeholderTextColor={colors.muted} style={{ minHeight: 48, paddingVertical: 12, flex: 1, minWidth: 0, color: colors.ink, fontSize: 14 }} />{query ? <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => setQuery('')} style={{ minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'center' }}><Icon name="close-circle" size={18} color={colors.muted} /></Pressable> : null}</View>
      {filtersOpen && <View style={{ gap: 15, padding: 16, backgroundColor: colors.bg, borderRadius: 14 }}>
        {type !== 'Expenses' && <View style={{ gap: 8 }}><Text style={ui.label}>Earnings platform</Text><Choices values={['All platforms', ...platforms]} value={platform} onChange={value => { setPlatform(value); if (value !== 'All platforms') setCategory('All categories'); }} /></View>}
        {type !== 'Earnings' && <View style={{ gap: 8 }}><Text style={ui.label}>Expense category</Text><Choices values={['All categories', ...categories]} value={category} onChange={value => { setCategory(value); if (value !== 'All categories') setPlatform('All platforms'); }} /></View>}
        <View style={{ gap: 8 }}><Text style={ui.label}>Payment method</Text><Choices values={['All payments', ...payments]} value={payment} onChange={setPayment} /></View>
      </View>}
      {hasFilters && <View style={[ui.between, { flexWrap: 'wrap' }]}><Text style={[ui.small, { flex: 1, minWidth: 120 }]}>{[type !== 'All' ? type : '', ...detailFilters, query ? `“${query}”` : ''].filter(Boolean).join(' · ')}</Text><Button compact secondary onPress={clearFilters}>Clear filters</Button></View>}
      <View style={ui.divider} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 16 }}>{[
        { label: 'Earnings after fees', value: earned, color: colors.green },
        { label: 'Expenses', value: spent, color: colors.ink },
        { label: 'Net total', value: earned - spent, color: earned - spent < 0 ? colors.red : colors.ink },
      ].map(stat => <View key={stat.label} style={{ flex: 1, minWidth: 120, gap: 5 }}><Text style={ui.small}>{stat.label}</Text><Text style={{ color: stat.color, fontSize: 19, fontWeight: '700', letterSpacing: -0.5, fontVariant: ['tabular-nums'] }}>{money(stat.value, ledger.settings.currency)}</Text></View>)}</View>
      <Text style={ui.small}>{entries.length} {entries.length === 1 ? 'record' : 'records'} {hasFilters ? `${entries.length === 1 ? 'matches' : 'match'} your filters` : 'in this period'}</Text>
      <RecordList entries={entries} repeatable emptyTitle={ledger.entries.length ? 'No matching records' : undefined} emptyDetail={ledger.entries.length ? 'Try another period or clear your filters to see more records.' : undefined} />
      <Text style={ui.small}>Tap a record to edit. Repeat fills in a new record for today so you can review and save it.</Text>
    </Card>
    <Text style={ui.small}>CSV exports include the current filters. Imports use the ShiftLedger format and skip existing IDs without overwriting records.</Text>
    {incoming && preview && <Dialog busy={busy} title="Review your import" onClose={() => setIncoming(null)}><Text style={ui.text}>{preview.added} new records will be added to your ledger. {preview.skipped} duplicate IDs will be skipped.</Text><Text style={ui.subtitle}>All records have passed validation. Review amounts and dates before confirming.</Text><RecordList interactive={false} entries={incoming.slice(0, 4)} />{error ? <Text accessibilityRole="alert" style={ui.error}>{error}</Text> : null}<Button disabled={busy || !preview.added} onPress={confirmImport}>{busy ? 'Importing…' : `Import ${preview.added} records`}</Button><Button secondary disabled={busy} onPress={() => setIncoming(null)}>Cancel</Button></Dialog>}
  </Screen>;
}
