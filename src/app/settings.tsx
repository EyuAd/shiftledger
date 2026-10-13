import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { AppearancePreference, Ledger, currencies, currencyNames, decimalMoney, parseMoney, validateLedger } from '../domain';
import { useLedger } from '../store';
import { clearTracking, pauseTracking } from '../tracking';
import { exportCSV } from '../csv';
import { pickFile, saveFile } from '../files';
import { Dialog } from '../forms';
import { CloudPanel } from '../cloud-panel';
import { HelpPanel } from '../help-panel';
import { Button, Card, Choices, Field, Icon, Screen, useTheme } from '../ui';
export default function SettingsScreen() {
  const { colors, ui } = useTheme();
  const { ledger, demo, setDemo, mutate, notify } = useLedger(); const [restore, setRestore] = useState<Ledger | null>(null); const [reset, setReset] = useState(false); const [confirmation, setConfirmation] = useState(''); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  async function backup() { setError(''); setBusy(true); try { await saveFile(`shiftledger-backup-${new Date().toISOString().replace(/[:.]/g, '-')}.json`, JSON.stringify(ledger, null, 2), 'application/json'); notify('Backup prepared. Finish saving it in your chosen destination.'); } catch (e) { setError(e instanceof Error ? e.message : 'Backup failed.'); } finally { setBusy(false); } }
  async function restoreFile() { setError(''); setBusy(true); try { const text = await pickFile(); if (text) setRestore(validateLedger(JSON.parse(text))); } catch (e) { setError(e instanceof Error ? e.message : 'Restore failed.'); } finally { setBusy(false); } }
  async function confirmRestore() { if (!restore) return; setError(''); setBusy(true); try { if (!demo) await pauseTracking(); await mutate(() => restore); if (!demo) await clearTracking().catch(() => {}); setRestore(null); notify('Backup restored.'); } catch (e) { setError(e instanceof Error ? e.message : 'Restore failed.'); } finally { setBusy(false); } }
  async function clearRecords() { if (confirmation !== 'DELETE') return; setError(''); setBusy(true); try { if (!demo) await pauseTracking(); await mutate(l => ({ ...l, entries: [], shifts: [], fuelFills: [], activeShift: null })); if (!demo) await clearTracking().catch(() => {}); setReset(false); setConfirmation(''); notify('Records cleared. Your preferences were kept.'); } catch { setError('Could not clear records.'); } finally { setBusy(false); } }
  async function allCSV() { setError(''); setBusy(true); try { await saveFile('shiftledger-all-records.csv', exportCSV(ledger.entries, ledger.settings.currency), 'text/csv'); notify('All financial records exported.'); } catch (e) { setError(e instanceof Error ? e.message : 'Export failed.'); } finally { setBusy(false); } }
  return <Screen title="Settings" subtitle="Your business. Your preferences. Your data.">
    {error ? <Text accessibilityRole="alert" style={ui.error}>{error}</Text> : null}
    <Card style={{ backgroundColor: colors.mint, borderColor: colors.mintStrong }}><View style={ui.row}><Icon name="shield-checkmark-outline" /><View style={{ flex: 1, gap: 4 }}><Text style={ui.section}>{demo ? 'Demo workspace' : 'Your personal workspace'}</Text><Text style={ui.small}>{ledger.entries.length} records · {ledger.shifts.length} shifts · {ledger.fuelFills?.length ?? 0} fuel fills</Text></View></View><Text style={ui.subtitle}>Saved on this device. Export a full backup regularly so your hard work goes with you.</Text></Card>
    <AppearanceSettings />
    <Preferences key={JSON.stringify({ ...ledger.settings, appearance: undefined })} />
    <CloudPanel onRestore={setRestore} />
    <Card><View style={ui.row}><Icon name="folder-outline" /><Text style={ui.section}>Your records, in your hands</Text></View><Text style={ui.subtitle}>Export CSV for your accountant, or a full backup that also includes shifts, fuel fills, preferences, and any active timer (GPS must be resumed manually after restoring).</Text><View style={ui.wrap}><Button secondary disabled={busy || !ledger.entries.length} onPress={allCSV} icon="download-outline">Export all records</Button><Button disabled={busy} onPress={backup} icon="save-outline">Export full backup</Button><Button secondary disabled={busy} onPress={restoreFile} icon="refresh-outline">Restore from file</Button></View><Text style={ui.small}>Backups contain readable personal and financial information. Save them privately, away from this device. Restoring replaces your current records.</Text></Card>
    <HelpPanel />
    <Card><Text style={ui.section}>Explore & learn</Text><Text style={ui.subtitle}>Try sample earnings and expenses in a separate demo workspace.</Text><Button secondary disabled={busy} onPress={() => setDemo(!demo)}>{demo ? 'Exit demo workspace' : 'Explore demo workspace'}</Button></Card>
    <Card><Text style={{ color: colors.red, fontWeight: '600' }}>Clear records</Text><Text style={ui.subtitle}>Remove all financial records, shifts, fuel fills, and the active timer from this workspace. Export a backup first if you need to keep them.</Text><Button secondary disabled={busy} onPress={() => { setError(''); setConfirmation(''); setReset(true); }} icon="trash-outline">Clear this workspace</Button></Card>
    {restore && <Dialog busy={busy} title="Restore this backup?" onClose={() => setRestore(null)}><Text style={ui.text}>This backup contains {restore.entries.length} financial records and {restore.shifts.length} shifts in {restore.settings.currency} for {restore.settings.name || 'a driver'}.</Text><Text style={ui.error}>Restoring replaces the current workspace. Export your current full backup first if you need to preserve it.</Text>{error ? <Text accessibilityRole="alert" style={ui.error}>{error}</Text> : null}<Button disabled={busy} onPress={confirmRestore}>{busy ? 'Restoring…' : 'Replace workspace with backup'}</Button><Button secondary disabled={busy} onPress={() => setRestore(null)}>Cancel</Button></Dialog>}
    {reset && <Dialog busy={busy} title="Clear all records?" onClose={() => setReset(false)}><Text style={ui.error}>This cannot be undone. Exported files and any cloud backup are kept separately.</Text>{error ? <Text accessibilityRole="alert" style={ui.error}>{error}</Text> : null}<Field label="Type DELETE to confirm" value={confirmation} onChangeText={setConfirmation} autoCapitalize="characters" /><Button danger disabled={confirmation !== 'DELETE' || busy} onPress={clearRecords}>{busy ? 'Clearing…' : 'Clear records'}</Button><Button secondary disabled={busy} onPress={() => { setReset(false); setConfirmation(''); }}>Cancel</Button></Dialog>}
  </Screen>;
}
function AppearanceSettings() {
  const { ui, dark } = useTheme();
  const { ledger, mutate } = useLedger();
  const [error, setError] = useState('');
  const labels = { system: 'System', light: 'Light', dark: 'Dark' } as const;
  async function choose(value: string) {
    const appearance: AppearancePreference = value === 'Dark' ? 'dark' : value === 'Light' ? 'light' : 'system';
    setError('');
    try { await mutate(l => ({ ...l, settings: { ...l.settings, appearance } })); }
    catch { setError('Appearance could not be saved. Please try again.'); }
  }
  return <Card><View style={ui.row}><Icon name={dark ? 'moon-outline' : 'sunny-outline'} /><Text style={ui.section}>Appearance</Text></View><Text style={ui.subtitle}>Choose your look. System follows your device’s light or dark setting.</Text><Choices values={['System', 'Light', 'Dark']} value={labels[ledger.settings.appearance ?? 'system']} onChange={choose} /><Text style={ui.small}>Currently using {dark ? 'dark' : 'light'} mode · Changes save automatically.</Text>{error ? <Text accessibilityRole="alert" style={ui.error}>{error}</Text> : null}</Card>;
}
function Preferences() {
  const { colors, ui } = useTheme();
  const { ledger, mutate, notify } = useLedger(); const initial = ledger.settings;
  const [name, setName] = useState(initial.name); const [vehicle, setVehicle] = useState(initial.vehicle); const [currency, setCurrency] = useState(initial.currency); const [unit, setUnit] = useState(initial.unit); const [goal, setGoal] = useState(decimalMoney(initial.weeklyGoal)); const [rate, setRate] = useState(String(initial.reserveRate)); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  const locked = ledger.entries.length > 0 || ledger.shifts.length > 0 || !!ledger.activeShift;
  async function save() {
    setError(''); setBusy(true);
    try {
      if (!name.trim()) throw new Error('Enter your name.');
      if (!/^\d{1,3}(\.\d{1,2})?$/.test(rate) || Number(rate) > 100) throw new Error('Reserve percentage must be between 0 and 100.');
      const weeklyGoal = parseMoney(goal);
      await mutate(l => {
        if ((l.entries.length || l.shifts.length || l.activeShift) && currency !== l.settings.currency) throw new Error('Currency cannot change while records exist.');
        const factor = unit === l.settings.unit ? 1 : unit === 'km' ? 1.609344 : 1 / 1.609344;
        return { ...l, settings: { ...l.settings, name: name.trim(), vehicle: vehicle.trim(), currency, unit, weeklyGoal, reserveRate: Number(rate) }, shifts: l.shifts.map(s => ({ ...s, distance: s.distance * factor })) };
      }); notify('Preferences saved.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not save preferences.'); } finally { setBusy(false); }
  }
  return <Card><Text style={ui.section}>Driver & vehicle</Text>{error ? <Text accessibilityRole="alert" style={ui.error}>{error}</Text> : null}<View style={{ gap: 17 }}><Field label="Your name" value={name} onChangeText={setName} maxLength={60} /><Field label="Vehicle (optional)" value={vehicle} onChangeText={setVehicle} placeholder="Toyota Prius · My vehicle" maxLength={120} /><Text style={ui.label}>Currency</Text>{locked ? <View style={ui.row}><View style={ui.badge}><Text style={{ color: colors.green, fontWeight: '600' }}>{currency}</Text></View><Text style={[ui.small, { flex: 1 }]}>Fixed while records exist. Historical amounts are never converted or relabeled.</Text></View> : <Choices values={currencies} value={currency} onChange={setCurrency} />}<Text style={ui.small}>{currencyNames[currency]} · {currency}</Text><Text style={ui.label}>Distance unit</Text><Choices values={['km', 'mi']} value={unit} onChange={setUnit} /><Text style={ui.small}>Existing shift distances are converted when you change this unit.</Text><Field label={`Weekly operating profit goal (${currency})`} value={goal} onChangeText={setGoal} keyboardType="decimal-pad" /><Field label="Reserve percentage" value={rate} onChangeText={setRate} keyboardType="decimal-pad" /><Text style={ui.small}>Set aside a percentage of positive profit for taxes or savings. Choose your own rate; this app does not determine your tax liability.</Text><Button disabled={busy} onPress={save}>{busy ? 'Saving…' : 'Save preferences'}</Button></View></Card>;
}
