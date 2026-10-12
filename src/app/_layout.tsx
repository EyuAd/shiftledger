import React from 'react';
import '../tracking';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { LedgerProvider } from '../store';
import { Shell } from '../shell';
import { ThemeProvider, useTheme } from '../theme';
function ThemedApp() {
  const { colors, dark } = useTheme();
  return <><StatusBar style={dark ? 'light' : 'dark'} /><Shell><Stack screenOptions={{ headerShown: false, animation: 'none', contentStyle: { backgroundColor: colors.bg } }} /></Shell></>;
}
export default function Layout() { return <SafeAreaProvider><LedgerProvider><ThemeProvider><ThemedApp /></ThemeProvider></LedgerProvider></SafeAreaProvider>; }
