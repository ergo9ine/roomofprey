import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { parse } from 'espree';
import { readLockHoldContract, nativeCounterNext, NativeLockHold, replayLockHold, runLockHoldAudit, classifyLockHold, CAUSES }
  from '../tools/rop-audit/rop1-lock-hold-fast-audit.mjs';
import { loadMiniExitModules, HOST_NAMES } from '../tools/rop-audit/rop1-mini-exit-fast-audit.mjs';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';
import { readPack1Dex } from '../tools/rop-audit/rop1-opening-resource-fast-audit.mjs';

const root=resolve(import.meta.dirname,'..'),tool=resolve(root,'tools/rop-audit/rop1-lock-hold-fast-audit.mjs');
const result=await runLockHoldAudit(root,{measureSource:false});
const row=name=>{const r=result.rows.find(r=>r.name===name);assert.ok(r);return r;};
const point=(dir,index=0)=>({x:106+15*index,y:dir==='digit'?190:dir==='up'?172:208});

test('unsealed audits remain incomplete and same-root cached imports cannot be reused',async()=>{
  assert.equal(result.status,'INCOMPLETE');assert.equal(result.full_pack_parity,'NOT_PROVEN');
  assert.equal(result.source_before,null);assert.equal(result.source_after,null);assert.equal(result.tools_unchanged,true);
  await assert.rejects(runLockHoldAudit(root),/fresh process.*ESM/);
});

test('native signed counter, strict time gate, input guard and global timestamps are binary-bound',()=>{
  const bytes=readFileSync(resolve(root,'.analysis/rop4/native/libroomofprey1.arm32')),c=readLockHoldContract(bytes);
  assert.equal(c.reviewed.length,12);assert.equal(c.press_clock,0x8f598);assert.equal(c.release_clock,0x8f570);
  assert.match(c.gate,/strictly >1000/);assert.match(c.counter,/signed16 -1\.\.99/);
  bytes[500]^=1;assert.throws(()=>readLockHoldContract(bytes),/Unreviewed native binary/);
});

test('all 101 reachable counter states advance with one reset and 25 repeats per cycle',()=>{
  const domain=Array.from({length:101},(_,i)=>i-1),next=domain.map(nativeCounterNext);
  assert.deepEqual(next,[...Array.from({length:100},(_,i)=>i),-1]);
  assert.equal(next.filter(x=>(x&3)===0).length,25);assert.equal(next.filter(x=>x===-1).length,1);
  let v=-1;for(let i=0;i<101;i++)v=nativeCounterNext(v);assert.equal(v,-1);
  for(const bad of [-2,100,1.5,'1',NaN])assert.throws(()=>nativeCounterNext(bad));
});

test('counter reset deliberately inserts a no-repeat -1 pass rather than modulo100',()=>{
  const sequence=[];let c=97;for(let i=0;i<7;i++){c=nativeCounterNext(c);sequence.push(c);}
  assert.deepEqual(sequence,[98,99,-1,0,1,2,3]);assert.deepEqual(sequence.map(v=>(v&3)===0),[false,false,false,true,false,false,false]);
});

test('native touch waits for Render and counters do not advance at or before1000ms',()=>{
  const n=new NativeLockHold(4);n.render(100000);n.down(point('up'),100000);
  assert.deepEqual(n.digits,[0,0,0]);n.render(100050);assert.deepEqual(n.digits,[1,0,0]);
  n.render(100999);assert.equal(n.counter,-1);n.render(101000);assert.equal(n.counter,-1);
  n.render(101001);assert.equal(n.counter,0);assert.deepEqual(n.digits,[2,0,0]);
});

test('native pending touch survives up/cancel and refuses a second down before Render',()=>{
  const n=new NativeLockHold(5);assert.equal(n.down(point('up'),100001),true);n.up(100008);
  assert.equal(n.down(point('down'),100016),false);assert.equal(n.pressedAt,100001);n.up(100023);
  assert.deepEqual(n.pending,point('up'));n.render(100050);assert.equal(n.pending,null);assert.deepEqual(n.digits,[1,0,0]);
  assert.equal(n.down(point('down'),100051),true);n.up(100058);n.render(100100);assert.deepEqual(n.digits,[0,0,0]);
});

test('native release blocks later repeats without clearing the last direction',()=>{
  const n=new NativeLockHold(4);n.down(point('up'),100000);n.render(100050);n.render(101050);n.up(101051);
  const before=n.snapshot();n.render(106000);assert.deepEqual(n.snapshot(),before);assert.equal(n.direction,'up');assert.equal(n.counter,0);
});

test('each accepted new press resets clock, release sentinel and repetition phase',()=>{
  const n=new NativeLockHold(4);n.down(point('up'),100000);n.render(100050);n.render(101050);n.render(101100);n.up(101101);
  n.down(point('down'),102000);assert.equal(n.counter,-1);assert.equal(n.pressedAt,102000);assert.equal(n.releasedAt,-1);
  n.render(102050);assert.equal(n.direction,'down');assert.deepEqual(n.digits,[1,0,0]);
});

test('native selection clears direction and preserves all three digit positions',()=>{
  for(const index of [0,1,2]){const n=new NativeLockHold(5);n.down(point('digit',index),100000);n.up(100001);n.render(100050);
    assert.equal(n.selected,index);n.down(point('down',index),100051);n.up(100052);n.render(100100);
    const digits=[0,0,0];digits[index]=9;assert.deepEqual(n.digits,digits);
    n.down(point('digit',(index+1)%3),100101);n.render(100150);assert.equal(n.direction,null);n.render(102000);assert.deepEqual(n.digits,digits);
  }
});

test('native modulo10 is checked through repeated taps in both directions',()=>{
  for(const dir of ['up','down']){const n=new NativeLockHold(4);for(let i=1;i<=20;i++){
    n.down(point(dir),100000+i*50);n.up(100001+i*50);n.render(100002+i*50);
    assert.equal(n.digits[0],(dir==='up'?i:100-i)%10);
  }}
});

test('ID6 never receives a positive touch press time and thus does not repeat',()=>{
  const n=new NativeLockHold(6);n.down(point('up'),100000);n.render(100050);for(let i=1;i<=300;i++)n.render(100050+i*50);
  assert.equal(n.pressedAt,0);assert.equal(n.releasedAt,0);assert.equal(n.counter,-1);
  assert.equal(n.changes.length,1);assert.deepEqual(n.digits,[1,0,0]);
});

test('oracle rejects backwards/unbounded time, unsupported ID and nonreviewed touch targets',()=>{
  assert.throws(()=>new NativeLockHold(3));const n=new NativeLockHold(4);n.render(100000);
  assert.throws(()=>n.render(99999));assert.throws(()=>n.render(100000001));assert.throws(()=>n.render(100000.5));
  assert.throws(()=>n.down({x:0,y:172},100000));n.down({x:107,y:250},100000);assert.throws(()=>n.render(100050),/reviewed interior/);
});

test('raw original corpus binds all three locks and supplied timer independently of web input plans',()=>{
  assert.equal(result.census.maps,71);assert.equal(result.census.raw_map_digest,'e007531c225ffb34f6e4a40d8c1dbfd118a0e10d21b0b52d99f7873cc4512419');
  assert.deepEqual(result.census.entries.map(e=>[e.id,e.map,e.chunk,e.offset]),[[4,22,19,8],[5,25,19,11],[6,25,18,11]]);
  assert.deepEqual(result.census.supplied_gas_source,{map:17,chunk:26,offset:118,opcode:22,operands:[5]});
  assert.equal(result.bridge.guest_sha256,result.native.native_sha256);assert.equal(result.bridge.slots[0].name,'nativeTouchHandleEvent');
});

test('all 236 input plans have distinct names and separate frame/checkpoint accounting',()=>{
  assert.equal(result.rows.length,236);assert.equal(new Set(result.rows.map(r=>r.name)).size,236);
  assert.deepEqual(Object.fromEntries(Object.entries(result.summary.categories).map(([k,v])=>[k,v.rows])),{hold:72,legacy:36,control:12,taps:36,release:80});
  for(const r of result.rows){assert.equal(r.samples,r.frame_ticks+2+r.checkpoints.length);assert.equal(r.equal,r.mismatches===0);
    assert.match(r.trace_sha256,/^[0-9a-f]{64}$/);assert.ok(r.examples.length<=4);for(const e of r.examples)assert.notDeepEqual(e.expected,e.actual);}
});

test('every mounted input uses the APK-delivered event type, coordinates and pointer identity',()=>{
  for(const r of result.rows){assert.equal(r.bridge_calls.length,r.inputs.length);
    r.inputs.forEach((input,i)=>{const p=point(input.dir,r.params.index);
      assert.deepEqual(r.bridge_calls[i],{name:'touch',args:[input.type==='pointerdown'?19:20,p.x,p.y,0]});
    });
  }
});

test('every ID4/5 held reference crosses two counter wraps and earns 51 repeats',()=>{
  for(const r of result.rows.filter(r=>r.category==='hold')){
    assert.equal(r.native_resets.length,2);assert.equal(r.native_changes.filter(x=>x.kind==='repeat').length,51);
    assert.equal(r.native_changes.filter(x=>x.kind==='touch').length,1);
    const digits=[0,0,0];digits[r.params.index]=r.params.dir==='up'?2:8;assert.deepEqual(r.final.expected.digits,digits);
  }
});

test('50ms schedule exposes early native repeats even when final digits later coincide',()=>{
  const r=row('hold-4-0-up-50');assert.deepEqual(r.native_changes.slice(0,3).map(x=>[x.at,x.kind,x.digit]),
    [[50,'touch',1],[1050,'repeat',2],[1250,'repeat',3]]);
  assert.deepEqual(r.native_resets,[6050,11100]);assert.equal(r.final.expected.digits[0],2);
  assert.equal(r.equal,r.mismatches===0); // No requirement that the web bug persist.
});

test('100ms schedule includes the overflow pause at11100ms, not just first-repeat timing',()=>{
  const r=row('hold-4-0-up-100');assert.deepEqual(r.native_resets,[11100,21200]);
  assert.equal(r.native_changes.find(x=>x.kind==='repeat').at,1100);
  assert.ok(!r.native_changes.some(x=>x.at===11100));assert.ok(r.native_changes.some(x=>x.at===11200));
});

test('bursts have distinct millisecond timestamps and first pending touch wins including opposite arrows',()=>{
  const a=row('taps-4-0-up-three');assert.deepEqual(a.inputs.map(x=>x.at_ms),[1,8,16,23,31,38]);
  assert.deepEqual(a.inputs.filter(x=>x.type==='pointerdown').map(x=>x.native_accepted),[true,false,false]);
  assert.deepEqual(a.final.expected.digits,[1,0,0]);assert.equal(a.native_changes.length,1);
  const b=row('taps-5-2-down-opposite');assert.deepEqual(b.inputs.filter(x=>x.type==='pointerdown').map(x=>x.dir),['down','up']);
  assert.deepEqual(b.final.expected.digits,[0,0,9]);
});

test('taps separated by a frame are actual positive controls in all digits/directions/IDs',()=>{
  const controls=result.rows.filter(r=>r.category==='control');assert.equal(controls.length,12);assert.ok(controls.every(r=>r.equal));
  for(const r of controls){assert.deepEqual(r.inputs.filter(x=>x.type==='pointerdown').map(x=>x.native_accepted),[true,true,true]);
    const expected=[0,0,0];expected[r.params.index]=r.params.dir==='up'?3:7;assert.deepEqual(r.final.expected.digits,expected);}
});

test('UP/CANCEL boundary rows stop repeats; differences before release are not new release defects',()=>{
  const rows=result.rows.filter(r=>r.category==='release');assert.equal(rows.length,80);
  for(const r of rows){assert.ok(!r.native_changes.some(x=>x.kind==='repeat'&&x.at>r.params.at));
    // Native lock touches queue until Render (731b6076), so the web digits at the release
    // callback can still lack the pending first step. The release must stop every later
    // change: nothing moves after the first scheduled frame that follows it.
    const firstFrameAfter=(Math.floor(r.params.at/r.params.period)+1)*r.params.period;
    assert.ok(r.web_frame_changes.every(c=>c.at_ms<=firstFrameAfter),`${r.name}: web changed after the first post-release Render`);
    assert.deepEqual(r.final.actual.digits,r.checkpoints.at(-1).actual.digits);
    assert.equal(r.bridge_calls.at(-1).args[0],20);
    if(r.params.at<=1000)assert.equal(r.equal,true);
  }
});

test('mounted audit plan never injects digits, pending touch, counters, popups or answers into web state',()=>{
  const ast=parse(readFileSync(tool,'utf8'),{ecmaVersion:'latest',sourceType:'module'});
  const fn=ast.body.map(x=>x.declaration??x).find(x=>x.id?.name==='replayLockHold');assert.ok(fn);
  const walk=n=>{if(!n||typeof n!=='object')return;
    if(n.type==='AssignmentExpression'&&n.left.type==='MemberExpression')
      assert.ok(!['digits','selectedDigit','counter','pending','popup','result'].includes(n.left.property.name));
    if(n.type==='CallExpression'&&n.callee.type==='MemberExpression')assert.ok(!['dispatch','openPopup','finish','step','setDigits'].includes(n.callee.property.name));
    for(const v of Object.values(n))if(Array.isArray(v))v.forEach(walk);else if(v&&typeof v==='object')walk(v);
  };walk(fn);
});

test('in-memory reversed web digit actions are caught by the independent original oracle',async()=>{
  const m=await loadMiniExitModules(root),Base=m.mini.MiniGameSession;
  class Reversed extends Base {dispatch(a){return super.dispatch(a?.type==='digit'?{...a,dir:a.dir==='up'?'down':'up'}:a);}}
  const host=extractHostFunctions(readFileSync(resolve(root,'src/app.js'),'utf8'),HOST_NAMES);
  const bad={...m,mini:{...m.mini,MiniGameSession:Reversed}},dex=readPack1Dex(readFileSync(resolve(root,'roomofprey1_64bit_v6.apk')));
  const r=await replayLockHold(root,host,bad,dex);assert.equal(r.rows.filter(x=>x.category==='control'&&!x.equal).length,12);
});

test('cause classification separates two new causes from known ID6 and is removed by matching observations',()=>{
  assert.deepEqual(result.causes,classifyLockHold(result.rows));
  assert.deepEqual(classifyLockHold(result.rows.map(r=>({...r,equal:true}))),{additional:[],previously_reported:[]});
  assert.deepEqual(classifyLockHold([{category:'legacy',equal:false}]),{additional:[],previously_reported:[CAUSES.legacy]});
  assert.deepEqual(classifyLockHold([{category:'hold',equal:false},{category:'release',equal:false}]),{additional:[CAUSES.hold],previously_reported:[]});
});

test('scope separates conditional schedules, raw vs frame observations, existing bugs and full-game gaps',()=>{
  for(const re of [/No native CPU/,/real frame cadence/,/positive bounded/,/at least205/,/NOT directly read\/injected/,
    /not a measured player rate/,/No new complete edge/,/Original C0/,/mini art is absent/,/already reported cause/,/completion percentage/,/NOT_PROVEN/])
    assert.ok(result.not_checked.some(x=>re.test(x)),String(re));
});

test('CLI rejects ambiguous options and refuses to overwrite evidence or source',()=>{
  for(const args of [['--bad'],['--root'],['--root',root,'--root',root],['--output',tool]]){
    const before=readFileSync(tool),r=spawnSync(process.execPath,[tool,...args],{encoding:'utf8',windowsHide:true});
    assert.equal(r.status,2);assert.match(r.stderr,/Usage|overwrite/);assert.deepEqual(readFileSync(tool),before);
  }
});
