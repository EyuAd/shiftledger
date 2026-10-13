import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { Session } from '@supabase/supabase-js';
import { cloud, backupCloud, restoreCloud, watchAuthRefresh } from './cloud';
import { Ledger } from './domain';
import { useLedger } from './store';
import { Button, Card, Choices, Field, Icon, useTheme } from './ui';
import { Dialog } from './forms';
export function CloudPanel({ onRestore }: { onRestore: (ledger: Ledger) => void }) {
  const { ui } = useTheme();
  const { ledger, demo, notify } = useLedger(); const [session, setSession] = useState<Session | null>(null); const [mode, setMode] = useState('Sign in'); const [email, setEmail] = useState(''); const [password, setPassword] = useState(''); const [error, setError] = useState(''); const [busy, setBusy] = useState(false); const [confirmBackup, setConfirmBackup] = useState(false);
  useEffect(() => {
    if (!cloud) return;
    const stop = watchAuthRefresh(); const client = cloud;
    client.auth.getSession().then(({ data, error: failed }) => { setSession(data.session); if (failed) setError(failed.message); }).catch(e => setError(e.message));
    const { data } = client.auth.onAuthStateChange((_event, value) => setSession(value));
    return () => { data.subscription.unsubscribe(); stop(); };
  }, []);
  async function authenticate() {
    if (!cloud) return; setBusy(true); setError('');
    try {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Enter a valid email address.');
      if (password.length < 8) throw new Error('Use a password with at least eight characters.');
      const result = mode === 'Sign in' ? await cloud.auth.signInWithPassword({ email, password }) : await cloud.auth.signUp({ email, password });
      if (result.error) throw result.error; setPassword('');
      notify(mode === 'Create account' && !result.data.session ? 'Check your email to confirm your account, then sign in here.' : 'Signed in. Your local records stay on this device until you back them up.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Authentication failed.'); } finally { setBusy(false); }
  }
  async function perform(action: 'backup' | 'restore' | 'out') {
    if (!cloud) return; setBusy(true); setError('');
    try {
      if (action === 'backup') { await backupCloud(ledger); setConfirmBackup(false); notify('Your ledger was backed up to your account.'); }
      else if (action === 'restore') { const result = await restoreCloud(); onRestore(result.ledger); }
      else { const result = await cloud.auth.signOut(); if (result.error) throw result.error; notify('Signed out. Your local records are still available.'); }
    } catch (e) { setError(e instanceof Error ? e.message : 'Cloud request failed.'); } finally { setBusy(false); }
  }
  if (!cloud) return null;
  return <Card><View style={ui.row}><Icon name="cloud-outline" /><Text style={ui.section}>Cloud backup</Text></View><Text style={ui.subtitle}>Save a copy to your account and restore it on another device. Backups are manual; they do not merge changes between devices.</Text>{error ? <Text style={ui.error}>{error}</Text> : null}
    {!cloud ? <Text style={ui.small}>Cloud backup is not available in this build. You can export a full backup below.</Text> : demo ? <Text style={ui.small}>Exit demo to back up your personal records.</Text> : session ? <><View style={ui.row}><Icon name="checkmark-circle" size={18} /><Text style={[ui.text, { flex: 1 }]}>{session.user.email}</Text></View><View style={ui.wrap}><Button disabled={busy} onPress={() => setConfirmBackup(true)} icon="cloud-upload-outline">Back up now</Button><Button secondary disabled={busy} onPress={() => perform('restore')} icon="cloud-download-outline">Restore backup</Button><Button secondary disabled={busy} onPress={() => perform('out')}>Sign out</Button></View></> : <><Choices values={['Sign in', 'Create account']} value={mode} onChange={setMode} /><Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" maxLength={254} /><Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoComplete={mode === 'Sign in' ? 'current-password' : 'new-password'} /><Button disabled={busy} onPress={authenticate}>{busy ? 'Please wait…' : mode}</Button><Text style={ui.small}>Email confirmation may be required before your first sign-in.</Text></>}
    {confirmBackup && <Dialog title="Save cloud backup?" busy={busy} onClose={() => setConfirmBackup(false)}><Text style={ui.text}>This will replace the cloud copy for {session?.user.email} with the ledger currently on this device. Your local records stay here.</Text><Text style={ui.small}>If another device has newer records, restore and review those records before replacing the backup.</Text><Button disabled={busy} onPress={() => perform('backup')}>{busy ? 'Backing up…' : 'Save this ledger to my account'}</Button><Button secondary disabled={busy} onPress={() => setConfirmBackup(false)}>Cancel</Button></Dialog>}
  </Card>;
}
