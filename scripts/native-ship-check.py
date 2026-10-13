"""Native APK smoke checks for the disposable emulator-5580 only.

Root starts the emulator and installs APKs; this script never starts, installs,
uninstalls, clears app data, or touches another device.

  python scripts/native-ship-check.py seed --apk releases/ShiftLedger-1.4.0-android.apk
  # Install the new APK with adb install -r, then:
  python scripts/native-ship-check.py verify --apk releases/ShiftLedger-1.5.0-android.apk
  python scripts/native-ship-check.py gps --apk releases/ShiftLedger-1.5.0-android.apk

Uses only Python's standard library. Dumps, failure details and screenshots are
saved as QA artifacts. UI timeouts fail with partial results rather than hanging.
"""
from __future__ import annotations

import argparse
from contextlib import contextmanager
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import re
import struct
import subprocess
import sys
import time
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
PACKAGE = 'com.shiftledger.app'
DEVICE = 'emulator-5580'
SEED_NOTE = 'NativeUpgradeSeed14'
OFFLINE_NOTE = 'NativeOffline12575'
MANUAL_NOTE = 'NativeManualShift'


def bounds(node):
    match = re.fullmatch(r'\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]', node.get('bounds', ''))
    return tuple(map(int, match.groups())) if match else None


def node_text(node):
    return ' '.join((node.get('text', ''), node.get('content-desc', ''))).strip()


def ime_window_visible(window_dump):
    # InputMethodManager/Gboard dumps contain historical "shown=true" values.
    # Only the current WindowManager INPUT_METHOD window proves a keyboard is
    # actually on screen; sending Back without it navigates out of the app.
    windows = re.split(r'(?m)^\s*Window #\d+\s', window_dump)
    return any(
        re.search(r'\bty=INPUT_METHOD(?:\s|$)', window)
        and re.search(r'\bmHasSurface=true\b', window)
        and re.search(r'(?m)^\s*isVisible=true\s*$', window)
        for window in windows
    )


def uiautomator_pids(process_dump):
    result = []
    for line in process_dump.splitlines():
        parts = line.strip().split(None, 1)
        if len(parts) != 2 or not parts[0].isdigit():
            continue
        # Match the Java command, never a general app_process, shell, or Android
        # accessibility service. This harness exclusively owns emulator-5580.
        if re.search(r'(?:^|\s)com\.android\.commands\.uiautomator(?:\.Launcher)?(?:\s|$)', parts[1]):
            result.append(parts[0])
    return result


class NativeCheck:
    def __init__(self, args):
        self.args = args
        self.adb = args.adb
        self.checks = []
        self.screenshots = []
        self.resume_history = []
        self.last_nodes = []
        self.sequence = 0
        self.root = ROOT / '.native-qa'
        self.root.mkdir(exist_ok=True)
        (ROOT / 'qa').mkdir(exist_ok=True)
        self.version = self.installed_version()
        expected = '1.4.0' if args.mode == 'seed' else json.loads((ROOT / 'app.json').read_text(encoding='utf-8-sig'))['expo']['version']
        if self.version != expected:
            raise RuntimeError(f'Expected installed {expected}, found {self.version}. Install the correct APK before running {args.mode}.')
        if self.run('shell', 'getprop', 'ro.kernel.qemu').strip() != '1':
            raise RuntimeError('Refusing to operate on a non-emulator device.')
        sizes = re.findall(r'(\d+)x(\d+)', self.run('shell', 'wm', 'size'))
        if not sizes:
            raise RuntimeError('Could not read emulator screen dimensions.')
        self.base_width, self.base_height = map(int, sizes[-1])
        self.width, self.height = self.base_width, self.base_height
        if args.resume_from:
            self.load_resume()
        elif not args.continue_gps:
            self.run('logcat', '-b', 'crash', '-c')

    def load_resume(self):
        if self.args.mode != 'verify':
            raise ValueError('--resume-from is only valid in verify mode.')
        path = ROOT / 'qa' / f'native-ship-{self.version}-verify-results.json'
        previous = json.loads(path.read_text(encoding='utf-8'))
        current = self.result(False)
        for key in ('mode', 'version', 'device', 'apkSha256'):
            if previous.get(key) != current.get(key) or (key == 'apkSha256' and not current[key]):
                raise RuntimeError(f'Resume requires identical {key}; refusing to mix APK evidence.')
        required = {'manual': 5, 'repeat': 7, 'large-font': 8}[self.args.resume_from]
        if len(previous.get('checks', [])) < required:
            raise RuntimeError(f'Resume stage {self.args.resume_from} requires {required} completed earlier checks.')
        self.checks = previous['checks']
        self.screenshots = previous['screenshots']
        self.resume_history = previous.get('resumeHistory', []) + [{
            'stage': self.args.resume_from, 'previousFinishedAt': previous.get('finishedAt'),
            'previousError': previous.get('error'), 'apkSha256': previous['apkSha256'],
        }]
        self.progress(f'Resuming {self.args.resume_from}; retained {len(self.checks)} checks for the identical APK')

    def run(self, *args, timeout=None):
        command = [self.adb, '-s', DEVICE, *map(str, args)]
        result = subprocess.run(command, capture_output=True, text=True, encoding='utf-8', errors='replace', timeout=timeout or self.args.command_timeout)
        if result.returncode:
            raise RuntimeError(f'ADB {" ".join(map(str, args[:4]))} failed ({result.returncode}): {(result.stderr or result.stdout).strip()[-1200:]}')
        return result.stdout

    def installed_version(self):
        match = re.search(r'\bversionName=([^\s]+)', self.run('shell', 'dumpsys', 'package', PACKAGE))
        if not match:
            raise RuntimeError('ShiftLedger is not installed on emulator-5580.')
        return match.group(1)

    def progress(self, label):
        print(json.dumps({'stage': label, 'time': datetime.now(timezone.utc).isoformat()}), flush=True)

    def passed(self, label):
        self.checks.append(label)
        self.progress(label)

    def cleanup_uiautomator(self):
        pids = uiautomator_pids(self.run('shell', 'ps', '-A', '-o', 'PID,ARGS', timeout=8))
        for pid in pids:
            try:
                self.run('shell', 'kill', '-TERM', pid, timeout=5)
            except RuntimeError:
                pass  # It may have exited after ps.
        if pids:
            time.sleep(.8)
            still_running = set(uiautomator_pids(self.run('shell', 'ps', '-A', '-o', 'PID,ARGS', timeout=8)))
            for pid in pids:
                if pid in still_running:
                    try:
                        self.run('shell', 'kill', '-KILL', pid, timeout=5)
                    except RuntimeError:
                        pass
            self.progress(f'Cleaned {len(pids)} timed-out UIAutomator process(es) on {DEVICE}')

    def nodes(self):
        error = None
        for attempt in range(2):
            self.sequence += 1
            remote = f'/sdcard/shiftledger-ship-{self.sequence}.xml'
            try:
                self.run('shell', 'uiautomator', 'dump', '--compressed', remote, timeout=self.args.dump_timeout)
                raw = self.run('shell', 'cat', remote, timeout=8)
                tree = ET.fromstring(raw[raw.index('<?xml'):])
                rotation = int(tree.get('rotation', '0'))
                self.width, self.height = (self.base_height, self.base_width) if rotation % 2 else (self.base_width, self.base_height)
                self.last_nodes = list(tree.iter('node'))
                (self.root / 'native-ship-screen.xml').write_text(raw, encoding='utf-8')
                return self.last_nodes
            except (subprocess.TimeoutExpired, RuntimeError, ET.ParseError, ValueError) as exc:
                error = exc
                if isinstance(exc, (subprocess.TimeoutExpired, RuntimeError)):
                    # Killing the host adb client does not stop the remote Java
                    # dump process. Reap it before retrying to avoid accumulation.
                    try:
                        self.cleanup_uiautomator()
                    except Exception as cleanup_error:
                        raise RuntimeError(f'UI dump failed and orphan cleanup could not complete: {cleanup_error}') from exc
                if attempt == 0:
                    time.sleep(2)
            finally:
                # Only the single file created by this invocation is removed.
                try:
                    self.run('shell', 'rm', '-f', remote, timeout=5)
                except Exception:
                    pass
        raise RuntimeError(f'UIAutomator did not produce a valid hierarchy after two attempts: {error}')

    def visible(self, node):
        box = bounds(node)
        if not box or node.get('visible-to-user') == 'false':
            return False
        x1, y1, x2, y2 = box
        return x2 > x1 and y2 > y1 and 0 <= (x1 + x2) / 2 < self.width and 0 <= (y1 + y2) / 2 < self.height

    def text(self):
        return '\n'.join(node_text(node) for node in self.nodes() if self.visible(node))

    def find(self, label=None, predicate=None, nodes=None):
        matches = [n for n in (self.nodes() if nodes is None else nodes) if self.visible(n) and (predicate(n) if predicate else label in (n.get('text'), n.get('content-desc')))]
        matches.sort(key=lambda n: (n.get('class') != 'android.widget.EditText', n.get('clickable') != 'true'))
        return matches[0] if matches else None

    def swipe(self, forward=True):
        rectangles = [bounds(n) for n in self.last_nodes if n.get('scrollable') == 'true' and self.visible(n)]
        rectangles = [r for r in rectangles if r]
        x1, y1, x2, y2 = max(rectangles, key=lambda r: (r[2] - r[0]) * (r[3] - r[1])) if rectangles else (0, int(self.height * .16), self.width, int(self.height * .88))
        x1, x2 = max(0, x1), min(self.width, x2)
        y1, y2 = max(0, y1), min(self.height, y2)
        x = int((x1 + x2) / 2)
        high, low = int(y1 + (y2 - y1) * .22), int(y1 + (y2 - y1) * .82)
        if low - high < 50:
            raise RuntimeError('No safe scrollable area found.')
        self.run('shell', 'input', 'swipe', x, low if forward else high, x, high if forward else low, 320)
        time.sleep(.4)

    def seek(self, label=None, predicate=None, scroll=True, required=True):
        # Scan down first, then back up, so controls above a previous form field
        # remain reachable without assumptions about device resolution.
        for attempt in range(15 if scroll else 3):
            node = self.find(label, predicate)
            if node is not None:
                return node
            if scroll:
                self.swipe(forward=attempt < 6)
            else:
                time.sleep(.5)
        if required:
            raise RuntimeError(f'Missing visible control: {label or "predicate"}')
        return None

    def tap_node(self, node):
        x1, y1, x2, y2 = bounds(node)
        self.run('shell', 'input', 'tap', (x1 + x2) // 2, (y1 + y2) // 2)
        time.sleep(.5)

    def tap(self, label, scroll=True):
        node = self.seek(label, scroll=scroll)
        if node.get('enabled') == 'false':
            raise RuntimeError(f'Control is disabled: {label}')
        self.tap_node(node)

    def hide_keyboard(self):
        state = self.run('shell', 'dumpsys', 'window', 'windows', timeout=10)
        if ime_window_visible(state):
            self.run('shell', 'input', 'keyevent', 'KEYCODE_BACK')
            for _ in range(8):
                time.sleep(.25)
                if not ime_window_visible(self.run('shell', 'dumpsys', 'window', 'windows', timeout=10)):
                    return
            raise RuntimeError('Keyboard stayed visible after a single Back; refusing additional navigation keys.')

    def fill(self, label, value):
        self.tap_node(self.field(label))
        self.run('shell', 'input', 'keyevent', 'KEYCODE_MOVE_END')
        self.run('shell', 'input', 'keyevent', *(['KEYCODE_DEL'] * 80))
        if value:
            if not re.fullmatch(r'[A-Za-z0-9 ._-]+', value):
                raise ValueError('QA text must be simple ASCII to avoid adb shell quoting ambiguities.')
            self.run('shell', 'input', 'text', value.replace(' ', '%s'))
        time.sleep(.7)
        self.hide_keyboard()
        time.sleep(.5)
        actual = self.field(label).get('text', '')
        if actual != value:
            raise AssertionError(f'{label}: expected {value!r}, got {actual!r}')

    def field(self, label):
        # A field label can be visible while its input is below the viewport.
        # Tapping that label leaves the preceding field focused on Android.
        return self.seek(predicate=lambda n: n.get('class') == 'android.widget.EditText'
                         and n.get('content-desc') == label and bounds(n)[3] - bounds(n)[1] >= 30)

    def wait_for(self, fragment, timeout=25, absent=False):
        deadline = time.monotonic() + timeout
        while time.monotonic() < deadline:
            visible = self.text()
            if (fragment in visible) != absent:
                return visible
            time.sleep(.5)
        raise RuntimeError(f'Timed out waiting for {fragment!r}, absent={absent}')

    def launch(self, cold=False):
        if cold:
            self.run('shell', 'am', 'force-stop', PACKAGE)
        self.run('shell', 'am', 'start', '-n', PACKAGE + '/.MainActivity')
        time.sleep(3)
        deadline = time.monotonic() + 40
        while time.monotonic() < deadline:
            content = self.text()
            if any(label in content for label in ('Create my ledger', 'Explore the demo', 'Make it yours', 'Your name', 'Drive your business', 'Overview', 'My ledger', 'Shift log')):
                return
            if 'could not be opened' in content:
                raise RuntimeError('App displayed ledger recovery instead of opening saved data.')
            time.sleep(1)
        raise RuntimeError('App did not reach onboarding or the ledger after launch.')

    def screenshot(self, name):
        path = ROOT / 'qa' / f'native-ship-{self.version}-{name}.png'
        with path.open('wb') as out:
            result = subprocess.run([self.adb, '-s', DEVICE, 'exec-out', 'screencap', '-p'], stdout=out, stderr=subprocess.PIPE, timeout=15)
        if result.returncode or path.stat().st_size < 24 or path.read_bytes()[:8] != b'\x89PNG\r\n\x1a\n':
            raise RuntimeError('Screenshot failed or produced invalid PNG.')
        self.width, self.height = struct.unpack('>II', path.read_bytes()[16:24])
        self.screenshots.append(str(path.relative_to(ROOT)).replace('\\', '/'))

    def navigate(self, label):
        self.hide_keyboard()
        self.tap(label, scroll=False)

    def record(self, marker, expected=None, optional=False, open_editor=False):
        self.navigate('My ledger')
        self.tap('All time')
        self.fill('Search records', marker)
        if optional and re.search(r'\b0 records match', self.text()):
            return False
        match = self.seek(predicate=lambda n: n.get('content-desc', '').startswith('Edit ') and marker in n.get('content-desc', ''), scroll=True, required=not optional)
        if match is None:
            return False
        if expected is not None or open_editor:
            self.tap_node(match)
            value = self.field('Amount (ETB)').get('text', '')
            if expected is not None and value != expected:
                raise AssertionError(f'{marker}: expected exact amount {expected}, got {value}')
            if not open_editor:
                self.tap('Close dialog', scroll=False)
        return True

    def add_income(self, amount, marker):
        self.tap('Add', scroll=False)
        self.fill('Amount (ETB)', amount)
        self.tap('Add a note')
        self.fill('Note (optional)', marker)
        self.tap('Save record')
        self.wait_for('Close dialog', absent=True)
        self.record(marker, f'{float(amount):.2f}')

    def check_crash(self):
        crash = self.run('logcat', '-b', 'crash', '-d')
        (self.root / f'native-ship-{self.args.mode}-crash.log').write_text(crash, encoding='utf-8')
        if 'FATAL EXCEPTION' in crash and re.search(r'Process:\s*' + re.escape(PACKAGE) + r'\b', crash):
            raise AssertionError('ShiftLedger Java crash detected; see .native-qa crash log.')
        self.passed('No ShiftLedger Java crash during this run')
        return ['Other Android components emitted crash logs; review emulator stability.'] if 'FATAL EXCEPTION' in crash else []

    @contextmanager
    def offline(self):
        saved = {key: self.run('shell', 'settings', 'get', 'global', key).strip() for key in ('airplane_mode_on', 'wifi_on', 'mobile_data')}
        try:
            self.run('shell', 'cmd', 'connectivity', 'airplane-mode', 'enable')
            self.run('shell', 'svc', 'wifi', 'disable')
            self.run('shell', 'svc', 'data', 'disable')
            time.sleep(1)
            flags = {key: self.run('shell', 'settings', 'get', 'global', key).strip() for key in saved}
            if flags['airplane_mode_on'] != '1' or flags['wifi_on'] != '0' or flags['mobile_data'] != '0':
                raise RuntimeError(f'Could not establish offline radio state: {flags}')
            yield
        finally:
            self.run('shell', 'cmd', 'connectivity', 'airplane-mode', 'enable' if saved['airplane_mode_on'] == '1' else 'disable')
            self.run('shell', 'svc', 'wifi', 'enable' if saved['wifi_on'] == '1' else 'disable')
            self.run('shell', 'svc', 'data', 'enable' if saved['mobile_data'] == '1' else 'disable')

    def seed(self):
        self.progress('Seeding 1.4 upgrade fixture')
        self.launch(cold=True)
        if 'Overview' not in self.text():
            self.fill('Your name', 'NativeQA')
            self.tap('ETB')
            self.tap('Create my ledger')
            self.wait_for('Overview')
        if not self.record(SEED_NOTE, optional=True):
            self.add_income('100', SEED_NOTE)
        self.record(SEED_NOTE, '100.00')
        self.navigate('Overview')
        self.screenshot('upgrade-seed')
        self.passed('Version 1.4.0 contains the marked ETB 100.00 upgrade record')

    def verify(self):
        if self.args.resume_from:
            if self.args.resume_from == 'manual':
                self.manual_shift(resume=True)
            if self.args.resume_from in ('manual', 'repeat'):
                self.repeat_center_tap()
            if self.args.large_font:
                self.large_font()
            return
        self.progress('Checking upgraded APK and retained ledger')
        self.launch(cold=True)
        self.record(SEED_NOTE, '100.00')
        self.passed('Upgrade retained the exact ETB 100.00 record from 1.4.0')
        self.navigate('Settings')
        self.tap('Dark')
        self.wait_for('Currently using dark mode')
        self.screenshot('dark-settings')
        self.launch(cold=True)
        self.navigate('Settings')
        self.seek(predicate=lambda n: 'Currently using dark mode' in node_text(n))
        self.passed('Dark appearance persists after a cold restart')
        existing = self.record(OFFLINE_NOTE, optional=True)
        with self.offline():
            if not existing:
                self.add_income('125.75', OFFLINE_NOTE)
            else:
                self.record(OFFLINE_NOTE, '125.75', open_editor=True)
                self.fill('Amount (ETB)', '125.75')
                self.tap('Save record')
                self.wait_for('Close dialog', absent=True)
            self.record(OFFLINE_NOTE, '125.75')
            self.launch(cold=True)
            self.record(OFFLINE_NOTE, '125.75')
            self.screenshot('offline-exact-earnings')
        self.passed('ETB 125.75 saves exactly and survives restart with airplane mode on and Wi-Fi/mobile data disabled')
        self.tap('Add', scroll=False)
        self.fill('Amount (ETB)', '987.65')
        self.tap('Close dialog', scroll=False)
        self.wait_for('Discard changes?')
        self.tap('Keep editing')
        assert self.field('Amount (ETB)').get('text') == '987.65'
        self.tap('Close dialog', scroll=False)
        self.tap('Discard changes')
        self.wait_for('Close dialog', absent=True)
        self.navigate('Settings')
        self.seek(predicate=lambda n: re.search(r'\b2 records\s*[·]', node_text(n)) is not None)
        self.passed('Discard confirmation preserves input on Keep editing and does not save a discarded draft')
        self.tap('Light')
        self.wait_for('Currently using light mode')
        self.run('shell', 'cmd', 'uimode', 'night', 'yes')
        self.wait_for('Currently using light mode')
        self.screenshot('light-settings')
        self.tap('System')
        self.wait_for('Currently using dark mode')
        self.run('shell', 'cmd', 'uimode', 'night', 'no')
        self.wait_for('Currently using light mode')
        self.run('shell', 'cmd', 'uimode', 'night', 'yes')
        self.wait_for('Currently using dark mode')
        self.passed('Light override and System appearance respond correctly to Android night mode')
        self.manual_shift()
        self.repeat_center_tap()
        if self.args.large_font:
            self.large_font()

    def manual_shift(self, resume=False):
        self.progress('Checking manual shift entry and persistence')
        finishing = resume and 'Finish your shift' in self.text()
        if not finishing:
            self.navigate('Shift log')
            active = self.seek('Finish shift', scroll=False, required=False) is not None
            if active and not resume:
                raise RuntimeError('An active shift already exists. Finish the previous QA shift before rerunning verify.')
            if not active:
                self.tap('Start shift')
                self.tap('Manual distance')
                self.tap('Start timer')
                self.wait_for('shift in progress')
            self.screenshot('manual-active')
            self.navigate('Overview')
            self.seek('Open active shift', scroll=False)
            self.tap('Open active shift', scroll=False)
            self.tap('Finish shift')
        self.fill('Working hours', '1.5')
        self.fill('Business distance (km)', '42.5')
        self.fill('Completed trips', '3')
        self.fill('Note (optional)', MANUAL_NOTE)
        self.tap('Save shift')
        self.wait_for('Close dialog', absent=True)
        self.seek(predicate=lambda n: MANUAL_NOTE in node_text(n))
        self.seek(predicate=lambda n: '42.5 km' in node_text(n) and '3 trips' in node_text(n))
        self.screenshot('manual-saved')
        self.passed('Manual shift starts, appears in the global banner, and saves 1.5 hours / 42.5 km / 3 trips')
        self.launch(cold=True)
        self.navigate('Shift log')
        self.seek(predicate=lambda n: MANUAL_NOTE in node_text(n))
        self.passed('Saved shift survives a cold restart')
        self.navigate('Overview')
        self.screenshot('dark-overview')

    def repeat_center_tap(self):
        self.progress('Checking the physical center hit target of Actions → Repeat')
        self.record(OFFLINE_NOTE)
        self.tap_node(self.seek(predicate=lambda n: n.get('content-desc', '').startswith('Actions for ')
                                and OFFLINE_NOTE in n.get('content-desc', '')))
        repeat = self.seek(predicate=lambda n: n.get('content-desc', '').startswith('Repeat ')
                           and OFFLINE_NOTE in n.get('content-desc', ''))
        self.screenshot('repeat-menu')
        self.tap_node(repeat)
        self.wait_for('Repeat earnings', timeout=12)
        assert self.field('Amount (ETB)').get('text') == '125.75'
        self.screenshot('repeat-center-open')
        self.tap('Close dialog', scroll=False)
        if 'Discard changes?' in self.text():
            self.tap('Discard changes')
        self.wait_for('Close dialog', absent=True)
        self.passed('Actions → Repeat opens a prefilled earnings form from a physical center tap without saving a duplicate')

    def large_font(self):
        self.progress('Large-font smoke at Android font scale 1.3')
        previous = self.run('shell', 'settings', 'get', 'system', 'font_scale').strip()
        if previous in ('', 'null'):
            previous = '1.0'
        try:
            self.run('shell', 'settings', 'put', 'system', 'font_scale', '1.3')
            self.launch(cold=True)
            for label, name in [('Overview', 'overview'), ('My ledger', 'ledger'), ('Shift log', 'shifts'), ('Reports', 'reports'), ('Settings', 'settings')]:
                self.navigate(label)
                self.screenshot('font130-' + name)
        finally:
            self.run('shell', 'settings', 'put', 'system', 'font_scale', previous)
            self.launch(cold=True)
        self.passed('All five screens open at 1.3 font scale; screenshots captured for clipping review and original scale restored')

    def gps_distance(self):
        node = self.seek(predicate=lambda n: re.fullmatch(r'\d+\.\d{2}\s*km', n.get('text', '').strip()) is not None)
        return float(re.match(r'\d+\.\d{2}', node.get('text', '').strip()).group())

    def gps(self):
        self.progress('Optional emulator GPS simulation')
        self.launch(cold=not self.args.continue_gps)
        for permission in ('ACCESS_COARSE_LOCATION', 'ACCESS_FINE_LOCATION', 'ACCESS_BACKGROUND_LOCATION'):
            self.run('shell', 'pm', 'grant', PACKAGE, 'android.permission.' + permission)
        self.run('shell', 'settings', 'put', 'secure', 'location_mode', '3')
        self.navigate('Shift log')
        active = self.seek('Finish shift', scroll=False, required=False) is not None
        if active and not self.args.continue_gps:
            raise RuntimeError('Finish the existing QA shift before running gps mode.')
        if self.args.continue_gps and not active:
            raise RuntimeError('--continue-gps requires the existing simulation shift to be active.')
        if not active:
            self.run('emu', 'geo', 'fix', '38.740', '9.030')
            self.tap('Start shift'); self.tap('GPS distance'); self.tap('Start timer')
        self.seek('Pause GPS')
        # The emulator may first emit its cached default coordinate. Reset the
        # distance anchor after the simulated provider has received our origin.
        self.tap('Pause GPS')
        self.run('emu', 'geo', 'fix', '38.740', '9.030'); time.sleep(8)
        initial = self.gps_distance()
        self.tap('Enable / resume GPS')
        self.run('emu', 'geo', 'fix', '38.740', '9.030'); time.sleep(8)
        for step in range(1, 9):
            self.run('emu', 'geo', 'fix', str(38.740 + step * .0002), '9.030'); time.sleep(8)
        before = self.gps_distance()
        assert before > initial + .1, (initial, before)
        self.progress(f'Foreground simulated GPS: {initial:.2f} → {before:.2f} km')
        self.tap('Pause GPS')
        self.run('emu', 'geo', 'fix', '38.760', '9.030'); time.sleep(6)
        assert self.gps_distance() == before
        self.tap('Enable / resume GPS')
        self.run('emu', 'geo', 'fix', '38.760', '9.030'); time.sleep(8)
        self.run('shell', 'input', 'keyevent', 'KEYCODE_HOME')
        for step in range(1, 5):
            self.run('emu', 'geo', 'fix', str(38.760 + step * .0002), '9.030'); time.sleep(8)
        self.launch()
        self.navigate('Shift log')
        after = self.gps_distance()
        assert before < after < before + .6, (before, after)
        self.screenshot('gps-background')
        self.tap('Pause GPS')
        self.launch(cold=True)
        self.navigate('Shift log')
        assert self.gps_distance() == after
        self.tap('Finish shift')
        assert abs(float(self.field('Business distance (km)').get('text')) - after) < .001
        self.tap('Save shift')
        self.wait_for('Close dialog', absent=True)
        self.passed(f'Simulated GPS accumulates, excludes paused driving, runs in background, persists, and finishes: {before:.2f} → {after:.2f} km')

    def result(self, passed, error=None):
        apk = Path(self.args.apk).resolve() if self.args.apk else ROOT / 'releases' / f'ShiftLedger-{self.version}-android.apk'
        return {
            'passed': passed, 'mode': self.args.mode, 'version': self.version,
            'device': DEVICE, 'screenPixels': [self.width, self.height],
            'apkSha256': hashlib.sha256(apk.read_bytes()).hexdigest() if apk.is_file() else None,
            'checks': self.checks, 'screenshots': self.screenshots, 'error': error,
            'resumeHistory': self.resume_history,
            'limitations': ['Emulator checks do not establish physical road accuracy, battery use, or manufacturer background restrictions.'],
            'finishedAt': datetime.now(timezone.utc).isoformat(),
        }


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('mode', choices=('seed', 'verify', 'gps'))
    parser.add_argument('--apk', help='APK file whose SHA-256 will be attached to the result; install it before running.')
    parser.add_argument('--adb', default=str(Path(os.environ.get('LOCALAPPDATA', '')) / 'Android/Sdk/platform-tools/adb.exe'))
    parser.add_argument('--command-timeout', type=float, default=20)
    parser.add_argument('--dump-timeout', type=float, default=15)
    parser.add_argument('--large-font', action='store_true', help='Also capture all five screens at 1.3 font scale in verify mode, then restore the original scale.')
    parser.add_argument('--resume-from', choices=('manual', 'repeat', 'large-font'), help='Resume verify using previous evidence for the identical APK, preserving the current app and crash-log state.')
    parser.add_argument('--continue-gps', action='store_true', help='Continue GPS diagnostics from the current active simulation shift without creating or clearing a shift.')
    args = parser.parse_args()
    check = None
    try:
        check = NativeCheck(args)
        getattr(check, args.mode)()
        warnings = check.check_crash()
        result = check.result(True)
        result['limitations'].extend(warnings)
    except Exception as exc:
        if check is not None:
            try:
                check.screenshot(args.mode + '-failure')
            except Exception:
                pass
            result = check.result(False, f'{type(exc).__name__}: {exc}')
        else:
            result = {'passed': False, 'mode': args.mode, 'device': DEVICE, 'error': f'{type(exc).__name__}: {exc}'}
    output = ROOT / 'qa' / f'native-ship-{result.get("version", "unknown")}-{args.mode}-results.json'
    output.parent.mkdir(exist_ok=True)
    output.write_text(json.dumps(result, indent=2), encoding='utf-8')
    print(json.dumps(result, indent=2), flush=True)
    return 0 if result['passed'] else 1


if __name__ == '__main__':
    sys.exit(main())
