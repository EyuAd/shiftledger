import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import * as SQLite from 'expo-sqlite';
import { acceptFix, Tracking } from './distance';

const task = 'shiftledger-distance-v1';
let database: SQLite.SQLiteDatabase | undefined;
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
  if (!await Location.hasServicesEnabledAsync()) throw new Error('Turn on your phone’s location service, then try GPS again.');
  if (!(await Location.requestForegroundPermissionsAsync()).granted) throw new Error('Location permission was denied. You can still enter distance manually.');
  if (!(await Location.requestBackgroundPermissionsAsync()).granted) throw new Error('Allow location all the time in Settings to track while using other apps. Manual distance remains available.');
  const old = readTracking();
  write({ session, km: old?.session === session ? old.km : 0, running: true, since: Date.now(), gaps: old?.session === session ? old.gaps : 0 });
  try {
    await Location.startLocationUpdatesAsync(task, { accuracy: Location.Accuracy.High, distanceInterval: 10, timeInterval: 5000, pausesUpdatesAutomatically: false, activityType: Location.ActivityType.AutomotiveNavigation, showsBackgroundLocationIndicator: true, foregroundService: { notificationTitle: 'ShiftLedger is tracking distance', notificationBody: 'Open your shift to pause GPS or finish.', notificationColor: '#087F60', killServiceOnDestroy: true } });
  } catch (error) { const state = readTracking(); if (state) write({ ...state, running: false }); throw error; }
}
export async function pauseTracking() {
  const state = readTracking();
  if (state) write({ ...state, running: false, last: undefined });
  if (await Location.hasStartedLocationUpdatesAsync(task)) await Location.stopLocationUpdatesAsync(task);
  return readTracking();
}
export async function trackingStatus() {
  const state = readTracking();
  if (state?.running && !await Location.hasStartedLocationUpdatesAsync(task)) { write({ ...state, running: false, last: undefined, error: 'GPS stopped. Resume tracking and check your distance.' }); }
  return readTracking();
}
export async function clearTracking() { await pauseTracking(); db().runSync('DELETE FROM tracking'); }
