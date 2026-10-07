import React from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { LedgerProvider } from '../store';
import { Shell } from '../shell';
export default function Layout() { return <SafeAreaProvider><LedgerProvider><StatusBar style="dark" /><Shell><Stack screenOptions={{ headerShown: false, animation: 'none', contentStyle: { backgroundColor: '#f5f7f6' } }} /></Shell></LedgerProvider></SafeAreaProvider>; }
