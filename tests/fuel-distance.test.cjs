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
