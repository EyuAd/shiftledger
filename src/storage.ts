import * as SQLite from 'expo-sqlite';
import { Ledger, validateLedger } from './domain';
let database: Promise<SQLite.SQLiteDatabase> | undefined;
async function db() {
  if (!database) database = (async () => {
    const d = await SQLite.openDatabaseAsync('shiftledger.db');
    try {
      await d.execAsync('PRAGMA journal_mode = WAL; CREATE TABLE IF NOT EXISTS ledger (id INTEGER PRIMARY KEY CHECK (id = 1), payload TEXT NOT NULL);');
      return d;
    } catch (error) {
      await d.closeAsync().catch(() => {});
      throw error;
    }
  })().catch(error => {
    // A transient open/initialization failure must not poison every later retry.
    database = undefined;
    throw error;
  });
  return database;
}
export async function loadLedger(): Promise<Ledger | null> {
  const payload = await readStoredLedger();
  return payload === null ? null : validateLedger(JSON.parse(payload));
}
export async function readStoredLedger(): Promise<string | null> {
  const row = await (await db()).getFirstAsync<{ payload: string }>('SELECT payload FROM ledger WHERE id = 1');
  return row?.payload ?? null;
}
export async function saveLedger(ledger: Ledger): Promise<void> {
  const payload = JSON.stringify(validateLedger(ledger));
  await (await db()).runAsync('INSERT INTO ledger (id, payload) VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET payload = excluded.payload', payload);
}
export async function recoverLedger(ledger: Ledger, expectedRaw: string | null): Promise<void> {
  const payload = JSON.stringify(validateLedger(ledger));
  await (await db()).withExclusiveTransactionAsync(async transaction => {
    const current = await transaction.getFirstAsync<{ payload: string }>('SELECT payload FROM ledger WHERE id = 1');
    if ((current?.payload ?? null) !== expectedRaw) throw new Error('Saved records changed while you reviewed this backup. Try opening your ledger again before restoring.');
    await transaction.runAsync('INSERT INTO ledger (id, payload) VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET payload = excluded.payload', payload);
  });
}
