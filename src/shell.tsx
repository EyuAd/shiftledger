import React, { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, usePathname } from 'expo-router';
import { currencies } from './domain';
import { useLedger } from './store';
import { EntryEditor } from './forms';
import { Button, Choices, Field, Icon, colors, ui } from './ui';
const navigation = [
  { path: '/', label: 'Overview', short: 'Home', icon: 'grid-outline' },
  { path: '/ledger', label: 'My ledger', short: 'Ledger', icon: 'wallet-outline' },
  { path: '/shifts', label: 'Shift log', short: 'Shifts', icon: 'car-outline' },
  { path: '/reports', label: 'Reports', short: 'Reports', icon: 'stats-chart-outline' },
  { path: '/settings', label: 'Settings', short: 'Settings', icon: 'settings-outline' },
] as const;
export function Logo({ small }: { small?: boolean }) { return <View style={ui.row}><View style={{ backgroundColor: colors.green, width: small ? 34 : 42, height: small ? 34 : 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center' }}><Icon name="pulse" color="#fff" size={small ? 22 : 28} /></View><Text style={{ color: colors.ink, fontSize: small ? 19 : 22, fontWeight: '700', letterSpacing: -0.7 }}>shiftledger<Text style={{ color: colors.green }}>.</Text></Text></View>; }
export function Shell({ children }: React.PropsWithChildren) {
  const { ledger, demo, setDemo, notice, setEditor } = useLedger(); const pathname = usePathname(); const { width } = useWindowDimensions(); const wide = width >= 900;
  const wasOnboarded = useRef(ledger.settings.onboarded);
  useEffect(() => {
    if (ledger.settings.onboarded && !wasOnboarded.current) router.replace('/');
    wasOnboarded.current = ledger.settings.onboarded;
  }, [ledger.settings.onboarded]);
  if (!ledger.settings.onboarded) return <Welcome />;
  const nav = (compact: boolean) => navigation.map(n => {
    const active = pathname === n.path;
    return <Pressable key={n.path} accessibilityRole="button" accessibilityLabel={n.label} accessibilityState={{ selected: active }} onPress={() => router.replace(n.path)} style={({ pressed }) => compact ? { flex: 1, alignItems: 'center', gap: 5, paddingVertical: 10, opacity: pressed ? 0.6 : 1 } : { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, paddingHorizontal: 15, borderRadius: 12, backgroundColor: active ? colors.mint : 'transparent', opacity: pressed ? 0.6 : 1 }}><Icon name={n.icon} color={active ? colors.green : colors.muted} size={21} /><Text style={{ color: active ? colors.green : colors.muted, fontSize: compact ? 10 : 14, fontWeight: active ? '700' : '500' }}>{compact ? n.short : n.label}</Text></Pressable>;
  });
  return <SafeAreaView style={{ flex: 1, backgroundColor: '#fff' }}><View style={{ flex: 1, flexDirection: 'row' }}>
    {wide && <View style={{ width: 232, padding: 23, borderRightWidth: 1, borderRightColor: colors.border, gap: 35 }}><Logo /><View style={{ gap: 7 }}><Text style={[ui.label, { paddingLeft: 15, marginBottom: 8 }]}>YOUR BUSINESS</Text>{nav(false)}</View><View style={{ flex: 1 }} /><View style={{ backgroundColor: '#f2f7f4', borderRadius: 16, padding: 16, gap: 10 }}><Icon name="leaf-outline" /><Text style={{ fontSize: 14, fontWeight: '600', color: colors.ink }}>Every ride counts.</Text><Text style={ui.small}>Know your numbers. Build a more profitable week.</Text></View><View style={ui.row}><View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: colors.mint, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: colors.green, fontWeight: '700' }}>{ledger.settings.name.charAt(0).toUpperCase()}</Text></View><View><Text style={{ fontWeight: '600', color: colors.ink }}>{ledger.settings.name || 'Driver'}</Text><Text style={ui.small}>Independent driver</Text></View></View></View>}
    <View style={{ flex: 1 }}><View style={[ui.between, { minHeight: 75, paddingHorizontal: wide ? 28 : 19, borderBottomWidth: 1, borderBottomColor: colors.border }]}>{wide ? <View style={ui.row}><Icon name="sunny-outline" color={colors.muted} size={18} /><Text style={ui.subtitle}>Your business, at a glance</Text></View> : <Logo small />}<View style={ui.row}>{wide && <View style={ui.row}><View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.green }} /><Text style={ui.small}>{demo ? 'Demo workspace' : 'Saved on this device'}</Text></View>}<Button compact icon="add" onPress={() => setEditor('income')}>{wide ? 'Add earnings' : 'Add'}</Button></View></View>
      {demo && <View style={[ui.between, { paddingVertical: 10, paddingHorizontal: 22, backgroundColor: '#fff6dd' }]}><Text style={{ color: '#795b23', fontSize: 12, flex: 1 }}>Demo data · Explore freely. Your personal records stay separate.</Text><Pressable accessibilityRole="button" onPress={() => setDemo(false)} style={{ padding: 5 }}><Text style={{ fontWeight: '700', fontSize: 12, color: '#795b23' }}>Exit demo</Text></Pressable></View>}
      {children}
      {!wide && <View style={{ flexDirection: 'row', borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: '#fff' }}>{nav(true)}</View>}
    </View></View>{notice ? <View accessibilityRole="alert" style={{ position: 'absolute', bottom: wide ? 24 : 90, left: wide ? 260 : 20, right: 20, alignItems: 'center', pointerEvents: 'none' }}><View style={{ backgroundColor: colors.ink, borderRadius: 12, padding: 15, maxWidth: 500 }}><Text style={{ color: '#fff', fontSize: 14 }}>{notice}</Text></View></View> : null}<EntryEditor /></SafeAreaView>;
}
function Welcome() {
  const { mutate, setDemo } = useLedger(); const [name, setName] = useState(''); const [currency, setCurrency] = useState<typeof currencies[number]>('KES'); const [unit, setUnit] = useState<'km' | 'mi'>('km'); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  async function begin() { setBusy(true); setError(''); try { if (!name.trim()) throw new Error('Enter your name to create your ledger.'); await mutate(l => ({ ...l, settings: { ...l.settings, name: name.trim(), currency, unit, weeklyGoal: currency === 'KES' ? 2000000 : 50000, onboarded: true } })); } catch (e) { setError(e instanceof Error ? e.message : 'Could not create ledger.'); } finally { setBusy(false); } }
  return <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 28 }}><View style={{ width: '100%', maxWidth: 490, alignSelf: 'center', gap: 27 }}><Logo /><View style={{ gap: 13 }}><Text style={{ color: colors.ink, fontWeight: '700', fontSize: 42, letterSpacing: -1.7, lineHeight: 48 }}>Drive your business{ '\n' }forward.</Text><Text style={[ui.subtitle, { fontSize: 16, lineHeight: 25 }]}>A clearer picture of what you earn, what you spend, and what you actually take home.</Text></View><View style={[ui.card, { gap: 18 }]}><Text style={ui.section}>Make it yours</Text>{error ? <Text style={ui.error}>{error}</Text> : null}<Field label="Your name" value={name} onChangeText={setName} placeholder="What should we call you?" maxLength={60} /><Text style={ui.label}>Your currency</Text><Choices values={currencies} value={currency} onChange={setCurrency} /><Text style={ui.label}>Distance unit</Text><Choices values={['km', 'mi']} value={unit} onChange={setUnit} /><Button disabled={busy} onPress={begin}>{busy ? 'Creating…' : 'Create my ledger'}</Button><Button secondary onPress={() => setDemo(true)}>Explore the demo</Button></View><View style={[ui.row, { alignSelf: 'center' }]}><Icon name="phone-portrait-outline" size={16} color={colors.muted} /><Text style={ui.small}>Works offline · No account required to start</Text></View></View></ScrollView></SafeAreaView>;
}
