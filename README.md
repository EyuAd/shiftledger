# ShiftLedger

A country-neutral finance tracker for individual rideshare and taxi drivers. Expo / React Native / TypeScript targets Android, iOS and a browser preview.

## Run

Use Node 24 LTS (or Node 22.13+). From this folder:

```sh
npm ci
npm start
npm run web
```

Scan the development QR code with a compatible Expo Go installation, or use a device development build. Expo SDK 57 support depends on the installed Expo Go version. A local iOS simulator requires macOS; EAS can build iOS in the cloud from Windows.

## Implemented

- Currency and distance units selected during onboarding; no account needed to start.
- Demo workspace separate from personal records.
- Add, edit and delete gross earnings, platform fees, tips and categorized expenses.
- Uber, Bolt, Lyft, inDrive, taxi and other income sources; cash, mobile money, card and bank labels.
- Persisted shift timer; manual shift history with hours, business distance and trip counts.
- Weekly dashboard, Monday-based chart, profit goals and user-defined reserve.
- Period filters, search, spending categories, platform payouts, profit/hour and profit/distance.
- Validated CSV import with review and ID deduplication; CSV export.
- Full JSON backup/restore and confirmation before replacement or clearing records.
- SQLite on Android/iOS; localStorage in the browser preview. Failed saves leave visible state unchanged.
- Optional Supabase email/password authentication and manual cloud backup/restore.

## Financial definitions

Money uses integer minor units (two decimals for supported currencies). Gross earnings are fares plus tips. Platform payout is gross minus platform fees. Operating profit subtracts recorded business expenses. Reserve applies to positive profit at the chosen rate; it is a planning estimate, **not calculated tax liability**. Payouts are not recorded again as new income.

Log one ride or a daily platform total without overlapping both. Shift hours include waiting time; shifts do not generate earnings entries. Hourly/distance figures divide period profit by completed shift totals, so records and shifts should cover the same work. No foreign-exchange conversion is performed. Currency is locked while records exist. Distance unit changes convert existing shift distances.

Payment methods are bookkeeping labels, not payment processing or linked bank accounts. Platform names indicate income sources, not affiliation or an active integration.

## Optional backend

1. Create your Supabase project and apply `supabase/migrations/001_backups.sql`.
2. Copy `.env.example` to `.env.local`. Set the URL and **publishable** key. Never embed a service-role key.
3. Enable email/password Auth, configure email confirmation and production mail delivery. Confirm a new account by email, then sign in from Settings.
4. Restart Expo. Back up and restore from Settings.

RLS enforces `auth.uid() = user_id`. Auth sessions use chunked SecureStore on native devices and localStorage in the browser preview. Native financial data currently uses ordinary SQLite, not SQLCipher. Backups replace the account's previous snapshot after confirmation; restores validate before replacing local records. Sign-in does not upload records automatically. This is a personal device workspace; sign-out leaves local records accessible.

Cloud resources/credentials are not provisioned. Live authentication, backups and RLS need integration testing against your project before release. Password recovery, account deletion, app locking, retention and server-side payload limits remain release work.

## CSV format

```csv
id,type,date,platform,category,amount,fees,tips,payment,note,currency
trip-001,income,2026-10-07,Uber,,100.00,20.00,5.00,Cash,Airport ride,USD
fuel-001,expense,2026-10-07,,Fuel,25.00,0.00,0.00,Card,Fuel refill,USD
```

Use the app's supported platforms/categories/payment methods. `id` is optional; omitting it generates new IDs, so reimports will add new records. Exported IDs preserve deduplication. Invalid rows reject the whole import. Quoted commas, quotes and multiline notes are supported. Exports guard text cells against spreadsheet formulas. JSON backups include shifts; CSV contains financial records only.

## Verification

```sh
npm run typecheck
npm run lint
npm test
npm run export:web
npm run export:native
```

Tests cover money precision, fees/tips, losses/reserves, dates and periods, imports, duplicate IDs, invalid backups and demo separation. Physical devices must still verify native SQLite, file pickers, sharing, keyboards, safe areas and app lifecycle behavior.

`scripts/browser-check.cjs` also exercises demo separation, live entry forms, validation, reload persistence, distance conversion, CSV deduplication and full backup restore in an isolated Playwright browser. Set `SHIFTLEDGER_PLAYWRIGHT` to a Playwright module path if it is not installed locally, and `SHIFTLEDGER_BROWSER` to an existing Chrome/Chromium executable if needed. It saves screenshots and a JSON result in `qa/`. The local static preview can be started with `python scripts/serve.py` after an export; `start-preview.ps1` starts an Expo development preview using the bundled runtime when available.

## Store builds

Choose identifiers you own in `app.json`, then configure Expo, Apple Developer and Google Play accounts. `eas.json` contains internal Android APK and production profiles.

```sh
npx eas-cli@latest build --profile preview --platform android
npx eas-cli@latest build --profile production --platform all
```

JavaScript bundle exports do not prove store readiness. Device QA, signing, privacy policy, account recovery/deletion, security review and store review remain necessary.

## Proposed next release

Receipt attachments, recurring vehicle costs, maintenance reminders, and normalized transaction sync with an outbox, idempotent operations and conflict handling. Automatic mileage tracking needs native permissions and battery/lifecycle tests. Platform imports require provider access and user authorization. Country-specific taxes and bank/mobile-money imports follow the selected launch markets. Subscriptions follow the selected pricing model.
