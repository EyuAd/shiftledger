const fs = require('node:fs');
const ts = require('typescript');
const test = require('node:test');
const assert = require('node:assert/strict');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, filename);
const { emptyLedger, validateLedger, summarize } = require('../src/domain.ts');
const { fillExpense, tankReports } = require('../src/fuel.ts');
const { acceptFix } = require('../src/distance.ts');
const fill = (id, odo, litres, cost, full=true, personalKm=0) => ({ id, date:'2026-10-10', odometerKm:odo, litres, cost, full, personalKm, payment:'Cash' });
function fixture() {
  const l=emptyLedger(); l.settings.currency='ETB';
  l.fuelFills=[fill('a',1000,40,400000),fill('b',1200,10,100000,false,20),fill('c',1500,30,300000,true,30)];
  l.entries=l.fuelFills.map(fillExpense);
  l.entries.push({id:'ride',type:'income',date:'2026-10-10',platform:'Taxi',category:'',amount:1000000,tips:50000,fees:100000,payment:'Cash',note:'',tankId:'a'});
  l.entries.push({id:'wash',type:'expense',date:'2026-10-10',platform:'',category:'Maintenance',amount:50000,tips:0,fees:0,payment:'Cash',note:'',tankId:'a'});
  return l;
}
test('full-to-full accounts for partial fills, personal driving and ETB profit without double fuel',()=>{
  const l=validateLedger(fixture()); const r=tankReports(l).find(r=>r.start.id==='a');
  assert.deepEqual([r.distance,r.business,r.litres,r.efficiency,r.fuelCost,r.businessFuel,r.gross,r.fees,r.other,r.profit],[500,450,40,12.5,400000,360000,1050000,100000,50000,540000]);
  assert.equal(r.perKm,1200);
  assert.equal(summarize(l,'all',new Date('2026-10-10T12:00:00')).profit,100000); // Cash purchases also include the opening fill.
});
test('open tank never invents fuel economy or final profit; same-day tanks stay separate',()=>{
  const l=fixture(); const r=tankReports(l)[0]; assert.equal(r.start.id,'c');
  assert.equal(r.profit,null); assert.equal(r.efficiency,null); assert.equal(r.gross,0);
});
test('tank completeness flags only unassigned financial records within the tank dates',()=>{
  const l=fixture();
  l.fuelFills[2].date='2026-10-11'; l.entries[2].date='2026-10-11';
  const record=l.entries.find(e=>e.type==='income');
  l.entries.push({...record,id:'unassigned-in-range',tankId:undefined,date:'2026-10-10'});
  l.entries.push({...record,id:'unassigned-after',tankId:undefined,date:'2026-10-12'});
  l.entries.push({...record,id:'unassigned-before',tankId:undefined,date:'2026-10-09'});
  const reports=tankReports(l);
  assert.equal(reports[1].unassignedRecords,1);
  assert.equal(reports[1].incomeRecords,1);
  assert.equal(reports[0].unassignedRecords,1);
  assert.equal(reports[0].incomeRecords,0);
});
test('fractional odometer readings do not create negative business fuel or enormous per-km profits',()=>{
  const l=emptyLedger();
  l.fuelFills=[fill('a',500.1,40,400000),fill('b',500.2,1,10000,true,0.1)];
  l.entries=l.fuelFills.map(fillExpense);
  const report=tankReports(validateLedger(l))[1];
  assert.equal(report.business,0); assert.equal(report.businessFuel,0); assert.equal(report.perKm,null);
});
test('old backups stay valid and fuel records survive a full JSON roundtrip',()=>{
  assert.deepEqual(validateLedger(emptyLedger()),emptyLedger());
  const l=fixture(); assert.deepEqual(validateLedger(JSON.parse(JSON.stringify(l))),l);
});
test('fuel validation rejects missing expenses, decreasing odometers, invalid personal km and dangling tank tags',()=>{
  let l=fixture(); l.entries.shift(); assert.throws(()=>validateLedger(l));
  l=fixture(); l.fuelFills[1].odometerKm=999; assert.throws(()=>validateLedger(l));
  l=fixture(); l.fuelFills[1].personalKm=201; assert.throws(()=>validateLedger(l));
  l=fixture(); l.entries.at(-1).tankId='missing'; assert.throws(()=>validateLedger(l));
  l=fixture(); l.entries[0].amount++; assert.throws(()=>validateLedger(l));
  l=fixture(); l.entries.at(-1).date='2026-10-09'; assert.throws(()=>validateLedger(l),/outside this tank/);
});
const fix=(longitude,timestamp,accuracy=5)=>({latitude:0,longitude,timestamp,accuracy});
const initial=()=>({session:'shift',running:true,km:0,since:1000,gaps:0});
test('GPS accumulates known travel and rejects noise, duplicates, poor fixes and jumps',()=>{
  let s=acceptFix(initial(),fix(0,1000));
  s=acceptFix(s,fix(0.001,11000)); assert.ok(Math.abs(s.km-0.111195)<0.00001);
  const km=s.km;
  s=acceptFix(s,fix(0.00101,12000)); assert.equal(s.km,km);
  s=acceptFix(s,fix(0.002,11000)); assert.equal(s.km,km);
  s=acceptFix(s,fix(0.002,13000,100)); assert.equal(s.km,km);
  s=acceptFix(s,fix(1,14000)); assert.equal(s.km,km); assert.equal(s.gaps,1);
});
test('GPS gaps and paused segments are not counted as straight-line business travel',()=>{
  let s=acceptFix(initial(),fix(0,1000)); s=acceptFix(s,fix(0.1,200000)); assert.equal(s.km,0); assert.equal(s.gaps,1);
  const paused={...s,running:false}; assert.deepEqual(acceptFix(paused,fix(0.2,210000)),paused);
  const resumed={...paused,running:true,last:undefined,since:300000};
  assert.equal(acceptFix(resumed,fix(0.3,301000)).km,0);
  assert.deepEqual(acceptFix(resumed,fix(0.2,210000)),resumed);
});
test('stationary GPS fixes keep the signal fresh without accumulating drift',()=>{
  let s=acceptFix(initial(),fix(0,1000));
  for(let t=6000;t<300000;t+=5000) s=acceptFix(s,fix(0.00001,t));
  assert.equal(s.km,0); assert.equal(s.gaps,0); assert.equal(s.lastSeen,296000);
  s=acceptFix(s,fix(0.001,301000)); assert.ok(s.km>0.11); assert.equal(s.gaps,0);
});
test('GPS rejects a sudden jump after a long stationary wait, then accepts normal travel',()=>{
  let s=acceptFix(initial(),fix(0,1000));
  for(let t=6000;t<=301000;t+=5000) s=acceptFix(s,fix(0.00001,t));
  s=acceptFix(s,fix(0.01,306000));
  assert.equal(s.km,0); assert.equal(s.gaps,1);
  s=acceptFix(s,fix(0.001,311000));
  assert.ok(Math.abs(s.km-0.111195)<0.00001);
});

function trackingHarness(overrides = {}) {
  let payload = null, handler;
  const events = [];
  let started = false;
  const location = {
    Accuracy: { High: 4 }, ActivityType: { AutomotiveNavigation: 1 },
    hasServicesEnabledAsync: async () => true,
    requestForegroundPermissionsAsync: async () => ({ granted: true }),
    requestBackgroundPermissionsAsync: async () => ({ granted: true }),
    hasStartedLocationUpdatesAsync: async () => started,
    startLocationUpdatesAsync: async () => { events.push('start'); started = true; },
    stopLocationUpdatesAsync: async () => { events.push('stop'); started = false; },
    ...overrides,
  };
  const sqlite = { openDatabaseSync: () => ({
    execSync() {}, getFirstSync: () => payload === null ? null : { payload },
    runSync(sql, value) { payload = sql.startsWith('DELETE') ? null : value; },
  }) };
  const code = ts.transpileModule(fs.readFileSync(require.resolve('../src/tracking.ts'), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const module = { exports: {} };
  new Function('require', 'module', 'exports', code)(name => {
    if (name === 'expo-location') return location;
    if (name === 'expo-sqlite') return sqlite;
    if (name === 'expo-task-manager') return { defineTask: (_, fn) => { handler = fn; } };
    if (name === './distance') return require('../src/distance.ts');
    throw new Error(`Unexpected import ${name}`);
  }, module, module.exports);
  return { tracking: module.exports, events, location, fix: async (locations) => handler({ data: { locations: locations.map(f => ({ timestamp: f.timestamp, coords: f })) } }) };
}

test('a pause during a pending GPS permission request stops the eventual service', async () => {
  let allow;
  const permission = new Promise(resolve => { allow = resolve; });
  const h = trackingHarness({ requestBackgroundPermissionsAsync: () => permission });
  const starting = h.tracking.startTracking('shift');
  await new Promise(resolve => setImmediate(resolve));
  const pausing = h.tracking.pauseTracking();
  allow({ granted: true });
  await starting; await pausing;
  assert.deepEqual(h.events, ['start', 'stop']);
  assert.equal(h.tracking.readTracking().running, false);
});
test('approximate permission gives an actionable error instead of starting a zero-distance tracker', async () => {
  for (const permission of [{ granted:true, android:{accuracy:'coarse'} }, { granted:true, ios:{accuracy:'reduced'} }]) {
    const h=trackingHarness({ requestForegroundPermissionsAsync:async()=>permission });
    await assert.rejects(h.tracking.startTracking('shift'),/Precise location is needed/);
    assert.deepEqual(h.events,[]); assert.equal(h.tracking.readTracking(),null);
  }
});

test('resuming a running GPS session is idempotent and status keeps fixes received while waiting', async () => {
  const h = trackingHarness();
  await h.tracking.startTracking('shift');
  const since = h.tracking.readTracking().since;
  await h.fix([fix(0, since), fix(0.001, since + 10000)]);
  await h.tracking.startTracking('shift');
  assert.deepEqual(h.events, ['start']);
  let complete;
  h.location.hasStartedLocationUpdatesAsync = () => new Promise(resolve => { complete = resolve; });
  const checking = h.tracking.trackingStatus();
  await new Promise(resolve => setImmediate(resolve));
  await h.fix([fix(0.002, since + 20000)]);
  complete(false);
  const state = await checking;
  assert.equal(state.running, false);
  assert.ok(Math.abs(state.km - 0.22239) < 0.00001);
});
