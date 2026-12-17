#!/usr/bin/env node

// Bounded original-clock/actual-host audit. No browser, external ranking, or game edits.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
import { parse } from 'espree';
import { readReviewedNative } from './rop1-minigame-fast-audit.mjs';
import {
  createRop1AuditContext, extractHostFunctions, loadRop1AuditHostModules, readRop1HostSources,
} from './rop1-audio-fast-audit.mjs';
import { loadRoomModules } from './rop1-room-effects-fast-audit.mjs';
import { armDirectReferences } from './rop1-room-visibility-fast-audit.mjs';
import { readVmCorpus, executeOne } from './rop1-vm-boundaries-fast-audit.mjs';
import { stepNpcScene } from './rop1-npc-fast-audit.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), ROOTS = new Set();
const sha = b => createHash('sha256').update(b).digest('hex');
const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export const HOST_NAMES = Object.freeze(['startTimer', 'stopTimer', 'pauseTimer', 'resumeTimer', 'shouldResumeTimer',
  'timerRemainingMs', 'timerStatusText', 'onAppHidden', 'onAppVisible', 'nextTickAnchor', 'frameLoop', 'tickTimer',
  'shouldPauseTimerOnConfirm', 'isNewCycleGameoverResolve', 'handleGameoverResolveClock', 'processEffects', 'notify',
  // The Show/Hide lifecycle block now anchors the retained playtime at the touch clock
  // (cb4da001..e309d039); real function, which falls back to the controlled Date.now.
  'gameTouchClock',
  // frameLoop's first owner gate (Quit->title loader5 cadence): real, inert while no title return is pending.
  'nativeTitleReturnOwnsInput', 'processNativeTitleReturn',
  // Pack1 room-timer expiry is consumed after the scheduled Render that drew remaining 0 (5838afa0).
  'finishNativeRoomTimerPaint',
  // Approved ROP1-B108/B121: app hide/show gas timer pause and resume helpers (c67d558b7, 9cc3f345b)
  'pauseTimerForAppHide', 'resumeTimerAfterAppShow']);

export function readClockContract(bytes) {
  const native = readReviewedNative(bytes), word = a => native.read(a, 4).readUInt32LE();
  const branch = (a, target) => { const w = word(a); assert.equal((w >>> 25) & 7, 5); assert.equal(a + 8 + ((w & 0xffffff) << 8 >> 6), target); };
  const literal = a => { const w = word(a); assert.equal((w >>> 16) & 15, 15); assert.ok(w & 0x800000); return word(a + 8 + (w & 4095)); };
  for (const [at, target] of [[0x30a44,0x3d0cc],[0x3d168,0x3d0cc],[0x3d200,0x3d1c0],
    [0x3d764,0x3d0cc],[0x3d780,0x3d0cc],[0x3dde8,0x3d0cc],[0x3887c,0x3d144],[0x38894,0x3d1e8],
    [0x37840,0x4da70],[0x3dc18,0x4da70],[0x53be4,0x4da70],[0x4e230,0x5c648],[0x4e22c,0x5c76c],
    [0x4e264,0x56818],[0x56864,0x56760],[0x56768,0x566e8],[0x3dbcc,0x56740],[0x4d694,0x56740],
    [0x654c4,0x22d9c],[0x654f8,0x22de4],[0x22dcc,0x56960],[0x56960,0x4e294],[0x22e30,0x5695c],[0x5695c,0x4e234],
    [0x3e694,0x573d8],[0x573e8,0x3d6d8],[0x4d79c,0x3da74],[0x4d78c,0x4d82c],
    [0x3e1d0,0x5dcc0],[0x3e254,0x5c9d0],[0x3e260,0x5c76c],
    [0x3e5d0,0x4da70],[0x3e614,0x4da70]]) branch(at,target);
  for (const [at,w] of [[0x3d154,0xe1c060f8],[0x3d160,0xe1c501f0],[0x3d1d0,0xe1c021f8],
    [0x3d104,0xe1c401f0],[0x3d128,0xe1c421f8],[0x56760,0xe3a00014],
    [0x3da84,0xe1c402f8],[0x4d844,0xe1c280f0],[0x56848,0xe3a0201e]]) assert.equal(word(at),w,`Clock instruction ${at.toString(16)}`);
  const slots = {};
  for (const [owner, sites] of Object.entries({ event: [0x37818,0x3780c], room: [0x3dbf0,0x3dbe4], mini: [0x53bb8,0x53bb4] })) {
    slots[owner] = sites.map(at => ({ literal_at: at, got_offset: literal(at), target: word(0x766b0 + literal(at)) }));
  }
  assert.deepEqual(Object.fromEntries(Object.entries(slots).map(([k,v])=>[k,v.map(x=>x.target)])),
    { event:[0x4e230,0x4e228], room:[0x3d768,0x3d748], mini:[0x53b50,0x53b08] });
  assert.equal(word(0x766b0+literal(0x3e5b8)),0x4d974,'GameOver Hide/Show callback is MainFrame_Null');
  assert.equal(word(0x766b0+literal(0x3e5e8)),0x4d974,'Credits Hide/Show callback is MainFrame_Null');
  // ElementAt installs stacked argument 4 as HideNotify, 5 as ShowNotify.
  for (const [a,expected] of [[0x4dab0,0x4bc],[0x4da84,0x9c4],[0x4e2b4,0x4bc],[0x4e254,0x9c4]]) assert.equal(literal(a),expected);
  const refs = {};
  for (const [name,target,expected] of [
    ['playtime_pause',0x3d6d8,[0x3d758,0x3d774,0x3d900,0x3da24,0x3dddc,0x573e8]],
    ['playtime_start',0x3da74,[0x4d79c]], ['default_fps',0x56740,[0x3dbcc,0x4d694]],
    ['timer_pause',0x3d0cc,[0x30a44,0x3d168,0x3d1a8,0x3d764,0x3d780,0x3d8f8,0x3da04,0x3da1c,0x3dde8,0x4e0b4,0x4e3a4,0x53894,0x538e0,0x5426c,0x55094,0x56914,0x56920]],
  ]) { refs[name]=armDirectReferences(bytes,target); assert.deepEqual(refs[name],expected); }
  // timerCB's two conditional global-pause flags are NOT HideOnce/ShowOnce.
  const pauseFlags = [0x568d4,0x568e8].map(a=>word(0x766b0+literal(a)));
  const lifecycleFlags = [0x4e23c,0x4e29c].map(a=>word(0x766b0+literal(a)));
  assert.deepEqual(pauseFlags,[0x87142,0x8b944]); assert.deepEqual(lifecycleFlags,[0x829dd,0x829dc]);
  const spans = [[0x309e4,0x64],[0x3d094,0x94],[0x3d0cc,0x78],[0x3d144,0x44],[0x3d190,0x94],
    [0x3d240,0x60],[0x3d2a0,0x3b0],[0x3d650,0x58],[0x38860,0x38],[0x3d6d8,0x6c],[0x3d748,0x3c],[0x3da74,0x18],
    [0x3dbbc,0x88],[0x3dd60,0x90],[0x377f0,0x7c],[0x4da70,0x80],[0x4e228,0xcc],
    [0x53b08,0x104],[0x5505c,0x40],[0x566e8,0x34],[0x56740,0x38],[0x56818,0x54],
    [0x568d4,0x68],[0x654a8,0x68],[0x22d9c,0x9c],[0x5695c,8],[0x3ded0,0x24],
    [0x3e41c,0xb8],[0x3e57c,0xc8],[0x3e644,0xa8],[0x573d8,0x70],[0x4d774,0x114],[0x4d5fc,0xb4],[0x3e1b8,0xac]];
  return { native, slots, refs, pauseFlags, lifecycleFlags,
    reviewed: spans.map(([address,size])=>({address,size,sha256:sha(native.read(address,size))})) };
}

function walk(n, fn) { if (!n || typeof n !== 'object') return; if(n.type)fn(n); for(const v of Object.values(n)) if(Array.isArray(v))v.forEach(x=>walk(x,fn));else if(v&&typeof v==='object')walk(v,fn); }
function contains(n, fn) { let found=false; walk(n,x=>{if(fn(x))found=true;});return found; }
const unwrap = n => n.type === 'ExportNamedDeclaration' ? n.declaration : n;
const moduleText = (sources, file) => {
  const entry = sources.find((source) => basename(typeof source === 'string' ? '' : source.name) === file);
  assert.ok(entry, `Missing reviewed host module ${file}`);
  return typeof entry === 'string' ? entry : entry.text;
};
const topFunction = (ast, name) => {
  const node = ast.body.map(unwrap).find((entry) => entry?.type === 'FunctionDeclaration' && entry.id.name === name);
  assert.ok(node, `Missing reviewed host function ${name}`);
  return node;
};
/**
 * Modular-lane clock extraction: the real FPS-periods constant, the visibility
 * lifecycle installer and the chrome button/live-region owners live in
 * `options-saves.js` / `chrome-frame.js`, not in a single legacy closure.
 * @param {{ name: string, text: string }[]} sources
 * @returns {any}
 */
function extractModularClockHost(sources) {
  const host = extractHostFunctions(sources, HOST_NAMES);
  const savesText = moduleText(sources, 'options-saves.js');
  const chromeText = moduleText(sources, 'chrome-frame.js');
  const savesAst = parse(savesText, { ecmaVersion: 'latest', sourceType: 'module', range: true });
  const chromeAst = parse(chromeText, { ecmaVersion: 'latest', sourceType: 'module', range: true });
  const options = savesAst.body.map(unwrap).filter(n => n?.type === 'VariableDeclaration')
    .flatMap(n => n.declarations).filter(d => d.id?.name === 'OPTION_FPS_PERIODS');
  assert.equal(options.length, 1, 'Review the FPS period owner');
  const init = options[0].init;
  assert.equal(init?.callee?.object?.name, 'Object'); assert.equal(init?.callee?.property?.name, 'freeze');
  assert.equal(init.arguments[0]?.type, 'ArrayExpression');
  const periods = init.arguments[0].elements.map(n => { assert.equal(n.type, 'Literal'); assert.ok(Number.isInteger(n.value) && n.value > 0); return n.value; });
  const lifecycle = topFunction(chromeAst, 'installAppVisibilityLifecycle');
  assert.ok(contains(lifecycle, x => x.type === 'Identifier' && x.name === 'onAppHidden'), 'Review the visibility lifecycle owner');
  for (const callee of ['addDocListener', 'addWinListener']) {
    assert.ok(contains(lifecycle, x => x.type === 'CallExpression' && x.callee?.name === callee),
      `Review changed lifecycle ${callee} registration`);
  }
  const pause = topFunction(chromeAst, 'syncChromeActionButtons');
  assert.ok(contains(pause, x => x.type === 'MemberExpression' && x.object?.name === 'pauseBtn' && x.property?.name === 'hidden'),
    'Review the pause button visibility owner');
  const hideBank = topFunction(chromeAst, 'hideNativeBankChrome');
  const liveRegion = topFunction(chromeAst, 'syncChromeLiveRegion');
  const syncChrome = topFunction(chromeAst, 'syncChrome');
  assert.ok(contains(syncChrome, x => x.type === 'Identifier' && x.name === 'isInspectMode'), 'Review changed inspect-mode gate');
  assert.ok(contains(liveRegion, x => x.type === 'Identifier' && x.name === 'waitingPopup'), 'Review changed live-region owner');
  const pieces = {
    lifecycle: chromeText.slice(...lifecycle.range),
    pause: chromeText.slice(...pause.range),
    chrome: [syncChrome, hideBank, liveRegion].map(n => chromeText.slice(...n.range)).join('\n'),
  };
  return { ...host, pieces, option_periods: periods,
    option_periods_lf_sha256: sha(savesText.slice(...options[0].range).replace(/\r\n/g, '\n')),
    piece_hashes_lf: Object.fromEntries(Object.entries(pieces).map(([k, v]) => [k, sha(v.replace(/\r\n/g, '\n'))])) };
}
export function extractClockHost(source = readRop1HostSources()) {
  if (Array.isArray(source)) return extractModularClockHost(source);
  assert.equal(typeof source, 'string', 'extractClockHost expects a single source string or readRop1HostSources() entries');
  const host = extractHostFunctions(source, HOST_NAMES), ast=parse(source,{ecmaVersion:'latest',sourceType:'module',range:true});
  const options=ast.body.map(unwrap).filter(n=>n?.type==='VariableDeclaration').flatMap(n=>n.declarations).filter(n=>n.id?.name==='OPTION_FPS_PERIODS');
  assert.equal(options.length,1);const init=options[0].init;
  assert.equal(init?.callee?.object?.name,'Object');assert.equal(init?.callee?.property?.name,'freeze');
  assert.equal(init.arguments[0]?.type,'ArrayExpression');const periods=init.arguments[0].elements.map(n=>{assert.equal(n.type,'Literal');assert.ok(Number.isInteger(n.value)&&n.value>0);return n.value;});
  const blocks = ast.body.filter(n=>n.type==='IfStatement' && contains(n,x=>x.type==='CallExpression' && x.callee?.property?.name==='addEventListener')
    && contains(n,x=>x.type==='Identifier' && x.name==='onAppHidden'));
  assert.equal(blocks.length,3,'Review actual lifecycle registrations');
  const sync=ast.body.map(unwrap).find(n=>n?.type==='FunctionDeclaration'&&n.id.name==='syncChrome'); assert.ok(sync);
  const hidden=sync.body.body.filter(n=>n.type==='IfStatement'&&n.test.type==='UnaryExpression'&&n.test.operator==='!'&&n.test.argument.name==='INSPECT');
  const live=sync.body.body.filter(n=>n.type==='IfStatement'&&n.test.type==='Identifier'&&n.test.name==='waitingPopup');
  assert.equal(hidden.length,1);assert.equal(live.length,1);
  const pauses=ast.body.filter(n=>n.type==='IfStatement'&&n.test.type==='Identifier'&&n.test.name==='pauseBtn');assert.equal(pauses.length,1);
  const pieces={ lifecycle:blocks.map(n=>source.slice(...n.range)).join('\n'), pause:source.slice(...pauses[0].range),
    chrome: [...hidden,...live].map(n=>source.slice(...n.range)).join('\n') };
  return {...host,pieces,option_periods:periods,option_periods_lf_sha256:sha(source.slice(...options[0].range).replace(/\r\n/g,'\n')),
    piece_hashes_lf:Object.fromEntries(Object.entries(pieces).map(([k,v])=>[k,sha(v.replace(/\r\n/g,'\n'))]))};
}

export function createNativeGas(now=100000) {
  const state={limit:0,start:0,accum:0,paused:false,armed:false}; let time=now;
  const pause=value=>{if(state.limit<=0||state.paused===value)return;state.paused=value;if(value)state.accum+=time-state.start;else state.start=time;};
  return {state,now:()=>time,advance:ms=>{assert.ok(Number.isInteger(ms)&&ms>=0);time+=ms;},
    on(minutes){assert.ok(Number.isInteger(minutes)&&minutes>0&&minutes<=255);state.limit=minutes*60000;state.start=time;pause(false);state.armed=true;},
    off(){if(state.armed)Object.assign(state,{limit:0,start:0,accum:0,paused:false,armed:false});},pause,
    remaining(){return state.limit-state.accum-(state.paused?0:time-state.start);},
    lifecycle(owner,hidden){assert.ok(['room','event','mini'].includes(owner));if(owner==='room')pause(hidden);},
  };
}
export function createNativePlaytime({now=100000,start=90000,total=0,paused=false}={}) {
  const state={now,start,total,paused};return {state,advance(ms){assert.ok(Number.isInteger(ms)&&ms>=0);state.now+=ms;},
    pause(value){if(state.paused===value)return;state.paused=value;if(value)state.total+=state.now-state.start;else state.start=state.now;},
    newCycle(){state.total=0;},value(){return state.total+(state.paused?0:state.now-state.start);}};
}
function isolatedOriginalMap(m,mapId) {
  const s=new m.core.GameSession(m.originalContext),map=s.mapsById.get(mapId);assert.ok(map);
  s.mapsById.set(mapId,{...map,conditions:{chunks:[{id:0,hex:''}]}});s.enterMap(mapId);s.drainEffects();
  assert.equal(s.wait,null);assert.equal(s.funcQueue.length,0);return s;
}
export function createClockHost(host,m,{wait=null,inspect=false,period=55}={}) {
  let time=100000;const events=[],listeners=new Map(), controls={};
  const on=(surface,type,fn)=>{const k=surface+':'+type;if(!listeners.has(k))listeners.set(k,[]);listeners.get(k).push(fn);};
  const off=(surface,type,fn)=>{const key=surface+':'+type;const list=listeners.get(key);if(list)listeners.set(key,list.filter(fn2=>fn2!==fn));};
  const button=name=>({hidden:false,tabIndex:0,attributes:{},setAttribute(k,v){this.attributes[k]=v;},addEventListener(t,fn){on(name,t,fn);},removeEventListener(t,fn){off(name,t,fn);}});
  for(const n of ['startBtn','newcycleBtn','titleBtn','nextBtn','soundBtn','fullBtn','pauseBtn','bagBtn','charsBtn','keywordsBtn','quicksaveBtn','minimapBtn'])controls[n]=button(n);
  const live={textContent:''},status={textContent:''};
  const doc={hidden:false,addEventListener:(t,f)=>on('document',t,f),removeEventListener:(t,f)=>off('document',t,f)};
  const win={addEventListener:(t,f)=>on('window',t,f),removeEventListener:(t,f)=>off('window',t,f)};
  const canvas={width:240,height:400,ownerDocument:doc,getContext:()=>null,setAttribute(){},addEventListener(){},removeEventListener(){}};
  const snapshot={wait,error:null,queue:[],mapId:17,status:'done',dialogue:null,select:null,skipping:false,pendingLoader:null};
  // One Process tick of the controlled room session records the admission; the
  // real frame-loop owns cadence, timer re-arm and chrome calls around it.
  const session={gamePack:{id:1},dialogue:null,nativeDialogueServiceCount:0,
    snapshot:()=>snapshot,tick(){events.push('game-step');},drainEffects(){return [];}};
  const c=createRop1AuditContext({
    ...controls,doc,win,document:doc,window:win,dom:{...controls,canvas,live,status},search:inspect?'?inspect=1':'',GAME_PACK:{id:1},
    screen:'game',appHidden:false,paused:false,halt:false,secondary:null,mg:null,timerExpired:false,
    // Pack1 identity + process-level native playtime pause byte/anchor read by the real Hide/Show
    // block and gameover-resolve clock (fresh run: running, no checkpoint resume receipt).
    retainedNativePlaytimePaused:false,retainedNativePlaytimeAnchor:0,pendingCheckpointPlaytimeResume:null,pendingNativeTitleReturn:null,quickSaveState:null,pendingRoomTimerResume:null,pendingAppTimerResume:null,pendingNativeQuickSave:null,pendingNativeMenuOpen:null,
    shouldSkipVisibleBlurForFocusLoss:()=>false,
    timerRun:{running:false,endsAt:0,remainingMs:0,minutes:0},lastTick:100000,lastPlaytimeTick:100000,playtimeMs:0,lastMenuTick:0,lastQuickRetry:0,
    gameTickMs:period,request:1,lastSnap:snapshot,session,gate:{issue:()=>1,isCurrent:t=>t===1},
    nativeMenu:{isOpen:()=>false,snapshot:()=>({open:false,epoch:1,rev:0,choiceRef:false,tab:0})},minimapController:{isOpen:()=>false},quickSaveOwnsInput:()=>false,frameErrorOwnsGameplay:()=>false,
    ports:{createPlayer(src){return {src,currentTime:0,play(){},pause(){},removeAttribute(name){if(name==='src')this.src='';},load(){}};}},ensureTrack:()=>{},
    requestAnimationFrame:()=>{},paintOwner:{busy:()=>false,begin:()=>true,finish:()=>{}},
    ensureGameOverOwner:()=>({ready:true}),ensureCreditsOwner:()=>({ready:true}),stepGameOverOwner:()=>events.push('gameover-step'),stepCreditsOwner:()=>events.push('credits-step'),
    drainGameOverCompletion:()=>{},drainCreditsCompletion:()=>{},
    reportError:e=>{throw e;},INSPECT:inspect,waitingPopup:false,waitingDialogue:false,inGame:true,liveEl:live,statusEl:status,noticeSeq:0,
    mapTitleText:()=>null,localStorage:{},recordHappyEndClear:()=>events.push('ranking-adapter-not-executed'),
    placedSprites:{reset:()=>{}},lastPlacedMapId:null,pendingScriptBgm:null,lastPanelSig:null,
    syncPlacedBank:()=>{},trackKeyFor:()=>null,renderGame:()=>{events.push('render');return Promise.resolve();},
    Date:{now:()=>time},performance:{now:()=>time},
  },host?.hostModules??null);
  const dispatch=(surface,type)=>{for(const fn of listeners.get(surface+':'+type)??[])fn();};
  return {ctx:c,events,listeners,advance:ms=>{assert.ok(Number.isInteger(ms)&&ms>=0);time+=ms;},now:()=>time,
    dispatch,visibility(hidden){c.document.hidden=hidden;dispatch('document','visibilitychange');},
    chrome(){c.syncChrome();},frame(){c.frameLoop(time);}};
}

export function replayLifecycle(host,m) {
  const rows=[];
  for(const route of ['visibility','focus','page']) for(const owner of ['room','event','mini']) for(const initialPaused of [false,true]) {
    const h=createClockHost(host,m,{wait:owner==='event'?'dialogue':owner==='mini'?'minigame':null}),n=createNativeGas();
    h.ctx.startTimer(10,1);n.on(10);h.advance(4000);n.advance(4000);
    if(initialPaused){h.ctx.pauseTimer();n.pause(true);}
    if(owner==='mini')h.ctx.mg={miniPaused:initialPaused,controller:{setActive:()=>{}}};
    const before={web:h.ctx.timerRemainingMs(),native:n.remaining()};
    n.lifecycle(owner,true);if(route==='visibility')h.visibility(true);else h.dispatch(route==='focus'?'window':'document',route==='focus'?'blur':'pagehide');
    h.advance(7000);n.advance(7000);n.lifecycle(owner,false);
    if(route==='visibility')h.visibility(false);else h.dispatch(route==='focus'?'window':'document',route==='focus'?'focus':'pageshow');
    // The real ShowNotify is delivered on the next frame reservation; same
    // supplied clock, no elapsed time between the DISPATCH and this frame.
    h.frame();
    h.advance(3000);n.advance(3000);
    const expected={remaining:n.remaining(),running:!n.state.paused},actual={remaining:h.ctx.timerRemainingMs(),running:h.ctx.timerRun.running};
    rows.push({route,owner,initialPaused,before,expected,actual,equal:equal(expected,actual),
      scope:'Controlled owner and armed timer. Direct native lifecycle path with unrelated timerCB pause flags clear; no OS callback scheduling claim'});
  }
  return rows;
}

export function replayRearm(host,m,corpus) {
  const sites=corpus.sites.filter(s=>s.opcode===22),rows=[];
  for(const site of sites) for(const prior of ['fresh','running','paused','resumed','stopped']) {
    const h=createClockHost(host,m),n=createNativeGas();
    if(prior!=='fresh'){h.ctx.startTimer(10,1);n.on(10);h.advance(4000);n.advance(4000);}
    if(['paused','resumed'].includes(prior)){h.ctx.pauseTimer();n.pause(true);h.advance(7000);n.advance(7000);}
    if(prior==='resumed'){h.ctx.resumeTimer();n.pause(false);h.advance(3000);n.advance(3000);}
    if(prior==='stopped'){h.ctx.stopTimer();n.off();}
    const s=isolatedOriginalMap(m,site.map);
    executeOne(s,22,site.operands);h.ctx.processEffects(s.drainEffects(),1);
    if(site.operands[0])n.on(site.operands[0]);else n.off();
    const expected={remaining:Math.max(0,n.remaining()),running:n.state.armed&&!n.state.paused},actual={remaining:h.ctx.timerRemainingMs(),running:h.ctx.timerRun.running};
    rows.push({site,prior,expected,actual,equal:equal(expected,actual),scope:'Original opcode/operand through real VM and host; prior timer state supplied, repeat reachability unproven'});
  }
  return rows;
}

export function replayCadence(host,m) {
  const rows=[];for(const period of host.option_periods) {
    const h=createClockHost(host,m,{wait:'dialogue',period});h.visibility(true);h.advance(7000);h.visibility(false);h.frame();
    h.advance(50);h.frame();
    rows.push({option_period:period,expected_resume_period:50,native_first_arm_delay_ms:30,actual_period:h.ctx.gameTickMs,
      actual_steps_at_50ms:h.events.filter(x=>x==='game-step').length,equal:period===50,
      scope:'Nominal period comparison only. Native first timer arm is 30ms; actual 50ms host step count is a diagnostic, not native first-wake equivalence'});
  }return rows;
}

export function replayTerminalClocks(host,m,corpus) {
  const rows=[];for(const site of corpus.sites.filter(s=>s.opcode===18)) {
    const s=isolatedOriginalMap(m,site.map);executeOne(s,18,site.operands);s.tick();
    assert.equal(s.wait,'gameover');const kind=site.operands[0],h=createClockHost(host,m,{wait:'gameover'});
    if(kind===2)h.ctx.retainedNativePlaytimePaused=true;
    h.ctx.session=s;h.ctx.lastSnap=s.snapshot();h.ctx.playtimeMs=10000;h.advance(8000);h.frame();
    const n=createNativePlaytime();if(kind===2)n.pause(true);n.advance(8000);const expected=n.value();
    rows.push({site,kind,expected_at_next_accounting_boundary:expected,actual_host_total:h.ctx.playtimeMs,difference_ms:expected-h.ctx.playtimeMs,
      scope:'Original opcode handoff + actual terminal host branch, supplied 8s terminal dwell and initially running native playtime. Not real GameOver animation duration or ranking service'});
  }
  const kind1=corpus.sites.filter(s=>s.opcode===18&&s.operands[0]===1);assert.equal(kind1.length,1);
  const s=isolatedOriginalMap(m,kind1[0].map);executeOne(s,18,[1]);s.tick();s.resolveGameOver();
  // Pack1 GameOver_end only reserves loader6/-3 (e8667a4a): the run reset and the resolve effect
  // belong to the loader's NEXT outer Process, so the old map and playtime stay untouched until then.
  assert.equal(s.wait,'loader');assert.deepEqual(s.snapshot().pendingLoader,{kind:6,reason:'gameover-nextcycle',originMapId:kind1[0].map,targetMapId:105,route:1});
  assert.equal(s.drainEffects().filter(e=>e.type==='gameoverResolve').length,0);
  s.tick();
  const effect=s.drainEffects().filter(e=>e.type==='gameoverResolve');assert.equal(effect.length,1);assert.equal(s.mapId,105);
  const h=createClockHost(host,m),n=createNativePlaytime();h.ctx.playtimeMs=10000;h.ctx.lastPlaytimeTick=100000;h.advance(8000);n.advance(8000);
  // The Pack1 branch of handleGameoverResolveClock is selected by the live session's gamePack.
  h.ctx.session=s;h.ctx.lastSnap=s.snapshot();
  // Loader6/-3 clears _lPlayTime but keeps the running segment's anchor (e309d039): supply the very
  // stamp the native model starts its running segment at (createNativePlaytime start=90000).
  h.ctx.retainedNativePlaytimeAnchor=n.state.start;
  h.ctx.processEffects(effect,1);n.newCycle();h.frame();h.advance(2000);n.advance(2000);h.frame();n.pause(true);
  const reset={original_kind1_site:kind1[0],expected_native_next_pause_ms:n.state.total,actual_host_total:h.ctx.playtimeMs,
    native_trace:{initial_total:0,old_running_stamp:90000,new_cycle_at:108000,zero_total_only:true,next_pause_at:110000},
    scope:'Controlled unpaused native segment across loader -3; no claim all new-cycle entries retain this pause state'};
  return {rows,new_cycle:reset};
}

export function replayChrome(host,m,root) {
  const html=readFileSync(resolve(root,'public/index.html'),'utf8'),css=readFileSync(resolve(root,'public/styles.css'),'utf8');
  const controls=/html:not\(\[data-inspect="1"\]\) \.controls,[\s\S]*?\{\s*display:\s*none;\s*\}/.exec(css);
  const status=/html:not\(\[data-inspect="1"\]\) #status\s*\{([^}]+)\}/.exec(css);
  assert.ok(controls&&status);assert.match(status[1],/clip:\s*rect\(0 0 0 0\)/);assert.match(status[1],/width:\s*1px/);
  assert.match(html,/<p id="dialogue-live" class="visually-hidden" aria-live="polite">/);
  assert.match(html,/<p id="status"[^>]+aria-live="polite"/);
  const visuallyHidden=/\n\.visually-hidden\s*\{[^}]+\}/.exec(css);assert.ok(visuallyHidden);
  assert.match(visuallyHidden[0],/clip:\s*rect\(0 0 0 0\)/);
  const h=createClockHost(host,m);h.ctx.startTimer(1,1);h.advance(1001);h.chrome();
  const timerText=h.ctx.liveEl.textContent,buttonHidden=h.ctx.pauseBtn.hidden;
  assert.equal(buttonHidden,true);assert.equal(h.ctx.pauseBtn.tabIndex,-1);
  h.ctx.processEffects([{type:'credits'}],1);
  const creditsText=h.ctx.statusEl.textContent;
  h.dispatch('pauseBtn','click');const paused=h.ctx.paused;h.advance(60000);h.ctx.session.fireTimerExpiry=()=>{h.events.push('timer-expiry');};h.frame();
  return {timer_live_text:timerText,credits_status_text:creditsText,normal_pause_button_hidden:buttonHidden,
    normal_pause_button_tab_index:h.ctx.pauseBtn.tabIndex,programmatic_hidden_pause_toggles:paused,
    hidden_pause_expiry:h.events.includes('timer-expiry'),normal_status_visually_clipped:true,
    audited_css_rules_lf_sha256:sha([controls[0],status[0],visuallyHidden[0]].join('\n').replace(/\r\n/g,'\n')),
    normal_status_is_aria_live:true,html_lf_sha256:sha(html.replace(/\r\n/g,'\n')),css_lf_sha256:sha(css.replace(/\r\n/g,'\n')),
    scope:'Actual chrome branches and registered pause callback with DOM doubles; CSS rule bound, not browser layout or assistive-technology execution'};
}

export async function replayOriginalTimerTail(host,m,corpus) {
  const rows=[];
  for(const site of corpus.sites.filter(s=>s.opcode===22&&s.operands[0]>0)) {
    const s=isolatedOriginalMap(m,site.map);
    const chunk=s.mapsById.get(site.map).functions.chunks.find(c=>c.id===site.chunk),all=m.script.decodeFunctionChunk(Buffer.from(chunk.hex,'hex'));
    s.funcQueue=[{id:site.chunk,pc:all.findIndex(i=>i.offset===site.offset),instructions:all}];s.pump();
    const h=createClockHost(host,m);h.ctx.session=s;h.ctx.lastSnap=s.snapshot();h.ctx.processEffects(s.drainEffects(),1);
    // Approved ROP1-B267 (S18-02, round 25): opcode-22 tails arm paused while the instruction dialogue owns the frame.
    const before=s.snapshot();assert.equal(before.wait,'dialogue');assert.equal(h.ctx.timerRun.running,false);
    h.visibility(true);h.advance(7000);h.visibility(false);const remaining=h.ctx.timerRemainingMs();
    rows.push({site,wait:before.wait,remaining_after_hidden_7s:remaining,native_direct_path_expected:site.operands[0]*60000-7000,
      scope:'Blank-C0 map then original function tail starting at its timer opcode, actual following dialogue and both registered lifecycle handlers. Earlier conditions/physical reachability not supplied'});
  }return rows;
}
export function replayOriginalExpiry(host,m) {
  const rows=[];for(const mapId of [17,19,20]) {
    const s=new m.core.GameSession(m.originalContext),map=s.mapsById.get(mapId);
    s.mapsById.set(mapId,{...map,conditions:{...map.conditions,chunks:map.conditions.chunks.map(c=>c.id===0?{...c,hex:''}:c)}});
    s.enterMap(mapId);s.drainEffects();executeOne(s,22,[10]);
    const h=createClockHost(host,m);h.ctx.session=s;h.ctx.lastSnap=s.snapshot();h.ctx.processEffects(s.drainEffects(),1);
    h.advance(600001);h.ctx.tickTimer(1);
    // Pack1 tickTimer only records the due expiry; the room Render that draws remaining 0 then calls
    // finishNativeRoomTimerPaint(receipt) (5838afa0). That Render is not executed here: its receipt is
    // supplied with exactly the fields the host's renderGame builds, and the actual consumer runs.
    assert.equal(h.ctx.timerExpired,true);assert.equal(s.wait,null);
    assert.equal(h.ctx.finishNativeRoomTimerPaint({session:s,request:1,timer:h.ctx.timerRun,mapId:s.mapId,remainingMs:0,consumed:false}),true);
    let steps=0;
    while(s.wait&&s.wait!=='gameover'&&steps<2000){stepNpcScene(s);steps++;}
    assert.ok(steps<2000);assert.equal(s.error,null);
    const end=s.snapshot();rows.push({map:mapId,steps,wait:end.wait,kind:end.pendingRequest?.id,
      event110:((end.switches.events[13]??0)>>6)&1,host_clock_running:h.ctx.timerRun.running,vm_timer:end.timer,
      scope:'Blank entry-C0 and supplied timer arm/elapsed time, actual host expiry then original C11/function with render/ack steps; not full physical route or native CPU execution'});
  }return rows;
}

function fingerprint(root){return JSON.parse(execFileSync(process.execPath,[resolve(HERE,'source-fingerprint.mjs'),'--root',root,'--pack','1'],{encoding:'utf8',windowsHide:true,maxBuffer:64*1024*1024}));}
export function classifyClocks(summary) {
  for(const k of ['lifecycle_rows','lifecycle_differences','rearm_rows','rearm_differences','cadence_rows','cadence_differences','terminal_rows','terminal_differences','original_tail_rows','newcycle_control_difference_ms'])assert.ok(Number.isInteger(summary[k])&&summary[k]>=0,`Missing clock evidence ${k}`);
  for(const group of ['lifecycle','rearm','cadence','terminal'])assert.ok(summary[group+'_differences']<=summary[group+'_rows'],'Contradictory clock counts');
  return [
    {ids:['bg-resume-unfreezes-okkey-event-clock','bg-hide-freezes-clock-outside-gameframe','hide-show-during-event-touches-gas-clock'],cause:'P1-LIFECYCLE-TIMER-OWNER',classification:summary.lifecycle_differences&&summary.original_tail_rows?'DIFFERENCE_IN_DIRECT_OWNER_PATH':'REVIEW_REQUIRED'},
    {ids:['timeron-rearm-keeps-accum'],cause:'P1-TIMER-REARM-ACCUM',classification:summary.rearm_differences?'SUPPLIED_STATE_DIFFERENCE_REACHABILITY_UNPROVEN':'REVIEW_REQUIRED'},
    {ids:['resume-runs-at-menu-fps'],cause:'P1-RESUME-CADENCE',classification:summary.cadence_differences?'DIFFERENCE_IN_DIRECT_RESUME_PATH':'REVIEW_REQUIRED'},
    {ids:['blur-pauses-gas-clock'],cause:null,classification:'PREMISE_REFUTED_NATIVE_FOCUS_LOST_ALSO_PAUSES',scope:'Desktop blur and Android focus scheduling are not asserted equivalent'},
    {ids:['aria-live-timer-text','credits-entry-status-notice'],cause:'P1-CLOCK-ACCESSIBLE-NOTICES',classification:'ACCESSIBILITY_OR_INSPECT_CHROME_NOT_NORMAL_CANVAS_DEFECT'},
    {ids:['host-pause-button-gas-keeps-running'],cause:null,classification:'INSPECT_OR_PROGRAMMATIC_ONLY_NORMAL_CONTROL_HIDDEN'},
    {ids:['gameover-playtime-keeps-running-natively'],cause:'P1-GAMEOVER-PLAYTIME',classification:summary.terminal_differences?'CONTROLLED_CLOCK_DIFFERENCE':'REVIEW_REQUIRED'},
    {ids:['newcycle-playtime-start-stamp-not-reanchored'],cause:'P1-NEWCYCLE-PLAYTIME-STAMP',classification:summary.newcycle_control_difference_ms?'CONTROLLED_UNPAUSED_SEGMENT_ONLY':'REVIEW_REQUIRED'},
    {ids:['skip-drain-one-wait-per-tick'],cause:'P1-SKIP-BARRIER-PACING',classification:'DUPLICATE_OF_DIRECT_VM_BOUNDARY_AUDIT'},
    {ids:['skip-animation-ignores-sprite-mode'],cause:'P1-SKIP-BARRIER-PACING',classification:'DUPLICATE_MODE0_PACING_AND_NONSHIPPED_MODE_GE2_BOUNDARY'},
  ];
}
export async function runClockAudit(root,{measureSource=true}={}) {
  root=resolve(root);if(ROOTS.has(root))throw new Error('Use a fresh process for the same root; ESM cache');ROOTS.add(root);
  const started=performance.now(),names=['rop1-clock-lifecycle-fast-audit.mjs','rop1-room-visibility-fast-audit.mjs','rop1-room-effects-fast-audit.mjs','rop1-minigame-fast-audit.mjs',
    'rop1-vm-boundaries-fast-audit.mjs','rop1-cursor-fast-audit.mjs','rop1-dialogue-choice-fast-audit.mjs','rop1-audio-fast-audit.mjs','rop1-npc-fast-audit.mjs','rop1-checkpoint-fast-audit.mjs','source-fingerprint.mjs'];
  const hashes=names.map(n=>sha(readFileSync(resolve(HERE,n)))),before=measureSource?fingerprint(root):null;
  const proof=readClockContract(readFileSync(resolve(root,'.analysis/rop4/native/libroomofprey1.arm32'))),m=await loadRoomModules(root),corpus=readVmCorpus(root,m);
  const hostModules=await loadRop1AuditHostModules(root);
  const host={...extractClockHost(readRop1HostSources(root)),root,hostModules};
  const lifecycle=replayLifecycle(host,m),rearm=replayRearm(host,m,corpus),cadence=replayCadence(host,m),terminal=replayTerminalClocks(host,m,corpus),chrome=replayChrome(host,m,root);
  const originalTails=await replayOriginalTimerTail(host,m,corpus),expiry=replayOriginalExpiry(host,m);
  const summary={maps:corpus.maps,raw_map_digest:corpus.raw_map_digest,timer_sites:corpus.sites.filter(s=>s.opcode===22).length,
    lifecycle_rows:lifecycle.length,lifecycle_differences:lifecycle.filter(r=>!r.equal).length,rearm_rows:rearm.length,rearm_differences:rearm.filter(r=>!r.equal).length,
    cadence_rows:cadence.length,cadence_differences:cadence.filter(r=>!r.equal).length,terminal_rows:terminal.rows.length,terminal_differences:terminal.rows.filter(r=>r.difference_ms!==0).length,
    original_tail_rows:originalTails.length,original_expiry_rows:expiry.length,
    newcycle_control_difference_ms:terminal.new_cycle.expected_native_next_pause_ms-terminal.new_cycle.actual_host_total};
  const after=measureSource?fingerprint(root):null,unchanged=names.every((n,i)=>sha(readFileSync(resolve(HERE,n)))===hashes[i]);
  const sealed=before&&after&&before.fingerprint===after.fingerprint&&unchanged;
  const hasDifference=[summary.lifecycle_differences,summary.rearm_differences,summary.cadence_differences,summary.terminal_differences,summary.newcycle_control_difference_ms].some(n=>n>0);
  return {schema_version:1,pack:1,audit_kind:'gas-clock-lifecycle-terminal-accounting',status:sealed?(hasDifference?'DIFFERENCES_FOUND':'REVIEW_REQUIRED'):'INCOMPLETE',full_pack_parity:'NOT_PROVEN',
    source_before:before,source_after:after,tools_unchanged:unchanged,tool_sha256:Object.fromEntries(names.map((n,i)=>[n,hashes[i]])),native_sha256:proof.native.sha256,
    reviewed_native:proof.reviewed,owner_slots:proof.slots,native_direct_references:proof.refs,native_timerCB_pause_flags:proof.pauseFlags,
    host_function_lf_sha256:host.hashes_lf,host_piece_lf_sha256:host.piece_hashes_lf,host_option_periods:host.option_periods,host_option_periods_lf_sha256:host.option_periods_lf_sha256,
    summary,candidates:classifyClocks(summary),lifecycle,rearm,cadence,terminal,chrome,original_function_tails:originalTails,original_expiry:expiry,
    not_checked:['Original CPU/APK/OS scheduler, rendering/frame timing or assistive-technology output not executed',
      'Direct owner callback path only: unrelated timerCB pause flags, callback races and arbitrary indirect writes not certified',
      'Supplied owner/timer/playtime states and original function tails do not certify full new-game routes or repeated timer reachability',
      'Terminal paint owners are spies: 8s is supplied dwell, not measured native animation duration; no ranking service calls; kind3 exits to menu so no retained-playtime impact is established',
      'Skip candidates are cross-references to the separate raw-bound direct VM audit, not rerun here',
      'All endings conditions, credits layout, full minigame timeout UI, timer HUD/fallback, opening, save/audio lifecycle and Pack1/2/3/4 completion remain separate'],duration_ms:Math.round(performance.now()-started)};
}
async function main(){let root=process.cwd(),output;const seen=new Set(),args=process.argv.slice(2);for(let i=0;i<args.length;i++){
  const key=args[i];if(!['--root','--output'].includes(key)||seen.has(key)||!args[i+1]||args[i+1].startsWith('--'))throw new Error('Usage: --root PATH --output NEW.json');
  seen.add(key);if(key==='--root')root=args[++i];else output=args[++i];}
  if(output&&existsSync(output))throw new Error('Refusing to overwrite existing evidence');const r=await runClockAudit(root);
  if(output)writeFileSync(output,JSON.stringify(r,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify(output?{output,status:r.status,summary:r.summary,duration_ms:r.duration_ms}:r,null,2));process.exitCode=r.status==='DIFFERENCES_FOUND'?1:2;}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))main().catch(e=>{console.error(e.stack);process.exitCode=2;});
