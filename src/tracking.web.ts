import { Tracking } from './distance';
export function readTracking(): Tracking | null { return null; }
export async function startTracking(_session: string): Promise<void> { throw new Error('Background GPS requires the installed Android or iOS app. Enter distance manually in the browser.'); }
export async function pauseTracking(): Promise<Tracking | null> { return null; }
export async function trackingStatus(): Promise<Tracking | null> { return null; }
export async function clearTracking(): Promise<void> {}
