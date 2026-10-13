const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const test = require('node:test');
const assert = require('node:assert/strict');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, filename);
const { emptyLedger } = require('../src/domain.ts');
const { utf8ByteLength, validateImportText, MAX_IMPORT_BYTES } = require('../src/file-limits.ts');

function isolatedModule(relativePath, dependencies = {}, globals = {}) {
  const filename = path.resolve(__dirname, '..', relativePath);
  const output = ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const exports = {};
  vm.runInNewContext(output, { exports, Error, JSON, ...globals, require: name => dependencies[name] ?? require(path.resolve(path.dirname(filename), name)) }, { filename });
  return exports;
}

function webStorage(seed = null) {
  let value = seed;
  let failure;
  return {
    getItem: () => value,
    setItem: (_key, next) => { if (failure) throw failure; value = next; },
    externalWrite: next => { value = next; },
    failWrites: error => { failure = error; },
  };
}

test('browser storage never overwrites malformed or externally updated records', async () => {
  const storage = webStorage('');
  const { loadLedger, saveLedger } = isolatedModule('src/storage.web.ts', {}, { localStorage: storage });
  await assert.rejects(loadLedger());
  await assert.rejects(saveLedger(emptyLedger()), /Reload this page/);
  assert.equal(storage.getItem(), '');
  storage.externalWrite(null);
  assert.equal(await loadLedger(), null);
  const initial = emptyLedger();
  await saveLedger(initial);
  const changed = { ...initial, settings: { ...initial.settings, name: 'Another tab' } };
  storage.externalWrite(JSON.stringify(changed));
  await assert.rejects(saveLedger(initial), /another tab/);
  assert.deepEqual(JSON.parse(storage.getItem()), changed);
  assert.deepEqual(await loadLedger(), changed);
  await saveLedger({ ...changed, settings: { ...changed.settings, name: 'After reloading' } });
  assert.equal(JSON.parse(storage.getItem()).settings.name, 'After reloading');
});

test('a browser quota failure preserves the old ledger and allows a later retry', async () => {
  const initial = emptyLedger();
  const original = JSON.stringify(initial);
  const storage = webStorage(original);
  const { loadLedger, saveLedger } = isolatedModule('src/storage.web.ts', {}, { localStorage: storage });
  await loadLedger();
  storage.failWrites(Object.assign(new Error('quota'), { name: 'QuotaExceededError' }));
  const next = { ...initial, settings: { ...initial.settings, currency: 'ETB' } };
  await assert.rejects(saveLedger(next), /previous records are safe/);
  assert.equal(storage.getItem(), original);
  storage.failWrites(undefined);
  await saveLedger(next);
  assert.deepEqual(JSON.parse(storage.getItem()), next);
  await assert.rejects(saveLedger({ ...next, entries: [{}] }), /record fields/);
  assert.deepEqual(JSON.parse(storage.getItem()), next);
});

test('browser startup recovery validates the backup, checks the reviewed source and keeps it on failed writes', async () => {
  const storage = webStorage('{damaged ledger');
  const { readStoredLedger, recoverLedger, loadLedger, saveLedger } = isolatedModule('src/storage.web.ts', {}, { localStorage: storage });
  const original = await readStoredLedger();
  const ledger = emptyLedger(); ledger.settings.currency = 'ETB';
  await assert.rejects(recoverLedger({ ...ledger, entries: [{}] }, original), /record fields/);
  assert.equal(storage.getItem(), original);
  storage.failWrites(new Error('Disk full'));
  await assert.rejects(recoverLedger(ledger, original), /Disk full/);
  assert.equal(storage.getItem(), original);
  storage.failWrites(undefined);
  storage.externalWrite('Changed since review');
  await assert.rejects(recoverLedger(ledger, original), /changed while you reviewed/);
  assert.equal(storage.getItem(), 'Changed since review');
  await recoverLedger(ledger, await readStoredLedger());
  assert.deepEqual(await loadLedger(), ledger);
  await saveLedger({ ...ledger, settings: { ...ledger.settings, name: 'Recovered driver' } });
  assert.equal(JSON.parse(storage.getItem()).settings.name, 'Recovered driver');
});

test('SQLite retries failed initialization, closes the failed handle and shares the successful connection', async () => {
  let opens = 0, closes = 0;
  let stored = null;
  const sqlite = {
    openDatabaseAsync: async () => {
      const attempt = ++opens;
      return {
        execAsync: async () => { if (attempt === 1) throw new Error('Device temporarily busy'); },
        closeAsync: async () => { closes++; },
        getFirstAsync: async () => stored === null ? null : { payload: stored },
        runAsync: async (_sql, payload) => { stored = payload; },
      };
    },
  };
  const { loadLedger, saveLedger } = isolatedModule('src/storage.ts', { 'expo-sqlite': sqlite });
  await assert.rejects(loadLedger(), /temporarily busy/);
  assert.equal(closes, 1);
  assert.equal(await loadLedger(), null);
  const ledger = emptyLedger(); ledger.settings.currency = 'ETB';
  await saveLedger(ledger);
  assert.deepEqual(await loadLedger(), ledger);
  assert.equal(opens, 2);
  await assert.rejects(saveLedger({ ...ledger, version: 2 }), /Unsupported backup/);
  assert.deepEqual(await loadLedger(), ledger);
});

test('SQLite retries a failed open and never treats a corrupt payload as a new workspace', async () => {
  let opens = 0;
  const sqlite = { openDatabaseAsync: async () => {
    if (++opens === 1) throw new Error('Open failed');
    return { execAsync: async () => {}, getFirstAsync: async () => ({ payload: '{broken' }) };
  } };
  const { loadLedger } = isolatedModule('src/storage.ts', { 'expo-sqlite': sqlite });
  await assert.rejects(loadLedger(), /Open failed/);
  await assert.rejects(loadLedger(), /JSON/);
  assert.equal(opens, 2);
});

test('SQLite startup recovery atomically checks original data and preserves it when replacement fails', async () => {
  let stored = '{damaged ledger';
  let failWrite = false;
  const transaction = {
    getFirstAsync: async () => ({ payload: stored }),
    runAsync: async (_sql, payload) => { stored = payload; if (failWrite) throw new Error('Write failed'); },
  };
  const sqlite = { openDatabaseAsync: async () => ({
    execAsync: async () => {}, ...transaction,
    withExclusiveTransactionAsync: async action => {
      const original = stored;
      try { await action(transaction); } catch (error) { stored = original; throw error; }
    },
  }) };
  const { readStoredLedger, recoverLedger, loadLedger } = isolatedModule('src/storage.ts', { 'expo-sqlite': sqlite });
  const original = await readStoredLedger();
  const ledger = emptyLedger(); ledger.settings.currency = 'ETB';
  await assert.rejects(recoverLedger(ledger, 'Wrong source'), /changed while you reviewed/);
  assert.equal(stored, original);
  failWrite = true;
  await assert.rejects(recoverLedger(ledger, original), /Write failed/);
  assert.equal(stored, original);
  failWrite = false;
  await recoverLedger(ledger, original);
  assert.deepEqual(await loadLedger(), ledger);
});

test('UTF-8 import limits count Ethiopian text, emoji and malformed surrogate code units as bytes', () => {
  for (const text of ['plain ASCII', 'አዲስ አበባ', 'café', '🚕 መንገድ', '\ud800', '\udc00', '\ud800A\udc00']) assert.equal(utf8ByteLength(text), Buffer.byteLength(text, 'utf8'));
  assert.equal(validateImportText('አዲስ አበባ'), 'አዲስ አበባ');
  assert.throws(() => validateImportText('ሀ'.repeat(Math.floor(MAX_IMPORT_BYTES / 3) + 1)), /20 MB/);
});

test('native picker rejects an oversized cached file even when picker size metadata is absent', async () => {
  let reads = 0;
  const { pickFile } = isolatedModule('src/files.ts', {
    'expo-file-system': { File: class { size = MAX_IMPORT_BYTES + 1; async text() { reads++; return '{}'; } } },
    'expo-document-picker': { getDocumentAsync: async () => ({ canceled: false, assets: [{ uri: 'file:///cache/import.json' }] }) },
    'expo-sharing': {},
  });
  await assert.rejects(pickFile(), /20 MB/);
  assert.equal(reads, 0);
});
