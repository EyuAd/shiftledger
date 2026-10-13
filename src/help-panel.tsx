import React, { useState } from 'react';
import { Text, View } from 'react-native';
import Constants from 'expo-constants';
import { Dialog } from './forms';
import { Button, Card, Choices, Disclosure, Icon, useTheme } from './ui';

const guide = [
  ['A simple daily routine', 'Start a shift before you drive. Add each ride or a daily platform total as earnings. Record business expenses, then finish your shift with your hours, distance and completed trips. Review your profit on Home. Do not enter both individual rides and a daily total for the same work.'],
  ['Earnings, profit and your reserve', 'Earnings after fees = gross earnings + tips − platform fees. Operating profit subtracts the business expenses you have recorded. Your reserve is a planning amount taken from positive profit, not an extra expense or a tax calculation. Missing costs will make profit look higher.'],
  ['Automatic distance', 'GPS measures estimated business distance during a shift on Android. Choose GPS when starting, allow precise location and background access, and keep your phone’s location service on. Pause for personal driving. If the app or phone stops GPS, resume it and check missed distance against your odometer. You can always log distance manually.'],
  ['Full-tank fuel reports', 'Record a full fill with its odometer reading to open a tank. Log every partial fill, then the next full fill to close it. The distance between full fills and the litres added after the opening fill determine efficiency. Enter personal distance so business fuel cost is allocated correctly. Assign earnings and other costs to that tank for its profit estimate.'],
  ['Why tank profit can differ', 'Your ledger records the whole fuel purchase as an expense on its purchase date. Tank reports estimate fuel consumed between full fills and allocate only the business share. These answer different questions; never add tank fuel estimates as another expense. An open tank cannot yet show measured efficiency.'],
  ['Keep a recoverable backup', 'In Settings, choose Export full backup and finish saving the file from your phone’s share sheet. Keep a copy somewhere other than this phone. A full backup includes records, shifts, fuel fills and preferences. CSV contains financial records only. Restoring a backup replaces the current workspace; export it first. GPS must be resumed manually after a restore.'],
  ['Install an update safely', 'Install a newer ShiftLedger APK over the existing app. Do not uninstall first: uninstalling or clearing app storage removes your local ledger. Export a full backup before updating or moving to another phone.'],
] as const;
const privacy = [
  ['What stays on your device', 'Your name, vehicle, preferences, earnings, expenses, shifts and fuel fills are stored locally. This app does not include advertising or analytics tracking. It does not connect to your rideshare accounts, bank, or mobile money provider.'],
  ['Location use', 'Location is optional and is requested when you choose GPS tracking. While GPS is running, distance can be measured with the screen locked or another app open. The app keeps distance totals and the latest accepted location fix for calculation; it does not keep a route history or send location to a server. Pause GPS or finish the shift to stop measurement.'],
  ['Backups and sharing', 'Files you export contain readable financial information and are not password protected. Share only with people and storage services you trust. The app does not upload local records automatically. If cloud backup is available in a configured build, uploading requires signing in and choosing Back up now.'],
  ['Protecting and deleting your records', 'The local database is not separately encrypted by ShiftLedger. Protect your phone with a device lock and keep exported backups private. Clear this workspace in Settings removes the current local records, shifts, fuel fills and timer; preferences remain. It does not delete files you exported or separate cloud backups.'],
] as const;

export function HelpPanel() {
  const { ui } = useTheme(); const [open, setOpen] = useState(false); const [tab, setTab] = useState('Getting started');
  return <Card><View style={ui.row}><Icon name="help-circle-outline" /><Text style={ui.section}>Help & privacy</Text></View><Text style={ui.subtitle}>Get more from your ledger, understand your numbers, and keep your records safe.</Text><Button secondary icon="book-outline" onPress={() => setOpen(true)}>Open driver guide</Button><Text style={ui.small}>ShiftLedger {Constants.expoConfig?.version ?? '1.5.0'} · Independent from the rideshare platforms shown in the app.</Text>{open && <Dialog title="Your driver guide" onClose={() => setOpen(false)}><Choices values={['Getting started', 'Privacy & data']} value={tab} onChange={setTab} />{(tab === 'Getting started' ? guide : privacy).map(([title, text], i) => <View key={`${tab}-${title}`} style={{ borderBottomWidth: 1, borderBottomColor: ui.divider.backgroundColor, paddingBottom: 8 }}><Disclosure title={title} initiallyOpen={i === 0}><Text style={ui.text}>{text}</Text></Disclosure></View>)}</Dialog>}</Card>;
}
