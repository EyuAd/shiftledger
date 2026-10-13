import React, { useEffect, useState } from 'react';
import { AppState, Linking, Platform, Text, View } from 'react-native';
import { Tracking } from './distance';
import { pauseTracking, startTracking, trackingStatus } from './tracking';
import { useLedger } from './store';
import { Dialog } from './forms';
import { Button, Card, Disclosure, Icon, useTheme } from './ui';

export function GpsPanel() {
  const { ledger, demo } = useLedger();
  if (!ledger.activeShift) return null;
  return <GpsSessionPanel key={`${demo ? 'demo' : 'personal'}-${ledger.activeShift.startedAt}`} />;
}

function GpsSessionPanel() {
  const { colors, ui } = useTheme();
  const { ledger, demo } = useLedger();
  const session = ledger.activeShift?.startedAt;
  const [state, setState] = useState<Tracking | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(true);
  const [consent, setConsent] = useState(false);
  useEffect(() => {
    let mounted = true;
    let refreshing = false;
    async function refresh() {
      if (refreshing) return;
      refreshing = true;
      try {
        const next = demo ? null : await trackingStatus();
        if (mounted) { setNow(Date.now()); setState(next?.session === session ? next : null); }
      } catch {
        if (mounted) setError('Could not read GPS status. Check your distance manually before saving.');
      } finally { refreshing = false; if (mounted) setChecking(false); }
    }
    void refresh();
    const timer = setInterval(() => { if (AppState.currentState === 'active') void refresh(); }, 5000);
    const sub = AppState.addEventListener('change', status => { if (status === 'active') void refresh(); });
    return () => { mounted = false; clearInterval(timer); sub.remove(); };
  }, [session, demo]);
  async function toggle() {
    if (!session || demo || busy) return;
    setBusy(true); setError('');
    try {
      if (state?.running) await pauseTracking(); else await startTracking(session);
      setState(await trackingStatus()); setNow(Date.now());
    } catch (e) { setError(e instanceof Error ? e.message : 'GPS could not start. Enter distance manually.'); }
    finally { setBusy(false); setConsent(false); }
  }
  async function openSettings() {
    try { await Linking.openSettings(); }
    catch { setError('Open your phone’s Settings, find ShiftLedger, then check Location permissions.'); }
  }
  if (!session) return null;
  const unavailable = demo || Platform.OS === 'web';
  const distance = (state?.km ?? 0) / (ledger.settings.unit === 'mi' ? 1.609344 : 1);
  const stale = !!state?.running && now - (state.lastSeen ?? state.since) > 120000;
  const issue = error || state?.error;
  const status = checking ? 'Checking GPS status…' : unavailable ? 'Manual distance' : state?.running
    ? stale ? 'Signal interrupted' : state.last ? 'Tracking business distance' : 'Waiting for a GPS fix'
    : state ? 'GPS paused · distance saved' : 'GPS is off';
  return <Card style={{ backgroundColor: colors.navy, padding: 24, gap: 22 }}>
    <View style={ui.between}>
      <Text style={[ui.label, { color: '#BCD0DB', letterSpacing: 1.5, flexShrink: 1 }]}>BUSINESS DISTANCE</Text>
      <Icon name="navigate-outline" color="#7BE0BB" />
    </View>
    <View style={{ gap: 12 }}>
      {unavailable ? <Text style={{ color: '#fff', fontSize: 28, lineHeight: 35, fontWeight: '700', letterSpacing: -0.5 }}>Your odometer, your distance.</Text>
        : <Text adjustsFontSizeToFit numberOfLines={1} style={{ color: '#fff', fontSize: 60, letterSpacing: -2, fontWeight: '700', fontVariant: ['tabular-nums'] }}>{distance.toFixed(2)} <Text style={{ fontSize: 24, color: '#BCD0DB', letterSpacing: 0 }}>{ledger.settings.unit}</Text></Text>}
      <View style={ui.row}>
        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: stale || issue ? '#F1BF67' : state?.running ? '#7BE0BB' : '#BCD0DB' }} />
        <Text accessibilityLiveRegion="polite" style={{ color: '#D9E5EC', flexShrink: 1, fontSize: 14 }}>{status}</Text>
      </View>
      <Text style={{ color: '#BCD0DB', lineHeight: 20, fontSize: 12 }}>{unavailable
        ? demo ? 'GPS is disabled in the demo workspace.' : 'Automatic GPS is available in the installed mobile app. Use manual distance here.'
        : state?.running ? 'Pause for personal driving. Your shift timer keeps running while GPS is paused.'
          : 'Resume GPS before driving, or enter your business distance when you finish.'}</Text>
    </View>
    <Button secondary disabled={busy || checking || unavailable} onPress={() => state ? void toggle() : setConsent(true)} icon={state?.running ? 'pause-outline' : 'navigate-outline'}>{busy ? 'Updating…' : state?.running ? 'Pause GPS' : 'Enable / resume GPS'}</Button>
    {issue ? <View style={{ gap: 10 }}><Text accessibilityRole="alert" style={ui.error}>{issue}</Text>{!unavailable && <Button secondary compact onPress={openSettings} icon="settings-outline">Open phone settings</Button>}</View> : null}
    {(stale || !!state?.gaps) && <View style={{ backgroundColor: colors.amberBg, borderRadius: 14, padding: 14, gap: 5 }}><Text style={{ color: colors.amber, fontWeight: '700', fontSize: 13 }}>Review your distance before saving</Text><Text style={[ui.small, { color: colors.amber }]}>Weak signal or unusual readings can leave distance out. Compare the final total with your odometer and exclude personal driving.</Text></View>}
    {!unavailable && <View style={{ backgroundColor: colors.surface, borderRadius: 16, paddingHorizontal: 14 }}><Disclosure title="GPS tips & privacy">
      <Text style={ui.small}>Allow location all the time and precise location to track with the screen locked or while using another app. GPS uses more battery; keep your phone charged during a shift.</Text>
      <Text style={ui.small}>Force-closing the app or your phone’s battery restrictions can stop tracking. Reopen Shifts and check the status before continuing. GPS distance is an estimate.</Text>
      <Text style={[ui.small, { marginBottom: 14 }]}>Only the latest fix and distance total are stored on this device. No route history is kept. Location is used only while you enable shift tracking.</Text>
    </Disclosure></View>}
    {consent && <Dialog title="Enable automatic GPS" onClose={() => setConsent(false)} busy={busy}><Text style={ui.text}>ShiftLedger uses precise location in the background to estimate business distance, including with your screen locked or while another app is open.</Text><Text style={ui.subtitle}>Choose “Allow all the time” in your phone’s location settings when prompted. Pause GPS for personal driving. Only the latest fix and distance total stay on this device; no route history is saved.</Text><Button onPress={toggle} disabled={busy}>{busy ? 'Enabling GPS…' : 'Continue with GPS'}</Button><Button secondary onPress={() => setConsent(false)} disabled={busy}>Use manual distance</Button></Dialog>}
  </Card>;
}
