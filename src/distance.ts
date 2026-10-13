export type Fix = { latitude: number; longitude: number; accuracy: number; timestamp: number };
export type Tracking = { session: string; km: number; running: boolean; since: number; last?: Fix; lastSeen?: number; gaps: number; error?: string };
export function kmBetween(a: Fix, b: Fix): number {
  const rad = Math.PI / 180;
  const h = Math.sin((b.latitude - a.latitude) * rad / 2) ** 2 + Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin((b.longitude - a.longitude) * rad / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0, 1 - h)));
}
// Keep only the last accepted fix, not a route history. Do not bridge long GPS outages.
export function acceptFix(state: Tracking, fix: Fix): Tracking {
  if (!state.running || ![fix.latitude, fix.longitude, fix.accuracy, fix.timestamp].every(Number.isFinite) || Math.abs(fix.latitude) > 90 || Math.abs(fix.longitude) > 180 || fix.accuracy < 0 || fix.accuracy > 35 || fix.timestamp < state.since || fix.timestamp <= (state.lastSeen ?? state.last?.timestamp ?? 0)) return state;
  if (!state.last) return { ...state, last: fix, lastSeen: fix.timestamp, error: undefined };
  // Stationary fixes keep the signal fresh without moving the distance anchor.
  // Use that fresh timestamp for speed checks so a jump after a long stop cannot
  // borrow the entire waiting time and appear to be plausible driving.
  const seconds = (fix.timestamp - (state.lastSeen ?? state.last.timestamp)) / 1000;
  const km = kmBetween(state.last, fix);
  if (fix.timestamp - (state.lastSeen ?? state.last.timestamp) > 120000) return { ...state, last: fix, lastSeen: fix.timestamp, gaps: state.gaps + 1 };
  if (km / seconds * 3600 > 180) return { ...state, gaps: state.gaps + 1 };
  if (km * 1000 < Math.max(8, (fix.accuracy + state.last.accuracy) / 2)) return { ...state, lastSeen: fix.timestamp };
  return { ...state, km: state.km + km, last: fix, lastSeen: fix.timestamp, error: undefined };
}
