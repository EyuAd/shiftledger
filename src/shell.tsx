import React, { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, usePathname } from 'expo-router';
import { currencies, currencyNames } from './domain';
import { useLedger } from './store';
import { EntryEditor } from './forms';
import { Button, Choices, Field, Icon, useTheme } from './ui';
import { BrandMark } from './brand';
const navigation = [
  { path: '/', label: 'Overview', short: 'Home', icon: 'grid-outline' },
  { path: '/ledger', label: 'My ledger', short: 'Ledger', icon: 'wallet-outline' },
  { path: '/shifts', label: 'Shift log', short: 'Shifts', icon: 'car-outline' },
  { path: '/reports', label: 'Reports', short: 'Reports', icon: 'stats-chart-outline' },
  { path: '/settings', label: 'Settings', short: 'Settings', icon: 'settings-outline' },
] as const;
export function Logo({ small, inverse }: { small?: boolean; inverse?: boolean }) {
  const { colors, ui, dark } = useTheme();
  return <View style={[ui.row, { gap: small ? 8 : 10 }]}>
    <View style={{ backgroundColor: inverse ? '#204457' : colors.mint, width: small ? 36 : 43, height: small ? 36 : 43, borderRadius: 12, alignItems: 'center', justifyContent: 'center' }}>
      <BrandMark size={small ? 31 : 37} dark={inverse || dark} />
    </View>
    <Text style={{ color: inverse ? '#fff' : colors.ink, fontSize: small ? 18 : 21, fontWeight: '700', letterSpacing: -0.7 }}>ShiftLedger</Text>
  </View>;
}
export function Shell({ children }: React.PropsWithChildren) {
  const { colors, ui } = useTheme();
  const { ledger, demo, setDemo, notice, setEditor } = useLedger(); const pathname = usePathname(); const { width } = useWindowDimensions(); const wide = width >= 900;
  const wasOnboarded = useRef(ledger.settings.onboarded);
  useEffect(() => {
    if (ledger.settings.onboarded && !wasOnboarded.current) router.replace('/');
    wasOnboarded.current = ledger.settings.onboarded;
  }, [ledger.settings.onboarded]);
  if (!ledger.settings.onboarded) return <Welcome />;
  const nav = (compact: boolean) => navigation.map(n => {
    const active = pathname === n.path;
    return <Pressable key={n.path} accessibilityRole="button" accessibilityLabel={n.label} accessibilityState={{ selected: active }} onPress={() => router.replace(n.path)} style={({ pressed }) => compact ? { flex: 1, alignItems: 'center', gap: 5, paddingVertical: 10, minHeight: 66, minWidth: 0, borderTopWidth: 3, borderTopColor: active ? colors.green : 'transparent', backgroundColor: active ? colors.activeNav : colors.surface, opacity: pressed ? 0.6 : 1 } : { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, paddingHorizontal: 15, borderRadius: 12, backgroundColor: active ? '#204457' : 'transparent', opacity: pressed ? 0.6 : 1 }}><Icon name={n.icon} color={compact ? (active ? colors.green : colors.muted) : (active ? '#fff' : '#B3C4CF')} size={21} /><Text style={{ color: compact ? (active ? colors.green : colors.muted) : (active ? '#fff' : '#B3C4CF'), fontSize: compact ? 11 : 14, fontWeight: active ? '700' : '500' }}>{compact ? n.short : n.label}</Text></Pressable>;
  });
  return <SafeAreaView style={{ flex: 1, backgroundColor: colors.surface }}><View style={{ flex: 1, flexDirection: 'row' }}>
    {wide && <View style={{ width: 242, padding: 23, backgroundColor: colors.navy, gap: 35 }}><Logo inverse /><View style={{ gap: 7 }}><Text style={[ui.label, { color: '#8BA7B8', paddingLeft: 15, marginBottom: 8, fontSize: 10, letterSpacing: 1.5 }]}>YOUR WORKSPACE</Text>{nav(false)}</View><View style={{ flex: 1 }} /><View style={{ backgroundColor: colors.mint, borderRadius: 16, padding: 16, gap: 10 }}><Icon name="leaf-outline" /><Text style={{ fontSize: 14, fontWeight: '600', color: colors.ink }}>Every ride counts.</Text><Text style={ui.small}>Know your numbers. Build a more profitable week.</Text></View><View style={ui.row}><View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: colors.mint, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: colors.green, fontWeight: '700' }}>{ledger.settings.name.charAt(0).toUpperCase()}</Text></View><View style={{ flex: 1 }}><Text numberOfLines={1} style={{ fontWeight: '600', color: '#fff' }}>{ledger.settings.name || 'Driver'}</Text><Text style={[ui.small, { color: '#A6BECD' }]}>{ledger.settings.currency} · Independent driver</Text></View></View></View>}
    <View style={{ flex: 1, minWidth: 0 }}><View style={[ui.between, { minHeight: wide ? 78 : 68, paddingHorizontal: wide ? 28 : 16, borderBottomWidth: 1, borderBottomColor: colors.border }]}>{wide ? <View style={ui.row}><Icon name="sunny-outline" color={colors.muted} size={18} /><Text style={ui.subtitle}>Your business, at a glance</Text></View> : <Logo small />}<View style={ui.row}>{wide && <View style={ui.row}><View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.green }} /><Text style={ui.small}>{demo ? 'Demo workspace' : 'Saved on this device'}</Text></View>}<Button compact icon="add" onPress={() => setEditor('income')}>{wide ? 'Add earnings' : 'Add'}</Button></View></View>
      {demo && <View style={[ui.between, { paddingVertical: 10, paddingHorizontal: 22, backgroundColor: colors.demoBg }]}><Text style={{ color: colors.demoText, fontSize: 12, flex: 1 }}>Demo data · Explore freely. Your personal records stay separate.</Text><Pressable accessibilityRole="button" onPress={() => setDemo(false)} style={{ paddingHorizontal: 8, minHeight: 44, justifyContent: 'center' }}><Text style={{ fontWeight: '700', fontSize: 12, color: colors.demoText }}>Exit demo</Text></Pressable></View>}
      {ledger.activeShift && pathname !== '/shifts' && <Pressable accessibilityRole="button" accessibilityLabel="Open active shift" onPress={() => router.replace('/shifts')} style={{ paddingVertical: 12, paddingHorizontal: wide ? 28 : 16, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.mint }}><Icon name="time-outline" size={18} /><Text style={{ color: colors.green, flex: 1, fontSize: 13, fontWeight: '600' }}>Shift in progress · {ledger.activeShift.platform}</Text><Icon name="arrow-forward" size={18} /></Pressable>}
      {children}
      {!wide && <View style={{ flexDirection: 'row', borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.surface }}>{nav(true)}</View>}
    </View></View>{notice ? <View accessibilityRole="alert" style={{ position: 'absolute', bottom: wide ? 24 : 90, left: wide ? 260 : 20, right: 20, alignItems: 'center', pointerEvents: 'none' }}><View style={{ backgroundColor: colors.notice, borderRadius: 12, padding: 15, maxWidth: 500 }}><Text style={{ color: '#fff', fontSize: 14 }}>{notice}</Text></View></View> : null}<EntryEditor /></SafeAreaView>;
}
function Welcome() {
  const { colors, ui } = useTheme();
  const { mutate, setDemo } = useLedger(); const [name, setName] = useState(''); const [currency, setCurrency] = useState<typeof currencies[number]>('KES'); const [unit, setUnit] = useState<'km' | 'mi'>('km'); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  async function begin() { setBusy(true); setError(''); try { if (!name.trim()) throw new Error('Enter your name to create your ledger.'); await mutate(l => ({ ...l, settings: { ...l.settings, name: name.trim(), currency, unit, weeklyGoal: 0, onboarded: true } })); } catch (e) { setError(e instanceof Error ? e.message : 'Could not create ledger.'); } finally { setBusy(false); } }
  return <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 28 }}><View style={{ width: '100%', maxWidth: 490, alignSelf: 'center', gap: 27 }}><Logo /><View style={{ gap: 13 }}><Text style={{ color: colors.ink, fontWeight: '700', fontSize: 38, letterSpacing: -1.5, lineHeight: 44 }}>Drive your business{ '\n' }forward.</Text><Text style={[ui.subtitle, { fontSize: 16, lineHeight: 25 }]}>A clearer picture of what you earn, what you spend, and what you actually take home.</Text><View style={[ui.wrap, { gap: 8 }]}>{['Earnings & costs', 'GPS distance', 'Fuel & profit'].map(label => <View key={label} style={{ paddingVertical: 7, paddingHorizontal: 10, backgroundColor: colors.mint, borderRadius: 10 }}><Text style={{ fontSize: 12, fontWeight: '600', color: colors.green }}>{label}</Text></View>)}</View></View><View style={[ui.card, { gap: 18 }]}><Text style={ui.section}>Make it yours</Text>{error ? <Text style={ui.error}>{error}</Text> : null}<Field label="Your name" value={name} onChangeText={setName} placeholder="What should we call you?" maxLength={60} /><Text style={ui.label}>Your currency</Text><Choices values={currencies} value={currency} onChange={setCurrency} /><Text style={ui.small}>{currencyNames[currency]} · {currency}. All records use this currency.</Text><Text style={ui.label}>Distance unit</Text><Choices values={['km', 'mi']} value={unit} onChange={setUnit} /><Button disabled={busy} onPress={begin}>{busy ? 'Creating…' : 'Create my ledger'}</Button><Button secondary disabled={busy} onPress={() => setDemo(true)}>Explore the demo</Button></View><View style={[ui.row, { alignSelf: 'center' }]}><Icon name="phone-portrait-outline" size={16} color={colors.muted} /><Text style={ui.small}>Works offline · No account required to start</Text></View></View></ScrollView></SafeAreaView>;
}
