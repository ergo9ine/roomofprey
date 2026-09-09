import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { parse } from 'espree';
import { APK_SHA, DEX_SHA, readPack1ApkMember, readPack1Dex } from '../tools/rop-audit/rop1-opening-resource-fast-audit.mjs';
import { createMiniExitDomFactory } from '../tools/rop-audit/rop1-mini-exit-fast-audit.mjs';
import { readDexMembers, createDexBridge, createDexBridgeFactory, auditDexBridge, readArm64Host,
  readMiniLifecycleContract, extractMiniLifecycleHost, runMiniLifecycleAudit, classifyMiniLifecycle, CAUSES }
  from '../tools/rop-audit/rop1-mini-lifecycle-fast-audit.mjs';

const root=resolve(import.meta.dirname,'..'),tool=resolve(root,'tools/rop-audit/rop1-mini-lifecycle-fast-audit.mjs');
const apk=readFileSync(resolve(root,'roomofprey1_64bit_v6.apk')),dex=readPack1Dex(apk),createBridge=createDexBridgeFactory(dex);
const java=auditDexBridge(dex);
// The web-host replay is blocked by the pre-existing mini-exit harness gap
// (consumeNativeChoicePoint is missing from the extracted host context;
// identical on master, before any bridge use). The v6 DEX contract tests run
// on `java` regardless. Every `result` access below fails closed with the
// reason (never a bare harness ReferenceError, never a silent pass): the
// replay rows still encode v4 bridge sequences, and pause-while-held rows
// will need v6 synth-UP expectations once the harness gap is fixed.
let result=null;try{result=await runMiniLifecycleAudit(root,{measureSource:false});}
catch(error){const clear=new Error('mini-lifecycle web-host replay cannot run: the mini-exit harness context lacks consumeNativeChoicePoint (pre-existing gap, master-identical, thrown before any bridge use). The v6 DEX contract (43-row audit) is verified by the green java cases in this file; the web-vs-native replay rows still encode v4 bridge sequences. Fails closed, never silently passes. Original: '+(error?.message??error),{cause:error});result=new Proxy({},{get(){throw clear;}});}
const row=name=>{const r=result.rows.find(x=>x.name===name);assert.ok(r);return r;};

test('unsealed execution cannot certify the full pack; repeated-root cache reuse fails',async()=>{
  assert.equal(result.status,'INCOMPLETE');assert.equal(result.full_pack_parity,'NOT_PROVEN');
  assert.equal(result.source_before,null);assert.equal(result.source_after,null);assert.equal(result.tools_unchanged,true);
  await assert.rejects(runMiniLifecycleAudit(root),/fresh process.*ESM/);
});

test('APK binds DEX, host and exactly the previously audited original guest',()=>{
  assert.equal(result.apk_sha256,APK_SHA);assert.equal(result.dex_sha256,DEX_SHA);
  assert.deepEqual(readPack1ApkMember(apk,'assets/guest/libroomofprey1.arm32'),readFileSync(resolve(root,'.analysis/rop4/native/libroomofprey1.arm32')));
  assert.throws(()=>readPack1ApkMember(apk,'../classes.dex'),/Unreviewed APK member/);
  const broken=Buffer.from(apk);broken[20]^=1;assert.throws(()=>readPack1Dex(broken),/Unreviewed Pack1 APK/);
});

test('ARM64 name lookup, stored slots and guest calls are byte-bound, not guessed JNI names',()=>{
  const host=readPack1ApkMember(apk,'lib/arm64-v8a/libmidas_bridge.so'),guest=readPack1ApkMember(apk,'assets/guest/libroomofprey1.arm32');
  const c=readMiniLifecycleContract(guest,host);
  assert.deepEqual(c.slots.map(s=>[s.name,s.slot]),[['nativeTouchHandleEvent',0x34],['nativeFocusLost',0x3c],
    ['nativeFocusGained',0x40],['nativePauseApp',0x44],['nativeResumeApp',0x48]]);
  assert.equal(c.reviewed_native.length,19);assert.equal(c.reviewed_host.length,10);
  host[500]^=1;assert.throws(()=>readArm64Host(host),/Unreviewed ARM64 bridge/);
});

test('guest ftime is traced through host bridge to system_clock::now PLT relocation',()=>{
  assert.deepEqual(result.native.time_import,{address:0x3b1f48,type:1026,name:'_ZNSt6__ndk16chrono12system_clock3nowEv'});
  assert.match(result.native.steam.clock,/ftime/);
  const h=readArm64Host(readPack1ApkMember(apk,'lib/arm64-v8a/libmidas_bridge.so'));
  assert.equal(h.read(0x12766c,6).toString(),'ftime\0');assert.throws(()=>h.read(0x100000000,4),/not file-backed/);
  assert.throws(()=>h.read(0,0));
});

test('DEX class definitions, prototypes, code items and fields resolve to actual app members',()=>{
  const t=readDexMembers(dex),touch=t.definitions.find(x=>x.id===197);
  assert.equal(touch.name,'onTouchEvent');assert.equal(touch.code,247928);assert.equal(touch.registers,18);
  assert.deepEqual(touch.parameters,['Landroid/view/MotionEvent;']);assert.equal(touch.returns,'Z');
  assert.equal(t.fields[0x3b].name,'activityPauseRequested');assert.equal(t.fields[0x41].name,'nativeCreated');
  assert.equal(t.fields[0x49].name,'gameSurface');assert.equal(java.reviewed.length,32);
  assert.deepEqual(java.fields.map(f=>f.name),
    ['acceptingGesture','activeTouches','activityPauseRequested','bufferReady','failed','geometry',
      'guestPaused','guestResumeRequested','nativeCreated','started','this$0','gameSurface']);
  const bad=Buffer.from(dex);bad[6]=53;assert.throws(()=>readDexMembers(bad));
});

test('all 13 bare Android actions, five entry guards and the v6 lifecycle paths are checked',()=>{
  assert.equal(java.rows.length,43);assert.ok(java.rows.every(r=>r.equal));
  const actions=java.rows.filter(r=>r.name.startsWith('action-'));
  assert.equal(actions.length,13);assert.deepEqual(actions[0].actual,[{name:'touch',args:[19,90,150,0]}]);
  assert.deepEqual(actions[1].actual,[]);assert.deepEqual(actions[2].actual,[]);assert.deepEqual(actions[3].actual,[]);
});

test('touch gesture tracking delivers per-pointer events and caps DOWN at two fingers',()=>{
  const b=createBridge();b.touch(0,{pointers:[{id:2,x:80,y:140}]});
  b.touch(5,{index:1,pointers:[{id:2,x:80,y:140},{id:7,x:106,y:172}]});
  assert.deepEqual(b.native,[{name:'touch',args:[19,80,140,2]},{name:'touch',args:[19,106,172,7]}]);
  const m=createBridge();m.touch(0,{pointers:[{id:2,x:80,y:140}]});
  m.touch(2,{pointers:[{id:2,x:80,y:140},{id:7,x:106,y:172}]});
  assert.deepEqual(m.native,[{name:'touch',args:[19,80,140,2]},{name:'touch',args:[21,80,140,2]}]);
  assert.throws(()=>createBridge().touch(0,{pointers:[]}));assert.throws(()=>createBridge().touch(-1));
});

test('actual touch bytecode applies view-split margin/scale/truncation and clamps logical screen edges',()=>{
  const b=createBridge();b.setGeometry(540,800);b.view.width=540;b.view.height=800;
  b.touch(0,{pointers:[{id:0,x:211,y:341}]});assert.deepEqual(b.native[0].args,[19,90,170,0]);
  // Raw view pixels scale into the fixed buffer before the logical projection:
  // a half-width view doubles the buffer coordinate.
  const v=createBridge();v.setGeometry(540,800);v.view.width=270;v.view.height=400;
  v.touch(0,{pointers:[{id:0,x:211,y:341}]});assert.deepEqual(v.native[0].args,[19,196,341,0]);
  const c=createBridge();c.touch(0,{pointers:[{id:0,x:90,y:150}]});
  c.touch(1,{pointers:[{id:0,x:-2,y:999}]});assert.deepEqual(c.native[1].args,[20,0,399,0]);
});

test('cancel synthesizes UP per tracked id in key order and clears the gesture',()=>{
  const b=createBridge();b.touch(0,{pointers:[{id:7,x:106,y:172}]});
  b.touch(5,{index:1,pointers:[{id:7,x:106,y:172},{id:2,x:80,y:140}]});
  assert.equal(b.touch(3),1);
  assert.deepEqual(b.native.map(x=>x.args),[[19,106,172,7],[19,80,140,2],[20,80,140,2],[20,106,172,7]]);
  assert.equal(b.surface.fields.get(57),0);assert.equal(b.surface.fields.get(58).entries.size,0);
});

test('pause synthesizes UP for tracked touches before pausing, then clears the gesture',()=>{
  const b=createBridge();b.touch(0);b.pause();
  assert.deepEqual(b.native.map(x=>x.name),['touch','touch','pause','surfaceDestroyed']);
  assert.deepEqual(b.native[1].args,[20,90,150,0]);
  assert.equal(b.surface.fields.get(57),0);assert.equal(b.surface.fields.get(58).entries.size,0);
  assert.equal(b.surface.fields.get(0x3b),1);assert.equal(b.surface.fields.get(0x3f),1);
});

test('activity pause/resume has one lifecycle transition despite repeated notifications',()=>{
  const b=createBridge();b.pause();b.pause();assert.deepEqual(b.native.map(x=>x.name),['pause','surfaceDestroyed']);
  assert.equal(b.surface.fields.get(0x3b),1);assert.equal(b.surface.fields.get(0x3f),1);
  b.resume();b.resume();
  assert.deepEqual(b.native.map(x=>x.name),['pause','surfaceDestroyed','surfaceCreated','resume','frame','frame']);
  assert.equal(b.surface.fields.get(0x3b),0);assert.equal(b.surface.fields.get(0x3f),0);assert.equal(b.surface.fields.get(0x40),0);
});

test('surface recreation pauses, re-arms on size match and resumes on the next frame',()=>{
  const b=createBridge(),gl={type:'GL10',fields:new Map()};
  b.run(196,[b.surface,gl,gl]);
  assert.deepEqual(b.native.map(x=>x.name),['pause','surfaceDestroyed']);
  assert.equal(b.surface.fields.get(60),0);assert.equal(b.surface.fields.get(0x3f),1);assert.equal(b.surface.fields.get(0x40),1);
  b.run(195,[b.surface,gl,240,400]);assert.equal(b.surface.fields.get(60),1);
  b.run(190,[b.surface,gl]);
  assert.deepEqual(b.native.map(x=>x.name),['pause','surfaceDestroyed','surfaceChanged','surfaceCreated','resume','frame']);
  assert.equal(b.surface.fields.get(0x3f),0);assert.equal(b.surface.fields.get(0x40),0);
});

test('later measures keep the first buffer and fit its aspect, not the view',()=>{
  const b=createBridge();b.run(191,[b.surface,1080,1920]);
  assert.deepEqual([b.measured.w,b.measured.h],[1080,1800]);
  const g=b.surface.fields.get(62);
  assert.deepEqual([g.fields.get(40),g.fields.get(34)],[240,400]);
});

test('queueKey nestmate delivers through the key gate; UP clicks exactly once',()=>{
  const b=createBridge();b.run(178,[b.surface,2,19,0]);b.drain();
  assert.deepEqual(b.native,[{name:'key',args:[2,19,0]}]);
  const p=createBridge();p.touch(0);
  assert.equal(p.calls.filter(x=>x.id===56).length,0);p.touch(1);
  assert.equal(p.calls.filter(x=>x.id===56).length,1);
});

test('window-focus callbacks do not invent nativeFocusLost activity pause calls',()=>{
  const b=createBridge();b.run(244,[b.activity,0]);assert.equal(b.calls.filter(x=>x.id===224).length,0);
  b.run(244,[b.activity,1]);assert.equal(b.calls.filter(x=>x.id===224).length,1);assert.deepEqual(b.native,[]);
});

test('per-audit decoded DEX reuse does not share Java fields, queues or traces',()=>{
  const a=createBridge(),b=createBridge();a.pause();assert.equal(a.surface.fields.get(0x3b),1);
  assert.equal(b.surface.fields.get(0x3b),0);assert.deepEqual(b.native,[]);
  assert.notEqual(a.surface.fields.get(58),b.surface.fields.get(58));
  assert.throws(()=>{a.table.definitions.find(x=>x.id===197).units[0]=0;},TypeError);
});

test('invalid Dalvik instructions and unreviewed external calls fail closed',()=>{
  const mutated=Buffer.from(dex);mutated.writeUInt16LE(0xffff,247928+16);
  assert.throws(()=>createDexBridge(mutated).touch(0),/Unreviewed Dalvik opcode/);
  assert.throws(()=>createBridge().run(259,[]),/Unreviewed native call/);
  assert.throws(()=>createBridge().run(222,[]),/Unreviewed external/);
});

test('independent expectations detect mutated APK release event bytecode',()=>{
  const mutated=Buffer.from(dex);mutated.writeUInt16LE(0x0015,247928+16+2*52);
  const r=auditDexBridge(mutated);
  assert.deepEqual(r.rows.filter(x=>!x.equal).map(x=>x.name),['gesture-down-up','up-releases-tracking']);
});

test('independent lifecycle expectations detect a pause-to-resume method mutation',()=>{
  const mutated=Buffer.from(dex);mutated.writeUInt16LE(0x0102,249428+16+2*14);
  const r=auditDexBridge(mutated);
  assert.deepEqual(r.rows.filter(x=>!x.equal).map(x=>x.name),['pause-cancels-active-touch','pause-resume-idempotence']);
});

test('DOM factory compiles once but creates fresh capture/listeners and restores globals',()=>{
  const original=Object.getOwnPropertyDescriptor(globalThis,'document'),f=createMiniExitDomFactory(root);
  const a=f();let called=0;try{a.dom.window.addEventListener('blur',()=>called++);a.dom.window.emit('blur',{});assert.equal(called,1);}finally{a.restore();}
  const b=f();try{b.dom.window.emit('blur',{});assert.equal(called,1);assert.notEqual(a.support.docState,b.support.docState);
    assert.equal(b.support.docState.capture,null);assert.equal(a.shim_sha256,b.shim_sha256);}finally{b.restore();}
  assert.deepEqual(Object.getOwnPropertyDescriptor(globalThis,'document'),original);
});

test('actual host lifecycle extraction includes every registration group and fails if missing',()=>{
  const source=readFileSync(resolve(root,'src/app.js'),'utf8'),host=extractMiniLifecycleHost(source);
  assert.match(host.lifecycle,/setActive\(false\b/);assert.match(host.lifecycle,/setActive\(true\b/);
  assert.throws(()=>extractMiniLifecycleHost(source.replaceAll('onAppHidden','missingHidden')));
  // Host lifecycle groups first (12), then the mounted view's own window blur,
  // layout observers (resize, orientationchange, pointer capture), then its
  // capture-phase document key owners, which every native key-render/dryer view
  // (IDs 1,4,5 here) registers on mount (handlePanelKey/routeKeyUp, not a host group).
  for(const r of result.rows)assert.deepEqual(r.registration_order,[
    'document:visibilitychange','document:pagehide','document:pageshow','window:blur','window:focus',
    'window:pagehide','window:pageshow',
    'document:visibilitychange','window:blur','window:focus',
    'window:pagehide','window:pageshow',
    'window:blur','window:resize','window:orientationchange','window:pointerdown','window:pointermove','window:pointerup',
    'document:keydown','document:keyup']);
});

test('71 raw maps bind unchanged original dryer/lock entries and coherent supplied gas opcode',()=>{
  assert.equal(result.census.maps,71);assert.equal(result.census.raw_map_digest,'e007531c225ffb34f6e4a40d8c1dbfd118a0e10d21b0b52d99f7873cc4512419');
  assert.deepEqual(result.census.entries.map(x=>[x.id,x.map,x.chunk,x.offset]),[[1,19,17,14],[4,22,19,8],[5,25,19,11]]);
  assert.deepEqual(result.census.supplied_gas_source,{map:17,chunk:26,offset:118,opcode:22,operands:[5]});
});

test('mounted plans earn state with controls, not direct heat/digits/result assignments',()=>{
  const ast=parse(readFileSync(tool,'utf8'),{ecmaVersion:'latest',sourceType:'module'});
  const fn=ast.body.map(x=>x.declaration??x).find(x=>x.id?.name==='replayMiniLifecycle');assert.ok(fn);
  const walk=n=>{if(!n||typeof n!=='object')return;
    if(n.type==='AssignmentExpression'&&n.left.type==='MemberExpression')
      assert.ok(!['heat','digits','holding','stages','releasedAt','decayDelay','popup','result'].includes(n.left.property.name));
    if(n.type==='CallExpression'&&n.callee.type==='MemberExpression')assert.ok(!['openPopup','finish','step','setDigits'].includes(n.callee.property.name));
    for(const v of Object.values(n))if(Array.isArray(v))v.forEach(walk);else if(v&&typeof v==='object')walk(v);
  };walk(fn);
});

test('mounted records distinguish frames, checkpoints and diagnostic mismatches',()=>{
  assert.equal(result.rows.length,76);assert.equal(new Set(result.rows.map(x=>x.name)).size,76);
  for(const r of result.rows){assert.equal(r.samples,r.frame_ticks+2+r.checkpoints.length);assert.equal(r.equal,r.mismatches===0);
    assert.match(r.trace_sha256,/^[0-9a-f]{64}$/);assert.ok(r.examples.length<=3);
    for(const e of r.examples)assert.notDeepEqual(e.expected,e.actual);}
});

test('normal releases and release-before-hide controls match; zero-heat cancel is inactive',()=>{
  const controls=result.rows.filter(r=>r.category==='control');assert.equal(controls.length,20);
  assert.ok(controls.every(r=>r.equal));assert.equal(row('steam-pointercancel-400').equal,true);
});

test('native cancel reference earns grace, then cools naturally without injected timestamps',()=>{
  for(const warm of [500,1000,1500]){const r=row(`steam-pointercancel-${warm}`);
    assert.equal(r.inputs[1].android_action,3);assert.equal(r.inputs[1].bridge_event,20);
    assert.equal(r.inputs[1].native_release_stamp,warm);assert.equal(r.final.expected.heat[0],0);
    assert.equal(r.checkpoints[0].expected.delay[0],warm===1500?10000:3000);
    assert.equal(r.equal,r.mismatches===0); // Do not require the web defect to persist.
  }
});

test('native hide reference retains dryer hold but does not advance heat until a resumed render',()=>{
  const r=row('steam-held-visibility-1000-3000'),[before,hidden,first]=r.checkpoints;
  assert.deepEqual(before.expected,before.actual);assert.equal(hidden.expected.heat[0],1000);
  assert.equal(hidden.expected.holding,0);assert.equal(first.expected.heat[0],4000);
  assert.equal(first.at_ms,4050);assert.equal(r.inputs.filter(x=>x.type==='pointerup').length,0);
});

test('released heat expiry uses hidden wall time but discards grace overshoot only on first render',()=>{
  const r=row('steam-cooling-visibility-1000-10000'),[,hidden,first,after]=r.checkpoints;
  assert.equal(hidden.expected.delay[0],3000);assert.equal(first.expected.delay[0],0);
  assert.equal(first.expected.heat[0],1000);assert.equal(after.expected.heat[0],0);
});

test('lock reference remains at the earned digit after Hide clears direction, either arrow and ID',()=>{
  for(const id of [4,5])for(const route of ['visibility','page'])for(const dir of ['up','down']){
    const r=row(`lock${id}-${route}-${dir}-held-5000`);assert.deepEqual(r.checkpoints[0].expected,r.checkpoints[0].actual);
    assert.deepEqual(r.final.expected.digits,[dir==='up'?1:9,0,0]);
    assert.deepEqual(r.bridge_calls[0].args,[19,106,dir==='up'?172:208,0]);
  }
});

test('classification deduplicates interrupt symptoms and removes causes when rows agree',()=>{
  assert.deepEqual(result.causes,classifyMiniLifecycle(result.rows));
  assert.deepEqual(classifyMiniLifecycle([{category:'cancel',equal:false},{category:'held',equal:false}]),[CAUSES.cancel]);
  assert.deepEqual(classifyMiniLifecycle(result.rows.map(r=>({...r,equal:true}))),[]);
  assert.deepEqual(classifyMiniLifecycle([{category:'control',equal:false}]),[]);
});

test('audit explicitly excludes OS delivery, native CPU, general DEX and physical whole-game claims',()=>{
  for(const re of [/No Android\/native CPU/,/Exceptions, races, IME/,/identical OS generation/,/Window focus loss alone/,
    /50ms/,/clock changes/,/not host ARM64/,/Original room C0/,/repeat cadence/,/Inactive zero-heat/,/NOT_PROVEN/])
    assert.ok(result.not_checked.some(x=>re.test(x)),String(re));
});

test('CLI rejects duplicate/unknown flags and cannot overwrite source or earlier evidence',()=>{
  for(const args of [['--bad'],['--root'],['--root',root,'--root',root],['--output',tool]]){
    const before=readFileSync(tool),r=spawnSync(process.execPath,[tool,...args],{encoding:'utf8',windowsHide:true});
    assert.equal(r.status,2);assert.deepEqual(readFileSync(tool),before);assert.match(r.stderr,/Usage|overwrite/);
  }
});

const probe=spawnSync(process.execPath,[resolve(root,'tools/rop-audit/run-native-elf.mjs'),'--probe'],{encoding:'utf8',windowsHide:true});
assert.equal(probe.status,0,probe.stderr);const python=JSON.parse(probe.stdout).python;
const helper=resolve(root,'tools/rop-audit/apk_host_elf.py');
const callHelper=(args,entry='lib/arm64-v8a/libmidas_bridge.so')=>spawnSync(python,[helper,'--apk',resolve(root,'roomofprey1_64bit_v6.apk'),'--entry',entry,...args],
  {encoding:'utf8',windowsHide:true,timeout:15000,maxBuffer:4*1024*1024});

test('read-only APK host inspector resolves pinned metadata, JNI symbol and ARM64 instructions',()=>{
  const meta=callHelper(['meta']);assert.equal(meta.status,0,meta.stderr);assert.equal(JSON.parse(meta.stdout).elf_sha256,result.native.host_sha256);
  const sym=callHelper(['sym','NativeBridge_touch']);assert.equal(sym.status,0);assert.match(sym.stdout,/001a8948 size=228/);
  const dis=callHelper(['dis','0x1aacdc','6']);assert.equal(dis.status,0);assert.match(dis.stdout,/w4, #6/);assert.match(dis.stdout,/#0x1a9f94/);
});

test('APK host inspector rejects empty search, absent entry and unbounded or unaligned spans',()=>{
  for(const args of [['str',''],['read','0x1a8300','0'],['read','0x1a8300','1025'],['dis','0x1a8301','3'],['dis','0x1a8300','151']]){
    const r=callHelper(args);assert.notEqual(r.status,0);assert.equal(r.signal,null);assert.ok(r.stderr.length>0);
  }
  assert.notEqual(callHelper(['meta'],'missing.so').status,0);
});
