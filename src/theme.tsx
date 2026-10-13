import React, { createContext, useContext, useEffect, useMemo } from 'react';
import { Appearance, Platform, StyleSheet, useColorScheme } from 'react-native';
import * as SystemUI from 'expo-system-ui';
import { useLedger } from './store';
import { darkColors, lightColors, Palette } from './palette';

const makeStyles = (colors: Palette) => StyleSheet.create({
  page: { padding: 28, paddingBottom: 40, width: '100%', maxWidth: 1360, alignSelf: 'center', gap: 22 },
  title: { fontSize: 30, fontWeight: '700', color: colors.ink, letterSpacing: -0.8 },
  subtitle: { color: colors.muted, fontSize: 14, lineHeight: 22 },
  label: { color: colors.muted, fontSize: 12, fontWeight: '600', letterSpacing: 0.4 },
  text: { color: colors.ink, fontSize: 15, lineHeight: 23 },
  section: { color: colors.ink, fontSize: 18, fontWeight: '700', letterSpacing: -0.3, flexShrink: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  card: { backgroundColor: colors.surface, borderRadius: 26, padding: 22, gap: 16, minWidth: 0, borderWidth: 1, borderColor: colors.border },
  field: { borderWidth: 1, borderColor: colors.border, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 13, fontSize: 15, color: colors.ink, backgroundColor: colors.surface, minHeight: 48 },
  divider: { height: 1, backgroundColor: colors.border },
  error: { color: colors.red, fontSize: 14, lineHeight: 21, backgroundColor: colors.errorBg, padding: 12, borderRadius: 10 },
  badge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, backgroundColor: colors.mint },
  small: { fontSize: 12, color: colors.muted, lineHeight: 19 },
});

const light = { colors: lightColors, ui: makeStyles(lightColors), dark: false };
const dark = { colors: darkColors, ui: makeStyles(darkColors), dark: true };
const ThemeContext = createContext(light);
export const useTheme = () => useContext(ThemeContext);
export function ThemeProvider({ children }: React.PropsWithChildren) {
  const { ledger } = useLedger();
  const system = useColorScheme();
  const preference = ledger.settings.appearance ?? 'system';
  const isDark = (preference === 'system' ? system : preference) === 'dark';
  const theme = useMemo(() => isDark ? dark : light, [isDark]);
  useEffect(() => {
    if (Platform.OS !== 'web') Appearance.setColorScheme(preference === 'system' ? 'unspecified' : preference);
  }, [preference]);
  useEffect(() => {
    if (Platform.OS === 'web') {
      document.documentElement.style.colorScheme = isDark ? 'dark' : 'light';
      document.documentElement.style.backgroundColor = theme.colors.bg;
    } else {
      void SystemUI.setBackgroundColorAsync(theme.colors.surface).catch(() => {});
    }
  }, [isDark, theme]);
  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}
