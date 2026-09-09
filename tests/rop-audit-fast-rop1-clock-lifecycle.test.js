import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { runClockAudit, readClockContract, extractClockHost, createClockHost, createNativeGas,
  createNativePlaytime, classifyClocks } from '../tools/rop-audit/rop1-clock-lifecycle-fast-audit.mjs';
import { loadRoomModules } from '../tools/rop-audit/rop1-room-effects-fast-audit.mjs';

const root=resolve(import.meta.dirname,'..'),source=readFileSync(resolve(root,'src/app.js'),'utf8');
const result=await runClockAudit(root,{measureSource:false}),host=extractClockHost(source),m=await loadRoomModules(root);

test('unsealed clock result is incomplete and never whole-pack parity',()=>{
  assert.equal(result.status,'INCOMPLETE');assert.equal(result.full_pack_parity,'NOT_PROVEN');
  assert.equal(result.source_before,null);assert.equal(result.source_after,null);assert.equal(result.tools_unchanged,true);
  assert.equal(result.reviewed_native.length,34);
  assert.ok(result.not_checked.some(x=>/ranking service/.test(x)));
});
test('ESM-cached repeated audit refuses instead of reusing an old source image',async()=>{
  await assert.rejects(runClockAudit(root),/fresh process.*ESM/);
});
test('reviewed binary, owner slots and all direct clock callers are pinned',()=>{
  const bytes=readFileSync(resolve(root,'.analysis/rop4/native/libroomofprey1.arm32'));
  const p=readClockContract(bytes);assert.deepEqual(p.slots.event.map(x=>x.target),[0x4e230,0x4e228]);
  assert.deepEqual(p.slots.room.map(x=>x.target),[0x3d768,0x3d748]);assert.deepEqual(p.refs.playtime_start,[0x4d79c]);
  assert.equal(p.refs.timer_pause.length,17);assert.equal(p.refs.playtime_pause.length,6);
  assert.ok(p.pauseFlags.every(a=>!p.lifecycleFlags.includes(a)),'timerCB global pauses are not lifecycle once flags');
  bytes[500]^=1;assert.throws(()=>readClockContract(bytes),/Unreviewed native binary/);
});
test('real AST extraction refuses missing functions and changed registration counts',()=>{
  assert.throws(()=>extractClockHost(source.replace('function startTimer(', 'function removedStartTimer(')),/Missing host function/);
  assert.throws(()=>extractClockHost(source+'\n'+host.pieces.lifecycle),/registrations/);
  assert.equal(Object.keys(host.piece_hashes_lf).length,3);
});
test('both lifecycle callback families and the real pause callback are installed',()=>{
  const h=createClockHost(host,m);
  assert.deepEqual([...h.listeners].map(([key,fns])=>[key,fns.length]),[
    ['document:visibilitychange',2],['document:pagehide',1],['document:pageshow',1],
    ['window:blur',2],['window:focus',2],['window:pagehide',2],['window:pageshow',2],
  ]);
});
test('native gas pause/resume is idempotent and preserves elapsed but excludes paused time',()=>{
  const n=createNativeGas();n.on(10);n.advance(4000);n.pause(true);n.advance(7000);n.pause(true);
  assert.equal(n.state.accum,4000);assert.equal(n.remaining(),596000);n.pause(false);n.advance(3000);n.pause(false);
  assert.equal(n.remaining(),593000);assert.equal(n.state.start,111000);
});
test('native TimerOn keeps folded accumulator while TimerOff resets it',()=>{
  const n=createNativeGas();n.on(10);n.advance(4000);n.pause(true);n.advance(7000);n.on(5);
  assert.equal(n.state.accum,4000);assert.equal(n.remaining(),296000);assert.equal(n.state.paused,false);
  n.off();assert.equal(n.state.accum,0);assert.equal(n.state.limit,0);n.on(5);assert.equal(n.remaining(),300000);
  assert.throws(()=>n.advance(-1));assert.throws(()=>n.on(0));assert.throws(()=>n.lifecycle('unknown',true));
});
test('all direct owner/route states are counted and only three states per route differ',()=>{
  assert.equal(result.lifecycle.length,18);assert.equal(result.summary.lifecycle_differences,6);
  for(const route of ['visibility','focus','page']){
    const rows=result.lifecycle.filter(r=>r.route===route);assert.equal(rows.length,6);
    assert.deepEqual(rows.filter(r=>!r.equal).map(r=>[r.owner,r.initialPaused]),[['event',false],['mini',false]]);
    assert.ok(rows.every(r=>r.before.web===r.before.native));
  }
});
test('running event loses hidden 7s while confirm-paused event incorrectly spends post-show 3s',()=>{
  const running=result.lifecycle.find(r=>r.route==='visibility'&&r.owner==='event'&&!r.initialPaused);
  assert.deepEqual(running.expected,{remaining:586000,running:true});assert.deepEqual(running.actual,{remaining:593000,running:true});
  const paused=result.lifecycle.find(r=>r.route==='visibility'&&r.owner==='event'&&r.initialPaused);
  assert.deepEqual(paused.expected,{remaining:596000,running:false});assert.deepEqual(paused.actual,{remaining:596000,running:false});
});
test('actual confirmation predicate excludes entry/edge/no-hit and failed dispatch',()=>{
  const h=createClockHost(host,m),c=h.ctx;
  assert.equal(c.shouldPauseTimerOnConfirm({dispatched:true},{kind:'sprite'}),true);
  for(const pair of [[null,{}],[{dispatched:false},{}],[{dispatched:true},null]])assert.equal(c.shouldPauseTimerOnConfirm(...pair),false);
});
test('memory-only owner-aware lifecycle callbacks remove the event discrepancy causally',()=>{
  for(const initialPaused of [false,true]){
    const h=createClockHost(host,m,{wait:'dialogue'}),n=createNativeGas();h.ctx.startTimer(10,1);n.on(10);h.advance(4000);n.advance(4000);
    if(initialPaused){h.ctx.pauseTimer();n.pause(true);}
    // Override only for the callback sequence, after the supplied confirm state.
    h.ctx.pauseTimer=()=>{};h.ctx.resumeTimer=()=>{};
    h.visibility(true);h.advance(7000);n.advance(7000);h.visibility(false);h.advance(3000);n.advance(3000);
    assert.equal(h.ctx.timerRemainingMs(),n.remaining());assert.equal(h.ctx.timerRun.running,!n.state.paused);
  }
});
test('duplicate hide/show notifications do not double-charge room time',()=>{
  const h=createClockHost(host,m);h.ctx.startTimer(10,1);h.advance(4000);h.visibility(true);h.visibility(true);h.advance(7000);
  h.visibility(false);h.visibility(false);h.advance(3000);assert.equal(h.ctx.timerRemainingMs(),593000);assert.equal(h.ctx.appHidden,false);
});
test('20 original opcode/prior-state rows separate fresh, running, paused, resumed and stopped timers',()=>{
  assert.equal(result.rearm.length,20);assert.equal(result.summary.rearm_differences,0);assert.equal(result.summary.timer_sites,4);
  assert.ok(result.rearm.every(r=>r.equal));
  assert.ok(result.rearm.filter(r=>r.site.operands[0]===0).every(r=>r.equal&&!r.actual.running&&r.actual.remaining===0));
});
test('all five option cadences retain their old period after the actual resume handlers',()=>{
  assert.deepEqual(result.cadence.map(r=>r.option_period),[166,100,71,55,45]);assert.equal(result.summary.cadence_differences,5);
  assert.deepEqual(result.cadence.map(r=>r.actual_steps_at_50ms),[1,1,1,1,1]);
  assert.ok(result.cadence.every(r=>r.expected_resume_period===50&&r.actual_period===r.option_period));
  assert.ok(result.cadence.every(r=>r.native_first_arm_delay_ms===30));
});
test('memory-only resume period correction changes the real frameLoop due-step boundary',()=>{
  const h=createClockHost(host,m,{wait:'dialogue',period:55});h.visibility(true);h.advance(7000);h.visibility(false);h.ctx.gameTickMs=50;
  h.frame();h.advance(50);h.frame();assert.equal(h.events.filter(x=>x==='game-step').length,1);
});
test('native focus-loss pause exists and blur is not separately counted as a no-native-entry bug',()=>{
  const f=result.candidates.find(c=>c.ids.includes('blur-pauses-gas-clock'));
  assert.equal(f.cause,null);assert.match(f.classification,/PREMISE_REFUTED/);
  const h=createClockHost(host,m);h.ctx.startTimer(10,1);h.dispatch('window','blur');assert.equal(h.ctx.timerRun.running,false);assert.equal(h.ctx.appHidden,true);
});
test('26 original gameover handoffs preserve kinds and show kind2 as the no-difference control',()=>{
  const counts={};for(const r of result.terminal.rows)counts[r.kind]=(counts[r.kind]??0)+1;
  // GO0/1/3 retain the running native playtime segment and the host now accrues it too
  // (000f4d8c, b57fe403): 10000 supplied + 8000 dwell. kind2 pauses (control), so it keeps 10000.
  assert.deepEqual(counts,{0:4,1:1,2:1,3:20});assert.equal(result.summary.terminal_differences,0);
  assert.ok(result.terminal.rows.every(r=>r.difference_ms===0&&r.actual_host_total===(r.kind===2?10000:18000)
    &&r.expected_at_next_accounting_boundary===r.actual_host_total));
});
test('native playtime resume does not reanchor unless paused and kind2 pause stops accrual',()=>{
  const n=createNativePlaytime();n.advance(8000);n.pause(false);assert.equal(n.state.start,90000);assert.equal(n.value(),18000);
  n.pause(true);n.advance(9000);assert.equal(n.value(),18000);n.pause(false);assert.equal(n.state.start,117000);
  n.advance(2000);assert.equal(n.value(),20000);
});
test('actual kind1 typed VM effect resets host but native zero-only preserves the old running segment',()=>{
  const r=result.terminal.new_cycle;assert.equal(r.original_kind1_site.map,109);assert.equal(r.original_kind1_site.chunk,1);
  // Loader6/-3 zeroes only _lPlayTime and keeps the running segment's anchor; the host resets
  // the running anchor too per Approved ROP1-B63 (S17-06): 2000 dwell.
  assert.equal(r.expected_native_next_pause_ms,20000);assert.equal(r.actual_host_total,2000);assert.equal(result.summary.newcycle_control_difference_ms,18000);
  const paused=createNativePlaytime({paused:true});paused.newCycle();paused.advance(8000);paused.pause(false);paused.advance(2000);paused.pause(true);
  assert.equal(paused.state.total,2000,'already-paused native entry is a distinct no-old-segment control');
});
test('host playtime reset rejects other effects and wrong kind types',()=>{
  for(const effect of [null,{type:'gameoverResolve',kind:0},{type:'gameoverResolve',kind:2},{type:'gameoverResolve',kind:'1'},{type:'credits',kind:1}]){
    const h=createClockHost(host,m);h.ctx.playtimeMs=123;assert.equal(h.ctx.handleGameoverResolveClock(effect),false);assert.equal(h.ctx.playtimeMs,123);
  }
});
test('three original timer tails reach their own real dialogue and run both lifecycle registrations',()=>{
  assert.deepEqual(result.original_function_tails.map(r=>[r.site.map,r.site.chunk,r.site.offset]),[[17,14,161],[17,26,118],[17,27,131]]);
  assert.ok(result.original_function_tails.every(r=>r.wait==='dialogue'&&r.remaining_after_hidden_7s-r.native_direct_path_expected===7000));
  assert.ok(result.original_function_tails.every(r=>/Blank-C0/.test(r.scope)));
});
test('three original C11 timeout paths reach kind0 with event110 and both clocks stopped',()=>{
  assert.equal(result.original_expiry.length,3);
  for(const row of result.original_expiry){assert.equal(row.wait,'gameover');assert.equal(row.kind,0);assert.equal(row.event110,1);
    assert.equal(row.host_clock_running,false);assert.deepEqual(row.vm_timer,{minutes:0,running:false});assert.ok(row.steps>0&&row.steps<2000);}
});
test('screen-reader timer and credits notices are not mislabeled normal visible canvas defects',()=>{
  // S18-01: the native countdown is picture digits only (GameFrame_drawTimer 0x3d240 draws 8 DM_DrawImageClip cells, no text API), so the live region never carries a countdown announcement.
  assert.equal(result.chrome.timer_live_text,'');assert.equal(result.chrome.credits_status_text,'엔딩 크레딧을 표시합니다.');
  assert.equal(result.chrome.normal_status_visually_clipped,true);assert.equal(result.chrome.normal_status_is_aria_live,true);
  assert.match(result.chrome.audited_css_rules_lf_sha256,/^[0-9a-f]{64}$/);
  assert.equal(result.candidates.find(c=>c.ids.includes('credits-entry-status-notice')).classification,'ACCESSIBILITY_OR_INSPECT_CHROME_NOT_NORMAL_CANVAS_DEFECT');
});
test('normal play hides pause while its inspect/programmatic callback can still expire the timer',()=>{
  assert.equal(result.chrome.normal_pause_button_hidden,true);assert.equal(result.chrome.normal_pause_button_tab_index,-1);
  assert.equal(result.chrome.programmatic_hidden_pause_toggles,false);assert.equal(result.chrome.hidden_pause_expiry,true);
  const h=createClockHost(host,m,{inspect:true});h.chrome();assert.equal(h.ctx.pauseBtn.hidden,true);
});
test('13 candidates are unique and skip duplicates retain their previous cause identity',()=>{
  const ids=result.candidates.flatMap(c=>c.ids);assert.equal(ids.length,13);assert.equal(new Set(ids).size,13);
  for(const id of ['skip-drain-one-wait-per-tick','skip-animation-ignores-sprite-mode'])assert.equal(result.candidates.find(c=>c.ids.includes(id)).cause,'P1-SKIP-BARRIER-PACING');
  assert.throws(()=>classifyClocks({}),/Missing clock evidence/);
  assert.throws(()=>classifyClocks({...result.summary,lifecycle_rows:0}),/Contradictory/);
  assert.equal(classifyClocks({...result.summary,lifecycle_differences:0})[0].classification,'REVIEW_REQUIRED');
});
test('CLI preserves files and rejects unknown, duplicate and missing flags',()=>{
  const path=resolve(root,'package.json'),before=readFileSync(path),tool=resolve(root,'tools/rop-audit/rop1-clock-lifecycle-fast-audit.mjs');
  for(const args of [['--output',path],['--root'],['--unknown','.'],['--root','.','--root','.']]){
    const r=spawnSync(process.execPath,[tool,...args],{encoding:'utf8',windowsHide:true});assert.equal(r.status,2);assert.match(r.stderr,/Usage|Refusing to overwrite/);}
  assert.deepEqual(readFileSync(path),before);
});
