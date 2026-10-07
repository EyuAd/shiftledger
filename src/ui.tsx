import React from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, TextInputProps, ViewStyle } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
export const colors = { ink: '#142b2a', muted: '#6d7b7b', green: '#167d65', mint: '#e7f4ed', border: '#e3e9e7', bg: '#f5f7f6', red: '#b14948', amber: '#9b691d' };
export const ui = StyleSheet.create({
  page: { padding: 24, paddingBottom: 40, width: '100%', maxWidth: 1250, alignSelf: 'center', gap: 22 },
  title: { fontSize: 30, fontWeight: '700', color: colors.ink, letterSpacing: -0.8 },
  subtitle: { color: colors.muted, fontSize: 14, lineHeight: 22 },
  label: { color: colors.muted, fontSize: 12, fontWeight: '600', letterSpacing: 0.4 },
  text: { color: colors.ink, fontSize: 15, lineHeight: 23 },
  section: { color: colors.ink, fontSize: 18, fontWeight: '700', letterSpacing: -0.3 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  card: { backgroundColor: '#fff', borderRadius: 20, borderWidth: 1, borderColor: colors.border, padding: 22, gap: 16 },
  field: { borderWidth: 1, borderColor: '#d5dfdc', borderRadius: 12, paddingHorizontal: 14, paddingVertical: 13, fontSize: 15, color: colors.ink, backgroundColor: '#fff', minHeight: 48 },
  divider: { height: 1, backgroundColor: colors.border },
  error: { color: colors.red, fontSize: 14, lineHeight: 21, backgroundColor: '#fff0ee', padding: 12, borderRadius: 10 },
  badge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, backgroundColor: colors.mint },
  small: { fontSize: 12, color: colors.muted, lineHeight: 19 },
});
export function Icon({ name, size = 20, color = colors.green }: { name: React.ComponentProps<typeof Ionicons>['name']; size?: number; color?: string }) { return <Ionicons name={name} size={size} color={color} />; }
export function Button({ children, onPress, secondary, danger, disabled, icon, compact }: React.PropsWithChildren<{ onPress: () => void; secondary?: boolean; danger?: boolean; disabled?: boolean; icon?: React.ComponentProps<typeof Ionicons>['name']; compact?: boolean }>) {
  return <Pressable accessibilityRole="button" accessibilityLabel={typeof children === 'string' ? children : undefined} disabled={disabled} onPress={onPress} style={({ pressed }) => ({ backgroundColor: secondary ? '#fff' : danger ? colors.red : colors.green, borderColor: secondary ? colors.border : 'transparent', borderWidth: 1, borderRadius: 12, minHeight: compact ? 40 : 48, paddingHorizontal: compact ? 13 : 18, paddingVertical: compact ? 9 : 12, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8, opacity: disabled ? 0.45 : pressed ? 0.75 : 1 })}>{icon && <Icon name={icon} color={secondary ? colors.ink : '#fff'} size={18} />}<Text style={{ color: secondary ? colors.ink : '#fff', fontWeight: '600', fontSize: 14 }}>{children}</Text></Pressable>;
}
export function Field({ label, ...props }: TextInputProps & { label: string }) { return <View style={{ gap: 7 }}><Text style={ui.label}>{label}</Text><TextInput accessibilityLabel={label} placeholderTextColor="#9aabaa" style={[ui.field, props.multiline && { minHeight: 88, textAlignVertical: 'top' }]} {...props} /></View>; }
export function Choices<T extends string>({ values, value, onChange }: { values: readonly T[]; value: string; onChange: (value: T) => void }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{values.map(item => <Pressable accessibilityRole="button" accessibilityState={{ selected: item === value }} key={item} onPress={() => onChange(item)} style={({ pressed }) => ({ borderWidth: 1, borderColor: item === value ? colors.green : colors.border, backgroundColor: item === value ? colors.mint : '#fff', borderRadius: 10, paddingVertical: 11, paddingHorizontal: 13, opacity: pressed ? 0.65 : 1 })}><Text style={{ fontSize: 13, fontWeight: '600', color: item === value ? colors.green : colors.muted }}>{item}</Text></Pressable>)}</View>;
}
export function Card({ children, style }: React.PropsWithChildren<{ style?: ViewStyle }>) { return <View style={[ui.card, style]}>{children}</View>; }
export function Screen({ title, subtitle, action, children }: React.PropsWithChildren<{ title: string; subtitle: string; action?: React.ReactNode }>) {
  return <ScrollView keyboardShouldPersistTaps="handled" style={{ flex: 1, backgroundColor: colors.bg }}><View style={ui.page}><View style={[ui.between, { flexWrap: 'wrap' }]}><View style={{ gap: 5, maxWidth: '100%' }}><Text accessibilityRole="header" style={ui.title}>{title}</Text><Text style={ui.subtitle}>{subtitle}</Text></View>{action}</View>{children}</View></ScrollView>;
}
export function Empty({ title, detail, action }: { title: string; detail: string; action?: React.ReactNode }) { return <View style={{ padding: 28, gap: 10, alignItems: 'center' }}><Icon name="file-tray-outline" size={34} color="#9aabaa" /><Text style={ui.section}>{title}</Text><Text style={[ui.subtitle, { textAlign: 'center', maxWidth: 360 }]}>{detail}</Text>{action}</View>; }
export const font = Platform.OS === 'web' ? 'system-ui' : undefined;
