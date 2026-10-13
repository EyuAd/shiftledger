import React, { useEffect, useState } from 'react';
import { AppState, Platform, Pressable, Text, View } from 'react-native';
import { Period, Shift, dateKey, inPeriod, platforms } from '../domain';
import { useLedger } from '../store';
import { Dialog, ShiftForm } from '../forms';
import { Button, Card, Choices, Empty, Icon, Screen, useTheme } from '../ui';
import { PeriodPicker } from '../components';
import { GpsPanel } from '../gps-panel';
import { pauseTracking, startTracking } from '../tracking';

export default function ShiftsScreen() {
  const { colors, ui } = useTheme();
  const { ledger, demo, mutate, notify } = useLedger();
  const [period, setPeriod] = useState<Period>('week');
  const [form, setForm] = useState<Shift | 'new' | 'finish' | null>(null);
  const [starting, setStarting] = useState(false);
  const [platform, setPlatform] = useState(ledger.shifts.at(-1)?.platform ?? 'Uber');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [mode, setMode] = useState(Platform.OS === 'web' ? 'Manual distance' : 'GPS distance');
  const [gpsDistance, setGpsDistance] = useState<number | undefined>();
  const [limit, setLimit] = useState(30);
  async function finish() {
    if (busy) return;
    setBusy(true); setError('');
    try {
      const gps = demo ? null : await pauseTracking();
      setGpsDistance(gps?.session === ledger.activeShift?.startedAt ? gps!.km / (ledger.settings.unit === 'mi' ? 1.609344 : 1) : undefined);
      setForm('finish');
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not pause GPS. Try again.'); }
    finally { setBusy(false); }
  }
  useEffect(() => {
    const refresh = () => setNow(Date.now());
    const timer = setInterval(refresh, 15000);
    const sub = AppState.addEventListener('change', status => { if (status === 'active') refresh(); });
    return () => { clearInterval(timer); sub.remove(); };
  }, []);
  const shifts = ledger.shifts.filter(s => inPeriod(s.date, period)).sort((a, b) => b.date.localeCompare(a.date));
  const minutes = shifts.reduce((t, s) => t + s.minutes, 0);
  const distance = shifts.reduce((t, s) => t + s.distance, 0);
  const elapsed = ledger.activeShift ? Math.max(0, Math.floor((now - Date.parse(ledger.activeShift.startedAt)) / 60000)) : 0;
  const periodLabel = period === 'week' ? 'this week' : period === 'month' ? 'this month' : 'so far';
  async function start() {
    if (busy) return;
    setBusy(true); setError('');
    const startedAt = new Date().toISOString();
    try {
      await mutate(l => {
        if (l.activeShift) throw new Error('A shift is already running.');
        return { ...l, activeShift: { startedAt, platform } };
      });
      setNow(Date.now()); setStarting(false);
      if (mode === 'GPS distance' && !demo && Platform.OS !== 'web') {
        try {
          await startTracking(startedAt);
          notify('Shift started with GPS. Check the distance indicator before driving.');
        } catch (e) {
          setError(`Your shift timer is running. ${e instanceof Error ? e.message : 'GPS could not start. Enter distance manually when you finish.'}`);
        }
      } else notify('Shift timer started. Enter distance when you finish.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not start shift.'); }
    finally { setBusy(false); }
  }
  return <Screen title="Shift log" subtitle="Track your time and distance. Understand what each hour earns." action={<Button compact secondary onPress={() => setForm('new')} icon="add">Log past shift</Button>}>
    {error && !starting ? <Text accessibilityRole="alert" style={ui.error}>{error}</Text> : null}
    <Card style={{ backgroundColor: colors.mint, padding: 24, gap: 20 }}>
      <View style={[ui.row, { alignItems: 'flex-start' }]}>
        <View style={{ width: 48, height: 48, borderRadius: 16, backgroundColor: colors.mintStrong, alignItems: 'center', justifyContent: 'center' }}><Icon name={ledger.activeShift ? 'time-outline' : 'play-outline'} size={26} /></View>
        <View style={{ flex: 1, gap: 5 }}><Text style={ui.section}>{ledger.activeShift ? `${ledger.activeShift.platform} shift in progress` : 'Ready for your next shift?'}</Text><Text style={ui.subtitle}>{ledger.activeShift ? 'Working time includes waiting for rides.' : 'One tap starts your timer. Add earnings separately as you go.'}</Text></View>
      </View>
      {ledger.activeShift && <View style={{ gap: 7 }}><Text accessibilityLabel={`${Math.floor(elapsed / 60)} hours ${elapsed % 60} minutes elapsed`} style={{ color: colors.ink, fontSize: 44, fontWeight: '700', letterSpacing: -1.5, fontVariant: ['tabular-nums'] }}>{Math.floor(elapsed / 60)}<Text style={{ fontSize: 21, color: colors.muted }}>h </Text>{String(elapsed % 60).padStart(2, '0')}<Text style={{ fontSize: 21, color: colors.muted }}>m</Text></Text><Text style={ui.small}>Started {new Date(ledger.activeShift.startedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}{dateKey(new Date(ledger.activeShift.startedAt)) !== dateKey() ? ` · ${dateKey(new Date(ledger.activeShift.startedAt))}` : ''}</Text></View>}
      {elapsed >= 1440 && <Text style={{ color: colors.amber, fontSize: 13, lineHeight: 20 }}>This timer has been running for more than 24 hours. Review your actual working hours before saving the shift.</Text>}
      <Button disabled={busy} onPress={() => ledger.activeShift ? void finish() : (setError(''), setStarting(true))} icon={ledger.activeShift ? 'stop-circle-outline' : 'play-outline'}>{busy ? 'Please wait…' : ledger.activeShift ? 'Finish shift' : 'Start shift'}</Button>
      <Text style={[ui.small, { textAlign: 'center' }]}>{ledger.activeShift ? 'Finish, review your totals, then save.' : 'Set up your shift while safely parked.'}</Text>
    </Card>
    <GpsPanel />
    <View style={{ gap: 14 }}><View style={[ui.between, { flexWrap: 'wrap' }]}><Text style={ui.section}>Your driving at a glance</Text><Text style={ui.small}>{shifts.length} saved {shifts.length === 1 ? 'shift' : 'shifts'} {periodLabel}</Text></View><PeriodPicker value={period} onChange={value => { setPeriod(value); setLimit(30); }} /></View>
    <View style={ui.wrap}>{[
      { label: 'Working hours', value: `${(minutes / 60).toFixed(1)} h`, icon: 'time-outline' as const },
      { label: 'Business distance', value: `${distance.toFixed(1)} ${ledger.settings.unit}`, icon: 'navigate-outline' as const },
      { label: 'Completed trips', value: String(shifts.reduce((t, s) => t + s.trips, 0)), icon: 'car-outline' as const },
    ].map(stat => <Card key={stat.label} style={{ flex: 1, minWidth: 135, padding: 18, gap: 12 }}><Icon name={stat.icon} size={20} /><Text style={ui.label}>{stat.label}</Text><Text adjustsFontSizeToFit numberOfLines={1} style={{ color: colors.ink, fontWeight: '700', fontSize: 28, fontVariant: ['tabular-nums'] }}>{stat.value}</Text></Card>)}</View>
    {ledger.activeShift && <Text style={ui.small}>These totals include saved shifts. Your current shift appears here after you finish it.</Text>}
    <Card><View style={ui.between}><Text style={ui.section}>Completed shifts</Text>{shifts.length > 0 && <Text style={ui.small}>Tap to edit</Text>}</View>
      {shifts.length ? shifts.slice(0, limit).map((shift, i) => <Pressable accessibilityRole="button" accessibilityLabel={`Edit ${shift.platform} shift on ${shift.date}`} onPress={() => setForm(shift)} key={shift.id} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 16, borderTopWidth: i ? 1 : 0, borderTopColor: colors.border, opacity: pressed ? 0.6 : 1 })}>
        <View style={{ width: 40, height: 40, borderRadius: 13, backgroundColor: colors.bg, justifyContent: 'center', alignItems: 'center' }}><Icon name="car-outline" size={22} /></View>
        <View style={{ flex: 1, gap: 5 }}><Text style={{ color: colors.ink, fontWeight: '600' }}>{shift.platform} · {shift.date}</Text><Text style={ui.small}>{(shift.minutes / 60).toFixed(1)} hours · {shift.distance.toFixed(1)} {ledger.settings.unit} · {shift.trips} {shift.trips === 1 ? 'trip' : 'trips'}</Text>{shift.note ? <Text numberOfLines={2} style={ui.small}>{shift.note}</Text> : null}</View><Icon name="chevron-forward" size={17} color={colors.muted} />
      </Pressable>) : <Empty title={ledger.shifts.length ? 'No shifts in this period' : 'Your next shift starts here'} detail={ledger.shifts.length ? 'Choose another period or log a past shift to add it here.' : 'Track a shift or add a past one to calculate profit per hour and distance.'} action={<Button secondary compact onPress={() => setForm('new')}>Add a shift</Button>} />}
      {shifts.length > limit && <Button secondary onPress={() => setLimit(value => value + 30)}>Show older shifts</Button>}
    </Card>
    {starting && <Dialog title="Start a shift" onClose={() => setStarting(false)} busy={busy}>
      <Text style={ui.subtitle}>Pick the main platform for this shift. Earnings are recorded separately.</Text>
      {error ? <Text accessibilityRole="alert" style={ui.error}>{error}</Text> : null}
      <Text style={ui.label}>Main platform</Text><Choices values={platforms} value={platform} onChange={setPlatform} />
      {!demo && Platform.OS !== 'web' && <><Text style={ui.label}>How will you measure distance?</Text><Choices values={['GPS distance', 'Manual distance']} value={mode} onChange={setMode} />
        <View style={{ backgroundColor: mode === 'GPS distance' ? colors.mint : colors.bg, borderRadius: 16, padding: 16, gap: 7 }}><Text style={{ color: colors.ink, fontWeight: '600' }}>{mode === 'GPS distance' ? 'Automatic tracking, with your permission' : 'Use your odometer'}</Text><Text style={ui.small}>{mode === 'GPS distance' ? 'ShiftLedger uses precise location, including in the background, to estimate business distance while your screen is locked or another app is open. Choose “Allow all the time” when prompted.' : 'Note your starting odometer. When you finish, enter the difference and exclude personal driving.'}</Text>{mode === 'GPS distance' && <Text style={ui.small}>Pause for personal driving. Only the latest fix and distance total stay on this device; no route history is saved. You can finish with a manual distance if GPS is unavailable.</Text>}</View>
      </>}
      {(demo || Platform.OS === 'web') && <Text style={ui.small}>Note your starting odometer. Enter your business distance when you finish this shift.</Text>}
      <Button disabled={busy} onPress={start} icon="play-outline">{busy ? 'Starting…' : 'Start timer'}</Button>
    </Dialog>}
    {form && <ShiftForm shift={typeof form === 'object' ? form : undefined} finishing={form === 'finish'} initialDistance={form === 'finish' ? gpsDistance : undefined} onClose={() => setForm(null)} />}
  </Screen>;
}

