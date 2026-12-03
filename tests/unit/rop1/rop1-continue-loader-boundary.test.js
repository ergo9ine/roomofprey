// Consolidated unit suite (1 source file): tests/unit/rop1/rop1-continue-loader-boundary.test.js
import { trackNativeNotebookColor } from '../../../src/game/native-notebook-color.js';
import { isRoomIdle } from '../../../src/game/player-actions.js';
import { GameSession } from '../../../src/game/vm.js';
import { fingerprintOf, loadGame, saveGame, slotKey } from '../../../src/storage/saves.js';
import { createNativeTitleMenu, describeControls, mountNativeTitleMenu } from '../../../src/ui/native-title-menu.js';
import { decideCheckpointContinue, decideNoCheckpointContinue } from '../../../src/ui/native-title-transaction.js';
import { extractHostFunctions } from '../../../tools/rop-audit/rop1-audio-fast-audit.mjs';
import { installHostInputState } from '../../helpers/host-input-source.js';
import { nativeS18 } from '../../helpers/s18-native.js';
import { parse } from 'espree';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

// Actual title callback/Process/load/swap seam; isolated storage and painter IO.
// Not another native execution, browser proof, or rendered pixel comparison.

const app=fs.readFileSync(new URL('../src/app.js',__TESTS_URL),'utf8');
const actual=extractHostFunctions(app,[
 'nativeTitleContinueOwnsInput','reserveNativeTitleContinue','processNativeTitleContinue','titleContinueFlow',
 'frameLoop','nextTickAnchor','gameStep','gameTouchClock','processEffects','nativeMapBgmKey','serviceNativeMapBgm','dispatchTitleKey','dispatchTitleTouch','handleTitleIntent',
 'syncTitleLayer','titleSignature','refreshTitleMount','consumeNativeChoicePoint',
]).source;

// Reuse the established real-save fixture, changing only its final test action
// from immediate load to installing the additional actual functions. No product
// function text is altered. Its existing memory-storage save/VM setup is reused.
const seamUrl=new URL("./unit/rop1/load-host-seam.test.js",__TESTS_URL);
const seam=fs.readFileSync(seamUrl,'utf8');
const ast=parse(seam,{ecmaVersion:'latest',sourceType:'module',range:true});
const setupEnd=ast.body.find(n=>n.type==='FunctionDeclaration'&&n.id.name==='extractedHostFunctions').range[0];
let fixtureSource=ast.body.filter(n=>n.type==='VariableDeclaration'||n.type==='FunctionDeclaration'
 || (n.range[0]<setupEnd&&(n.type==='ForOfStatement'||n.type==='ExpressionStatement')))
 .map(n=>seam.slice(...n.range)).join('\n');
const fixtureAction='vm.runInContext("loadFromSlot(\'manual:0\')", ctx);';
assert.equal(fixtureSource.split(fixtureAction).length,2);
fixtureSource=fixtureSource.replace(fixtureAction,'vm.runInContext(extraSource, ctx);')
 .replaceAll('import.meta.url',JSON.stringify(seamUrl.href));
const makeSeam=new Function('fs','vm','parse','GameSession','trackNativeNotebookColor','isRoomIdle','saveGame','loadGame','fingerprintOf','URL','extraSource',
 `${fixtureSource}\nreturn Object.assign(runCase,{driveIdle});`)(fs,vm,parse,GameSession,trackNativeNotebookColor,isRoomIdle,saveGame,loadGame,fingerprintOf,URL,actual);

const settle=async()=>{for(let i=0;i<8;i++)await Promise.resolve();};
async function fixture(pack=1,mapId=0){
 const f=await makeSeam('title','success'),c=f.ctx;let now=100000,busy=false;const paints=[],errors=[],effects=[];
 if(mapId!==0){
  f.original.enterMap(mapId);makeSeam.driveIdle(f.original);
  assert.equal(f.original.snapshot().mapId,mapId);
  saveGame(c.localStorage,'manual:0',f.original,{fingerprint:c.fingerprint,timerRemainingMs:123456,playtimeMs:7890,mapTitle:'fixture title'});
  f.rawBefore=f.rawBefore.map(([key])=>[key,c.localStorage.getItem(key)]);
 }
 const noop=()=>{};
 Object.assign(c,{GAME_PACK:{id:pack},muted:false,bgmEnabled:true,pendingNativeTitleContinue:null,pendingNativeTitleDismiss:null,titleFrame:9,gameFrame:17,
  titleMount:null,titleMountSig:null,lastTitleSuspended:false,titlePaintBusy:false,titlePaintWanted:false,
  TITLE_CADENCE_MS:50,TITLE_FRAME_COUNT:41,gameTickMs:55,lastTick:100000,lastPlaytimeTick:100000,lastMenuTick:0,lastQuickRetry:0,
  // EventMgr_Render 0x39694 checks the latched point before the event tick.
  // This fixture has no choice owner, but still executes the actual consumer.
  appHidden:false,choiceOwner:null,secondary:null,rankingOverlay:null,exitOverlay:null,miniLoaderOwner:null,pendingRoomTimerResume:null,
  retainedNativePlaytimePaused:false,
  pendingNativeTitleReturn:null,pendingNativeQuickSave:null,pendingNativeMenuOpen:null,pendingScriptBgm:null,
  Date:{now:()=>now},performance:{now:()=>now},monotonicNow:()=>now,requestAnimationFrame:noop,
  titleCheckpoint:{slot:'manual:0',raw:c.localStorage.getItem(slotKey('manual:0'))},decideCheckpointContinue,decideNoCheckpointContinue,
  refreshTitleMount:noop,requestTitlePaint:noop,nativeTitleDismissOwnsInput:()=>false,processNativeTitleDismiss:()=>false,
  syncTitleDestinationMusic:noop,buildTitleMenu:()=>f.events.push('refresh-title'),enterGame:()=>f.events.push('fresh-fallback'),
  processNativeTitleReturn:()=>false,frameErrorOwnsGameplay:()=>false,pendingQuickSaveIsCurrent:()=>false,
  tickTimer:noop,resumeTimer:noop,syncPlacedBank:noop,mapTitleText:()=>null,tickDialogueReveal:()=>false,
  pauseWithBoundary:e=>{throw e;},reportError:e=>errors.push(e),isRoomIdle,
  renderer:{invalidate:()=>f.events.push('invalidate-title')},
  paintTitleMenuOverlay:async()=>{paints.push({owner:'title',frame:c.gameFrame});},drawTitle:async()=>{paints.push({owner:'title',frame:c.gameFrame});},
 });
 installHostInputState(c);
 c.paintOwner.busy=()=>busy;c.minimapController.isOpen=()=>false;
 c.audioOwner.stopBgm=()=>f.events.push('stop-title-music');
 // Media IO remains outside this save/loader seam; the actual host helpers
 // above still run. Audio lifecycle has its own real-owner regressions.
 Object.assign(c.audioOwner,{markRoomTransition:noop,markNativeRoomReturn:noop,serviceNativeBgm:noop,
  snapshot:()=>({bgmKey:null,ok:true})});
 c.renderGame=async token=>{const snap=c.session.snapshot();paints.push({owner:'game',token,frame:c.gameFrame,map:snap.mapId,
  wait:snap.wait,alpha:snap.alpha,fade:snap.fade&&{...snap.fade},playtimeMs:c.playtimeMs});};
 const actualEffects=c.processEffects;c.processEffects=(fx,token)=>{effects.push(...fx.map(e=>({...e})));return actualEffects(fx,token);};
 c.closeTitleMenuSilent=()=>{f.events.push('close-title');c.titleMenu=null;};
 const menu=createNativeTitleMenu({hasCheckpoint:true,checkpointPreview:{mapTitle:'fixture title',playtime:'',route:0},
  endings:[],createdAt:99000,now:()=>now,getProcessFrame:()=>c.gameFrame});
 menu.skipTitleGate();menu.pressKey('ok');menu.pressKey('ok');menu.pressKey('ok');
 assert.equal(menu.state.view,'confirm');c.titleMenu=menu;
 return{...f,c,menu,paints,errors,effects,set:value=>{now=value;},busy:value=>{busy=value;},
  async frame(value){now=value;c.frameLoop(value);await settle();assert.deepEqual(errors,[]);},
  storage:()=>[...f.rawBefore].map(([key])=>[key,c.localStorage.getItem(key)]),
 };
}
const count=(f,name)=>f.events.filter(x=>x===name).length;
const held=f=>({session:f.c.session,request:f.c.request,gameFrame:f.c.gameFrame,lastTick:f.c.lastTick,screen:f.c.screen,
 storage:f.storage(),paintCount:f.paints.length,menu:f.menu.state});

test('continue callback reserves only: live session, request, phase, anchor, storage, display and music remain held',async()=>{
 const f=await fixture(),before=held(f);await f.c.titleContinueFlow();
 assert.equal(f.c.nativeTitleContinueOwnsInput(),true);assert.deepEqual(held(f),before);
 assert.equal(count(f,'validate-load'),0);assert.equal(count(f,'generation'),0);assert.equal(count(f,'stop-title-music'),0);
 const pending=f.c.pendingNativeTitleContinue;
 await f.c.titleContinueFlow();f.c.dispatchTitleKey('ok');f.c.dispatchTitleKey('down');f.c.dispatchTitleTouch(120,255);
 assert.equal(f.c.pendingNativeTitleContinue,pending);assert.deepEqual(held(f),before);
});

test('continue uses the existing title 50ms due anchor, then actual load/swap paints game0 once and ordinary game Process paints1/2',async()=>{
 // Approved ROP1-B133 (S21-V01): title period 50ms deadline is 100050; waits through 100049 and admits at 100050.
 // Subsequent 55ms gameplay periods wait through 100104 and admit at 100105/100160.
 const f=await fixture();await f.c.titleContinueFlow();await f.frame(100049);
 assert.equal(f.c.session,f.original);assert.equal(count(f,'validate-load'),0);assert.equal(f.paints.length,0);assert.equal(f.c.lastTick,100000);
 await f.frame(100050);
 assert.notEqual(f.c.session,f.original);assert.equal(f.c.screen,'game');assert.equal(f.c.pendingNativeTitleContinue,null);
 assert.equal(count(f,'validate-load'),1);assert.equal(count(f,'generation'),1);assert.deepEqual(f.paints.map(p=>p.frame),[0]);
 // Map0 first waits on opcode6 (direct cursor). The single destination
 // EventMgr service consumes that wait and creates fade1; it cannot also
 // service the newly created fade during the same Process.
 assert.equal(f.paints[0].wait,'fade');assert.equal(f.paints[0].alpha,1);
 assert.equal(f.paints[0].playtimeMs,7890,'checkpoint loader6 cannot reset saved playtime like fresh loader6');
 const boundaries=f.effects.filter(e=>e.type==='frameBoundary');assert.equal(boundaries.length,1);
 assert.equal(boundaries[0].kind,6);assert.equal(boundaries[0].phase,'initialized');assert.equal(boundaries[0].reason,'checkpoint-load');
 assert.equal(boundaries[0].destinationRenderOwner,'event');assert.equal(f.effects.some(e=>e.type==='newGame'),false);
 assert.equal(f.effects.filter(e=>e.type==='checkpointLoad').length,1);
 assert.deepEqual(f.storage(),f.rawBefore);
 await f.frame(100104);assert.deepEqual(f.paints.map(p=>p.frame),[0]);
 await f.frame(100105);await f.frame(100160);assert.deepEqual(f.paints.map(p=>p.frame),[0,1,2]);
 assert.deepEqual(f.paints.map(p=>p.alpha),[1,13,31]);
 assert.equal(count(f,'validate-load'),1);assert.equal(count(f,'generation'),1);
});

test('map17 checkpoint first fade is serviced once at loader6 frame0, retaining saved playtime7890',async()=>{
 const f=await fixture(1,17);await f.c.titleContinueFlow();
 await f.frame(100050);await f.frame(100105);await f.frame(100160);
 assert.deepEqual(f.paints.map(p=>p.map),[17,17,17]);
 assert.deepEqual(f.paints.map(p=>p.frame),[0,1,2]);
 assert.deepEqual(f.paints.map(p=>p.alpha),[13,31,58]);
 assert.equal(f.paints[0].playtimeMs,7890);
 assert.equal(f.effects.filter(e=>e.type==='frameBoundary'&&e.reason==='checkpoint-load').length,1);
 assert.equal(f.effects.some(e=>e.type==='newGame'),false);
 assert.equal(count(f,'validate-load'),1);assert.equal(count(f,'generation'),1);
 assert.deepEqual(f.storage(),f.rawBefore);
});

for(const changed of ['valid-replacement','corrupt','deleted'])test(`continue rechecks frozen checkpoint after ${changed} during callback/Process gap`,async()=>{
 const f=await fixture();await f.c.titleContinueFlow();const before=held(f);
 if(changed==='valid-replacement')saveGame(f.c.localStorage,'manual:0',f.original,{fingerprint:f.c.fingerprint,timerRemainingMs:123456,playtimeMs:7891,mapTitle:'replacement title'});
 else if(changed==='corrupt')f.c.localStorage.setItem(slotKey('manual:0'),'{broken');
 else f.c.localStorage.removeItem(slotKey('manual:0'));
 const changedStorage=f.storage();assert.notDeepEqual(changedStorage,before.storage);
 await f.frame(100050);
 assert.equal(f.c.pendingNativeTitleContinue,null);assert.equal(f.c.session,before.session);assert.equal(f.c.request,before.request);
 assert.equal(f.c.gameFrame,before.gameFrame);assert.equal(f.c.screen,'title');
 assert.equal(count(f,'validate-load'),0);assert.equal(count(f,'generation'),0);assert.equal(count(f,'refresh-title'),1);
 assert.equal(count(f,'stop-title-music'),0);assert.equal(f.paints.length,0);
 assert.deepEqual(f.storage(),changedStorage,'reconfirmation cannot rewrite the external storage change');
 // S06-sweep extra: the title-list refresh notice is not frame text, so
 // pack 1 leaves #status unchanged; the rebuild itself is counted above.
 assert.equal(f.messages.filter(message=>message.includes('저장 데이터가 변경')).length,0);
});

for(const barrier of ['hidden','paint-busy','title-paint-busy'])test(`continue reservation survives ${barrier} without early load or paint`,async()=>{
 const f=await fixture();await f.c.titleContinueFlow();const reservation=f.c.pendingNativeTitleContinue;
 if(barrier==='hidden')f.c.appHidden=true;else if(barrier==='title-paint-busy')f.c.titlePaintBusy=true;else f.busy(true);
 await f.frame(100050);assert.equal(f.c.session,f.original);assert.equal(count(f,'validate-load'),0);assert.equal(f.paints.length,0);
 assert.equal(f.c.pendingNativeTitleContinue,reservation);
 if(barrier==='hidden')f.c.appHidden=false;else if(barrier==='title-paint-busy')f.c.titlePaintBusy=false;else f.busy(false);
 await f.frame(100100);assert.notEqual(f.c.session,f.original);assert.equal(count(f,'validate-load'),1);assert.deepEqual(f.paints.map(p=>p.frame),[0]);
});

for(const stale of ['menu','request','screen','gate'])test(`continue cancels stale ${stale} ownership without loading storage or swapping`,async()=>{
 const f=await fixture();await f.c.titleContinueFlow();
 if(stale==='menu')f.c.titleMenu=createNativeTitleMenu({hasCheckpoint:false,endings:[]});
 if(stale==='request')f.c.request++;
 if(stale==='screen')f.c.screen='game';
 if(stale==='gate')f.c.gate.isCurrent=()=>false;
 f.set(100050);f.c.processNativeTitleContinue(100050);
 assert.equal(f.c.pendingNativeTitleContinue,null);assert.equal(f.c.session,f.original);
 assert.equal(count(f,'validate-load'),0);assert.equal(count(f,'generation'),0);assert.deepEqual(f.storage(),f.rawBefore);assert.equal(f.paints.length,0);
});

for(const pack of [2,3,4,5,6])test(`Pack${pack} continue retains immediate validated load/swap, without a Pack1 pending reservation`,async()=>{
 const f=await fixture(pack);await f.c.titleContinueFlow();
 assert.equal(f.c.pendingNativeTitleContinue,null);assert.notEqual(f.c.session,f.original);assert.equal(count(f,'validate-load'),1);
 assert.equal(count(f,'generation'),1);assert.deepEqual(f.paints.map(p=>p.frame),[0]);assert.deepEqual(f.storage(),f.rawBefore);
});

for(const failureAt of ['confirm','process','loader'])test(`ROP1-B56: a checkpoint read failure at ${failureAt} after preview keeps the title and prior progress for retry`,async()=>{
 // NewGameSub_KeyPressed 0x5a254..0x5a270 reserves loader6 without rereading;
 // GameData_LoadGame 0x3bd08 -> 0x3be20..0x3be30 selects map105 on read failure.
 // Approved ROP1-B56 rejects that silent opening and keeps the frozen preview.
 const f=await fixture(),c=f.c,read=c.localStorage.getItem.bind(c.localStorage);
 const before=held(f),bytes=f.storage(),playtime=c.playtimeMs;let reads=0;
 c.localStorage.getItem=key=>{
  reads++;
  if(failureAt==='confirm'||(failureAt==='process'&&reads>=2)||(failureAt==='loader'&&reads>=3))throw Error('late checkpoint read failure');
  return read(key);
 };
 await c.titleContinueFlow();
 if(failureAt==='confirm'){
  assert.equal(c.pendingNativeTitleContinue,null,'a failed confirmation read reserves nothing');
 }else{
  assert.ok(c.pendingNativeTitleContinue,'Continue still reserves the native loader');
  await f.frame(100050);
  assert.equal(c.pendingNativeTitleContinue,null,'the failed loader releases its reservation');
 }
 assert.equal(c.screen,'title');assert.equal(c.session,before.session);assert.equal(c.request,before.request);
 assert.equal(c.playtimeMs,playtime);assert.equal(count(f,'generation'),0);assert.equal(count(f,'refresh-title'),0);
 assert.equal(count(f,'validate-load'),failureAt==='loader'?1:0);assert.deepEqual(f.paints,[]);
 c.localStorage.getItem=read;
 assert.equal(c.gameFrame,before.gameFrame,'no frame advance');
 assert.deepEqual(c.titleMenu.state,before.menu,'the frozen confirmation is unchanged');
 assert.deepEqual(f.storage(),bytes,'read failure never deletes or rewrites the checkpoint');
 assert.ok(f.messages.some(m=>m.startsWith('불러오기 실패:')),'the failed read is reported');
 await c.titleContinueFlow();
 assert.ok(c.pendingNativeTitleContinue,'a retry can reserve the same frozen checkpoint');
 await f.frame(100100);
 assert.equal(c.screen,'game');assert.equal(c.session.snapshot().mapId,0);assert.equal(c.playtimeMs,7890);
});

for(const pack of [2,3,4,5,6])test(`S15-V02: Pack${pack} still refreshes a represented checkpoint when its read fails`,async()=>{
 const f=await fixture(pack),before=held(f);
 f.c.localStorage.getItem=()=>{throw Error('late checkpoint read failure');};
 await f.c.titleContinueFlow();
 assert.equal(f.c.screen,'title');assert.equal(f.c.session,before.session);assert.equal(f.c.request,before.request);
 assert.equal(count(f,'refresh-title'),1);assert.equal(count(f,'validate-load'),0);assert.equal(f.c.pendingNativeTitleContinue,null);
});

for(const failureAt of ['confirm','process'])test(`ROP1-B56: denied Storage property at ${failureAt} after preview keeps the title`,async()=>{
 const f=await fixture(),c=f.c,storage=c.localStorage,bytes=f.storage(),playtime=c.playtimeMs,before=held(f);let denied=false;
 Object.defineProperty(c,'localStorage',{configurable:true,get(){if(denied)throw Error('Storage property denied');return storage;}});
 if(failureAt==='confirm'){
  denied=true;await c.titleContinueFlow();assert.equal(c.pendingNativeTitleContinue,null);
 }else{
  await c.titleContinueFlow();assert.ok(c.pendingNativeTitleContinue);
  denied=true;await f.frame(100050);assert.equal(c.pendingNativeTitleContinue,null);
 }
 assert.equal(c.screen,'title');assert.equal(c.session,f.original);assert.equal(c.playtimeMs,playtime);
 assert.equal(count(f,'generation'),0);assert.deepEqual(f.paints,[]);
 denied=false;
 assert.equal(c.gameFrame,before.gameFrame,'no frame advance');
 assert.deepEqual(c.titleMenu.state,before.menu,'the frozen confirmation is unchanged');
 assert.deepEqual(f.storage(),bytes,'the denied read never rewrites the checkpoint');
 assert.ok(f.messages.some(m=>m.startsWith('불러오기 실패:')));
});

for(const failureAt of [1,2])test(`ROP1-B56: transient failure on identity read ${failureAt} keeps the title and allows a retry`,async()=>{
 const f=await fixture(),c=f.c,read=c.localStorage.getItem.bind(c.localStorage);let reads=0;
 c.localStorage.getItem=key=>{if(++reads===failureAt)throw Error('transient read failure');return read(key);};
 await c.titleContinueFlow();
 if(failureAt===1){
  assert.equal(c.pendingNativeTitleContinue,null);
 }else{
  assert.ok(c.pendingNativeTitleContinue);await f.frame(100050);assert.equal(c.pendingNativeTitleContinue,null);
 }
 assert.equal(c.screen,'title');assert.equal(c.session,f.original);assert.equal(c.playtimeMs,4500);
 assert.equal(count(f,'generation'),0);assert.equal(count(f,'validate-load'),0);assert.deepEqual(f.paints,[]);
 assert.ok(f.messages.some(m=>m.startsWith('불러오기 실패:')));
 c.localStorage.getItem=read;await c.titleContinueFlow();assert.ok(c.pendingNativeTitleContinue);
 await f.frame(100100);assert.equal(c.screen,'game');assert.equal(c.session.snapshot().mapId,0);assert.equal(c.playtimeMs,7890);
});

const domSource=extractHostFunctions(fs.readFileSync(new URL("./unit/rop1/native-title-menu-state.test.js",__TESTS_URL),'utf8'),['fakeDocument']).source;
const control=(node,id)=>node.getAttribute?.('data-control')===id?node:(node.children??[]).map(child=>control(child,id)).find(Boolean);
async function mounted(){const f=await fixture();vm.runInContext(domSource,f.c);const {doc}=f.c.fakeDocument(),layer=doc.createElement('div');
 Object.assign(f.c,{document:doc,ensureTitleLayer:()=>layer,mountNativeTitleMenu,console:{error:e=>f.errors.push(e)}});
 // Restore the actual mount refresher after the minimal non-DOM fixture setup.
 vm.runInContext(extractHostFunctions(app,['refreshTitleMount']).source,f.c);f.c.syncTitleLayer();assert.deepEqual(f.errors,[]);return{...f,doc,layer};}

test('actual mounted continue button reserves once and a repeated retained click cannot load before Process',async()=>{
 const f=await mounted(),button=control(f.c.titleMount.element,'continue-0');assert.ok(button);button.click();await settle();
 assert.equal(f.c.nativeTitleContinueOwnsInput(),true);const reservation=f.c.pendingNativeTitleContinue;
 button.click();await settle();assert.equal(f.c.pendingNativeTitleContinue,reservation);assert.equal(count(f,'validate-load'),0);
 await f.frame(100050);assert.equal(count(f,'validate-load'),1);assert.equal(count(f,'generation'),1);
});

for(const replaced of ['menu','screen'])test(`detached old mounted continue button cannot load after ${replaced} replacement`,async()=>{
 const f=await mounted(),button=control(f.c.titleMount.element,'continue-0');assert.ok(button);f.c.titleMount.unmount();f.c.titleMount=null;
 if(replaced==='menu')f.c.titleMenu=createNativeTitleMenu({hasCheckpoint:false,endings:[]});else f.c.screen='game';
 f.c.syncTitleLayer();button.click();await settle();assert.equal(f.c.pendingNativeTitleContinue,null);assert.equal(count(f,'validate-load'),0);assert.equal(f.c.session,f.original);
});

// LoadFrame_setLoadWhat(6) 0x4d548 -> LoadFrame_SetElementFunc 0x4d4ec:
// MainFrame_NullKey 0x4d978 owns both keys until loading finishes. The
// point dispatchers 0x4d980/0x4d9a8 use checkPointCancel 0x4dc94 and
// NullPoint 0x4d97c; a cancel-zone press sends -16 to NullKey. The
// asynchronous browser image decode must keep that same input boundary.
test('INT-09: APK loader6 routes cancel touch through NullKey and discards all input',()=>{
 assert.deepEqual(nativeS18('loader_input'),{
  keys:['0x4d978','0x4d978'],pointPress:'0x4dc94',pointRelease:'0x4d97c',
  cancelKeys:[-16],releasedPoints:[[200,300]],unchanged:true,
 });
});

async function decodingTitle(){
 const f=await mounted(),c=f.c;let resolve,reject;
 c.minigameTimerStrip=()=>null;c.mgTimerStripTask=new Promise((yes,no)=>{resolve=yes;reject=no;});
 const button=control(c.titleMount.element,'continue-0'),cancel=control(c.titleMount.element,'cancel');
 const [x,y,w,h]=describeControls(f.menu.state).find(item=>item.id==='cancel').rect;
 button.click();await settle();const owner=c.pendingNativeTitleContinue;
 await f.frame(100050);
 return{...f,button,cancel,point:[x+w/2,y+h/2],owner,
  async finish(failed=false){f.set(100065);if(failed)reject(Error('decode failed'));else resolve({});await settle();},
 };
}

for(const failed of [false,true])test(`INT-09: pending decode keeps loader input through ${failed?'failure':'success'}`,async()=>{
 const f=await decodingTitle(),c=f.c,before=f.menu.state;
 try{
  assert.equal(c.frameLoop.nativeTimer.busy,true);assert.equal(c.nativeTitleContinueOwnsInput(),true);
  assert.equal(c.pendingNativeTitleContinue,f.owner);assert.equal(c.titleMount.element.getAttribute('inert'),'');
  c.dispatchTitleKey('cancel');c.dispatchTitleKey('cancel');c.dispatchTitleKey('ok');
  c.dispatchTitleTouch(...f.point);f.cancel.click();f.button.click();
  f.cancel.dispatchKey({key:'Escape',target:f.cancel,preventDefault(){this.defaultPrevented=true;},stopPropagation(){this.cancelBubble=true;}});
  await c.titleContinueFlow();
  assert.equal(c.processNativeTitleContinue(100055),true);
  await f.frame(100055);
  assert.deepEqual(f.menu.state,before);assert.equal(c.session,f.original);assert.equal(c.screen,'title');
  assert.equal(c.pendingNativeTitleContinue,f.owner);assert.equal(count(f,'validate-load'),1);
  assert.equal(count(f,'generation'),0);assert.equal(f.paints.length,0);
 }finally{await f.finish(failed);}
 assert.equal(c.screen,'game');assert.equal(c.pendingNativeTitleContinue,null);assert.equal(c.nativeTitleContinueOwnsInput(),false);
 assert.equal(c.frameLoop.nativeTimer.busy,false);assert.equal(count(f,'validate-load'),1);assert.equal(count(f,'generation'),1);
 assert.deepEqual(f.paints.map(p=>({owner:p.owner,frame:p.frame})),[{owner:'game',frame:0}]);
 assert.equal(c.timerRun.remainingMs,123441);assert.equal(c.timerRun.bankedElapsedMs,15);
 assert.deepEqual(f.storage(),f.rawBefore);assert.deepEqual(f.errors,[]);
});

for(const stale of ['request','session','menu','screen','gate','new-owner'])test(`INT-09: ${stale} invalidates the pending decoded load without replacing its successor`,async()=>{
 const f=await decodingTitle(),c=f.c;let successor=null;
 if(stale==='request')c.request++;
 if(stale==='session')c.session={replacement:true};
 if(stale==='menu')c.titleMenu=createNativeTitleMenu({hasCheckpoint:false,endings:[]});
 if(stale==='screen')c.screen='game';
 if(stale==='gate')c.gate.isCurrent=()=>false;
 if(stale==='new-owner'){
  c.pendingNativeTitleContinue=null;c.reserveNativeTitleContinue('manual:0');successor=c.pendingNativeTitleContinue;
  assert.notEqual(successor,f.owner);
 }
 const session=c.session,menu=c.titleMenu,request=c.request,screen=c.screen;
 await f.finish();
 assert.equal(c.session,session);assert.equal(c.titleMenu,menu);assert.equal(c.request,request);assert.equal(c.screen,screen);
 assert.equal(c.pendingNativeTitleContinue,successor);assert.equal(count(f,'validate-load'),1);
 assert.equal(count(f,'generation'),0);assert.equal(f.paints.length,0);assert.deepEqual(f.storage(),f.rawBefore);
 assert.equal(c.frameLoop.nativeTimer.busy,false);assert.deepEqual(f.errors,[]);
});

test('INT-09: synchronous load preflight failure releases the title input owner',async()=>{
 const f=await mounted(),c=f.c;
 control(c.titleMount.element,'continue-0').click();await settle();
 c.currentProfile=()=>{throw Error('profile unavailable');};await f.frame(100050);
 assert.equal(c.pendingNativeTitleContinue,null);assert.equal(c.nativeTitleContinueOwnsInput(),false);
 assert.equal(c.session,f.original);assert.equal(c.screen,'title');assert.equal(count(f,'generation'),0);
 c.dispatchTitleKey('cancel');assert.equal(f.menu.state.view,'new');
});
