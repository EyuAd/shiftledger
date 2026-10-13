# ShiftLedger

A country-neutral finance tracker for individual rideshare and taxi drivers. Expo / React Native / TypeScript targets Android, iOS and a browser preview.

## Version 1.5.0 — daily tracking, refined

- Polished every main screen in light and dark mode: clearer profit hierarchy, exact cents, responsive cards, readable small-phone reports, and an active-shift shortcut throughout the app.
- Earnings forms preview take-home amounts, offer Today/Yesterday date shortcuts, preserve dirty drafts on close, and prevent dismissal while saving. Record, shift and fuel histories load in bounded groups.
- Fuel reports explain full-to-full measurement, distinguish open/completed tanks, and flag unassigned records. GPS handles precise-location requirements, permission/start/pause races, signal loss and stationary jumps more clearly.
- Storage retries transient startup failures. If saved data cannot open, the startup screen can validate a full backup, show its contents, and recover only after explicit confirmation. Failed saves and cancelled recovery preserve existing data.
- CSV imports now round-trip large app exports and formula-safe text correctly, with byte and parser limits. Browser tabs refuse to overwrite records saved by another tab.
- Settings includes a driver guide and a factual privacy/data explanation. Unconfigured cloud controls are hidden. Android automatic backup is disabled; use full file backups. Unneeded overlay and broad storage permissions are removed.
- Backward-compatible ledger format, existing signing key, Android version code 6. No new dependencies or backend account required.

The APK targets personal offline use. Export a full backup before updating and install over the existing app. Physical-road GPS accuracy, manufacturer battery behavior and long-duration device testing still require a real phone. Optional cloud account functionality is not configured in this build.

Validation: 51 app tests, six APK-transfer tests, TypeScript, ESLint, web export, and eight browser workflow suites passed. Browser coverage includes 320px and 390px phones, desktop layouts, light/dark themes, entry/edit/repeat, full-tank calculations, exact ETB amounts, startup backup recovery, failed saves and stale-tab protection. The signed APK passed package, original signing certificate, permissions, architectures, checksum and 16 KiB alignment checks. See `qa/release-1.5-results.json` and `qa/apk-1.5-results.json`.

The exact signed APK passed Android 14 emulator checks for a 1.4.0 upgrade retaining its ETB record, offline exact-amount persistence, System/Light/Dark appearance, unsaved-draft protection, manual shift completion and restart persistence, and the Repeat action. All five screens were visually reviewed at 130% text size. See `qa/native-ship-1.5.0-verify-results.json`, which also records a corrected test-input targeting issue and the resumed checks. APK SHA-256: `651e15e985c1efd7181e3ce640930523b6be767782cce92c23c77fa25bea903d`.

Simulated GPS checks passed foreground distance, exclusion of paused driving, background accumulation (0.17 to 0.26 km), cold-restart retention, final shift save and no Java crash. The test settles the emulator's starting position before introducing realistic short movements; sudden simulated coordinate jumps are correctly rejected. See `qa/native-ship-1.5.0-gps-results.json`. This does not establish physical-road accuracy or battery behavior.

## Version 1.4.0 — dark mode

The launcher, adaptive and monochrome Android icons, favicon, and in-app mark now share the editable S-road artwork in `assets/icon.svg`. Light and dark native splash screens replace the old placeholder; the branded ledger-loading and recovery screens use matching colors and the ShiftLedger wordmark. The native splash stays visible until local records have loaded, with no artificial launch delay. Render platform images with `scripts/generate-brand-assets.cjs` using Sharp (or set `SHIFTLEDGER_SHARP` to its module path).

Settings → Appearance offers System, Light and Dark. Changes save immediately, survive restart, and travel with full JSON backups. Older ledgers without the new optional preference follow the device theme. System mode responds to appearance changes while the app is open; explicit choices override the app's appearance without changing the device setting.

The shared palette covers navigation, cards, charts, fuel/GPS panels, bottom sheets, inputs, notices, and errors. Navy profit cards and emerald accents remain recognizable in both themes. Changing themes does not reset an open entry or unsaved driver preferences. Android/iOS support automatic appearance, native status bars follow the resolved theme, and web follows the browser preference.

Validation includes 32 unit tests (including appearance backup compatibility and palette contrast), TypeScript, ESLint, and browser checks for live system changes, persistence, explicit overrides, forms, all five mobile screens, and desktop rendering. Theme screenshots and results are in `qa/`. `scripts/build-android.ps1 -Incremental` applies configuration through Expo's `--no-clean` prebuild option when reusing the existing generated native project.

The final signed Android 1.4.0 APK (version code 5) passed an Android 14 emulator upgrade from 1.3 with its ETB record retained, light/dark cold launches, and visual checks of both native splash screens and the in-app logo. Package, original signing certificate, ARM64/x86_64 architectures, and 16 KiB alignment checks passed. See `qa/apk-1.4-results.json` and `qa/brand-native-results.json`. APK SHA-256: `d4a95ac632dee44190cf4d9af10bd77fbd18f399c5d8ba7b748fa53fcd9e41fd`.

Full native appearance checks passed before the branding update: saved-theme persistence, dark-mode earnings entry, a manual Light override, and live System changes (`qa/theme-native-results.json` records that earlier APK hash). Their final-build rerun was interrupted by emulator System UI instability and UIAutomator exit 137 after the cold-launch checks completed. The final browser theme and branded-loading workflows passed; no physical phone was tested. Six transfer tests and a complete local reconstruction verify the upload patch produces the exact signed APK.

## Version 1.3.0 — UI refresh

- Warm off-white surfaces, borderless rounded cards, stronger navy/emerald hierarchy, and clearer selected navigation.
- Home highlights weekly operating profit, today's saved distance/hours/expenses, and quick entry actions. Daily metrics exclude an unfinished shift; its live distance remains on the driving screen.
- Driving features a large GPS counter and signal state, with pause/resume controls and expandable privacy/help. Signal errors and gaps remain visible.
- Fuel reports emphasize distance, economy and profit, show opening/closing odometers, and move calculation details into expandable sections. Open tanks still wait for a closing full fill; no fuel-level gauge is fabricated.
- Mobile editors use bottom sheets with safe-area padding, larger amount inputs, category icons, optional notes, and the last recorded platform/category/payment as defaults. Desktop editors remain centered. Native action buttons use light system haptic feedback where supported.
- Ledger records group by date with net totals for displayed records. The action menu reveals Repeat; editing remains a tap on the record. The saved ledger format and calculation logic are unchanged.

Validation: 30 calculation/GPS unit tests, TypeScript and ESLint, 360px browser workflows for entry/edit/repeat/filter/export and all five routes, and the 390px full/partial fuel-fill and shift-completion workflow. Screenshots and results are in `qa/`.

Android release: `releases/ShiftLedger-1.3.0-android.apk` (version code 4, ARM64 + x86_64, original signing certificate). SHA-256: `a600495f29c0628b01f5f61a70b46618c8d896482ad7dc957b15357ee6936feb`. An Android 14 emulator upgrade from 1.2 retained a seeded ETB record; simulated movement measured 0.55 km before pausing and 0.88 km after background tracking. Pause exclusion, restart persistence, and finishing through the new form passed without a Java crash. See `qa/apk-1.3-results.json` and `qa/ui-1.3-native-results.json`. Physical-road accuracy, battery use, and tactile haptic quality were not evaluated by this emulator check.

## Version 1.2.0 — GPS and fuel reports

- Start a shift with GPS distance or manual distance. Native GPS requests foreground and background location permissions, shows an Android foreground-service notification, and supports pause/resume for personal driving. GPS is disabled in demo mode and on the web.
- The distance accumulator persists separately in local SQLite. It filters inaccurate fixes, drift, duplicates, implausible speed, and gaps over two minutes. It keeps only the latest fix, not a route history. Finish pauses GPS and prefills editable distance. A cancelled finish leaves GPS paused.
- GPS remains an estimate: battery restrictions, force-stop, revoked permission, or lost signal can interrupt it. Review the status and correct final distance using the odometer. Real-road accuracy and battery testing on an ARM64 phone remain necessary.
- Reports → Fuel & tanks records full and partial fills, litres, price, odometer, and personal kilometres since the previous fill. Readings use canonical kilometres and litres, independently of the shift display unit. The first fill must be full; subsequent odometers must increase. Correct the latest fill without duplicating its expense.
- Consecutive full fills define a tank interval. Litres and fuel cost include intervening partial fills plus the closing fill, excluding the opening fill. Fuel cost is estimated from replacement purchases and allocated by business/total distance. The report includes km/L, fuel cost/km, assigned gross earnings plus tips, fees, other costs, net operating profit, and profit/business km. An open tank does not show invented final efficiency or profit.
- Earnings and expenses have an explicit tank selector, defaulting to the latest full fill for new records. Historical/imported entries remain unassigned until edited. Two fills on the same day remain distinct. Linked fuel expenses cannot be repeated or edited separately from their fill.
- Full JSON backups include tank records and assignments; financial CSV exports do not include tank relationships. Current GPS totals stay on the original device until saved as a completed shift. Restore/clear stops tracking. Switching to demo pauses personal tracking.

Validation: 30 unit tests, type checking, lint, the mobile browser fuel workflow, and signed APK package/permission/architecture/checksum/alignment checks passed. The final APK (SHA-256 `d4bebd75f71ba7b023d158ff02db6a8344da6d24d265f02ac3123bf0bb19585e`) passed a 1.1-to-1.2 data-retention check and simulated GPS tests on Android 14: 0.55 km foreground travel, no added distance while paused, 0.88 km after background travel, persistence after a cold restart, successful shift completion, and no Java crash. The Android build explicitly declares RECEIVE_BOOT_COMPLETED because Expo TaskManager persists its location jobs.

Version 1.2.0 used Android version code 3. Existing version-1 ledgers remain readable. The new native permissions require installing the new APK; a web update alone cannot add background GPS.

## Version 1.1.0 (previous release)

- Navy-and-emerald interface with the ShiftLedger S-road symbol, clearer mobile cards and an active-shift reminder on the dashboard.
- ETB (Ethiopian birr) in onboarding and settings, with exact two-decimal entry, display, CSV and JSON backup support. Existing currency locking still applies; no currency conversion is performed. New ETB workspaces start without a guessed weekly goal.
- Weekly goal pacing shows the average remaining daily operating profit needed through Sunday, including today. This is a target calculation, not a forecast.
- Week-to-date profit comparison uses the same weekdays from the previous week. Best recorded day, largest cost and payment-method payout breakdowns appear in Reports.
- Tap chart days for amounts. Filter the ledger by category or platform, payment method, search and period, with matching totals and filtered exports.
- Repeat a record into a new draft dated today, review it, then save. Canceling leaves the ledger unchanged.

The data format remains version 1, so existing local records and backups remain compatible. The Android app version is 1.1.0 with version code 2; a local build writes `releases/ShiftLedger-1.1.0-android.apk` using the existing signing key.

Validation for this update: typecheck, lint, 23 calculation/data tests, both browser workflow suites, 360px/390px layout checks, and web/Android/iOS bundle exports passed. The signed 1.1.0 Android APK was built locally and passed package/version/architecture checks, signing-certificate verification, SHA-256 verification, and 16 KiB ZIP alignment verification. On 9 October 2026, this exact APK passed installation, ETB onboarding, earnings and expense calculations, repeat-draft cancellation, and saved-data recovery after a cold restart in an Android 14 x86_64 emulator with airplane mode enabled. Physical-phone testing remains.

## Download the Android app

Download the APK and SHA-256 checksum from the [ShiftLedger 1.5.0 release](https://github.com/EyuAd/shiftledger/releases/tag/v1.5.0). The same files are available locally in `releases/` as `ShiftLedger-1.5.0-android.apk` and `ShiftLedger-1.5.0-android.apk.sha256`. Copy the APK to your phone, open it, and allow installation from the browser or file manager when Android asks. This build supports ARM64 phones and x86_64 emulators on Android 7 or later. Its package ID and signing key match 1.0.0, enabling installation as an update; install over the existing app without uninstalling to retain local records.

Downloads require a GitHub account with access to this private repository. The [original preview release (1.0.0)](https://github.com/EyuAd/shiftledger/releases/tag/v1.0.0-android-preview.1) remains available for reference.

The installed app runs independently and saves records offline. Cloud backup is not configured in this preview. Historical validation: on 8 October 2026, version 1.0.0 passed installation, onboarding, earnings and expense entry, and saved-data recovery after a cold restart in an Android 14 emulator with airplane mode enabled. Those results apply to 1.0.0.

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

Cloud controls are hidden when this build has no backend configuration. Cloud resources/credentials are not provisioned. Live authentication, backups and RLS need integration testing against your project before release. Password recovery, account deletion, app locking, retention and server-side payload limits remain work before enabling cloud accounts in a distributed build.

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

Tests cover money precision including ETB, fees/tips, losses/reserves, dates and periods, imports, duplicate IDs, invalid backups, demo separation, matched-week comparisons, goal pacing and report breakdowns. Physical devices must still verify native SQLite, file pickers, sharing, keyboards, safe areas and app lifecycle behavior.

`scripts/browser-check.cjs` also exercises demo separation, live entry forms, validation, reload persistence, distance conversion, CSV deduplication and full backup restore in an isolated Playwright browser. Set `SHIFTLEDGER_PLAYWRIGHT` to a Playwright module path if it is not installed locally, and `SHIFTLEDGER_BROWSER` to an existing Chrome/Chromium executable if needed. It saves screenshots and a JSON result in `qa/`. The local static preview can be started with `python scripts/serve.py` after an export; `start-preview.ps1` starts an Expo development preview using the bundled runtime when available.

`scripts/browser-next-check.cjs` adds ETB onboarding and persistence, currency locking, goal pacing, repeat-draft cancellation/saving, combined filters and filtered CSV exports. It also checks all screens and the entry dialog at a 360px phone width. It uses the same browser environment variables and accepts `SHIFTLEDGER_URL` for a different preview address.

## Store builds

### Installable Android APK

Windows builds need Node 24, an available JDK 17, and these Android SDK components: Platform 36, Build Tools 35.0.0 and 36.0.0, NDK 27.1.12297006, and CMake 3.22.1. Point `JAVA_HOME` or `-JavaDirectory` at the JDK 17 installation.

For deep Windows checkout paths, the Ninja executable in the SDK's `cmake\3.22.1\bin` directory must be version 1.12 or newer; [Ninja 1.12 added support for paths longer than 260 characters](https://github.com/ninja-build/ninja/releases/tag/v1.12.0). The verified local tool setup uses Ninja 1.13.2 in place of the bundled 1.10.2. Windows long-path support was already enabled (`LongPathsEnabled=1`); no registry change was needed.

```powershell
npm ci
npm run build:android:local
# Alternatively, pass the root of your JDK 17 installation:
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/build-android.ps1 -JavaDirectory 'C:\Java\jdk-17'
```

The script generates native code through Expo, builds a release APK with its JavaScript/assets bundled, signs it with a private local key, and writes `releases/ShiftLedger-1.5.0-android.apk` plus a SHA-256 checksum. This build runs independently of Metro, Expo Go, and the browser preview. It supports ARM64 phones and x86_64 emulators on Android 7+; pass `-Architectures 'armeabi-v7a,arm64-v8a,x86_64'` to include older 32-bit phones.

Copy the APK to an Android phone, open it, and allow installation from the file manager/browser when Android asks. Start with your own empty ledger or explore the separate demo. Local earnings, costs, shifts, reports, CSV and backups work without a cloud account. Cloud backup is available only when the Supabase environment is configured during the build.

**Back up the `.signing` directory privately.** It contains the unique keystore and its password, and is excluded from Git and EAS uploads. Keep the same key for every future APK update. Never upload this directory to GitHub or distribute it with the APK. Increase `android.versionCode` in `app.json` before a subsequent release.

EAS remains the recommended hosted build path: sign in with `npx eas-cli@latest login`, then run `npm run build:android:cloud`. Before switching an existing installation to EAS builds, import its original signing key through `eas credentials` so updates retain access to saved records.

Alternatively, run the **Android APK** workflow manually in GitHub Actions. It compiles an **unsigned** APK without receiving your signing key. Download and extract its artifact, then sign it using `scripts/build-android.ps1 -InputApk <path-to-app-release-unsigned.apk>` (plus `-JavaDirectory` if necessary). Only the signed file in `releases/` is installable. The workflow does not publish a release automatically.

For unreliable upload connections, `scripts/apk-transfer.py create <unsigned.apk> <signed.apk> signed-apk.patch.json.gz` creates a small patch from the public APK bytes. Install `bsdiff4==1.2.6` in your Python environment for the binary-delta fallback used when whole ZIP entries differ. Upload that patch to an existing release and run **Publish signed Android APK** with the original artifact ID, release tag, and the locally tested APK's SHA-256. It reuses the CI artifact, verifies the reconstructed file matches the tested APK exactly, then publishes it and a checksum using the version in `app.json`. Both transfer formats enforce a 32 MiB decoded patch limit and a 150 MiB APK limit. The original artifact must still be available. Alternatively, create the patch against an earlier signed release APK and pass `base_release_tag` instead of `artifact_id`; the workflow downloads that release as its verified base, avoiding artifact-expiry dependencies. The private signing key and password remain on your computer.

### App stores

Choose identifiers you own in `app.json`, then configure Expo, Apple Developer and Google Play accounts. `eas.json` contains internal Android APK and production profiles.

```sh
npx eas-cli@latest build --profile preview --platform android
npx eas-cli@latest build --profile production --platform all
```

JavaScript bundle exports do not prove store readiness. Device QA, signing, privacy policy, account recovery/deletion, security review and store review remain necessary.

## Proposed next release

Receipt attachments, recurring vehicle costs, maintenance reminders, and normalized transaction sync with an outbox, idempotent operations and conflict handling. GPS tracking is implemented; real-road accuracy, battery, and manufacturer-specific lifecycle testing remain. Platform imports require provider access and user authorization. Country-specific taxes and bank/mobile-money imports follow the selected launch markets. Subscriptions follow the selected pricing model.
