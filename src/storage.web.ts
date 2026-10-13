import { Ledger, validateLedger } from './domain';
const key = 'shiftledger.v1';
let loadedPayload: string | null | undefined;
export async function loadLedger(): Promise<Ledger | null> {
  const text = await readStoredLedger();
  const ledger = text === null ? null : validateLedger(JSON.parse(text));
  loadedPayload = text;
  return ledger;
}
export async function readStoredLedger(): Promise<string | null> { return localStorage.getItem(key); }
export async function saveLedger(ledger: Ledger): Promise<void> {
  const payload = JSON.stringify(validateLedger(ledger));
  if (loadedPayload === undefined || localStorage.getItem(key) !== loadedPayload) throw new Error('Your ledger changed in another tab. Reload this page before saving so those records are kept.');
  writePayload(payload);
}
export async function recoverLedger(ledger: Ledger, expectedRaw: string | null): Promise<void> {
  const payload = JSON.stringify(validateLedger(ledger));
  if (localStorage.getItem(key) !== expectedRaw) throw new Error('Saved records changed while you reviewed this backup. Try opening your ledger again before restoring.');
  writePayload(payload);
}
function writePayload(payload: string) {
  try { localStorage.setItem(key, payload); }
  catch (error) {
    if (error instanceof Error && error.name === 'QuotaExceededError') throw new Error('Browser storage is full. Your previous records are safe. Export a full backup before clearing any browser data.');
    throw error;
  }
  loadedPayload = payload;
}
