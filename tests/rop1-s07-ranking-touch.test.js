import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createNativeNetworkMenu, mountNativeNetworkMenu, networkOptionRectsForPack } from '../src/ui/native-network-menu.js';
import { rop1DisplayGeometry, rop1DisplayPoint } from '../src/render/rop1-display.js';
import { menuDocument } from './helpers/s11-menu-dom.js';
import { hostContext, settle } from './helpers/s07-host.js';

const menu = () => createNativeNetworkMenu({ packId: 1, deferTouch: true });
const paint = controller => controller.commitPaint({ ...controller.paintIdentity(), netState: controller.paintState?.netState ?? controller.state.netState });

// NetMenu_OnMsgOpen0x58790 installs PointXY. MainFrame_setTouchPoint0x4df20
// only latches. NetMenu_Render0x5881c/0x589d8 checks it BEFORE choosing the page;
// NetMenu_checkTouchPoint0x58378..0x583a8 uses state0 mask0x1c01 (any point OK).
test('S07-V01: state0 touch then LEFT opens consentYES only at Render', () => {
  const c = menu(); c.touch(10, 10);
  assert.equal(c.state.netState, 0); c.pressKey('left');
  assert.equal(c.state.sel, 0); assert.equal(c.paintState.netState, 1);
  paint(c); assert.equal(c.state.netState, 1); assert.equal(c.state.sel, 0);
});

test('S07-V01: option touch uses Render-time selection, first positive point, and one consumption', () => {
  const c = menu(); c.pressKey('ok');
  const [x,y] = networkOptionRectsForPack(1)[0];
  c.touch(x+1, y+1); assert.equal(c.state.netState, 1);
  c.touch(150, y+1); c.pressKey('left');
  const stale = {...c.paintIdentity()}; c.invalidate(); c.commitPaint(stale);
  assert.equal(c.state.sel, 1);
  paint(c); assert.equal(c.state.sel, 0); assert.equal(c.state.netState, 1);
  assert.equal(c.consumePaintIntent(), null);
  // Approved ROP1-B20 (S06-07): deferred pack-1 ranking keeps pending X>=0.
  c.touch(0, 10); c.touch(x+1, y+1); paint(c);
  assert.equal(c.state.netState, 1, 'X=0 is not replaced by the later option');
  assert.equal(c.consumePaintIntent(), null);
  paint(c); assert.equal(c.consumePaintIntent(), null);
});

test('S07-V01: Pack2 retains immediate touch handling even when deferred mode is requested', () => {
  const c = createNativeNetworkMenu({packId:2, deferTouch:true});
  c.touch(10,10); assert.equal(c.state.netState,1);
});

test('S07-V01: a masked loading-page point cannot invalidate its unchanged loading plan', () => {
  let reads=0;
  const c=createNativeNetworkMenu({packId:1,deferTouch:true,readLocalRank(){reads++;return null;}});
  const first={...c.paintIdentity(),netState:5};
  c.touch(120,200);c.commitPaint(first);
  assert.equal(c.state.netState,0);assert.equal(reads,1);assert.equal(c.consumePaintIntent(),null);
  paint(c);assert.equal(c.state.netState,0);assert.equal(reads,1);
});

// Approved ROP1-B133 (S21-V01): period-50 title ranking waits for deadline (1050, then 1100), not deadline-9.
test('S07-V01/B133: the host schedules ranking Renders after its summary page', async () => {
  const controller = menu(), pages = [];
  let now = 1000;
  const c = hostContext(['frameLoop','nextTickAnchor'], {
    GAME_PACK:{id:1},screen:'title',request:7,appHidden:false,lastTick:1000,
    gameFrame:12,TITLE_CADENCE_MS:50,titleMount:null,titleMenu:{state:{view:'main'}},
    rankingOverlay:{controller,needsSummaryPaint:false},requestAnimationFrame(){},
    // MIDASKernelManager::currentTime 0x690b8 reads ftime for timer samples.
    Date:{now:()=>now},
    gameTouchClock:()=>now,
    processNativeTitleContinue(){return false;},processNativeTitleDismiss(){},
    paintRankingOverlay:async()=>{pages.push(controller.paintState.netState);paint(controller);},
    paintTitleMenuOverlay:async()=>{},reportError(error){throw error;},
  });
  controller.touch(10,10);controller.pressKey('left');
  // MIDASKernelManager::timerLoop 0x6913c/0x69220..0x69224 admits
  // now+10 > deadline natively; B133 waits for deadline. MyTimer_setTimerAfterPaint
  // 0x56778 rearms from the scheduled boundary; timerCB 0x56898 renders every admitted frame.
  const frame = async time => { now=time;c.frameLoop(time);await settle(); };
  await frame(1039);assert.deepEqual(pages,[]);
  await frame(1040);assert.deepEqual(pages,[],'equality still waits');
  await frame(1041);assert.deepEqual(pages,[],'B133: deadline-9 waits');
  await frame(1050);assert.deepEqual(pages,[1]);
  assert.equal(controller.state.netState,1);assert.equal(controller.state.sel,0);
  await frame(1099);assert.deepEqual(pages,[1],'no duplicate render before rearm');
  await frame(1100);assert.deepEqual(pages,[1,1],'summary input does not disable later renders');
  assert.equal(c.gameFrame,14,'one Process for each accepted Render');
});

test('INT-L7: actual APK timer admits the ranking boundary and clamps repaint work', () => {
  // Executes timerLoop 0x690ec and MyTimer_setTimerAfterPaint 0x56778.
  // The helper resolves the checkout binary and dependencies without scratch
  // or an inherited PYTHONPATH, just like run-native-elf.mjs.
  const env={...process.env};delete env.PYTHONPATH;
  const output=execFileSync(process.execPath,['../../scripts/run-python.mjs','l7-native-timer.py'],
    {cwd:new URL('helpers/',import.meta.url),env,encoding:'utf8',timeout:120000,windowsHide:true});
  const native=JSON.parse(output);
  assert.deepEqual(native.boundary,[
    {now:1039,admitted:false},{now:1040,admitted:false},{now:1041,admitted:true},
    {now:1049,admitted:true},{now:1050,admitted:true},{now:1100,admitted:true},
  ]);
  assert.deepEqual(native.afterPaint,[
    {elapsed:0,delay:50},{elapsed:5,delay:45},{elapsed:20,delay:30},
    {elapsed:21,delay:30},{elapsed:75,delay:30},
  ]);
});

test('S07-V01: the real title host installs deferred ranking input', () => {
  const layer={querySelector(){return null;}}, received=[];
  const c=hostContext(['openRankingOverlay'], {
    GAME_PACK:{id:1},screen:'title',titleMenu:{},rankingOverlay:null,request:7,
    gate:{isCurrent:()=>true},nativeRankReadPending:false,localStorage:{},loadRank:()=>null,
    createNativeNetworkMenu(options){received.push(options);return createNativeNetworkMenu(options);},
    ensureRankingLayer:()=>layer,mountNativeNetworkMenu:()=>({}),document:{},
    closeExitOverlay(){},audioOwner:{stopBgm(){}},playingBgmKey:null,bgmPlayOk:false,
    lastPanelSig:null,syncChrome(){},paintRankingOverlay(){},notify(error){throw Error(error);},
  });
  assert.equal(c.openRankingOverlay(),true);
  assert.equal(received[0].deferTouch,true);
  c.rankingOverlay.controller.touch(10,10);
  assert.equal(c.rankingOverlay.controller.state.netState,0);
});

test('S07-V01: the actual ranking painter projects the new page and commits only its accepted input', async () => {
  const controller=menu(),pages=[],music=[];
  let status='stale',closed=0;
  const c=hostContext(['paintRankingOverlay'], {
    GAME_PACK:{id:1},screen:'title',request:7,gate:{isCurrent:()=>true},
    rankingOverlay:{controller,token:7,mount:{refresh(){},unmount(){closed++;}},layer:{}},
    networkMenuPlan:state=>({...state}),sprites:new Map(),getNetworkText(){},getRtcm(){},
    renderer:{font:{drawGlyph(){}}},notify(error){throw Error(error);},
    prepareAndPaintNetwork:async(_renderer,_assets,plan)=>{pages.push(plan.netState);return status;},
    pushTerminalReceipt(){},createTerminalReceipt:value=>value,
    ensureTrack:key=>music.push(key),lastPanelSig:null,syncChrome(){},requestTitlePaint(){},focusTitleSelection(){},
  });
  controller.touch(10,10); await c.paintRankingOverlay(7);
  assert.equal(controller.state.netState,0,'stale receipt retains the latched point');
  status='painted'; await c.paintRankingOverlay(7);
  assert.deepEqual(pages,[1,1]);assert.equal(controller.state.netState,1);
  controller.pressKey('left');controller.touch(150,227);
  await c.paintRankingOverlay(7);
  assert.equal(closed,1);assert.equal(c.rankingOverlay,null);assert.deepEqual(music,['bgm:8']);
});

// FixedRenderGeometry.touchX/Y DEX0x3c4f8/0x3c548 keeps the float margin while
// ARM64 display-fit 0x1a9ec0 truncates it for the draw quad. Approved
// ROP1-B86 (S22-R3-01-net) makes the ranking press project through the draw
// origin, so a drawn row and its touch row always coincide.
test('S22-R3-01-net: mounted ranking press projects through the draw origin', () => {
  const { doc, layer } = menuDocument();
  const controller = menu();
  const geometry = rop1DisplayGeometry(391, 845);
  const split = Object.freeze({ ...geometry, drawX: geometry.marginX + 20, drawY: geometry.marginY + 4 });
  const touches = [];
  const touch = controller.touch.bind(controller);
  controller.touch = (x, y) => { touches.push({ x, y }); return touch(x, y); };
  mountNativeNetworkMenu(doc, layer, controller, {
    pointForEvent: event => rop1DisplayPoint(event, split, { left: 0, top: 0, width: 391, height: 845 }),
  });
  layer.children[0].fire('pointerdown', { button: 0, pointerId: 3, clientX: 100, clientY: 400 });
  // drawX=20, drawY=100.6666: (100-20)/1.6291667=49.1 -> 49,
  // (400-100.6666)/1.6291667=183.7 -> 183. The float margins would give 61/186.
  assert.deepEqual(touches, [{ x: 49, y: 183 }]);
});
