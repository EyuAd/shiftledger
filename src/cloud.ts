import 'react-native-url-polyfill/auto';
import { AppState, Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { randomUUID } from 'expo-crypto';
import { createClient } from '@supabase/supabase-js';
import { Ledger, validateLedger } from './domain';
type Meta = { generation: string; count: number };
async function metadata(key: string): Promise<Meta | null> {
  const text = await SecureStore.getItemAsync(`${key}.meta`);
  return text ? JSON.parse(text) : null;
}
// Chunk sessions to respect native keychain size limits. Publish metadata last so an
// interrupted write does not replace the previously readable session.
const storage = {
  async getItem(key: string) {
    if (Platform.OS === 'web') return typeof localStorage === 'undefined' ? null : localStorage.getItem(key);
    const meta = await metadata(key); if (!meta) return null;
    const parts = await Promise.all(Array.from({ length: meta.count }, (_, i) => SecureStore.getItemAsync(`${key}.${meta.generation}.${i}`)));
    return parts.some(p => p === null) ? null : parts.join('');
  },
  async setItem(key: string, value: string) {
    if (Platform.OS === 'web') { localStorage.setItem(key, value); return; }
    const old = await metadata(key); const generation = randomUUID(); const count = Math.ceil(value.length / 1500);
    for (let i = 0; i < count; i++) await SecureStore.setItemAsync(`${key}.${generation}.${i}`, value.slice(i * 1500, (i + 1) * 1500));
    await SecureStore.setItemAsync(`${key}.meta`, JSON.stringify({ generation, count }));
    if (old) await Promise.all(Array.from({ length: old.count }, (_, i) => SecureStore.deleteItemAsync(`${key}.${old.generation}.${i}`).catch(() => {})));
  },
  async removeItem(key: string) {
    if (Platform.OS === 'web') { localStorage.removeItem(key); return; }
    const old = await metadata(key); await SecureStore.deleteItemAsync(`${key}.meta`);
    if (old) await Promise.all(Array.from({ length: old.count }, (_, i) => SecureStore.deleteItemAsync(`${key}.${old.generation}.${i}`)));
  },
};
const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
export const cloud = url && key ? createClient(url, key, { auth: { storage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false } }) : null;
export function watchAuthRefresh() {
  if (!cloud || Platform.OS === 'web') return () => {};
  const client = cloud;
  const update = (state: string) => state === 'active' ? client.auth.startAutoRefresh() : client.auth.stopAutoRefresh();
  update(AppState.currentState);
  const subscription = AppState.addEventListener('change', update);
  return () => { subscription.remove(); client.auth.stopAutoRefresh(); };
}
export async function backupCloud(ledger: Ledger) {
  if (!cloud) throw new Error('Cloud backup is not available in this build.');
  const { data, error } = await cloud.auth.getUser(); if (error) throw error; if (!data.user) throw new Error('Sign in to back up your ledger.');
  const { error: failed } = await cloud.from('ledger_backups').upsert({ user_id: data.user.id, payload: ledger, updated_at: new Date().toISOString() });
  if (failed) throw failed;
}
export async function restoreCloud(): Promise<{ ledger: Ledger; savedAt: string }> {
  if (!cloud) throw new Error('Cloud backup is not available in this build.');
  const { data, error } = await cloud.auth.getUser(); if (error) throw error; if (!data.user) throw new Error('Sign in to restore your ledger.');
  const { data: backup, error: failed } = await cloud.from('ledger_backups').select('payload,updated_at').eq('user_id', data.user.id).maybeSingle();
  if (failed) throw failed; if (!backup) throw new Error('No cloud backup found for this account.');
  return { ledger: validateLedger(backup.payload), savedAt: backup.updated_at };
}
