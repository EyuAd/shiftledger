import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import * as SQLite from 'expo-sqlite';
import { acceptFix, Tracking } from './distance';

const task = 'shiftledger-distance-v1';
let database: SQLite.SQLiteDatabase | undefined;
let lifecycle = Promise.resolve();
// Permission prompts and native service calls can outlive a screen. Preserve
// their order so a pending start cannot restart GPS after a pause or demo switch.
function inOrder<T>(action: () => Promise<T>): Promise<T> {
  const pending = lifecycle.then(action);
  lifecycle = pending.then(() => {}, () => {});
  return pending;
}
function db() {
  if (!database) {
    database = SQLite.openDatabaseSync('shiftledger-gps.db');
    database.execSync('CREATE TABLE IF NOT EXISTS tracking (id INTEGER PRIMARY KEY, payload TEXT NOT NULL)');
  }
  return database;
}
export function readTracking(): Tracking | null {
  const row = db().getFirstSync<{ payload: string }>('SELECT payload FROM tracking WHERE id = 1');
  return row ? JSON.parse(row.payload) : null;
}
function write(state: Tracking) { db().runSync('INSERT OR REPLACE INTO tracking (id, payload) VALUES (1, ?)', JSON.stringify(state)); }
TaskManager.defineTask<{ locations: Location.LocationObject[] }>(task, async ({ data, error }) => {
  let state = readTracking();
  if (!state?.running) return;
  if (error) { write({ ...state, error: error.message }); return; }
  for (const location of [...(data?.locations ?? [])].sort((a, b) => a.timestamp - b.timestamp)) {
    state = acceptFix(state, { latitude: location.coords.latitude, longitude: location.coords.longitude, accuracy: location.coords.accuracy ?? Infinity, timestamp: location.timestamp });
  }
  write(state);
});
export async function startTracking(session: string) {
  return inOrder(async () => {
    const current = readTracking();
    if (current?.session === session && current.running && await Location.hasStartedLocationUpdatesAsync(task)) return;
    if (!await Location.hasServicesEnabledAsync()) throw new Error('Turn on your phone’s location service, then try GPS again.');
    const foreground = await Location.requestForegroundPermissionsAsync();
    if (!foreground.granted) throw new Error('Location permission was denied. Enable location in your phone’s app settings, or enter distance manually.');
    if ((foreground.android && foreground.android.accuracy !== 'fine') || foreground.ios?.accuracy === 'reduced') throw new Error('Precise location is needed to measure distance. Enable precise location in your phone’s app settings, or enter distance manually.');
    if (!(await Location.requestBackgroundPermissionsAsync()).granted) throw new Error('Choose “Allow all the time” in your phone’s location settings to track with the screen locked. You can still enter distance manually.');
    const old = readTracking();
    write({ session, km: old?.session === session ? old.km : 0, running: true, since: Date.now(), gaps: old?.session === session ? old.gaps : 0 });
    try {
      await Location.startLocationUpdatesAsync(task, { accuracy: Location.Accuracy.High, distanceInterval: 10, timeInterval: 5000, pausesUpdatesAutomatically: false, activityType: Location.ActivityType.AutomotiveNavigation, showsBackgroundLocationIndicator: true, foregroundService: { notificationTitle: 'ShiftLedger is tracking distance', notificationBody: 'Open your shift to pause GPS or finish.', notificationColor: '#087F60', killServiceOnDestroy: true } });
    } catch (error) { const state = readTracking(); if (state) write({ ...state, running: false }); throw error; }
  });
}
async function stopService() {
  const state = readTracking();
  if (state) write({ ...state, running: false, last: undefined });
  if (await Location.hasStartedLocationUpdatesAsync(task)) await Location.stopLocationUpdatesAsync(task);
  return readTracking();
}
export async function pauseTracking() { return inOrder(stopService); }
export async function trackingStatus() {
  return inOrder(async () => {
    const started = await Location.hasStartedLocationUpdatesAsync(task);
    // Read after the native call: a background fix may have arrived while waiting.
    const state = readTracking();
    if (state?.running && !started) write({ ...state, running: false, last: undefined, error: 'GPS stopped. Resume tracking and check your distance against your odometer.' });
    return readTracking();
  });
}
export async function clearTracking() { return inOrder(async () => { await stopService(); db().runSync('DELETE FROM tracking'); }); }
