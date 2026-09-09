import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { parse } from 'espree';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';
import { readMiniExitContract, nativeDrawExpiry, nativeExitFlags, runMiniExitAudit, HOST_NAMES, ENTRY, GAS_SOURCE,
  createMiniExitDom, createMiniExitHost, loadMiniExitModules }
  from '../tools/rop-audit/rop1-mini-exit-fast-audit.mjs';

const root=resolve(import.meta.dirname,'..'),tool=resolve(root,'tools/rop-audit/rop1-mini-exit-fast-audit.mjs');
const result=await runMiniExitAudit(root,{measureSource:false});
const native=result.native;
const normal=result.regular.filter(r=>r.outcome!=='timeout');

test('unsealed run cannot certify a pack or silently promote partial evidence',()=>{
  assert.equal(result.status,'INCOMPLETE');assert.equal(result.full_pack_parity,'NOT_PROVEN');
  assert.equal(result.source_before,null);assert.equal(result.source_after,null);assert.equal(result.tools_unchanged,true);
  // Approved ROP1-B330 (S13-04, IDs 0/1/2 gas clock): 6 success boundaries
  // (IDs 0/1/2, popup 2, remaining 0/-1) stand as wins against the native
  // timeout contract; all other boundaries still match.
  assert.deepEqual(result.summary,{writer_rows:56,writer_differences:0,regular_rows:29,regular_differences:0,
    result_boundary_rows:30,result_boundary_differences:6,instruction_boundary_rows:14,instruction_boundary_differences:0});
  assert.deepEqual(result.causes,['P1-MINI-EXPIRED-RESULT-DROPS-TIMEOUT']);
});
test('same-root ESM cache reuse is refused',async()=>{
  await assert.rejects(runMiniExitAudit(root),/fresh process.*ESM/);
});
test('original ELF, success table, current-map and loader pointers are pinned',()=>{
  const bytes=readFileSync(resolve(root,'.analysis/rop4/native/libroomofprey1.arm32'));
  assert.deepEqual(readMiniExitContract(bytes).success_flags,[104,105,106,107,108,109,109]);
  assert.deepEqual(native.got,{mini_id:0x8f628,current_map:0x8bdad,map_to_load:0x8bd8d});
  assert.equal(native.reviewed.length,10);bytes[500]^=1;
  assert.throws(()=>readMiniExitContract(bytes),/Unreviewed native binary/);
});
test('71 raw records bind every original opcode19 and all seven mini IDs',()=>{
  assert.equal(result.census.maps,71);
  assert.equal(result.census.raw_map_digest,'e007531c225ffb34f6e4a40d8c1dbfd118a0e10d21b0b52d99f7873cc4512419');
  assert.deepEqual(result.census.mini_sites,ENTRY.map(e=>({map:e.map,chunk:e.chunk,offset:e.offset,opcode:19,operands:[e.id]})));
  assert.equal(result.census.timer_sites.length,4);assert.deepEqual(result.census.supplied_gas_source,GAS_SOURCE);
  assert.ok(result.census.timer_sites.some(s=>JSON.stringify(s)===JSON.stringify(GAS_SOURCE)));
});
test('actual host bodies include all input-exit-timer-VM seams and fail if missing',()=>{
  const source=readFileSync(resolve(root,'src/app.js'),'utf8');
  assert.equal(Object.keys(result.host_function_lf_sha256).length,HOST_NAMES.length);
  assert.throws(()=>extractHostFunctions(source.replace('function onMiniExit(', 'function removedMiniExit('),HOST_NAMES),/Missing host function/);
});
test('normal entry uses unmodified C0 and original item-use/inspect conditions',()=>{
  for(const e of ENTRY){const r=normal.find(r=>r.id===e.id);
    assert.equal(r.entry.map,e.map);assert.equal(r.entry.event,e.event);assert.equal(r.entry.item,e.item);
    assert.deepEqual(r.entry.flags,e.flags);assert.ok(r.entry.entry.length>0);assert.ok(r.entry.trigger.length>0);
    assert.match(r.entry.scope,/not a fresh-game physical route/);
    assert.equal(r.entry.tail_checkpoint,'yieldTo-op19-before-loader-retirement');
    // The real entry now stops before reservation, not after loader init.
    // Its exhausted queue descriptor remains until endEvent discards it;
    // no unexecuted original instruction may be hidden by that boundary.
    for(const tail of r.entry.original_tail)assert.equal(tail.pc,tail.length);
  }
});
test('actual mounted UI earns six successes, four failures and slate return with/without gas',()=>{
  assert.equal(normal.length,22);
  for(const armed of [false,true]){
    assert.deepEqual(normal.filter(r=>r.armed===armed&&r.outcome==='success').map(r=>r.id),[0,1,2,4,5,6]);
    assert.deepEqual(normal.filter(r=>r.armed===armed&&r.outcome==='failure').map(r=>r.id),[2,4,5,6]);
    assert.deepEqual(normal.filter(r=>r.armed===armed&&r.outcome==='return').map(r=>r.id),[3]);
  }
});
test('UI input plan cannot inject board, counters, heat, digits, popups or outcomes',()=>{
  const source=readFileSync(tool,'utf8'),ast=parse(source,{ecmaVersion:'latest',sourceType:'module'});
  const fn=ast.body.map(n=>n.declaration??n).find(n=>n.type==='FunctionDeclaration'&&n.id.name==='prepareOutcome');assert.ok(fn);
  const walk=n=>{if(!n||typeof n!=='object')return;
    if(n.type==='AssignmentExpression'&&n.left.type==='MemberExpression')assert.ok(!['popup','result','board','heat','digits','counters'].includes(n.left.property.name));
    if(n.type==='CallExpression'&&n.callee.type==='MemberExpression')assert.ok(!['dispatch','onSetDigits','finish'].includes(n.callee.property.name));
    for(const v of Object.values(n))if(Array.isArray(v))v.forEach(walk);else if(v&&typeof v==='object')walk(v);
  };walk(fn);
});
test('steam wins through continuous real controller heat frames, not a stages fixture',()=>{
  const c=result.calibration.find(r=>r.id===1);assert.equal(c.prefix_ms,13500);assert.equal(c.final_ms,100);
  for(const r of normal.filter(r=>r.id===1)){assert.equal(r.result.outcome,'success');assert.equal(r.result.successFlag,105);}
});
test('native exit writer matches all 7 IDs x 4 supplied outcomes x 2 prior-bit states',()=>{
  assert.equal(result.writer.length,56);
  for(const r of result.writer){assert.equal(r.equal,true);assert.deepEqual(r.actual,r.expected);assert.ok(r.actual.includes(238));
    assert.ok(!r.actual.includes(237));assert.equal(r.origin_reload,r.outcome==='timeout'?null:ENTRY[r.id].map);
    if(r.prior&&['failure','return','timeout'].includes(r.outcome))assert.ok(r.actual.includes(native.success_flags[r.id]));
    assert.equal(r.ack_origin_entries,0);
    assert.equal(r.ack_wait,r.outcome==='timeout'?'gameover':'loader');
    assert.deepEqual(r.ack_pending_loader,r.outcome==='timeout'?null:
      {kind:7,reason:'minigame-exit',originMapId:ENTRY[r.id].map,targetMapId:ENTRY[r.id].map});
  }
});
test('all normal ACKs retain one complete surface and reserve loader7 before any origin C0 or room paint',()=>{
  for(const r of normal){const ack=r.ack_boundary;
    assert.equal(ack.wait,'loader');assert.equal(ack.origin_entries,0);assert.equal(ack.remaining_callbacks,0);
    assert.deepEqual(ack.pending_loader,{kind:7,reason:'minigame-exit',originMapId:ENTRY[r.id].map,targetMapId:ENTRY[r.id].map});
    assert.deepEqual(ack.surface_copies,[{width:240,height:400,bytes:240*400*4}]);
    assert.deepEqual(ack.surface_events,['invalidate-room-render','copy-mini-surface','restore-room-surface']);
    assert.equal(ack.room_render_requests,0);assert.deepEqual(r.flags_at_ack,r.expected_flags_before_reentry);
    const nativeKeyRender=[0,2,3,4,5,6].includes(r.id);
    assert.equal(ack.native_key_render,nativeKeyRender);
    // Commits 526979403 and 81c392fbee route slate cancel clicks through ctl.routeKeyEvent('Escape') under nativeKeyRender,
    // so all nativeKeyRender minigames (including ID 3) emit a scheduled-render exit receipt.
    const scheduledRenderAck=[0,2,3,4,5,6].includes(r.id);
    assert.equal(ack.scheduled_render_ack,scheduledRenderAck);
    assert.equal(ack.exit_receipt.kind,'native-key-render-exit');
    assert.equal(ack.exit_receipt.boundary,scheduledRenderAck?'scheduled-render':'semantic-action');
    assert.equal(ack.exit_receipt.controller_bound,true);assert.equal(ack.exit_receipt.session_bound,true);
    assert.equal(ack.exit_receipt.canvas_bound,true);
    assert.equal(ack.main_frame,scheduledRenderAck?(ack.phase_before_ack>1000?0:ack.phase_before_ack+1):ack.phase_before_ack);
  }
});

test('native-enabled ID3 routes cancel click and keyboard through scheduled render',async()=>{
  const m=await loadMiniExitModules(root),host=extractHostFunctions(readFileSync(resolve(root,'src/app.js'),'utf8'),HOST_NAMES);
  const env=createMiniExitDom(root);let h;
  try{
    for(const kind of ['keyboard','click']){
      h=createMiniExitHost(host,m,env,3);await new Promise(resolve=>setImmediate(resolve));
      assert.equal(h.mounted.controller.nativeKeyRender,true);h.confirm();
      const before=h.ctx.gameFrame;
      if(kind==='keyboard'){
        h.pressKey('Escape');assert.equal(h.exitDeliveries.length,0);assert.equal(h.ctx.gameFrame,before);
        assert.equal(h.ctx.mg.id,3);h.advanceFrame(0);h.releaseKey('Escape');
      }else{
        h.click('취소');assert.equal(h.exitDeliveries.length,0);assert.equal(h.ctx.gameFrame,before);
        assert.equal(h.ctx.mg.id,3);h.advanceFrame(0);
      }
      assert.equal(h.exitDeliveries.length,1);assert.equal(h.resolves.length,1);assert.equal(h.entries.length,0);
      assert.equal(h.session.wait,'loader');assert.equal(h.pending(),0);
      const d=h.exitDeliveries[0];assert.equal(d.result.outcome,'return');
      assert.equal(d.controller,h.mounted.controller);assert.equal(d.miniSession,h.mounted.session);
      assert.equal(d.mainFrame,before+1);
      assert.equal(h.ctx.gameFrame,d.mainFrame);
      assert.equal(d.receipt.kind,'native-key-render-exit');assert.equal(d.receipt.boundary,'scheduled-render');
      assert.equal(d.receipt.controller,d.controller);assert.equal(d.receipt.session,d.miniSession);
      assert.equal(d.receipt.canvas,d.canvas);
      assert.deepEqual(h.surfaceCopies,[{width:240,height:400,bytes:240*400*4}]);
      h.close();h=null;
    }
  }finally{h?.close();env.restore();}
});
test('Pack1 ID4/5/6 UI keys stay unchanged on press and release; existing Render consumes before release',()=>{
  const rows=normal.filter(r=>[4,5,6].includes(r.id));assert.equal(rows.length,12);
  for(const r of rows){const steps=r.ack_boundary.key_steps;
    assert.equal(steps.length,r.outcome==='success'?{4:38,5:48,6:32}[r.id]:6);
    for(let i=0;i<steps.length;i+=2){
      assert.equal(steps[i].type,'keydown');assert.equal(steps[i+1].type,'keyup');
      assert.equal(steps[i].key,steps[i+1].key);
      assert.deepEqual(steps[i].after,steps[i].before);assert.deepEqual(steps[i+1].after,steps[i+1].before);
    }
    assert.equal(steps[0].before.popup,0);assert.equal(steps[0].after.popup,0);
    assert.equal(steps[1].before.popup,-1,'instruction is dismissed by intervening scheduled Render');
    assert.equal(steps.at(-2).before.popup,r.outcome==='success'?2:3);
    assert.equal(steps.at(-1).before.resultTaken,true,'ACK is finalized by intervening Render before physical release');
    assert.equal(steps.at(-1).before.result.outcome,r.outcome);
  }
  for(const id of [4,5,6]){
    const calibration=result.calibration.find(r=>r.id===id&&r.outcome==='success');
    assert.equal(calibration.prefix_ms,{4:800,5:1050,6:650}[id]);assert.equal(calibration.final_ms,50);
  }
});
test('slate success is only an explicit lower-level API fixture, not a reachable minigame win',()=>{
  assert.ok(result.writer.filter(r=>r.id===3&&r.outcome==='success').every(r=>r.synthetic_completion&&r.actual.includes(107)));
  assert.ok(!normal.some(r=>r.id===3&&r.outcome==='success'));
  assert.ok(result.not_checked.some(x=>/unreachable slate success/.test(x)));
});
test('native writer retains arbitrary unrelated bits and rejects out-of-domain input',()=>{
  for(let id=0;id<7;id++)for(let bit=0;bit<256;bit++)for(const outcome of ['success','failure','return','timeout']){
    const before=[bit],actual=nativeExitFlags(before,id,outcome,native.success_flags);
    assert.ok(actual.includes(bit));assert.deepEqual(before,[bit]);
    if(outcome==='success')assert.ok(actual.includes(native.success_flags[id]));
    if(outcome==='timeout')assert.ok(actual.includes(110));
    if(outcome==='failure'||outcome==='return')assert.deepEqual(actual,[bit]);
  }
  for(const id of [-1,7,0.5,'1'])assert.throws(()=>nativeExitFlags([],id,'success',native.success_flags));
  assert.throws(()=>nativeExitFlags([],0,'invented',native.success_flags));
});
test('only the native success flag is written before original room C0 runs again',()=>{
  for(const r of normal){assert.equal(r.equal,true);assert.deepEqual(r.actual_flags_before_reentry,r.expected_flags_before_reentry);
    assert.equal(r.origin_reload,ENTRY[r.id].map);assert.equal(r.resolver_calls,1);assert.ok(r.return_trace.length>0);
  }
});
test('wall return includes original reward-driven map17-to-map19 transition',()=>{
  for(const r of normal.filter(r=>r.id===0)){
    assert.equal(r.origin_reload,17);assert.deepEqual(r.subsequent_map_entries,[19]);assert.equal(r.final_map,19);
    assert.ok(r.actual_flags_before_reentry.includes(104));assert.ok(!r.final_flags.includes(104));assert.ok(r.final_flags.includes(74));
  }
});
test('original success followups consume bits and deliver the actual item/progress rewards',()=>{
  for(const id of [1,2,4,5,6])for(const r of normal.filter(r=>r.id===id&&r.outcome==='success')){
    assert.equal(r.final_map,ENTRY[id].map);assert.ok(r.final_flags.includes({1:80,2:87,4:103,5:115,6:115}[id]));
    if(id===1)assert.ok(r.inventory.includes(35));
    if([1,2,4].includes(id))assert.ok(!r.final_flags.includes(native.success_flags[id]));
  }
});
test('result is consumed once and teardown cancels view scheduling and restores surface once',()=>{
  for(const r of normal){assert.equal(r.result_consumed,true);assert.equal(r.controller_destroyed,true);
    assert.equal(r.remaining_callbacks,0);assert.equal(r.surface_restored,1);assert.equal(r.resolver_calls,1);
  }
});
test('ordinary result dwell pauses positive gas and idle reentry resumes only an armed clock',()=>{
  for(const r of normal){assert.equal(r.final_timer.running,r.armed);
    assert.equal(r.final_timer.remainingMs>0,r.armed);assert.equal(r.final_timer.minutes,r.armed?5:0);
    assert.equal(r.final_vm_timer.running,r.armed);assert.equal(r.final_vm_timer.minutes,r.armed?5:0);
  }
});
test('interactive expiry follows approved B64 event11 handoff in all seven IDs without origin reload or success',()=>{
  const rows=result.regular.filter(r=>r.outcome==='timeout');assert.equal(rows.length,7);
  const expectedSummary={event110:1,timer:{minutes:0,running:false},minigame_results:1,timer_expiries:1,
    direct_minigame_timeout:0,resolutions:1,origin_entries:0,destroyed:true,callbacks:0,surface_copies:1};
  // Script-derived per-room event11 finals (Approved ROP1-B64 route; map bytes
  // verified against the APK VFS in scratch/review-chore3/event11-vfs-proof.json;
  // branch inputs observed in scratch/fix/probe-cursor-branch): maps 17/19/20
  // unlock ending0, save once and end at gameover0; map22 runs func13 for ID3
  // (item-use entry) or func26 for ID4 (inspect entry, adds only bit 101);
  // map25 runs func24 for ID5/6. Non-gameover rooms settle to idle, no save.
  const scripted={
    0:{extra:[],observation:{wait:'gameover',gameover:0,event110:1},endings:[1,0,0],saves:1},
    1:{extra:[],observation:{wait:'gameover',gameover:0,event110:1},endings:[1,0,0],saves:1},
    2:{extra:[],observation:{wait:'gameover',gameover:0,event110:1},endings:[1,0,0],saves:1},
    3:{extra:[],observation:{wait:null,gameover:null,event110:1},endings:[0,0,0],saves:0},
    4:{extra:[101],observation:{wait:null,gameover:null,event110:1},endings:[0,0,0],saves:0},
    5:{extra:[],observation:{wait:null,gameover:null,event110:1},endings:[0,0,0],saves:0},
    6:{extra:[],observation:{wait:null,gameover:null,event110:1},endings:[0,0,0],saves:0},
  };
  for(const r of rows){assert.equal(r.equal,true);
    // Native direct GameOver0 stays separate evidence; the real armed port
    // follows Approved ROP1-B64's room event11 path instead.
    assert.deepEqual(r.native_contract,{wait:'gameover',gameover:0,event110:1});
    assert.deepEqual(r.expiry.summary,expectedSummary);assert.deepEqual(r.final.summary,expectedSummary);
    assert.equal(r.expiry.observation.event110,1);assert.equal(r.final.observation.event110,1);
    const want=[...new Set([...nativeExitFlags(r.flags_before,r.id,'timeout',native.success_flags),...scripted[r.id].extra])].sort((a,b)=>a-b);
    assert.deepEqual(r.actual_flags,want);
    assert.deepEqual(r.final.observation,scripted[r.id].observation);
    assert.deepEqual(r.final.endings,scripted[r.id].endings);
    assert.equal(r.final.profile_saves,scripted[r.id].saves);
    assert.ok(!r.actual_flags.includes(native.success_flags[r.id]));
    assert.deepEqual(r.vm_timer,{minutes:0,running:false});
    assert.equal(r.reentries,0);assert.equal(r.resolver_calls,1);assert.equal(r.controller_destroyed,true);assert.equal(r.remaining_callbacks,0);
  }
  const gas=rows.find(r=>r.id===0);
  assert.equal(gas.expiry.observation.wait,'fade','map17 mini0 expiry enters the room event11 fade');
  assert.deepEqual(gas.final.observation,{wait:'gameover',gameover:0,event110:1});
  assert.deepEqual(gas.final.endings,[1,0,0],'event11 unlocks Time Over ending0');
  assert.equal(gas.final.profile_saves,1,'event11 persists the ending once');
  assert.ok(gas.handoff_trace.some(step=>step.wait==='fade'));
});
test('native expiry is independent of instruction/result popup when armed strip exists',()=>{
  for(const popup of [-1,0,2,3])for(const remaining of [-1,0,1,59999]){
    assert.equal(nativeDrawExpiry({armed:true,popup,remaining}).wait,remaining<=0?'gameover':'minigame');
    assert.equal(nativeDrawExpiry({armed:false,popup,remaining}).wait,'minigame');
    assert.equal(nativeDrawExpiry({armed:true,image:false,popup,remaining}).wait,'minigame');
  }
});
test('expiry oracle rejects unsupported states instead of masking them into a match',()=>{
  for(const remaining of [NaN,Infinity,0.2,255*60000+1])assert.throws(()=>nativeDrawExpiry({armed:true,popup:2,remaining}));
  assert.throws(()=>nativeDrawExpiry({armed:true,popup:1,remaining:0}));
  assert.throws(()=>nativeDrawExpiry({armed:1,popup:2,remaining:0}));
});
test('all 30 result boundaries start with positive armed gas rather than expired instructions',()=>{
  assert.equal(result.boundaries.length,30);
  for(const r of result.boundaries){assert.ok(r.initial_gas_ms>0);assert.equal(r.at_result.mini_popup,r.outcome==='success'?2:3);}
});
test('+1ms result control holds its time correctly throughout popup dwell',()=>{
  const rows=result.boundaries.filter(r=>r.remaining_at_result===1);assert.equal(rows.length,10);
  for(const r of rows){assert.equal(r.at_result.equal,true);assert.equal(r.at_result.timer.remainingMs,1);
    assert.deepEqual(r.after_wait,{wait:'minigame',gameover:null,event110:0});assert.equal(r.final_timer.running,true);
    assert.equal(r.result_ack_rejected,false);assert.equal(r.resolved.length,1);assert.equal(r.resolved[0].result.outcome,r.outcome);
  }
});
test('zero and late result popups follow approved B64 event11 once and reject ACK of the destroyed UI',()=>{
  const rows=result.boundaries.filter(r=>r.remaining_at_result<=0);assert.equal(rows.length,20);
  const expectedSummary={event110:1,timer:{minutes:0,running:false},minigame_results:1,timer_expiries:1,
    direct_minigame_timeout:0,resolutions:1,origin_entries:0,destroyed:true,callbacks:0,surface_copies:1};
  // Same script-derived per-room event11 finals as the interactive-expiry test:
  // exact flags (only ID4 adds bit 101), exact endpoint, endings and saves.
  const scripted={
    0:{extra:[],observation:{wait:'gameover',gameover:0,event110:1},endings:[1,0,0],saves:1},
    1:{extra:[],observation:{wait:'gameover',gameover:0,event110:1},endings:[1,0,0],saves:1},
    2:{extra:[],observation:{wait:'gameover',gameover:0,event110:1},endings:[1,0,0],saves:1},
    3:{extra:[],observation:{wait:null,gameover:null,event110:1},endings:[0,0,0],saves:0},
    4:{extra:[101],observation:{wait:null,gameover:null,event110:1},endings:[0,0,0],saves:0},
    5:{extra:[],observation:{wait:null,gameover:null,event110:1},endings:[0,0,0],saves:0},
    6:{extra:[],observation:{wait:null,gameover:null,event110:1},endings:[0,0,0],saves:0},
  };
  for(const r of rows){
    // Approved ROP1-B330 (S13-04, IDs 0/1/2 gas clock): a success popup held
    // while the clock runs out stands as a win, not a B64 timeout.
    const isB330 = r.id <= 2 && r.at_result?.mini_popup === 2;
    if (isB330) {
      assert.equal(r.at_result.equal,false);assert.equal(r.at_result.expired,false);
      assert.deepEqual(r.at_result.actual,{wait:'minigame',gameover:null,event110:0});
      assert.deepEqual(r.at_result.native_contract,{wait:'gameover',gameover:0,event110:1});
      assert.deepEqual(r.after_wait,{wait:'minigame',gameover:null,event110:0});
      assert.deepEqual(r.after_ack,{wait:'loader',gameover:null,event110:0});
      assert.equal(r.resolved.length,1);assert.equal(r.resolved[0].result.outcome,'success');
      assert.ok(r.flags_after_ack.includes(native.success_flags[r.id]));
      assert.ok(!r.flags_after_ack.includes(110));
      assert.equal(r.result_ack_attempted,false);assert.equal(r.result_ack_rejected,false);
      continue;
    }
    assert.equal(r.at_result.equal,true);assert.equal(r.at_result.timer.running,false);assert.equal(r.at_result.timer.remainingMs,0);
    assert.deepEqual(r.at_result.native_contract,{wait:'gameover',gameover:0,event110:1});
    assert.equal(r.at_result.expired,true);
    assert.deepEqual(r.timeout.expiry.summary,expectedSummary);assert.deepEqual(r.timeout.final.summary,expectedSummary);
    assert.deepEqual(r.after_wait,r.timeout.final.observation);assert.deepEqual(r.after_ack,r.timeout.final.observation);
    assert.equal(r.result_ack_attempted,true);
    assert.equal(r.result_ack_rejected,true);
    assert.equal(r.controller_destroyed,true);assert.equal(r.remaining_callbacks,0);assert.deepEqual(r.reentries,[]);
    assert.equal(r.resolved.length,1);assert.equal(r.resolved[0].result.outcome,'timeout');
    const base=nativeExitFlags(r.resolved[0].flags_before,r.id,'timeout',native.success_flags);
    const want=[...new Set([...base,...scripted[r.id].extra])].sort((a,b)=>a-b);
    assert.deepEqual(r.flags_after_ack,want);
    assert.deepEqual(r.timeout.final.flags,want);
    assert.deepEqual(r.timeout.final.observation,scripted[r.id].observation);
    assert.deepEqual(r.timeout.final.endings,scripted[r.id].endings);
    assert.equal(r.timeout.final.profile_saves,scripted[r.id].saves);
    assert.ok(!r.flags_after_ack.includes(native.success_flags[r.id]));
    assert.deepEqual(r.final_flags,r.flags_after_ack);
    assert.equal(r.final_timer.running,false);assert.equal(r.final_timer.remainingMs,0);
    if(r.id===0){assert.deepEqual(r.timeout.final.observation,{wait:'gameover',gameover:0,event110:1});
      assert.deepEqual(r.timeout.final.endings,[1,0,0]);assert.equal(r.timeout.final.profile_saves,1);}
  }
});
test('expired instructions follow approved B64 event11 after completed mount paint; positive dwell remains mounted',()=>{
  assert.equal(result.instructions.length,14);
  const expectedSummary={event110:1,timer:{minutes:0,running:false},minigame_results:1,timer_expiries:1,
    direct_minigame_timeout:0,resolutions:1,origin_entries:0,destroyed:true,callbacks:0,surface_copies:1};
  // Same script-derived per-room event11 finals as the interactive-expiry test:
  // exact flags (only ID4 adds bit 101), exact endpoint, endings and saves.
  const scripted={
    0:{extra:[],observation:{wait:'gameover',gameover:0,event110:1},endings:[1,0,0],saves:1},
    1:{extra:[],observation:{wait:'gameover',gameover:0,event110:1},endings:[1,0,0],saves:1},
    2:{extra:[],observation:{wait:'gameover',gameover:0,event110:1},endings:[1,0,0],saves:1},
    3:{extra:[],observation:{wait:null,gameover:null,event110:1},endings:[0,0,0],saves:0},
    4:{extra:[101],observation:{wait:null,gameover:null,event110:1},endings:[0,0,0],saves:0},
    5:{extra:[],observation:{wait:null,gameover:null,event110:1},endings:[0,0,0],saves:0},
    6:{extra:[],observation:{wait:null,gameover:null,event110:1},endings:[0,0,0],saves:0},
  };
  for(const r of result.instructions){assert.equal(r.equal,true);
    assert.equal(r.timer.running,false);assert.equal(r.timer.remainingMs,r.remaining);
    assert.deepEqual(r.reentries,[]);
    if(r.remaining===0){
      assert.equal(r.expired,true);
      assert.deepEqual(r.native_contract,{wait:'gameover',gameover:0,event110:1});
      assert.notEqual(r.actual.wait,'minigame');
      assert.deepEqual(r.timeout.expiry.summary,expectedSummary);assert.deepEqual(r.timeout.final.summary,expectedSummary);
      assert.equal(r.resolved.length,1);assert.deepEqual(r.resolved[0].result,{id:r.id,outcome:'timeout'});
      assert.equal(r.controller_destroyed,true);assert.equal(r.remaining_callbacks,0);
      assert.equal(r.timer.minutes,0);assert.deepEqual(r.vm_timer,{minutes:0,running:false});
      const base=nativeExitFlags(r.resolved[0].flags_before,r.id,'timeout',native.success_flags);
      assert.deepEqual(r.timeout.final.flags,[...new Set([...base,...scripted[r.id].extra])].sort((a,b)=>a-b));
      assert.deepEqual(r.timeout.final.observation,scripted[r.id].observation);
      assert.deepEqual(r.timeout.final.endings,scripted[r.id].endings);
      assert.equal(r.timeout.final.profile_saves,scripted[r.id].saves);
      if(r.id===0){assert.deepEqual(r.timeout.final.observation,{wait:'gameover',gameover:0,event110:1});
        assert.deepEqual(r.timeout.final.endings,[1,0,0]);assert.equal(r.timeout.final.profile_saves,1);}
    }else{
      assert.equal(r.expired,false);
      assert.deepEqual(r.actual,{wait:'minigame',gameover:null,event110:0});
      assert.deepEqual(r.native_contract,r.actual);
      assert.deepEqual(r.resolved,[]);assert.equal(r.controller_destroyed,false);assert.equal(r.remaining_callbacks,1);
      assert.equal(r.timer.minutes,5);assert.deepEqual(r.surface_copies,[]);
    }
  }
});
test('all 34 expired view boundaries copy one complete surface before teardown using explicit IO doubles',()=>{
  const rows=[...result.regular.filter(r=>r.outcome==='timeout'),
    ...result.boundaries.filter(r=>r.remaining_at_result<=0),...result.instructions.filter(r=>r.remaining===0)];
  assert.equal(rows.length,34);
  for(const r of rows){
    assert.deepEqual(r.surface_copies,[{width:240,height:400,bytes:240*400*4}]);
    const events=r.surface_events.filter(e=>['invalidate-room-render','copy-mini-surface','restore-room-surface'].includes(e));
    assert.deepEqual(events,['invalidate-room-render','copy-mini-surface','restore-room-surface']);
  }
});
test('controlled DOM does not suppress product surface-copy failure',async()=>{
  const m=await loadMiniExitModules(root),host=extractHostFunctions(readFileSync(resolve(root,'src/app.js'),'utf8'),HOST_NAMES);
  const env=createMiniExitDom(root);let h;
  try{
    h=createMiniExitHost(host,m,env,6,{gasMs:1,beforeMount:c=>{
      c.canvas.getContext('2d').putImageData=()=>{throw new Error('controlled surface-copy failure');};
    }});
    await new Promise(resolve=>setImmediate(resolve));
    h.confirm();h.advance(1,{mini:false});h.frame();assert.equal(h.session.wait,'minigame');
    assert.throws(()=>h.advanceFrame(0),/controlled surface-copy failure/);
    assert.equal(h.ctx.mg.timerPaintOwner.failed,true);assert.equal(h.mounted.controller.active,false);
    assert.equal(h.session.wait,'minigame');assert.equal(h.resolves.length,0);assert.equal(h.entries.length,0);
    assert.deepEqual(h.surfaceCopies,[]);assert.ok(!h.events.includes('restore-room-surface'));
  }finally{h?.close();env.restore();}
});
test('normal ID6 ACK surface-copy failure blocks before VM resolution and room restoration',async()=>{
  const m=await loadMiniExitModules(root),host=extractHostFunctions(readFileSync(resolve(root,'src/app.js'),'utf8'),HOST_NAMES);
  const env=createMiniExitDom(root);let h;
  try{
    h=createMiniExitHost(host,m,env,6);await new Promise(resolve=>setImmediate(resolve));
    h.confirm();h.confirm({nativeMs:h.ctx.gameTickMs});
    assert.equal(h.mounted.session.popup,3);assert.equal(h.session.wait,'minigame');
    h.ctx.canvas.getContext('2d').putImageData=()=>{throw new Error('controlled normal ACK surface-copy failure');};
    assert.throws(()=>h.confirm(),/controlled normal ACK surface-copy failure/);
    assert.equal(h.ctx.mg.timerPaintOwner.failed,true);assert.equal(h.mounted.controller.active,false);
    assert.equal(h.session.wait,'minigame');assert.equal(h.session.pendingLoader,null);
    assert.equal(h.resolves.length,0);assert.equal(h.entries.length,0);
    assert.deepEqual(h.surfaceCopies,[]);assert.ok(!h.events.includes('restore-room-surface'));
  }finally{h?.close();env.restore();}
});
test('timed ordering and visual/audio/native execution limits remain explicit',()=>{
  for(const pattern of [/native CPU/,/initial gas remaining are supplied/,/mini art intentionally absent/,/explicit ordering/,/opcode19 is at the tail/,
    /ROP1-B64 room event11/,/typed GameOver0 handoff/,/terminal presenter\/assets\/paint are unsupported/,/not actual pixel proof/])
    assert.ok(result.not_checked.some(x=>pattern.test(x)));
});
test('CLI refuses existing evidence without modifying its target',()=>{
  const target=resolve(root,'tests/rop-audit-fast-rop1-mini-exit.test.js'),before=readFileSync(target);
  const r=spawnSync(process.execPath,[tool,'--output',target],{encoding:'utf8',windowsHide:true});
  assert.equal(r.status,2);assert.match(r.stderr,/Refusing to overwrite/);assert.deepEqual(readFileSync(target),before);
});
test('CLI rejects duplicate flags instead of silently choosing a different source',()=>{
  const r=spawnSync(process.execPath,[tool,'--root',root,'--root',root],{encoding:'utf8',windowsHide:true});
  assert.equal(r.status,2);assert.match(r.stderr,/Usage:/);
});
