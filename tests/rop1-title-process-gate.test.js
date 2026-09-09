// Controlled actual-function regressions. Not a native/Android or pixel replay.
// Native: MainFrame_Process compares OLD value to 1000, then +1; only OLD>1000 resets0.
// TitleFrame_KeyPressed accepts >9. HandsOnFrame_Finalize resets0 after installing Title.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import { installHostInputState } from './helpers/host-input-source.js';
import {createNativeTitleMenu,mountNativeTitleMenu,TITLE_INPUT_GATE_MS} from '../src/ui/native-title-menu.js';
import {createStartupSplash,SPLASH_COUNTER_LIMIT} from '../src/ui/native-startup-splash.js';
import {extractHostFunctions} from '../tools/rop-audit/rop1-audio-fast-audit.mjs';

const source=readFileSync(new URL('../src/app.js',import.meta.url),'utf8');
const actual=extractHostFunctions(source,[
 'buildTitleMenu','handoffSplashToTitle','drawTitle','frameLoop','nextTickAnchor',
 'nativeTitleDismissOwnsInput','reserveNativeTitleDismiss','processNativeTitleDismiss',
 'nativeTitleContinueOwnsInput','reserveNativeTitleContinue','processNativeTitleContinue',
 'dispatchTitleKey','dispatchTitleTouch','handleTitleIntent','requestTitlePaint',
]).source;
const settle=async()=>{for(let i=0;i<12;i++)await Promise.resolve();};
function fixture(pack=1,initialFrame=0){
 let now=102805,live=true;
 const log=[],errors=[],options=[],control={result:'painted',block:null};
 const c=vm.createContext({
  GAME_PACK:{id:pack},screen:'title',request:7,gameFrame:initialFrame,titleFrame:0,titleMenu:null,titleMount:null,
  pendingNativeTitleDismiss:null,pendingNativeTitleContinue:null,titleCheckpoint:null,titleMountSig:null,lastPanelSig:null,
  titlePaintBusy:false,titlePaintWanted:false,secondary:null,rankingOverlay:null,exitOverlay:null,
  TITLE_FRAME_COUNT:41,TITLE_CADENCE_MS:50,lastTick:102805,lastPlaytimeTick:102805,appHidden:false,
  gate:{isCurrent:token=>live&&token===7},requestAnimationFrame(){},
  catalogs:{},linkedText:[],localStorage:{},fingerprint:'unit-fixture',
  chooseTitleCheckpoint:()=>null,currentProfileSafe:()=>[],
  createNativeTitleMenu:o=>{options.push(o);return createNativeTitleMenu({...o,createdAt:now,now:()=>now});},
  closeTitleMenuSilent(){c.titleMenu=null;c.pendingNativeTitleDismiss=null;c.pendingNativeTitleContinue=null;},
  notify(){},syncChrome(){},syncTitleLayer(){},refreshTitleMount(){},
  audioOwner:{stopBgm(){log.push(['stop',now]);}},playingBgmKey:'bgm:8',bgmPlayOk:true,
  ensureTrack:key=>log.push(['music',now,key]),syncTitleDestinationMusic(){},
  paintTitleMenuOverlay:async()=>{log.push(['menu-paint',now,c.gameFrame]);return 'painted';},
  manifest:{},singleImage:()=>({src:'unit-title',format:'png'}),childItems:()=>[],
  titleLayout:{background:{}},titleOps:frame=>[{frame}],
  renderer:{invalidate(){log.push(['invalidate',now]);},present(){},async render(state){
   log.push(['title-paint',now,state.ops[0].frame,c.gameFrame]);
   if(control.block)await control.block();
   if(control.result==='reject')throw new Error('controlled title paint failure');
   return control.result;
  }},
  reportError:error=>errors.push(error),SPLASH_COUNTER_LIMIT,startBtn:{disabled:true},INSPECT:false,
  Date:{now:()=>now},gameTouchClock:()=>now,splashLive:token=>live&&token===7&&c.screen==='splash'&&c.splash!==null&&!c.splash.retired,
 });
 installHostInputState(c);
 vm.runInContext(actual,c);assert.equal(c.buildTitleMenu(),true);
 return {c,log,errors,control,options,set:value=>{now=value;},stale:()=>{live=false;},
  async frame(value){now=value;c.frameLoop(value);await settle();},
  installSplash(ticks=51){
   const splash=createStartupSplash({token:7});splash.notePaintSuccess(0);
   for(let i=0;i<ticks;i++){splash.advance();splash.notePaintSuccess(splash.counter);}
   c.splash=splash;c.splashArt={};c.splashTitleReady=true;c.screen='splash';return splash;
  }};
}

test('actual Pack1 buildTitleMenu reads live MainFrame, not walltime or title sprite',()=>{
 const f=fixture(1,0);assert.equal(typeof f.options[0].getProcessFrame,'function');
 f.set(999999);f.c.titleFrame=40;
 assert.equal(f.c.titleMenu.isTitleInputOpen(),false);
 f.c.dispatchTitleKey('ok');f.c.dispatchTitleTouch(120,200);
 assert.equal(f.c.pendingNativeTitleDismiss,null);assert.equal(f.c.titleMenu.state.view,'title');
 assert.equal(f.c.gameFrame,0);assert.equal(f.log.some(x=>x[0]==='stop'),false);
});

for(const value of [-1,0,9,9.5,NaN,Infinity,undefined,null])test('Process getter rejects invalid/early '+String(value),()=>{
 const menu=createNativeTitleMenu({hasCheckpoint:false,endings:[],createdAt:0,now:()=>999999,getProcessFrame:()=>value});
 assert.equal(menu.isTitleInputOpen(),false);assert.equal(menu.pressKey('ok').intent,null);
 assert.equal(menu.touch(120,200).intent,null);assert.equal(menu.state.view,'title');
});
for(const value of [10,1000,1001])test('Process getter admits native frame '+value+' independent of elapsed clock',()=>{
 const menu=createNativeTitleMenu({hasCheckpoint:false,endings:[],createdAt:0,now:()=>0,getProcessFrame:()=>value,deferTitleDismiss:true});
 assert.equal(menu.isTitleInputOpen(),true);assert.equal(menu.pressKey('ok').intent.type,'title-dismissed');
 assert.equal(menu.state.view,'title');
});

test('actual due Process opens exactly at 9→10; early and duplicate RAFs do not advance',async()=>{
 const f=fixture(1,8);
 await f.frame(102845);assert.equal(f.c.gameFrame,8);assert.equal(f.c.titleMenu.isTitleInputOpen(),false);
 await f.frame(102855);assert.equal(f.c.gameFrame,9);f.c.dispatchTitleKey('ok');assert.equal(f.c.pendingNativeTitleDismiss,null);
 await f.frame(102855);assert.equal(f.c.gameFrame,9);
 await f.frame(102905);assert.equal(f.c.gameFrame,10);assert.equal(f.c.titleMenu.isTitleInputOpen(),true);
 f.c.dispatchTitleKey('ok');assert.equal(f.c.nativeTitleDismissOwnsInput(),true);assert.equal(f.c.gameFrame,10);
 await f.frame(102955);assert.equal(f.c.gameFrame,11);assert.equal(f.c.titleMenu.state.view,'main');
 assert.equal(f.c.pendingNativeTitleDismiss,null);
 await f.frame(103005);assert.equal(f.c.gameFrame,12);assert.equal(f.c.titleMenu.state.view,'main');
 assert.deepEqual(f.errors,[]);
});

// MainFrame_Process 0x4e408 compares the old counter with 0x3e8, then stores old+1.
// 0x4e418 ble skips the reset; 0x4e420 stores 0, so 1001 becomes 0.
// TitleFrame_KeyPressed 0x5e1f8 compares that counter with 9 and 0x5e200 bgt accepts it.
// Approved ROP1-B21 (S07-02): the first observation of frame > 9 latches the gate,
// so the wrap to 0 and the following 1..10 stay open and ok is accepted at 0.
test('actual Process uses old-value wrap: 999→1000→1001→0; latched gate stays open through 0 and 1..10',async()=>{
 const opened=fixture(1,999);
 for(const [clock,frame] of [[102855,1000],[102905,1001],[102955,0]]){
  await opened.frame(clock);assert.equal(opened.c.gameFrame,frame);assert.equal(opened.c.titleMenu.isTitleInputOpen(),true);
 }
 assert.equal(opened.c.gameFrame,0);
 opened.c.dispatchTitleKey('ok');assert.equal(opened.c.nativeTitleDismissOwnsInput(),true);
 const held=fixture(1,999);
 for(const [clock,frame] of [[102855,1000],[102905,1001],[102955,0]]){
  await held.frame(clock);assert.equal(held.c.gameFrame,frame);assert.equal(held.c.titleMenu.isTitleInputOpen(),true);
 }
 for(let i=1;i<=10;i++){
  await held.frame(102955+50*i);assert.equal(held.c.gameFrame,i);assert.equal(held.c.titleMenu.isTitleInputOpen(),true);
 }
 assert.deepEqual(opened.errors,[]);assert.deepEqual(held.errors,[]);
});

for(const receipt of ['stale','failed',null,'reject'])test('Process gate opens at10 even when actual drawTitle returns '+String(receipt),async()=>{
 const f=fixture(1,9);f.control.result=receipt;
 await f.frame(102855);assert.equal(f.c.gameFrame,10);assert.equal(f.c.titleFrame,0);
 assert.equal(f.c.titleMenu.isTitleInputOpen(),true);f.c.dispatchTitleKey('ok');
 assert.equal(f.c.nativeTitleDismissOwnsInput(),true);
 assert.equal(f.errors.length,receipt==='reject'?1:0);
});

// MIDASKernelManager::currentTime 0x690c4 reads ftime; timerLoop
// 0x6913c/0x69220..0x69224 admits only when wallNow+10>deadline.
// Approved ROP1-B133 (S21-V01): period-50 owners admit when wallNow >= deadline (102855 here).
test('S18-02: direct title RAF polls wait for the wall clock, including deadline equality',async()=>{
 const f=fixture(1,9);f.control.result='stale';
 f.c.frameLoop(102855);assert.equal(f.c.gameFrame,9);
 assert.equal(f.log.some(x=>x[0]==='title-paint'),false);
 f.set(102854);f.c.frameLoop(102855);assert.equal(f.c.gameFrame,9);
 assert.equal(f.c.titleMenu.isTitleInputOpen(),false);
 f.set(102855);f.c.frameLoop(102855);assert.equal(f.c.gameFrame,10);
 assert.equal(f.log.filter(x=>x[0]==='title-paint').length,1);
 assert.equal(f.c.titleMenu.isTitleInputOpen(),true);
 await settle();assert.deepEqual(f.errors,[]);
});

test('in-flight draw cannot delay Process advancement or gate opening',async()=>{
 const f=fixture(1,9);let release;
 f.control.block=()=>new Promise(resolve=>{release=resolve;});
 f.set(102855);
 f.c.frameLoop(102855);
 assert.equal(f.c.gameFrame,10);assert.equal(f.c.titleFrame,0);assert.equal(f.c.titleMenu.isTitleInputOpen(),true);
 release();await settle();assert.equal(f.c.titleFrame,1);assert.equal(f.c.gameFrame,10);
});

test('hidden RAF does not consume Process; wake advances only one despite a long stall',async()=>{
 const f=fixture(1,0);f.c.appHidden=true;
 await f.frame(110000);assert.equal(f.c.gameFrame,0);assert.equal(f.c.titleMenu.isTitleInputOpen(),false);
 f.c.appHidden=false;await f.frame(110050);
 assert.equal(f.c.gameFrame,1);assert.equal(f.c.titleMenu.isTitleInputOpen(),false);
});

test('only accepted HandsOn handoff resets Pack1 MainFrame and a duplicate handoff is inert',()=>{
 const f=fixture(1,77),splash=f.installSplash();f.set(200000);
 assert.equal(f.c.handoffSplashToTitle(7),true);assert.equal(splash.retired,true);
 assert.equal(f.c.gameFrame,0);assert.equal(f.c.titleFrame,0);assert.equal(f.c.lastTick,200000);
 assert.equal(f.c.titleMenu.isTitleInputOpen(),false);
 f.c.gameFrame=12;assert.equal(f.c.handoffSplashToTitle(7),false);assert.equal(f.c.gameFrame,12);
});
for(const cause of ['early','preflight','stale'])test('rejected '+cause+' handoff never resets MainFrame',()=>{
 const f=fixture(1,77);f.installSplash(cause==='early'?50:51);
 if(cause==='preflight')f.c.splashTitleReady=false;if(cause==='stale')f.stale();
 assert.equal(f.c.handoffSplashToTitle(7),false);assert.equal(f.c.gameFrame,77);
 assert.equal(f.c.screen,'splash');
});

test('menu rebuild and direct loader5-style completion preserve global counter',async()=>{
 const f=fixture(1,42);const old=f.c.titleMenu;f.c.buildTitleMenu();
 assert.notEqual(f.c.titleMenu,old);assert.equal(f.c.gameFrame,42);
 f.c.titleMenu.completeTitleDismiss();assert.equal(f.c.gameFrame,42);assert.equal(f.c.pendingNativeTitleDismiss,null);
 await f.frame(102855);assert.equal(f.c.gameFrame,43);assert.equal(f.c.titleMenu.state.view,'main');
});

for(const pack of [2,3,4,5,6])test('Pack'+pack+' keeps elapsed gate and no title-Process gameFrame mutation',async()=>{
 const f=fixture(pack,77);assert.equal(f.options[0].getProcessFrame,undefined);
 f.set(103304);assert.equal(f.c.titleMenu.isTitleInputOpen(),false);
 f.set(103305);assert.equal(f.c.titleMenu.isTitleInputOpen(),true);
 await f.frame(103355);assert.equal(f.c.gameFrame,77);
 f.installSplash();assert.equal(f.c.handoffSplashToTitle(7),true);assert.equal(f.c.gameFrame,77);
 await settle();assert.deepEqual(f.errors,[]);
});

// Actual mount, same existing fake DOM fixture; controlled timer is not a game clock.
const domSource=extractHostFunctions(readFileSync(new URL('./native-title-menu-state.test.js',import.meta.url),'utf8'),['fakeDocument']).source;
const domContext=vm.createContext({});vm.runInContext(domSource,domContext);
test('actual refreshGate and its 500ms timer cannot open a stalled Process gate or rebuild focus',async(t)=>{
 t.mock.timers.enable({apis:['setTimeout']});
 const {doc}=domContext.fakeDocument(),container=doc.createElement('div');
 const f=fixture(1,0);
 const mount=mountNativeTitleMenu(doc,container,f.c.titleMenu);f.c.titleMount=mount;
 const stage=mount.element,button=stage.children[0];button.focus();
 const created=doc.created.length;
 try {
  assert.equal(stage.getAttribute('data-title-gate'),'closed');
  f.set(103410);t.mock.timers.tick(TITLE_INPUT_GATE_MS+105);
  assert.equal(stage.getAttribute('data-title-gate'),'closed');assert.equal(f.c.gameFrame,0);
  assert.equal(stage.children[0],button);assert.equal(doc.activeElement,button);assert.equal(doc.created.length,created);
  f.c.gameFrame=9;await f.frame(103410);
  assert.equal(f.c.gameFrame,10);assert.equal(stage.getAttribute('data-title-gate'),'open');
  assert.equal(stage.children[0],button);assert.equal(doc.activeElement,button);assert.equal(doc.created.length,created);
  // Approved ROP1-B21 (S07-02): refreshGate already observed frame 10, so 1001 -> 0 stays open.
  f.c.gameFrame=1001;await f.frame(103460);
  assert.equal(f.c.gameFrame,0);assert.equal(stage.getAttribute('data-title-gate'),'open');
  assert.equal(stage.children[0],button);assert.equal(doc.activeElement,button);assert.equal(doc.created.length,created);
 } finally {mount.unmount();}
});
