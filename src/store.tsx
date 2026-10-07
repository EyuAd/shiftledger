import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { Entry, Ledger, demoLedger, emptyLedger, validateLedger } from './domain';
import { loadLedger, saveLedger } from './storage';
type Store = {
  ledger: Ledger; demo: boolean; notice: string; error: string;
  mutate: (update: (current: Ledger) => Ledger) => Promise<void>;
  setDemo: (value: boolean) => void; notify: (message: string) => void;
  editor: Entry | 'income' | 'expense' | null; setEditor: (value: Entry | 'income' | 'expense' | null) => void;
};
const Context = createContext<Store | null>(null);
export const useLedger = () => { const context = useContext(Context); if (!context) throw new Error('Missing ledger provider.'); return context; };
export function LedgerProvider({ children }: React.PropsWithChildren) {
  const [live, setLive] = useState(emptyLedger); const [sample, setSample] = useState(demoLedger);
  const [demo, setDemo] = useState(false); const [ready, setReady] = useState(false);
  const [error, setError] = useState(''); const [notice, notify] = useState('');
  const [editor, setEditor] = useState<Store['editor']>(null);
  const liveRef = useRef(live); const sampleRef = useRef(sample); const queue = useRef(Promise.resolve());
  useEffect(() => { loadLedger().then(data => { if (data) { liveRef.current = data; setLive(data); } setReady(true); }).catch(e => { setError(`Your records could not be opened: ${e.message}`); }); }, []);
  useEffect(() => { if (!notice) return; const timer = setTimeout(() => notify(''), 5000); return () => clearTimeout(timer); }, [notice]);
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
  if (!ready) return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, backgroundColor: '#f6f7f9', gap: 16 }}>{error ? <Text style={{ color: '#a52f3c', textAlign: 'center' }}>{error} Your saved data has been preserved. Please reopen the app or recover a backup.</Text> : <><ActivityIndicator color="#147d65" /><Text>Opening your ledger…</Text></>}</View>;
  return <Context.Provider value={{ ledger: demo ? sample : live, demo, setDemo, mutate, notice, error, notify, editor, setEditor }}>{children}</Context.Provider>;
}
