import React, { useState } from 'react';
import { Platform, Pressable, ScrollView, Text, TextInput, View, TextInputProps, ViewStyle, useWindowDimensions } from 'react-native';
import * as Haptics from 'expo-haptics';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTheme } from './theme';
export { useTheme } from './theme';
export function Icon({ name, size = 20, color }: { name: React.ComponentProps<typeof Ionicons>['name']; size?: number; color?: string }) {
  const { colors } = useTheme(); return <Ionicons name={name} size={size} color={color ?? colors.green} />; }
export function Button({ children, onPress, secondary, danger, disabled, icon, compact }: React.PropsWithChildren<{ onPress: () => void; secondary?: boolean; danger?: boolean; disabled?: boolean; icon?: React.ComponentProps<typeof Ionicons>['name']; compact?: boolean }>) {
  const { colors } = useTheme();
  return <Pressable accessibilityRole="button" accessibilityLabel={typeof children === 'string' ? children : undefined} accessibilityState={{ disabled: !!disabled }} disabled={disabled} onPress={() => { if (Platform.OS === 'android') void Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Context_Click).catch(() => {}); else if (Platform.OS === 'ios') void Haptics.selectionAsync().catch(() => {}); onPress(); }} style={({ pressed }) => ({ backgroundColor: secondary ? (pressed ? colors.bg : colors.surface) : danger ? colors.dangerAction : colors.action, borderColor: secondary ? colors.border : 'transparent', borderWidth: 1, borderRadius: 16, minHeight: compact ? 44 : 48, paddingHorizontal: compact ? 13 : 18, paddingVertical: compact ? 9 : 12, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8, opacity: disabled ? 0.45 : pressed ? 0.8 : 1 })}>{icon && <Icon name={icon} color={secondary ? colors.ink : colors.onAction} size={18} />}<Text style={{ color: secondary ? colors.ink : colors.onAction, fontWeight: '600', fontSize: 14, textAlign: 'center', flexShrink: 1 }}>{children}</Text></Pressable>;
}
export function Field({ label, ...props }: TextInputProps & { label: string }) {
  const { colors, ui, dark } = useTheme(); return <View style={{ gap: 7 }}><Text style={ui.label}>{label}</Text><TextInput accessibilityLabel={label} keyboardAppearance={dark ? 'dark' : 'light'} selectionColor={colors.green} placeholderTextColor={colors.placeholder} style={[ui.field, props.multiline && { minHeight: 88, textAlignVertical: 'top' }]} {...props} /></View>; }
export function Choices<T extends string>({ values, value, onChange }: { values: readonly T[]; value: string; onChange: (value: T) => void }) {
  const { colors } = useTheme();
  const icons: Record<string, React.ComponentProps<typeof Ionicons>['name']> = { Fuel: 'water-outline', Maintenance: 'construct-outline', 'Vehicle rental': 'car-outline', Insurance: 'shield-checkmark-outline', 'Parking & tolls': 'location-outline', 'Phone & data': 'phone-portrait-outline', Other: 'ellipsis-horizontal' };
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{values.map(item => <Pressable accessibilityRole="button" accessibilityState={{ selected: item === value }} accessibilityLabel={item} key={item} onPress={() => onChange(item)} style={({ pressed }) => ({ borderWidth: 1, borderColor: item === value ? colors.green : colors.border, backgroundColor: item === value ? colors.mint : colors.surface, borderRadius: 14, paddingVertical: 11, paddingHorizontal: 13, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 7, opacity: pressed ? 0.65 : 1 })}>{icons[item] && <Icon name={icons[item]} size={16} color={item === value ? colors.green : colors.muted} />}<Text style={{ fontSize: 13, fontWeight: '600', color: item === value ? colors.green : colors.muted }}>{item}</Text></Pressable>)}</View>;
}
export function Card({ children, style }: React.PropsWithChildren<{ style?: ViewStyle }>) {
  const { ui } = useTheme(); return <View style={[ui.card, style]}>{children}</View>; }
export function Screen({ title, subtitle, action, children }: React.PropsWithChildren<{ title: string; subtitle: string; action?: React.ReactNode }>) {
  const { colors, ui } = useTheme();
  const { width } = useWindowDimensions();
  return <ScrollView keyboardShouldPersistTaps="handled" style={{ flex: 1, backgroundColor: colors.bg }}><View style={[ui.page, width < 600 && { padding: 16, paddingBottom: 28, gap: 18 }]}><View style={[ui.between, { flexWrap: 'wrap', gap: 16 }]}><View style={{ gap: 6, maxWidth: '100%', flexShrink: 1 }}><Text accessibilityRole="header" style={[ui.title, width < 600 && { fontSize: 26 }]}>{title}</Text><Text style={ui.subtitle}>{subtitle}</Text></View>{action}</View>{children}</View></ScrollView>;
}
export function Empty({ title, detail, action }: { title: string; detail: string; action?: React.ReactNode }) {
  const { colors, ui } = useTheme(); return <View style={{ padding: 28, gap: 10, alignItems: 'center' }}><Icon name="file-tray-outline" size={34} color={colors.muted} /><Text style={ui.section}>{title}</Text><Text style={[ui.subtitle, { textAlign: 'center', maxWidth: 360 }]}>{detail}</Text>{action}</View>; }
export function Disclosure({ title, children, initiallyOpen = false }: React.PropsWithChildren<{ title: string; initiallyOpen?: boolean }>) {
  const { colors, ui } = useTheme();
  const [open, setOpen] = useState(initiallyOpen);
  return <View style={{ gap: open ? 14 : 0 }}><Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={title} onPress={() => setOpen(!open)} style={({ pressed }) => ({ minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, opacity: pressed ? 0.6 : 1 })}><Text style={[ui.small, { fontWeight: '600', flexShrink: 1 }]}>{title}</Text><Icon name={open ? 'chevron-up' : 'chevron-down'} size={16} color={colors.muted} /></Pressable>{open && children}</View>;
}
export const font = Platform.OS === 'web' ? 'system-ui' : undefined;
