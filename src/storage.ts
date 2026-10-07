import * as SQLite from 'expo-sqlite';
import { Ledger, validateLedger } from './domain';
let database: Promise<SQLite.SQLiteDatabase> | undefined;
async function db() {
  if (!database) database = (async () => {
    const d = await SQLite.openDatabaseAsync('shiftledger.db');
    await d.execAsync('PRAGMA journal_mode = WAL; CREATE TABLE IF NOT EXISTS ledger (id INTEGER PRIMARY KEY CHECK (id = 1), payload TEXT NOT NULL);');
    return d;
  })();
  return database;
}
export async function loadLedger(): Promise<Ledger | null> {
  const row = await (await db()).getFirstAsync<{ payload: string }>('SELECT payload FROM ledger WHERE id = 1');
  return row ? validateLedger(JSON.parse(row.payload)) : null;
}
export async function saveLedger(ledger: Ledger): Promise<void> {
  await (await db()).runAsync('INSERT INTO ledger (id, payload) VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET payload = excluded.payload', JSON.stringify(ledger));
}
