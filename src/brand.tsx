import React from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { darkColors, lightColors } from './palette';

export function BrandMark({ size = 44, dark = false }: { size?: number; dark?: boolean }) {
  return <Image source={dark ? require('../assets/shiftledger-symbol-dark.png') : require('../assets/shiftledger-symbol.png')} style={{ width: size, height: size }} resizeMode="contain" accessible={false} />;
}

type Recovery = { name: string; currency: string; records: number; shifts: number; fills: number };
type LoadingProps = { dark: boolean; error?: string; onRetry?: () => void; retrying?: boolean; onChooseBackup?: () => void; recovery?: Recovery; onConfirmRecovery?: () => void; onCancelRecovery?: () => void; recoveryBusy?: boolean; recoveryError?: string };
export function LedgerLoading({ dark, error, onRetry, retrying, onChooseBackup, recovery, onConfirmRecovery, onCancelRecovery, recoveryBusy, recoveryError }: LoadingProps) {
  const colors = dark ? darkColors : lightColors;
  const busy = retrying || recoveryBusy;
  const recoveryButton = (label: string, onPress: (() => void) | undefined, primary = false) => onPress && <Pressable accessibilityRole="button" accessibilityState={{ disabled: !!busy }} disabled={busy} onPress={onPress} style={{ minHeight: 48, borderRadius: 16, borderWidth: 1, borderColor: primary ? colors.action : colors.border, backgroundColor: primary ? colors.action : colors.surface, justifyContent: 'center', paddingHorizontal: 18, opacity: busy ? 0.5 : 1 }}><Text style={{ color: primary ? colors.onAction : colors.ink, fontSize: 15, fontWeight: '600', textAlign: 'center' }}>{label}</Text></Pressable>;
  return <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ flexGrow: 1, padding: 28, paddingTop: 48, alignItems: 'center', justifyContent: 'center' }}>
    <StatusBar style={dark ? 'light' : 'dark'} />
    <View style={{ width: '100%', maxWidth: 360, alignItems: 'center', gap: 20 }}>
      <BrandMark size={112} dark={dark} />
      <View style={{ alignItems: 'center', gap: 8, marginBottom: 22 }}>
        <Text style={{ color: colors.ink, fontSize: 32, fontWeight: '700', letterSpacing: -1 }}>ShiftLedger</Text>
        <Text style={{ color: colors.muted, fontSize: 14, letterSpacing: 0.2 }}>Every ride counts.</Text>
      </View>
      {error ? <><Text accessibilityRole="alert" style={{ color: colors.red, textAlign: 'center', fontSize: 14, lineHeight: 22 }}>{error} Your saved data has been preserved.</Text>{recovery ? <View style={{ alignSelf: 'stretch', gap: 14 }}><Text style={{ color: colors.ink, textAlign: 'center', fontSize: 15, lineHeight: 23 }}>Recover {recovery.name || 'your ledger'} in {recovery.currency}? This backup contains {recovery.records} records, {recovery.shifts} shifts and {recovery.fills} fuel fills.</Text><Text style={{ color: colors.red, textAlign: 'center', fontSize: 14, lineHeight: 22 }}>Continuing replaces the saved ledger on this device with this backup. Any records missing from the backup will be lost.</Text>{recoveryButton(recoveryBusy ? 'Recovering…' : 'Replace ledger with this backup', onConfirmRecovery, true)}{recoveryButton('Cancel recovery', onCancelRecovery)}</View> : <><Text style={{ color: colors.muted, textAlign: 'center', fontSize: 14, lineHeight: 22 }}>Try again after freeing up device storage. Do not uninstall the app or clear its data unless you have a backup.</Text><View style={{ alignSelf: 'stretch', gap: 12 }}>{recoveryButton(retrying ? 'Opening…' : 'Try again', onRetry, true)}{recoveryButton('Recover from a backup', onChooseBackup)}</View></>}{recoveryError ? <Text accessibilityRole="alert" style={{ color: colors.red, textAlign: 'center', fontSize: 14, lineHeight: 22 }}>{recoveryError}</Text> : null}</> : <>
        <ActivityIndicator color={colors.green} size="small" accessibilityLabel="Loading ledger" />
        <Text accessibilityLiveRegion="polite" style={{ color: colors.muted, fontSize: 13 }}>Opening your ledger…</Text>
      </>}
    </View>
  </ScrollView>;
}
