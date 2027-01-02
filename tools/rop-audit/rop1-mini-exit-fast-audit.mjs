#!/usr/bin/env node

// Original map C0/trigger -> actual mounted mini -> actual host -> actual VM.
// Controlled DOM/canvas/clock; no browser, native CPU or fresh-game route claim.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readReviewedNative } from './rop1-minigame-fast-audit.mjs';
import {
  createRop1AuditContext,
  disposeRop1AuditContext,
  extractHostFunctions,
  loadRop1AuditHostModules,
  readRop1HostSources,
} from './rop1-audio-fast-audit.mjs';
import { extractDomHarness } from './rop1-input-fast-audit.mjs';
import { loadRoomModules } from './rop1-room-effects-fast-audit.mjs';
import { readVmCorpus } from './rop1-vm-boundaries-fast-audit.mjs';
import { stepNpcScene } from './rop1-npc-fast-audit.mjs';
import { attachRop1Display } from '../../src/platform/classic/rop1-display.js';
import { native565RasterCanvas } from '../../src/packs/rop1/presentation/render/native-presentation.js';

const HERE=dirname(fileURLToPath(import.meta.url)), ROOTS=new Set();
const sha=x=>createHash('sha256').update(x).digest('hex');
const plain=x=>JSON.parse(JSON.stringify(x));
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export const HOST_NAMES=Object.freeze(['mountMinigame','destroyMinigame','onMiniExit','consumeEntryEffects',
  'processEffects','checkMiniRoomExpiry','gameStep','tickDialogueReveal','frameLoop','nextTickAnchor','tickTimer',
  'miniTimerPaintIsCurrent','retainMiniTimerSurface','consumeMiniTimerPaint','handleMiniTimerPaint',
  'miniExitDeliveryIsCurrent','retainMiniExitSurface',
  // Pack1 room-BGM selection/service reached from the host's own Process: gameStep() calls
  // serviceNativeMapBgm(token,roomProcess) on every non-loader tick and
  // processEffects(mapEnter) derives its key with nativeMapBgmKey (26d8ddcc,
  // 543ce62e). The real functions are extracted (and hashed); only the browser
  // audio owner below is a recording double.
  'nativeMapBgmKey','serviceNativeMapBgm',
  'pendingQuickSaveIsCurrent','processQuickSaveOpen','nativeTitleReturnOwnsInput','processNativeTitleReturn','gameTouchClock',
  'startTimer','stopTimer','pauseTimer','resumeTimer','shouldResumeTimer','timerRemainingMs',
  'minigameAssets','minigameTimerStrip']);
export const ENTRY=Object.freeze([
  {id:0,map:17,event:8,item:29,flags:[73],chunk:7,offset:3},
  {id:1,map:19,event:6,item:32,flags:[76,79],chunk:17,offset:14},
  {id:2,map:20,event:6,item:null,flags:[],chunk:18,offset:11},
  {id:3,map:22,event:8,item:43,flags:[],chunk:20,offset:7},
  {id:4,map:22,event:7,item:null,flags:[],chunk:19,offset:8},
  {id:5,map:25,event:6,item:null,flags:[],chunk:19,offset:11},
  {id:6,map:25,event:6,item:null,flags:[],chunk:18,offset:11},
]);
const PUZZLE_SOLUTION=[7,6,3,0,1,4,5,2,1,4,7,6,3,4,7,8,5,2,1,4,5,8];
const LOCK_INPUTS={4:[9,3,1],5:[4,8,6],6:[4,1,5]}; // input plans, NOT expected results
export const GAS_SOURCE=Object.freeze({map:17,chunk:26,offset:118,opcode:22,operands:[5]});

export function readMiniExitContract(bytes) {
  const n=readReviewedNative(bytes),word=a=>n.read(a,4).readUInt32LE();
  const branch=(a,t)=>{const w=word(a);assert.equal((w>>>25)&7,5);assert.equal((a+8+((w&0xffffff)<<8>>6))>>>0,t);};
  for(const [a,t] of [[0x53894,0x3d0cc],[0x538e0,0x3d0cc],[0x5388c,0x538b4],[0x54244,0x54268],
    [0x54264,0x3b884],[0x5426c,0x3d0cc],[0x5428c,0x4d548],[0x54294,0x540ac],
    [0x54460,0x54234],[0x54380,0x54234],[0x4d718,0x4d728],[0x4d73c,0x50bfc],
    [0x3dde8,0x3d0cc],[0x55038,0x3d240],[0x55028,0x5505c],[0x55094,0x3d0cc],
    [0x3d264,0x3d650],[0x3d284,0x3d298],[0x3d294,0x3d2a0],[0x3d628,0x3b884],
    [0x3d62c,0x3d1e8],[0x3d638,0x3d6a8],[0x3d6b4,0x3ded0],[0x3d6c8,0x3d620],
    [0x3d10c+4,0x620bc],[0x3d140,0x3d0e8]])branch(a,t);
  for(const [a,w] of [[0x54250,0xe3a01001],[0x54268,0xe3a00001],[0x54274,0xe3a00007],
    [0x54288,0xe5c32000],[0x3d268,0xe1c001d8],[0x5502c,0xe3a00001],[0x3d620,0xe3a0006e],
    [0x3d624,0xe3a01001],[0x3d6a8,0xe3a00000]])assert.equal(word(a),w,`ARM @${a.toString(16)}`);
  assert.equal(0x54248+word(0x54298),0x766b0);
  for(const [literal,target] of [[0x5429c,0x8f628],[0x542a0,0x6e6a4],
    [0x542a4,0x8bdad],[0x542a8,0x8bd8d],[0x4d890,0x8bd8d]])assert.equal(word(0x766b0+word(literal)),target);
  const spans=[[0x53860,0xa4],[0x54234,0x78],[0x54314,0x8c],[0x54454,16],[0x3d0cc,0x78],
    [0x4d6d4,0x80],[0x3dd60,0x90],[0x55000,0x9c],[0x3d240,0x60],[0x3d60c,0xc0]];
  return {native_sha256:n.sha256,success_flags:[...n.read(0x6e6a4,7)],
    got:{mini_id:0x8f628,current_map:0x8bdad,map_to_load:0x8bd8d},
    reviewed:spans.map(([address,size])=>({address,size,sha256:sha(n.read(address,size))}))};
}

export function nativeDrawExpiry({armed,image=true,remaining,popup}) {
  assert.equal(typeof armed,'boolean');assert.equal(typeof image,'boolean');
  assert.ok(Number.isSafeInteger(remaining)&&Math.abs(remaining)<=255*60000);
  assert.ok([-1,0,2,3].includes(popup));
  // Paused path loads accumulated elapsed; it does NOT bypass expiry.
  return armed&&image&&remaining<=0?{wait:'gameover',gameover:0,event110:1}:{wait:'minigame',gameover:null,event110:0};
}
export function nativeExitFlags(before,id,outcome,table) {
  assert.ok(Number.isInteger(id)&&id>=0&&id<7);assert.equal(table.length,7);
  assert.ok(['success','failure','return','timeout'].includes(outcome));
  const bits=new Set(before);
  if(outcome==='success')bits.add(table[id]);else if(outcome==='timeout')bits.add(110);
  return [...bits].sort((a,b)=>a-b);
}

// Approved ROP1-B64 (S17-07, commit 23b13c2b4) routes an armed minigame timeout
// through the room's own event11 script instead of opening GameOver0 directly.
// The per-room event11 bytes below are the shipped public/assets/maps.json data,
// verified byte-for-byte against roomofprey1_64bit_v6.apk assets/data.vfs.mp3
// (240 original condition and function chunks) in
// scratch/review-chore3/event11-vfs-proof.json. Opcode semantics are
// src/game/vm.js execute()/evaluateCondition(): function op 54 unlocks a
// persistent ending (emitting profileSave when new), op 18 hands to gameover,
// op 55 sets one event bit, and ops 47/37/2/7 block on fade/dialogue/camera/
// cursor; condition code 6 compares the current cursor type (1 = item-use
// cursor). Branch inputs are the real entry modes (ENTRY[].item: useItemOn
// keeps cursor type 1, inspect leaves 0; both observed unchanged at dispatch in
// scratch/fix/probe-cursor-branch). Only map22/function26 sets an extra event
// bit (101); every other room adds nothing beyond the native bit 110.
const TIMEOUT_EVENT11=Object.freeze({
  // map17 cond11 hex 19 -> func25: fade/text/text/delay/ending0/text/gameover0.
  0:{func:25,extra_flags:[],observation:{wait:'gameover',gameover:0,event110:1},endings:[1,0,0],profile_saves:1},
  // map19 cond11 hex 1d -> func29: same shape as func25.
  1:{func:29,extra_flags:[],observation:{wait:'gameover',gameover:0,event110:1},endings:[1,0,0],profile_saves:1},
  // map20 cond11 hex 1b -> func27: same shape as func25.
  2:{func:27,extra_flags:[],observation:{wait:'gameover',gameover:0,event110:1},endings:[1,0,0],profile_saves:1},
  // map22 cond11 branch ff020301f8010d1a -> cursor==1 ? func13 : func26.
  // ID3 enters via item-use (cursor 1) -> func13 (one textbox, then idle).
  3:{func:13,extra_flags:[],observation:{wait:null,gameover:null,event110:1},endings:[0,0,0],profile_saves:0},
  // ID4 enters via inspect (cursor 0) -> func26
  // (camera/text/delay/sprite/delay/text/acquire-item39/set-bit101, then idle).
  4:{func:26,extra_flags:[101],observation:{wait:null,gameover:null,event110:1},endings:[0,0,0],profile_saves:0},
  // map25 cond11 branch ff020301f8010718 -> cursor==1 ? func7 : func24.
  // ID5/6 enter via inspect (cursor 0) -> func24 (cursor-glide/textbox, idle).
  5:{func:24,extra_flags:[],observation:{wait:null,gameover:null,event110:1},endings:[0,0,0],profile_saves:0},
  6:{func:24,extra_flags:[],observation:{wait:null,gameover:null,event110:1},endings:[0,0,0],profile_saves:0},
});
export function expectedTimeoutFinal(id){
  assert.ok(Number.isInteger(id)&&id>=0&&id<7);
  return plain(TIMEOUT_EVENT11[id]);
}
export function expectedTimeoutFlags(before,id,table){
  const bits=new Set(nativeExitFlags(before,id,'timeout',table));
  for(const bit of TIMEOUT_EVENT11[id].extra_flags)bits.add(bit);
  return [...bits].sort((a,b)=>a-b);
}
export async function loadMiniExitModules(root) {
  const m=await loadRoomModules(root);
  for(const [k,p] of Object.entries({state:'src/platform/classic/state.js',miniView:'src/packs/rop1/presentation/minigames/view.js',mini:'src/packs/rop1/presentation/minigames/index.js',nativeRandom:'src/packs/rop1/domain/native-random.js'}))
    m[k]=await import(pathToFileURL(resolve(root,p)).href);
  // The audited lane modules must come from the same root as the harness;
  // createRop1AuditContext installs these live modules instead of source text.
  m.hostModules=await loadRop1AuditHostModules(root);
  return m;
}

/** Extract the reviewed Pack-1 host surface for evidence hashes. */
export function extractMiniExitHost(source=readRop1HostSources()) {
  return extractHostFunctions(source,HOST_NAMES);
}
const flags=(s,m)=>Array.from({length:256},(_,i)=>i).filter(i=>m.state.getSwitchEvent(s.game,i)===1);
function driveOriginal(s,stop) {
  const trace=[];for(let i=0;i<4000;i++){
    assert.equal(s.error,null);if(stop(s))return trace;
    const v=s.snapshot();trace.push({map:v.mapId,wait:v.wait,chunk:v.funcId,text:v.dialogue?.textId??null});
    stepNpcScene(s);
  }throw new Error('Original entry/trigger did not settle');
}
export function prepareOriginalMini(m,id,{nativeRandom=m.nativeRandom.createPack1NativeRandom(),beforeLoader=false}={}) {
  const e=ENTRY[id];assert.ok(e&&e.id===id);
  const s=new m.core.GameSession({...m.originalContext,clearCount:id===6?1:0,nativeRandom});
  for(const b of e.flags)m.state.setSwitchEvent(s.game,b,1);
  if(e.item!==null)assert.equal(m.state.insertItem(s.game,e.item),true);
  s.enterMap(e.map);const entry=driveOriginal(s,x=>!x.busy);assert.equal(s.mapId,e.map);
  const dispatched=e.item===null?s.inspect(e.event):m.actions.useItemOn(s,s.game.itemSlots.indexOf(e.item),e.event).dispatched;
  assert.equal(dispatched,true);const trigger=driveOriginal(s,x=>beforeLoader
    ? x.wait==='yieldTo'&&x.yieldTo?.op===19 : x.wait==='minigame');
  if(beforeLoader){assert.deepEqual(s.yieldTo,{op:19,id});assert.equal(s.pendingRequest,null);}
  else assert.deepEqual(s.pendingRequest,{type:'minigame',id});
  s.drainEffects();
  return {session:s,evidence:{...e,clear_count:id===6?1:0,entry,trigger,
    original_tail:s.funcQueue.map(q=>({chunk:q.id,pc:q.pc,length:q.instructions.length})),
    tail_checkpoint:beforeLoader?'yieldTo-op19-before-loader-retirement':'minigame-owned-after-loader-initialization',
    scope:'Original C0/conditions/functions unchanged. Explicit room entry, supplied prior event bits/inventory/clear count; not a fresh-game physical route.'}};
}

export function createMiniExitDomFactory(root) {
  const shim=extractDomHarness(readFileSync(resolve(root,'tests/minigames-view.test.js'),'utf8'));
  const makeSupport=new Function(`${shim.source}\nreturn {docState,El,makeDom,walk,byClass};`);
  const shimHash=sha(shim.source.replace(/\r\n/g,'\n'));
  // Compile the exact fixture once per audit, but give every row fresh globals,
  // capture state and listeners. No process-wide source/ESM cache is introduced.
  const create=({rasterSources=new Map(),imageDims=new Map(),preserveImageDraw=false}={})=>{
  const support=makeSupport();
  const old=new Map(['document','window','Image'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
  const dom=support.makeDom({rasterSources,imageDims}),create=dom.document.createElement;
  dom.document.createElement=tag=>{const e=create(tag);if(tag==='canvas'){
    const ctx=e.getContext('2d');ctx.canvas=e;
    // Explicit surface IO doubles: default draw methods do not rasterize.
    // These bytes exercise the handoff API, never prove displayed pixels.
    if(!preserveImageDraw)ctx.getImageData=(x,y,width,height)=>{
      assert.equal(x,0);assert.equal(y,0);assert.equal(width,e.width);assert.equal(height,e.height);
      return ctx.createImageData(width,height);
    };
    const put=ctx.putImageData.bind(ctx);ctx.putImageData=(pixels,x=0,y=0)=>{
      assert.equal(x,0);assert.equal(y,0);assert.equal(pixels.width,e.width);assert.equal(pixels.height,e.height);
      assert.equal(pixels.data.length,e.width*e.height*4);put(pixels);
    };
    for(const name of ['save','restore','beginPath','rect','clip','fillRect','strokeRect',
      'moveTo','lineTo','stroke','fill','arc','translate','scale','fillText','drawImage']){
      if(name!=='drawImage'||!preserveImageDraw)ctx[name]=()=>{};
    }
  }return e;};
  Object.assign(globalThis,{document:dom.document,window:dom.window,Image:dom.FakeImage});
  return {support,dom,shim_sha256:shimHash,restore(){
    for(const [k,d] of old)if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];
  }};};
  return Object.assign(create,{shim_sha256:shimHash});
}
export function createMiniExitDom(root){return createMiniExitDomFactory(root)();}

// Art-ready join of the countdown (708952ba). The real host's minigameAssets() hands
// the view `timerStripReady: mgTimerStripTask`; while that is not undefined,
// paintTimer() draws nothing, hence hands the host no expiry receipt, until the
// family art of the mounted mini has loaded. This fixture never loads mini art, so
// the gate would stay closed forever. By default it therefore models "art became
// ready right after mount": the mount-time paints are still gated exactly like the
// host (no timer, no receipt before ownership is mounted) and the gate is lifted
// to the view's documented standalone no-art path (`timerStripReady` undefined)
// before the FIRST scheduled paint, which is then the first complete frame that
// paints the countdown. It does not claim real art decode or its timing.
// keepTimerArtGate=true leaves the real closed gate for fixtures that load art.
function auditMiniGameAssets(c){
  const mini=c.state.minigame;
  if(c.state.timers.timerRun.minutes>0)c.api.minigameTimerStrip?.();
  return {font:c.state.assets.bitmapFont,frame:()=>c.state.screen.gameFrame,
    groupChildren:name=>{try{return (typeof c.childItems==='function'?c.childItems(name):c.api.childItems?.(name))??[];}catch{return[];}},
    timerStrip:()=>c.api.minigameTimerStrip?.(),
    timerStripReady:mini.mgTimerStripTask,
    sprite:name=>{const def=c.state.assets.sprites?.get?.(name)??null;
      if(!def)throw new Error(`minigame assets: sprite ${name} unavailable`);return def;}};
}

/**
 * Mount the shipped view with this fixture's controlled clock/scheduler.
 * The real minigames lane calls the ESM `mountMiniGame` directly, so the
 * harness seam is the lane entry `c.api.mountMinigame` the frame loop calls.
 */
function mountAuditMiniGame(c,m,env,spec){
  const {id,container,scheduler,now,keepTimerArtGate,events,exitDeliveries,nativeRandom,nativeRgb565Presentation}=spec;
  const session=c.state.session.session,token=c.state.session.request,pack1=session?.gamePack?.id===1;
  c.api.destroyMinigame?.();c.api.closeNativeMenuSilent?.();c.api.pauseTimer?.();
  let miniSession;
  try{miniSession=new m.mini.MiniGameSession({id,slateLimits:c.api.slateLimits?.()});}
  catch(error){c.api.pauseWithBoundary?.(error,token);return undefined;}
  const owner={sessionRef:session,token,miniSession,id,timer:c.state.timers.timerRun,
    mounted:false,presented:false,pending:null,consumed:false,failed:false};
  const audioOwner=c.api.getAudioOwner?.()??c.audioOwner??null;
  if(pack1){
    try{
      if(id===0||id===2)audioOwner?.markRoomTransition?.({nativePack1:true,inherit:true,preserveLive:c.state.options.bgmEnabled===true});
      else if(typeof audioOwner?.markRoomTransition==='function')audioOwner.markRoomTransition({nativePack1:true,key:id===1?'bgm:3':'bgm:2',preserveLive:c.state.options.bgmEnabled===true});
      else audioOwner?.stopBgm?.();
    }catch{/* expected: host audio is best-effort */}
  }
  let view,assets;
  try{
    assets=auditMiniGameAssets(c);
    view=m.miniView.mountMiniGame(container,{session:miniSession,assets,nativeRandom,
      nativeKeyRender:pack1&&[0,2,3,4,5,6].includes(id),nativeDryerInput:pack1&&id===1,
      gesture:pack1&&c.api.pack1Gesture?c.api.pack1Gesture:undefined,
      frame:pack1&&c.api.pack1FrameDelivery?c.api.pack1FrameDelivery:undefined,
      hostInputLive:pack1&&c.api.pack1FrameDelivery&&typeof c.api.pack1InputLive==='function'?()=>c.api.pack1InputLive():undefined,
      nativeRgb565Presentation:nativeRgb565Presentation??pack1,scheduler,now,hudUi:env.hudUi,
      onFrame:()=>{const screen=c.state.screen;
        screen.gameFrame=screen.gameFrame>1000?0:screen.gameFrame+1;
        screen.flashlightPhase=((typeof screen.flashlightPhase==='number'?screen.flashlightPhase:0)+1)&3;},
      onExit:(result,receipt)=>{
        // Observe the actual view delivery before the real host tears down its owner.
        exitDeliveries.push({result,receipt,controller:c.state.minigame.mg?.controller,miniSession:c.state.minigame.mg?.session,
          canvas:c.state.minigame.mg?.view?.currentCanvas?.(),mainFrame:c.state.screen.gameFrame});
        return c.api.onMiniExit?.(result,null,{owner,receipt});
      },
      timerRemainingMs:()=>{owner.timer=c.state.timers.timerRun;
        return c.state.timers.timerRun.minutes>0?c.api.timerRemainingMs?.(true):null;},
      timerExpiryRemainingMs:pack1?()=>{const timer=c.state.timers.timerRun;
        return timer.minutes>0?c.api.timerRemainingMs?.(true):null;}:undefined,
      onTimerPaint:receipt=>c.api.handleMiniTimerPaint?.(owner,receipt),
      onTimerPause:paused=>{
        const mini=c.state.minigame.mg;
        if(!mini||mini.timerPaintOwner!==owner||owner.consumed||owner.failed)return;
        if(paused===true&&pack1&&mini.controller?._nativeAppInactive===true)return;
        mini.miniPaused=paused===true;
        if(paused)c.api.pauseTimer?.();else c.api.resumeTimer?.();
        c.state.chrome.lastPanelSig=null;c.api.syncChrome?.();
      },
      onEffects:fx=>{for(const effect of fx??[])
        if(effect?.type==='sound'&&Number.isInteger(effect.id))c.api.playEffectSound?.(effect.id,token);},
    });
  }catch(error){c.api.pauseWithBoundary?.(error,token);return undefined;}
  // The view keeps this very assets object; lift the art gate only now, after
  // the mount-time paints (see keepTimerArtGate above).
  if(!keepTimerArtGate)assets.timerStripReady=undefined;
  const mg={view,controller:view.controller??null,session:view.session??miniSession,id,miniPaused:true,timerPaintOwner:owner};
  c.state.minigame.mg=mg;owner.mounted=true;
  const destroy=view.destroy.bind(view);let restored=false;
  view.destroy=()=>{if(!restored){restored=true;events.push('restore-room-surface');}return destroy();};
  const panel=c.state.dom.panelMinigame;
  if(panel){
    panel.hidden=false;
    mg.presentation=c.api.presentMini?.({frameWrap:c.state.dom.frameWrap,gameCanvas:c.state.dom.canvas,
      panels:c.state.dom.panels,miniPanel:panel})??null;
    const miniCanvas=view.currentCanvas?.();
    if(miniCanvas&&typeof c.attachRop1Display==='function')c.attachRop1Display(miniCanvas);
    // The view may paint synchronously before returning its handle. Publish the
    // real surface, then consume any buffered expiry from that same paint.
    owner.presented=true;
    if(c.api.consumeMiniTimerPaint?.(owner))return view;
    if(typeof panel.scrollIntoView==='function'){try{panel.scrollIntoView({block:'start'});}catch{/* expected: host scrolling is best-effort */}}
  }
  c.state.chrome.lastPanelSig=null;c.api.syncChrome?.();
  return view;
}

export function createMiniExitHost(host,m,env,id,{gasMs=null,beforeMount=null,nativeRandom=m.nativeRandom.createPack1NativeRandom(),keepTimerArtGate=false,nativeRgb565Presentation=null}={}) {
  const prepared=prepareOriginalMini(m,id,{nativeRandom,beforeLoader:true}),s=prepared.session,events=[],effects=[],entries=[],resolves=[],keySteps=[],exitDeliveries=[],audioCalls=[];
  // The frame-loop loader receipt compares the pendingLoader object it stored
  // against the snapshot's pendingLoader. Snapshots clone that record; keep the
  // live record on the controlled read-only snapshot so the receipt identity
  // stays coherent without stubbing any lane function.
  const snapshotSession=s.snapshot.bind(s);
  s.snapshot=()=>{const snap=snapshotSession();if(s.pendingLoader)snap.pendingLoader=s.pendingLoader;return snap;};
  let time=100000,next=1;const pending=new Map(),noop=()=>{};
  const scheduler={requestFrame:fn=>{const n=next++;pending.set(n,fn);return n;},cancelFrame:n=>pending.delete(n)};
  const container=new env.support.El('div');env.support.docState.capture=null;
  const canvas=env.dom.document.createElement('canvas');canvas.width=240;canvas.height=400;
  const surfaceCopies=[],put=canvas.getContext('2d').putImageData.bind(canvas.getContext('2d'));
  canvas.getContext('2d').putImageData=(pixels,x,y)=>{
    put(pixels,x,y);surfaceCopies.push({width:pixels.width,height:pixels.height,bytes:pixels.data.length});
    events.push('copy-mini-surface');
  };
  let mounted;
  const audioOwner={stopBgm:()=>events.push('stop-mini-bgm'),markRoomTransition:()=>events.push('room-audio-transition'),
    serviceNativeBgm:opts=>{assert.deepEqual(Object.keys(opts),['roomProcess']);assert.equal(typeof opts.roomProcess,'boolean');
      audioCalls.push({call:'serviceNativeBgm',roomProcess:opts.roomProcess});},
    snapshot:()=>({bgmKey:null,ok:true}),
    markNativeRoomReturn:()=>{audioCalls.push({call:'markNativeRoomReturn'});}};
  const c=createRop1AuditContext({...m.actions,
    doc:env.dom.document,win:env.dom.window,
    session:s,maps:s.mapsById,lastSnap:s.snapshot(),request:1,screen:'game',appHidden:false,paused:false,halt:false,
    secondary:null,mg:null,miniLoaderOwner:null,choiceOwner:null,pendingRoomTimerResume:null,pendingNativeMenuOpen:null,
    pendingNativeQuickSave:null,pendingNativeTitleReturn:null,quickSaveState:null,
    timerExpired:false,timerRun:{running:false,remainingMs:0,endsAt:0,minutes:0},Date:{now:()=>time},performance:{now:()=>time},
    // frameLoop reads only GAME_PACK.id (title/splash/gameover pack policy); this
    // audit is the Pack1 native-mini family.
    GAME_PACK:{id:1},
    // Process-level native playtime pause byte/anchor (cb4da001..e309d039). The room
    // Process in gameStep() reads/clears them before key handling; a fresh Pack1 run
    // starts running (not paused) with no checkpoint resume receipt.
    retainedNativePlaytimePaused:false,retainedNativePlaytimeAnchor:0,pendingCheckpointPlaytimeResume:null,
    lastTick:time,lastPlaytimeTick:time,playtimeMs:0,lastMenuTick:0,lastQuickRetry:0,gameTickMs:50,gameFrame:0,
    requestAnimationFrame:noop,gate:{issue:()=>1,isCurrent:t=>t===1},INSPECT:false,
    // This fixture ends its claim at the typed GameOver handoff. It has
    // no terminal presenter/assets/receipt: a later frame must stay held,
    // not accidentally service the old mini or claim a terminal paint.
    ensureGameOverOwner:()=>null,
    dom:{canvas,panelMinigame:container,panels:{},frameWrap:{}},
    renderer:{invalidate:()=>events.push('invalidate-room-render')},
    manifest:m.manifest,bitmapFont:m.bitmapFont,sprites:new Map(),mgTimerStripDecoded:{width:107,height:11},mgTimerStripTask:null,
    attachRop1Display,native565RasterCanvas,audioOwner,
    muted:false,bgmEnabled:true,playingBgmKey:null,bgmPlayOk:false,
    lastPlacedMapId:null,lastPanelSig:null,lastDialogueKey:null,lastMapId:null,pageIndex:0,revealShown:0,pendingScriptBgm:null,
    armedUseSlot:null,armedCombineSlot:null,transferDraft:null,useCursorArmed:false,
    dialogueKeyOf:v=>v.dialogue?`${v.mapId}:${v.dialogue.textId}`:null,
    ports:{paintOwner:{busy:()=>false},placedSprites:{reset:()=>events.push('reset-placed-bank')},portraits:{reset:noop}},
    // BGM owner double: the real owner (createAudioOwner) needs browser audio and is
    // out of this family's scope, exactly like the no-op ensureTrack/playEffectSound.
    // Calls the lanes make on it are recorded in audioCalls, never in `events`
    // (rows compare `events`), and malformed calls fail closed.
    api:{childItems:()=>[],syncChrome:noop,ensureTrack:noop,playEffectSound:noop,closeNativeMenuSilent:noop,
      presentMini:()=>({}),restoreMini:()=>events.push('restore-room-surface'),notify:noop,trackKeyFor:()=>null,
      syncPlacedBank:noop,mapTitleText:()=>null,dialogueLayout:()=>null,reportError:e=>{throw e;},pauseWithBoundary:e=>{throw e;},
      wrapHalt:e=>new Error(e?.message??String(e)),renderGame:()=>{events.push('room-render-request');return Promise.resolve();},
      getAudioOwner:()=>audioOwner,
      nativeMenu:{isOpen:()=>false,isTransferLatched:()=>false,snapshot:()=>({open:false,tab:0,leaf:false,popupOpen:false,choiceRef:false,
        notice:null,noticeKind:null,epoch:0,rev:0})},
      minimapController:{isOpen:()=>false},
      quickSaveOwnsInput:()=>false,frameErrorOwnsGameplay:()=>false,consumeNativeChoicePoint:noop},
  },m.hostModules??null);
  // The frame loop calls c.api.mountMinigame (never a lexical ESM import), so
  // this lane entry is the audit seam for the controlled clock/scheduler.
  c.api.mountMinigame=requestedId=>{
    mounted=mountAuditMiniGame(c,m,env,{id:requestedId,container,scheduler,now:()=>time,keepTimerArtGate,
      events,exitDeliveries,nativeRandom,nativeRgb565Presentation});
    return mounted;
  };
  const originalEffects=c.api.processEffects;c.api.processEffects=(fx,t)=>{effects.push(...plain(fx));return originalEffects(fx,t);};
  const originalEnter=s.enterMap.bind(s);s.enterMap=map=>{entries.push({map,flags_before_entry:flags(s,m)});return originalEnter(map);};
  const originalResolve=s.resolveMinigame.bind(s);s.resolveMinigame=result=>{
    resolves.push({result:plain(result),flags_before:flags(s,m)});
    return originalResolve(result);
  };
  if(gasMs!==null){
    assert.ok(Number.isInteger(gasMs)&&gasMs>=0&&gasMs<=60000);
    // Supply the original 5-minute opcode in isolation. The real VM emits
    // the real host effect, so BOTH clock owners are coherently armed.
    // This is not a claim that map17/F26 was reached in the story.
    s.execute({id:GAS_SOURCE.chunk,pc:0},{opcode:22,offset:GAS_SOURCE.offset,operands:Uint8Array.from(GAS_SOURCE.operands)});
    c.processEffects(s.drainEffects(),1);assert.equal(s.game.timer.running,true);
    assert.equal(c.timerRun.minutes,GAS_SOURCE.operands[0]);time+=GAS_SOURCE.operands[0]*60000-gasMs;
  }
  // Optional instrumentation installs actual app listeners before the view's
  // listeners, in production registration order. It must not mutate mini state.
  if(beforeMount!==null){assert.equal(typeof beforeMount,'function');beforeMount(c);}
  c.gameStep(1);
  assert.equal(s.wait,'loader');assert.deepEqual(s.pendingLoader,{kind:8,reason:'event-minigame',originMapId:s.mapId,miniId:id});
  assert.deepEqual(s.funcQueue,[]);assert.equal(s.pendingRequest,null);assert.equal(s.skipping,false);
  assert.equal(c.mg,null);assert.equal(pending.size,0);assert.equal(c.gameFrame,0);
  assert.equal(c.timerRun.running,false);const heldRemaining=c.timerRun.remainingMs;
  // Consume only the NEXT normal due host frame. No injected mini RAF,
  // direct session tick, didRender, input, or phase1 assignment.
  time+=c.gameTickMs;c.frameLoop(time);
  assert.ok(mounted);assert.equal(s.pendingLoader,null);
  assert.equal(c.gameFrame,1);assert.equal(c.timerRun.running,false);assert.equal(c.timerRun.remainingMs,heldRemaining);
  if(c.mg===null){
    assert.equal(gasMs,0); // A synchronous valid initial paint may already hand off.
    assert.equal(c.mg,null);assert.equal(s.wait,'gameover');assert.equal(s.pendingRequest.id,0);
    assert.equal(resolves.length,1);assert.equal(resolves[0].result.outcome,'timeout');assert.equal(entries.length,0);
    assert.equal(c.timerRun.minutes,0);assert.equal(pending.size,0);assert.equal(mounted.controller.destroyed,true);
    assert.equal(surfaceCopies.length,1);
  }else{
    assert.ok(c.mg);assert.equal(c.mg.id,id);assert.equal(c.mg.view,mounted);
    assert.equal(pending.size,mounted.controller.ready?1:0);assert.equal(c.mg.controller.nowMs,0);
  }
  const walk=(pred)=>env.support.walk(container,pred);
  const click=label=>{const bs=walk(e=>e.tagName==='BUTTON'&&(e.getAttribute('aria-label')===label||e.textContent===label));
    const b=bs.find(x=>!x.disabled);assert.ok(b,`Missing enabled ${id} control ${label}`);b.click();assertNoViewError();};
  const assertNoViewError=()=>{const first=walk(e=>typeof e.textContent==='string'&&e.textContent.startsWith('오류:'))[0];if(first)throw new Error(first.textContent);};
  const keyTarget=container.children[0];
  const keyEvent=(type,key)=>{
    assert.equal(mounted.controller.nativeKeyRender,true,'The actual Pack1 ID0/2/3/4/5/6 host enables native key render');
    // Keep the physical event target for keyup after ACK teardown too.
    // The real view aborts its listeners; a detached target cannot revive it.
    const shadow=keyTarget;assert.ok(shadow);
    const before=plain(mounted.session.snapshot());
    shadow.dispatchEvent({type,key,code:key,repeat:false,bubbles:true,preventDefault:noop,stopPropagation:noop});
    assertNoViewError();const after=plain(mounted.session.snapshot());
    keySteps.push({type,key,before,after});
    assert.deepEqual(after,before,'native press/release must not mutate mini state before its Render');
  };
  const h={ctx:c,session:s,mounted,container,scheduler,events,effects,entries,resolves,surfaceCopies,keySteps,exitDeliveries,audioCalls,entry:prepared.evidence,
    now:()=>time,frame:()=>c.api.frameLoop(time),pending:()=>pending.size,click,walk,
    // Exactly one scheduler callback generation, including a zero-time sample.
    // advance(55) intentionally subdivides; pixel audits must not count that as
    // one native frame. This never injects mini state or invokes session.tick.
    advanceFrame(ms){assert.ok(Number.isInteger(ms)&&ms>=0&&ms<=250);time+=ms;
      const jobs=[...pending.values()];pending.clear();for(const fn of jobs)fn(time);assertNoViewError();},
    pressKey:key=>keyEvent('keydown',key),releaseKey:key=>keyEvent('keyup',key),
    keyFrame(key,ms=0){
      h.pressKey(key);
      // Original KeyReleased clears the latch. Keep the physical key held
      // through the EXISTING scheduled mini Render; release afterwards.
      h.advanceFrame(ms);h.releaseKey(key);
    },
    confirm({nativeMs=0}={}){if(mounted.controller.nativeKeyRender)h.keyFrame('Enter',nativeMs);else{click('확인');if(mounted.controller.nativeDryerInput)h.advanceFrame(0);}},
    processDueFrame(){
      // One existing outer cadence, computed from the host's own anchor.
      // No injected session.tick, extra phase assignment or elapsed padding.
      time=Math.max(time,c.lastTick+c.gameTickMs);c.api.frameLoop(time);assertNoViewError();
    },
    advance(ms,{mini=true}={}){assert.ok(Number.isInteger(ms)&&ms>=0);let left=ms;while(left>0){const dt=Math.min(50,left);time+=dt;
      if(mini){const jobs=[...pending.values()];pending.clear();for(const fn of jobs)fn(time);}left-=dt;}assertNoViewError();},
    flags:()=>flags(s,m),close(){try{c.api.destroyMinigame();assert.equal(pending.size,0);env.support.docState.capture=null;}
      finally{disposeRop1AuditContext(c,m.hostModules??null);}},
  };
  return h;
}

// UI events earn the state. No setDigits/board/counter/heat/popup/result injection.
export function prepareOutcome(h,id,outcome,{holdFinalPreResultPaint=false}={}) {
  h.confirm();assert.equal(h.mounted.session.popup,-1);
  // Result-boundary rows deliberately deliver the final result input before
  // the next scheduled interaction paint. The clock still advances fully.
  const click=(label,last=false)=>{h.click(label);h.advance(50,{mini:!(holdFinalPreResultPaint&&last)});};
  if(outcome==='failure'){
    assert.ok([2,4,5,6].includes(id));h.advance(50,{mini:false});
    const finalMs=h.mounted.controller.nativeKeyRender?h.ctx.gameTickMs:0;
    return {finish:()=>h.confirm({nativeMs:finalMs}),final_ms:finalMs};
  }
  if(outcome==='return'){
    assert.equal(id,3);
    const finalMs=h.mounted.controller.nativeKeyRender?h.ctx.gameTickMs:0;
    return {finish:()=>{h.click('취소');if(finalMs>0)h.advance(finalMs);},final_ms:finalMs};
  }
  assert.equal(outcome,'success');assert.notEqual(id,3);
  if(id===0){
    // Native wall cells queue ONE raw touch until the next scheduled Render
    // (19dc76c4), exactly like the lock/puzzle plans above: a held-back frame
    // would leave a pending point and the next click would be refused. Every
    // hit therefore ends in its own Render and the final hit is followed by
    // the Render that earns popup 2, i.e. final_ms is one host tick.
    for(let cell=0;cell<6;cell++)for(let hit=0;hit<(cell===5?14:15);hit++)click(`벽 ${cell+1}: ${hit}/15`);
    const finalMs=h.mounted.controller.nativeKeyRender?h.ctx.gameTickMs:0;
    return {finish:()=>{h.click('벽 6: 14/15');if(finalMs>0)h.advance(finalMs);},final_ms:finalMs};
  }
  if(id===1){
    h.advance(50); // establish the controller's first monotonic sample
    const press=index=>{const b=h.walk(e=>e.getAttribute?.('aria-label')===`김 ${index+1}`)[0];assert.ok(b);
      const col=index%2,row=(index/2)|0,x=60+col*60+30,y=127+row*48+24;
      b.dispatchEvent({type:'pointerdown',pointerId:7,bubbles:true,clientX:x,clientY:y,rop1GuestPoint:{x,y}});};
    for(const index of [0,1,2]){press(index);h.advance(4000);
      h.container.children[0].dispatchEvent({type:'pointerup',pointerId:7,bubbles:true});}
    press(5);h.advance(1450);assert.equal(h.mounted.session.popup,-1);
    return {finish:()=>{
      h.advance(50); // the 1500ms paint records the final stage byte
      assert.equal(h.mounted.session.popup,-1);
      h.advance(50); // following native Process observes the painted stages
    },final_ms:100};
  }
  if(id===2){for(const [i,cell] of PUZZLE_SOLUTION.entries())click(`블럭 ${cell+1}`,i===PUZZLE_SOLUTION.length-1);}
  else if(h.mounted.controller.nativeKeyRender){
    for(let digit=0;digit<3;digit++){
      h.keyFrame(digit===0?'ArrowLeft':'ArrowRight',h.ctx.gameTickMs);
      for(let n=0;n<LOCK_INPUTS[id][digit];n++)h.keyFrame('ArrowUp',h.ctx.gameTickMs);
    }
  }else for(let digit=0;digit<3;digit++){
    click(`자릿수 ${digit+1}`);for(let n=0;n<LOCK_INPUTS[id][digit];n++)click(`자릿수 ${digit+1} 올리기`,digit===2&&n===LOCK_INPUTS[id][digit]-1);
  }
  const finalMs=h.mounted.controller.nativeKeyRender?h.ctx.gameTickMs:0;
  return {finish:()=>h.confirm({nativeMs:finalMs}),final_ms:finalMs};
}

function observation(h,m) {const s=h.session.snapshot();return {wait:s.wait,gameover:s.wait==='gameover'?s.pendingRequest.id:null,
  event110:m.state.getSwitchEvent(h.session.game,110)};}
function settleReturn(h) {
  const held=h.session.snapshot();
  assert.equal(held.wait,'loader');assert.deepEqual(held.pendingLoader,
    {kind:7,reason:'minigame-exit',originMapId:h.entry.map,targetMapId:h.entry.map});
  assert.equal(h.entries.length,0,'ACK cannot execute origin C0');
  h.processDueFrame();
  assert.equal(h.entries.length,1,'Only next due outer host Process reloads origin');
  assert.equal(h.entries[0].map,h.entry.map);
  const trace=[];for(let i=0;i<4000;i++){
    const s=h.session,v=s.snapshot();if(!s.busy){h.ctx.gameStep(1);return trace;}
    trace.push({map:v.mapId,wait:v.wait,chunk:v.funcId,text:v.dialogue?.textId??null});
    if(v.wait==='dialogue')s.advanceDialogue();else if(v.wait==='popup')s.dismissPopup();else if(v.wait==='select')s.respondSelect(0);else s.didRender();
    h.ctx.gameStep(1);
  }throw new Error('Return entry did not settle');
}
function timeoutSummary(h,m) {
  // Facts the B64/event11 handoff must show immediately after expiry and
  // after the room script settles. Native direct GameOver0 is kept separately
  // as native_contract; it is not the product expectation.
  const effects=plain(h.effects);
  return {event110:m.state.getSwitchEvent(h.session.game,110),
    timer:plain(h.session.game.timer),
    minigame_results:effects.filter(e=>e.type==='minigameResult'&&e.outcome==='timeout').length,
    timer_expiries:effects.filter(e=>e.type==='timerExpiry').length,
    direct_minigame_timeout:effects.filter(e=>e.type==='gameover'&&e.via==='minigameTimeout').length,
    resolutions:h.resolves.length,origin_entries:h.entries.length,
    destroyed:h.mounted.controller.destroyed,callbacks:h.pending(),surface_copies:h.surfaceCopies.length};
}
function expectedTimeoutSummary() {
  return {event110:1,timer:{minutes:0,running:false},minigame_results:1,timer_expiries:1,
    direct_minigame_timeout:0,resolutions:1,origin_entries:0,destroyed:true,callbacks:0,surface_copies:1};
}
function timeoutEvidence(h,m) {
  return {summary:timeoutSummary(h,m),observation:observation(h,m),
    endings:[...h.session.profile.endings],
    profile_saves:plain(h.effects).filter(e=>e.type==='profileSave').length,
    flags:flags(h.session,m)};
}
function settleTimeoutHandoff(h) {
  // Approved ROP1-B64 (S17-07): the armed room's event11 runs after mini
  // expiry. Drive that real script with ordinary Process/Render samples,
  // exactly like settleReturn; nothing writes session/timer/ending state.
  const trace=[];
  for(let i=0;i<4000;i++){
    const s=h.session,v=s.snapshot();
    assert.equal(v.error,null);
    if((v.wait==='gameover'&&v.pendingRequest?.type==='gameover')||!s.busy){h.ctx.gameStep(1);return trace;}
    trace.push({map:v.mapId,wait:v.wait,chunk:v.funcId,text:v.dialogue?.textId??null});
    if(v.wait==='dialogue')s.advanceDialogue();
    else if(v.wait==='popup')s.dismissPopup();
    else if(v.wait==='select')s.respondSelect(0);
    else s.didRender();
    h.ctx.gameStep(1);
  }
  throw new Error('B64 timeout event11 did not settle');
}
function exitBoundary(h,phaseBeforeAck) {
  const snap=h.session.snapshot();
  assert.equal(h.ctx.mg,null);assert.equal(h.resolves.length,1);assert.equal(h.entries.length,0);
  assert.equal(snap.wait,'loader');assert.equal(snap.pendingRequest,null);assert.equal(snap.pendingMapId,null);
  assert.deepEqual(snap.pendingLoader,{kind:7,reason:'minigame-exit',originMapId:h.entry.map,targetMapId:h.entry.map});
  assert.equal(h.pending(),0);assert.equal(h.mounted.controller.destroyed,true);
  assert.deepEqual(h.surfaceCopies,[{width:240,height:400,bytes:240*400*4}]);
  const surfaceEvents=h.events.filter(e=>['invalidate-room-render','copy-mini-surface','restore-room-surface'].includes(e));
  assert.deepEqual(surfaceEvents,['invalidate-room-render','copy-mini-surface','restore-room-surface']);
  const roomRenderRequests=h.events.filter(e=>e==='room-render-request').length;
  assert.equal(roomRenderRequests,0,'ACK must retain the mini surface without requesting a room paint');
  assert.equal(h.exitDeliveries.length,1,'one actual view exit delivery owns this ACK');
  const delivery=h.exitDeliveries[0],receipt=delivery.receipt;
  assert.equal(delivery.controller,h.mounted.controller);assert.equal(delivery.miniSession,h.mounted.session);
  let exitReceipt=null;
  if(receipt!=null){
    assert.equal(receipt.kind,'native-key-render-exit');
    assert.ok(h.mounted.controller.nativeKeyRender||h.mounted.controller.nativeDryerInput);
    assert.equal(receipt.controller,delivery.controller);assert.equal(receipt.session,delivery.miniSession);
    assert.equal(receipt.canvas,delivery.canvas);
    assert.ok(['scheduled-render','semantic-action'].includes(receipt.boundary));
    exitReceipt={kind:receipt.kind,boundary:receipt.boundary,controller_bound:true,session_bound:true,canvas_bound:true};
  }
  // Native keyboard exits advance at the scheduled Render. A semantic
  // pointer/API exit (including native-enabled ID3) does not run onFrame.
  const scheduledRenderAck=exitReceipt?.boundary==='scheduled-render';
  const expectedPhase=scheduledRenderAck
    ? phaseBeforeAck>1000?0:phaseBeforeAck+1 : phaseBeforeAck;
  assert.equal(h.ctx.gameFrame,expectedPhase,'mini ACK does not run initTextBox or reset MainFrame');
  assert.equal(delivery.mainFrame,expectedPhase,'the same phase reaches the actual exit callback');
  return {wait:snap.wait,pending_loader:plain(snap.pendingLoader),origin_entries:h.entries.length,
    main_frame:h.ctx.gameFrame,phase_before_ack:phaseBeforeAck,remaining_callbacks:h.pending(),surface_copies:plain(h.surfaceCopies),surface_events:surfaceEvents,
    native_key_render:h.mounted.controller.nativeKeyRender,exit_receipt:exitReceipt,scheduled_render_ack:scheduledRenderAck,key_steps:plain(h.keySteps),
    room_render_requests:roomRenderRequests};
}
export async function replayMiniExits(root,host,m,contract) {
  const env=createMiniExitDom(root),regular=[],boundaries=[],calibration=[],instructions=[];let h;
  const combos=ENTRY.flatMap(e=>e.id===3?[[e.id,'return']]:[[e.id,'success'],...([2,4,5,6].includes(e.id)?[[e.id,'failure']]:[])]);
  try {
    for(const [id,outcome] of combos)for(const armed of [false,true]) {
      h=createMiniExitHost(host,m,env,id,{gasMs:armed?60000:null});
      await new Promise(resolve=>setImmediate(resolve)); // Native painter loads once per mounted view.
      const initial=h.now(),plan=prepareOutcome(h,id,outcome);
      if(!armed)calibration.push({id,outcome,prefix_ms:h.now()-initial,final_ms:plan.final_ms});
      let phaseBeforeAck=h.ctx.gameFrame;
      plan.finish();const mini=h.mounted.session;
      const beforeHold=h.ctx.timerRemainingMs();assert.equal(h.ctx.timerRun.running,false);if(outcome!=='return'){
        assert.equal(mini.popup,outcome==='success'?2:3);h.advance(2000);assert.equal(h.ctx.timerRemainingMs(),beforeHold);
        phaseBeforeAck=h.ctx.gameFrame;h.confirm();
      }
      const ack=exitBoundary(h,phaseBeforeAck);
      const expected=nativeExitFlags(h.resolves[0].flags_before,id,outcome,contract.success_flags);
      const flagsAtAck=h.flags();assert.deepEqual(flagsAtAck,expected);
      const returnTrace=settleReturn(h),oldController=h.mounted.controller;
      const actual=h.entries[0].flags_before_entry;
      assert.equal(h.entries[0].map,ENTRY[id].map);assert.equal(h.session.wait,null);
      assert.equal(h.ctx.timerRun.running,armed);assert.equal(h.ctx.timerRemainingMs(),beforeHold);
      const effects=plain(h.effects),writes=effects.filter(e=>e.type==='minigameResult');
      assert.equal(writes.length,1);assert.equal(effects.filter(e=>e.type==='mapEnter').length,h.entries.length);
      assert.throws(()=>oldController.confirm(),/destroyed/);h.ctx.onMiniExit({id,outcome});assert.equal(h.resolves.length,1);
      regular.push({id,outcome,armed,entry:h.entry,expected_flags_before_reentry:expected,actual_flags_before_reentry:actual,
        equal:same(expected,actual),ack_boundary:ack,flags_at_ack:flagsAtAck,return_trace:returnTrace,final_flags:h.flags(),inventory:[...h.session.game.itemSlots],
        final_timer:plain(h.ctx.timerRun),final_vm_timer:plain(h.session.game.timer),result:plain(mini.peekResult()),result_consumed:mini.takeResult()===null,
        origin_reload:h.entries[0].map,subsequent_map_entries:h.entries.slice(1).map(e=>e.map),final_map:h.session.mapId,
        resolver_calls:h.resolves.length,controller_destroyed:oldController.destroyed,
        remaining_callbacks:h.pending(),surface_restored:h.events.filter(x=>x==='restore-room-surface').length,effects});
      h.close();h=null;
    }
    for(const id of ENTRY.map(x=>x.id)){
      h=createMiniExitHost(host,m,env,id,{gasMs:1});await new Promise(resolve=>setImmediate(resolve));
      h.confirm();h.advance(1,{mini:false});h.frame();
      assert.equal(h.session.wait,'minigame');assert.equal(h.resolves.length,0);
      h.advanceFrame(0); // Actual mini paint, after the clock-only host poll.
      // Native direct GameOver0 remains separate evidence; the product path
      // is the approved B64 room event11 handoff below.
      const nativeContract=nativeDrawExpiry({armed:true,remaining:0,popup:-1});
      assert.deepEqual(nativeContract,{wait:'gameover',gameover:0,event110:1});
      const expectedSummary=expectedTimeoutSummary();
      const expiry=timeoutEvidence(h,m);
      assert.deepEqual(expiry.summary,expectedSummary,'B64 event11 expiry, not direct GameOver0');
      assert.equal(expiry.summary.direct_minigame_timeout,0);
      const handoffTrace=settleTimeoutHandoff(h),final=timeoutEvidence(h,m);
      assert.deepEqual(final.summary,expectedSummary,'B64 event11 settled handoff');
      const scripted=expectedTimeoutFinal(id);
      const expectedFlags=nativeExitFlags(h.resolves[0].flags_before,id,'timeout',contract.success_flags);
      const exactFlags=expectedTimeoutFlags(h.resolves[0].flags_before,id,contract.success_flags);
      assert.deepEqual(final.flags,exactFlags,'B64 event11 exact final flags: pre-timeout bits + 110 + scripted extras only');
      assert.ok(!final.flags.includes(contract.success_flags[id]),'timeout never awards the mini success bit');
      assert.deepEqual(final.observation,scripted.observation,'B64 event11 exact final endpoint');
      assert.deepEqual(final.endings,scripted.endings,'B64 event11 exact endings');
      assert.equal(final.profile_saves,scripted.profile_saves,'B64 event11 exact profile saves');
      const finalExact=same(final.flags,exactFlags)&&same(final.observation,scripted.observation)
        &&same(final.endings,scripted.endings)&&final.profile_saves===scripted.profile_saves;
      regular.push({id,outcome:'timeout',armed:true,entry:h.entry,native_contract:nativeContract,
        expiry,final,handoff_trace:handoffTrace,equal:same(expiry.summary,expectedSummary)&&same(final.summary,expectedSummary)&&finalExact,
        expected_flags:expectedFlags,flags_before:h.resolves[0].flags_before,actual_flags:final.flags,vm_timer:plain(h.session.game.timer),
        result:plain(h.mounted.session.peekResult()),reentries:h.entries.length,resolver_calls:h.resolves.length,
        controller_destroyed:h.mounted.controller.destroyed,remaining_callbacks:h.pending(),timer:plain(h.ctx.timerRun),
        surface_copies:plain(h.surfaceCopies),surface_events:[...h.events]});
      assert.equal(h.entries.length,0);assert.equal(h.resolves.length,1);h.close();h=null;
    }
    for(const cal of calibration.filter(x=>x.outcome!=='return'))for(const remaining of [1,0,-1]){
      const {id,outcome}=cal;
      // Calibrated UI plan preserves its times; only the initial folded gas
      // elapsed is supplied. At the final result paint, the gas is +/-1 ms.
      const initialGas=cal.prefix_ms+cal.final_ms+remaining;
      assert.ok(initialGas>0,'Boundary case must start with an armed positive timer');
      h=createMiniExitHost(host,m,env,id,{gasMs:initialGas});
      await new Promise(resolve=>setImmediate(resolve));
      const plan=prepareOutcome(h,id,outcome,{holdFinalPreResultPaint:true});
      assert.equal(h.ctx.timerRun.running,true,'Not an already-expired instruction fixture');
      plan.finish();assert.equal(h.mounted.session.popup,outcome==='success'?2:3);
      h.frame();const actual=observation(h,m),nativeContract=nativeDrawExpiry({armed:true,remaining,popup:h.mounted.session.popup});
      const expired=h.resolves.length===1&&h.resolves[0].result.outcome==='timeout';
      let timeout=null,expectedSummary=null,scripted=null,exactFlags=null;
      if(expired){
        expectedSummary=expectedTimeoutSummary();timeout={expiry:timeoutEvidence(h,m)};
        assert.deepEqual(timeout.expiry.summary,expectedSummary,'B64 event11 result-boundary expiry');
        timeout.handoff_trace=settleTimeoutHandoff(h);timeout.final=timeoutEvidence(h,m);
        assert.deepEqual(timeout.final.summary,expectedSummary,'B64 event11 result-boundary handoff');
        scripted=expectedTimeoutFinal(id);
        exactFlags=expectedTimeoutFlags(h.resolves[0].flags_before,id,contract.success_flags);
        assert.deepEqual(timeout.final.flags,exactFlags,'B64 event11 result-boundary exact final flags');
        assert.deepEqual(timeout.final.observation,scripted.observation,'B64 event11 result-boundary exact endpoint');
        assert.deepEqual(timeout.final.endings,scripted.endings,'B64 event11 result-boundary exact endings');
        assert.equal(timeout.final.profile_saves,scripted.profile_saves,'B64 event11 result-boundary exact saves');
      }
      const atResult={timer:plain(h.ctx.timerRun),mini_popup:h.mounted.session.popup,native_contract:nativeContract,
        actual,expired,equal:expired?same(timeout.expiry.summary,expectedSummary)&&same(timeout.final.summary,expectedSummary)
          &&same(timeout.final.flags,exactFlags)&&same(timeout.final.observation,scripted.observation)
          &&same(timeout.final.endings,scripted.endings)&&timeout.final.profile_saves===scripted.profile_saves
          :same(nativeContract,actual)};
      h.advance(2000);h.frame();const afterWait=observation(h,m);
      let resultAckRejected=false,resultAckAttempted=false,phaseBeforeAck=h.ctx.gameFrame;
      if(expired){
        // The actual result timer paint expires through room event11 before a
        // result ACK. No live mini owner remains, including for maps whose
        // event11 script settles to idle instead of GameOver0.
        assert.deepEqual(afterWait,timeout.final.observation);
        assert.equal(h.ctx.mg,null);
        assert.equal(h.resolves.length,1);assert.equal(h.resolves[0].result.outcome,'timeout');
        assert.equal(h.entries.length,0);assert.equal(h.pending(),0);
        assert.equal(h.mounted.controller.destroyed,true);
        const stopped=h.session.serialize(),phase=h.ctx.gameFrame,effectCount=h.effects.length;
        // Every expired row exercises the stale result ACK against the real
        // destroyed view, on gameover and settled-idle paths alike. The
        // rejection verdict is derived from that observed attempt.
        try{
          h.click('확인');
        }catch(error){
          assert.match(error.message,/Missing enabled .* control 확인/);
          resultAckRejected=true;
        }
        resultAckAttempted=true;
        assert.equal(resultAckRejected,true,'destroyed result UI rejects the stale ACK');
        assert.equal(h.pending(),0);assert.equal(h.mounted.controller.destroyed,true);
        assert.deepEqual(h.session.serialize(),stopped);assert.equal(h.ctx.gameFrame,phase);
        assert.equal(h.effects.length,effectCount);assert.equal(h.resolves.length,1);
      }else{
        // Positive remaining gas still requires the actual mounted UI ACK.
        assert.equal(actual.wait,'minigame');h.confirm();
      }
      const afterAck=observation(h,m);
      const row={id,outcome,remaining_at_result:remaining,initial_gas_ms:initialGas,at_result:atResult,timeout,
        after_wait:afterWait,after_ack:afterAck,
        result_ack_attempted:resultAckAttempted,result_ack_rejected:resultAckRejected,resolved:plain(h.resolves),reentries:plain(h.entries),flags_after_ack:h.flags(),
        controller_destroyed:h.mounted.controller.destroyed,remaining_callbacks:h.pending(),
        surface_copies:plain(h.surfaceCopies),surface_events:[...h.events]};
      if(!resultAckRejected){row.ack_boundary=exitBoundary(h,phaseBeforeAck);settleReturn(h);}
      row.final_timer=plain(h.ctx.timerRun);row.final_flags=h.flags();
      boundaries.push(row);h.close();h=null;
    }
    for(const id of ENTRY.map(e=>e.id))for(const remaining of [1,0]){
      h=createMiniExitHost(host,m,env,id,{gasMs:remaining});await new Promise(resolve=>setImmediate(resolve));
      h.advanceFrame(0);
      const actual=observation(h,m),nativeContract=nativeDrawExpiry({armed:true,remaining,popup:0});
      const expired=h.resolves.length===1&&h.resolves[0].result.outcome==='timeout';
      let timeout=null,expectedSummary=null,scripted=null,exactFlags=null;
      if(expired){
        expectedSummary=expectedTimeoutSummary();timeout={expiry:timeoutEvidence(h,m)};
        assert.deepEqual(timeout.expiry.summary,expectedSummary,'B64 event11 instruction-boundary expiry');
        timeout.handoff_trace=settleTimeoutHandoff(h);
      }
      h.frame();h.advance(2000);h.frame();
      if(expired){
        timeout.final=timeoutEvidence(h,m);
        assert.deepEqual(timeout.final.summary,expectedSummary,'B64 event11 instruction-boundary handoff');
        scripted=expectedTimeoutFinal(id);
        exactFlags=expectedTimeoutFlags(h.resolves[0].flags_before,id,contract.success_flags);
        assert.deepEqual(timeout.final.flags,exactFlags,'B64 event11 instruction-boundary exact final flags');
        assert.deepEqual(timeout.final.observation,scripted.observation,'B64 event11 instruction-boundary exact endpoint');
        assert.deepEqual(timeout.final.endings,scripted.endings,'B64 event11 instruction-boundary exact endings');
        assert.equal(timeout.final.profile_saves,scripted.profile_saves,'B64 event11 instruction-boundary exact saves');
      }
      const equal=expired?same(timeout.expiry.summary,expectedSummary)&&same(timeout.final.summary,expectedSummary)
        &&same(timeout.final.flags,exactFlags)&&same(timeout.final.observation,scripted.observation)
        &&same(timeout.final.endings,scripted.endings)&&timeout.final.profile_saves===scripted.profile_saves
        :same(nativeContract,actual);
      instructions.push({id,remaining,native_contract:nativeContract,actual,expired,equal,timeout,
        timer:plain(h.ctx.timerRun),vm_timer:plain(h.session.game.timer),resolved:plain(h.resolves),reentries:plain(h.entries),
        controller_destroyed:h.mounted.controller.destroyed,remaining_callbacks:h.pending(),
        surface_copies:plain(h.surfaceCopies),surface_events:[...h.events]});h.close();h=null;
    }
  }finally{if(h)h.close();env.restore();}
  return {regular,boundaries,instructions,calibration,dom_shim_lf_sha256:env.shim_sha256};
}

export function replayExitWriter(m,table) {
  const rows=[];
  for(let id=0;id<7;id++)for(const outcome of ['success','failure','return','timeout'])for(const prior of [0,1]){
    const {session:s}=prepareOriginalMini(m,id);
    m.state.setSwitchEvent(s.game,table[id],prior);m.state.setSwitchEvent(s.game,238,1);
    const before=flags(s,m),expected=nativeExitFlags(before,id,outcome,table),entries=[];
    const enter=s.enterMap.bind(s);s.enterMap=map=>{entries.push({map,flags:flags(s,m)});return enter(map);};
    s.resolveMinigame({id,outcome,successFlag:237,originMap:999});
    const ack=s.snapshot();assert.equal(entries.length,0);
    if(outcome!=='timeout'){
      assert.equal(ack.wait,'loader');assert.equal(ack.pendingMapId,null);assert.equal(ack.pendingRequest,null);
      assert.deepEqual(ack.pendingLoader,{kind:7,reason:'minigame-exit',originMapId:ENTRY[id].map,targetMapId:ENTRY[id].map});
      assert.deepEqual(flags(s,m),expected);
      s.tick();
    }
    const actual=outcome==='timeout'?flags(s,m):entries[0].flags;
    rows.push({id,outcome,prior,expected,actual,equal:same(expected,actual),
      origin_reload:entries[0]?.map??null,ack_wait:ack.wait,ack_pending_loader:ack.pendingLoader,
      ack_origin_entries:0,synthetic_completion:true});
    assert.equal(entries.length,outcome==='timeout'?0:1);
    if(outcome!=='timeout')assert.equal(entries[0].map,ENTRY[id].map);
  }
  return rows;
}

function fingerprint(root){return JSON.parse(execFileSync(process.execPath,[resolve(HERE,'source-fingerprint.mjs'),'--root',root,'--pack','1'],
  {encoding:'utf8',windowsHide:true,maxBuffer:64*1024*1024}));}
export async function runMiniExitAudit(root,{measureSource=true}={}) {
  root=resolve(root);if(ROOTS.has(root))throw new Error('Use a fresh process for the same root; ESM cache');ROOTS.add(root);
  const start=performance.now(),names=['rop1-mini-exit-fast-audit.mjs','rop1-minigame-fast-audit.mjs','rop1-input-fast-audit.mjs',
    'rop1-audio-fast-audit.mjs','rop1-room-effects-fast-audit.mjs','rop1-vm-boundaries-fast-audit.mjs','rop1-npc-fast-audit.mjs',
    'rop1-dialogue-choice-fast-audit.mjs','rop1-cursor-fast-audit.mjs','rop1-checkpoint-fast-audit.mjs','source-fingerprint.mjs'];
  const hashes=names.map(n=>sha(readFileSync(resolve(HERE,n)))),before=measureSource?fingerprint(root):null;
  const native=readMiniExitContract(readFileSync(resolve(root,'.analysis/rop4/native/libroomofprey1.arm32'))),m=await loadMiniExitModules(root);
  const host=extractMiniExitHost(readRop1HostSources(root)),corpus=readVmCorpus(root,m);
  const sites=corpus.sites.filter(s=>s.opcode===19).sort((a,b)=>a.operands[0]-b.operands[0]);
  assert.deepEqual(sites,ENTRY.map(e=>({map:e.map,chunk:e.chunk,offset:e.offset,opcode:19,operands:[e.id]})));
  const timerSites=corpus.sites.filter(s=>s.opcode===22);
  assert.deepEqual(timerSites.find(s=>s.map===17&&s.chunk===26),GAS_SOURCE);
  const playback=await replayMiniExits(root,host,m,native),writer=replayExitWriter(m,native.success_flags),after=measureSource?fingerprint(root):null;
  const unchanged=names.every((n,i)=>sha(readFileSync(resolve(HERE,n)))===hashes[i]);
  const sealed=Boolean(before&&after&&before.fingerprint===after.fingerprint&&unchanged);
  const boundaryDifferences=playback.boundaries.filter(r=>!r.at_result.equal).length+playback.instructions.filter(r=>!r.equal).length;
  const differences=boundaryDifferences+playback.regular.filter(r=>!r.equal).length+writer.filter(r=>!r.equal).length;
  return {schema_version:1,pack:1,audit_kind:'original-mini-entry-earned-results-host-vm-exit-and-expiry',
    status:sealed?(differences?'DIFFERENCES_FOUND':'CHECKED_DOMAINS_MATCH'):'INCOMPLETE',full_pack_parity:'NOT_PROVEN',
    source_before:before,source_after:after,tools_unchanged:unchanged,tool_sha256:Object.fromEntries(names.map((n,i)=>[n,hashes[i]])),
    native,host_function_lf_sha256:host.hashes_lf,census:{maps:corpus.maps,raw_map_digest:corpus.raw_map_digest,mini_sites:sites,timer_sites:timerSites,supplied_gas_source:GAS_SOURCE},
    summary:{writer_rows:writer.length,writer_differences:writer.filter(r=>!r.equal).length,
      regular_rows:playback.regular.length,regular_differences:playback.regular.filter(r=>!r.equal).length,
      result_boundary_rows:playback.boundaries.length,result_boundary_differences:playback.boundaries.filter(r=>!r.at_result.equal).length,
      instruction_boundary_rows:playback.instructions.length,instruction_boundary_differences:playback.instructions.filter(r=>!r.equal).length},
    // Keep each currently measured boundary qualified; the historical
    // result-popup failure is not re-labelled as a current product defect.
    causes:[...(playback.boundaries.some(r=>!r.at_result.equal)?['P1-MINI-EXPIRED-RESULT-DROPS-TIMEOUT']:[]),
      ...(playback.instructions.some(r=>!r.equal)?['P1-MINI-EXPIRED-INSTRUCTION-MOUNT-NO-TIMEOUT']:[])],writer,...playback,
    not_checked:['No native CPU/browser/phone, final pixels/audio, device event-loop order or minimum visible duration execution',
      'Original C0 and triggers unchanged, but starting maps/event bits/items/route count and initial gas remaining are supplied; no whole-story reachability claim',
      'Original map17/F26 timer5 opcode is supplied in isolation through actual VM and host, not reached by a complete story path; both clock owners are armed',
      'Mounted outcomes are earned by real view controls/clock except host timeout; slate never synthesizes success/failure in mounted rows',
      'Separate 56-row writer contract supplies outcomes and existing bits, including unreachable slate success; it proves neither UI reachability nor successful slate play',
      'DOM/canvas/layout/audio and room painting/acknowledgement are controlled doubles; mini art intentionally absent',
      'Completed native timer-strip draws use real view code, but canvas readback/writeback bytes are controlled doubles, not actual pixel proof',
      'Timeout rows follow the approved ROP1-B64 room event11 script through ordinary Process/Render samples (map17 reaches typed GameOver0 handoff; other maps settle to their own event11 handoff); terminal presenter/assets/paint are unsupported by this fixture',
      'Result-before-host-expiry is an explicit ordering; native conditional expiry is proved by code, not a native timed playthrough',
      'Original opcode19 is at the tail in all seven sites; no shipped post-mini instruction exists to prove a tail-discard bug',
      'Complete minigame render/motion/steam decay/input interleavings, terminal animation and Packs1/2/3/4 exhaustive audit remain incomplete'],
    duration_ms:Math.round(performance.now()-start)};
}
async function main(){let root=process.cwd(),output;const seen=new Set(),args=process.argv.slice(2);for(let i=0;i<args.length;i++){
  const key=args[i];if(!['--root','--output'].includes(key)||seen.has(key)||!args[i+1]||args[i+1].startsWith('--'))throw new Error('Usage: --root PATH --output NEW.json');
  seen.add(key);const value=args[++i];if(key==='--root')root=value;else output=value;}
  if(output&&existsSync(output))throw new Error('Refusing to overwrite existing evidence');const r=await runMiniExitAudit(root);
  if(output)writeFileSync(output,JSON.stringify(r,null,2)+'\n',{flag:'wx'});
  console.log(JSON.stringify(output?{output,status:r.status,summary:r.summary,duration_ms:r.duration_ms}:r,null,2));
  process.exitCode=r.status==='CHECKED_DOMAINS_MATCH'?0:r.status==='DIFFERENCES_FOUND'?1:2;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))main().catch(e=>{console.error(e.stack);process.exitCode=2;});
