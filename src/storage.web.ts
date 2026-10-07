import { Ledger, validateLedger } from './domain';
const key = 'shiftledger.v1';
export async function loadLedger(): Promise<Ledger | null> {
  const text = localStorage.getItem(key);
  return text ? validateLedger(JSON.parse(text)) : null;
}
export async function saveLedger(ledger: Ledger): Promise<void> { localStorage.setItem(key, JSON.stringify(ledger)); }
