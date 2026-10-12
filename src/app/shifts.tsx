import React, { useEffect, useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { Period, Shift, inPeriod, platforms } from '../domain';
import { useLedger } from '../store';
import { Dialog, ShiftForm } from '../forms';
import { Button, Card, Choices, Empty, Icon, Screen, useTheme } from '../ui';
import { PeriodPicker } from '../components';
import { GpsPanel } from '../gps-panel';
import { pauseTracking, startTracking } from '../tracking';
export default function ShiftsScreen() {
  const { colors, ui } = useTheme();
  const { ledger, demo, mutate, notify } = useLedger(); const [period, setPeriod] = useState<Period>('week'); const [form, setForm] = useState<Shift | 'new' | 'finish' | null>(null); const [starting, setStarting] = useState(false); const [platform, setPlatform] = useState('Uber'); const [error, setError] = useState(''); const [busy, setBusy] = useState(false); const [now, setNow] = useState(() => Date.now());
  const [mode, setMode] = useState(Platform.OS === 'web' ? 'Manual distance' : 'GPS distance');
  const [gpsDistance, setGpsDistance] = useState<number | undefined>();
  async function finish() {
    setBusy(true); setError('');
    try { const gps = demo ? null : await pauseTracking(); setGpsDistance(gps?.session === ledger.activeShift?.startedAt ? gps!.km / (ledger.settings.unit === 'mi' ? 1.609344 : 1) : undefined); setForm('finish'); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not pause GPS. Try again.'); }
    finally { setBusy(false); }
  }
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 15000); return () => clearInterval(timer); }, []);
  const shifts = ledger.shifts.filter(s => inPeriod(s.date, period)); const minutes = shifts.reduce((t, s) => t + s.minutes, 0); const distance = shifts.reduce((t, s) => t + s.distance, 0);
  const elapsed = ledger.activeShift ? Math.max(0, Math.floor((now - Date.parse(ledger.activeShift.startedAt)) / 60000)) : 0;
  async function start() { setBusy(true); setError(''); const startedAt = new Date().toISOString(); try { await mutate(l => { if (l.activeShift) throw new Error('A shift is already running.'); return { ...l, activeShift: { startedAt, platform } }; }); setStarting(false); if (mode === 'GPS distance' && !demo) await startTracking(startedAt); notify(mode === 'GPS distance' && !demo ? 'Shift started with GPS. Check the distance indicator before driving.' : 'Shift timer started. Enter distance when you finish.'); } catch (e) { setError(e instanceof Error ? e.message : 'Could not start shift.'); } finally { setBusy(false); } }
  return <Screen title="Shift log" subtitle="Track your time and distance. Understand what each hour earns." action={<Button compact secondary onPress={() => setForm('new')} icon="add">Log past shift</Button>}>
    {error ? <Text style={ui.error}>{error}</Text> : null}
    <Card style={{ backgroundColor: colors.mint, padding: 24 }}><View style={[ui.between, { flexWrap: 'wrap' }]}><View style={[ui.row, { flexShrink: 1 }]}><View style={{ width: 48, height: 48, borderRadius: 16, backgroundColor: colors.mintStrong, alignItems: 'center', justifyContent: 'center' }}><Icon name="time-outline" size={26} /></View><View style={{ gap: 4, flexShrink: 1 }}><Text style={ui.section}>{ledger.activeShift ? `${ledger.activeShift.platform} shift in progress` : 'Ready for your next shift?'}</Text><Text style={ui.subtitle}>{ledger.activeShift ? `${Math.floor(elapsed / 60)}h ${elapsed % 60}m elapsed · Includes waiting time` : 'Start your shift with GPS or enter distance manually.'}</Text></View></View><Button disabled={busy} onPress={() => ledger.activeShift ? void finish() : setStarting(true)} icon={ledger.activeShift ? 'stop-circle-outline' : 'play-outline'}>{ledger.activeShift ? 'Finish shift' : 'Start shift'}</Button></View></Card>
    <GpsPanel />
    <PeriodPicker value={period} onChange={setPeriod} />
    <View style={ui.wrap}>{[{ label: 'Working hours', value: `${(minutes / 60).toFixed(1)} h` }, { label: 'Business distance', value: `${distance.toFixed(1)} ${ledger.settings.unit}` }, { label: 'Completed trips', value: String(shifts.reduce((t, s) => t + s.trips, 0)) }].map(s => <Card key={s.label} style={{ flex: 1, minWidth: 145 }}><Text style={ui.label}>{s.label}</Text><Text style={{ color: colors.ink, fontWeight: '700', fontSize: 28 }}>{s.value}</Text></Card>)}</View>
    <Card><Text style={ui.section}>Completed shifts</Text>{shifts.length ? [...shifts].sort((a, b) => b.date.localeCompare(a.date)).map((s, i) => <Pressable accessibilityRole="button" accessibilityLabel={`Edit ${s.platform} shift on ${s.date}`} onPress={() => setForm(s)} key={s.id} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 13, paddingVertical: 17, borderTopWidth: i ? 1 : 0, borderTopColor: colors.border, opacity: pressed ? 0.6 : 1 })}><Icon name="car-outline" size={24} /><View style={{ flex: 1, gap: 4 }}><Text style={{ color: colors.ink, fontWeight: '600' }}>{s.platform} · {s.date}</Text><Text style={ui.small}>{(s.minutes / 60).toFixed(1)} hours · {s.distance.toFixed(1)} {ledger.settings.unit} · {s.trips} trips</Text>{s.note ? <Text style={ui.small}>{s.note}</Text> : null}</View><Icon name="chevron-forward" size={17} color={colors.muted} /></Pressable>) : <Empty title="Your next shift starts here" detail="Track a shift or add a past one to calculate profit per hour and distance." />}</Card>
    {starting && <Dialog title="Start a shift" onClose={() => setStarting(false)}><Text style={ui.subtitle}>Pick the main platform for this shift. Earnings are recorded separately.</Text><Choices values={platforms} value={platform} onChange={setPlatform} />{!demo && Platform.OS !== 'web' && <><Choices values={['GPS distance', 'Manual distance']} value={mode} onChange={setMode} /><Text style={ui.small}>GPS needs location permission, including access while using other apps. Pause GPS for personal driving. Your distance stays on this phone.</Text></>}<Button disabled={busy} onPress={start}>{busy ? 'Starting…' : 'Start timer'}</Button></Dialog>}
    {form && <ShiftForm shift={typeof form === 'object' ? form : undefined} finishing={form === 'finish'} initialDistance={form === 'finish' ? gpsDistance : undefined} onClose={() => setForm(null)} />}
  </Screen>;
}

