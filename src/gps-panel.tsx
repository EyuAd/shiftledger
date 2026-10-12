import React, { useEffect, useState } from 'react';
import { AppState, Platform, Text, View } from 'react-native';
import { Tracking } from './distance';
import { pauseTracking, startTracking, trackingStatus } from './tracking';
import { useLedger } from './store';
import { Button, Card, Disclosure, Icon, useTheme } from './ui';

export function GpsPanel() {
  const { colors, ui } = useTheme();
  const { ledger, demo } = useLedger();
  const session = ledger.activeShift?.startedAt;
  const [state, setState] = useState<Tracking | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  useEffect(() => {
    let mounted = true;
    async function refresh() {
      try { const next = await trackingStatus(); if (mounted) { setNow(Date.now()); setState(next?.session === session ? next : null); } }
      catch { if (mounted) setError('Could not read GPS status. Check your distance manually.'); }
    }
    void refresh(); const timer = setInterval(refresh, 5000);
    const sub = AppState.addEventListener('change', status => { if (status === 'active') void refresh(); });
    return () => { mounted = false; clearInterval(timer); sub.remove(); };
  }, [session]);
  async function toggle() {
    if (!session || demo) return;
    setBusy(true); setError('');
    try { if (state?.running) await pauseTracking(); else await startTracking(session); setState(await trackingStatus()); }
    catch (e) { setError(e instanceof Error ? e.message : 'GPS could not start. Enter distance manually.'); }
    finally { setBusy(false); }
  }
  if (!session) return null;
  const distance = (state?.km ?? 0) / (ledger.settings.unit === 'mi' ? 1.609344 : 1);
  const stale = state?.running && now - (state.lastSeen ?? state.since) > 120000;
  return <Card style={{ backgroundColor: colors.navy, padding: 28, gap: 24 }}><View style={ui.between}><Text style={[ui.label, { color: '#BCD0DB', letterSpacing: 2 }]}>BUSINESS DISTANCE</Text><Icon name="navigate-outline" color="#7BE0BB" /></View><View style={{ gap: 12 }}><Text adjustsFontSizeToFit numberOfLines={1} style={{ color: '#fff', fontSize: 64, letterSpacing: -2, fontWeight: '700', fontVariant: ['tabular-nums'] }}>{distance.toFixed(2)} <Text style={{ fontSize: 24, color: '#BCD0DB', letterSpacing: 0 }}>{ledger.settings.unit}</Text></Text><View style={ui.row}><View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: stale ? '#F1BF67' : state?.running ? '#7BE0BB' : '#BCD0DB' }} /><Text style={{ color: '#D9E5EC', flexShrink: 1, fontSize: 14 }}>{state?.running ? stale ? 'No recent GPS fix · check your distance' : state.last ? 'Tracking business distance' : 'Waiting for a GPS fix' : 'GPS paused / off'}</Text></View></View><Button secondary disabled={busy || demo || Platform.OS === 'web'} onPress={toggle} icon={state?.running ? 'pause-outline' : 'navigate-outline'}>{busy ? 'Updating…' : state?.running ? 'Pause GPS' : 'Enable / resume GPS'}</Button>
    {(demo || Platform.OS === 'web') && <Text style={{ color: '#BCD0DB', lineHeight: 20, fontSize: 12 }}>{demo ? 'GPS is disabled in the demo workspace.' : 'Automatic GPS is available in the installed mobile app. Use manual distance here.'}</Text>}
    <View style={{ backgroundColor: colors.surface, borderRadius: 16, paddingHorizontal: 14 }}><Disclosure title="GPS tips & privacy"><Text style={ui.small}>Allow location all the time to track with the screen locked or while using another app. Pause for personal driving. Force-closing the app can stop tracking; check its status when you return.</Text><Text style={[ui.small, { marginBottom: 14 }]}>GPS is an estimate. Only the latest fix and distance total are stored on this device; no route history is kept.</Text></Disclosure></View>
    {(error || state?.error) ? <Text style={ui.error}>{error || state?.error}</Text> : null}
    {!!state?.gaps && <Text style={ui.error}>GPS gaps or unusual readings were detected. Check the final distance against your odometer.</Text>}
  </Card>;
}
