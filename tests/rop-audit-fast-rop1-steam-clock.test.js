import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { parse } from 'espree';
import { MiniGameSession } from '../src/minigames/session.js';
import { readSteamClockContract, nativeHeldHeat, nativeGrace, nativeStage, nativeCool, NativeSteamClock,
  compareSteamRules, runSteamClockAudit, classifySteamClocks, CAUSES }
  from '../tools/rop-audit/rop1-steam-clock-fast-audit.mjs';

const root=resolve(import.meta.dirname,'..'),tool=resolve(root,'tools/rop-audit/rop1-steam-clock-fast-audit.mjs');
const result=await runSteamClockAudit(root,{measureSource:false});
const row=name=>{const r=result.rows.find(x=>x.name===name);assert.ok(r);return r;};

test('unsealed execution never certifies the whole pack',()=>{
  assert.equal(result.status,'INCOMPLETE');assert.equal(result.full_pack_parity,'NOT_PROVEN');
  assert.equal(result.source_before,null);assert.equal(result.source_after,null);assert.equal(result.tools_unchanged,true);
  assert.equal(result.summary.rule_cases,204339);assert.equal(result.summary.mounted_traces,44);
});
test('same-root ESM cache reuse is refused',async()=>{
  await assert.rejects(runSteamClockAudit(root),/fresh process.*ESM/);
});
test('native hash, branch order, threshold table, success cells and ftime import are pinned',()=>{
  const bytes=readFileSync(resolve(root,'.analysis/rop4/native/libroomofprey1.arm32'));
  const c=readSteamClockContract(bytes);assert.deepEqual(c.thresholds,[0,500,1000,1500,4000]);
  assert.deepEqual(c.check,[0,1,2,5]);assert.match(c.clock,/ftime/);assert.equal(c.reviewed.length,13);
  bytes[500]^=1;assert.throws(()=>readSteamClockContract(bytes),/Unreviewed native binary/);
});
test('original map corpus binds the dryer entry and both clock owners',()=>{
  assert.equal(result.census.maps,71);
  assert.equal(result.census.raw_map_digest,'e007531c225ffb34f6e4a40d8c1dbfd118a0e10d21b0b52d99f7873cc4512419');
  assert.deepEqual(result.census.steam_entry,{map:19,chunk:17,offset:14,opcode:19,operands:[1]});
  assert.deepEqual(result.census.supplied_entry.flags,[76,79]);assert.equal(result.census.supplied_entry.item,32);
  assert.deepEqual(result.census.supplied_gas_source,{map:17,chunk:26,offset:118,opcode:22,operands:[5]});
});
test('strict hold gate is applied after native time backdate; cap is independent',()=>{
  for(const [heat,dt,expected] of [[0,399,0],[0,400,0],[0,401,401],[399,1,399],[399,2,401],
    [400,0,400],[400,1,401],[500,0,500],[3999,1,4000],[3999,2,4000],[4000,10000,4000]])
    assert.equal(nativeHeldHeat(heat,dt),expected);
});
test('grace follows the last painted stage, not current heat or cap',()=>{
  assert.deepEqual([-1,0,1,2].map(nativeGrace),[3000,3000,3000,10000]);
  assert.deepEqual([0,499,500,999,1000,1499,1500,4000].map(nativeStage),[-1,-1,0,0,1,1,2,2]);
});
test('expired grace resets time without subtracting overshoot in that pass',()=>{
  const c={heat:1000,delay:3000,stamp:100000};
  assert.deepEqual(nativeCool(c,102999),c);
  assert.deepEqual(nativeCool(c,103000),{heat:1000,delay:0,stamp:103000});
  const late=nativeCool(c,110000);assert.deepEqual(late,{heat:1000,delay:0,stamp:110000});
  assert.deepEqual(nativeCool(late,110050),{heat:950,delay:0,stamp:110050});
});
test('cooling clears native release stamp at zero and ignores unstamped heat',()=>{
  assert.deepEqual(nativeCool({heat:500,delay:0,stamp:100000},100501),{heat:0,delay:0,stamp:0});
  assert.deepEqual(nativeCool({heat:500,delay:3000,stamp:0},100501),{heat:500,delay:3000,stamp:0});
  assert.deepEqual(nativeCool({heat:0,delay:3000,stamp:100000},100501),{heat:0,delay:3000,stamp:100000});
});
test('oracle refuses negative, fractional, backwards and unreviewed input ranges',()=>{
  for(const v of [-1,4001,1.5,'1',NaN])assert.throws(()=>nativeHeldHeat(v,1));
  for(const v of [-1,100001,0.5])assert.throws(()=>nativeHeldHeat(0,v));
  assert.throws(()=>nativeGrace(3));assert.throws(()=>nativeStage(4001));
  assert.throws(()=>nativeCool({heat:1,delay:1,stamp:100000},100001));
  assert.throws(()=>nativeCool({heat:1,delay:0,stamp:100002},100001));
  const n=new NativeSteamClock();n.frame(100000);assert.throws(()=>n.frame(99999));
  assert.throws(()=>new NativeSteamClock().frame(0));
});
test('native new press backdates by retained heat and valid release restarts grace',()=>{
  const n=new NativeSteamClock();n.frame(100000);n.press(0,100000);n.frame(101000);n.releaseKey(101025);
  assert.equal(n.heat[0],1000);assert.equal(n.release[0],101025);assert.equal(n.delay[0],3000);
  n.frame(104025);n.frame(104075);assert.equal(n.heat[0],950);
  n.press(0,104100);assert.equal(n.pressStamp,103150);n.frame(104200);assert.equal(n.heat[0],1050);
  assert.throws(()=>n.press(1,104200));n.releaseKey(104200);assert.equal(n.release[0],104200);
});
test('native phase reads previous stages and opens success in the next render',()=>{
  const n=new NativeSteamClock();n.frame(100000);let time=100000;
  for(const i of [0,1,2]){n.press(i,time);time+=1600;n.frame(time);n.releaseKey(time);}
  n.press(5,time);time+=1500;n.frame(time);
  assert.equal(n.popup,-1);assert.ok([0,1,2,5].every(i=>n.stages[i]===2));
  n.frame(time+50);assert.equal(n.popup,2);assert.equal(n.held,false);assert.equal(n.heat[5],1550);
});
test('bounded rule sweep includes independent painted-stage fixtures, not played games',()=>{
  assert.deepEqual(result.rules.map(x=>[x.id,x.cases,x.mismatches]),[
    ['backdated-hold',60015,0],['painted-stage-grace',288,0],['grace-and-decay',144036,0]]);
});
test('rule checker detects hold-gate mutation independently of the source oracle',()=>{
  class Broken extends MiniGameSession {updateHeat(now){super.updateHeat(now);if(this.holding){
    const age=now-this.holding.startMs;if(age===400)this.heat[this.holding.index]=400;}}}
  const r=compareSteamRules(Broken);assert.ok(r[0].mismatches>0);assert.equal(r[1].mismatches,0);
});
test('rule checker detects heat-based release grace mutation',()=>{
  class Broken extends MiniGameSession {onRelease(a){const i=this.holding?.index;const r=super.onRelease(a);
    if(i!==undefined)this.decayDelay[i]=this.heat[i]===4000?10000:3000;return r;}}
  assert.ok(compareSteamRules(Broken)[1].mismatches>0);
});
test('rule checker detects immediate subtraction of expired grace overshoot',()=>{
  class Broken extends MiniGameSession {updateHeat(now){const oldDelay=this.decayDelay[0],at=this.releasedAt[0];super.updateHeat(now);
    if(!this.holding&&at!==null&&oldDelay>0&&now-at>oldDelay)this.heat[0]=Math.max(0,this.heat[0]-(now-at-oldDelay));}}
  assert.ok(compareSteamRules(Broken)[2].mismatches>0);
});
test('mounted trace plan earns state without injecting thermal or result arrays',()=>{
  const ast=parse(readFileSync(tool,'utf8'),{ecmaVersion:'latest',sourceType:'module'});
  const fn=ast.body.map(x=>x.declaration??x).find(x=>x.id?.name==='replaySteamClocks');assert.ok(fn);
  const walk=n=>{if(!n||typeof n!=='object')return;
    if(n.type==='AssignmentExpression'&&n.left.type==='MemberExpression')
      assert.ok(!['popup','result','heat','stages','holding','decayDelay','releasedAt'].includes(n.left.property.name));
    if(n.type==='CallExpression'&&n.callee.type==='MemberExpression')assert.ok(!['dispatch','openPopup','finish','step'].includes(n.callee.property.name));
    for(const v of Object.values(n))if(Array.isArray(v))v.forEach(walk);else if(v&&typeof v==='object')walk(v);
  };walk(fn);
});
test('real scheduler counts distinguish callbacks from repeated checkpoint observations',()=>{
  assert.equal(result.rows.length,44);assert.equal(new Set(result.rows.map(x=>x.name)).size,44);
  for(const r of result.rows){assert.ok(r.frame_ticks>0);assert.equal(r.samples,r.frame_ticks+2+r.checkpoints.length);
    assert.match(r.trace_sha256,/^[0-9a-f]{64}$/);assert.equal(r.equal,r.mismatches===0);
    assert.ok(r.examples.length<=3);for(const e of r.examples)assert.notDeepEqual(e.expected,e.actual);
  }
});
test('off-frame keyboard reference uses actual input instant, not the prior sample',()=>{
  const r=row('press-50-25');assert.deepEqual(r.params,{period:50,offset:25});
  assert.equal(r.inputs[0].type,'keydown');assert.equal(r.inputs[0].native_press_stamp,25);
  assert.equal(r.final.expected.heat[0],1575);
  const release=row('release-25');assert.equal(release.inputs[1].at_ms,1025);
  assert.equal(release.inputs[1].native_release_stamp,1025);
  // Actual difference rows are diagnostic, not a requirement that the bug persist.
  assert.equal(r.equal,r.mismatches===0);assert.equal(release.equal,release.mismatches===0);
});
test('long-gap reference has exact 250ms control and keeps room clock independent',()=>{
  for(const mode of ['held','cooling'])for(const delta of [250,251,1000,9000]){
    const r=row(`${mode}-gap-${delta}`),[before,after]=r.checkpoints;
    assert.equal(before.gas_remaining_ms-after.gas_remaining_ms,delta);
    assert.equal(after.at_ms-before.at_ms,delta);
    assert.equal(after.expected.heat[0],mode==='held'?Math.min(4000,1000+delta):Math.max(0,1000-delta));
  }
});
test('aligned reheat controls cover short hold, warm and hot grace to zero',()=>{
  for(const duration of [350,1000,1500,4000]){const r=row(`aligned-reheat-${duration}`);
    assert.equal(r.equal,true);assert.ok(r.final.expected.heat.every(x=>x===0));
    assert.deepEqual(r.inputs.map(x=>x.type),['keydown','keyup','keydown','keyup']);
  }
});
test('success references are one supplied render later, not asserted native FPS',()=>{
  for(const period of [50,100,125,250]){const r=row(`success-phase-${period}`),first=r.checkpoints[0];
    assert.equal(first.expected.popup,-1);assert.equal(r.native_success_ms,first.at_ms+period);
    assert.equal(r.final.expected.popup,2);assert.equal(r.inputs.length,7);
    assert.deepEqual(r.inputs.filter(x=>x.type==='pointerdown').map(x=>x.index),[0,1,2,5]);
  }
});
test('classification is diagnostic and removes causes when observations agree',()=>{
  assert.deepEqual(result.causes,classifySteamClocks(result.rows));
  assert.deepEqual(classifySteamClocks(result.rows.map(r=>({...r,equal:true}))),[]);
  for(const category of Object.keys(CAUSES))assert.deepEqual(classifySteamClocks([{category,equal:false}]),[CAUSES[category]]);
  assert.deepEqual(classifySteamClocks([{category:'control',equal:false}]),[]);
});
test('scope records synthetic states, foreground gaps, no physical touch and incomplete full audit',()=>{
  for(const expression of [/Rule rows supply state/,/Off-frame.*ASCII5/,/Long gaps are foreground/,/starting map19/,
    /No native CPU/,/whole story/,/frame-rate/,/Inactive zero-heat/,/NOT_PROVEN/])
    assert.ok(result.not_checked.some(x=>expression.test(x)),String(expression));
});
test('CLI rejects unknown/duplicate flags and refuses to overwrite evidence',()=>{
  for(const args of [['--unknown','x'],['--root',root,'--root',root],['--output'],['--output',resolve(root,'package.json')]]){
    const r=spawnSync(process.execPath,[tool,...args],{encoding:'utf8',windowsHide:true});assert.equal(r.status,2);
    assert.match(r.stderr,/Usage|Refusing to overwrite/);
  }
});
