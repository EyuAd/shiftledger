import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { useColorScheme } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';
import { LedgerLoading } from './brand';
import { Entry, Ledger, demoLedger, emptyLedger, validateLedger } from './domain';
import { loadLedger, readStoredLedger, recoverLedger, saveLedger } from './storage';
import { clearTracking, pauseTracking } from './tracking';
import { pickFile } from './files';
type Store = {
  ledger: Ledger; demo: boolean; notice: string; error: string;
  mutate: (update: (current: Ledger) => Ledger) => Promise<void>;
  setDemo: (value: boolean) => void; notify: (message: string) => void;
  editor: Entry | 'income' | 'expense' | null; setEditor: (value: Entry | 'income' | 'expense' | null) => void;
};
const Context = createContext<Store | null>(null);
export const useLedger = () => { const context = useContext(Context); if (!context) throw new Error('Missing ledger provider.'); return context; };
export function LedgerProvider({ children }: React.PropsWithChildren) {
  const system = useColorScheme();
  const [live, setLive] = useState(emptyLedger); const [sample, setSample] = useState(demoLedger);
  const [demo, setDemo] = useState(false); const [ready, setReady] = useState(false);
  const [error, setError] = useState(''); const [notice, notify] = useState('');
  const [loadAttempt, setLoadAttempt] = useState(0); const [retrying, setRetrying] = useState(false);
  const [recovery, setRecovery] = useState<{ ledger: Ledger; original: string | null } | null>(null);
  const [recoveryBusy, setRecoveryBusy] = useState(false); const [recoveryError, setRecoveryError] = useState('');
  const [editor, setEditor] = useState<Store['editor']>(null);
  const liveRef = useRef(live); const sampleRef = useRef(sample); const queue = useRef(Promise.resolve());
  useEffect(() => {
    let active = true;
    loadLedger().then(data => {
      if (!active) return;
      if (data) { liveRef.current = data; setLive(data); }
      setError(''); setReady(true);
    }).catch(e => {
      if (active) setError(`Your records could not be opened: ${e instanceof Error ? e.message : 'Storage is temporarily unavailable.'}`);
    }).finally(() => { if (active) setRetrying(false); });
    return () => { active = false; };
  }, [loadAttempt]);
  useEffect(() => { if (ready || error) SplashScreen.hide(); }, [ready, error]);
  useEffect(() => { if (!notice) return; const timer = setTimeout(() => notify(''), 5000); return () => clearTimeout(timer); }, [notice]);
  useEffect(() => { if ((ready || error) && (error || demo || !live.activeShift)) void pauseTracking().catch(() => notify('Could not stop the GPS service. Open Shifts and pause GPS.')); }, [demo, ready, error, live.activeShift]);
  const mutate: Store['mutate'] = update => {
    const isDemo = demo;
    const task = queue.current.then(async () => {
      const next = validateLedger(update(isDemo ? sampleRef.current : liveRef.current));
      if (isDemo) { sampleRef.current = next; setSample(next); }
      else { await saveLedger(next); liveRef.current = next; setLive(next); }
    });
    queue.current = task.catch(() => {});
    return task;
  };
  const changeWorkspace = (value: boolean) => { setEditor(null); notify(''); setDemo(value); };
  const retryLoad = () => {
    if (!retrying && !recoveryBusy) { setRecovery(null); setRecoveryError(''); setRetrying(true); setLoadAttempt(value => value + 1); }
  };
  async function chooseRecovery() {
    if (retrying || recoveryBusy) return;
    setRecoveryBusy(true); setRecoveryError('');
    try {
      const text = await pickFile();
      if (text === null) return;
      const ledger = validateLedger(JSON.parse(text));
      setRecovery({ ledger, original: await readStoredLedger() });
    } catch (e) { setRecoveryError(e instanceof Error ? e.message : 'This backup could not be opened.'); }
    finally { setRecoveryBusy(false); }
  }
  async function confirmRecovery() {
    if (!recovery || retrying || recoveryBusy) return;
    setRecoveryBusy(true); setRecoveryError('');
    try {
      await pauseTracking();
      await recoverLedger(recovery.ledger, recovery.original);
      let message = 'Backup restored. GPS is paused; resume it from Shifts when you are ready.';
      try { await clearTracking(); } catch { message = 'Backup restored. Check GPS status in Shifts before starting your next drive.'; }
      liveRef.current = recovery.ledger; setLive(recovery.ledger); setRecovery(null); setError(''); setReady(true); notify(message);
    } catch (e) { setRecoveryError(e instanceof Error ? e.message : 'Recovery failed. Your saved data has not been replaced.'); }
    finally { setRecoveryBusy(false); }
  }
  if (!ready) return <LedgerLoading dark={system === 'dark'} error={error} onRetry={retryLoad} retrying={retrying} onChooseBackup={() => void chooseRecovery()} recovery={recovery ? { name: recovery.ledger.settings.name, currency: recovery.ledger.settings.currency, records: recovery.ledger.entries.length, shifts: recovery.ledger.shifts.length, fills: recovery.ledger.fuelFills?.length ?? 0 } : undefined} onConfirmRecovery={() => void confirmRecovery()} onCancelRecovery={() => { if (!recoveryBusy) { setRecovery(null); setRecoveryError(''); } }} recoveryBusy={recoveryBusy} recoveryError={recoveryError} />;
  return <Context.Provider value={{ ledger: demo ? sample : live, demo, setDemo: changeWorkspace, mutate, notice, error, notify, editor, setEditor }}>{children}</Context.Provider>;
}
