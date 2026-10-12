import React from 'react';
import { ActivityIndicator, Image, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { darkColors, lightColors } from './palette';

export function BrandMark({ size = 44, dark = false }: { size?: number; dark?: boolean }) {
  return <Image source={dark ? require('../assets/shiftledger-symbol-dark.png') : require('../assets/shiftledger-symbol.png')} style={{ width: size, height: size }} resizeMode="contain" accessible={false} />;
}

export function LedgerLoading({ dark, error }: { dark: boolean; error?: string }) {
  const colors = dark ? darkColors : lightColors;
  return <View style={{ flex: 1, backgroundColor: colors.bg, padding: 32, alignItems: 'center', justifyContent: 'center' }}>
    <StatusBar style={dark ? 'light' : 'dark'} />
    <View style={{ width: '100%', maxWidth: 360, alignItems: 'center', gap: 20 }}>
      <BrandMark size={112} dark={dark} />
      <View style={{ alignItems: 'center', gap: 8, marginBottom: 22 }}>
        <Text style={{ color: colors.ink, fontSize: 32, fontWeight: '700', letterSpacing: -1 }}>ShiftLedger</Text>
        <Text style={{ color: colors.muted, fontSize: 14, letterSpacing: 0.2 }}>Every ride counts.</Text>
      </View>
      {error ? <Text accessibilityRole="alert" style={{ color: colors.red, textAlign: 'center', fontSize: 14, lineHeight: 22 }}>{error} Your saved data has been preserved. Please reopen the app or recover a backup.</Text> : <>
        <ActivityIndicator color={colors.green} size="small" accessibilityLabel="Loading ledger" />
        <Text accessibilityLiveRegion="polite" style={{ color: colors.muted, fontSize: 13 }}>Opening your ledger…</Text>
      </>}
    </View>
  </View>;
}
