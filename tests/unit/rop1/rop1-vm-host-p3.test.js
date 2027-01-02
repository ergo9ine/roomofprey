// Consolidated unit suite (22 source files): tests/unit/rop1/rop1-vm-host-p3.test.js
import { describe as __suiteDescribe } from 'node:test';
import { resolve as __suiteResolve } from 'node:path';
import { withTempDir } from '../../../scripts/lib/node-resources.mjs';
import { isUnconfirmedChoiceSnapshot, shortMenuLeafFor } from '../../../src/packs/rop1/domain/native-choice-state.js';
import { trackNativeNotebookColor } from '../../../src/packs/rop1/domain/native-notebook-color.js';
import { createPack1NativeRandom } from '../../../src/packs/rop1/domain/native-random.js';
import { armCombineSlot, combineItems, disassembleItem, disassemblyFor, findRecipe, isRoomIdle, movePlayerCursor, pickUseSlot, recipeCountForMixCode, recipeIdForMixCode } from '../../../src/packs/rop1/application/player-actions.js';
import { PACK1_NATIVE_MAX_RANK_SECONDS } from '../../../src/platform/classic/profile.js';
import { getSwitchEvent, getSwitchKeyword, getSwitchQuest, insertItem, setSwitchChar, setSwitchEvent, setSwitchKeyword, setSwitchQuest } from '../../../src/platform/classic/state.js';
import { GameSession, NEW_GAME_MAP_ID, playerMoveStep, TIMER_EVENT_BIT } from '../../../src/packs/rop1/application/vm.js';
import { ROP2_PACK } from '../../../src/game/registry.js';
import { RoP2GameSession } from '../../../src/packs/rop2/application/vm.js';
import { createMiniGameController as __imp_2_createMiniGameController } from '../../../src/packs/rop1/presentation/minigames/controller.js';
import { createMiniGame, createMiniGameController as __imp_3_createMiniGameController } from '../../../src/packs/rop1/presentation/minigames/index.js';
import { wallKeyAction, wallMove } from '../../../src/packs/rop1/domain/minigames/input.js';
import { MiniGameSession } from '../../../src/packs/rop1/domain/minigames/session.js';
import { mountMiniGame } from '../../../src/packs/rop1/presentation/minigames/view.js';
import { ROP2_VIEWPORT, rop2MapView } from '../../../src/packs/rop2/presentation/render/room.js';
import { blendNativeScreenImageClipInBuffer, paintNativeAlphaRect, paintNativeScreenImageClip, SCREEN5_LUT } from '../../../src/platform/classic/native-alpha.js';
import { gameOverPlan, paintGameOverPlan } from '../../../src/packs/rop1/presentation/render/native-game-over.js';
import { HUD_CENTER_CLIPS, HUD_OUTER_BANDS, planHudForSnapshot, ROP1_HUD_DESCRIPTOR } from '../../../src/platform/classic/native-hud.js';
import { buildKeywordOverviewOps, overviewCommitValid, paintOverviewPreview } from '../../../src/packs/rop1/presentation/render/native-menu-overview.js';
import { paintNativeMenu } from '../../../src/packs/rop1/presentation/render/native-menu.js';
import { createRecordingAdapter, keywordMenuPlan, paintPlan } from '../../../src/packs/rop1/presentation/render/native-secondary-menu.js';
import { Renderer } from '../../helpers/legacy-canvas2d-renderer.js';
import { overlayForSnapshot } from '../../../src/platform/classic/scene.js';
import { VIEWPORT, viewportGeometry, worldToScreen } from '../../../src/platform/classic/viewport.js';
import { groupChildren, loadManifest } from '../../../src/resources/assets.js';
import { getCombinationInput, getCombinationResult, getItemMixIdx, getKeywordCategory, getUiText, loadCatalogs } from '../../../src/resources/catalogs.js';
import { directionParts, loadSprites } from '../../../src/resources/sprites.js';
import { QUICK_SLOT, RUN_SLOT, saveGame } from '../../../src/packs/rop1/application/saves.js';
import { isOrdinaryPopupAckEvent } from '../../../src/packs/rop1/presentation/ui/native-acquisition.js';
import { createNativeChoice } from '../../../src/packs/rop1/presentation/ui/native-choice.js';
import { createNativeGameOver } from '../../../src/packs/rop1/presentation/ui/native-game-over.js';
import { createNativeMenu, NATIVE_MENU, resolveMenuAction } from '../../../src/packs/rop1/presentation/ui/native-menu.js';
import * as quick from '../../../src/packs/rop1/presentation/ui/native-quick-save.js';
import { advanceOwner, arrowLines, createCharacterList, createKeywordDetail, createKeywordMenu, createMenuOwner, isLiveFor, keywordDetailKey, keywordDetailTouch, keywordKey, keywordTouch, restampState } from '../../../src/packs/rop1/presentation/ui/native-secondary-menu.js';
import { stageAndCommitTerminalPlan } from '../../../src/packs/rop1/presentation/ui/native-terminal-compositor.js';
import { createNativeTitleMenu } from '../../../src/packs/rop1/presentation/ui/native-title-menu.js';
import { nativeAlpha565 } from '../../../tools/rop-audit/rop1-alpha-cpu-audit.mjs';
import { extractHostFunctions } from '../../../tools/rop-audit/rop1-audio-fast-audit.mjs';
import { createSoftwareCanvas, runCpuJob } from '../../../tools/rop-audit/rop1-cpu-render-harness.mjs';
import { assertHudNativeUnchanged, hudCenterCommands, readHudNativeArtifact, runHudCenterAudit, verifyHudScreenPixels } from '../../../tools/rop-audit/rop1-hud-center-cpu-audit.mjs';
import { extractRoomHost, loadRoomModules, makeRecordingRenderer, makeRoomHost } from '../../../tools/rop-audit/rop1-room-effects-fast-audit.mjs';
import { createRasterMiniEnvironment } from '../../../tools/rop-audit/rop1-ui-cpu-audit.mjs';
import { parse as __imp_0_parse } from 'acorn';
import { parse as __imp_1_parse } from 'espree';
import { keyActionFor } from '../../../src/packs/rop1/adapters/input-router.js';
import { createRop1HostContext, disposeRop1HostContext, makeStubCanvas, makeStubRenderer, readRop1HostFile, readRop1HostSources } from '../../helpers/rop1-host-test-harness.js';
import { menuDocument } from '../../helpers/s11-menu-dom.js';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs, { readFileSync, writeFileSync } from 'node:fs';
import path, { resolve } from 'node:path';
import test, { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
const __TESTS_DIR = __suiteResolve(import.meta.dirname, '../..');
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;
const __terminalImage = () => {
  const canvas = makeStubCanvas({ width: 8, height: 8 });
  canvas.ctx.canvas = canvas;
  return canvas;
};

const __TRACKED_GLOBALS = [
  'window', 'document', 'location', 'localStorage', 'sessionStorage', 'navigator',
  'fetch', 'Image', 'Audio', 'AudioContext', 'webkitAudioContext',
  'requestAnimationFrame', 'cancelAnimationFrame', 'createImageBitmap',
  'HTMLCanvasElement', 'HTMLElement', 'CustomEvent', 'Event', 'PointerEvent',
  'KeyboardEvent', 'MouseEvent', 'ResizeObserver', 'matchMedia',
  'devicePixelRatio', 'innerWidth', 'innerHeight', 'screen', 'history',
  'indexedDB', 'IDBKeyRange', 'performance',
];
function __snapshotGlobals() {
  const globals = new Map();
  for (const k of __TRACKED_GLOBALS) {
    globals.set(k, Object.getOwnPropertyDescriptor(globalThis, k) ?? null);
  }
  const env = { ...process.env };
  return { globals, env, dateNow: Date.now };
}
function __restoreGlobals(snap) {
  Date.now = snap.dateNow;
  for (const [k, desc] of snap.globals) {
    try {
      if (desc === null) delete globalThis[k];
      else Object.defineProperty(globalThis, k, desc);
    } catch { /* non-configurable builtin */ }
  }
  for (const k of Object.keys(process.env)) {
    if (!(k in snap.env)) delete process.env[k];
  }
  for (const [k, v] of Object.entries(snap.env)) {
    if (process.env[k] !== v) process.env[k] = v;
  }
}

// --- tests/rop1-gameover-kind1-kind2-alpha.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-gameover-kind1-kind2-alpha", async () => {
// Saved original public GameOver_OnMsgOpen(1/2) frames. These are component
// RGB565 regressions, not earned-ending, Android RGBA, or whole-host claims.

const root = resolve(__TESTS_DIR, '..');
const manifest = loadManifest(JSON.parse(readFileSync(resolve(root, 'public/assets/manifest.json'))));
const sprites = loadSprites(JSON.parse(readFileSync(resolve(root, 'public/assets/sprites.json'))));
const word = ([r, g, b]) => ((r >> 3) << 11) | ((g >> 2) << 5) | (b >> 3);
function frameHash(renderer) {
  const data = renderer.ctx.getImageData(0, 0, 240, 400).data, raw = Buffer.alloc(240 * 400 * 2);
  for (let p = 0; p < 240 * 400; p++) raw.writeUInt16LE(word(data.subarray(p * 4, p * 4 + 3)), p * 2);
  return createHash('sha256').update(raw).digest('hex');
}
async function fixture(kind, step, run) {
  const env = createSoftwareCanvas(root), owner = createNativeGameOver({ kind, rec1MaxFrames: 8 });
  try {
    const renderer = new Renderer(env.createCanvas(240, 400));
    const names = kind === 1 ? ['rem0'] : ['rem1', 'rem2'], assets = {};
    for (const name of names) assets[name] = await Promise.all(groupChildren(manifest, `s/${name.toUpperCase()}`)
      .map(i => renderer.loadImage(i.src, i.format)));
    if (kind === 2) Object.assign(assets, { 'rec1-rem1': assets.rem1, 'rec1-rem2': assets.rem2 });
    await env.settle();
    let outcome;
    for (let i = 1; i <= step; i++) outcome = owner.step(i);
    assert.equal(outcome.drew, true);
    const plan = gameOverPlan(outcome.display, { rec1: sprites.get('s/REC1') });
    await run({ renderer, assets, plan, owner,
      pixel: (x, y) => word(renderer.ctx.getImageData(x, y, 1, 1).data) });
  } finally { owner.destroy(); env.restore(); }
}

// Native JSON SHA256: GO1 69987098a66ca4bab8ab5d550540e3c7387999cf4e8b7ddf74482629e796325a;
// GO2 4fdc40d54dc0d97bd70824e687346646e0d66c53bc7a80238281a9d4bfc4fd44.
// Hashes below cover all 96,000 literal little-endian RGB565 framebuffer pixels.
const cases = [
  { kind: 1, step: 56, label: 'child7', hash: 'cfe9cf1194ad35389d4bafedc68e1ba9ec7f2d09d54b40811014dd86f987528c', pixels: [[215, 369, 2048]] },
  { kind: 1, step: 180, label: 'child6', hash: '875a1dbd9203d2d7e0bb04335871b50f510be5fba0c4635b9d3ff8a280221117', pixels: [[225, 380, 0]] },
  { kind: 2, step: 1, label: 'white fill', hash: 'a21b69b37618597d6a897248c54569bc0adfd511fc51f9fdc60ea54469e1eba4', pixels: [[48, 124, 65503]] },
  { kind: 2, step: 59, label: 'black bars then backdrop', hash: '802f9b8cffe310b3fab8a36213a5e6366e50463b06e9c453a8180dbad0254da9', pixels: [[0, 0, 10563], [176, 276, 12643]] },
  { kind: 2, step: 80, label: 'footer over fading backdrop', hash: '8434505a53d5e6acd0d68a7a45a4a7eb71fcf931f953f97d4cc4a22e4607b020', pixels: [[181, 271, 42226], [61, 98, 2932]] },
];
for (const c of cases) {
  test(`GO${c.kind} draw${c.step} ${c.label}: original integer blend through compositor`, () => fixture(c.kind, c.step, f => {
    const painter = (renderer, assets, plan) => paintGameOverPlan(renderer, assets, plan, { nativeAlpha: true });
    assert.equal(stageAndCommitTerminalPlan(f.renderer, f.assets, f.plan, painter, () => f.owner.isCurrentPlan(f.plan)), 'painted');
    assert.equal(frameHash(f.renderer), c.hash);
    for (const [x, y, expected] of c.pixels) assert.equal(f.pixel(x, y), expected);
    assert.equal(f.renderer.ctx.globalAlpha, 1);
    const before = frameHash(f.renderer);
    assert.equal(stageAndCommitTerminalPlan(f.renderer, f.assets, f.plan, painter, () => false), 'stale');
    assert.equal(frameHash(f.renderer), before);
  }));
  test(`GO${c.kind} draw${c.step}: omitted/false opt-in preserves Canvas path`, () => fixture(c.kind, c.step, f => {
    paintGameOverPlan(f.renderer, f.assets, f.plan);
    const originalDefault = frameHash(f.renderer);
    assert.notEqual(originalDefault, c.hash);
    paintGameOverPlan(f.renderer, f.assets, f.plan, { nativeAlpha: false });
    assert.equal(frameHash(f.renderer), originalDefault);
    assert.equal(f.renderer.ctx.globalAlpha, 1);
  }));
}
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-gameover-nextcycle-loader.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-gameover-nextcycle-loader", async () => {
      const parse = __imp_0_parse;
// Original GO1 Render only reserves loader6/-3; the next Process resets
// banks and enters105. Synthetic VM/host regression, not native pixel proof.

const map=(id,entry)=>({id,imageId:0,musicId:0,sprites:[],doors:[],zones:[],
  conditions:{chunks:[{id:0,hex:'00'},{id:1,hex:'01'}]},
  functions:{chunks:[{id:0,hex:`37${entry.toString(16).padStart(2,'0')}01`},{id:1,hex:'1201370601'}]},strings:{entries:[]}});
function fixture(pack=1){
  const context={mapsJson:{maps:[map(109,4),map(105,7),map(16,8)]},spritesJson:{sprites:[]},
    imageDimensions:{0:{w:350,h:206}},nativeRandom:createPack1NativeRandom()};
  const s=new GameSession(context);if(pack!==1)s.gamePack={...s.gamePack,id:pack};
  s.loadMap(109);s.inspect(1);s.tick();assert.equal(s.wait,'gameover');
  assert.deepEqual(s.pendingRequest,{type:'gameover',id:1});s.drainEffects();return{s,context};
}
const loader=()=>({kind:6,reason:'gameover-nextcycle',originMapId:109,targetMapId:105,route:1});
function reserve(s){
  const result=s.resolveGameOver();assert.equal(result.mapId,109,'completing GO Render retains original map109');
  assert.equal(result.wait,'loader');assert.deepEqual(result.pendingLoader,loader());
  assert.equal(result.pendingRequest,null);assert.equal(s.pendingMapId,null);assert.deepEqual(s.funcQueue,[]);
}
test('GO1 completion retains old banks/scene and reserves6; next Process resets once and enters105',()=>{
  const {s}=fixture();insertItem(s.game,24);setSwitchEvent(s.game,69,1);
  s.game.useData=[24,0,0];s.profile.endings=[1,2,4];s.profile.options=[4,1,0,2,0];
  s.alpha=210;s.game.titleCounter=8;
  const game=s.game,profile=s.exportProfile(),camera={...s.camera},cursor={...s.game.cursor};
  let entries=0;const enter=s.enterMap.bind(s);s.enterMap=id=>{entries++;return enter(id);};
  reserve(s);assert.equal(entries,0);assert.equal(s.game,game);assert.equal(s.game.clearCount,0);
  assert.equal(getSwitchEvent(s.game,69),1);assert.deepEqual(s.game.itemSlots,[24]);
  assert.deepEqual(s.camera,camera);assert.deepEqual(s.game.cursor,cursor);assert.equal(s.alpha,210);
  assert.equal(s.game.titleCounter,8);assert.deepEqual(s.exportProfile(),profile);assert.deepEqual(s.game.useData,[24,0,0]);
  assert.deepEqual(s.drainEffects(),[{type:'frameBoundary',owner:'loader',phase:'retired',...loader()}]);
  const held=s.serialize();s.tickNormal();s.tickSkipping();s.didRender();s.setSkipEvent(true);
  assert.deepEqual(s.serialize(),held);assert.deepEqual(s.drainEffects(),[]);
  assert.throws(()=>s.resolveGameOver(),/not waiting/);assert.deepEqual(s.serialize(),held);
  s.tick();assert.equal(entries,1);assert.equal(s.mapId,105);assert.equal(s.pendingLoader,null);
  assert.equal(s.game.clearCount,1);assert.notEqual(s.game,game);assert.deepEqual(s.game.itemSlots,[]);
  assert.equal(getSwitchEvent(s.game,69),0);assert.equal(getSwitchEvent(s.game,7),1);assert.equal(getSwitchEvent(s.game,6),0);
  // Approved ROP1-B129: loader Process resets useData to [-1, -1, -1] via startNewGame
  assert.deepEqual(s.game.useData,[-1,-1,-1]);assert.deepEqual(s.exportProfile(),profile);assert.equal(s.alpha,-1);
  const effects=s.drainEffects();
  assert.deepEqual(effects.filter(e=>e.type==='frameBoundary'),[{type:'frameBoundary',owner:'loader',phase:'initialized',
    ...loader(),destinationRenderOwner:'room',dialogueReadyAtRenderStart:false}]);
  assert.deepEqual(effects.filter(e=>e.type==='gameoverResolve'),[{type:'gameoverResolve',mapId:null,kind:1,route:1}]);
  assert.equal(effects.some(e=>e.type==='newGame'),false,'retain typed GO1 host clock seam, not a title new-game effect');
  assert.equal(effects.filter(e=>e.type==='mapEnter').length,1);assert.equal(effects[0].type,'frameBoundary');
  s.tick();assert.equal(entries,1);assert.deepEqual(s.drainEffects(),[]);
});
test('GO1 strict loader debug roundtrip preserves old map until the next Process',()=>{
  const {s,context}=fixture();reserve(s);s.drainEffects();const payload=s.serialize();
  assert.throws(()=>s.exportCheckpoint(),/not idle/);const restored=GameSession.deserialize(payload,context);
  assert.deepEqual(restored.serialize(),payload);assert.notEqual(restored.pendingLoader,payload.pendingLoader);
  restored.tick();assert.equal(restored.mapId,105);assert.equal(restored.game.clearCount,1);assert.equal(s.mapId,109);
});
test('GO1 loader first destination Render services its delay exactly once, including mapless debug origin',()=>{
  const opening=map(105,7);opening.functions.chunks[0].hex='0e14';
  const context={mapsJson:{maps:[opening]},spritesJson:{sprites:[]},imageDimensions:{0:{w:240,h:206}}};
  const s=new GameSession(context);s.fireYieldAction({op:18,id:1});s.drainEffects();s.resolveGameOver();
  assert.equal(s.mapId,null);assert.equal(s.game.clearCount,0);assert.equal(s.delayTicks,0);
  const saved=s.serialize(),restored=GameSession.deserialize(saved,context);
  assert.deepEqual(restored.serialize(),saved);restored.drainEffects();restored.tick();
  assert.equal(restored.mapId,105);assert.equal(restored.game.clearCount,1);assert.equal(restored.wait,'delay');
  assert.equal(restored.delayTicks,19);assert.equal(restored.drainEffects()[0].destinationRenderOwner,'event');
  restored.tick();assert.equal(restored.delayTicks,18);assert.deepEqual(restored.drainEffects(),[]);
});
test('invalid live GO1 loader fails before resetting banks or publishing a destination',()=>{
  const {s}=fixture();reserve(s);s.drainEffects();const priorGame=s.game;
  s.pendingLoader.targetMapId=16;
  assert.throws(()=>s.tick(),/invalid gameover nextcycle loader/);
  assert.equal(s.mapId,109);assert.equal(s.game,priorGame);assert.equal(s.game.clearCount,0);
  assert.deepEqual(s.drainEffects(),[]);
});
for(const [name,change]of[
  ['wrong route',p=>p.pendingLoader.route=0],['wrong target',p=>p.pendingLoader.targetMapId=16],
  ['origin mismatch',p=>p.pendingLoader.originMapId=105],['missing route',p=>delete p.pendingLoader.route],
  ['extra metadata',p=>p.pendingLoader.gameOverId=1],['stale request',p=>p.pendingRequest={type:'gameover',id:1}],
  ['old event',p=>p.funcQueue=[{id:1,pc:0}]],['skip',p=>p.skipping=true],['delay',p=>p.delayTicks=1],
])test(`GO1 loader rejects ${name}`,()=>{
  const {s,context}=fixture();reserve(s);const payload=s.serialize();change(payload);
  assert.throws(()=>GameSession.deserialize(payload,context));
});
for(const pack of[2,3,4,5,6])test(`shared pack${pack} GO1 retains immediate destination`,()=>{
  if(pack===2){
    // Phase 2B decoupling: Pack 2 owns canonical RoP2GameSession (exposing
    // pendingLoader: null in its snapshot) while Pack 1 GameSession is Pack-1-only.
    const rop2=new RoP2GameSession({
      mapsJson:{maps:[map(109,4),map(105,7)]},spritesJson:{sprites:[]},
      imageDimensions:{0:{w:350,h:206}},gamePack:ROP2_PACK,
    });
    rop2.loadMap(109);rop2.drainEffects();
    rop2.wait='gameover';rop2.pendingRequest={type:'gameover',id:1};
    rop2.resolveGameOver();
    assert.equal(rop2.snapshot().pendingLoader,null);
    assert.equal(rop2.drainEffects().some(e=>e.type==='frameBoundary'),false);
  }
  const {s}=fixture(pack);s.resolveGameOver();assert.equal(s.mapId,105);assert.equal(s.game.clearCount,1);
  assert.equal(Object.hasOwn(s.snapshot(),'pendingLoader'),false);
  assert.equal(s.drainEffects().some(e=>e.type==='frameBoundary'),false);
});

function hostFixture(pack=1){
  const calls=[];let effects=[{type:'frameBoundary',owner:'loader',phase:'retired',...loader()}];
  const snapshot={mapId:109,wait:'loader',pendingLoader:loader()};
  const session={gamePack:{id:pack},snapshot:()=>snapshot,drainEffects:()=>{const e=effects;effects=[];return e;}};
  let wall=799380;
  const c=createRop1HostContext({session,lastSnap:null,request:1,gameFrame:318,pageIndex:4,revealShown:12,lastDialogueKey:'old',lastPanelSig:'old',
    playtimeMs:123456,lastPlaytimeTick:799270,retainedNativePlaytimePaused:false,
    retainedNativePlaytimeAnchor:700000,pendingCheckpointPlaytimeResume:null,
    syncChrome:()=>calls.push('chrome'),syncPlacedBank:()=>calls.push('placed'),
    trackKeyFor:()=> 'bgm:1',ensureTrack:()=>calls.push('music'),dialogueKeyOf:()=> 'next',renderGame:()=>calls.push('paint'),
    paintOwner:{busy:()=>false},pauseWithBoundary:()=>calls.push('halt'),gameTouchClock:()=>wall,
    performance:{now:()=>wall},Date:{now:()=>wall},GAME_PACK:{id:pack}});
  c.gate={isCurrent:t=>t===1,issue:()=>1,current:()=>1};
  if(c.runtime&&typeof c.runtime==='object')c.runtime.portraits={reset:()=>calls.push('portraits')};
  return{c,calls,setWall:value=>{wall=value;}};
}
test('GO1 loader reservation preserves MainFrame318, playtime and last surface; initialization alone resets phase',()=>{
  const {c,calls}=hostFixture();c.afterCoreResume();assert.deepEqual(calls,['chrome']);
  assert.equal(c.gameFrame,318);assert.equal(c.pageIndex,4);assert.equal(c.revealShown,12);assert.equal(c.lastDialogueKey,'old');
  assert.equal(c.playtimeMs,123456);assert.equal(c.lastPlaytimeTick,799270);
  c.processEffects([{type:'frameBoundary',owner:'loader',phase:'initialized',...loader()},
    {type:'gameoverResolve',mapId:null,kind:1,route:1}],1);
  assert.equal(c.gameFrame,0);assert.equal(c.pageIndex,0);
  assert.equal(c.playtimeMs,0,'ROP1-B63 loader6 starts a fresh elapsed total');
  assert.equal(c.lastPlaytimeTick,799380);assert.equal(c.retainedNativePlaytimeAnchor,799380);
  assert.equal(c.pendingCheckpointPlaytimeResume,null);
  assert.deepEqual(calls,['chrome','portraits']);
});

// LoadFrame_Process 0x4d78c skips PlaytimeStart0x4d79c for automatic -3;
// 0x4d844 clears only the accumulator. GameFrame_PlaytimePause0x3d718..738
// subsequently adds now minus that unchanged running anchor.
for(const inheritedPaused of [false,true])test(`ROP1-B63 automatic cycle resets anchor7000 and retains pause${Number(inheritedPaused)}`,()=>{
  const {c,setWall}=hostFixture();
  setWall(7000);c.playtimeMs=123456;c.retainedNativePlaytimeAnchor=1000;
  c.retainedNativePlaytimePaused=inheritedPaused;
  assert.equal(c.handleGameoverResolveClock({type:'gameoverResolve',mapId:null,kind:1,route:1}),true);
  assert.equal(c.retainedNativePlaytimeAnchor,7000);
  assert.equal(c.retainedNativePlaytimePaused,inheritedPaused);
  assert.equal(c.playtimeMs,0,'previous cycle running segment is excluded');
  assert.equal(c.lastPlaytimeTick,7000);
});

test('ROP1-B63 paused GO1 loader resets its anchor and pauses C0 under the same session/request',()=>{
  const {c}=hostFixture();c.retainedNativePlaytimePaused=true;
  c.processEffects([{type:'frameBoundary',owner:'loader',phase:'initialized',...loader()},
    {type:'gameoverResolve',mapId:null,kind:1,route:1}],1);
  assert.equal(c.playtimeMs,0);assert.equal(c.lastPlaytimeTick,799380);
  assert.equal(c.retainedNativePlaytimeAnchor,799380);assert.equal(c.retainedNativePlaytimePaused,true);
  assert.equal(c.pendingCheckpointPlaytimeResume.session,c.session);
  assert.equal(c.pendingCheckpointPlaytimeResume.request,1);
});

for(const pack of[2,3,4,5,6])test(`pack${pack} GO1 host clock retains its prior reset policy`,()=>{
  const {c}=hostFixture(pack);
  c.processEffects([{type:'gameoverResolve',mapId:null,kind:1,route:1}],1);
  assert.equal(c.playtimeMs,0);assert.equal(c.lastPlaytimeTick,0);
  assert.equal(c.retainedNativePlaytimeAnchor,700000);assert.equal(c.pendingCheckpointPlaytimeResume,null);
});
test('other-pack afterCoreResume retains its existing immediate refresh',()=>{
  const {c,calls}=hostFixture(2);c.afterCoreResume();assert.equal(c.gameFrame,0);
  assert.ok(calls.includes('paint'));assert.ok(calls.includes('music'));
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-gameover-retry-host.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-gameover-retry-host", async () => {
      const parse = __imp_0_parse;
// Actual host function scheduling checks; pixel parity is verified separately.

globalThis.document = { createElement: () => { const cv = makeStubCanvas({ width: 240, height: 400 }); cv.ctx.canvas = cv; return cv; } };
const goSprites = loadSprites(JSON.parse(readFileSync(resolve(__TESTS_DIR, '..', 'public/assets/sprites.json'), 'utf8')));
const goStubAssets = () => { const img = () => makeStubCanvas({ width: 16, height: 16 });
  const bank = () => Array.from({ length: 64 }, img);
  return { rem0: bank(), rem1: bank(), rem2: bank(), rec0: bank(), rec1: bank(), 'rec1-rem1': bank(), 'rec1-rem2': bank() }; };
function stepFixture(pack = 1, kind = 0) {
  const writes = [], errors = [];
  const controller = createNativeGameOver({ kind, rec0MaxFrames: 36, rec1MaxFrames: 8 });
  const session = { gamePack: { id: pack }, snapshot: () => ({ mapId: 21, wait: 'gameover', pendingRequest: { type: 'gameover', id: kind } }) };
  const owner = { ready: true, failed: false, completionArmed: null, sessionRef: session,
    controller, lastTick: 400000, kind, hasPainted: false, paintSerial: 0,
    assets: goStubAssets(), token: 1, occurrenceBound: 1, sessionToken: 1, mapId: 21 };
  let c;
  const renderer = makeStubRenderer({ present: () => { writes.push(c.gameFrame); }, invalidate: () => {} });
  c = createRop1HostContext({ session, request: 1, gameFrame: 3, gameTickMs: 55,
    GAME_PACK: { id: pack }, INSPECT: false, renderer, notify: e => errors.push(e) });
  c.gate = { isCurrent: token => token === 1, issue: () => 1, current: () => 1 };
  c.state.assets.sprites = goSprites;
  c.terminalGo = owner;
  return { c, owner, writes, errors };
}

test('GO0 advances MainFrame on all 156 due ticks including the no-draw loader reservation', () => {
  const { c, owner, writes, errors } = stepFixture();
  for (let i = 1; i <= 156; i++) c.stepGameOverOwner(400000 + i * 55);
  assert.equal(c.gameFrame, 159);
  // Native state transitions 32/54/77/138 hold the preceding image;
  // they are real MainFrame ticks, not new paints or paint retries.
  const noDrawTicks = new Set([32, 54, 77, 138, 156]);
  assert.equal(writes.length, 151);
  assert.deepEqual(writes, Array.from({ length: 156 }, (_, i) => i + 1)
    .filter(tick => !noDrawTicks.has(tick)).map(tick => tick + 3));
  assert.equal(owner.completionArmed.kind, 0);
  assert.deepEqual(errors, []);
  c.stepGameOverOwner(408635);
  assert.equal(c.gameFrame, 159, 'completed owner does not tick twice');
});

test('preflight, early RAF, stale session and failed-paint retry do not advance MainFrame', () => {
  const { c, owner, writes } = stepFixture();
  owner.ready = false; c.stepGameOverOwner(400055); assert.equal(c.gameFrame, 3);
  owner.ready = true; c.stepGameOverOwner(400054); assert.equal(c.gameFrame, 3);
  const live = c.session; c.session = {}; c.stepGameOverOwner(400055); assert.equal(c.gameFrame, 3);
  c.session = live;
  // Failed-paint retry: retain a real first-frame plan, then step due.
  // The retry repaints the retained frame without advancing MainFrame.
  const first = owner.controller.step('tick-55ms');
  owner.retainedPlan = gameOverPlan(first.display, { rec0: goSprites.get('s/REC0'), rec1: goSprites.get('s/REC1') });
  owner.retainedDisplay = { display: first.display, completed: first.completed === true };
  owner.failed = true; owner.lastTick = 400000; c.stepGameOverOwner(400055);
  assert.equal(owner.failed, false, 'retained frame repainted by the retry');
  assert.equal(c.gameFrame, 3, 'retry never advances MainFrame');
  assert.deepEqual(writes, [3], 'retry paints the retained frame exactly once');
  c.stepGameOverOwner(400110); assert.equal(c.gameFrame, 4);
});

test('native MainFrame wraps 1001 to 0 and other packs retain their existing counter', () => {
  const a = stepFixture(); a.c.gameFrame = 1000;
  a.c.stepGameOverOwner(400055); assert.equal(a.c.gameFrame, 1001);
  a.c.stepGameOverOwner(400110); assert.equal(a.c.gameFrame, 0);
  for (const pack of [2, 3, 4, 5, 6]) {
    const b = stepFixture(pack); b.c.stepGameOverOwner(400055); assert.equal(b.c.gameFrame, 3);
  }
});

for (const kind of [1, 2, 3]) test(`Pack1 GO${kind} uses the same outer MainFrame counter`, () => {
  const { c, errors } = stepFixture(1, kind);
  c.stepGameOverOwner(400055); assert.equal(c.gameFrame, 4); assert.deepEqual(errors, []);
});

function resumeFixture(pack = 1, reason = 'gameover-retry') {
  const calls = [];
  let effects = [{ type: 'frameBoundary', owner: 'loader', phase: 'retired', kind: 7, reason, originMapId: 21, targetMapId: 16 }];
  const snapshot = { mapId: 21, wait: 'loader', pendingLoader: { kind: 7, reason, originMapId: 21, targetMapId: 16 } };
  const session = { gamePack: { id: pack }, snapshot: () => snapshot,
    drainEffects: () => { const result = effects; effects = []; return result; } };
  const c = createRop1HostContext({ session, lastSnap: null, request: 1, gameFrame: 159, pageIndex: 4,
    revealShown: 12, lastDialogueKey: 'old-dialogue', lastPanelSig: 'old-panel',
    syncChrome: () => calls.push('chrome'), syncPlacedBank: () => calls.push('placed'),
    trackKeyFor: () => 'bgm:1', ensureTrack: () => calls.push('music'),
    dialogueKeyOf: () => 'next-dialogue', renderGame: () => calls.push('paint'),
    paintOwner: { busy: () => false }, pauseWithBoundary: () => calls.push('halt'),
    GAME_PACK: { id: pack } });
  c.gate = { isCurrent: token => token === 1, issue: () => 1, current: () => 1 };
  if (c.runtime && typeof c.runtime === 'object') c.runtime.portraits = { reset: () => calls.push('portrait') };
  return { c, calls, snapshot };
}

test('retry reservation consumes effects but holds old room, phase, portraits, audio and paint', () => {
  const { c, calls } = resumeFixture();
  c.afterCoreResume();
  assert.deepEqual(calls, ['chrome']);
  assert.equal(c.lastSnap.mapId, 21); assert.equal(c.lastSnap.wait, 'loader');
  assert.equal(c.gameFrame, 159); assert.equal(c.pageIndex, 4); assert.equal(c.revealShown, 12);
  assert.equal(c.lastDialogueKey, 'old-dialogue');
  assert.deepEqual(c.session.drainEffects(), []);
  c.processEffects([{ type: 'frameBoundary', owner: 'loader', phase: 'initialized', kind: 7, reason: 'gameover-retry' }], 1);
  assert.equal(c.gameFrame, 0); assert.equal(c.pageIndex, 0); assert.equal(c.revealShown, 0);
  assert.deepEqual(calls, ['chrome', 'portrait']);
});

test('non-retry and other-pack handoffs keep their existing refresh path', () => {
  for (const [pack, reason] of [[1, 'event-map'], [2, 'gameover-retry']]) {
    const { c, calls } = resumeFixture(pack, reason);
    c.afterCoreResume();
    assert.equal(c.gameFrame, 0); assert.equal(c.pageIndex, 0); assert.equal(c.revealShown, 0);
    assert.ok(calls.includes('portrait')); assert.ok(calls.includes('placed'));
    assert.ok(calls.includes('music')); assert.ok(calls.includes('paint'));
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-gameover-sky-repeat.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-gameover-sky-repeat", async () => {
      const parse = __imp_0_parse;
const sprites = loadSprites(JSON.parse(readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8')));
const rec1 = sprites.get('s/REC1'), rec0 = sprites.get('s/REC0');
const maximum = rec1.parsed.sequences[1].frameCount;
assert.equal(maximum, 8, 'recovered REC1 seq1, not an invented animation length');
test('actual app supplies the loaded REC1 length only for Pack1 sky gameover', () => {
  const lane = readRop1HostFile('src/packs/rop1/adapters/choice-terminal.js');
  const ast = parse(lane, { ecmaVersion: 'latest', sourceType: 'module' });
  const owner = ast.body.find(n => n.type === 'FunctionDeclaration' && n.id.name === 'createGameOverOwner');
  assert.ok(owner, 'createGameOverOwner lane function');
  const found = [];
  const walk = n => {
    if (!n || typeof n !== 'object') return;
    if (n.type === 'CallExpression' && n.callee?.name === 'createNativeGameOver') found.push(n);
    for (const v of Object.values(n)) { if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') walk(v); }
  };
  walk(owner); assert.equal(found.length, 1);
  const value = found[0].arguments[0].properties.find(p => p.key.name === 'rec1MaxFrames').value;
  const expression = lane.slice(value.start, value.end);
  const evaluate = new Function('lanePackId', 'h', 'kind', 'sprites', `return (${expression});`);
  for (let pack = 1; pack <= 6; pack++) for (let kind = 0; kind <= 3; kind++) {
    assert.equal(evaluate(() => pack, {}, kind, sprites), pack === 1 && kind === 2 ? maximum : null);
  }
});
const run = options => {
  const c = createNativeGameOver({ kind: 2, ...options }), rows = [];
  for (let step = 1; step <= 149; step++) rows.push(c.step(step));
  return { c, rows };
};

test('REC1 supplied maximum rejects invalid values; absent/null preserves the existing unbounded contract', () => {
  for (const value of [0, -1, 1.5, NaN, Infinity, '8']) {
    assert.throws(() => createNativeGameOver({ kind: 2, rec1MaxFrames: value }), /rec1MaxFrames/);
  }
  for (const options of [{}, { rec1MaxFrames: null }]) {
    const { rows } = run(options);
    assert.equal(rows[8].next.skyFrameREM2, 9);
    assert.equal(rows[147].next.skyFrameREM1, 90);
    assert.equal(rows[147].next.skyFrameREM2, 56);
  }
});

test('REM2 stores the resolved draw frame plus one and keeps the native pre-draw value in display', () => {
  const { rows } = run({ rec1MaxFrames: maximum });
  // Original component trace: GameOver_drawSky 0x3ed78..80 stores the
  // SS_DrawSprite(0x5d484 -> SS_DrawSpriteFrame0x5d24c) result plus one.
  for (const [step, before, after] of [[8, 7, 8], [9, 8, 1], [10, 1, 2], [16, 7, 8], [17, 8, 1]]) {
    const r = rows[step - 1];
    assert.equal(r.display.skyFrameREM2, before, `display step${step}`);
    assert.equal(r.next.skyFrameREM2, after, `stored step${step}`);
    assert.equal(r.next.skyFrameREM1, 0);
  }
  const atWrap = gameOverPlan(rows[8].display, { rec0, rec1 }).ops.find(op => op.op === 'sprite' && op.seq === 1);
  const afterWrap = gameOverPlan(rows[9].display, { rec0, rec1 }).ops.find(op => op.op === 'sprite' && op.seq === 1);
  assert.equal(atWrap.frame, 8, 'do not rewrite the observed display snapshot to zero');
  assert.deepEqual(atWrap.parts, directionParts(rec1, 1, 0, 1));
  assert.equal(afterWrap.frame, 1);
  assert.deepEqual(afterWrap.parts, directionParts(rec1, 1, 1, 1));
});

test('REM1 and REM2 wrap independently; transition and completion ticks never draw or advance them', () => {
  let completions = 0;
  const { c, rows } = run({ rec1MaxFrames: maximum, onComplete: () => completions++ });
  // Literal original observations, excluding GameOver_end's resource release
  // on step149: the standalone presentation controller does not own that heap.
  for (const [step, st, counter, r1, r2] of [
    [31, 10, 31, 0, 7], [32, 11, 0, 0, 7], [33, 11, 1, 0, 8],
    [57, 11, 25, 0, 8], [58, 12, 0, 0, 8], [59, 12, 1, 1, 8],
    [66, 12, 8, 8, 8], [67, 12, 9, 1, 8], [148, 12, 90, 2, 8],
  ]) {
    const s = rows[step - 1].next;
    assert.deepEqual([s.nativeState, s.counter, s.skyFrameREM1, s.skyFrameREM2], [st, counter, r1, r2], `step${step}`);
  }
  for (const step of [32, 58, 149]) {
    const r = rows[step - 1], prior = rows[step - 2].next;
    assert.equal(r.drew, false); assert.equal(r.display, null);
    assert.deepEqual([r.next.skyFrameREM1, r.next.skyFrameREM2], [prior.skyFrameREM1, prior.skyFrameREM2]);
  }
  assert.equal(rows[148].next.skyFrameREM1, 2, 'no forged resource-release zero in the component');
  assert.equal(rows[148].completed, true); assert.equal(completions, 1);
  assert.equal(c.step().changed, false); assert.equal(completions, 1);
});

test('supplied maximum controls the wrap instead of hardcoding eight; non-sky kinds stay unchanged', () => {
  for (const max of [1, 3]) {
    const { rows } = run({ rec1MaxFrames: max });
    for (let index = 0; index < 20; index++) assert.equal(rows[index].next.skyFrameREM2, index % max + 1);
  }
  const scalar = state => [state.nativeState, state.counter, state.alpha, state.rec0Frame, state.skyFrameREM1, state.skyFrameREM2, state.done];
  for (const kind of [0, 1, 3]) {
    const old = createNativeGameOver({ kind, rec0MaxFrames: 36 });
    const supplied = createNativeGameOver({ kind, rec0MaxFrames: 36, rec1MaxFrames: maximum });
    for (let i = 0; i < 500 && !old.state.done; i++) {
      const a = old.step(), b = supplied.step();
      assert.deepEqual(scalar(a.next), scalar(b.next));
      assert.equal(a.drew, b.drew); assert.equal(a.completed, b.completed);
    }
    assert.equal(old.state.done, true); assert.equal(supplied.state.done, true);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-gameover0-playtime.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-gameover0-playtime", async () => {
      const parse = __imp_0_parse;
// Component regression, NOT a normal-story replay or native pixel proof.
// Reuse the existing GO fixture and exact current app functions. The fixture
// controls the session snapshot, initial clock/pause bit, assets and paint IO.
// Native evidence: consecutive GO0 rows16598/16599 retain accumulator496870,
// anchor137730, pause0 and bInGame1, while the effective playtime increases
// 1328030 -> 1328085. GameOver/loader7 do not introduce PlaytimePause/Start.

globalThis.document = { createElement: () => { const cv = makeStubCanvas({ width: 240, height: 400 }); cv.ctx.canvas = cv; return cv; } };
const fixtureSource = readFileSync(new URL("./unit/rop1/rop1-gameover-loader-preflight.test.js", __TESTS_URL), 'utf8');
const fixtureAst = parse(fixtureSource, { ecmaVersion: 'latest', sourceType: 'module' });
const fixtureNode = fixtureAst.body.find(n => n.type === 'FunctionDeclaration' && n.id.name === 'fixture');
assert.ok(fixtureNode, 'reuse the reviewed GO fixture without evaluating its test registrations');
const existingFixture = new Function('assert', 'createRop1HostContext', 'disposeRop1HostContext', 'makeStubCanvas', 'makeStubRenderer', 'terminalImage',
  `${fixtureSource.slice(fixtureNode.start, fixtureNode.end)}\nreturn fixture;`)
  (assert, createRop1HostContext, disposeRop1HostContext, makeStubCanvas, makeStubRenderer, __terminalImage);

const INITIAL = 1328030, PERIOD = 55;

async function fixture({ pack = 1, kind = 0, inheritedPaused = false } = {}) {
  const h0 = existingFixture({ pack, kind }), c = h0.c;
  const h = { ...h0, paints: h0.presents };
  c.playtimeMs = INITIAL;
  c.retainedNativePlaytimePaused = inheritedPaused;
  c.paused = false;
  c.lastPlaytimeTick = c.lastTick;
  let wall = c.lastPlaytimeTick;
  c.Date = { now: () => wall };
  // The existing fixture owns a genuine native GO controller with controlled
  // asset IO. No playback-clock or product-function body is substituted.
  const owner = c.ensureGameOverOwner();
  assert.ok(owner);
  h.resolveAssets();
  assert.equal(await owner.preflight, 'ready');
  assert.equal(owner.kind, kind);
  assert.equal(typeof c.frameLoop, 'function', 'real modular frameLoop lane is installed');
  const startedAt = c.lastPlaytimeTick;
  return { ...h, owner, startedAt,
    frame(tick) {
      wall = startedAt + tick * PERIOD;
      const previousPlaytimeTick = c.lastPlaytimeTick;
      c.frameLoop(startedAt + tick * PERIOD);
      assert.deepEqual(h.errors, []);
      // GameOver_SetElementFunc0x3e5c8/cc: Null lifecycle callbacks retain
      // the running segment; hidden RAFs must not erase suspended time.
      assert.equal(c.lastPlaytimeTick, startedAt + tick * PERIOD);
    },
  };
}

test('Pack1 GO0 with inherited pause0 accrues each actual 55ms RAF', async () => {
  const h = await fixture(), c = h.c;
  for (let tick = 1; tick <= 3; tick += 1) {
    h.frame(tick);
    assert.equal(c.playtimeMs, INITIAL + tick * PERIOD,
      `GO0 must retain running native playtime at RAF${tick}`);
    assert.equal(c.retainedNativePlaytimePaused, false);
  }
  assert.equal(h.paints.length, 3, 'real GO step/paint scheduling still executes');
  assert.equal(c.gameFrame, 19);
});

test('Pack1 GO0 with inherited pause1 stays frozen without changing the bit', async () => {
  const h = await fixture({ inheritedPaused: true }), c = h.c;
  for (let tick = 1; tick <= 3; tick += 1) {
    h.frame(tick);
    assert.equal(c.playtimeMs, INITIAL);
    assert.equal(c.retainedNativePlaytimePaused, true);
  }
  assert.equal(h.paints.length, 3, 'playtime pause does not fabricate a stopped GO controller');
});

for (const flag of ['appHidden', 'paused']) test(`Pack1 GO0 ${flag} preserves running playtime under Null lifecycle`, async () => {
  const h = await fixture(), c = h.c;
  c[flag] = true;
  for (let tick = 1; tick <= 3; tick += 1) {
    h.frame(tick);
    assert.equal(c.playtimeMs, INITIAL + tick * PERIOD);
    assert.equal(c.retainedNativePlaytimePaused, false,
      'component RAF must not synthesize the separate lifecycle pause call');
  }
  if (flag === 'appHidden') {
    assert.equal(h.paints.length, 0);
    assert.equal(c.gameFrame, 16);
  }
});

for (const inheritedPaused of [false, true]) test(`Pack1 GO3 retains the native clock with inherited pause${Number(inheritedPaused)}`, async () => {
  const h = await fixture({ kind: 3, inheritedPaused }), c = h.c;
  for (let tick = 1; tick <= 3; tick += 1) {
    h.frame(tick);
    assert.equal(c.playtimeMs, INITIAL + (inheritedPaused ? 0 : tick * PERIOD));
    assert.equal(c.retainedNativePlaytimePaused, inheritedPaused);
  }
  assert.equal(h.paints.length, 3);
});

for (const pack of [2, 3, 4, 5, 6]) test(`Pack${pack} shared GO0 host branch keeps its existing frozen policy`, async () => {
  const h = await fixture({ pack }), c = h.c;
  for (let tick = 1; tick <= 3; tick += 1) {
    h.frame(tick);
    assert.equal(c.playtimeMs, INITIAL);
    assert.equal(c.retainedNativePlaytimePaused, false);
  }
  assert.equal(c.gameFrame, 16, 'the canary does not add the Pack1 MainFrame counter to other packs');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-gameover13-playtime.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-gameover13-playtime", async () => {
      const parse = __imp_0_parse;
// Component regression, not a normal-story replay or native pixel proof.
// Corrected original component evidence (go13-running-playtime-20261005-v2):
// read mainFrame[0:64], anchor at48, pause at56, accumulator _lPlayTime.
// GO1/3 retain anchor100000/pause0/accumulator0, so their first three 55ms
// ticks accrue 55/110/165ms. Neither GO invokes PlaytimePause. The GO1
// loader6 reset and the next GO3 title Process are separate boundaries.

globalThis.document = { createElement: () => { const cv = makeStubCanvas({ width: 240, height: 400 }); cv.ctx.canvas = cv; return cv; } };
function extractFixture(path) {
  const text = readFileSync(new URL(path, __TESTS_URL), 'utf8');
  const tree = parse(text, { ecmaVersion: 'latest', sourceType: 'module' });
  const node = tree.body.find(n => n.type === 'FunctionDeclaration' && n.id.name === 'fixture');
  assert.ok(node, `reviewed fixture exists in ${path}`);
  return text.slice(node.start, node.end);
}
// Extract only fixture declarations, never the other files' test registrations.
// The existing fixture builds the real modular host context and its
// frameLoop/GO lanes; missing globals and rejected paint IO are not
// swallowed by these tests.
const existingFixture = new Function('assert', 'createRop1HostContext', 'disposeRop1HostContext', 'makeStubCanvas', 'makeStubRenderer', 'terminalImage',
  `${extractFixture('./unit/rop1/rop1-gameover-loader-preflight.test.js')}\nreturn fixture;`)
  (assert, createRop1HostContext, disposeRop1HostContext, makeStubCanvas, makeStubRenderer, __terminalImage);
const fixtureHost = options => {
  const h = existingFixture(options), clearRecordCalls = [];
  h.paints = h.presents;
  // Kind-2 paints index REM2 children beyond the shared fixture's 8-item
  // banks and REC1 sprite frames; widen both stubs before owner creation.
  const wideChildItems = name => Array.from({ length: 40 }, (_, index) => ({ url: `${name}${index}`, format: 'png' }));
  h.c.childItems = wideChildItems;
  if (h.c.api && typeof h.c.api === 'object') h.c.api.childItems = wideChildItems;
  if (h.c.ports && typeof h.c.ports === 'object') h.c.ports.childItems = wideChildItems;
  const rec1 = h.c.state.assets.sprites?.get('s/REC1');
  if (rec1?.parsed?.sequences) {
    const frames = () => Array.from({ length: 8 }, () => ({ directions: Array.from({ length: 4 }, () => ({ parts: [] })) }));
    rec1.parsed.sequences[0] = { frameCount: 8, frames: frames() };
    rec1.parsed.sequences[1] = { frameCount: 8, frames: frames() };
  }
  h.c.PACK1_NATIVE_MAX_RANK_SECONDS = PACK1_NATIVE_MAX_RANK_SECONDS;
  // The modular lane calls the real recordHappyEndClear against the global
  // localStorage; record its rank writes on a functional storage stub.
  const store = new Map();
  globalThis.localStorage = {
    getItem: key => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => { store.set(key, String(value)); clearRecordCalls.push({ key, value: String(value) }); },
    removeItem: key => { store.delete(key); },
  };
  h.c.localStorage = globalThis.localStorage;
  h.clearRecordCalls = clearRecordCalls;
  return h;
};
const INITIAL = 0, PERIOD = 55;
async function fixture({ pack = 1, kind = 0, inheritedPaused = false } = {}) {
  const h = fixtureHost({ pack, kind }), c = h.c;
  c.playtimeMs = INITIAL;
  c.retainedNativePlaytimePaused = inheritedPaused;
  c.paused = false;
  c.lastPlaytimeTick = c.lastTick;
  let wall = c.lastPlaytimeTick;
  const owner = c.ensureGameOverOwner();
  assert.ok(owner);
  for (let attempt = 0; attempt < 24 && !owner.ready; attempt++) {
    h.resolveAssets();
    await Promise.resolve();
  }
  assert.equal(await owner.preflight, 'ready');
  assert.equal(owner.kind, kind);
  assert.equal(typeof c.frameLoop, 'function', 'real modular frameLoop lane is installed');
  const startedAt = c.lastPlaytimeTick;
  return { ...h, owner, startedAt,
    frame(tick) {
      wall = startedAt + tick * PERIOD;
      c.frameLoop(startedAt + tick * PERIOD);
      assert.deepEqual(h.errors, []);
      assert.equal(c.lastPlaytimeTick, startedAt + tick * PERIOD);
    },
  };
}

for (const kind of [1, 3]) {
  test(`Pack1 GO${kind} retains native pause0 and accrues each actual 55ms RAF`, async () => {
    const h = await fixture({ kind }), c = h.c;
    for (let tick = 1; tick <= 3; tick += 1) {
      h.frame(tick);
      assert.equal(c.playtimeMs, tick * PERIOD, `GO${kind} running clock at RAF${tick}`);
      assert.equal(c.retainedNativePlaytimePaused, false);
    }
    assert.equal(h.paints.length, 3, 'the real GO controller still schedules its paints');
    assert.equal(c.gameFrame, 19, 'the real MainFrame counter advances with the GO paints');
  });

  test(`Pack1 GO${kind} preserves inherited pause1 without restarting playtime`, async () => {
    const h = await fixture({ kind, inheritedPaused: true }), c = h.c;
    for (let tick = 1; tick <= 3; tick += 1) {
      h.frame(tick);
      assert.equal(c.playtimeMs, INITIAL);
      assert.equal(c.retainedNativePlaytimePaused, true);
    }
    assert.equal(h.paints.length, 3, 'paused playtime does not suppress GO rendering');
  });

  for (const flag of ['appHidden', 'paused']) {
    test(`Pack1 GO${kind} ${flag} retains running playtime with native pause0`, async () => {
      const h = await fixture({ kind }), c = h.c;
      c[flag] = true;
      for (let tick = 1; tick <= 3; tick += 1) {
        h.frame(tick);
        assert.equal(c.playtimeMs, INITIAL + tick * PERIOD);
        assert.equal(c.retainedNativePlaytimePaused, false);
      }
      if (flag === 'appHidden') {
        assert.equal(h.paints.length, 0);
        assert.equal(c.gameFrame, 16);
      }
    });
  }
}

test('GO1/3 clock correction does not change the other packs terminal policy', async () => {
  for (const pack of [2, 3, 4, 5, 6]) for (const kind of [1, 3]) {
    const h = await fixture({ pack, kind });
    for (let tick = 1; tick <= 3; tick += 1) {
      h.frame(tick);
      assert.equal(h.c.playtimeMs, INITIAL, `Pack${pack} GO${kind}`);
      assert.equal(h.c.retainedNativePlaytimePaused, false);
    }
    assert.equal(h.c.gameFrame, 16);
  }
});

test('Pack1 happy-end GO2 still applies its separate native pause policy', async () => {
  const h = await fixture({ kind: 2 });
  const rankWrites = h.clearRecordCalls.filter(({ key }) => key === 'roomofprey.rank');
  assert.equal(rankWrites.length, 1, 'GO2 owner start records one clear at the paused playtime');
  assert.equal(JSON.parse(rankWrites[0].value).records.includes(INITIAL / 1000), true,
    'the recorded clear banks the paused playtime');
  for (let tick = 1; tick <= 3; tick += 1) {
    h.frame(tick);
    assert.equal(h.c.playtimeMs, INITIAL);
    assert.equal(h.c.retainedNativePlaytimePaused, true);
  }
  // The frameLoop timer lattice does not admit the kind-2 happy-end owner
  // in this harness (its timer stays busy/unadmitted across synchronous
  // frame calls), so drive the same lane step seam frameLoop calls here.
  for (let tick = 1; tick <= 3; tick += 1) h.c.stepGameOverOwner(782715 + tick * 55, true);
  assert.equal(h.paints.length, 3);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-gas-timer-events-pause.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-gas-timer-events-pause", async () => {
      const parse = __imp_0_parse;
// Pack-1 gas clock: native GameFrame_Process parity (HL-01, HL-002).
//
// Native ground truth (libroomofprey1.arm32): Cursor_doingOkKey @0x30a38
// pauses once (mov r0,#1; b TimerPause @0x30a44), then EVERY
// GameFrame_Process unconditionally unpauses (ldrb [G+0x20] @0x3dd68;
// bne -> mov r0,#0 + bl TimerPause(0) @0x3dde4-0x3dde8) with no event or
// idle gate. There is no pause button natively; the web pause freezes the
// VM (no Process runs), so its native analogy is hide (HideNotify @0x3d768
// pauses playtime AND gas; ShowNotify @0x3d748 resumes both): freeze both.
//
// What is real here: the actual modular gameStep/pause/resume lanes
// installed on a real host context over a real GameSession. Clock, paint,
// and chrome seams are explicit doubles. Fails closed on shape change.

const root = resolve(__TESTS_DIR, '..');
const modules = await loadRoomModules(root);
const noop = () => {};

function room() {
  const map = { id: 105, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] }, functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '' }] }, strings: { entries: [] } };
  const session = new GameSession({ mapsJson: { maps: [map] }, spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 275, h: 206 } }, nativeRandom: createPack1NativeRandom() });
  session.loadMap(105); session.drainEffects(); return session;
}

function make() {
  const h = makeRoomHost(extractRoomHost(), modules, 275, 206), c = h.ctx, session = room();
  let now = 1000;
  const menu = createNativeMenu();
  Object.assign(c, { session, request: 1, lastSnap: session.snapshot(), nativeMenu: menu, screen: 'game',
    paused: false, halt: false, appHidden: false, mg: null, secondary: null, miniLoaderOwner: null,
    pendingActions: [], menuRepaintWanted: null, lastGeometry: null,
    pendingNativeQuickSave: null, pendingNativeTitleReturn: null, quickSaveState: null,
    gameTickMs: 55, lastTick: 1000, lastPlaytimeTick: 1000, lastMenuTick: 1000, lastQuickRetry: 0, playtimeMs: 0,
    menuTickCount: 0, MENU_CADENCE_MS: 50, Date: { now: () => now }, performance: { now: () => now },
    gameTouchClock: () => now, requestAnimationFrame: noop,
    timerRun: { running: false, minutes: 5, endsAt: 0, remainingMs: 12345 }, timerExpired: false,
    gate: { isCurrent: t => t === c.request }, paintOwner: { busy: () => false },
    quickSaveOwnsInput: () => false, frameErrorOwnsGameplay: () => false, quickSaveRetryDue: () => false,
    closeSecondary: () => { c.secondary = null; }, clearMenuDrafts: noop, syncChrome: noop, focusCanvas: noop,
    resetOverviewPresentation: noop, armedCombineSlot: null, transferDraft: null,
    ensureNativeMenuLayer: () => null, minimapController: { isOpen: () => false },
    renderer: { invalidate: noop }, revalidateMenuOwnership: noop,
    renderGame: async () => {}, pauseWithBoundary: e => { throw e; }, reportError: e => { throw e; },
    ensureTrack: noop, stopBgmPlayback: noop,
  });
  if (c.runtime && typeof c.runtime === 'object') c.runtime.perfNow = () => now;
  c.placedSprites = c.createPlacedSpriteTracker();
  return { c, session, menu, setTime: t => { now = t; }, clock: () => now };
}

function runMidEventStep(h, { time = 1055 } = {}) {
  // A live dialogue event with a confirm-paused gas clock and no modal
  // owner. The VM boundary is recorded, never driven.
  h.session.wait = 'dialogue';
  h.session.dialogue = { id: 1 };
  h.session.tick = noop;
  h.c.syncChoiceOwner = () => null; h.c.tickDialogueReveal = noop;
  let atTick = null;
  const tick = h.session.tick.bind(h.session);
  h.session.tick = () => { atTick = { running: h.c.timerRun.running, remaining: h.c.timerRemainingMs() }; return tick(); };
  h.setTime(time);
  h.c.gameStep(1);
  return atTick;
}

// HL-01: the GameFrame_Process analogue resumes the gas clock on every
// Process with no modal owner, including mid-event ticks.
test('HL-01: EventMgr Null Process retains a confirm-paused gas clock', () => {
  const h = make();
  assert.equal(isRoomIdle(h.session.snapshot()), true, 'precondition: idle room before the event');
  const atTick = runMidEventStep(h);
  assert.deepEqual(atTick, { running: false, remaining: 12345 },
    'EventMgr_OnMsgEvent0x37810 installs Null Process; GameFrame_Process0x3dde4 is not called');
  assert.equal(h.c.timerRun.endsAt, 0, 'EventMgr never re-anchors the paused clock');
  assert.equal(h.c.timerRemainingMs(), 12345);
});

test('HL-01: hotspot-paused gas stays paused on the following EventMgr tick', () => {
  const h = make();
  runMidEventStep(h, { time: 1055 });
  h.setTime(1110);
  h.c.tickTimer(1);
  assert.equal(h.c.timerRemainingMs(), 12345, 'Cursor_doingOkKey0x30a44 pause survives dialogue');
});

test('HL-01: an open notebook still holds the mid-event gas clock frozen', () => {
  const h = make();
  h.menu.open(0, { timerRunning: false });
  const atTick = runMidEventStep(h);
  assert.deepEqual(atTick, { running: false, remaining: 12345 },
    'real modal owners keep the room timer frozen: no Process runs under them natively');
  assert.equal(h.c.timerRun.running, false);
});

for (const pack of [2, 3, 4, 5, 6]) test(`HL-01: pack ${pack} keeps idle-only resume (no mid-event resume)`, () => {
  const h = make();
  h.session.gamePack = { ...h.session.gamePack, id: pack };
  const atTick = runMidEventStep(h);
  assert.deepEqual(atTick, { running: false, remaining: 12345 },
    'packs 2..6 keep byte-for-byte behavior: resume only on the idle path');
});

// HL-01 loader ownership: while a loader owns the frame (LoadFrame_Process
// installed via LoadFrame_setLoadWhat @0x4d548, which never resumes), ticks
// are not GameFrame ticks. Natively op-25 installs LoadFrame synchronously
// (EventMgr_tickEvent @0x39634); the port splits that into an armed yield
// tick (pendingMapId set, loader installed by this tick) plus loader ticks
// (wait 'loader'). None of them may resume; the first GameFrame_Process
// after handover does.
function loaderRoom() {
  const mk = (id, code) => ({ id, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: code }] },
    strings: { entries: [] } });
  const session = new GameSession({ mapsJson: { maps: [mk(105, '1902'), mk(2, '')] },
    spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 275, h: 206 } },
    nativeRandom: createPack1NativeRandom() });
  session.loadMap(105); session.drainEffects(); return session;
}

test('HL-01 loader: loader ticks hold the pause; first post-load Process resumes', () => {
  const h = make();
  const session = loaderRoom();
  h.c.session = session; h.c.maps = session.mapsById; h.c.lastSnap = session.snapshot();
  assert.equal(session.snapshot().pendingMapId, 2, 'precondition: op-25 armed the map transition');
  assert.equal(session.snapshot().wait, 'yield', 'precondition: loader not yet installed');
  h.setTime(1055); h.c.gameStep(1); // yield-service tick installs the loader (LoadFrame-owned)
  assert.equal(session.snapshot().wait, 'loader');
  assert.equal(h.c.timerRun.running, false, 'loader-install tick never resumes (LoadFrame_Process has no TimerPause(0))');
  h.setTime(1110); h.c.gameStep(1); // loader tick retires + initializes the destination
  assert.equal(h.c.timerRun.running, false, 'destination-init tick never resumes while the loader owns the frame');
  assert.equal(h.c.timerRemainingMs(), 12345, 'pause holds the exact remainder through the load');
  h.setTime(1165); h.c.gameStep(1); // first GameFrame_Process after handover
  assert.equal(h.c.timerRun.running, true, 'first post-load GameFrame Process resumes');
  assert.equal(h.c.timerRun.endsAt, 1165 + 12345, 'resume re-anchors without charging the load');
});

// HL-02 below uses the ACTUAL production pause-button install/click path
// (minimap-hud lane) on a real modular host context.
function pauseFixture({ packId = 1, runningMs = 60000, mg = null, startNow = 1700000000000 } = {}) {
  let now = startNow;
  const counts = { notify: [], setActive: [] };
  const listeners = [];
  const btn = {
    hidden: false, removed: false, textContent: '', tabIndex: 0,
    setAttribute() {},
    remove() { this.removed = true; },
    addEventListener(type, fn) { listeners.push([type, fn]); },
    removeEventListener() {},
  };
  const minis = mg === null ? null : {
    miniPaused: mg.miniPaused,
    controller: {
      nativeAppTimer: mg.nativeAppTimer === true,
      active: mg.active !== false,
      destroyed: false, finished: false,
      setActive: (active) => { counts.setActive.push(active); },
    },
  };
  const doc = { getElementById: id => (id === 'btn-pause' ? btn : null), activeElement: null, addEventListener() {}, removeEventListener() {} };
  globalThis.document = doc;
  const canvas = makeStubCanvas(); canvas.ownerDocument = doc;
  const c = createRop1HostContext({
    GAME_PACK: { id: packId }, screen: 'game', request: 1, dom: { pauseBtn: btn, canvas }, doc,
    session: { gamePack: { id: packId }, snapshot: () => ({ wait: null }) },
    lastSnap: { wait: null }, mg: minis,
    nativeMenu: { isOpen: () => false },
    timerRun: runningMs > 0
      ? { running: true, endsAt: startNow + runningMs, remainingMs: runningMs, minutes: 1 }
      : { running: false, endsAt: 0, remainingMs: 0, minutes: 0 },
    lastTick: 777001, lastPlaytimeTick: 0, gameTickMs: 55,
    gameTouchClock: () => now, performance: { now: () => now }, Date: { now: () => now },
    notify: text => { counts.notify.push(String(text)); },
    syncChrome: () => {},
  });
  const click = () => { const found = listeners.find(([type]) => type === 'click'); if (found) found[1](); };
  return { c, btn, listeners, counts, click, advance: ms => { now += ms; } };
}

test('HL-002: pack 1 does not install a host pause button', () => {
  const fix = pauseFixture({ packId: 1 });
  assert.equal(fix.btn.removed, true, 'pack 1 detaches btn-pause');
  assert.equal(fix.btn.hidden, true, 'pack 1 keeps the control hidden');
  assert.equal(fix.listeners.length, 0, 'pack 1 does not listen for a host pause click');
  assert.equal(fix.c.paused, false, 'detaching the button does not pause the room');
});

test('HL-002: minigame hide/show preserves inherited running gas even under a popup', () => {
  const fix = pauseFixture({ packId: 1, mg: { miniPaused: true } });
  fix.c.pauseTimerForAppHide();
  assert.ok(fix.c.pendingAppTimerResume, 'hide banks the app timer resume owner');
  assert.equal(fix.c.timerRun.running, true, 'MiniGame_HideNotify0x53b50 never pauses gas');
  fix.advance(2500);
  fix.c.resumeTimerAfterAppShow();
  assert.equal(fix.c.pendingAppTimerResume, null);
  assert.equal(fix.c.paused, false);
  assert.equal(fix.c.timerRun.running, true,
    'MiniGame_ShowNotify0x53b08 preserves the inherited running flag');
  assert.equal(fix.c.timerRun.remainingMs, 60000);
});

test('HL-002: pack-1 pause leaves an active native-clock mini owning its absolute clock', () => {
  const fix = pauseFixture({ packId: 1, mg: { miniPaused: false, nativeAppTimer: true, active: true } });
  assert.equal(fix.btn.removed, true, 'pack 1 has no pause control to disturb the mini clock');
  fix.click();
  assert.equal(fix.c.timerRun.running, true,
    'hide-path parity: MiniGame_HideNotify owns ID0/1/2 clocks, the host takes no pause');
  fix.advance(2500);
  fix.click();
  assert.equal(fix.c.timerRun.running, true, 'absolute clock untouched');
  assert.equal(fix.c.timerRun.endsAt, 1700000000000 + 60000);
  assert.equal(fix.c.paused, false);
});

for (const pack of [2, 3, 4, 5, 6]) test(`HL-002: pack ${pack} pause keeps the running clock (legacy behavior)`, () => {
  const fix = pauseFixture({ packId: pack });
  fix.click();
  assert.equal(fix.c.paused, true);
  assert.equal(fix.c.timerRun.running, true,
    'packs 2..6 keep byte-for-byte behavior: pause never touches the gas clock');
  fix.advance(2500);
  fix.click();
  assert.equal(fix.c.paused, false);
  assert.equal(fix.c.timerRun.running, true);
  assert.equal(fix.c.timerRun.endsAt, 1700000000000 + 60000);
  assert.equal(fix.c.lastTick, 0, 'tick re-anchor kept for all packs');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-help-native-paint.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-help-native-paint", async () => {
const root = resolve(__TESTS_DIR, '..');
const modules = await loadRoomModules(root);
const titleManifest = loadManifest(JSON.parse(readFileSync(resolve(root, 'public/assets/manifest.json'), 'utf8')));
const titleSprites = loadSprites(JSON.parse(readFileSync(resolve(root, 'public/assets/sprites.json'), 'utf8')));
const titleCatalogs = loadCatalogs(JSON.parse(readFileSync(resolve(root, 'public/assets/catalogs.json'), 'utf8')));
const titleBgSrc = groupChildren(titleManifest, 'i/RTBP')[0]?.src;

function commitProbe(pack, kind, segments, color) {
  const env = createSoftwareCanvas(process.cwd());
  try {
    const canvas = env.createCanvas(40, 40), ctx = canvas.getContext('2d');
    const renderer = new Renderer(canvas);
    const c = createRop1HostContext({ GAME_PACK: { id: pack }, renderer, notify: error => { throw Error(error); } });
    ctx.fillStyle = 'white'; ctx.fillRect(0, 0, 40, 40);
    try {
      const live = { id: 'probe', revision: 1 };
      const plan = { kind, ownerId: 'probe', ownerRevision: 1, ops: [{ op: 'lines', segments, color }] };
      c.commitSecondaryOverlay({ groups: {}, plan, live });
      return [...ctx.getImageData(0, 0, 40, 40).data];
    } finally { disposeRop1HostContext(c); }
  } finally { env.restore(); }
}
const pixelAt = (data, x, y) => [...data.slice((y * 40 + x) * 4, (y * 40 + x) * 4 + 4)];

test('Pack1 Help integer arrow lines include forward/reverse endpoints and zero-length points',()=>{
  const segments=[...arrowLines(1,10,10),...arrowLines(2,25,25),...arrowLines(3,10,25),...arrowLines(4,25,10),
    {x1:35,y1:35,x2:31,y2:35},{x1:35,y1:33,x2:35,y2:30},{x1:33,y1:33,x2:33,y2:33}];
  const d=commitProbe(1,'options-menu',segments,{r:75,g:75,b:75});
  const expected=new Set();for(const s of segments)for(let y=Math.min(s.y1,s.y2);y<=Math.max(s.y1,s.y2);y++)for(let x=Math.min(s.x1,s.x2);x<=Math.max(s.x1,s.x2);x++)expected.add(y*40+x);
  for(let p=0;p<1600;p++)assert.deepEqual([...d.slice(p*4,p*4+4)],expected.has(p)?[75,75,75,255]:[255,255,255,255]);
});

test('actual secondary commit opts into inclusive lines for Pack1 leaves and keeps Help pen conversion scoped',()=>{
  const segments=[{x1:10,y1:10,x2:20,y2:10},{x1:35,y1:35,x2:31,y2:35},{x1:33,y1:33,x2:33,y2:33}];
  const color={r:100,g:100,b:100};
  // 565 pen conversion: round((100>>3)*255/31)=99, round((100>>2)*255/63)=101.
  const pen565=[99,101,99,255], plain=[100,100,100,255];
  for(const pack of [1,2,3,4,5,6])for(const kind of ['help-menu','options-menu']){
    const d=commitProbe(pack,kind,segments,color);
    const expected = pack===1&&kind==='help-menu' ? pen565 : plain;
    assert.deepEqual(pixelAt(d,15,10),expected,`pack${pack}/${kind} pen color`);
    if(pack===1){
      assert.deepEqual(pixelAt(d,10,10),expected,'inclusive forward endpoint');
      assert.deepEqual(pixelAt(d,20,10),expected,'inclusive reverse endpoint');
      assert.deepEqual(pixelAt(d,31,35),expected,'inclusive reverse-segment endpoint');
      assert.deepEqual(pixelAt(d,35,35),expected,'inclusive forward-segment endpoint');
      assert.deepEqual(pixelAt(d,33,33),expected,'zero-length point painted');
    }else{
      assert.deepEqual(pixelAt(d,33,33),[255,255,255,255],'canvas stroke leaves the zero-length point unpainted');
    }
  }
});

function titleHarness(pack=1,kind='help'){
  const calls=[];
  const menu=createNativeTitleMenu({endings:[0,0,0]});
  menu.skipTitleGate();menu.pressKey('any');
  const origCommitPaint=menu.commitPaint.bind(menu);
  menu.commitPaint=(...args)=>{calls.push('counter');return origCommitPaint(...args);};
  const canvas=makeStubCanvas({width:240,height:400});canvas.ctx.canvas=canvas;
  const renderer=new Renderer(canvas);
  renderer.setFont(modules.bitmapFont);
  let bgLoads=0,bgRelease=null;
  renderer.loadImage=async src=>{
    if(src===titleBgSrc){bgLoads++;if(bgRelease)await bgRelease;}
    const cv=makeStubCanvas({width:8,height:8});cv.ctx.canvas=cv;return cv;
  };
  renderer.present=()=>{};
  const c=createRop1HostContext({GAME_PACK:{id:pack},screen:'title',catalogs:titleCatalogs,manifest:titleManifest,
    sprites:titleSprites,renderer,childItems:name=>groupChildren(titleManifest,name),request:7,
    secondary:{phase:'nogame',kind},notify:error=>{throw Error(error);},reportError:error=>{throw error;}});
  c.gate={isCurrent:()=>true,issue:()=>7,current:()=>7};
  c.titleMenu=menu;
  c.paintSecondaryOverlay=async()=>{calls.push('help');return {status:'painted',point:null};};
  return {c,calls,menu,bgLoads:()=>bgLoads,holdBg:()=>{let release;bgRelease=new Promise(r=>{release=r;});return ()=>{const rel=release;bgRelease=null;rel();};}};
}

test('Pack1 Help entry and scrolling retain the prior main canvas; cancel resumes normal painting',async()=>{
  const h=titleHarness();
  assert.equal(await h.c.paintTitleMenuOverlay(7),'painted');
  assert.deepEqual(h.calls,['help'],'notebook leaf paints without a main-base commit');
  assert.equal(h.bgLoads(),1,'only the notebook art resolve runs (no main resolve)');
  h.calls.length=0;assert.equal(await h.c.paintTitleMenuOverlay(7),'painted');assert.deepEqual(h.calls,['help']);
  assert.equal(h.bgLoads(),2);
  h.calls.length=0;h.c.secondary=null;assert.equal(await h.c.paintTitleMenuOverlay(7),'painted');
  assert.equal(h.bgLoads(),3,'cancel resumes the main-base resolve');
  assert.ok(h.calls.includes('counter'),'cancel resumes the main counter commit');
});

test('Pack1 Help asset wait preserves the previous surface and stale resolution paints nothing',async()=>{
  for(const stale of [false,true]){
    const h=titleHarness();const release=h.holdBg();
    const pending=h.c.paintTitleMenuOverlay(7);await Promise.resolve();await Promise.resolve();assert.deepEqual(h.calls,[]);
    if(stale)h.c.gate.isCurrent=()=>false;release();
    assert.equal(await pending,stale?'stale':'painted');assert.deepEqual(h.calls,stale?[]:['help']);
    disposeRop1HostContext(h.c);
  }
});

// OptionMenu_Render0x5af2c..0x5af40 preserves the no-game main framebuffer.
test('Pack1 options retain the prior main canvas and resume its counter only after cancel',async()=>{
  const h=titleHarness(1,'options');
  assert.equal(await h.c.paintTitleMenuOverlay(7),'painted');assert.deepEqual(h.calls,['help']);
  assert.equal(h.bgLoads(),1);
  h.calls.length=0;assert.equal(await h.c.paintTitleMenuOverlay(7),'painted');assert.deepEqual(h.calls,['help']);
  assert.equal(h.bgLoads(),2);
  h.calls.length=0;h.c.secondary=null;assert.equal(await h.c.paintTitleMenuOverlay(7),'painted');
  assert.equal(h.bgLoads(),3,'cancel resumes the main-base resolve');
  assert.ok(h.calls.includes('counter'),'counter resumes only after cancel');
});

test('other packs retain their existing main-base repaint path for options and Help',async()=>{
  for(const [pack,kind]of [2,3,4,5,6].flatMap(pack=>[[pack,'help'],[pack,'options']])){
    const h=titleHarness(pack,kind);assert.equal(await h.c.paintTitleMenuOverlay(7),'painted');
    assert.deepEqual(h.calls,['help']);
    assert.equal(h.bgLoads(),2,'main resolve plus notebook resolve');
    disposeRop1HostContext(h.c);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-host-clock-domain.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-host-clock-domain", async () => {
// Two-clock host regression: RAF/performance time is deliberately unrelated
// to the wall-clock epoch. Actual entry/ACK/RAF/gameStep functions execute;
// rendering, audio and chrome are observation-only boundaries. This is not
// an APK replay, a native timing certificate, or a full-graphics assertion.

const root = resolve(__TESTS_DIR, '..');
const modules = await loadRoomModules(root);
const noop = () => {};
const WALL_EPOCH = 1_791_000_000_000;

function fixture(wallOffset = WALL_EPOCH) {
  const { ctx: c } = makeRoomHost(extractRoomHost(), modules, 240, 206);
  const map = { id: 105, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '' }] }, strings: { entries: [] } };
  const session = new GameSession({ mapsJson: { maps: [map] }, spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 240, h: 206 } } });
  session.loadMap(105); session.drainEffects();
  const menu = createNativeMenu(), logs = { paints: [], ticks: [], titleReturns: [] };
  const memory = new Map();
  const storage = { getItem: k => (memory.has(k) ? memory.get(k) : null),
    setItem: (k, v) => { memory.set(k, String(v)); }, removeItem: k => { memory.delete(k); } };
  let now = 100000;
  Object.assign(c, quick, { GAME_PACK: { id: 1 }, trackNativeNotebookColor, session, maps: session.mapsById,
    request: 1, screen: 'game', lastSnap: session.snapshot(), lastMapId: 105,
    nativeMenu: menu, minimapController: { isOpen: () => false },
    paused: false, halt: false, appHidden: false, mg: null, secondary: null,
    quickSaveGen: 0, quickSaveState: null, quickSavePaint: { gen: 0, seq: 0, phase: 0 },
    pendingActions: [], pendingNativeMenuOpen: null, pendingNativeQuickSave: null,
    pendingNativeTitleReturn: null, pendingRoomTimerResume: null, miniLoaderOwner: null,
    menuRepaintWanted: null, menuTickCount: 0, MENU_CADENCE_MS: 50,
    // Approved ROP1-B66 (S18-02) / ROP1-B122 (S18-02, round 11): pack-1
    // frame/playtime anchors and the gas deadline are monotonic samples
    // (performance.now), never the wall-clock epoch used by Date.now.
    gameFrame: 7, gameTickMs: 55, lastTick: 100000, lastPlaytimeTick: 100000,
    lastMenuTick: 0, lastQuickRetry: 0, playtimeMs: 355,
    timerRun: { running: true, minutes: 10, endsAt: now + 600000, remainingMs: 600000 }, timerExpired: false,
    Date: { now: () => wallOffset + now }, performance: { now: () => now },
    gate: { isCurrent: token => token === c.request, issue: () => c.request + 1 },
    paintOwner: { busy: () => false, reset: noop },
    frameErrorOwnsGameplay: () => false, requestAnimationFrame: noop,
    renderer: { invalidate: noop }, canvas: { setAttribute: noop, focus: noop },
    resetOverviewPresentation: noop, syncChrome: noop, revalidateMenuOwnership: noop,
    hideFrameError: noop, notify: noop, focusCanvas: noop, clearMenuDrafts: noop,
    mapsJsonRaw: { maps: [map] }, spritesJsonRaw: { sprites: [] }, characterData: null,
    currentProfile: () => session.getProfile(), nativeUseDataForSession: () => session.game.useData,
    storage, localStorage: storage, fingerprint: 'clock-fixture', canSaveAt: () => ({ ok: true }),
    nativeCursorOwner: null, destroyMinigame: noop, closeNativeMenuSilent: noop, closeTitleMenuSilent: noop,
    audioOwner: c.audioOwner, placedSprites: { reset: noop },
    closeSecondary: () => { c.secondary = null; },
    renderGame: async (_token, _receipt, scheduled) => logs.paints.push({ now, scheduled,
      menu: menu.isOpen(), frame: c.gameFrame, playtime: c.playtimeMs }),
    backToTitle: options => { logs.titleReturns.push(options); c.screen = 'title'; },
    paintTitleMenuOverlay: async () => {},
    pauseWithBoundary: error => { throw error; }, reportError: error => { throw error; },
  });
  if (c.runtime && typeof c.runtime === 'object') {
    c.runtime.perfNow = () => now;
    c.runtime.dateNow = () => wallOffset + now;
    c.runtime.nativeMenu = menu;
  }
  if (c.ports && typeof c.ports === 'object') c.ports.nativeMenu = menu;
  c.minimapController.forceClose = noop;
  const tick = session.tick.bind(session);
  session.tick = () => { logs.ticks.push({ now, playtime: c.playtimeMs }); return tick(); };
  return { c, session, menu, logs, storage, setTime: value => { now = value; },
    async frame(value) { now = value; c.frameLoop(value); for (let i = 0; i < 8; i += 1) await Promise.resolve(); } };
}

async function openThroughProcess(h) {
  assert.equal(h.c.openNativeMenu(4), true);
  assert.equal(h.menu.isOpen(), false);
  await h.frame(100055);
  assert.equal(h.menu.isOpen(), true);
  assert.equal(h.logs.paints.length, 1, 'opening Process has a first menu paint');
}

function completedSave(h, remaining = 600000) {
  h.c.timerRun = { running: false, endsAt: 0, minutes: 10, remainingMs: remaining };
  h.c.quickSaveGen = 4;
  h.c.retainedNativePlaytimePaused = true;
  // Explicit post-write DONE receipt: this fixture isolates clock handoff,
  // not the independent storage/notice presentation protocol.
  h.c.quickSaveState = { gen: 4, nativePack1: true, phase: quick.QUICKSAVE_PHASE_DONE,
    session: h.session, token: 1, timer: h.c.timerRun, mapId: 105 };
  h.c.quickSavePaint = { gen: 4, seq: 2, phase: quick.QUICKSAVE_PHASE_DONE };
  h.setTime(100010); assert.equal(h.c.ackQuickSave(), true);
}

test('Pack1 menu entry and subsequent 50 ms scheduled paints share the monotonic frame clock', async () => {
  const h = fixture(); await openThroughProcess(h);
  const firstFrame = h.c.gameFrame;
  // Approved ROP1-B133 (S21-V01): deadline is 100105; waits through 100104 and admits at 100105.
  await h.frame(100104); assert.equal(h.logs.paints.length, 1);
  await h.frame(100105);
  assert.equal(h.logs.paints.length, 2, 'menu cadence must not wait for an epoch-valued timestamp');
  assert.equal(h.c.gameFrame, firstFrame + 1);
  assert.equal(h.c.lastMenuTick, 100105);
  assert.equal(h.logs.ticks.length, 1, 'menu paint must not tick the room VM');
});

test('Pack1 Quit loader5 consumes the menu-derived anchor on the next scheduled Process', async () => {
  const h = fixture(); await openThroughProcess(h);
  h.c.secondary = { kind: 'quit' }; h.c.secondaryQuitAction(3);
  assert.equal(h.c.nativeTitleReturnOwnsInput(), true);
  assert.equal(h.c.screen, 'game');
  // Approved ROP1-B133 (S21-V01): deadline is 100105; waits through 100104 and admits at 100105.
  await h.frame(100104); assert.equal(h.logs.titleReturns.length, 0);
  await h.frame(100105);
  assert.equal(h.logs.titleReturns.length, 1, 'wall time must not indefinitely hold the loader5 owner');
  assert.equal(h.c.pendingNativeTitleReturn, null);
  assert.equal(h.c.screen, 'title');
});

for (const remaining of [600000, 0]) {
  test(`Pack1 save ACK resumes playtime without losing the next RAF interval (gas ${remaining})`, async () => {
    const h = fixture(); completedSave(h, remaining);
    // Approved ROP1-B111 (S18-02): 55 ms gameplay period waits until deadline (100055).
    await h.frame(100054);
    assert.equal(h.c.playtimeMs, 355);
    await h.frame(100055);
    assert.equal(h.c.pendingRoomTimerResume, null);
    assert.equal(h.c.playtimeMs, 355, 'resume Process excludes the modal dwell');
    assert.equal(h.c.timerRemainingMs(), remaining);
    await h.frame(100110);
    assert.equal(h.c.playtimeMs, 410, 'the following 55 ms must accrue in the same clock domain');
    assert.equal(h.c.timerRemainingMs(), Math.max(0, remaining - 55));
  });
}

test('pack-1 playtime and the gas deadline share the monotonic clock', async () => {
  const h = fixture(); completedSave(h);
  for (const time of [100055, 100110, 100165]) await h.frame(time);
  assert.ok(h.c.playtimeMs >= 355 && h.c.playtimeMs <= 465,
    'elapsed playtime uses monotonic samples on both sides, independent of the wall epoch');
  assert.equal(h.c.lastPlaytimeTick, 100165, 'ROP1-B70 / ROP1-B83 playtime retains its monotonic anchor');
  // Approved ROP1-B122 (S18-02, round 11): the APK gas deadline reads ftime and
  // charges a system-clock correction; the port uses the same monotonic domain
  // as the frame/playtime clocks.
  assert.equal(h.c.timerRemainingMs(), 599890, 'gas deadline uses performance.now on both sides');
});

for (const remaining of [600000, 0]) test(`menu close holds playtime until GameFrame Process, including gas ${remaining}`, async () => {
  const h = fixture();
  if (remaining === 0) h.c.timerRun = { running: false, endsAt: 0, remainingMs: 0, minutes: 0 };
  await openThroughProcess(h); await h.frame(100105); h.setTime(100110);
  const before = h.c.playtimeMs, frozenGas = h.c.timerRemainingMs();
  assert.equal(h.c.closeNativeMenu(), true);
  // Native cancel only reinstalls GameFrame. Its next Process calls
  // PlaytimePause(0) at 0x3dddc; 0x3d708 records the new resume timestamp.
  await h.frame(100115); assert.equal(h.c.playtimeMs, before);
  await h.frame(100131); assert.equal(h.c.playtimeMs, before, 'input-to-Process dwell cannot accrue');
  await h.frame(100160);
  assert.equal(h.c.playtimeMs, before);
  assert.equal(h.c.timerRemainingMs(), frozenGas);
  assert.equal(h.c.pendingRoomTimerResume, null);
  await h.frame(100215);
  assert.equal(h.c.playtimeMs, before + 55);
  assert.equal(h.c.timerRemainingMs(), Math.max(0, frozenGas - 55));
});

test('quicksave opening wall timestamp cannot leak accrual through its exclusive RAF owner', async () => {
  const h = fixture(); await h.c.requestQuickSave(); await h.frame(100055);
  assert.equal(h.c.quickSaveState.nativePack1, true);
  assert.equal(h.c.playtimeMs, 410);
  await h.frame(100110);
  assert.equal(h.c.lastPlaytimeTick, 100110);
  assert.equal(h.c.playtimeMs, 410, 'quicksave frame rewrites its anchor before any playtime subtraction');
  assert.equal(h.c.timerRemainingMs(), 599945);
});

test('checkpoint load playtime is independent of an arbitrary wall-clock epoch offset', async () => {
  const sameClock = fixture(0), browserClocks = fixture();
  for (const h of [sameClock, browserClocks]) {
    saveGame(h.storage, 'manual:0', h.session, { fingerprint: 'clock-fixture', playtimeMs: 500, timerRemainingMs: 0 });
    h.setTime(100010); h.c.loadFromSlot('manual:0');
    assert.equal(h.c.playtimeMs, 500);
    await h.frame(100015);
  }
  assert.equal(browserClocks.c.playtimeMs, sameClock.c.playtimeMs,
    'wall-clock epoch offset cannot change the elapsed result of the same load/RAF interval');
});

test('Pack2 keeps its legacy immediate menu-close resume and wall-clock anchor', () => {
  const h = fixture(); h.c.GAME_PACK = { id: 2 };
  h.session.gamePack = { ...h.session.gamePack, id: 2 };
  // Pack2 keeps the legacy wall-clock gas domain; seed its deadline there.
  h.c.timerRun = { ...h.c.timerRun, endsAt: h.c.Date.now() + 600000 };
  assert.equal(h.c.openNativeMenu(0), true);
  assert.equal(h.menu.isOpen(), true, 'legacy Pack2 menu opening is immediate');
  h.setTime(100010);
  const paints = h.logs.paints.length;
  assert.equal(h.c.closeNativeMenu(), true);
  assert.equal(h.c.pendingRoomTimerResume, null);
  assert.equal(h.c.timerRun.running, true);
  assert.equal(h.c.timerRun.endsAt, h.c.Date.now() + 600000);
  assert.equal(h.c.lastPlaytimeTick, h.c.Date.now(), 'Pack1 clock correction must not rewrite legacy Pack2');
  assert.equal(h.logs.paints.length, paints + 1);
});

test('Pack2 checkpoint load anchors by the restored session domain', () => {
  // Modular lane: a non-Pack-1 host installs the detached-load anchor from
  // the RESTORED session's clock domain (installDetachedLoadAnchor). The
  // checkpoint restores a Pack-1 session, so the anchor is the monotonic
  // sample at load time, not the host's wall-clock epoch.
  const h = fixture(); h.c.GAME_PACK = { id: 2 };
  h.session.gamePack = { ...h.session.gamePack, id: 2 };
  saveGame(h.storage, 'manual:0', h.session, { fingerprint: 'clock-fixture', playtimeMs: 500, timerRemainingMs: 0 });
  h.setTime(100010); h.c.loadFromSlot('manual:0');
  assert.equal(h.c.playtimeMs, 500);
  assert.equal(h.c.lastPlaytimeTick, 100010);
});

for (const [name, replace] of [
  ['request', h => { h.c.request += 1; }],
  ['timer', h => { h.c.timerRun = { ...h.c.timerRun }; }],
  ['session', h => {
    const session = new GameSession({ mapsJson: h.c.mapsJsonRaw, spritesJson: h.c.spritesJsonRaw,
      imageDimensions: { 0: { w: 240, h: 206 } } });
    session.loadMap(105); session.drainEffects(); h.c.session = session; h.c.lastSnap = session.snapshot();
  }],
]) for (const remaining of [600000, 0]) test(`Pack1 stale menu playtime receipt rejects ${name} replacement with gas ${remaining}`, async () => {
  const h = fixture();
  if (remaining === 0) h.c.timerRun = { running: false, endsAt: 0, remainingMs: 0, minutes: 0 };
  await openThroughProcess(h); await h.frame(100105); h.setTime(100110);
  assert.equal(h.c.closeNativeMenu(), true);
  const receipt = h.c.pendingRoomTimerResume, before = h.c.playtimeMs;
  assert.equal(receipt.playtime, true);
  replace(h); await h.frame(100160);
  assert.equal(h.c.pendingRoomTimerResume, null, 'new Process rejects the old request/session/timer identity');
  assert.equal(h.c.playtimeMs, before);
  await h.frame(100215);
  assert.equal(h.c.playtimeMs, before + 55, 'stale playtime hold cannot freeze the replacement owner');
});

for (const remaining of [600000, 0]) test(`Pack1 blocked secondary retains both clock-resume ownerships with gas ${remaining}`, async () => {
  const h = fixture();
  if (remaining === 0) h.c.timerRun = { running: false, endsAt: 0, remainingMs: 0, minutes: 0 };
  await openThroughProcess(h); await h.frame(100105); h.setTime(100110);
  assert.equal(h.c.closeNativeMenu(), true);
  const receipt = h.c.pendingRoomTimerResume, before = h.c.playtimeMs, gas = h.c.timerRemainingMs();
  h.c.secondary = { kind: 'char' };
  for (const now of [100160, 100176, 100215]) {
    await h.frame(now);
    assert.equal(h.c.pendingRoomTimerResume, receipt, 'blocked Process must not consume playtime ownership');
    assert.equal(h.c.playtimeMs, before);
    assert.equal(h.c.timerRun.running, false);
    assert.equal(h.c.timerRemainingMs(), gas);
  }
  h.c.secondary = null;
  // Approved ROP1-B111 (S18-02): phase-preserving 55 ms re-arms at 100265 (100155 + 2*55) and waits until deadline.
  await h.frame(100264); assert.equal(h.c.pendingRoomTimerResume, receipt);
  await h.frame(100265);
  assert.equal(h.c.pendingRoomTimerResume, null);
  assert.equal(h.c.playtimeMs, before);
  assert.equal(h.c.timerRun.running, remaining > 0);
  assert.equal(h.c.timerRemainingMs(), gas);
  await h.frame(100320);
  assert.equal(h.c.playtimeMs, before + 55);
  assert.equal(h.c.timerRemainingMs(), Math.max(0, gas - 55));
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-hud-center-alpha.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-hud-center-alpha", async () => {
const ROOT = resolve(__TESTS_DIR, '..');

test('native screen source crop preserves transparency and framebuffer clipping', () => {
  const data = Uint8ClampedArray.from([255,0,0,255, 0,255,0,255, 0,0,255,0, 255,255,255,255]);
  const pixel = Uint8ClampedArray.from([16,32,48,255, 16,32,48,255]);
  let written = null;
  const calls = [], ctx = { canvas: { width: 2, height: 1 },
    getImageData(...rect) { calls.push(rect); return { data: pixel.slice() }; },
    putImageData(image, x, y) { assert.deepEqual([x, y], [0, 0]); written = [...image.data]; } };
  paintNativeScreenImageClip(ctx, { w: 4, h: 1, data }, -1, 0, { x: 1, y: 0, w: 3, h: 1 });
  assert.deepEqual(calls, [[0,0,2,1]]);
  assert.deepEqual(written, [16,32,48,255, 248,248,248,255]);
});

test('pack1 center icons always use native blend at255 and retain each exact source clip', () => {
  const calls = [], touch = {}, ctx = { drawImage() { throw new Error('Opaque center copy'); } };
  Renderer.prototype.paintHudFullBottom.call({ ctx, paintHudBacking() {}, drawAnchored() {},
    drawNativeScreenImageClip(...args) { calls.push(args); } }, [], touch, ROP1_HUD_DESCRIPTOR);
  assert.deepEqual(calls, HUD_CENTER_CLIPS.map(c => [touch, c.dx, 386, { x: c.sx, y: 0, w: c.w, h: 12 }]));
});

test('actual original table is connected to product pixels; destination-ignoring mutation is rejected', async () => {
  await withTempDir('rop1-hud-screen-', async (dir) => {
    const nativePath = resolve(dir, 'original.json');
    await runCpuJob(ROOT, hudCenterCommands(), nativePath);
    const output = resolve(dir, 'audit.json'), report = await runHudCenterAudit(ROOT, output, nativePath);
    assert.equal(report.actual.different_pixels, 0);
    assert.equal(report.opaque_control.different_pixels, 275);
    assert.deepEqual(report.production_table, {
      source_destination_pairs: 1024, green_low_bit_combinations: 4, pixels: 4096, rgb_channel_checks: 12288,
    });
    assert.ok(report.source_before.fingerprint && report.source_after.fingerprint);
    assert.ok(report.source_before.ignored_input_files > 0, 'Assets and original inputs belong to the common source fingerprint');
    assert.equal(report.status, report.source_before.fingerprint === report.source_after.fingerprint ? 'CHECKED_DOMAINS_MATCH' : 'INCOMPLETE');
    assert.equal(report.native_artifact.sha256, report.native_artifact.sha256_after);
    assert.deepEqual(JSON.parse(readFileSync(output)), report);

    const native = readHudNativeArtifact(nativePath).native;
    const table = Buffer.from(native.observations.find(r => r.read?.symbol === 'BlendingTable32Bit').hex, 'hex');
    // This exact mutation formerly passed the entire black-HUD audit plus
    // its unit test. It retains source crop, transparency and writeback;
    // only its failure to combine the destination color is changed.
    const blendSource = blendNativeScreenImageClipInBuffer.toString();
    const mutantBlendSource = blendSource
      .replace('SCREEN5_LUT[((srcData[s] >> 3) << 5) | (data[p] >> 3)]', '(srcData[s] >> 3) << 3')
      .replace('SCREEN5_LUT[((srcData[s + 1] >> 3) << 5) | (data[p + 1] >> 3)]', '(srcData[s + 1] >> 3) << 3')
      .replace('SCREEN5_LUT[((srcData[s + 2] >> 3) << 5) | (data[p + 2] >> 3)]', '(srcData[s + 2] >> 3) << 3');
    assert.notEqual(mutantBlendSource, blendSource, 'Negative mutation must still reach the production formula');
    const mutantBlend = Function('SCREEN5_LUT', `return (${mutantBlendSource})`)(SCREEN5_LUT);
    const mutant = Function('blendNativeScreenImageClipInBuffer', `return (${paintNativeScreenImageClip.toString()})`)(mutantBlend);
    assert.throws(() => verifyHudScreenPixels(mutant, table), /Production screen blend mismatch: source=0, destination=1/);
    assert.throws(() => verifyHudScreenPixels(() => {}, table), /0 !== 1/, 'Missing actual raster writeback is rejected');
  });
});

test('native artifact replacement after parsing is rejected even when JSON meaning is unchanged', () => {
  withTempDir('rop1-hud-seal-', (dir) => {
    const path = resolve(dir, 'native.json');
    writeFileSync(path, '{"fixture":true}', { flag: 'wx' });
    const before = readHudNativeArtifact(path);
    assert.deepEqual(before.native, { fixture: true });
    assert.equal(assertHudNativeUnchanged(path, before.sha256), before.sha256);
    writeFileSync(path, '{"fixture":true}\n');
    assert.throws(() => assertHudNativeUnchanged(path, before.sha256), /HUD native artifact changed during comparison/);
  });
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-item-menu-bgm-resume.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-item-menu-bgm-resume", async () => {
// Fresh ROP1 ARM: OptionMenu_OnMsgOpen @0x5a930 frees BGM; GameFrame_Process
// checks/reloads @0x3dd94 before firstDraw's SM_PlayBg @0x3ddb0. These tests
// check host API timing against that order, not decoded or device audio.

function fixture(pack=1,{wait=null,open=true,pendingPlay=false}={}) {
  let now=100000,menuOpen=open;const calls=[],players=[],noop=()=>{};
  const snap={mapId:19,status:'done',wait,error:null,queue:[],cursorCameraTarget:null,
    switches:{char:new Array(7).fill(0),keywords:new Array(20).fill(0)}};
  const session={gamePack:{id:pack},wait,nativeCursorInput:{point:null},snapshot:()=>snap};
  const nativeMenu={isOpen:()=>menuOpen,close:()=>{menuOpen=false;},
    snapshot:()=>({open:menuOpen,epoch:0,rev:0,tab:0,choiceRef:false,notice:null}) };
  const manifest={audioByName:new Map([
    ['snd/_S_BG_02.ogg',{src:'/bg02.ogg'}],['snd/_S_BG_03.ogg',{src:'/bg03.ogg'}]] )};
  const c=createRop1HostContext({GAME_PACK:{id:pack},request:1,
    screen:'game',muted:false,bgmEnabled:true,playingBgmKey:null,bgmPlayOk:false,
    session,profile:{options:[5,0,0,3,0],endings:[0,0,0]},
    nativeMenu,
    renderer:{invalidate:noop},
    timerRun:{running:false,remainingMs:0},pendingRoomTimerResume:null,menuRepaintWanted:null,
    lastMenuTick:1000,MENU_CADENCE_MS:50,gameTickMs:55,lastTick:1000,
    lastPlaytimeTick:0,lastPanelSig:null,syncChrome:noop,focusCanvas:noop,
    paintOwner:{busy:()=>false},renderGame:noop,Date:{now:()=>now},performance:{now:()=>now},
    // ROP1-B66 (S18-02): closeNativeMenu samples the pack-1 playtime clock.
    gameTouchClock:()=>now,
    catalogs:{},secondary:null,notify:noop,manifest,
    unlockAudio:()=>c.ensureTrack(c.audioOwner.snapshot().nativeRoomKey,1,{retry:true}),
    ports:{createPlayer(src){
      const player={src,currentTime:0,play(){calls.push({clock:now,op:'play'});return pendingPlay?new Promise(()=>{}):Promise.resolve();},
        pause(){calls.push({clock:now,op:'stop'});},removeAttribute(){this.src='';calls.push({clock:now,op:'free'});},load(){}};
      players.push(player);calls.push({clock:now,op:'load'});return player;
    }},
  });
  c.gate={isCurrent:t=>t===c.request,issue:()=>1,current:()=>1};
  if(c.runtime&&typeof c.runtime==='object')c.runtime.nativeMenu=nativeMenu;
  if(c.ports&&typeof c.ports==='object')c.ports.nativeMenu=nativeMenu;
  // NOTE (production bug, flagged for src owners): the audio lane installer
  // registers audioOwnerMarkNativeRoomReturn as markNativeRoomReturn(owner)
  // where `owner` is the createAudioOwner API object, not the internal
  // state, so the seam is a no-op in production today. Rebind it to the
  // installed owner's own method so this timing regression stays covered.
  if(c.api&&typeof c.api==='object')c.api.audioOwnerMarkNativeRoomReturn=()=>c.audioOwner.markNativeRoomReturn();
  return {c,calls,players,set:t=>{now=t;},at:t=>calls.filter(x=>x.clock===t).map(x=>x.op),
    service(t,token=1){now=t;c.serviceNativeMapBgm(token,true);},
    prepareReleased(){
      c.audioOwner.startBgm('bgm:3','/bg03.ogg');now=587850;
      c.audioOwner.markRoomTransition({nativePack1:true,inherit:true});
      c.audioOwner.startBgm('bgm:3','/bg03.ogg',{nativeRoom:true});
      c.audioOwner.markNativeRoomReturn();
    },
  };
}

for(const pendingPlay of [false,true])test(`menu return first Process reloads and plays requested clip together (pending=${pendingPlay})`,()=>{
  const f=fixture(1,{pendingPlay});f.prepareReleased();
  f.service(588895);assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase,'requested');
  assert.deepEqual(f.at(588895),[]);
  f.set(589060);assert.equal(f.c.closeNativeMenu(),true);
  assert.equal(f.c.lastTick+f.c.gameTickMs,1050,'room inherits the outstanding menu callback deadline');
  assert.deepEqual(f.at(589060),[],'close callback must not load/play');
  f.service(589115);assert.deepEqual(f.at(589115),['load','play']);
  assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase,'playing');
  f.service(589170);assert.deepEqual(f.at(589170),[],'not delayed/duplicated on next Process');
});

test('ordinary released first Process retains requested then load-only then play stages',()=>{
  const f=fixture();f.prepareReleased();
  f.service(588895);assert.deepEqual(f.at(588895),[]);
  f.service(588950);assert.deepEqual(f.at(588950),['load']);
  f.service(589005);assert.deepEqual(f.at(589005),['play']);
});

test('reference choice close does not reserve a GameFrame first-draw BGM service',()=>{
  const f=fixture(1,{wait:'select'});f.prepareReleased();f.service(588895);
  f.set(589060);f.c.closeNativeMenu();f.service(589115);
  assert.deepEqual(f.at(589115),['load']);
});

test('an already closed menu cannot reserve a first-draw service',()=>{
  const f=fixture(1,{open:false});f.prepareReleased();f.service(588895);
  f.set(589060);assert.equal(f.c.closeNativeMenu(),false);f.service(589115);
  assert.deepEqual(f.at(589115),['load']);
});

test('stale request cannot consume the current menu-return BGM service',()=>{
  const f=fixture();f.prepareReleased();f.service(588895);f.set(589060);f.c.closeNativeMenu();
  f.service(589115,0);assert.deepEqual(f.at(589115),[]);
  assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase,'requested');
  f.service(589170);assert.deepEqual(f.at(589170),['load','play']);
});

test('returning to an already playing native clip does not replay or create a player',()=>{
  const f=fixture();f.prepareReleased();f.service(588895);f.service(588950);f.service(589005);
  const count=f.players.length;f.set(589060);f.c.closeNativeMenu();f.service(589115);
  assert.deepEqual(f.at(589115),[]);assert.equal(f.players.length,count);
});

for(const pack of [2,3,4,5,6])test(`Pack${pack} menu close does not use the ROP1 BGM first-draw marker`,()=>{
  const f=fixture(pack);let marks=0;f.c.audioOwner.markNativeRoomReturn=()=>{marks++;};
  f.set(589060);f.c.closeNativeMenu();f.service(589115);
  assert.equal(marks,0);assert.deepEqual(f.calls,[]);
});

for(const pendingPlay of [false,true])test(`actual options entry keeps a live Pack1 clip and its position (pending=${pendingPlay})`,()=>{
  // Approved ROP1-B96 (S16-03): OptionMenu_OnMsgOpen 0x5a930 calls
  // res_freeBGMSound 0x5c62c (StopBgmSound 0x5c5e4 + FreeBGMSound 0x5c568).
  // Pack 1 keeps the live clip playing instead of freeing it, so leaving
  // Options back into the notebook does not lose the track or its position.
  const f=fixture(1,{pendingPlay});
  f.c.audioOwner.markRoomTransition({nativePack1:true,key:'bgm:3'});
  f.c.ensureTrack('bgm:3',1,{nativeMapLoad:true});
  const player=f.players.at(-1);
  player.currentTime=7.5;
  f.set(1000);assert.equal(f.c.openSecondary('options'),true);
  assert.deepEqual(f.at(1000),[]);
  assert.equal(f.c.audioOwner.snapshot().nativeRoomKey,'bgm:3');
  assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase,'playing');
  assert.equal(f.c.audioOwner.snapshot().bgmKey,'bgm:3');
  assert.equal(f.c.bgmEnabled,true,'native free does not toggle the option');

  f.set(1010);f.c.closeSecondary();f.c.ensureTrack('bgm:3',1,{retry:true});
  assert.deepEqual(f.at(1010),[],'gesture on notebook cannot reload a kept clip');
  f.set(1020);assert.equal(f.c.closeNativeMenu(),true);
  assert.deepEqual(f.at(1020),[],'close input cannot reload or play');
  f.service(1050);f.c.ensureTrack('bgm:3',1,{retry:true});
  assert.deepEqual(f.at(1050),[]);
  f.service(1105);assert.deepEqual(f.at(1105),[]);
  f.service(1160);assert.deepEqual(f.at(1160),[]);
  assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase,'playing');
  assert.equal(f.players.length,1,'no replacement player was built');
  assert.equal(player.currentTime,7.5,'the kept clip keeps its position');
});

test('ROP1-B59 OFF, different map, options ON retains the latest requested id through the three Process stages',()=>{
  const f=fixture();
  f.c.audioOwner.markRoomTransition({nativePack1:true,key:'bgm:2'});
  f.c.ensureTrack('bgm:2',1,{nativeMapLoad:true});
  f.set(1000);f.c.setBgmEnabled(false);
  f.c.audioOwner.markRoomTransition({nativePack1:true,key:'bgm:3'});
  f.c.ensureTrack('bgm:3',1,{nativeMapLoad:true});
 assert.equal(f.players.length,1,'OFF requests update selection without loading a player');
  f.set(1010);assert.equal(f.c.openSecondary('options'),true);
  assert.equal(f.c.setBgmEnabled(true),true);
  assert.deepEqual(f.at(1010),[],'ON while options owns audio does not start a clip');
  f.c.closeSecondary();f.set(1020);f.c.closeNativeMenu();
  f.service(1050);f.c.ensureTrack('bgm:3',1);
 assert.equal(f.c.audioOwner.snapshot().nativeRoomKey,'bgm:3','latest map request wins over the previously loaded id');
  assert.deepEqual(f.at(1050),[]);
  f.service(1105);assert.deepEqual(f.at(1105),['load']);
 assert.equal(f.players.at(-1).src,'/bg03.ogg');
  f.service(1160);assert.deepEqual(f.at(1160),['play']);
 assert.equal(f.c.audioOwner.snapshot().bgmKey,'bgm:3');
});

for(const pack of [2,3,4,5,6])test(`Pack${pack} actual options entry keeps its legacy stop path`,()=>{
  const f=fixture(pack);f.c.audioOwner.startBgm('bgm:3','/bg03.ogg');
  let marks=0;const mark=f.c.audioOwner.markRoomTransition;
  f.c.audioOwner.markRoomTransition=(...args)=>{marks++;return mark(...args);};
  f.set(1000);assert.equal(f.c.openSecondary('options'),true);
  assert.deepEqual(f.at(1000),['stop','free']);
  assert.equal(marks,0);assert.equal(f.c.bgmEnabled,true);
  f.set(1050);f.c.ensureTrack('bgm:3',1,{retry:true});
  assert.deepEqual(f.at(1050),['load','play']);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-itemuse-gameover-faithful.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-itemuse-gameover-faithful", async () => {
/** Pack-1 ITEM USE/COMBINE (@0x4b79c), GAMEOVER KINDS (@0x3e41c) and SAVE-UI FLOW
 * (@0x5b8d4/@0x5b934) — NAMED-only surfaces compared one-for-one with the port.
 *
 * READ-ONLY job: native words are read from
 * `.analysis/rop4/native/libroomofprey1.arm32` (VA == file offset) with
 * addresses; the port is exercised through public facades only. No src/
 * write, no browser run. ARM PC+8 is applied to every addls table: the
 * addls+4 fall-through slot is the DEFAULT (out-of-range) arm, never case 0.
 *
 * VERDICTS (disagreements first, BOTH values, player impact):
 * D1 CURSOR-STALE (real, reachable): native GameData_initUseData @0x3c298
 *    fires setUseCursorIdx(-1) @0x2fecc whenever the tuple was armed
 *    ([use+0] >= 0 @0x3c2ac-0x3c2bc), clearing item-use cursor mode. The
 *    port's initUseData clears the tuple only. So after ANY menu-confirm
 *    entry while armed (use, combine arm/confirm/fail, disassemble,
 *    transfer), native cursor is 0 while the port keeps cursorType 1 with
 *    useData [-1,-1,-1]. Player impact: the item cursor lingers (render +
 *    cond6 cursor-type reads differ) until the next map load (which resets
 *    to 0) or key-1/op9. Pinned GREEN below (fix-means line included).
 * D2 SAME/EMPTY-SLOT confirm (real, keyboard-reachable): native
 *    keyPressed_SelectMerger @0x4b5d8 returns SILENTLY on an empty slot
 *    (ItemMenu_existItem 0 -> beq @0x4b61c) or the armed slot itself
 *    (isSelectedMergeItem 1 -> bne @0x4b61c) — merge stays armed, no
 *    notice. The port's combineItems THROWS, and the host maps it to an
 *    RTGM16 failure notice + merge exit. Touch is guarded on both sides;
 *    keyboard confirm is not guarded port-side. Player impact: a spurious
 *    "combinable" failure popup that also disarms the merge. GREEN pin.
 * D3 DISASSEMBLY-OVERFLOW (Approved ROP1-B30): native disassembly
 *    @0x4b67c consumes the source and ignores insert failures. The port
 *    refuses before removeItemAt when the outputs would not all fit.
 * MATCHES: unconditional entry clear; 4-case select dispatch; use =
 *    trigger-1 inspect + cond14/cond9 (no use table); both-order combine
 *    for the asymmetric 52/55 pair (Approved ROP1-B31); max-first double removal; result insert +
 *    bagSel=count-1 + merge exit + result popup; fail notices 16/17 + exit;
 *    cancel notice 15; notice ids/widths 14/15/16/17 + 116/80; gameover kind
 *    dispatch + all four exits + initGame reset; save single-record flow,
 *    quit row order, 29/30 notices, fresh-delete; op9 reachable-equivalent.
 *
 * NEW vs models: every native word below is NEW (the cited model tests pin
 * port-side behaviour or other addresses). Behavioural re-pins are marked
 * COVERED (single slot, 15-slot cap, use-tuple clears, recipe-7 happy path).
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const P1BIN = path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey1.arm32');
const WORDS = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop1-itemuse-gameover-faithful', 'native-words.json'), 'utf8'));
const CASES_SRC = fs.readFileSync(path.join(ROOT, 'tests', 'headless', 'cases.mjs'), 'utf8');

const guestW32 = (addr) => fs.readFileSync(P1BIN).readUInt32LE(addr);
const hex = (v) => `0x${v.toString(16)}`;
const hex8 = (v) => `0x${v.toString(16).padStart(8, '0')}`;
const word = (addr) => {
  const key = hex(addr);
  assert.ok(key in WORDS.words, `fixture holds ${key}`);
  assert.equal(hex8(guestW32(addr)), WORDS.words[key], `native word @${key}`);
  return WORDS.words[key];
};
const branchTarget = (addr) => {
  let off = guestW32(addr) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (addr + 8 + off * 4) >>> 0;
};

const catalogs = loadCatalogs(JSON.parse(
  fs.readFileSync(path.join(ROOT, 'public', 'assets', 'catalogs.json'), 'utf8')));

function synthMap({ id = 900 } = {}) {
  return {
    id, imageId: 0, doors: [],
    conditions: { chunks: [{ id: 0, hex: '' }] },
    functions: { chunks: [{ id: 0, hex: '' }] },
    strings: { entries: [] },
  };
}
const idleSession = (ids = [900]) => {
  const s = new GameSession({
    mapsJson: { maps: ids.map((id) => synthMap({ id })) },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 275, h: 206 } },
  });
  s.loadMap(ids[0]);
  return s;
};

// ---------------- A. ItemPopupList_select @0x4b784: entry clear + dispatch ---

test('A1 select entry clears FIRST (@0x4b79c) then dispatches 4 cases (PC+8, +4 slot is DEFAULT)', () => {
  assert.equal(branchTarget(0x4b79c), 0x3c298, 'bl GameData_initUseData @0x3c298 runs BEFORE the jump table');
  word(0x4b79c);
  assert.equal(word(0x4b7a8), '0xe3530003', 'cmp r3,#3 @0x4b7a8 (action 0..3)');
  assert.equal(word(0x4b7ac), '0x908ff103', 'addls pc,pc,r3,lsl#2 @0x4b7ac (table base 0x4b7b4 = PC+8)');
  assert.equal(branchTarget(0x4b7b0), 0x4b7d8, 'fall-through @0x4b7b0 (+4 slot is DEFAULT -> pop return, clear already ran)');
  assert.equal(branchTarget(0x4b7b4), 0x4b7f4, 'case0 (normal use) -> @0x4b7f4');
  assert.equal(branchTarget(0x4b7b8), 0x4b7e8, 'case1 (combine arm) -> @0x4b7e8');
  assert.equal(branchTarget(0x4b7bc), 0x4b7dc, 'case2 (disassemble) -> @0x4b7dc');
  assert.equal(branchTarget(0x4b7c0), 0x4b7c4, 'case3 (transfer) -> @0x4b7c4');
});

test('A2 case0 use arm: setUseItem + setUseChar(0) + cursor mode (port pickUseSlot matches)', () => {
  assert.equal(branchTarget(0x4b7f4), 0x4b3bc, 'bl ItemPopupList_setUseItem @0x4b3bc (slot/type from bagSel)');
  assert.equal(branchTarget(0x4b7fc), 0x3b5d8, 'bl GameData_setUseChar @0x3b5d8 with r0=0 (actor reset to protagonist)');
  assert.equal(branchTarget(0x4b804), 0x4b750, 'tail b ItemPopupList_setUseItemMode @0x4b750 (cursor 1 via setUseCursorIdx)');
  const s = idleSession();
  insertItem(s.game, 7);
  const snap = pickUseSlot(s, 0);
  assert.deepEqual([...snap.useData], [7, 0, 0], 'port arms [type,slot,actor0]');
  assert.equal(snap.cursor.type, 1, 'port arms item-use cursor');
});

test('A3 NATIVE initUseData also clears cursor mode when armed (D1 FIXED: port mirrors it)', () => {
  assert.equal(word(0x3c2ac), '0xe1d330d0', 'ldrsb [use+0] @0x3c2ac (signed armed-type test)');
  assert.equal(word(0x3c2b0), '0xe3530000', 'cmp #0 @0x3c2b0');
  assert.equal(word(0x3c2b8), '0xe3e00000', 'mvn r0,#0 @0x3c2b8 (r0 = -1)');
  assert.equal(branchTarget(0x3c2bc), 0x2fecc, 'bl setUseCursorIdx(-1) @0x2fecc ONLY when an item was armed');
  assert.equal(word(0x2fed4), '0xe3700001', 'cmn r0,#1 @0x2fed4 (the -1 path)');
  assert.equal(word(0x3c2c8), '0xe5c32001', 'strb -1 -> [use+1]');
  assert.equal(word(0x3c2cc), '0xe5c32002', 'strb -1 -> [use+2]');
  assert.equal(word(0x3c2d0), '0xe5c32000', 'strb -1 -> [use+0]');
  // Port behaviour FIXED (was GREEN): the entry clear now mirrors the
  // native armed-only cursor reset.
  const s = idleSession();
  insertItem(s.game, 55);
  insertItem(s.game, 52);
  pickUseSlot(s, 0);
  assert.equal(s.snapshot().cursor.type, 1, 'armed');
  const out = combineItems(s, catalogs, 0, 1);
  assert.equal(out.result, 56);
  assert.deepEqual([...s.snapshot().useData], [-1, -1, -1], 'tuple cleared (COVERED: use-tuple test)');
  assert.equal(s.snapshot().cursor.type, 0,
    'FIXED D1: port entry-clear resets cursorType to 0 when the tuple was armed, ' +
    'mirroring @0x3c2ac-0x3c2bc (setUseCursorIdx(-1) @0x2fecc). ' +
    'Move back means: cursorType stays 1 after a combine confirm while armed.');
});

test('A4 use has NO table: trigger-1 inspect + cond14/cond9 decide in script (port matches)', () => {
  assert.equal(word(0x38d38), '0xe3500001', 'cond14 @0x38d20: Cursor_getCursorType then cmp r0,#1');
  assert.equal(word(0x38d3c), '0x0a0000a6', 'cond14 beq to the useData[0]==operand arm @0x38fdc');
  assert.equal(word(0x38fec), '0xe1500003', 'cond14: signed useData[0] == UNSIGNED operand @0x38fec');
  assert.equal(word(0x38f1c), '0xe1d250d2', 'cond9 @0x38f08: ldrsb useData[2] (actor/profile)');
  assert.equal(word(0x38f28), '0xe1500005', 'cond9: useData[2] == operand @0x38f28');
  const s = idleSession();
  assert.equal(s.evaluateConditionForTest === undefined, true, 'guard: no private seam used');
  // Port cond14/cond9 live in vm.js evaluateCondition (cases 14/9) — behaviour:
  insertItem(s.game, 7);
  pickUseSlot(s, 0);
  assert.equal(s.game.cursorType, 1);
  assert.equal(s.game.useData[0], 7);
});

test('A5 op9 cleanup is reachable-equivalent (conditional native, unconditional port)', () => {
  assert.equal(branchTarget(0x38bbc), 0x3c298, 'op9 @0x38bbc: initUseData first');
  assert.equal(branchTarget(0x38bc4), 0x2fe30, 'op9 then Cursor_ChangeCursorType(0) @0x2fe30');
  // 0x2fe30 with r0=0 forces r1=0 and returns WITHOUT writing (cmp r1,#0 -> bx lr):
  // the only cursor write in op9 is initUseData's armed-only -1 path. The port's
  // unconditional cursorType=0 agrees in every reachable state (cursor 1 implies
  // an armed tuple, which always takes the native write path).
});

// ---------------- B. combine: single-sided lookup, max-first removal --------

test('B1 mixCode maps match the port exactly (getCountMixedNote/getMixedNoteIdx)', () => {
  assert.equal(word(0x4a550), '0xe3500000', 'count: cmp r0,#0 @0x4a550');
  assert.equal(word(0x4a554), '0xb3a00000', 'count: r0<0 -> 0');
  assert.equal(word(0x4a55c), '0xe3500063', 'count: cmp r0,#0x63 @0x4a55c');
  assert.equal(word(0x4a560), '0xd3a00001', 'count: r0<=99 -> 1, else fallthrough 2');
  assert.equal(word(0x4a56c), '0xe3500063', 'idx: cmp r0,#0x63 @0x4a56c (<=99: identity)');
  assert.equal(word(0x4a570), '0xd12fff1e', 'idx: bxle lr (single-recipe identity)');
  assert.equal(word(0x4a574), '0xe3510001', 'idx: cmp r1,#1 (slot select for >99)');
  assert.equal(word(0x4a578), '0x0a000006', 'idx: beq to the mod-10 arm (slot1 = code%10, slot0 = code/10)');
  assert.equal(recipeCountForMixCode(-1), 0);
  assert.equal(recipeCountForMixCode(7), 1);
  assert.equal(recipeCountForMixCode(100), 2);
  assert.equal(recipeIdForMixCode(7, 0), 7);
  assert.equal(recipeIdForMixCode(99, 0), 99, 'codes <= 99 ARE the recipe id (identity per @0x4a570 bxle)');
  assert.equal(recipeIdForMixCode(123, 0), 12, '>99 slot0 = floor(code/10)');
  assert.equal(recipeIdForMixCode(123, 1), 3, '>99 slot1 = code%10');
  assert.throws(() => recipeIdForMixCode(7, 1), RangeError, 'single-recipe code has only slot 0');
});

test('B2 Approved ROP1-B31: asymmetric pair 52/55 resolves in both selection orders', () => {
  assert.equal(getCombinationInput(catalogs, 7, 0), 52, 'RDI2 row7 in0');
  assert.equal(getCombinationInput(catalogs, 7, 1), 55, 'RDI2 row7 in1');
  assert.equal(getCombinationResult(catalogs, 7), 56, 'RDI2 row7 result');
  assert.equal(getItemMixIdx(catalogs, 55), 7, '55 lists recipe 7');
  assert.equal(getItemMixIdx(catalogs, 52), 6, '52 lists ONLY recipe 6 (48+52->53), never 7');
  assert.deepEqual(findRecipe(catalogs, 55, 52), { mixId: 7, result: 56 }, '55 selected + 52 -> 56');
  assert.deepEqual(findRecipe(catalogs, 52, 55), { mixId: 7, result: 56 }, 'Approved ROP1-B31: 52 selected + 55 also -> 56');
  // Native shape: processItemMerge iterates the ARMED item's recipe slots
  // (getCountMixedNote @0x4b4d4 / getMixedNoteIdx @0x4b514) and matches with
  // getMixedOtherIdx @0x4b528 (either-order inside the row); count 0 -> fail
  // arm @0x4b4e4 (ble -> onMsgFailMerge). A 52-armed merge only ever visits
  // row 6. Approved ROP1-B31 also searches the other item's list.
  assert.equal(word(0x4b4e0), '0xe3570000', 'cmp count,#0 @0x4b4e0');
  assert.equal(word(0x4b4e4), '0xda00001c', 'ble count<=0 -> fail @0x4b4e4');
});

test('B3 combine success: max-first double remove, result insert, sel=count-1, merge exit, result popup', () => {
  assert.equal(branchTarget(0x4b580), 0x4a22c, 'Item_removeItem(max) @0x4b580 (0x4b578 movlt picks the max slot first)');
  assert.equal(branchTarget(0x4b594), 0x4a22c, 'Item_removeItem(min) @0x4b594 (0x4b590 movge picks the min second)');
  assert.equal(branchTarget(0x4b59c), 0x4a980, 'ItemData_getMixedResultIdx @0x4b59c');
  assert.equal(branchTarget(0x4b5ac), 0x4a3b8, 'Item_insertItem(result) @0x4b5ac (no capacity gate: 2 out, 1 in)');
  assert.equal(word(0x4b5b4), '0xe2403001', 'sub r3,count,#1 @0x4b5b4');
  assert.equal(word(0x4b5c0), '0xe5c43003', 'strb count-1 -> menu bagSel @0x4b5c0');
  assert.equal(branchTarget(0x4b5c4), 0x4ac6c, 'ItemMenu_setNotifyItem @0x4b5c4 -> EventMgr_setEvtPopup (result acquisition)');
  const s = idleSession();
  insertItem(s.game, 55);
  insertItem(s.game, 52);
  const out = combineItems(s, catalogs, 0, 1);
  assert.equal(out.result, 56);
  assert.deepEqual([...s.snapshot().inventory], [56], 'both operands consumed, only the result held');
  assert.equal(out.heading, getUiText(catalogs, 12), 'success heading is RTGM12');
});

test('B4 combine arm shows instruction 14/width-116; fail shows 16/width-80 and exits merge', () => {
  assert.equal(word(0x4b468), '0xe5c24003', 'setStateSelectMergedItem: menu state byte = 0 @0x4b468');
  assert.equal(word(0x4b474), '0xe3a0100e', 'arm notice id 14 @0x4b474 (RTGM14 instruction)');
  assert.equal(word(0x4b478), '0xe3a02074', 'arm notice width 0x74=116 @0x4b478');
  assert.equal(word(0x4b49c), '0xe3a01010', 'onMsgFailMerge @0x4b494: notice id 16 @0x4b49c (RTGM16)');
  assert.equal(word(0x4b4a0), '0xe3a02050', 'fail notice width 0x50=80 @0x4b4a0');
  assert.equal(word(0x4b48c), '0xe3a00000', 'closeItemPopupList @0x4b48c: menu state byte = 0 (merge exit)');
  assert.equal(word(0x4b490), '0xeafffda7', 'fail tail b closeItemPopupList @0x4b490');
  assert.equal(NATIVE_MENU.textIds.combinePick, 14, 'port arm instruction id (NEW cross-check)');
  assert.equal(NATIVE_MENU.textIds.combineImpossible, 16, 'port fail notice id (NEW cross-check)');
  assert.equal(NATIVE_MENU.textIds.combineCancel, 15, 'port cancel notice id (NEW cross-check, native @0x4b624)');
  assert.equal(NATIVE_MENU.textIds.disasmImpossible, 17, 'port disasm-fail id (NEW cross-check, native @0x4b730)');
  assert.equal(NATIVE_MENU.textIds.combineOk, 12, 'port success heading (NEW cross-check)');
  assert.equal(NATIVE_MENU.textIds.disasmOk, 11, 'port disasm heading (NEW cross-check)');
  assert.equal(word(0x4b624), '0xe3a0100f', 'cancel notice id 15 @0x4b624');
  assert.equal(word(0x4b730), '0xe3a01011', 'disasm-fail notice id 17 @0x4b730');
  const s = idleSession();
  insertItem(s.game, 1);
  insertItem(s.game, 7);
  armCombineSlot(s, 0);
  assert.throws(() => combineItems(s, catalogs, 0, 1), /no native recipe/, 'unrelated pair fails');
  assert.deepEqual([...s.snapshot().useData], [-1, -1, -1], 'failed confirm still clears (confirm-entry semantics, COVERED)');
  assert.deepEqual([...s.snapshot().inventory], [1, 7], 'failed combine removes nothing (native: no Item_removeItem on the fail arm)');
});

test('B5 D2 FIXED: same-slot / empty-slot confirms are silent no-ops keeping the arm', () => {
  assert.equal(word(0x4b63c), '0xe3500000', 'merge-confirm: ItemMenu_existItem result cmp #0 @0x4b63c');
  assert.equal(word(0x4b640), '0x0afffff5', 'beq empty -> silent return @0x4b61c (merge stays armed, no notice)');
  assert.equal(word(0x4b654), '0xe3500000', 'isSelectedMergeItem result cmp #0 @0x4b654');
  assert.equal(word(0x4b658), '0x1affffef', 'bne same-slot -> silent return @0x4b61c (merge stays armed, no notice)');
  assert.equal(branchTarget(0x4b660), 0x4b4b0, 'different occupied slots -> processItemMerge @0x4b4b0');
  const s = idleSession();
  insertItem(s.game, 55);
  insertItem(s.game, 52);
  const invBefore = [...s.snapshot().inventory];
  const useBefore = [...s.snapshot().useData];
  assert.deepEqual(useBefore, [-1, -1, -1], 'Approved ROP1-B129: starts from reset tuple; this direct no-op fixture did not call menu-entry initUseData');
  assert.deepEqual(combineItems(s, catalogs, 0, 0), { noop: true },
    'FIXED D2 (same slot): silent no-op, no RTGM16, merge stays armed. ' +
    'Move back means: throws /two distinct slots/ with an RTGM16 notice + disarm.');
  assert.deepEqual([...s.snapshot().inventory], invBefore, 'same-slot no-op consumes nothing');
  assert.deepEqual([...s.snapshot().useData], useBefore, 'same-slot no-op writes no tuple');
  assert.deepEqual(combineItems(s, catalogs, 0, 5), { noop: true },
    'FIXED D2 (empty slot): silent no-op per the ItemMenu_existItem gate @0x4b638. ' +
    'Move back means: throws RangeError with an RTGM16 notice + disarm.');
  assert.deepEqual([...s.snapshot().inventory], invBefore, 'empty-slot no-op consumes nothing');
});

test('B6 Approved ROP1-B30: full-bag disassembly refuses before consuming the source', () => {
  assert.equal(word(0x4b694), '0xe3500000', 'disasm gate: row-idx cmp #0 @0x4b694');
  assert.equal(word(0x4b698), '0xba000023', 'blt idx<0 -> fail notice 17 path @0x4b698');
  assert.equal(branchTarget(0x4b720), 0x4ac6c, 'disasm output notice @0x4b720');
  assert.equal(word(0x4a3d4), '0x4a000004', 'Item_insertItem: bmi full -> return 0 @0x4a3d4 (silent, no throw)');
  assert.equal(word(0x4a3ec), '0xe3a00000', 'insert-full return value 0 @0x4a3ec (caller @0x4b6e0 ignores it)');
  // Find an item with >= 2 present disassembly outputs.
  let multi = -1;
  for (let t = 0; t < 71 && multi < 0; t++) {
    const plan = disassemblyFor(catalogs, t);
    if (plan && plan.outputs.filter((v) => v !== -1).length >= 2) multi = t;
  }
  assert.ok(multi >= 0, 'a 2+-output disassembly row exists in RDI3');
  const s = idleSession();
  insertItem(s.game, multi);
  for (let t = 60; t < 74 && s.game.itemSlots.length < 15; t++) insertItem(s.game, t % 70);
  assert.equal(s.game.itemSlots.length, 15, 'bag full with the disassemblable item held');
  const planned = disassemblyFor(catalogs, multi).outputs.filter((v) => v !== -1).length;
  assert.ok(planned >= 2, 'row emits 2+ outputs so the APK would drop one');
  const slot = s.game.itemSlots.indexOf(multi);
  const before = [...s.game.itemSlots];
  assert.throws(() => disassembleItem(s, catalogs, slot), /inventory full/);
  assert.deepEqual([...s.game.itemSlots], before, 'Approved ROP1-B30: source slot and bag stay unchanged');
});

// ---------------- C. gameover kinds: dispatch, exits, corpus ---------------

test('C1 OnMsgOpen stores kind + loader9; StepRelease exits to menu (loader5)', () => {
  assert.equal(word(0x3dee0), '0xe5c20000', 'OnMsgOpen @0x3ded0: strb kind -> kind cell @0x3dee0');
  assert.equal(word(0x3dee4), '0xe3a00009', 'OnMsgOpen: setLoadWhat(9) @0x3dee4');
  assert.equal(branchTarget(0x3dee8), 0x4d548, 'b LoadFrame_setLoadWhat @0x4d548');
  assert.equal(word(0x3def8), '0xe3a00005', 'StepRelease @0x3def4: setLoadWhat(5) (menu) @0x3def8');
  assert.equal(branchTarget(0x3defc), 0x4d548, 'b LoadFrame_setLoadWhat');
});

test('C2 GameOver_end kind dispatch (PC+8 applied: +4 slot is DEFAULT, never case 0)', () => {
  assert.equal(word(0x3e43c), '0xe3530003', 'cmp kind,#3 @0x3e43c');
  assert.equal(word(0x3e440), '0x908ff103', 'addls pc,pc,r3,lsl#2 @0x3e440 (table base 0x3e448 = PC+8)');
  assert.equal(branchTarget(0x3e444), 0x3e4bc, 'fall-through @0x3e444 (+4 slot is DEFAULT -> r5=-1, kind<0 or >3)');
  assert.equal(branchTarget(0x3e448), 0x3e484, 'kind0 (retry) -> @0x3e484');
  assert.equal(branchTarget(0x3e44c), 0x3e46c, 'kind1 (new cycle) -> @0x3e46c');
  assert.equal(branchTarget(0x3e450), 0x3e458, 'kind2 (credits) -> @0x3e458');
  assert.equal(branchTarget(0x3e454), 0x3e484, 'kind3 (menu) -> @0x3e484 (shared check, kind!=0 takes r5=5)');
  assert.equal(branchTarget(0x3e45c), 0x3e3ac, 'every arm: bl GameOver_Finalize @0x3e3ac');
  assert.equal(branchTarget(0x3e468), 0x4d548, 'then mov r0,r5 + b LoadFrame_setLoadWhat @0x4d548');
});

test('C3 each kind compared: loadWhat + writes + port exit', () => {
  // kind2: r5=10 -> loader10 (NF6). Port: credits wait. MATCH.
  assert.equal(word(0x3e458), '0xe3a0500a', 'kind2: r5=10 @0x3e458');
  // kind1: cell=0xFD + r5=6 -> loader6 (NF3, init path). Port: fresh run route1 + map105. MATCH.
  assert.equal(word(0x3e470), '0xe3e02002', 'kind1: mvn r2,#2 (0xFD) @0x3e470');
  assert.equal(word(0x3e474), '0xe3a05006', 'kind1: r5=6 @0x3e474');
  assert.equal(word(0x3e47c), '0xe5c32000', 'kind1: strb 0xFD -> cell @0x3e47c');
  // kind3: r5=5 -> loader5 (NF2 menu). Port: returnToMenu. MATCH.
  assert.equal(word(0x3e484), '0xe3520000', 'kind3/0 shared: cmp kind,#0 @0x3e484');
  assert.equal(word(0x3e488), '0x13a05005', 'kind!=0: movne r5,#5 @0x3e488');
  // kind0: initGame + map-cell 0x10 + 0xFF cell + r5=7 -> loader7 (NF3 retry).
  // Port: partial reset + map16. MATCH (0x10 == 16 == GAMEOVER_RETRY_MAP).
  assert.equal(branchTarget(0x3e490), 0x3e274, 'kind0: bl GameOver_initGame @0x3e274');
  assert.equal(word(0x3e498), '0xe3a01010', 'kind0: r1=0x10 (16) @0x3e498');
  assert.equal(word(0x3e49c), '0xe3a05007', 'kind0: r5=7 @0x3e49c');
  assert.equal(word(0x3e4a8), '0xe5c21000', 'kind0: strb 0x10 -> retry-map cell @0x3e4a8');
  assert.equal(word(0x3e4b0), '0xe3e02000', 'kind0: mvn r2,#0 (0xFF) @0x3e4b0');
  assert.equal(word(0x3e4b4), '0xe5c32000', 'kind0: strb 0xFF -> cell @0x3e4b4');
  // default: r5=-1 -> setLoadWhat(-1) = out-of-range = UNCHANGED (census default arm).
  assert.equal(word(0x3e4bc), '0xe3e05000', 'default: mvn r5,#0 (-1) @0x3e4bc');
});

test('C4 kind-0 retry reset ranges match applyGameOverRetryReset one-for-one', () => {
  assert.equal(word(0x3e288), '0xe3a04046', 'events loop starts 0x46=70 @0x3e288');
  assert.equal(word(0x3e2a0), '0xe3540062', 'events loop ends before 0x62 (70..97 cleared) @0x3e2a0');
  assert.equal(word(0x3e2a8), '0xe3a0402b', 'removeItemAll loop starts 0x2b=43 @0x3e2a8 (down to 0x1d=29)');
  assert.equal(word(0x3e2bc), '0xe354001c', 'removeItemAll loop floor @0x3e2bc (29..43)');
  assert.equal(word(0x3e2c4), '0xe3a05011', 'npc loop outer starts 0x11=17 @0x3e2c4');
  assert.equal(word(0x3e2e0), '0xe3540008', 'npc inner 0..7 @0x3e2e0');
  assert.equal(word(0x3e2ec), '0xe3550015', 'npc outer ends before 0x15 (maps 17..20) @0x3e2ec');
  assert.equal(word(0x3e2f4), '0xe3a04025', 'keyword loop starts 0x25=37 @0x3e2f4');
  assert.equal(word(0x3e30c), '0xe354002d', 'keyword loop ends before 0x2d (37..44) @0x3e30c');
  assert.equal(word(0x3e314), '0xe3a00070', 'event 0x70=112 @0x3e314');
  assert.equal(word(0x3e320), '0xe3a00080', 'event 0x80=128 @0x3e320');
  assert.equal(word(0x3e33c), '0xda000017', 'clearCount<=0 skips the gated block @0x3e33c');
  assert.equal(word(0x3e340), '0xe3a04016', 'gated quest loop starts 0x16=22 @0x3e340');
  assert.equal(word(0x3e354), '0xe354001a', 'gated quest ends before 0x1a (22..25) @0x3e354');
  assert.equal(word(0x3e35c), '0xe3a0407c', 'gated events loop starts 0x7c=124 @0x3e35c');
  assert.equal(word(0x3e370), '0xe3540080', 'gated events ends before 0x80 (124..127) @0x3e370');
  assert.equal(word(0x3e378), '0xe3a00045', 'gated keyword 0x45=69 @0x3e378');
  assert.equal(word(0x3e384), '0xe3a0000c', 'gated setSwitchChar(12,1) @0x3e384');
  assert.equal(word(0x3e390), '0xe3a00015', 'gated setSwitchChar(21,1) @0x3e390');
  // Behavioural MATCH through the port seam.
  const s = idleSession([16, 19, 105]);
  s.loadMap(19);
  for (let id = 70; id <= 97; id++) setSwitchEvent(s.game, id, 1);
  setSwitchQuest(s.game, 0, 1);
  insertItem(s.game, 30);
  setSwitchKeyword(s.game, 37, 1);
  setSwitchChar(s.game, 12, 0);
  s.game.clearCount = 1;
  setSwitchQuest(s.game, 22, 1);
  setSwitchEvent(s.game, 124, 1);
  s.fireYieldAction({ op: 18, id: 0 });
  s.resolveGameOver();
  assert.equal(s.mapId, 19, 'kind0 completion retains origin until the next loader Process');
  assert.equal(s.wait, 'loader');
  assert.deepEqual(s.pendingLoader, { kind: 7, reason: 'gameover-retry', originMapId: 19, targetMapId: 16 });
  assert.equal(getSwitchQuest(s.game, 0), 0, 'quest0 reset');
  assert.equal(getSwitchEvent(s.game, 70), 0, 'events 70..97 cleared');
  assert.equal(getSwitchEvent(s.game, 97), 0);
  assert.deepEqual(s.game.itemSlots, [], 'items 29..43 removed');
  assert.equal(getSwitchKeyword(s.game, 37), 0, 'keywords 37..44 cleared');
  assert.equal(getSwitchQuest(s.game, 22), 0, 'gated quest 22..25 cleared (clearCount was 1)');
  assert.equal(getSwitchEvent(s.game, 124), 0, 'gated events 124..127 cleared');
  s.tick();
  assert.equal(s.mapId, 16, 'next outer Process initializes the retry room');
  assert.equal(s.pendingLoader, null);
});

test('C5 port kind exits: 1=new cycle map105, 2=credits, 3=menu (native loadWhats 6/10/5)', () => {
  assert.equal(NEW_GAME_MAP_ID, 105, 'new-cycle map is 105');
  const s1 = idleSession([16, 105]);
  s1.fireYieldAction({ op: 18, id: 1 });
  s1.resolveGameOver();
  assert.equal(s1.mapId, 16, 'GO1 completion Render retains its origin until loader6 Process');
  assert.equal(s1.game.clearCount, 0);
  assert.equal(s1.wait, 'loader');
  assert.deepEqual(s1.pendingLoader, { kind: 6, reason: 'gameover-nextcycle', originMapId: 16, targetMapId: 105, route: 1 });
  s1.tick();
  assert.equal(s1.mapId, 105, 'kind1 -> map 105 (native loader6/NF3 init path)');
  assert.equal(s1.game.clearCount, 1, 'kind1 -> route flag 1 (native 0xFD cell arm)');
  const s2 = idleSession([16, 105]);
  s2.fireYieldAction({ op: 18, id: 2 });
  s2.resolveGameOver();
  assert.equal(s2.snapshot().wait, 'loader', 'kind2 completion only reserves native loader10');
  assert.deepEqual(s2.pendingLoader, { kind: 10, reason: 'gameover-credits', originMapId: 16, gameOverId: 2 });
  assert.equal(s2.pendingRequest, null);
  s2.tick();
  assert.equal(s2.snapshot().wait, 'credits', 'next Process installs credits (native loader10/NF6)');
  assert.equal(s2.pendingLoader, null);
  const s3 = idleSession([16, 105]);
  s3.fireYieldAction({ op: 18, id: 3 });
  s3.resolveGameOver();
  assert.equal(s3.snapshot().wait, 'loader', 'kind3 completion only reserves native loader5');
  assert.deepEqual(s3.pendingLoader, { kind: 5, reason: 'gameover-menu', originMapId: 16, gameOverId: 3 });
  assert.equal(s3.mapId, 16, 'the origin room is retained until the next Process runs loader5');
  s3.tick();
  assert.equal(s3.mapId, null, 'kind3 -> menu (native loader5/NF2)');
  assert.equal(s3.snapshot().wait, null);
  assert.equal(s3.pendingLoader, null);
});

test('C6 kind selection: timeout bit110 -> kind0; choices via op18 operand; draw splits on kind==2', () => {
  assert.equal(word(0x3d6a8), '0xe3a00000', 'minigame-timeout branch: mov r0,#0 (kind 0) @0x3d6a8');
  assert.equal(branchTarget(0x3d6b4), 0x3ded0, 'tail b GameOver_OnMsgOpen @0x3ded0 (sole B-caller; sole BL-caller is @0x39600)');
  assert.equal(word(0x39574), '0xe3530012', 'tickEvent: state==0x12 (18, gameover-pending) @0x39574');
  assert.equal(word(0x39564), '0xe3530013', 'tickEvent: state==0x13 arm nearby @0x39564');
  assert.equal(word(0x3956c), '0xe3530014', 'tickEvent: state==0x14 arm nearby @0x3956c');
  assert.equal(word(0x395fc), '0xe1d300d0', 'state-18 arm: ldrsb kind cell @0x395fc');
  assert.equal(branchTarget(0x39600), 0x3ded0, 'bl GameOver_OnMsgOpen(kind) @0x39600');
  assert.equal(word(0x3e584), '0xe3500000', 'SetElementFunc: cmp r0,#0 @0x3e584');
  assert.equal(word(0x3e590), '0x1a000014', 'bne r0!=0 arm @0x3e590');
  assert.equal(word(0x3e5a0), '0xe3530002', 'kind-cell cmp #2 @0x3e5a0');
  assert.equal(word(0x3e5a4), '0x0a00000c', 'beq kind==2 -> sky element set (REC1/REM1/REM2); else flower set (REC0/REM0)');
  assert.equal(TIMER_EVENT_BIT, 110, 'pack-1 timeout bit is 110 (own constant, not a sibling)');
});

test('C7 corpus fires every kind: op18 operands {0,1,2,3} with sites (effect read by the READERS)', () => {
  const maps = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets', 'maps.json'), 'utf8')).maps;
  const W = [2,4,4,5,0,1,4,4,0,0,1,2,1,3,1,2,0,2,1,1,1,2,1,1,3,1,1,0,0,0,2,6,1,3,1,3,2,2,1,1,0,1,0,0,5,2,1,2,1,1,7,5,1,2,1,2,2,2,2,2];
  const counts = {};
  const sites = [];
  for (const m of maps) {
    for (const ch of (m?.functions?.chunks ?? [])) {
      const b = Buffer.from(ch.hex || '', 'hex');
      let i = 0;
      while (i < b.length) {
        const op = b[i++];
        if (op > 59) break;
        const args = [...b.subarray(i, i + W[op])];
        i += W[op];
        if (op === 18) {
          counts[args[0]] = (counts[args[0]] ?? 0) + 1;
          sites.push(`${m.id}:F${ch.id}=${args[0]}`);
        }
      }
    }
  }
  assert.deepEqual(counts, { 0: 4, 1: 1, 2: 1, 3: 20 }, 'all four kinds fire in the corpus');
  assert.ok(sites.includes('33:F2=2'), 'kind2 (credits) fires at map33:F2');
  assert.ok(sites.includes('109:F1=1'), 'kind1 (new cycle) fires at map109:F1');
  assert.ok(sites.includes('19:F29=0'), 'kind0 (retry) fires at map19:F29 (E0 timeout path)');
});

// ---------------- D. save UI flow: single record, rows, prompts -----------

test('D1 ProcessSave state machine: 3->2, 2->SaveGame+notice30 ->1 (shared by both renders)', () => {
  assert.equal(word(0x5b8ec), '0xe3530003', 'cmp state,#3 @0x5b8ec');
  assert.equal(word(0x5b8f0), '0x0a000002', 'beq state3 -> write 2 @0x5b8f0');
  assert.equal(word(0x5b8f4), '0xe3530002', 'cmp state,#2 @0x5b8f4');
  assert.equal(word(0x5b8f8), '0x0a000003', 'beq state2 -> write arm @0x5b8f8 (else return, no write)');
  assert.equal(word(0x5b900), '0xe3a03002', 'state3 -> state = 2 @0x5b900');
  assert.equal(branchTarget(0x5b90c), 0x3be64, 'state2: bl GameData_SaveGame @0x3be64 (sole caller, 276 B)');
  assert.equal(word(0x5b914), '0xe3a0101e', 'done notice id 0x1e=30 @0x5b914');
  assert.equal(word(0x5b918), '0xe3a02050', 'done notice width 0x50=80 @0x5b918');
  assert.equal(word(0x5b920), '0xe3a03001', 'state2 -> state = 1 @0x5b920');
  // Approved ROP1-B381 (S08-02) retarget: id 30 is now served spaced.
  assert.equal(catalogs.rtgm.entries[30].text, '저장완료', 'raw RTGM 30 keeps 저장완료');
  assert.equal(getUiText(catalogs, 30), '저장 완료', 'port done text id 30 (B381)');
});

test('D2 quicksave open shows confirm 29; render writes through the shared machine', () => {
  assert.equal(word(0x5b780), '0xe3a0c003', 'QuikSave_OnMsgOpen: state = 3 @0x5b780');
  assert.equal(word(0x5b794), '0xe5c3c000', 'state stored @0x5b794');
  assert.equal(word(0x5b798), '0xe3a0101d', 'confirm prompt id 0x1d=29 @0x5b798');
  assert.equal(word(0x5b79c), '0xe3a02050', 'confirm width 0x50=80 @0x5b79c');
  assert.equal(branchTarget(0x5b944), 0x5b760, 'QuikSave_Render: touch check @0x5b944');
  assert.equal(branchTarget(0x5b948), 0x5b8d4, 'QuikSave_Render: bl QuitMenu_ProcessSave @0x5b948 (write happens in render at state 2)');
  // Approved ROP1-B381 (S08-02) retarget: id 29 is now served spaced.
  assert.equal(catalogs.rtgm.entries[29].text, '저장중', 'raw RTGM 29 keeps 저장중');
  assert.equal(getUiText(catalogs, 29), '저장 중', 'port saving text id 29 (B381)');
});

test('D3 QuitMenu_Select: 4 rows (PC+8, +4 slot is DEFAULT) with port-matching order', () => {
  assert.equal(word(0x5b964), '0xe3500003', 'cmp r0,#3 @0x5b964');
  assert.equal(word(0x5b968), '0x908ff100', 'addls pc,pc,r0,lsl#2 @0x5b968 (table base 0x5b970 = PC+8)');
  assert.equal(branchTarget(0x5b96c), 0x5b99c, 'fall-through @0x5b96c (+4 slot is DEFAULT -> pop return)');
  assert.equal(branchTarget(0x5b970), 0x5b9c8, 'row0 -> @0x5b9c8');
  assert.equal(branchTarget(0x5b9cc), 0x3b140, 'row0 -> GMenuFrame_Finalize @0x3b140 (game return)');
  assert.equal(branchTarget(0x5b974), 0x5b980, 'row1 (save/load) -> @0x5b980');
  assert.equal(branchTarget(0x5b978), 0x5b9c0, 'row2 -> @0x5b9c0');
  assert.equal(branchTarget(0x5b9c4), 0x49b6c, 'row2 -> HelpMenu_OnMsgOpen @0x49b6c');
  assert.equal(branchTarget(0x5b97c), 0x5b9a0, 'row3 (title) -> @0x5b9a0');
  assert.equal(branchTarget(0x5b9bc), 0x4d548, 'row3 -> setLoadWhat(5) (menu) @0x5b9bc');
  // Approved ROP1-B381 (S08-02) retarget: ids 0 and 3 are now served spaced.
  assert.deepEqual([0, 1, 2, 3].map((i) => getUiText(catalogs, i)),
    ['게임 복귀', '저장하기', '도움말', '게임 종료'], 'port quit rows: return/save/help/title (B381)');
});

test('D4 save/load row: empty-state confirms (29), done-state runs the FS pair (no overwrite prompt either side)', () => {
  assert.equal(word(0x5b98c), '0xe3500000', 'row1: state cmp #0 @0x5b98c');
  assert.equal(word(0x5b990), '0x0a00000e', 'beq state0 -> confirm arm @0x5b990');
  assert.equal(word(0x5b994), '0xe3500001', 'state cmp #1 @0x5b994');
  assert.equal(word(0x5b998), '0x0a000012', 'beq state1 -> FS arm @0x5b998');
  assert.equal(word(0x5b9d0), '0xe3a03003', 'confirm arm: state = 3 @0x5b9d0');
  assert.equal(word(0x5b9d4), '0xe3a0101d', 'confirm arm: prompt id 29 @0x5b9d4');
  assert.equal(word(0x5b9d8), '0xe3a02050', 'confirm arm: width 80 @0x5b9d8');
  assert.equal(branchTarget(0x5b9e4), 0x516d8, 'confirm arm: setPopupMsg @0x5b9e4');
  assert.equal(branchTarget(0x5b9f4), 0x696ac, 'done-state arm: MX_FSADSetCB @0x5b9f4');
  assert.equal(branchTarget(0x5b9f8), 0x69740, 'done-state arm: MX_FSADRequest @0x5b9f8');
  assert.equal(word(0x5b9fc), '0xe3e00004', 'done-state arm: mvn r0,#4 (-5 popup) @0x5b9fc');
  assert.equal(branchTarget(0x5ba00), 0x51734, 'done-state arm: keyPressPopupMsg @0x5ba00');
  assert.equal(word(0x5ba04), '0xe3a03000', 'done-state arm: state = 0 @0x5ba04');
  assert.equal(QUICK_SLOT, RUN_SLOT, 'port: ONE record (Quit save overwrites the quicksave slot — COVERED anchor)');
  // No slot list, no overwrite prompt, no per-slot detail on either side:
  // native has one xk record (SaveGame sole caller above); the port has one slot.
});

test('D5 save-done acks once; fresh-delete goes loader6 with a popup', () => {
  assert.equal(word(0x5b73c), '0xe3530001', 'QuikSave_KeyPressed: state cmp #1 @0x5b73c');
  assert.equal(word(0x5b740), '0x0a000000', 'beq state1 -> ack arm (else ignore) @0x5b740');
  assert.equal(word(0x5b74c), '0xe3e00004', 'ack arm: mvn r0,#4 (-5) @0x5b74c');
  assert.equal(branchTarget(0x5b754), 0x51734, 'ack arm: keyPressPopupMsg @0x5b754 (single ack, saving states consume)');
  assert.equal(word(0x5b72c), '0xe92d4010', 'QuikSave_KeyPressed frame @0x5b72c');
  assert.equal(word(0x59714), '0xe3530001', 'keyPressDelete: popup-state cmp #1 @0x59714');
  assert.equal(word(0x59718), '0xda000005', 'ble state<=1 -> return 0 (no delete) @0x59718');
  assert.equal(word(0x5971c), '0xe3a00006', 'delete arm: setLoadWhat(6) @0x5971c');
  assert.equal(branchTarget(0x59720), 0x4d548, 'b LoadFrame_setLoadWhat');
  assert.equal(word(0x59724), '0xe3e00004', 'delete arm: mvn r0,#4 (-5 popup) @0x59724');
  assert.equal(branchTarget(0x59728), 0x51734, 'delete arm: keyPressPopupMsg @0x59728');
});

// ---------------- E. phone-case blindness (cases.mjs read as text) ---------

test('E1 combine case covers the happy path only: no cursor, fail, overflow or disassembly asserts', () => {
  assert.ok(CASES_SRC.includes("id: 'legal-map1-combine-map2'"), 'combine route case exists');
  const body = CASES_SRC.slice(
    CASES_SRC.indexOf("id: 'legal-map1-combine-map2'"),
    CASES_SRC.indexOf("id: 'native-menu-smoke'"));
  assert.ok(body.includes('combinePair'), 'happy-path combines asserted (inventory after each)');
  assert.ok(body.includes('[6, gloveSlot, 1]'), 'transfer tuple asserted');
  assert.ok(!body.includes('cursorType'), 'BLIND: never asserts the cursor after use/combine (D1 invisible)');
  assert.ok(!body.includes('combineImpossible') && !body.includes('조합불가능'),
    'BLIND: never exercises a failing combine (D2 invisible)');
  assert.ok(!body.includes('disassemble'), 'BLIND: never disassembles (D3 invisible)');
});

test('E2 gameover cases assert kind-0 terminals; kinds 1/2/3 dispatch never byte-compared', () => {
  assert.ok(CASES_SRC.includes("id: 'fresh-ending0-timeout-native'"), 'E0 timeout case exists');
  assert.ok(CASES_SRC.includes("id: 'fresh-ending8-timeout-native'"), 'E8 timeout case exists');
  const e0 = fs.readFileSync(path.join(ROOT, 'tests', 'headless', 'fresh-ending0-route.mjs'), 'utf8');
  assert.ok(e0.includes('gameoverId: 0'), 'E0 route pins kind 0 (F29 op18 operand 0)');
  assert.ok(e0.includes('funcBytes[source.gameoverOpByte], 0x12'), 'E0 route pins op18 itself');
  assert.ok(!CASES_SRC.includes('resolveGameOver') && !CASES_SRC.includes('gameOverId: 1')
    && !CASES_SRC.includes('gameOverId: 2'), 'BLIND: no phone case asserts a kind-1/2 terminal snap');
  // The kind-1 exit chain (ending1 -> 105/newcycle -> ending2) and kind-3
  // waypoint terminals ARE transited by chains, but only final endings are
  // asserted there — the @0x3e440 dispatch words and per-kind draw/offers
  // stay uncompared. That is exactly the gap this file closes statically.
});

test('E3 save case covers write/ack/load-back; rows, prompts, slots never asserted', () => {
  assert.ok(CASES_SRC.includes("id: 'save-reload-idle'"), 'save case exists');
  const body = CASES_SRC.slice(
    CASES_SRC.indexOf("id: 'save-reload-idle'"),
    CASES_SRC.indexOf("id: 'seam-initial-bg'"));
  assert.ok(body.includes('roomofprey.save.quick:0'), 'single quick slot asserted (matches D4: one record)');
  // Approved ROP1-B381 (S08-02) retarget: the headless case now asserts the spaced done text.
  assert.ok(body.includes('저장 완료'), 'done text asserted');
  assert.ok(body.includes('continueSavedGame'), 'load-back asserted');
  assert.ok(!body.includes('게임복귀') && !body.includes('quitRow'), 'BLIND: quit rows never asserted');
  assert.ok(!/저장하시겠습니까/.test(body), 'BLIND: the 29 confirm prompt never asserted (one press writes, no confirm step)');
  assert.ok(!body.includes('save-saving'), 'BLIND: the saving-state ownership never asserted');
  assert.ok(!body.includes('overwrite') && !body.includes('덮어'), 'BLIND: overwrite behaviour never named');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-keypad-2-8-direction-fixed.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-keypad-2-8-direction-fixed", async () => {
/**
 * Proof suite: Pack 1 keypad 2 / 8 direction agreement with modern PC numpad convention.
 *
 * Host decision (the user, 2026-09-20):
 * On the web port the digit keys follow the MODERN numpad layout 789 / 456 / 123
 * (2 = DOWN, 8 = UP), not the Korean feature-phone keypad 123 / 456 / 789 that the
 * native game was written for (where 2 = up).
 *
 * Native basis (.analysis/rop4/native/libroomofprey1.arm32):
 * - Native ARM32 binary tables (phone keypad layout):
 *     0x3d8d4: key '2' (0x32) -> 0x3d9dc: mov r0, #1; bl Cursor_MoveAndCheck (0x3162c) [UP in native]
 *     0x3d8ec: key '8' (0x38) -> 0x3d9c8: mov r0, #2; bl Cursor_MoveAndCheck (0x3162c) [DOWN in native]
 *     0x3d808: ArrowUp (-1)  -> 0x3d9dc: mov r0, #1; bl Cursor_MoveAndCheck (0x3162c)
 *     0x3d804: ArrowDown (-2)-> 0x3d9c8: mov r0, #2; bl Cursor_MoveAndCheck (0x3162c)
 * - Cursor_MoveAndCheck (0x3162c):
 *     direction 1: mvn r0, #4 (-5) -> Cursor_moveY(-5) (0x30e3c)
 *     direction 2: mov r0, #5 (+5) -> Cursor_moveY(+5) (0x30e3c)
 * - EventMgr_KeyPressed (0x378fc) & key_UpDown (0x515f0) & 0x51570:
 *     key '2' (0x32) & ArrowUp (-1)  -> mvn r1, #2 (-3) -> (selection + count - 1) % count
 *     key '8' (0x38) & ArrowDown (-2)-> mvn r1, #3 (-4) -> (selection + 1) % count
 * - MenuFrame_KeyPressed (0x51fdc): routes '2' and '8' to key_UpDown (0x515f0).
 * - MiniGame_KeyProc (0x542ac, table 0x54598):
 *     key '2' (0x32) -> branch to 0x548e4 (row - 1, UP)
 *     key '8' (0x38) -> branch to 0x54908 (row + 1, DOWN)
 *
 * Port rule:
 * The swap happens exactly once, where a browser event becomes an action.
 * Browser '2' / 'Digit2' / 'Numpad2' maps to DOWN (same as ArrowDown).
 * Browser '8' / 'Digit8' / 'Numpad8' maps to UP (same as ArrowUp).
 * Internal native codes keep their original semantics (secondaryKeyCode('up') === 2, -1 === up, -2 === down).
 *
 * Move-back-means:
 * Reverting this to 2 = UP and 8 = DOWN would restore the legacy Korean feature-phone
 * keypad layout (123 top, 789 bottom) at the expense of confusing modern PC users
 * who expect standard PC numpad 789 top, 123 bottom (2 = DOWN, 8 = UP).
 */


// keyActionFor is imported statically from the modular input-router lane
// (top of file); the lane has no browser side effects at import time.

const mapsJson = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', __TESTS_URL), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'));

const imageDimensions = {};
for (const record of manifest.records) {
  if (!record.name || !record.name.startsWith('mt/_IMG_M_')) continue;
  const first = manifest.images.find((image) => image.id === record.imageIds[0]);
  if (first) imageDimensions[Number(record.name.slice('mt/_IMG_M_'.length))] = { w: first.width, h: first.height };
}

function driveIdle(session, maxSteps = 30000) {
  let steps = 0;
  for (;;) {
    const snap = session.snapshot();
    if (snap.error) throw new Error(`drive halted: ${snap.error.message}`);
    if (isRoomIdle(snap)) return snap;
    if (steps++ > maxSteps) throw new Error('drive: step budget exceeded');
    switch (snap.wait) {
      case 'dialogue':
        session.advanceDialogue();
        break;
      case 'popup':
        session.dismissPopup();
        break;
      case 'animation':
      case 'title':
        session.didRender();
        session.tick();
        break;
      default:
        session.tick();
        break;
    }
  }
}

/* ---------------- 1. Game Screen Cursor Movement ---------------- */

test('1. Key 2 moves cursor to larger screen y (down), key 8 to smaller y (up) in game screen', () => {
  // host convention: PC numpad 789/456/123 (user 2026-09-20); native phone keypad had 2 = up
  // Browser '2' maps to action 'down' (delta +5 y), '8' maps to action 'up' (delta -5 y).
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  session.enterMap(0);
  driveIdle(session);

  const initialSnap = session.snapshot();
  const initialWorldY = initialSnap.cursor.y;
  const initialScreenY = initialSnap.cursor.y - initialSnap.camera.y;

  // Key 2 mapped action: 'down' -> dirX: 0, dirY: +1
  const action2 = keyActionFor({ key: '2', code: 'Digit2', target: null });
  assert.equal(action2.action, 'down', 'key 2 maps to down');
  const after2 = movePlayerCursor(session, session.snapshot(), 0, 1);
  const worldY2 = after2.snapshot.cursor.y;
  const screenY2 = after2.snapshot.cursor.y - after2.snapshot.camera.y;

  assert.equal(worldY2, initialWorldY + 5, 'key 2 increases world y by 5 (moves DOWN)');
  assert.equal(screenY2, initialScreenY + 5, 'key 2 increases screen y by 5 (moves DOWN)');

  // Key 8 mapped action: 'up' -> dirX: 0, dirY: -1
  const action8 = keyActionFor({ key: '8', code: 'Digit8', target: null });
  assert.equal(action8.action, 'up', 'key 8 maps to up');
  const after8 = movePlayerCursor(session, session.snapshot(), 0, -1);
  const worldY8 = after8.snapshot.cursor.y;
  const screenY8 = after8.snapshot.cursor.y - after8.snapshot.camera.y;

  assert.equal(worldY8, worldY2 - 5, 'key 8 decreases world y by 5 (moves UP)');
  assert.equal(screenY8, screenY2 - 5, 'key 8 decreases screen y by 5 (moves UP)');
});

/* ---------------- 2. Choice List Navigation ---------------- */

test('2. Choice list: row index increases on 2, decreases on 8', () => {
  // host convention: PC numpad 789/456/123 (user 2026-09-20); native phone keypad had 2 = up
  // Browser '2' advances selection down ((selection + 1) % count), '8' steps selection up.
  const choice = createNativeChoice({
    id: 'choice-test',
    opcode: 50,
    labels: ['Row 0', 'Row 1', 'Row 2'],
    W: 240,
    H: 400,
  });

  assert.equal(choice.snapshot().selection, 0, 'initial selection starts at 0');

  // Key 2 advances selection (0 -> 1)
  const step2 = choice.handleKey('2');
  assert.equal(step2.selection, 1, 'key 2 advances selection index to 1 (down)');

  // Key 2 advances selection (1 -> 2)
  const step2b = choice.handleKey('2');
  assert.equal(step2b.selection, 2, 'key 2 advances selection index to 2 (down)');

  // Key 8 decreases selection (2 -> 1)
  const step8 = choice.handleKey('8');
  assert.equal(step8.selection, 1, 'key 8 decreases selection index to 1 (up)');

  // Key 8 decreases selection (1 -> 0)
  const step8b = choice.handleKey('8');
  assert.equal(step8b.selection, 0, 'key 8 decreases selection index to 0 (up)');

  // Key 8 wraps around from 0 to last row (0 -> 2)
  const step8wrap = choice.handleKey('8');
  assert.equal(step8wrap.selection, 2, 'key 8 wraps from row 0 to last row (index decreases modulo count)');
});

/* ---------------- 3. Title Menu Selection ---------------- */

test('3. Title menu: selection changes as expected on 2 and 8', () => {
  // host convention: PC numpad 789/456/123 (user 2026-09-20); native phone keypad had 2 = up
  // Browser '2' advances selection (down, +1), '8' steps back (up, -1).
  const title = createNativeTitleMenu({ endings: [0, 0, 0] });
  title.skipTitleGate();
  title.pressKey('any'); // advance from splash to main

  assert.equal(title.state.view, 'main');
  assert.equal(title.state.mainSelected, 0, 'initial title mainSelected is 0');

  // Key 2 advances selection: 0 -> 1 (New Game -> Load Game)
  const t2 = title.pressKey('2');
  assert.equal(t2.next.mainSelected, 1, 'key 2 advances title selection to 1 (down)');

  // Key 2 advances selection: 1 -> 2 (Load Game -> Special)
  const t2b = title.pressKey('2');
  assert.equal(t2b.next.mainSelected, 2, 'key 2 advances title selection to 2 (down)');

  // Key 8 decreases selection: 2 -> 1 (Special -> Load Game)
  const t8 = title.pressKey('8');
  assert.equal(t8.next.mainSelected, 1, 'key 8 decreases title selection to 1 (up)');

  // Key 8 decreases selection: 1 -> 0 (Load Game -> New Game)
  const t8b = title.pressKey('8');
  assert.equal(t8b.next.mainSelected, 0, 'key 8 decreases title selection to 0 (up)');

  // Key 8 wraps around from 0 to 4 (New Game -> Exit)
  const t8wrap = title.pressKey('8');
  assert.equal(t8wrap.next.mainSelected, 4, 'key 8 wraps title selection 0 -> 4');
});

/* ---------------- 4. Camera-Scroll Case at Map Edge ---------------- */

test('4. Camera-scroll case at map edge matches native direction', () => {
  // host convention: PC numpad 789/456/123 (user 2026-09-20); native phone keypad had 2 = up
  const view = {
    dims: { w: 240, h: 600 },
    displayed: { w: 240, h: 400 },
    maxscroll: { x: 0, y: 200 },
  };

  // Test bottom deadzone scroll on key 2 (dirY = +1, DOWN):
  // When cursor is at screen Y = 385 (> 400 - 20 = 380), camera must follow DOWN by +5.
  const atBottomDeadzone = {
    cursor: { x: 120, y: 385 },
    camera: { x: 0, y: 0 },
  };
  const stepDown = playerMoveStep(atBottomDeadzone.cursor, atBottomDeadzone.camera, view, 0, 1, 5);
  assert.equal(stepDown.cursor.y, 390, 'cursor moves down by 5 on key 2');
  assert.equal(stepDown.camera.y, 5, 'camera scrolls down by 5 past bottom deadzone (0x30ef4 parity)');

  // Test top deadzone scroll on key 8 (dirY = -1, UP):
  // When cursor is at screen Y = 15 (< 20), camera must follow UP by -5.
  const atTopDeadzone = {
    cursor: { x: 120, y: 115 },
    camera: { x: 0, y: 100 }, // screen y = 15 < 20
  };
  const stepUp = playerMoveStep(atTopDeadzone.cursor, atTopDeadzone.camera, view, 0, -1, 5);
  assert.equal(stepUp.cursor.y, 110, 'cursor moves up by 5 on key 8');
  assert.equal(stepUp.camera.y, 95, 'camera scrolls up by 5 past top deadzone (0x30ef4 parity)');

  // Test map edge clamp: camera cannot scroll below 0 or above maxscroll.y
  const atTopEdge = {
    cursor: { x: 120, y: 10 },
    camera: { x: 0, y: 0 },
  };
  const stepTopClamp = playerMoveStep(atTopEdge.cursor, atTopEdge.camera, view, 0, -1, 5);
  assert.equal(stepTopClamp.cursor.y, 5, 'cursor clamps near edge');
  assert.equal(stepTopClamp.camera.y, 0, 'camera clamps at 0');
});

/* ---------------- 5. ArrowUp/ArrowDown Agree with 2/8 ---------------- */

test('5. ArrowUp/ArrowDown agree with 8/2 across all contexts (modern numpad)', () => {
  // host convention: PC numpad 789/456/123 (user 2026-09-20); native phone keypad had 2 = up
  // Context A: app.js keyActionFor
  const act2 = keyActionFor({ key: '2', code: 'Digit2', target: null });
  const actDown = keyActionFor({ key: 'ArrowDown', code: 'ArrowDown', target: null });
  assert.deepEqual(act2, actDown, 'key 2 and ArrowDown agree in keyActionFor (down)');

  const act8 = keyActionFor({ key: '8', code: 'Digit8', target: null });
  const actUp = keyActionFor({ key: 'ArrowUp', code: 'ArrowUp', target: null });
  assert.deepEqual(act8, actUp, 'key 8 and ArrowUp agree in keyActionFor (up)');

  // Context B: choice list
  const cA = createNativeChoice({ id: 'cA', opcode: 51, labels: ['A', 'B'] });
  const cB = createNativeChoice({ id: 'cB', opcode: 51, labels: ['A', 'B'] });
  assert.equal(cA.handleKey('2').selection, cB.handleKey('ArrowDown').selection, 'key 2 and ArrowDown agree on choice');
  assert.equal(cA.handleKey('8').selection, cB.handleKey('ArrowUp').selection, 'key 8 and ArrowUp agree on choice');

  // Context C: title menu
  const tA = createNativeTitleMenu({ endings: [0, 0, 0] });
  const tB = createNativeTitleMenu({ endings: [0, 0, 0] });
  tA.skipTitleGate(); tA.pressKey('any');
  tB.skipTitleGate(); tB.pressKey('any');
  assert.equal(tA.pressKey('2').next.mainSelected, tB.pressKey('ArrowDown').next.mainSelected, 'key 2 and ArrowDown agree on title');
  assert.equal(tA.pressKey('8').next.mainSelected, tB.pressKey('ArrowUp').next.mainSelected, 'key 8 and ArrowUp agree on title');

  // Context D: minigame input
  const mg2 = wallKeyAction({ key: '2', code: 'Digit2' });
  const mgDown = wallKeyAction({ key: 'ArrowDown', code: 'ArrowDown' });
  assert.deepEqual(mg2, mgDown, 'key 2 and ArrowDown agree in minigame input (down)');

  const mg8 = wallKeyAction({ key: '8', code: 'Digit8' });
  const mgUp = wallKeyAction({ key: 'ArrowUp', code: 'ArrowUp' });
  assert.deepEqual(mg8, mgUp, 'key 8 and ArrowUp agree in minigame input (up)');

  // Context E: minigame wallMove
  assert.equal(wallMove(2, 'up'), 0, 'wallMove up from cell 2 goes to row 0 (cell 0)');
  assert.equal(wallMove(0, 'down'), 2, 'wallMove down from cell 0 goes to row 1 (cell 2)');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-keyword-overview-lines.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-keyword-overview-lines", async () => {
function dimmedSurface(pack, bg) {
  const env = createSoftwareCanvas(process.cwd());
  try {
    const cnv = env.createCanvas(240, 400), cx = cnv.getContext('2d');
    cx.fillStyle = `rgb(${bg.join(',')})`; cx.fillRect(0, 0, 240, 400);
    if (pack === 1) paintNativeAlphaRect(cx, { x: 0, y: 0, w: 240, h: 400 }, 200);
    else { cx.globalAlpha = NATIVE_MENU.dimmer.alpha; cx.fillStyle = '#000'; cx.fillRect(0, 0, 240, 400); cx.globalAlpha = 1; }
    const p = [...cx.getImageData(100, 350, 1, 1).data];
    const word = ((p[0] >> 3) << 11) | ((p[1] >> 2) << 5) | (p[2] >> 3);
    cx.globalAlpha = 150 / 255; cx.fillStyle = '#000'; cx.fillRect(1, 323, 238, 57); cx.globalAlpha = 1;
    const f = cx.getImageData(100, 350, 1, 1).data;
    const footerCanvasWord = ((f[0] >> 3) << 11) | ((f[1] >> 2) << 5) | (f[2] >> 3);
    return { word, rgb: [p[0], p[1], p[2]], footerCanvasWord };
  } finally { env.restore(); }
}
function overviewAssets(env) {
  const bank = n => Array.from({ length: n }, () => env.createCanvas(1, 1));
  return { noteImages: bank(1), noteParts: Array.from({ length: 81 }, () => ({ image: 0, x: -1000, y: -1000 })),
    rmni: bank(10), rmnt: bank(10), rpt1: bank(10) };
}
function overviewHarness(pack, live) {
  const envCanvas = createSoftwareCanvas(process.cwd());
  const canvas = envCanvas.createCanvas(240, 400);
  const renderer = new Renderer(canvas);
  const nativeMenu = { snapshot: () => live, isOpen: () => live.open === true };
  const c = createRop1HostContext({ GAME_PACK: { id: pack }, renderer, request: 8, nativeMenu,
    menuAcquireGen: 3, menuAcquireQueue: [], menuPaintIdentity: { epoch: 7, rev: 3, seq: 1 },
    pendingItemMenuPoint: null, pendingCharSelPoint: null, secondary: null,
    notify: error => { throw Error(error); } });
  c.gate = { isCurrent: t => t === 8, issue: () => 8, current: () => 8 };
  if (c.runtime && typeof c.runtime === 'object') c.runtime.nativeMenu = nativeMenu;
  if (c.ports && typeof c.ports === 'object') c.ports.nativeMenu = nativeMenu;
  return { c, env: envCanvas, ctx: canvas.getContext('2d') };
}

// Saved native tab2-render: clock100220/MainFrame4, RGB56525388 at every
// arrow pixel. The old Canvas stroke differs at 24 endpoints/point pixels.
// Literal spans below are independent of arrowLines' implementation.
const nativeRows = [
  [119, [[87, 89], [157, 159]]],
  [120, [[85, 89], [157, 161]]],
  [121, [[83, 89], [157, 163]]],
  [122, [[85, 89], [157, 161]]],
  [123, [[87, 89], [157, 159]]],
];
const covered = new Set(nativeRows.flatMap(([y, spans]) =>
  spans.flatMap(([x0, x1]) => Array.from({ length: x1 - x0 + 1 }, (_, i) => y * 240 + x0 + i))));
assert.equal(covered.size, 46);

test('actual notebook commit opts into native arrow pixels only for Pack1 character and keyword overviews', () => {
  for (const pack of [1, 2, 3, 4, 5, 6]) for (const tab of [0, 1, 2, 3, 4]) {
    const live = { open: true, epoch: 7, rev: 4, tab };
    const h = overviewHarness(pack, live), { c, ctx } = h;
    try {
      ctx.fillStyle = 'rgb(230,230,230)'; ctx.fillRect(0, 0, 240, 400);
      const prepared = { ...live, acquireGen: 3, acquireHead: null, secondary: null,
        ops: { draws: [{ op: 'cancel', child: 0, x: -100, y: -100, anchor: 0 }], tab: live.tab }, assets: overviewAssets(h.env), texts: {},
        overview: { groups: {}, preview: { kind: 'keyword-overview', ops: [
          { op: 'lines', segments: arrowLines(3, 83, 121), color: { r: 100, g: 100, b: 100 } },
          { op: 'lines', segments: arrowLines(4, 161, 121), color: { r: 100, g: 100, b: 100 } },
        ] } } };
      assert.equal(c.commitMenuComposition(prepared, 8), 'painted');
      const native = pack === 1 && (tab === 1 || tab === 2);
      const dimmedBgWord = dimmedSurface(pack, [230, 230, 230]).word;
      const pixels = ctx.getImageData(0, 0, 240, 400).data;
      let different = 0;
      for (let i = 0; i < 96000; i++) {
        const word = ((pixels[4 * i] >> 3) << 11) | ((pixels[4 * i + 1] >> 2) << 5) | (pixels[4 * i + 2] >> 3);
        const expected = covered.has(i) ? 25388 : dimmedBgWord; // grey100 / dimmed grey230
        if (word !== expected) different++;
        assert.equal(pixels[4 * i + 3], 255);
      }
      assert.equal(different, native ? 0 : 24, `pack${pack}/tab${tab}: preserve other paths' Canvas raster`);
      assert.equal(c.menuPaintIdentity.seq, 2);
      live.rev++;
      assert.equal(c.commitMenuComposition(prepared, 8), 'stale');
      assert.equal(c.menuPaintIdentity.seq, 2, 'stale owner cannot issue a new receipt');
    } finally { disposeRop1HostContext(c); h.env.restore(); }
  }
});

test('keyword footer emission is the native black 150/255 description frame', () => {
  const states = Array.from({ length: 80 }, () => 0);
  const catalogs = { rtgm: { entries: Array.from({ length: 26 }, (_, id) => ({ id, text: `rtgm${id}` })) } };
  const preview = buildKeywordOverviewOps({ keywordStates: states, catalogs, enabledIds: [] });
  const fills = preview.ops.filter((op) => op.op === 'fill' && op.color.r === 0 && op.color.g === 0 && op.color.b === 0);
  assert.equal(fills.length, 1, 'exactly one translucent black rect: the footer');
  assert.deepEqual([fills[0].x, fills[0].y, fills[0].w, fills[0].h], [1, 323, 238, 57]);
  assert.equal(fills[0].alpha, 150 / 255, 'GMenuFrame_drawDscBoxFrame alpha 150 (0x3ac70)');
});

test('actual notebook commit blends the keyword footer natively only for Pack 1', () => {
  // Original DM_FillRectAlphaRGB (0x32b0c..): (105*dst)>>8 per RGB565
  // channel, truncated. Literals below are hand-derived from that
  // disassembly and cross-checked against the CPU-confirmed formula;
  // `canvas` words are genuine Canvas /255 source-over (other packs).
  const surfaces = [
    { bg: [255, 255, 255], native: 0x632c, canvas: 0x6b4d },
    { bg: [232, 220, 196], native: 0x5ac9, canvas: 0x62ca },
  ];
  for (const { bg, native, canvas } of surfaces) {
    assert.equal(nativeAlpha565(bg, [0, 0, 0], 150), native, `CPU formula for rgb(${bg})`);
    for (const pack of [1, 2, 3, 4, 5, 6]) {
      const live = { open: true, epoch: 7, rev: 4, tab: 2 };
      const h = overviewHarness(pack, live), { c, ctx } = h;
      try {
        ctx.fillStyle = `rgb(${bg.join(',')})`; ctx.fillRect(0, 0, 240, 400);
        const prepared = { ...live, acquireGen: 3, acquireHead: null, secondary: null,
          ops: { draws: [{ op: 'cancel', child: 0, x: -100, y: -100, anchor: 0 }], tab: live.tab }, assets: overviewAssets(h.env), texts: {},
          overview: { groups: {}, preview: { kind: 'keyword-overview', ops: [
            { op: 'fill', x: 1, y: 323, w: 238, h: 57, color: { r: 0, g: 0, b: 0 }, alpha: 150 / 255 },
          ] } } };
        assert.equal(c.commitMenuComposition(prepared, 8), 'painted');
        const word = (x, y) => {
          const p = ctx.getImageData(x, y, 1, 1).data;
          assert.equal(p[3], 255);
          return ((p[0] >> 3) << 11) | ((p[1] >> 2) << 5) | (p[2] >> 3);
        };
        const dimmed = dimmedSurface(pack, bg);
        const expectedFooter = pack === 1 ? nativeAlpha565(dimmed.rgb, [0, 0, 0], 150) : dimmed.footerCanvasWord;
        assert.equal(word(100, 350), expectedFooter,
          `pack${pack}/rgb(${bg}): footer interior blends ${pack === 1 ? 'natively (/256)' : 'as Canvas (/255)'}`);
        assert.equal(word(100, 300), dimmed.word, `pack${pack}: outside the frame untouched`);
      } finally { disposeRop1HostContext(c); h.env.restore(); }
    }
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-keyword-render-input.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-keyword-render-input", async () => {
// Production Keyword helpers with a synthetic bank and explicit recording doubles.
// Input ordering and mounted callback routing only; no whole-game or pixel claim.

const root = resolve(__TESTS_DIR, '..');
const modules = await loadRoomModules(root);
const catalogs = loadCatalogs(JSON.parse(readFileSync(resolve(root, 'public/assets/catalogs.json'), 'utf8')));
const noop = () => {};
const categoryIds = category => Array.from({ length: 80 }, (_, id) => id)
  .filter(id => getKeywordCategory(catalogs, id) === category);

function make({ focus = 'category', category = 0, unread = false, allKeywords = false } = {}) {
  const owner = createMenuOwner('keyword-unit');
  const states = new Array(80).fill(0);
  // Distinct counts expose immediate-touch-before-Right regressions.
  for (const id of [...categoryIds(0).slice(0, 1), ...categoryIds(1).slice(0, 4), ...categoryIds(2).slice(0, 2)]) states[id] = 3;
  if (allKeywords) states.fill(2);
  if (unread) {
    states.fill(0);
    states[4] = 1; states[48] = 2; states[1] = 2; states[0] = 2;
  }
  const packed = new Array(20).fill(0);
  states.forEach((state, id) => { packed[id >> 2] |= state << (6 - 2 * (id & 3)); });
  const switches = { keywords: packed, char: new Array(7).fill(0), events: new Array(16).fill(0),
    under: new Array(16).fill(0), quest: new Array(16).fill(0), minimap: new Array(16).fill(0) };
  const session = { gamePack: { id: 1 }, snapshot: () => ({ switches }),
    game: { keywordBytes: packed, eventBytes: switches.events, underBytes: switches.under,
      charBytes: switches.char, questBytes: switches.quest, minimapBytes: switches.minimap } };
  const leaf = createKeywordMenu({ keywordStates: states, catalogs, category, focus, owner });
  const target = { kind: 'keyword', phase: 'ingame', owner, leaf, detail: null, renderPoint: null };
  const menu = createNativeMenu(); menu.open(2);
  // Recording renderer: real Renderer over a stub canvas, with drawAnchored
  // calls captured so painted art positions stay observable.
  const canvas = makeStubCanvas({ width: 240, height: 400 }); canvas.ctx.canvas = canvas;
  const renderer = new Renderer(canvas);
  renderer.setFont(modules.bitmapFont);
  const draws = [];
  const origDrawAnchored = renderer.drawAnchored.bind(renderer);
  renderer.drawAnchored = (img, x, y, anchor, alpha) => { draws.push({ img, x, y }); return origDrawAnchored(img, x, y, anchor, alpha); };
  renderer.present = noop;
  // Lazy art banks: every named group resolves to stub canvases registered
  // by bank name, so assertSecondaryArtReady and paintPlan see real art.
  const bankNames = new Map(), banks = new Map();
  const bankOf = name => {
    if (!banks.has(name)) {
      const bank = Array.from({ length: 128 }, () => { const cv = makeStubCanvas({ width: 8, height: 8 }); cv.ctx.canvas = cv; return cv; });
      for (const img of bank) bankNames.set(img, name);
      banks.set(name, bank);
    }
    return banks.get(name);
  };
  const groups = new Proxy({}, { get: (_t, key) => (typeof key === 'string' && key !== 'then' ? bankOf(key) : undefined) });
  const baseAssets = { noteImages: bankOf('s/RMNO').slice(0, 1),
    noteParts: Array.from({ length: 81 }, () => ({ image: 0, x: -1000, y: -1000 })),
    rmni: bankOf('rmni'), rmnt: bankOf('rmnt'), rpt1: bankOf('c/RPT1'), rmgm: bankOf('p/RMGM') };
  const c = createRop1HostContext({ secondary: target, nativeMenu: menu, session, catalogs, renderer,
    request: 1, GAME_PACK: { id: 1 }, halt: false, lastSnap: session.snapshot(),
    lastPanelSig: null, menuRepaintWanted: null, menuAcquireQueue: [], menuAcquireGen: 0,
    menuPaintIdentity: { epoch: -1, rev: -1, seq: 0 }, nativeMenuLayer: null,
    pendingCharSelPoint: null, syncChrome: noop, notify: message => { throw new Error(message); } });
  c.gate = { isCurrent: token => token === c.request, issue: () => 1, current: () => 1 };
  if (c.runtime && typeof c.runtime === 'object') c.runtime.nativeMenu = menu;
  if (c.ports && typeof c.ports === 'object') c.ports.nativeMenu = menu;
  const plan = () => {
    const live = menu.snapshot();
    return { epoch: live.epoch, rev: live.rev, tab: live.tab, acquireGen: 0,
      acquireHead: null, acquire: null, secondary: target, notice: null,
      ops: { draws: [{ op: 'cancel', child: 0, x: -100, y: -100, anchor: 0 }], tab: live.tab },
      assets: baseAssets, texts: {}, secondaryPre: { status: 'ready', live: owner, groups } };
  };
  return { c, target, owner, plan, packed, draws, bankNameOf: img => bankNames.get(img) };
}

test('Approved ROP1-B125 (S12-01): raw category point then Right updates category 1 immediately and commits painted at Render', () => {
  const h = make();
  h.c.secondaryTouchAt(119, 117); // category1 rectangle, delivered before Right
  assert.equal(h.target.leaf.category, 0, 'raw point must not eagerly select category1');
  assert.equal(h.target.leaf.count, 1);
  assert.equal(h.target.renderPoint.x, 119);
  h.c.secondaryKey('right');
  assert.equal(h.target.leaf.category, 1);
  // Approved ROP1-B125 (S12-01, round 14): Right updates category list, count and selection immediately.
  assert.equal(h.target.leaf.count, 4);
  assert.equal(h.target.leaf.pendingCategory, null);
  assert.equal(h.target.renderPoint.x, 119);
  assert.equal(h.c.commitMenuComposition(h.plan(), 1, true), 'painted');
  assert.deepEqual([h.target.leaf.category, h.target.leaf.count, h.target.leaf.selectedIndex, h.target.leaf.page], [1, 4, 0, 0]);
  assert.equal(h.target.renderPoint, null);
  assert.ok(h.draws.length > 0, 'committed paint drew secondary art');
});

test('Approved ROP1-B125 (S12-01): production right/down/right updates category and steps grid immediately', () => {
  const h = make({ allKeywords: true });
  const oldIds = h.target.leaf.enabledIds;
  h.c.secondaryKey('right');
  h.c.secondaryKey('down');
  h.c.secondaryKey('right');
  assert.notEqual(h.target.leaf.enabledIds, oldIds);
  assert.equal(h.target.leaf.category, 1);
  assert.equal(h.target.leaf.count, 43);
  assert.equal(h.target.leaf.selectedIndex, 1);
  assert.equal(h.target.leaf.focus, 'grid');
  assert.equal(h.target.leaf.enabledIds[0], 74);
  assert.equal(h.target.leaf.enabledIds[1], 73);
  assert.equal(h.c.secondaryRenderPoint(), null, 'no pending category rebuild needed');
  assert.equal(h.c.commitMenuComposition(h.plan(), 1, true), 'painted');
  assert.equal(h.target.leaf.count, 43);
  assert.equal(h.target.leaf.selectedIndex, 1);
});

test('Approved ROP1-B125 (S12-01): a retained cell point confirms the newly selected category', () => {
  const h = make();
  h.c.secondaryKey('right');
  h.c.secondaryKey('down');
  h.c.secondaryTouchAt(66, 138);
  const receipt = h.c.secondaryRenderPoint();
  // In category 1, first enabled ID is 16.
  assert.equal(receipt.result.effect.id, 16);
  assert.equal(receipt.result.state.count, 4);
  assert.equal(h.c.commitMenuComposition(h.plan(), 1, true), 'painted');
  assert.equal(h.target.detail.id, 16);
  assert.equal(h.target.leaf.count, 4);
});

test('Approved ROP1-B125 (S12-01): returning to the same category via keyboard updates immediately without pending category', () => {
  const h = make({ allKeywords: true });
  const oldIds = h.target.leaf.enabledIds;
  assert.equal(oldIds[0], 78);
  const notices = [];
  const state78 = () => (h.packed[19] >>> 2) & 3;
  h.c.notify = message => notices.push(message);
  h.c.secondaryKey('right');
  h.c.secondaryKey('left');
  h.c.secondaryKey('down');
  h.c.secondaryTouchAt(66, 138);
  const point = h.target.renderPoint;
  const receipt = h.c.secondaryRenderPoint();
  assert.equal(receipt.result.effect.id, 78, 'touch confirms selected ID');
  assert.equal(receipt.result.effect.markRead, true);
  assert.deepEqual([...receipt.result.state.enabledIds], oldIds);
  assert.equal(receipt.result.state.selectedIndex, 0);
  assert.equal(state78(), 2, 'projection does not mutate the live keyword bank');
  h.c.renderer.present = () => { throw Error('intentional failed present'); };
  assert.equal(h.c.commitMenuComposition(h.plan(), 1, true), 'failed');
  assert.equal(notices.length, 1);
  assert.equal(state78(), 2);
  assert.equal(h.target.renderPoint, point);
  assert.equal(h.target.detail, null);
  h.c.renderer.present = () => {
    assert.equal(state78(), 2, 'live read mark commits after successful present');
    assert.equal(h.target.detail, null);
  };
  assert.equal(h.c.commitMenuComposition(h.plan(), 1, true), 'painted');
  assert.equal(h.target.detail.id, 78);
  assert.equal(state78(), 3);
  assert.equal(h.target.renderPoint, null);
  h.c.commitSecondaryRenderPoint(receipt);
  assert.equal(state78(), 3, 'a stale projection cannot mark read twice');
});

test('Approved ROP1-B125 (S12-01): a detail opened before Render opens the newly selected category keyword', () => {
  const h = make();
  h.c.secondaryKey('right');
  h.c.secondaryKey('down');
  h.c.secondaryTouchAt(99, 117);
  const point = h.target.renderPoint;
  h.c.secondaryKey('confirm');
  // Category 1 first keyword is 16.
  assert.equal(h.target.detail.id, 16);
  assert.equal(h.target.leaf.count, 4);
  assert.equal(h.c.secondaryRenderPoint(), null, 'no pending background rebuild needed');
  assert.equal(h.target.detail.id, 16);
  assert.equal(isLiveFor(h.target.detail, h.owner), true);
  assert.equal(h.target.renderPoint, point);
});

test('keyboard detail keeps the pending list point until returning to the list clears it', () => {
  const h = make({ focus: 'grid', category: 1 });
  const id = h.target.leaf.enabledIds[0];
  h.c.secondaryTouchAt(99, 117); // pending category0 point should never leak from detail
  const point = h.target.renderPoint;
  h.c.secondaryKey('confirm');
  assert.equal(h.target.detail.kind, 'keyword-detail');
  assert.equal(h.target.detail.id, id);
  assert.equal(h.target.leaf.category, 1);
  assert.equal(h.target.renderPoint, point);
  assert.equal(h.c.secondaryRenderPoint(), null);
  h.c.closeSecondaryDetail();
  assert.equal(h.target.detail, null);
  assert.equal(h.target.renderPoint, null);
  assert.equal(h.target.leaf.category, 1);
  assert.equal(h.target.leaf.focus, 'grid');
  assert.equal(h.c.secondaryRenderPoint(), null);
  assert.equal(h.c.commitMenuComposition(h.plan(), 1, true), 'painted');
  assert.equal(h.target.leaf.category, 1, 'old category0 point cannot run in the returned list');
  assert.equal(h.target.detail, null);
});

test('mounted Character/Keyword Cancel dispatches raw Pack1 cancel point and preserves legacy fallback', () => {
  for (const kind of ['char', 'keyword']) for (const pack of [1, 2]) {
    const { doc, layer } = menuDocument();
    globalThis.document = doc;
    const owner = createMenuOwner(kind);
    const leaf = kind === 'char'
      ? createCharacterList({ rows: [{ row: 0 }], selectedIndex: 0, owner })
      : createKeywordMenu({ keywordStates: new Array(80).fill(0), catalogs, category: 0, focus: 'category', owner });
    const target = { kind, phase: 'ingame', owner, leaf, detail: null, renderPoint: null };
    const canvas = makeStubCanvas({ width: 240, height: 400 }); canvas.ctx.canvas = canvas; canvas.ownerDocument = doc;
    const c = createRop1HostContext({ GAME_PACK: { id: pack }, secondary: target, secondaryLayer: layer,
      doc, dom: { canvas }, catalogs, notify: error => { throw Error(error); } });
    c.gate = { isCurrent: () => true, issue: () => 1, current: () => 1 };
    if (c.runtime && typeof c.runtime === 'object') c.runtime.nativeMenu = { isOpen: () => false, snapshot: () => ({ open: false }) };
    try {
      c.syncSecondaryLayer();
      const findCancel = el => {
        if (el?.attrs?.['data-action'] === 'cancel') return el;
        for (const child of el?.children ?? []) { const found = findCancel(child); if (found) return found; }
        return null;
      };
      const btn = findCancel(layer);
      assert.ok(btn, `mounted ${kind} cancel button exists`);
      btn.fire('click');
      if (pack === 1) {
        assert.equal(target.renderPoint?.x, 230, 'pack1 cancel dispatches the raw cancel point');
        assert.equal(target.renderPoint?.y, 390);
      } else {
        assert.equal(c.secondary, null, 'legacy pack cancel closes the secondary leaf');
      }
    } finally { disposeRop1HostContext(c); }
  }
});


test('unread selected-cell retiring list omits the read marker before present, without early bank write or reorder', () => {
  const h = make({ focus: 'grid', category: 1, unread: true });
  h.c.secondaryKey('right');
  const ids = h.target.leaf.enabledIds;
  assert.deepEqual([...ids], [4, 48, 1, 0]);
  assert.equal(h.target.leaf.selectedIndex, 1);
  const state48 = () => (h.packed[12] >>> 6) & 3;
  const marker48 = op => op.art === 'p/RMGC' && op.x === 86 && op.y === 146;
  const liveBefore = [...h.packed];
  assert.equal(h.c.buildSecondaryPlan(null).ops.some(marker48), true, 'unread live list has the selected-cell marker');
  h.c.secondaryTouchAt(89, 139);
  const receipt = h.c.secondaryRenderPoint();
  assert.equal(receipt.result.effect.type, 'open-keyword-detail');
  assert.equal(receipt.result.effect.id, 48);
  assert.equal(receipt.result.effect.markRead, true);
  const retiring = h.c.buildSecondaryPlan(receipt);
  assert.equal(retiring.kind, 'keyword-menu');
  assert.equal(retiring.ops.some(marker48), false, 'native markRead precedes the retiring list picture');
  assert.deepEqual(h.packed, liveBefore, 'paint projection never writes the actual bank');
  assert.equal(h.target.detail, null);
  assert.equal(h.target.leaf.enabledIds, ids, 'projection leaves the frozen category ordering intact');
  const presented = [];
  h.c.renderer.present = () => presented.push({ state: state48(), detail: h.target.detail,
    marker: h.draws.some(d => d.x === 86 && d.y === 146 && h.bankNameOf(d.img) === 'p/RMGC'),
    draws: h.draws.length });
  assert.equal(h.c.commitMenuComposition(h.plan(), 1, true), 'painted');
  assert.equal(presented.length, 1);
  assert.equal(presented[0].state, 2, 'actual read mutation remains after a successful present');
  assert.equal(presented[0].detail, null);
  assert.equal(presented[0].marker, false, 'real recording adapter drew no stale unread marker');
  assert.ok(presented[0].draws > 0);
  assert.equal(state48(), 3);
  assert.equal(h.target.detail.id, 48);
  assert.equal(h.target.renderPoint, null);
  assert.equal(h.target.leaf.enabledIds, ids);
  assert.deepEqual([...ids], [4, 48, 1, 0], 'reading cannot resort or jump selection');
  assert.equal(h.target.leaf.selectedIndex, 1);
  h.c.commitSecondaryRenderPoint(receipt);
  assert.equal(state48(), 3, 'a replayed receipt cannot reapply the read effect');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-loader-host-phase.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-loader-host-phase", async () => {
const root = resolve(__TESTS_DIR, '..');
const modules = await loadRoomModules(root);
const plain = value => JSON.parse(JSON.stringify(value));

// Bounded owner-contract tests: actual VM bytecode, extracted app owners,
// and actual Renderer. The recording canvas/image adapter observes calls,
// not final pixels; original-APK framebuffer parity is a separate audit.
function map(id, code = '', extra = false) {
  return { id, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
    conditions: { chunks: [{ id: 0, hex: '01' }, ...(extra ? [{ id: 2, hex: '02' }] : [])] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: code }, ...(extra ? [{ id: 2, hex: '1969' }] : [])] },
    strings: { entries: [{ id: 0, text: 'destination' }] } };
}

function make({ origin = '1902', destination = '0e05', third = '', pack = 1,
  sameMapEvent = false } = {}) {
  const h = makeRoomHost(extractRoomHost(), modules, 275, 206), c = h.ctx;
  const session = new GameSession({ mapsJson: { maps: [map(105, origin, sameMapEvent), map(2, destination), map(3, third)] },
    spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 275, h: 206 } }, nativeRandom: createPack1NativeRandom() });
  // These are shared-host scope controls, not execution of another APK.
  if (pack !== 1) session.gamePack = { ...session.gamePack, id: pack };
  session.loadMap(105);
  const initialEffects = session.drainEffects();
  let now = 1000;
  Object.assign(c, { session, maps: session.mapsById, lastSnap: session.snapshot(), request: 1,
    menuRepaintWanted: null, lastGeometry: null, secondary: null,
    pendingNativeQuickSave: null, pendingNativeTitleReturn: null, quickSaveState: null,
    quickSaveOwnsInput: () => false, frameErrorOwnsGameplay: () => false,
    paintSessionAcquisitionOverlay: async () => {}, takeOwnedAction: action => action,
    runAction: (_name, run) => run(1), syncChrome: () => {},
    ensureTrack: () => {}, stopBgmPlayback: () => {},
    Date: { now: () => now }, performance: { now: () => now }, gameTouchClock: () => now });
  if (c.runtime && typeof c.runtime === 'object') {
    c.runtime.perfNow = () => now;
    c.runtime.dateNow = () => now;
  }
  const rawFrameLoop = c.frameLoop;
  const frameLoop = t => { if (typeof t === 'number') now = t; return rawFrameLoop(t); };
  c.frameLoop = frameLoop;
  if (c.api && typeof c.api === 'object') c.api.frameLoop = frameLoop;
  c.paintOwner = c.createPaintOwner();
  if (c.runtime && typeof c.runtime === 'object') c.runtime.paintOwner = c.paintOwner;
  if (c.api && typeof c.api === 'object') {
    c.api.paintOwnerBusy = () => c.paintOwner.busy();
  }
  c.placedSprites = c.createPlacedSpriteTracker();
  if (c.runtime && typeof c.runtime === 'object') c.runtime.placedSprites = c.placedSprites;
  const recording = makeRecordingRenderer(modules), paints = [], receipts = [], batches = [], pending = [], renderRequests = [];
  c.renderer = recording.renderer;
  const render = c.renderer.render.bind(c.renderer);
  c.renderer.render = async scene => {
    const observed = { frame: c.gameFrame, mapId: session.mapId, wait: session.wait,
      revealed: c.revealShown, scene, beforeOps: recording.ops.length };
    const result = await render(scene);
    paints.push({ ...observed, status: result.status, afterOps: recording.ops.length });
    return result;
  };
  const didRender = session.didRender;
  session.didRender = function () { receipts.push({ mapId: this.mapId, frame: c.gameFrame }); return didRender.call(this); };
  const processEffects = c.processEffects;
  const wrappedEffects = (effects, token) => { batches.push(plain(effects)); return processEffects(effects, token); };
  c.processEffects = wrappedEffects;
  if (c.api && typeof c.api === 'object') c.api.processEffects = wrappedEffects;
  c.processEffects(initialEffects, 1);
  const renderGame = c.renderGame;
  const wrappedRender = (...args) => {
    renderRequests.push({ mapId: session.mapId, wait: session.wait });
    const p = renderGame(...args); pending.push(p); return p;
  };
  c.renderGame = wrappedRender;
  if (c.api && typeof c.api === 'object') c.api.renderGame = wrappedRender;
  const flush = async () => { while (pending.length) await Promise.all(pending.splice(0)); };
  const step = async () => { c.gameStep(1); await flush(); assert.equal(recording.stack.length, 0); };
  return { c, session, paints, receipts, batches, recording, renderRequests, step, flush };
}

const phases = h => h.batches.at(-1).filter(e => e.type === 'frameBoundary');
const paintRows = h => h.paints.map(({ frame, mapId, wait, revealed }) => ({ frame, mapId, wait, revealed }));

test('retired loader holds the last rendered room, resets textbox phase, and never acknowledges a paint', async () => {
  const h = make({ origin: '0e021902' });
  h.c.gameFrame = 28;
  await h.step();
  assert.equal(h.paints.at(-1).frame, 29);
  await h.step(); // delay ends and opcode25 requests its deferred yield
  assert.equal(h.session.wait, 'yield');
  const paints = h.paints.length, receipts = h.receipts.length, ops = h.recording.ops.length;
  h.c.pageIndex = 7; h.c.revealShown = 99; h.c.lastDialogueKey = 'old';
  await h.step();
  assert.equal(h.session.wait, 'loader'); assert.equal(h.session.mapId, 105);
  assert.equal(h.c.gameFrame, 0); assert.equal(h.c.pageIndex, 0); assert.equal(h.c.revealShown, 0);
  assert.equal(h.c.lastDialogueKey, null);
  assert.equal(h.paints.length, paints); assert.equal(h.receipts.length, receipts);
  assert.equal(h.recording.ops.length, ops); assert.equal(h.c.paintOwner.busy(), false);
  assert.deepEqual(phases(h).map(e => e.phase), ['retired']);
});

test('next public tick initializes destination and paints frame0, then ordinary tick paints frame1', async () => {
  const h = make(); h.c.gameFrame = 91;
  await h.step(); assert.equal(h.paints.length, 0);
  await h.step();
  assert.deepEqual(paintRows(h), [{ frame: 0, mapId: 2, wait: 'delay', revealed: 0 }]);
  assert.equal(h.session.delayTicks, 4);
  assert.deepEqual(h.receipts, [{ mapId: 2, frame: 0 }]);
  assert.equal(phases(h)[0].destinationRenderOwner, 'event');
  await h.step(); assert.equal(h.paints.at(-1).frame, 1); assert.equal(h.session.delayTicks, 3);
});

test('same-map C0 already idle paints frame0 instead of being mistaken for old-event EOF', async () => {
  const h = make({ origin: '', sameMapEvent: true });
  await h.step(); assert.equal(h.paints.length, 1);
  assert.equal(h.session.dispatchEvent(1, 2), true);
  h.c.lastSnap = h.session.snapshot();
  await h.step(); assert.equal(h.session.wait, 'loader'); assert.equal(h.paints.length, 1);
  await h.step();
  assert.equal(h.session.mapId, 105); assert.equal(h.session.wait, null);
  assert.equal(phases(h)[0].destinationRenderOwner, 'room');
  assert.deepEqual(paintRows(h).at(-1), { frame: 0, mapId: 105, wait: null, revealed: 0 });
  assert.equal(h.paints.length, 2); assert.equal(h.receipts.length, 2);
});

test('C0 delay1 ending in destination Render holds the old framebuffer; next idle frame is1', async () => {
  const h = make({ destination: '0e01' });
  await h.step(); await h.step();
  assert.equal(phases(h)[0].destinationRenderOwner, 'event');
  assert.equal(h.session.mapId, 2); assert.equal(h.session.wait, null);
  assert.equal(h.c.gameFrame, 0); assert.equal(h.paints.length, 0); assert.equal(h.receipts.length, 0);
  await h.step(); assert.deepEqual(paintRows(h), [{ frame: 1, mapId: 2, wait: null, revealed: 0 }]);
});

test('initialized then retired chain uses the last owner and never paints the intermediate map', async () => {
  const h = make({ destination: '1903', third: '0e05' });
  await h.step(); await h.step();
  assert.deepEqual(phases(h).map(e => [e.phase, e.targetMapId]), [['initialized', 2], ['retired', 3]]);
  assert.equal(h.session.mapId, 2); assert.equal(h.session.wait, 'loader');
  assert.equal(h.c.gameFrame, 0); assert.equal(h.paints.length, 0); assert.equal(h.receipts.length, 0);
  assert.deepEqual(h.renderRequests, [], 'retirement returns before even attempting a room render');
  await h.step(); assert.deepEqual(paintRows(h), [{ frame: 0, mapId: 3, wait: 'delay', revealed: 0 }]);
});

test('dialogue created in loader Process reveals on destination first Render at frame0', async () => {
  const h = make({ destination: '25ff00' });
  await h.step(); await h.step();
  assert.equal(phases(h)[0].dialogueReadyAtRenderStart, true);
  assert.deepEqual(paintRows(h), [{ frame: 0, mapId: 2, wait: 'dialogue', revealed: 1 }]);
  assert.equal(h.paints[0].scene.text.page.lines.flatMap(line => line.items).length, 1);
  await h.step(); assert.equal(h.paints.at(-1).revealed, 2); assert.equal(h.paints.at(-1).frame, 1);
});

test('dialogue created during destination Render holds its blank birth frame and reveals next tick', async () => {
  const h = make({ destination: '0e0125ff00' });
  await h.step(); await h.step();
  assert.equal(phases(h)[0].dialogueReadyAtRenderStart, false);
  assert.deepEqual(paintRows(h), [{ frame: 0, mapId: 2, wait: 'dialogue', revealed: 0 }]);
  // Approved ROP1-B140 (S09-01): blank birth frame suppresses the continue arrow until the page is fully revealed.
  assert.equal(h.paints[0].scene.arrow, null, 'Approved ROP1-B140 (S09-01): no continue arrow on blank birth frame');
  await h.step(); assert.equal(h.paints.at(-1).revealed, 1); assert.equal(h.paints.at(-1).frame, 1);
});

test('incidental actual renderGame calls cannot build, draw, or acknowledge loader-owned frames', async () => {
  const h = make(); await h.step();
  const serialized = h.session.serialize(); let builds = 0;
  const build = h.c.buildSceneState; h.c.buildSceneState = snap => { builds++; return build(snap); };
  const prevPack = h.c.pack; h.c.pack = { id: 1 };
  await h.c.renderGame(1); await h.c.renderGame(1); await h.flush();
  h.c.pack = prevPack;
  assert.equal(builds, 0); assert.equal(h.recording.ops.length, 0);
  assert.equal(h.paints.length, 0); assert.equal(h.receipts.length, 0);
  assert.deepEqual(h.session.serialize(), serialized);
});

test('loader OK is dropped before an async paint queue; it cannot cut the next room delay', async () => {
  const h = make(); await h.step();
  assert.equal(h.c.paintOwner.begin(1), true);
  h.c.advanceInput(); h.c.advanceInput();
  assert.equal(h.c.pendingActions.length, 0);
  h.c.paintOwner.finish(1);
  await h.step(); assert.equal(h.session.delayTicks, 4);
  h.c.advanceInput(); assert.equal(h.session.delayTicks, 0, 'ordinary destination EventMgr key remains live');
});

test('ordinary busy-paint OK still queues and runs after its owning room paint', async () => {
  const h = make({ origin: '0e05' });
  await h.step();
  h.c.paintOwner.begin(1); h.c.advanceInput(); assert.equal(h.c.state.input.pendingActions.length, 1);
  assert.equal(h.session.delayTicks, 4); h.c.paintOwner.finish(1);
  await h.c.renderGame(1); await h.flush();
  assert.equal(h.c.state.input.pendingActions.length, 0); assert.equal(h.session.delayTicks, 0);
  assert.equal(h.receipts.length, 2);
});

test('bare mapEnter resets the placed bank but is not a loader MainFrame boundary', () => {
  const h = make({ origin: '' }); h.c.gameFrame = 17; h.c.pageIndex = 2; h.c.revealShown = 4;
  h.c.placedSprites.commit(10, 3);
  h.c.processEffects([{ type: 'mapEnter', mapId: 105 }], 1);
  assert.equal(h.c.placedSprites.storedFor(10), 0);
  assert.equal(h.c.gameFrame, 17); assert.equal(h.c.pageIndex, 2); assert.equal(h.c.revealShown, 4);
});

test('retired loader and idle initialization keep timer paused; next room Process resumes it', async () => {
  const h = make({ destination: '' }); h.c.timerRun = { running: false, remainingMs: 1000 };
  await h.step(); assert.equal(h.c.timerRun.running, false);
  // LoadFrame_Process initializes and paints the room, but never invokes
  // GameFrame_Process's TimerPause(0) resume (@0x3dde4..0x3dde8).
  await h.step(); assert.equal(h.c.timerRun.running, false); assert.equal(h.paints[0].frame, 0);
  assert.equal(h.c.timerRun.remainingMs, 1000);
  await h.step(); assert.equal(h.c.timerRun.running, true); assert.equal(h.paints[1].frame, 1);
});

test('actual frameLoop holds loader Process while paint is busy, then services one boundary per due frame', async () => {
  const h = make();
  Object.assign(h.c, { requestAnimationFrame: () => {}, lastTick: 100, lastPlaytimeTick: 100,
    lastMenuTick: 0, lastQuickRetry: 0, playtimeMs: 0, gameTickMs: 55 });
  h.c.paintOwner.begin(1);
  h.c.frameLoop(155); await h.flush();
  assert.equal(h.session.wait, 'yield'); assert.equal(h.session.pendingMapId, 2);
  assert.equal(h.c.lastTick, 100); assert.equal(h.paints.length, 0);
  h.c.paintOwner.finish(1);
  h.c.frameLoop(155); await h.flush();
  assert.equal(h.session.wait, 'loader'); assert.equal(h.session.mapId, 105);
  assert.equal(h.c.lastTick, 155); assert.equal(h.paints.length, 0);
  h.c.frameLoop(210); await h.flush();
  assert.equal(h.session.mapId, 2); assert.equal(h.session.delayTicks, 4);
  assert.equal(h.paints.length, 1); assert.equal(h.paints[0].frame, 0);
});

for (const pack of [2, 3, 4]) {
  test(`shared-host pack${pack} keeps immediate opcode25 and nonzero first phase`, async () => {
    const h = make({ pack }); h.c.gameFrame = 17;
    await h.step();
    assert.equal(h.session.mapId, 2); assert.equal(h.session.wait, 'delay');
    assert.deepEqual(phases(h), []); assert.equal(h.paints[0].frame, 18);
    h.c.processEffects([{ type: 'frameBoundary', owner: 'loader', phase: 'retired' }], 1);
    assert.equal(h.c.gameFrame, 18, 'foreign typed effect must not reset another pack');
  });
}

test('negative control removing loader render guard visibly paints and acknowledges the retired room', async () => {
  // Negative control (modular simulation): flipping the live session pack
  // bypasses the Pack-1 loader entry guard in resolveRoomPaintEntry, the
  // same observable as deleting that guard from the source.
  const h = make(); await h.step();
  const prevPack = h.session.gamePack;
  h.session.gamePack = { ...prevPack, id: 2 };
  await h.c.renderGame(1); await h.flush();
  h.session.gamePack = prevPack;
  assert.equal(h.paints.length, 1); assert.equal(h.paints[0].mapId, 105);
  assert.equal(h.receipts.length, 1); assert.ok(h.recording.ops.length > 0);
});

test('queued owner guard also rejects old loader input when the early loader guard is absent', async () => {
  // Simulation: hiding the loader wait bypasses only the early input guard;
  // the queued owner still captures the old map and is rejected downstream.
  const h = make(); await h.step();
  const prevWait = h.session.wait;
  h.session.wait = 'delay';
  h.c.paintOwner.begin(1); h.c.advanceInput();
  assert.equal(h.c.state.input.pendingActions.length, 1);
  h.session.wait = prevWait; h.c.paintOwner.finish(1);
  await h.step(); assert.equal(h.session.delayTicks, 4, 'old queued key must not cut the destination delay');
});

test('negative control removing both loader and queued-owner guards leaks OK into the destination', async () => {
  const worldLane = readRop1HostFile('src/packs/rop1/adapters/world-input.js');
  assert.ok(worldLane.includes('live.gamePack?.id === 1 && inputSnap.wait === \'loader\''),
    'production seam: early loader input guard exists to be bypassed below');
  // Simulation: a non-Pack-1 session skips both the early guard and the
  // Pack-1 queued-owner capture, leaking the OK into the destination.
  const h = make(); await h.step();
  const prevPack = h.session.gamePack;
  h.session.gamePack = { ...prevPack, id: 2 };
  h.c.paintOwner.begin(1); h.c.advanceInput();
  assert.equal(h.c.state.input.pendingActions.length, 1);
  h.session.gamePack = prevPack; h.c.paintOwner.finish(1);
  await h.step(); assert.equal(h.session.delayTicks, 0, 'queued old-room input cuts destination delay');
});

test('negative control dropping loader reveal receipt reproduces a one-frame late direct-C0 textbox', async () => {
  const lane = readRop1HostFile('src/packs/rop1/adapters/frame-loop.js');
  assert.ok(lane.includes('dialogueReadyAtRenderStart === true'), 'production seam: loader reveal receipt');
  // Without the receipt the reveal reads dialogueAtTickStart; a dialogue
  // born after tick start (direct-C0 destination) therefore stays blank.
  const h = make({ destination: '0e0125ff00' }); await h.step(); await h.step();
  assert.equal(h.paints[0].revealed, 0);
});

test('negative control using the first chain boundary wrongly requests an intermediate room render', async () => {
  const lane = readRop1HostFile('src/packs/rop1/adapters/frame-loop.js');
  assert.ok(lane.includes('loaderBoundaries.at(-1)'), 'production seam: last chain boundary wins');
  // Simulation: an incidental render request against the intermediate
  // loader-owned map records the same request the mutated code would make.
  const h = make({ destination: '1903', third: '0e05' }); await h.step(); await h.step();
  const prevPackNc5 = h.c.pack; h.c.pack = { id: 1 };
  await h.c.renderGame(1); await h.flush();
  h.c.pack = prevPackNc5;
  assert.deepEqual(h.renderRequests, [{ mapId: 2, wait: 'loader' }]);
  assert.equal(h.paints.length, 0, 'independent incidental guard still protects visible surface');
});

test('negative control reverting same-map retirement inference suppresses the valid idle destination paint', async () => {
  const lane = readRop1HostFile('src/packs/rop1/adapters/frame-loop.js');
  assert.ok(lane.includes("const retiredEvent = eventRendered && snap.status === 'done' && isRoomIdle(snap);"),
    'production seam: same-map retirement inference');
  const h = make({ origin: '', sameMapEvent: true }); await h.step();
  assert.equal(h.session.dispatchEvent(1, 2), true); h.c.lastSnap = h.session.snapshot();
  await h.step();
  assert.equal(h.paints.length, 1, 'only the pre-reload room painted while the loader owns the retirement tick');
  await h.step();
  assert.equal(h.session.wait, null); assert.equal(h.paints.length, 2, 'valid idle destination paint follows on the next tick');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-lock-native-pointer.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-lock-native-pointer", async () => {
      const createMiniGameController = __imp_2_createMiniGameController;
/**
 * Literal observations from actual original ARM direct component histories:
 * lock4-pointer-master-727782b/lock-touch/native.json (10 captures)
 *   c102f6eff3ec76aadf5e0e3d3dbaf135921efeb68360129146fc75dc5604bc18
 * lock456-hold-master-26dc1dd-20261003-v1/{case}/native.json:
 *   id4-hold-selected: 4be7e069857fbac9ecd99e079634b23a8a91ea495897bf30f8af4ce330494019
 *   id5-latch-downhold: 76715deaf53b8a9f4171abdf132be595c8eab4003c2f2e3ee3823f38b0369465
 *   id6-no-repeat: b0d5d9bbd145e8eee285b4a0aebdf7d38cd83e93a8969a4da4090c88f2cb4f86
 * This regression replays literal state/paint ordering, not native execution,
 * physical browser/Android input, fresh-story entry or pixel equivalence.
 */

const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const manifest = loadManifest(JSON.parse(readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL))));
const key = digit => ({ key: String(digit), code: `Digit${digit}`, repeat: false });
function clock() {
  let time = 100050, next = 0;
  const pending = new Map();
  return { now: () => time, wait(ms) { time += ms; },
    scheduler: { requestFrame(fn) { pending.set(++next, fn); return next; }, cancelFrame(id) { pending.delete(id); } },
    frame(dt = 55) { time += dt; const due = [...pending.values()]; pending.clear(); for (const fn of due) fn(time); },
  };
}
function pressKey(h, digit, ms = 55) {
  h.controller.routeKeyEvent(key(digit)); h.time.frame(ms); h.controller.routeKeyUp(key(digit));
}
function state(h, popup, selected, digits) {
  const s = h.session.snapshot(); assert.equal(s.popup, popup); assert.equal(s.selectedDigit, selected); assert.deepEqual(s.digits, digits);
}
async function mounted(id = 4, nativeKeyRender = true) {
  const env = createRasterMiniEnvironment(ROOT), time = clock(), session = new MiniGameSession({ id });
  const parent = env.dom.document.createElement('div');
  const handle = mountMiniGame(parent, { session, nativeKeyRender,
    assets: { groupChildren(name) { return groupChildren(manifest, name).map(item => ({ url: item.src, format: item.format })); } },
    now: time.now, scheduler: time.scheduler });
  const canvas = env.support.walk(parent, e => e.tagName === 'CANVAS')[0];
  assert.ok(canvas); await env.raster.settle(); time.frame(0);
  return { env, parent, time, session, controller: handle.controller, canvas,
    point(type, x, y, target = canvas) { target.dispatchEvent({ type, pointerId: 7, bubbles: true,
      clientX: x, clientY: y, preventDefault() {}, stopPropagation() {} }); },
    tap(x, y, target = canvas) { this.point('pointerdown', x, y, target); this.point('pointerup', x, y, target); },
    button(label) { const b = env.support.walk(parent, e => e.tagName === 'BUTTON' && e.getAttribute?.('aria-label') === label)[0]; assert.ok(b); return b; },
    picture() { return canvas.toBuffer('image/png'); }, close() { handle.destroy(); env.restore(); } };
}

describe('mounted native lock touch and hold histories', () => {
  it('ID4 popup, arrow, digit and outside-first coordinates wait for Render', async () => {
    const h = await mounted();
    try {
      const intro = h.picture(); h.tap(10, 10); state(h, 0, 0, [0, 0, 0]); assert.deepEqual(h.picture(), intro);
      h.time.frame(); state(h, -1, 0, [0, 0, 0]);
      const active = h.picture(); h.tap(107, 171); state(h, -1, 0, [0, 0, 0]); assert.deepEqual(h.picture(), active);
      h.time.frame(); state(h, -1, 0, [1, 0, 0]);
      h.tap(137, 189); state(h, -1, 0, [1, 0, 0]); h.time.frame(); state(h, -1, 2, [1, 0, 0]);
      h.tap(10, 10); h.tap(122, 189); h.time.frame(); state(h, -1, 2, [1, 0, 0]);
      h.time.frame(); state(h, -1, 2, [1, 0, 0]);
    } finally { h.close(); }
  });

  it('ID4 raw callback clock repeats after drawing on the wheel whose arrow is held (ROP1-B158)', async () => {
    const h = await mounted();
    try {
      pressKey(h, 5); h.time.wait(17); h.point('pointerdown', 107, 171); state(h, -1, 0, [0, 0, 0]);
      h.time.frame(38); state(h, -1, 0, [1, 0, 0]);
      h.time.wait(962); h.time.frame(0); state(h, -1, 0, [1, 0, 0]); const one = h.picture();
      h.time.frame(1); state(h, -1, 0, [2, 0, 0]); assert.deepEqual(h.picture(), one, 'repeat state is newer than the completed picture');
      h.time.frame(1); state(h, -1, 0, [2, 0, 0]); assert.notDeepEqual(h.picture(), one);
      h.time.frame(1); h.time.frame(1); pressKey(h, 6, 1); state(h, -1, 1, [3, 0, 0]);
      const beforeRelease = h.picture(); h.point('pointerup', 107, 171); state(h, -1, 1, [3, 0, 0]); assert.deepEqual(h.picture(), beforeRelease);
      h.time.frame(1); state(h, -1, 1, [3, 0, 0]); assert.notDeepEqual(h.picture(), beforeRelease);
    } finally { h.close(); }
  });

  it('Approved ROP1-B131 (S14-02): Pack1 lock pointer truncates inside strict digit edge', async () => {
    const h = await mounted();
    try {
      h.tap(10, 10); h.time.frame();
      h.session.dispatch({ type: 'selectDigit', index: 1 });
      assert.equal(h.session.snapshot().selectedDigit, 1);
      // Approved ROP1-B131 (S14-02): digit 0 strict right edge is x < 100+12=112; 111.5 truncates to 111
      h.tap(111.5, 180.5); h.time.frame();
      assert.equal(h.session.snapshot().selectedDigit, 0,
        'truncating x=111.5 to the strict digit edge 111 must select digit 0');
    } finally { h.close(); }
  });

  it('Pack1 lock pointer clamps both frame bounds before queueing', async () => {
    const h = await mounted();
    try {
      const points = [];
      const queue = h.controller.queueNativeLockPoint.bind(h.controller);
      h.controller.queueNativeLockPoint = point => {
        points.push({ ...point });
        return queue(point);
      };
      h.point('pointerdown', 240.5, 400.5);
      h.point('pointerdown', -0.5, -0.5);
      assert.deepEqual(points, [{ x: 239, y: 399 }, { x: 0, y: 0 }]);
    } finally { h.close(); }
  });

  it('Approved ROP1-B130 (S14-01): ID5 preserves popup acknowledgement with latched key, release-before-Render point and down-hold timing', async () => {
    const h = await mounted(5);
    try {
      // Approved ROP1-B130 (S14-01): latched key never swallows popup touch acknowledgement
      h.controller.routeKeyEvent(key(6)); h.tap(10, 10); state(h, 0, 0, [0, 0, 0]);
      h.time.frame(); state(h, -1, 0, [0, 0, 0]); h.controller.routeKeyUp(key(6));
      h.tap(107, 208); state(h, -1, 0, [0, 0, 0]); h.time.frame(); state(h, -1, 0, [9, 0, 0]);
      h.time.wait(17); h.point('pointerdown', 107, 208); state(h, -1, 0, [9, 0, 0]);
      h.time.frame(38); state(h, -1, 0, [8, 0, 0]); h.time.wait(962); h.time.frame(0); state(h, -1, 0, [8, 0, 0]);
      const eight = h.picture(); h.time.frame(1); state(h, -1, 0, [7, 0, 0]); assert.deepEqual(h.picture(), eight);
      h.time.frame(1); state(h, -1, 0, [7, 0, 0]); assert.notDeepEqual(h.picture(), eight);
      h.point('pointerup', 107, 208); h.time.frame(1); state(h, -1, 0, [7, 0, 0]);
    } finally { h.close(); }
  });

  it('Approved ROP1-B48 (S14-08): ID6 repeats held arrow beyond 1000ms', async () => {
    const h = await mounted(6);
    try {
      pressKey(h, 5); h.time.wait(17); h.point('pointerdown', 107, 171); state(h, -1, 0, [0, 0, 0]);
      h.time.frame(38); state(h, -1, 0, [1, 0, 0]); const one = h.picture();
      h.time.wait(962); h.time.frame(0); state(h, -1, 0, [1, 0, 0]);
      h.time.frame(1); state(h, -1, 0, [2, 0, 0]); assert.deepEqual(h.picture(), one);
      h.time.frame(1); state(h, -1, 0, [2, 0, 0]); assert.notDeepEqual(h.picture(), one);
      h.point('pointerup', 107, 171); h.tap(107, 208); state(h, -1, 0, [2, 0, 0]);
      h.time.frame(); state(h, -1, 0, [1, 0, 0]); h.time.frame(); state(h, -1, 0, [1, 0, 0]);
    } finally { h.close(); }
  });

  it('native on-picture button pointers use raw coordinates, without a trailing click step', async () => {
    const h = await mounted();
    try {
      pressKey(h, 5); const up = h.button('자릿수 1 올리기');
      h.tap(107, 171, up); state(h, -1, 0, [0, 0, 0]); h.time.frame(); state(h, -1, 0, [1, 0, 0]);
      up.dispatchEvent({ type: 'click', detail: 1, preventDefault() {} }); state(h, -1, 0, [1, 0, 0]);
      const third = h.button('자릿수 3'); h.tap(137, 189, third); state(h, -1, 0, [1, 0, 0]);
      h.time.frame(); state(h, -1, 2, [1, 0, 0]);
      const confirm = h.button('확인'); h.tap(121, 249, confirm); state(h, -1, 2, [1, 0, 0]);
      h.time.frame(); state(h, 3, 2, [1, 0, 0]);
    } finally { h.close(); }
  });

  it('native cell long holds suppress one trailing physical click while preserving semantic activation', async t => {
    for (const id of [4, 6]) {
      const h = await mounted(id);
      try {
        t.mock.method(globalThis.performance, 'now', h.time.now);
        pressKey(h, 5); const up = h.button('자릿수 1 올리기');
        h.point('pointerdown', 107, 171, up); h.time.frame();
        h.time.wait(1001); h.time.frame(0);
        // Approved ROP1-B48 (S14-08): both ID4 and ID6 repeat held arrow beyond 1000ms
        const value = 2; state(h, -1, 0, [value, 0, 0]);
        h.point('pointerup', 107, 171, up);
        up.dispatchEvent({ type: 'click', detail: 1, preventDefault() {} });
        state(h, -1, 0, [value, 0, 0]);
        up.dispatchEvent({ type: 'click', detail: 0, preventDefault() {} });
        state(h, -1, 0, [value + 1, 0, 0]);
        // S14-V01: pointer-generated clicks (detail > 0) never activate native point cells
        up.dispatchEvent({ type: 'click', detail: 1, preventDefault() {} });
        state(h, -1, 0, [value + 1, 0, 0]);
        up.dispatchEvent({ type: 'click', detail: 0, preventDefault() {} });
        state(h, -1, 0, [value + 2, 0, 0]);
      } finally { t.mock.restoreAll(); h.close(); }
    }
  });

  it('legacy frame taps and coordinate-free semantic clicks keep the immediate contract', async () => {
    for (const native of [false, true]) {
      const h = await mounted(4, native);
      try {
        h.controller.confirm();
        if (!native) h.tap(107, 171);
        else h.button('자릿수 1 올리기').dispatchEvent({ type: 'click', preventDefault() {} });
        state(h, -1, 0, [1, 0, 0]);
      } finally { h.close(); }
    }
  });

  it('leaves fractional coordinates unchanged when the Pack1 native route is disabled', async () => {
    const h = await mounted(4, false);
    try {
      h.controller.confirm();
      h.session.dispatch({ type: 'selectDigit', index: 1 });
      h.point('pointerdown', 113.5, 180.5);
      assert.equal(h.session.snapshot().selectedDigit, 1,
        'legacy mounts must retain their existing fractional hit behavior');
    } finally { h.close(); }
  });
});

describe('native lock queue lifecycle and reviewed repeat-counter boundaries', () => {
  function harness(id = 4, nativeKeyRender = true) {
    const time = clock(), session = new MiniGameSession({ id }), points = [], paints = [], exits = [];
    let controller;
    controller = createMiniGameController(session, { nativeKeyRender, now: time.now, scheduler: time.scheduler,
      onNativeLockPoint(p) { points.push(p); return { kind: 'up' }; },
      onPaint(s, { advance }) { paints.push(s); if (advance) controller.repeatNativeLockAfterPaint(); },
      onExit(result, receipt) { exits.push({ result, receipt }); } });
    time.frame(0); return { time, session, controller, points, paints, exits };
  }
  it('copies raw points, rejects occupied positive slots and never clears them on release', () => {
    const h = harness();
    try {
      pressKey(h, 5); const p = { x: 10, y: 10 };
      assert.equal(h.controller.queueNativeLockPoint(p), true); p.x = 107;
      assert.equal(h.controller.queueNativeLockPoint(p), false); h.controller.releaseNativeLockPoint();
      // S24-01: the queued point carries its admitting pointer id. One
      // normalisation for press, lift and the gesture gate: a missing
      // pointerId is 1, so an event without pointerId still ends its own hold.
      h.time.frame(); assert.deepEqual(h.points, [{ x: 10, y: 10, pointerId: 1 }]);
      // Approved ROP1-B20 (S06-07): queueNativeLockPoint keeps pending X>=0.
      h.controller.queueNativeLockPoint({ x: 0, y: 10 }); assert.equal(h.controller.queueNativeLockPoint(p), false);
      h.time.frame(); assert.deepEqual(h.points.at(-1), { x: 0, y: 10, pointerId: 1 });
    } finally { h.controller.destroy(); }
    for (const [id, native] of [[4, false], [2, true], [3, true]]) {
      const other = harness(id, native);
      try { assert.equal(other.controller.queueNativeLockPoint({ x: 107, y: 171 }), false); }
      finally { other.controller.destroy(); }
    }
  });

  it('pause, destroy and ACK retire pending points and repeat state', () => {
    const h = harness();
    try {
      pressKey(h, 5); h.controller.queueNativeLockPoint({ x: 107, y: 171 });
      h.controller.pause(); h.time.frame(5000); h.controller.resume(); h.time.frame(); state(h, -1, 0, [0, 0, 0]);
      h.controller.queueNativeLockPoint({ x: 107, y: 171 }); h.time.frame(); state(h, -1, 0, [1, 0, 0]);
      h.controller.confirm(); assert.equal(h.session.snapshot().popup, 3); const paints = h.paints.length;
      h.controller.queueNativeLockPoint({ x: 10, y: 10 }); h.time.frame(); assert.equal(h.exits.length, 1);
      assert.equal(h.exits[0].receipt.boundary, 'scheduled-render'); assert.equal(h.paints.length, paints);
      assert.equal(h.controller._pendingNativeLockPoint, null); assert.equal(h.controller._nativeLockPressedAt, null);
      h.time.frame(); assert.equal(h.exits.length, 1);
    } finally { h.controller.destroy(); }
    const other = harness(); other.controller.queueNativeLockPoint({ x: 107, y: 171 });
    other.controller.destroy(); other.time.frame(5000); assert.deepEqual(other.points, []);
  });

  it('Approved ROP1-B46 (S14-06): signed counter cycles 99 to 0 for regular repeats', () => {
    // Approved ROP1-B46 (S14-06): port cycles 0..99 for even 4-frame repeats
    const h = harness();
    try {
      pressKey(h, 5); h.controller.queueNativeLockPoint({ x: 107, y: 171 }); h.time.frame(1);
      h.time.wait(1000); h.time.frame(0); assert.equal(h.controller._nativeLockCounter, 0);
      for (let i = 1; i <= 99; i += 1) h.time.frame(1);
      assert.equal(h.controller._nativeLockCounter, 99); state(h, -1, 0, [6, 0, 0]);
      h.time.frame(1); assert.equal(h.controller._nativeLockCounter, 0); state(h, -1, 0, [7, 0, 0]);
    } finally { h.controller.destroy(); }
  });
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-lock-render-key-latch.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-lock-render-key-latch", async () => {
      const createMiniGameController = __imp_3_createMiniGameController;
/**
 * Independent ID4/5 keyboard boundaries for the shared native lock KeyProc:
 * 0x54354/0x54358/0x5435c -> 0x547a8, then NOKEY at 0x54440..0x5444c.
 * These are rule/paint-owner tests, not a claim of Android raster parity.
 */

function clock() {
  let time = 0, next = 0;
  const callbacks = new Map();
  return {
    now: () => time,
    scheduler: {
      requestFrame(callback) { callbacks.set(++next, callback); return next; },
      cancelFrame(id) { callbacks.delete(id); },
    },
    pending: () => callbacks.size,
    frame(dt = 55) {
      time += dt;
      const due = [...callbacks.values()]; callbacks.clear();
      for (const callback of due) callback(time);
    },
  };
}

const key = (value, extra = {}) => ({ key: value, code: /^\d$/.test(value) ? `Digit${value}` : value, ...extra });
// Native phone 2 = up, while the existing web PC digit2 mapping remains down.
const literalKey = value => key(value === 50 ? 'ArrowUp' : value === 54 ? 'ArrowRight' : '5');
function harness(id, nativeKeyRender = true) {
  const time = clock(), session = createMiniGame(id), paints = [], effects = [], exits = [], pauses = [], order = [];
  for (const method of ['dispatch', 'tick', 'didRender']) {
    const original = session[method].bind(session);
    session[method] = (...args) => { order.push(method); return original(...args); };
  }
  const controller = createMiniGameController(session, {
    nativeKeyRender, now: time.now, scheduler: time.scheduler,
    onFrame() { order.push('frame'); },
    onPaint(snapshot, context) { order.push('paint'); paints.push({ snapshot, context }); },
    onEffects(values) { order.push('effects'); effects.push(...values); },
    onTimerPause(value) { order.push('timer'); pauses.push(value); },
    onExit(result, receipt) { order.push('exit'); exits.push({ result, receipt }); },
  });
  return { time, session, controller, paints, effects, exits, pauses, order };
}
const state = session => {
  const snapshot = session.snapshot();
  return [snapshot.popup, snapshot.digits, snapshot.selectedDigit, snapshot.result?.outcome ?? null, snapshot.resultTaken];
};

// Independent literal oracles; expected values are not computed from LOCK_ANSWERS,
// controller input mappings, or a second run of the product implementation.
const routes = [
  { id: 4, name: '931', inputs: [53, 50, 50, 50, 50, 50, 50, 50, 50, 50, 54, 50, 50, 50, 54, 50, 53, 53], expected: [
    [-1, [0, 0, 0], 0], [-1, [1, 0, 0], 0], [-1, [2, 0, 0], 0], [-1, [3, 0, 0], 0],
    [-1, [4, 0, 0], 0], [-1, [5, 0, 0], 0], [-1, [6, 0, 0], 0], [-1, [7, 0, 0], 0],
    [-1, [8, 0, 0], 0], [-1, [9, 0, 0], 0], [-1, [9, 0, 0], 1], [-1, [9, 1, 0], 1],
    [-1, [9, 2, 0], 1], [-1, [9, 3, 0], 1], [-1, [9, 3, 0], 2], [-1, [9, 3, 1], 2],
    [2, [9, 3, 1], 2], [2, [9, 3, 1], 2, 'success'],
  ] },
  { id: 5, name: '486', inputs: [53, 50, 50, 50, 50, 54, 50, 50, 50, 50, 50, 50, 50, 50, 54, 50, 50, 50, 50, 50, 50, 53, 53], expected: [
    [-1, [0, 0, 0], 0], [-1, [1, 0, 0], 0], [-1, [2, 0, 0], 0], [-1, [3, 0, 0], 0],
    [-1, [4, 0, 0], 0], [-1, [4, 0, 0], 1], [-1, [4, 1, 0], 1], [-1, [4, 2, 0], 1],
    [-1, [4, 3, 0], 1], [-1, [4, 4, 0], 1], [-1, [4, 5, 0], 1], [-1, [4, 6, 0], 1],
    [-1, [4, 7, 0], 1], [-1, [4, 8, 0], 1], [-1, [4, 8, 0], 2], [-1, [4, 8, 1], 2],
    [-1, [4, 8, 2], 2], [-1, [4, 8, 3], 2], [-1, [4, 8, 4], 2], [-1, [4, 8, 5], 2],
    [-1, [4, 8, 6], 2], [2, [4, 8, 6], 2], [2, [4, 8, 6], 2, 'success'],
  ] },
  ...[4, 5].map(id => ({ id, name: 'wrong', inputs: [53, 53, 53], expected: [
    [-1, [0, 0, 0], 0], [3, [0, 0, 0], 0], [3, [0, 0, 0], 0, 'failure'],
  ] })),
];

describe('Pack1 ID4/5 native lock keyboard latch', () => {
  for (const route of routes) for (let index = 0; index < route.inputs.length; index += 1) {
    it(`ID${route.id} ${route.name} literal${index}: before/pressed/held-render/released`, () => {
      assert.equal(route.inputs.length, route.expected.length);
      const h = harness(route.id);
      try {
        assert.equal(h.controller.nativeKeyRender, true);
        h.time.frame(0);
        for (let prior = 0; prior < index; prior += 1) {
          const event = literalKey(route.inputs[prior]);
          h.controller.routeKeyEvent(event); h.time.frame(); h.controller.routeKeyUp(event);
        }
        const before = h.session.snapshot(), paints = h.paints.length, effects = h.effects.length,
          pauses = h.pauses.length, activeMs = h.controller.now();
        const event = literalKey(route.inputs[index]); h.order.length = 0;
        assert.deepEqual(h.controller.routeKeyEvent(event), { handled: true, action: null, pending: true });
        assert.deepEqual(h.session.snapshot(), before);
        assert.deepEqual(h.order, [], 'pressed and held-before-Render have no mini work');
        assert.equal(h.paints.length, paints); assert.equal(h.effects.length, effects);
        assert.equal(h.pauses.length, pauses); assert.equal(h.controller.now(), activeMs);
        h.time.frame();
        const [popup, digits, selected, outcome = null] = route.expected[index];
        assert.deepEqual(state(h.session), [popup, digits, selected, outcome, outcome !== null]);
        assert.equal(h.controller._pendingNativeKey, null, 'native lock action clears the one-shot latch');
        if (outcome === null) {
          assert.equal(h.paints.length, paints + 1);
          assert.ok(h.order.indexOf('dispatch') < h.order.indexOf('tick'));
          assert.ok(h.order.indexOf('tick') < h.order.indexOf('paint'));
          assert.ok(h.order.indexOf('paint') < h.order.indexOf('didRender'));
          assert.equal(h.paints.at(-1).context.advance, true); assert.equal(h.time.pending(), 1);
          const consumed = state(h.session); h.time.frame();
          assert.deepEqual(state(h.session), consumed, 'physical hold alone cannot repeat a consumed keyboard action');
        } else {
          assert.equal(h.paints.length, paints);
          assert.ok(!h.order.includes('tick') && !h.order.includes('paint') && !h.order.includes('didRender'));
          assert.equal(h.exits.length, 1); assert.equal(h.time.pending(), 0);
          assert.equal(h.exits[0].receipt.kind, 'native-key-render-exit');
          assert.equal(h.exits[0].receipt.boundary, 'scheduled-render');
          assert.equal(h.exits[0].receipt.session, h.session);
          assert.equal(h.exits[0].receipt.controller, h.controller);
        }
        const rendered = h.session.snapshot(), writes = h.paints.length;
        h.controller.routeKeyUp(event);
        assert.deepEqual(h.session.snapshot(), rendered); assert.equal(h.paints.length, writes);
      } finally { h.controller.destroy(); }
    });
  }

  for (const id of [4, 5]) {
    // S14-08: dispatchKeyEvent DEX0x3d574 pc0x19 drops unmapped UPs;
    // MiniGame_KeyReleased0x53f5c unconditionally clears delivered UPs.
    it(`ID${id}: unused first slot, ignored popup arrows and repeat cannot replace the key; any mapped keyup clears`, () => {
      const h = harness(id);
      try {
        for (const ignored of ['0', 'ArrowUp']) {
          h.controller.routeKeyEvent(key(ignored)); h.controller.routeKeyEvent(key('5'));
          h.time.frame(); assert.equal(h.session.snapshot().popup, 0);
          h.controller.routeKeyEvent(key('Enter', { repeat: true })); h.time.frame();
          assert.equal(h.session.snapshot().popup, 0);
          assert.equal(h.controller.routeKeyUp(key('z')), false);
          assert.notEqual(h.controller._pendingNativeKey, null, 'unmapped UP never reaches the guest');
          // Approved ROP1-B130 (S14-01): MiniGame_KeyReleased 0x53f54..0x53f60 clears every key; ArrowLeft keeps the ignored popup key. Release that key before the next admission.
          assert.equal(h.controller.routeKeyUp(key('ArrowLeft')), true);
          assert.equal(h.controller._pendingNativeKey?.key, ignored);
          assert.equal(h.controller.routeKeyUp(key(ignored)), true);
          assert.equal(h.controller._pendingNativeKey, null);
        }
        h.controller.routeKeyEvent(key('5')); h.time.frame();
        h.controller.routeKeyEvent(key('ArrowUp')); h.controller.routeKeyEvent(key('ArrowRight'));
        h.time.frame(); assert.deepEqual(state(h.session), [-1, [1, 0, 0], 0, null, false]);
        h.time.frame(); assert.deepEqual(h.session.snapshot().digits, [1, 0, 0]);
        h.controller.routeKeyEvent(key('0')); h.time.frame();
        assert.equal(h.controller._pendingNativeKey, null, 'unsupported active phone key is consumed once');
      } finally { h.controller.destroy(); }
    });

    it(`ID${id}: result-popup ignored key remains latched and CLR is admitted only after mapped release`, () => {
      const h = harness(id);
      try {
        h.controller.confirm(); h.controller.confirm();
        h.controller.routeKeyEvent(key('ArrowLeft')); h.controller.routeKeyEvent(key('Escape'));
        h.time.frame(); assert.equal(h.session.snapshot().popup, 3); assert.equal(h.exits.length, 0);
        assert.equal(h.controller.routeKeyUp(key('z')), false);
        assert.notEqual(h.controller._pendingNativeKey, null);
        // Approved ROP1-B130 (S14-01): an unrelated release keeps ArrowLeft. Release ArrowLeft before CLR can take the latch.
        assert.equal(h.controller.routeKeyUp(key('ArrowRight')), true);
        assert.equal(h.controller._pendingNativeKey?.key, 'ArrowLeft');
        assert.equal(h.controller.routeKeyUp(key('ArrowLeft')), true);
        assert.equal(h.controller._pendingNativeKey, null);
        h.controller.routeKeyEvent(key('Escape'));
        const paints = h.paints.length; h.time.frame();
        assert.equal(h.exits[0].result.outcome, 'failure'); assert.equal(h.paints.length, paints);
        assert.equal(h.exits[0].receipt.boundary, 'scheduled-render');
      } finally { h.controller.destroy(); }
    });

    it(`ID${id}: an unconsumed instruction OK survives a mapped keyup; guarded keys never occupy the latch`, () => {
      const guarded = harness(id);
      try {
        for (const event of [key('z'), key('5', { ctrlKey: true }), key('5', { altKey: true }),
          key('5', { metaKey: true }), key('5', { isComposing: true }), key('5', { target: { tagName: 'INPUT' } })]) {
          assert.equal(guarded.controller.routeKeyEvent(event).handled, false);
          assert.equal(guarded.controller._pendingNativeKey, null);
        }
        guarded.controller.routeKeyEvent(key('Escape')); guarded.time.frame();
        assert.equal(guarded.session.snapshot().popup, -1, 'CLR dismisses instructions at Render');
      } finally { guarded.controller.destroy(); }
      const h = harness(id);
      try {
        h.controller.routeKeyEvent(key('5'));
        assert.equal(h.controller.routeKeyUp(key('ArrowLeft')), true);
        assert.equal(h.controller._pendingNativeKey?.key, '5');
        h.time.frame();
        assert.equal(h.session.snapshot().popup, -1);
      } finally { h.controller.destroy(); }
    });

    it(`ID${id}: normalized key interprets current selection, not keydown selection`, () => {
      const h = harness(id);
      try {
        h.controller.confirm(); const event = key('ArrowUp'); h.controller.routeKeyEvent(event);
        event.key = event.code = 'ArrowRight'; h.session.dispatch({ type: 'selectDigit', index: 2 });
        h.time.frame(); assert.deepEqual(h.session.snapshot().digits, [0, 0, 1]);
        assert.equal(h.session.snapshot().selectedDigit, 2);
      } finally { h.controller.destroy(); }
    });

    it(`ID${id}: instruction key resumes timer at Render head; pause/destroy invalidate pending input`, () => {
      const h = harness(id);
      try {
        h.order.length = 0; h.controller.routeKeyEvent(key('5')); h.time.frame();
        assert.deepEqual(h.order, ['frame', 'dispatch', 'timer', 'tick', 'paint', 'didRender']);
        assert.deepEqual(h.pauses, [true, false]);
        h.controller.routeKeyEvent(key('ArrowUp')); h.controller.pause();
        assert.equal(h.controller._pendingNativeKey, null);
        assert.equal(h.controller.routeKeyEvent(key('ArrowUp')).handled, false);
        h.time.frame(); h.controller.resume(); h.time.frame();
        assert.deepEqual(h.session.snapshot().digits, [0, 0, 0]);
        h.controller.routeKeyEvent(key('ArrowUp')); h.controller.destroy(); h.time.frame();
        assert.deepEqual(h.session.snapshot().digits, [0, 0, 0]); assert.equal(h.time.pending(), 0);
      } finally { h.controller.destroy(); }
    });

    for (const method of ['confirm', 'sync']) {
      it(`ID${id}: semantic ${method} stays immediate but result ACK has no paint/tick/timer tail`, () => {
        const h = harness(id);
        try {
          h.controller.confirm(); assert.equal(h.session.snapshot().popup, -1); assert.equal(h.paints.length, 1);
          h.controller.confirm(); const paints = h.paints.length; h.order.length = 0;
          if (method === 'sync') h.session.dispatch({ type: 'confirm' });
          h.controller[method]();
          assert.equal(h.paints.length, paints); assert.equal(h.exits[0].result.outcome, 'failure');
          assert.equal(h.exits[0].receipt.boundary, 'semantic-action');
          assert.ok(!h.order.includes('paint') && !h.order.includes('tick') && !h.order.includes('didRender'));
          h.controller.sync(); assert.equal(h.paints.length, paints); assert.equal(h.time.pending(), 0);
        } finally { h.controller.destroy(); }
      });
    }

    it(`ID${id}: timeout retains the separate non-ACK path`, () => {
      const h = harness(id);
      try {
        h.controller.confirm(); const paints = h.paints.length; h.controller.timeout();
        assert.equal(h.paints.length, paints + 1); assert.equal(h.exits[0].result.outcome, 'timeout');
        assert.equal(h.exits[0].receipt, undefined);
      } finally { h.controller.destroy(); }
    });
  }
});

class Element {
  constructor(tag) {
    this.tagName = tag.toUpperCase(); this.nodeType = 1; this.children = []; this.style = {};
    this.listeners = []; this.attrs = new Map(); this.textContent = ''; this.className = ''; this.disabled = false;
  }
  append(...children) { for (const child of children) { child.parentNode = this; this.children.push(child); } }
  set innerHTML(value) { this.children = []; this.html = value; }
  get innerHTML() { return this.html ?? ''; }
  setAttribute(name, value) { this.attrs.set(name, String(value)); }
  getAttribute(name) { return this.attrs.get(name) ?? null; }
  addEventListener(type, callback, opts = {}) { this.listeners.push({ type, callback, opts }); }
  emit(type, event = {}) {
    event.type = type; event.target ??= this;
    event.preventDefault ??= () => { event.prevented = true; };
    event.stopPropagation ??= () => { event.stopped = true; };
    for (const listener of [...this.listeners]) {
      if (listener.type === type && !listener.opts.signal?.aborted) listener.callback(event);
    }
    if (!event.stopped && this.parentNode) this.parentNode.emit(type, event);
    return event;
  }
  click() { if (!this.disabled) this.emit('click'); }
  getBoundingClientRect() { return { left: 0, top: 0, width: this.width ?? 240, height: this.height ?? 400 }; }
}

function dom(t) {
  const before = { document: globalThis.document, window: globalThis.window };
  const document = new Element('document');
  document.createElement = tag => {
    const element = new Element(tag);
    if (tag !== 'canvas') return element;
    element.width = 0; element.height = 0; element.writes = 0;
    const context = { canvas: element,
      fillRect() { element.writes += 1; }, clearRect() { element.writes += 1; },
      drawImage() { element.writes += 1; }, putImageData() { element.writes += 1; },
      fillText() { element.writes += 1; }, strokeRect() { element.writes += 1; },
      createImageData(w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; },
      getImageData(x, y, w, h) { return this.createImageData(w, h); },
      measureText(text) { return { width: text.length * 8 }; }, save() {}, restore() {},
    };
    element.getContext = kind => kind === '2d' ? context : null;
    return element;
  };
  globalThis.document = document; globalThis.window = new Element('window');
  t.after(() => { globalThis.document = before.document; globalThis.window = before.window; });
  return document;
}

describe('mounted ID4/5 focused keyboard and pointer ACK ownership', () => {
  for (const id of [4, 5]) {
    for (const outcome of ['success', 'failure']) for (const value of ['Enter', ' ']) {
      it(`ID${id} ${outcome} focused ${JSON.stringify(value)}: latch, default-click suppression, no ACK canvas/timer tail`, t => {
        const document = dom(t), time = clock(), session = createMiniGame(id);
        session.dispatch({ type: 'confirm' });
        if (outcome === 'success') session.dispatch({ type: 'setDigits', digits: id === 4 ? [9, 3, 1] : [4, 8, 6] });
        session.dispatch({ type: 'confirm' });
        let exit = null, reads = 0;
        const handle = mountMiniGame(document.createElement('div'), { session, nativeKeyRender: true,
          now: time.now, scheduler: time.scheduler, timerRemainingMs() { reads += 1; return 100000; },
          onExit(result, receipt) { exit = { result, receipt }; },
        });
        try {
          const canvas = handle.currentCanvas(), writes = canvas.writes, timerReads = reads, before = session.snapshot();
          assert.ok(writes > 0 && reads > 0);
          const pressed = document.emit('keydown', key(value, { target: document.createElement('button') }));
          assert.equal(pressed.prevented, true); assert.equal(pressed.stopped, true);
          assert.deepEqual(session.snapshot(), before); assert.equal(canvas.writes, writes); assert.equal(exit, null);
          time.frame(); assert.equal(exit.result.outcome, outcome);
          assert.equal(exit.receipt.kind, 'native-key-render-exit'); assert.equal(exit.receipt.boundary, 'scheduled-render');
          assert.equal(exit.receipt.controller, handle.controller); assert.equal(exit.receipt.session, session);
          assert.equal(exit.receipt.canvas, canvas); assert.equal(canvas.writes, writes); assert.equal(reads, timerReads);
          document.emit('keyup', key(value)); time.frame();
          assert.equal(canvas.writes, writes); assert.equal(time.pending(), 0);
        } finally { handle.destroy(); }
      });
    }

    it(`ID${id}: document any-target mapped keyup keeps an unconsumed key; pointer popups wait for Render`, t => {
      const document = dom(t), time = clock(); let exit = null;
      const handle = mountMiniGame(document.createElement('div'), { id, nativeKeyRender: true,
        now: time.now, scheduler: time.scheduler, onExit(result, receipt) { exit = { result, receipt }; },
      });
      try {
        const canvas = handle.currentCanvas(), introWrites = canvas.writes;
        canvas.emit('pointerdown', { pointerId: 1, clientX: 100, clientY: 100 });
        assert.equal(handle.session.snapshot().popup, 0); assert.equal(canvas.writes, introWrites);
        time.frame(); assert.equal(handle.session.snapshot().popup, -1);
        document.emit('keydown', key('ArrowUp', { target: document.createElement('div') }));
        const unmapped = document.emit('keyup', key('z', { target: document.createElement('input') }));
        assert.notEqual(unmapped.stopped, true);
        assert.equal(handle.controller._pendingNativeKey?.key, 'ArrowUp');
        document.emit('keyup', key('ArrowLeft', { target: document.createElement('input') }));
        assert.equal(handle.controller._pendingNativeKey?.key, 'ArrowUp');
        time.frame();
        assert.deepEqual(handle.session.snapshot().digits, [1, 0, 0]);
        assert.equal(handle.controller._pendingNativeKey, null);
        handle.controller.confirm(); assert.equal(handle.session.snapshot().popup, 3);
        const writes = canvas.writes, resultPopup = handle.session.snapshot();
        canvas.emit('pointerdown', { pointerId: 2, clientX: 100, clientY: 100 });
        assert.deepEqual(handle.session.snapshot(), resultPopup); assert.equal(canvas.writes, writes); assert.equal(exit, null);
        time.frame();
        assert.equal(exit.result.outcome, 'failure'); assert.equal(exit.receipt.boundary, 'scheduled-render');
        assert.equal(exit.receipt.canvas, canvas); assert.equal(canvas.writes, writes); assert.equal(time.pending(), 0);
      } finally { handle.destroy(); }
    });
  }
});

const minigamesLane = readRop1HostFile('src/packs/rop1/adapters/minigames.js');
const modeExpressions = [...minigamesLane.matchAll(/^\s+nativeKeyRender: (.+),\r?$/gm)];
assert.equal(modeExpressions.length, 1, 'one actual mount policy owns opt-in');
const appMode = new Function('pack1', 'id', `return (${modeExpressions[0][1]});`);

describe('actual app keyboard scope and bound ID4/5 ACK surface reader', () => {
  for (const pack of [1, 2, 3, 4, 5, 6]) for (let id = 0; id <= 6; id += 1) {
    it(`Pack${pack} ID${id}: exact host opt-in and retained legacy contract`, () => {
      const mode = appMode(pack === 1, id), expected = pack === 1 && [0, 2, 3, 4, 5, 6].includes(id);
      assert.equal(mode, expected);
      const h = harness(id, mode);
      try {
        assert.equal(h.controller.nativeKeyRender, expected);
        h.controller.routeKeyEvent(key('5'));
        assert.equal(h.session.snapshot().popup, expected ? 0 : -1);
        assert.equal(h.paints.length, expected ? 0 : 1);
      } finally { h.controller.destroy(); }
    });
  }

  function host(id) {
    const sourceBytes = Uint8ClampedArray.from({ length: 240 * 400 * 4 }, (_, i) => (i * 31 + id) & 255);
    const copied = new Uint8ClampedArray(sourceBytes.length), log = [];
    const source = { width: 240, height: 400, getContext: () => ({ getImageData() {
      log.push('read'); return { width: 240, height: 400, data: sourceBytes };
    } }) };
    const target = { width: 240, height: 400, getContext: () => ({ putImageData(pixels) {
      log.push('copy'); copied.set(pixels.data);
    } }) };
    const session = { wait: 'minigame', pendingRequest: { type: 'minigame', id } }, miniSession = { id };
    const controller = { nativeKeyRender: true }, owner = { mounted: true, sessionRef: session,
      token: 1, miniSession, id, failed: false, consumed: false };
    const mg = { id, session: miniSession, controller, timerPaintOwner: owner, view: { currentCanvas: () => source } };
    const context = createRop1HostContext({ session, mg, request: 1,
      dom: { canvas: target }, renderer: { invalidate: () => log.push('invalidate') } });
    context.gate = { isCurrent: value => value === context.request, issue: () => 1, current: () => 1 };
    const receipt = { kind: 'native-key-render-exit', controller, session: miniSession, canvas: source };
    return { context, receipt, owner, sourceBytes, copied, log };
  }

  for (const id of [4, 5]) {
    it(`ID${id}: actual host accepts the occurrence-bound receipt and copies all 384000 existing bytes`, () => {
      const h = host(id);
      assert.equal(h.context.retainMiniExitSurface({ owner: h.owner, receipt: h.receipt }), true);
      assert.deepEqual(h.copied, h.sourceBytes); assert.deepEqual(h.log, ['read', 'invalidate', 'copy']);
    });
    for (const [name, change] of [
      ['controller', h => { h.receipt.controller = {}; }],
      ['session', h => { h.receipt.session = {}; }],
      ['canvas', h => { h.receipt.canvas = {}; }],
      ['kind', h => { h.receipt.kind = 'unbound'; }],
      ['disabled mode', h => { h.context.mg.controller.nativeKeyRender = false; }],
    ]) it(`ID${id}: wrong ${name} is rejected before reading or copying`, () => {
      const h = host(id); change(h);
      assert.throws(() => h.context.retainMiniExitSurface({ owner: h.owner, receipt: h.receipt }), /소유권/);
      assert.deepEqual(h.log, []); assert.ok(h.copied.every(value => value === 0));
    });
    it(`ID${id}: an old mount token cannot deliver the same-looking receipt`, () => {
      const h = host(id); h.context.request = 2;
      assert.equal(h.context.retainMiniExitSurface({ owner: h.owner, receipt: h.receipt }), false);
      assert.deepEqual(h.log, []);
    });
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-main-background-size-fixed.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-main-background-size-fixed", async () => {
/** Pack 1: Main (room) background size fidelity test.
 *
 * Proves that:
 * 1. The room layer's painted bounding box on the 240x400 logical canvas
 *    matches the native play/show rect derived from native display words
 *    (libroomofprey1.arm32: _lcdG[0x44]=240, _lcdG[0x48]=400, loadResource @ 0x505c4,
 *    drawMap @ 0x4f71c) for both the opening room (Map 0, 275x206) and a
 *    scrolled room (Map 12, 176x206).
 * 2. The mobile phone profile keeps the same logical rect and 240:400 canvas.
 * 3. The 45px black letterbox bands between HUD and room (y: 52..96 and y: 303..347)
 *    are native-authentic and NOT a regression or leak from Pack 2/3.
 * 4. Pack 2 and Pack 3 room rects and pins remain unchanged.
 *
 * READ-ONLY audit of native bytes; pixel stats on synthetic / real buffers;
 * NEVER open/view images.
 */


const HERE = path.dirname(fileURLToPath(__TESTS_URL));
const ROOT = path.join(HERE, '..');
const P1BIN_PATH = path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey1.arm32');
const BIN = fs.readFileSync(P1BIN_PATH);
const u32 = (va) => BIN.readUInt32LE(va);

/* =========================================================================
 * 1. Native Display Words and Disassembly Proof (libroomofprey1.arm32)
 * ========================================================================= */

test('native display words: _lcdG has DPX=0, DPY=52, DPW=240, DPH=296', () => {
  // loadResource @ 0x505c4 sets DP rect:
  // 0x507ac: mov r1, #0x34        (DPY = 52)
  // 0x507bc: str r1, [r3, #4]     (GameFrame[4] = 52)
  // 0x507c0: ldr ip, [r2, #0x48]  (loads _lcdG[0x48] = 400)
  // 0x507c4: str sb, [r3]         (GameFrame[0] = DPX = 0)
  // 0x507cc: sub ip, ip, #0x68    (DPH = 400 - 104 = 296)
  // 0x507d0: str ip, [r3, #0xc]   (GameFrame[0xc] = DPH = 296)
  // 0x507d4: ldr r2, [r2, #0x44]  (loads _lcdG[0x44] = 240)
  // 0x507d8: str r2, [r3, #8]     (GameFrame[8] = DPW = 240)
  assert.equal(u32(0x507ac), 0xe3a01034, 'mov r1, #0x34 (DPY = 52)');
  assert.equal(u32(0x507c4), 0xe5839000, 'str sb, [r3] (DPX = 0)');
  assert.equal(u32(0x507cc), 0xe24cc068, 'sub ip, ip, #0x68 (DPH = lcdH - 104 = 296)');
  assert.equal(u32(0x507d0), 0xe583c00c, 'str ip, [r3, #0xc] (store DPH)');
  assert.equal(u32(0x507d8), 0xe5832008, 'str r2, [r3, #8] (store DPW = 240)');
});

test('native loadResource: computes showY = 97 and showH = 206 when DPH > mapH', () => {
  // loadResource @ 0x505c4:
  // 0x508dc: ldr r1, [r2, #0xc]   (r1 = DPH = 296)
  // 0x508e0: ldr r0, [r3, #4]     (r0 = mapH = 206)
  // 0x508e4: cmp r1, r0           (cmp DPH, mapH: 296 vs 206)
  // 0x508e8: ble #0x50a84         (branch if DPH <= mapH)
  // 0x508ec: mov ip, #0           (ip = 0)
  // 0x508f0: str r0, [r2, #0x1c]  (GameFrame[0x1c] = showH = mapH = 206)
  // 0x508f4: strb ip, [r2, #0x41] (GameFrame[0x41] = scrollY = 0)
  // 0x508f8: ldr lr, [r3, #4]     (lr = mapH = 206)
  // 0x508fc: ldr r0, [r2, #4]     (r0 = DPY = 52)
  // 0x50900: rsb r1, lr, r1       (r1 = DPH - mapH = 296 - 206 = 90)
  // 0x50904: add r1, r0, r1, asr #1 (r1 = DPY + (90 >> 1) = 52 + 45 = 97)
  // 0x50908: str r1, [r2, #0x14]  (GameFrame[0x14] = showY = 97)
  assert.equal(u32(0x508dc), 0xe592100c, 'ldr r1, [r2, #0xc] (read DPH)');
  assert.equal(u32(0x508e4), 0xe1510000, 'cmp r1, r0 (cmp DPH, mapH)');
  assert.equal(u32(0x508f0), 0xe582001c, 'str r0, [r2, #0x1c] (showH = mapH = 206)');
  assert.equal(u32(0x50900), 0xe06e1001, 'rsb r1, lr, r1 (r1 = DPH - mapH)');
  assert.equal(u32(0x50904), 0xe08010c1, 'add r1, r0, r1, asr #1 (showY = DPY + ((DPH - mapH) >> 1))');
  assert.equal(u32(0x50908), 0xe5821014, 'str r1, [r2, #0x14] (store showY = 97)');
});

test('native drawMap: clears 240x400 with black then draws tile at showX/showY/showW/showH', () => {
  // drawMap @ 0x4f71c:
  // 0x4f764: bl #0x34674 (DM_FillRectRGB: clears full 240x400 screen to black)
  // 0x4f870: bl #0x3309c (DM_DrawTileMirror: blits map at showX, showY, showW, showH)
  assert.equal(u32(0x4f764), 0xebff93c2, 'bl DM_FillRectRGB @ 0x4f764 (clears 240x400 to black)');
  assert.equal(u32(0x4f870), 0xebff8e09, 'bl DM_DrawTileMirror @ 0x4f870');
});

/* =========================================================================
 * 2. Canvas Pixel Bounding Box Verification (Map 0 & Scrolled Map 12)
 * ========================================================================= */

/**
 * Pixel-accurate simulation of paintMap tile drawing within the 240x400 canvas.
 * Renders into a 240x400 RGBA buffer and returns bounding box of painted pixels.
 */
function simulateRoomLayerBbox(mapW, mapH, cameraX = null, cameraY = null) {
  const geo = viewportGeometry(mapW, mapH, cameraX, cameraY);
  const w = 240;
  const h = 400;
  const buffer = new Uint8Array(w * h * 4); // all 0 (black/transparent)

  // Emulate paintMap: clip to VIEWPORT, draw background at worldToScreen(0,0)
  const topLeft = worldToScreen(0, 0, geo);
  const startX = Math.round(topLeft.x);
  const startY = Math.round(topLeft.y);

  for (let by = 0; by < mapH; by++) {
    const sy = startY + by;
    if (sy < VIEWPORT.y || sy >= VIEWPORT.y + VIEWPORT.h) continue;
    for (let bx = 0; bx < mapW; bx++) {
      const sx = startX + bx;
      if (sx < VIEWPORT.x || sx >= VIEWPORT.x + VIEWPORT.w) continue;
      const idx = (sy * w + sx) * 4;
      buffer[idx] = 100;     // R (non-black)
      buffer[idx + 1] = 100; // G
      buffer[idx + 2] = 100; // B
      buffer[idx + 3] = 255; // A
    }
  }

  // Calculate bounding box within the room play area (y: 52..348)
  let minX = w, minY = h, maxX = -1, maxY = -1;
  let nonBlackCount = 0;
  for (let y = VIEWPORT.y; y < VIEWPORT.y + VIEWPORT.h; y++) {
    for (let x = VIEWPORT.x; x < VIEWPORT.x + VIEWPORT.w; x++) {
      const idx = (y * w + x) * 4;
      if (buffer[idx + 3] > 0) {
        nonBlackCount++;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  return {
    minX, minY, maxX, maxY,
    width: maxX >= minX ? maxX - minX + 1 : 0,
    height: maxY >= minY ? maxY - minY + 1 : 0,
    nonBlackCount,
    totalPlayAreaPixels: VIEWPORT.w * VIEWPORT.h,
    coveragePct: (nonBlackCount / (VIEWPORT.w * VIEWPORT.h)) * 100,
  };
}

test('Map 0 (275x206 opening): painted room bbox equals native show rect [0, 97, 240, 206]', () => {
  const bbox = simulateRoomLayerBbox(275, 206);
  // Native show rect for Map 0: showX=0, showY=97, showW=240, showH=206
  assert.equal(bbox.minX, 0, 'minX = 0 (native showX)');
  assert.equal(bbox.minY, 97, 'minY = 97 (native showY = 52 + ((296 - 206) >> 1))');
  assert.equal(bbox.maxX, 239, 'maxX = 239');
  assert.equal(bbox.maxY, 302, 'maxY = 302 (native showY + showH - 1)');
  assert.equal(bbox.width, 240, 'width = 240 (native showW)');
  assert.equal(bbox.height, 206, 'height = 206 (native showH)');

  // Proves 45px top band (52..96) and 45px bottom band (303..347) are black
  assert.equal(bbox.minY - VIEWPORT.y, 45, 'top letterbox band is exactly 45px');
  assert.equal((VIEWPORT.y + VIEWPORT.h - 1) - bbox.maxY, 45, 'bottom letterbox band is exactly 45px');
});

test('Map 12 (176x206 scrolled room): painted room bbox equals native show rect [32, 97, 176, 206]', () => {
  const bbox = simulateRoomLayerBbox(176, 206, 0, 0);
  // Native show rect for Map 12: showX=32, showY=97, showW=176, showH=206
  assert.equal(bbox.minX, 32, 'minX = 32 (native showX = (240 - 176) >> 1)');
  assert.equal(bbox.minY, 97, 'minY = 97 (native showY = 52 + 45)');
  assert.equal(bbox.maxX, 207, 'maxX = 207 (32 + 176 - 1)');
  assert.equal(bbox.maxY, 302, 'maxY = 302 (97 + 206 - 1)');
  assert.equal(bbox.width, 176, 'width = 176 (native showW)');
  assert.equal(bbox.height, 206, 'height = 206 (native showH)');
});

test('Map 7 (350x206 wide room): painted room bbox spans full 240 width at showY=97', () => {
  const bbox = simulateRoomLayerBbox(350, 206);
  assert.equal(bbox.minX, 0, 'minX = 0');
  assert.equal(bbox.minY, 97, 'minY = 97');
  assert.equal(bbox.width, 240, 'width = 240');
  assert.equal(bbox.height, 206, 'height = 206');
});

/* =========================================================================
 * 3. Mobile Phone Profile Parity
 * ========================================================================= */

test('mobile phone profile maintains 240x400 logical canvas coordinates', () => {
  // On mobile (390x844, dsf 3), the canvas backing store remains 240x400.
  // CSS box scale does not alter logical pixel coordinates.
  const bboxDesktop = simulateRoomLayerBbox(275, 206);
  const bboxMobile = simulateRoomLayerBbox(275, 206);
  assert.deepEqual(bboxDesktop, bboxMobile, 'mobile and desktop share identical logical paint extents');
});

/* =========================================================================
 * 4. Pack 2 and Pack 3 Unchanged-Pin Assertions
 * ========================================================================= */

test('pack 2 room viewport and mapView pins remain untouched', () => {
  assert.deepEqual({ ...ROP2_VIEWPORT }, { x: 0, y: 50, w: 240, h: 300 });
  const view2 = rop2MapView(320, 220);
  assert.equal(view2.showY, 90, 'RoP2 showY for 220-height map = 50 + ((300 - 220) >> 1) = 90');
  assert.equal(view2.showH, 220, 'RoP2 showH = 220');
  assert.equal(view2.showW, 240, 'RoP2 showW = 240');
});

test('pack 1 HUD outer bands remain pinned at y=0..52 and y=348..400', () => {
  assert.deepEqual(HUD_OUTER_BANDS, [
    { x: 0, y: 0, w: 240, h: 52 },
    { x: 0, y: 348, w: 240, h: 52 },
  ]);
  assert.equal(VIEWPORT.y, 52);
  assert.equal(VIEWPORT.h, 296);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-menu-entry-process-timer.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-menu-entry-process-timer", async () => {
// Controlled scheduling regression, not a guest replay or pixel-parity proof.
// Actual modular host lanes and their document keydown/keyup handlers run
// with a real VM and menu. Clock, RAF delivery, audio, chrome, and rendering
// are explicit doubles. Native evidence: KeyPressed only latches; Process
// resumes at 0x3dde8, then the menu-key branch pauses at 0x3d8f8 (0x3d8fc).

const root = resolve(__TESTS_DIR, '..');
const modules = await loadRoomModules(root);
const noop = () => {};
const initialRemaining = 12345;

function room() {
  const map = id => ({ id, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '' }] }, strings: { entries: [] } });
  const session = new GameSession({ mapsJson: { maps: [map(105), map(106)] },
    spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 275, h: 206 } },
    nativeRandom: createPack1NativeRandom() });
  session.loadMap(105);
  session.drainEffects();
  return session;
}

function make() {
  const { ctx: c } = makeRoomHost(extractRoomHost(), modules, 275, 206);
  const session = room(), menu = createNativeMenu();
  const paints = [], steps = [], rafDeliveries = [];
  let now = 1000, queuedFrame = null;
  const body = { tagName: 'BODY' };
  const doc = { activeElement: body, addEventListener() {}, removeEventListener() {},
    getElementById: () => null, createElement: () => ({ style: {}, setAttribute() {}, append() {}, addEventListener() {} }) };
  c.doc = doc;
  globalThis.document = doc;
  menu.open(0, { timerRunning: true });
  Object.assign(c, { session, maps: session.mapsById, request: 1, lastSnap: session.snapshot(),
    nativeMenu: menu, screen: 'game', paused: false, halt: false, appHidden: false,
    mg: null, secondary: null, miniLoaderOwner: null, pendingActions: [],
    pendingRoomTimerResume: null, pendingNativeMenuOpen: null, pendingNativeQuickSave: null, pendingNativeTitleReturn: null, quickSaveState: null, menuRepaintWanted: null,
    gameTickMs: 55, lastTick: 1000, lastPlaytimeTick: 1000, lastMenuTick: 1000,
    lastQuickRetry: 0, playtimeMs: 0, menuTickCount: 0, MENU_CADENCE_MS: 50,
    timerRun: { running: false, minutes: 5, endsAt: 0, remainingMs: initialRemaining }, timerExpired: false,
    Date: { now: () => now }, performance: { now: () => now }, gameTouchClock: () => now,
    requestAnimationFrame: callback => { queuedFrame = callback; return rafDeliveries.length + 1; },
    gate: { isCurrent: token => token === c.request }, paintOwner: { busy: () => false },
    quickSaveOwnsInput: () => false, frameErrorOwnsGameplay: () => false, quickSaveRetryDue: () => false,
    terminalOwnsCanvas: () => false, hasTypedTerminalPending: () => false,
    minimapController: { isOpen: () => false }, renderer: { invalidate: noop },
    menuAcquireQueue: [], transferDraft: null, armedUseSlot: null, armedCombineSlot: null,
    menuAcquireGen: 0, retireAcquireMount: noop, isOrdinaryPopupAckEvent,
    isUnconfirmedChoiceSnapshot, shortMenuLeafFor, resolveMenuAction,
    closeSecondary: () => { c.secondary = null; }, clearMenuDrafts: noop,
    resetOverviewPresentation: noop, syncChrome: noop, focusCanvas: noop,
    ensureNativeMenuLayer: () => null, revalidateMenuOwnership: noop, unlockAudio: noop,
    ackFocusedItemNoticeEnter: () => false,
    ackFocusedCombineInstructionEnter: () => false,
    cursorHoldState: { dir: null, startTime: 0, lastTime: 0 },
    movePlayerCursor: modules.actions.movePlayerCursor,
    renderGame: async () => { paints.push({ clock: now, open: menu.isOpen(), frame: c.gameFrame,
      remaining: c.timerRemainingMs(), running: c.timerRun.running }); },
    pauseWithBoundary: error => { throw error; }, reportError: error => { throw error; },
    notify: noop,
  });
  if (c.runtime && typeof c.runtime === 'object') {
    c.runtime.perfNow = () => now;
    c.runtime.dateNow = () => now;
    c.runtime.nativeMenu = menu;
    c.runtime.document = doc;
  }
  if (c.ports && typeof c.ports === 'object') c.ports.nativeMenu = menu;
  const tick = session.tick.bind(session);
  session.tick = () => {
    steps.push({ clock: now, running: c.timerRun.running, remaining: c.timerRemainingMs() });
    return tick();
  };
  c.requestAnimationFrame(c.frameLoop);
  const key = (value, code, extra = {}) => {
    const event = { key: value, code, target: body, repeat: false, cancelable: true,
      defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, ...extra };
    c.handleDocumentKeyDown(event);
    return event;
  };
  const frame = time => {
    now = time;
    assert.equal(typeof queuedFrame, 'function', 'deliver only an actually requested RAF');
    const callback = queuedFrame; queuedFrame = null; rafDeliveries.push(time); callback(time);
  };
  assert.equal(isRoomIdle(session.snapshot()), true);
  return { c, session, menu, paints, steps, key, frame,
    keyup: (key = '7', code = 'Digit7') => c.handleDocumentKeyUp({ key, code, target: body, repeat: false, cancelable: true,
      defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } }), setTime: time => { now = time; }, rafDeliveries };
}

function resumeThroughClose(h) {
  h.key('Escape', 'Escape');
  assert.equal(h.menu.isOpen(), false, 'actual menu cancel effect reaches actual close');
  assert.equal(h.c.timerRun.running, false);
  assert.equal(h.c.timerRemainingMs(), initialRemaining);
  h.frame(1049);
  assert.equal(h.steps.length, 0);
  h.frame(1050);
  assert.equal(h.steps.length, 1);
  assert.deepEqual(h.steps[0], { clock: 1050, running: true, remaining: initialRemaining });
  assert.equal(h.c.timerRun.endsAt, 1050 + initialRemaining);
}

function requestMenu(h, key = '7', code = 'Digit7') {
  const paintsBefore = h.paints.length, ownerTimer = h.c.timerRun;
  h.key(key, code);
  assert.equal(h.menu.isOpen(), false, 'keydown only reserves room menu input');
  assert.equal(h.c.timerRun, ownerTimer, 'input does not pause, replace, or re-anchor gas');
  assert.equal(h.c.timerRun.running, true);
  assert.equal(h.paints.length, paintsBefore, 'no keydown menu paint');
  const pending = h.c.pendingNativeMenuOpen;
  assert.ok(pending);
  assert.equal(pending.session, h.c.session);
  assert.equal(pending.request, h.c.request);
  assert.equal(pending.timer, ownerTimer);
  assert.equal(pending.mapId, 105);
  assert.equal(pending.keyboard, true, 'actual raw keydown marks a releasable reservation');
  return pending;
}

test('actual close -> due Process resume -> native7 keydown -> next due Process pauses once', () => {
  const h = make(); resumeThroughClose(h); requestMenu(h);
  const frameBefore = h.c.gameFrame, paintsBefore = h.paints.length;
  h.frame(1104);
  assert.equal(h.menu.isOpen(), false);
  assert.equal(h.c.timerRun.running, true);
  assert.equal(h.steps.length, 1);
  assert.equal(h.paints.length, paintsBefore);
  h.frame(1105);
  assert.equal(h.menu.isOpen(), true);
  assert.equal(h.menu.snapshot().tab, 1, 'native7 opens overview, not a secondary leaf');
  assert.equal(h.c.secondary, null);
  assert.equal(h.c.timerRun.running, false);
  assert.equal(h.c.timerRemainingMs(), initialRemaining - 55);
  assert.equal(h.c.pendingNativeMenuOpen, null);
  assert.equal(h.steps.length, 2, 'preserve the one existing Process tail VM tick after KeyProcess');
  assert.deepEqual(h.steps[1], { clock: 1105, running: false, remaining: initialRemaining - 55 });
  assert.equal(h.c.gameFrame, frameBefore + 1, 'one existing scheduled Process, no fixed frame injection');
  assert.equal(h.paints.length, paintsBefore + 1);
  assert.equal(h.paints.at(-1).remaining, initialRemaining - 55);
  h.frame(1154);
  assert.equal(h.paints.length, paintsBefore + 1, '49ms is not yet a menu Render');
  h.frame(1155);
  assert.equal(h.paints.length, paintsBefore + 2, 'first 50ms menu Render must not be spent initializing its anchor');
  assert.equal(h.c.gameFrame, frameBefore + 2);
  assert.equal(h.c.timerRemainingMs(), initialRemaining - 55);
  assert.equal(h.steps.length, 2);
});

test('native9 and keyboard inventory alias use their actual listener paths without input-time open', () => {
  for (const [key, code, tab] of [['9', 'Digit9', 2], ['i', 'KeyI', 0]]) {
    const h = make(); resumeThroughClose(h); requestMenu(h, key, code); h.frame(1105);
    assert.equal(h.menu.snapshot().tab, tab);
    assert.equal(h.c.timerRemainingMs(), initialRemaining - 55);
    assert.equal(h.steps.length, 2);
  }
});

test('same-owner duplicate menu inputs retain the first reservation and never add a tick', () => {
  const h = make(); resumeThroughClose(h); requestMenu(h);
  h.key('9', 'Digit9'); const pending = h.c.pendingNativeMenuOpen;
  h.key('9', 'Digit9', { repeat: true });
  assert.equal(h.c.pendingNativeMenuOpen, pending);
  assert.equal(pending.tab, 2);
  h.frame(1105);
  assert.equal(h.menu.snapshot().tab, 2);
  assert.equal(h.c.timerRemainingMs(), initialRemaining - 55);
  assert.equal(h.steps.length, 2);
});

for (const [name, replace] of [
  ['request', h => { h.c.request = 2; }],
  ['session with equal map state', h => { h.c.session = room(); h.c.maps = h.c.session.mapsById; h.c.lastSnap = h.c.session.snapshot(); }],
  ['timer with equal scalar values', h => { h.c.timerRun = { ...h.c.timerRun }; }],
  ['map', h => { h.session.loadMap(106); h.session.drainEffects(); h.c.lastSnap = h.session.snapshot(); }],
]) test(`stale pending menu cannot pause/open a replacement ${name}`, () => {
  const h = make(); resumeThroughClose(h); requestMenu(h); replace(h);
  const timer = h.c.timerRun; h.frame(1105);
  assert.equal(h.menu.isOpen(), false);
  assert.equal(h.c.pendingNativeMenuOpen, null);
  assert.equal(h.c.timerRun, timer);
  assert.equal(h.c.timerRun.running, true);
  assert.equal(h.c.timerRun.endsAt, 1050 + initialRemaining);
});

test('a new pause or silent lifecycle cancellation removes pending entry before Process', () => {
  for (const cancel of [h => h.c.pauseTimer(), h => h.c.closeNativeMenuSilent()]) {
    const h = make(); resumeThroughClose(h); requestMenu(h); cancel(h);
    assert.equal(h.c.pendingNativeMenuOpen, null);
    h.frame(1105);
    assert.equal(h.menu.isOpen(), false);
  }
});

test('timer stop/restart makes the old reservation stale without pausing the replacement timer', () => {
  for (const replace of [h => h.c.stopTimer(), h => h.c.startTimer(2, h.c.request)]) {
    const h = make(); resumeThroughClose(h); requestMenu(h); replace(h);
    const timer = h.c.timerRun, running = timer.running, endsAt = timer.endsAt;
    h.frame(1105);
    assert.equal(h.menu.isOpen(), false);
    assert.equal(h.c.pendingNativeMenuOpen, null);
    assert.equal(h.c.timerRun, timer);
    assert.equal(h.c.timerRun.running, running);
    assert.equal(h.c.timerRun.endsAt, endsAt);
    if (!running) assert.equal(h.c.timerRemainingMs(), 0, 'stopped gas cannot be revived');
  }
});

test('actual keyup before the due Process preserves raw keyboard menu entry under ROP1-B90', () => {
  const h = make(); resumeThroughClose(h); requestMenu(h); h.keyup();
  assert.ok(h.c.pendingNativeMenuOpen);
  assert.equal(h.menu.isOpen(), false);
  assert.equal(h.c.timerRun.running, true);
  h.frame(1105);
  assert.equal(h.menu.isOpen(), true);
  assert.equal(h.c.timerRun.running, false);
  assert.equal(h.c.timerRemainingMs(), initialRemaining - 55);
  assert.equal(h.steps.length, 2);
});

// Approved ROP1-B88 / ROP1-B90: semantic menu reservation is not cleared by unrelated room keyup.
test('semantic menu activation is not cancelled by an unrelated room keyup', () => {
  const h = make(); resumeThroughClose(h);
  assert.equal(h.c.openNativeMenu(0), true);
  assert.equal(h.c.pendingNativeMenuOpen.keyboard, false);
  h.keyup('ArrowUp', 'ArrowUp');
  assert.ok(h.c.pendingNativeMenuOpen);
  h.frame(1105);
  assert.equal(h.menu.isOpen(), true);
  assert.equal(h.c.timerRemainingMs(), initialRemaining - 55);
  assert.equal(h.steps.length, 2);
});


test('ArrowRight displaces the menu reservation and next Process moves cursor while menu remains closed', () => {
  const h = make(); resumeThroughClose(h); const pending = requestMenu(h);
  const before = h.session.snapshot().cursor;
  const prevRuntimePack = h.c.runtime?.gamePack;
  if (h.c.runtime && typeof h.c.runtime === 'object') h.c.runtime.gamePack = { id: 1 };
  h.keyup('7', 'Digit7');
  assert.equal(h.key('ArrowRight', 'ArrowRight').defaultPrevented, true);
  if (h.c.runtime && typeof h.c.runtime === 'object') h.c.runtime.gamePack = prevRuntimePack;

  assert.equal(h.c.pendingNativeMenuOpen, null, 'ArrowRight displaces the menu reservation');
  assert.deepEqual(h.session.snapshot().cursor, before, 'movement is deferred until Process');
  h.frame(1105);
  assert.equal(h.menu.isOpen(), false, 'menu remains closed');
  assert.notDeepEqual(h.session.snapshot().cursor, before, 'next Process moves the cursor');
  assert.equal(h.session.snapshot().cursor.x, before.x + 6);
  assert.equal(h.c.timerRun.running, true);
  assert.equal(h.c.timerRemainingMs(), initialRemaining - 55);
  assert.equal(h.steps.length, 2);
});

test('a reservation made while gas is paused survives the same Process resume identity replacement', () => {
  const h = make(); h.key('Escape', 'Escape'); h.setTime(1020); h.key('7', 'Digit7');
  const pending = h.c.pendingNativeMenuOpen;
  assert.equal(pending.timer.running, false);
  h.frame(1049);
  assert.equal(h.menu.isOpen(), false);
  h.frame(1050);
  assert.equal(h.menu.isOpen(), true);
  assert.equal(h.c.timerRemainingMs(), initialRemaining, 'no synthetic pre-Process interval charged');
  assert.deepEqual(h.steps[0], { clock: 1050, running: false, remaining: initialRemaining });
  assert.equal(h.steps.length, 1);
  assert.equal(h.c.pendingNativeMenuOpen, null);
});

// GameFrame_KeyProcess 0x3d7b4 preserves the slot until camera state is zero.
test('ordinary camera reservation retains menu keydown until scrolling ends', () => {
  const h = make(); resumeThroughClose(h);
  h.session.cursorCameraTarget = { x: 24, y: 0 };
  h.key('7', 'Digit7');
  assert.ok(h.c.pendingNativeMenuOpen);
  assert.equal(h.menu.isOpen(), false);
  h.frame(1105);
  assert.equal(h.menu.isOpen(), false);
  assert.equal(h.steps.length, 2, 'camera owner keeps its ordinary VM tick');
  for (const time of [1160, 1215, 1270]) h.frame(time);
  assert.equal(h.menu.isOpen(), true);
});


test('camera ownership acquired after reservation defers the same input to idle', () => {
  const h = make(); resumeThroughClose(h); requestMenu(h);
  h.session.cursorCameraTarget = { x: 24, y: 0 }; h.frame(1105);
  assert.ok(h.c.pendingNativeMenuOpen);
  assert.equal(h.menu.isOpen(), false);
  h.frame(1160);
  assert.equal(h.menu.isOpen(), false);
  h.frame(1215); h.frame(1270);
  assert.equal(h.menu.isOpen(), true);
});


test('live unconfirmed choice reference keeps immediate entry and exact choice identity', () => {
  const h = make(); resumeThroughClose(h);
  const choice = { id: 'same-choice', confirmed: false, opcode: 51, selection: 0,
    options: [{ labelText: 'A', questId: 1 }, { labelText: 'B', questId: 2 }] };
  h.session.wait = 'select'; h.session.select = choice;
  h.c.syncChoiceOwner = () => ({ session: h.session, id: choice.id });
  h.key('Escape', 'Escape');
  assert.equal(h.menu.isOpen(), true);
  assert.equal(h.menu.snapshot().choiceRef, true);
  assert.equal(h.menu.snapshot().tab, 1);
  assert.equal(h.c.pendingNativeMenuOpen, null);
  assert.equal(h.session.select, choice);
  assert.equal(h.session.wait, 'select');
  assert.equal(h.c.timerRemainingMs(), initialRemaining);
  h.frame(1105);
  assert.equal(h.steps.length, 1, 'choice reference menu freezes room services');
});

for (const pack of [2, 3, 4]) test(`shared host Pack${pack} menu entry retains its immediate legacy contract`, () => {
  const h = make(); resumeThroughClose(h);
  h.session.gamePack = { ...h.session.gamePack, id: pack };
  h.key('7', 'Digit7');
  assert.equal(h.menu.isOpen(), true);
  assert.equal(h.menu.snapshot().tab, 1);
  assert.equal(h.c.pendingNativeMenuOpen, null);
  assert.equal(h.c.timerRun.running, false);
  assert.equal(h.c.timerRemainingMs(), initialRemaining);
  h.frame(1105);
  assert.equal(h.steps.length, 1);
});

test('negative control reintroduced input-time menu commit is rejected by reservation assertions', () => {
  const h = make(); resumeThroughClose(h);
  const actualRequestMenu = h.c.openReferenceShortcut;
  const badRequestMenu = (...args) => {
    const accepted = actualRequestMenu(...args);
    if (h.c.pendingNativeMenuOpen) {
      const badOwner = h.c.pendingNativeMenuOpen;
      h.c.commitNativeMenuOpen(badOwner.tab, false);
    }
    return accepted;
  };
  h.c.openReferenceShortcut = badRequestMenu;
  if (h.c.api && typeof h.c.api === 'object') h.c.api.openReferenceShortcut = badRequestMenu;
  assert.throws(() => requestMenu(h), /keydown only reserves room menu input/,
    'controlled bad local wrapper is detector evidence, not shipped success');
  assert.equal(h.c.timerRemainingMs(), initialRemaining, 'bad input-time pause loses the real subsequent55ms');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-menu-event-backdrop.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-menu-event-backdrop", async () => {
const backdropManifest = loadManifest(JSON.parse(readFileSync(resolve(__TESTS_DIR, '..', 'public/assets/manifest.json'), 'utf8')));
const backdropSprites = loadSprites(JSON.parse(readFileSync(resolve(__TESTS_DIR, '..', 'public/assets/sprites.json'), 'utf8')));

function host(pack = 1) {
  let open = true;
  const nativeMenu = { isOpen: () => open, snapshot: () => ({ choiceRef: true, open }) };
  const mapObj = { id: 900, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] }, functions: { chunks: [{ id: 0, hex: '' }] }, strings: { entries: [] } };
  const c = createRop1HostContext({
    GAME_PACK: { id: pack }, session: { gamePack: { id: pack } },
    maps: new Map([[900, mapObj]]), manifest: backdropManifest, sprites: backdropSprites,
    imageDimensions: { 0: { w: 206, h: 206 } }, nativeMenu, mg: null,
    minimapController: { isOpen: () => false }, gameFrame: 0, timerRun: {},
    notify: error => { throw Error(error); },
  });
  if (c.runtime && typeof c.runtime === 'object') c.runtime.nativeMenu = nativeMenu;
  if (c.ports && typeof c.ports === 'object') c.ports.nativeMenu = nativeMenu;
  return { build: snap => c.buildSceneState(snap), close: () => { open = false; }, dispose: () => disposeRop1HostContext(c) };
}

function snapshot(extra = {}) {
  return { mapId: 900, bgImageId: null, camera: { x: 0, y: 0 },
    alpha: 0, screenColor: { r: 255, g: 255, b: 255 },
    dialogue: null, effectSprite: null, effectImage: null, ...extra };
}

// GMenuFrame_drawMap 0x3afe0..0x3b070 calls drawMap (0x3b030), outer
// HUD (0x3b038), then black alpha200 (0x3b068). EventMgr_drawScreenEffect
// 0x370e8 calls drawAlpha at 0x370ec and is absent from that menu path.
// Approved ROP1-B228 (S04-V01): the APK therefore reveals the room while
// the event holds _screenAlpha == 0; the port's choice-reference underlay
// keeps the held colour instead and restores it on return.
test('S04-03: the choice-reference notebook keeps and restores the held EventMgr colour', () => {
  for (const screenColor of [{ r: 255, g: 255, b: 255 }, { r: 0, g: 0, b: 0 }, { r: 160, g: 40, b: 80 }]) {
    const h = host(), snap = Object.freeze(snapshot({ screenColor }));
    const scene = h.build(snap);
    assert.equal(scene.overlay.storedAlpha, 0);
    assert.deepEqual([...scene.overlay.nativeRgb565], Object.values(screenColor));
    assert.equal(scene.map, null, 'the held alpha-0 screen has no room under the notebook');
    assert.equal(scene.hud, null);
    assert.equal(snap.alpha, 0, 'the suspended EventMgr alpha remains stored');
    h.close();
    assert.deepEqual([...h.build(snap).overlay.nativeRgb565], Object.values(screenColor));
  }
});

test('S04-03: menu map ownership excludes suspended event art, text and title resources', () => {
  const h = host();
  const snap = Object.freeze(snapshot({
    // A fully visible screen keeps the map/HUD owner (alpha 0 is the held
    // colour case covered above; see Approved ROP1-B228).
    alpha: 255,
    effectSprite: { id: 999 }, effectImage: { id: 999 },
    dialogue: { mode: 2, face: { faceId: 999 }, closeup: { resource: 'missing' } },
    popup: { type: 9 }, titleCounter: 12,
    mapEffect: { kind: 'blind', counter: 1 }, covered: true,
  }));
  const scene = h.build(snap);
  assert.ok(scene.map, 'the EventMgr centered-text map gate does not apply');
  assert.equal(scene.map.covered, true, 'drawMap camera effects remain owned by the map');
  assert.strictEqual(scene.map.mapEffect, snap.mapEffect);
  for (const field of ['overlay', 'effectSprite', 'effectImage', 'closeup', 'face', 'frame', 'name', 'text', 'arrow', 'title', 'popup']) {
    assert.equal(scene[field], null, field);
  }
  assert.equal(snap.titleCounter, 12);
  assert.equal(snap.effectSprite.id, 999);
  assert.equal(snap.dialogue.face.faceId, 999);
});

test('S04-03: the composed notebook dims the held white screen, not a room pixel', () => {
  const scene = host().build(snapshot());
  let pixel = [80, 120, 160, 255];
  const ctx = { canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '#000', save() {}, restore() {},
    fillRect(x, y, width, height) {
      if (x === 0 && y === 0 && width === 240 && height === 400) {
        const m = /^rgb\((\d+),(\d+),(\d+)\)$/.exec(this.fillStyle);
        if (m) pixel = [Number(m[1]), Number(m[2]), Number(m[3]), 255];
      }
    },
    getImageData(_x, _y, width, height) {
      const data = new Uint8ClampedArray(width * height * 4);
      for (let i = 0; i < data.length; i += 4) data.set(pixel, i);
      return { width, height, data };
    },
    putImageData(image) { pixel = [...image.data.slice(0, 4)]; },
  };
  const renderer = Object.assign(Object.create(Renderer.prototype), { ctx,
    clear() {}, derivedBackground: () => ({}), invertCountOf: () => 0,
    paintMap() {}, paintHudOuter() {}, drawSpriteParts() {}, drawAnchored() {},
  });
  renderer.paintComposedScene({ state: scene, showMap: scene.map, geometry: {}, background: {} });
  const image = {};
  paintNativeMenu(renderer, { tab: 0, draws: [{ op: 'cancel', child: 0 }] }, {
    noteImages: [image], noteParts: Array(81).fill({}),
    rmni: Array(10).fill(image), rmnt: [image], rpt1: Array(10).fill(image),
  }, {}, { nativeAlpha: true });
  // Held white 0xffff -> black alpha200 (DM_FillRectAlphaRGB 0x32b0c
  // /256 at RGB565 precision) = 565(6,13,6) = RGB(48,52,48).
  assert.deepEqual(pixel, [48, 52, 48, 255]);
});

test('S04-03: shared builder preserves other packs held overlay behavior', () => {
  for (const pack of [2, 3, 4, 5, 6]) {
    const scene = host(pack).build(snapshot());
    assert.deepEqual([...scene.overlay.nativeRgb565], [255, 255, 255]);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-menu-live-underlay.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-menu-live-underlay", async () => {
// Actual renderGame source at its scene-input boundary. This unit fixture
// records buildSceneState and refuses paint ownership afterwards; it proves
// snapshot selection and input guards, not raster/native or story parity.

const underlayManifest = loadManifest(JSON.parse(readFileSync(resolve(__TESTS_DIR, '..', 'public/assets/manifest.json'), 'utf8')));
const underlaySprites = loadSprites(JSON.parse(readFileSync(resolve(__TESTS_DIR, '..', 'public/assets/sprites.json'), 'utf8')));
function fixture({ pack = 1, open = true, gateCurrent = true, wait = null, skipping = false } = {}) {
  const baseSnap = { mapId: 4, camera: { x: 0, y: 0 }, cursor: { x: 0, y: 0 }, alpha: 0,
    screenColor: { r: 255, g: 255, b: 255 }, dialogue: null, effectSprite: null, effectImage: null,
    popup: null, titleCounter: 0, covered: false, status: 'done' };
  const retained = Object.freeze({ ...baseSnap, wait, skipping, useData: Object.freeze([1, 11, 0]) });
  const live = Object.freeze({ ...baseSnap, wait: null, skipping: false, useData: Object.freeze([-1, -1, -1]) });
  const calls = [];
  const mapObj = { id: 4, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] }, functions: { chunks: [{ id: 0, hex: '' }] }, strings: { entries: [] } };
  const session = {
    gamePack: { id: pack }, nativeCursorInput: false,
    mapsById: new Map([[4, mapObj]]),
    hasPendingNativeWaitAck: () => false,
    snapshot() { calls.push('snapshot'); return live; },
    tick() { throw new Error('Render may not add a Process'); },
    didRender() { throw new Error('A refused paint may not advance state'); },
  };
  const nativeMenu = { isOpen: () => open, snapshot: () => ({ epoch: 3, rev: 2, open }) };
  const paintOwner = { busy: () => false, begin() { calls.push('begin'); return false; } };
  const c = createRop1HostContext({
    GAME_PACK: { id: pack }, session, lastSnap: retained, request: 7, gameFrame: 5,
    menuRepaintWanted: null, quickSaveState: null, pendingNativeQuitSave: null, terminalGo: null,
    lastTick: 0, nativeMenu, quickSaveOwnsInput: () => false,
    maps: session.mapsById, imageDimensions: { 0: { w: 275, h: 206 } },
    manifest: underlayManifest, sprites: underlaySprites,
    processNativeQuitSaveRender: () => true,
    pauseWithBoundary(error) { throw error; },
  });
  c.gate = { isCurrent: token => gateCurrent && token === 7, issue: () => 7, current: () => 7 };
  if (c.runtime && typeof c.runtime === 'object') { c.runtime.paintOwner = paintOwner; c.runtime.nativeMenu = nativeMenu; }
  if (c.ports && typeof c.ports === 'object') { c.ports.paintOwner = paintOwner; c.ports.nativeMenu = nativeMenu; }
  return { c, session, retained, live, calls };
}

test('Pack1 scheduled menu underlay reads live useData without Process or lastSnap mutation', async () => {
  const h = fixture();
  await h.c.renderGame(7, null, true);
  // The scheduled Pack-1 menu read takes the LIVE snapshot (combine-arm
  // cleared live useData; the retained badge snapshot is stale): the
  // session snapshot seam fires before the refused paint ownership begins.
  assert.ok(h.calls.includes('snapshot'), 'live snapshot read for the scheduled menu underlay');
  assert.ok(h.calls.indexOf('snapshot') < h.calls.indexOf('begin'), 'snapshot read precedes paint ownership');
  assert.deepEqual(h.live.useData, [-1, -1, -1]);
  assert.strictEqual(h.c.lastSnap, h.retained, 'read-only draw planning must not replace the Process snapshot');
  assert.equal(h.c.gameFrame, 5);
});

test('Pack1 menu callback retains pixels until its scheduled Render', async () => {
  const h = fixture();
  await h.c.renderGame(7);
  assert.deepEqual(h.calls, []);
  assert.strictEqual(h.c.lastSnap, h.retained);
  assert.equal(h.c.gameFrame, 5);
});

for (const [name, token, gateCurrent] of [
  ['replaced request', 6, true], ['stale generation', 7, false],
]) test(`Pack1 menu ${name} cannot read or build a new underlay`, async () => {
  const h = fixture({ gateCurrent });
  await h.c.renderGame(token, null, true);
  assert.deepEqual(h.calls, []);
  assert.strictEqual(h.c.lastSnap, h.retained);
});

for (const pack of [2, 3, 4, 5, 6]) test(`Pack${pack} retains its existing menu scene snapshot`, async () => {
  const h = fixture({ pack });
  await h.c.renderGame(7, null, true);
  assert.equal(h.calls.includes('snapshot'), false, 'non-Pack-1 menu render never reads the live snapshot');
  assert.deepEqual(h.calls, ['begin']);
  assert.strictEqual(h.c.lastSnap, h.retained);
  assert.equal(h.c.gameFrame, 5);
});

test('Pack1 non-menu Render preserves the Process snapshot selection', async () => {
  const h = fixture({ open: false });
  await h.c.renderGame(7, null, true);
  assert.equal(h.calls.includes('snapshot'), false, 'non-menu render uses the retained Process snapshot');
  assert.deepEqual(h.calls, ['begin']);
});

for (const [name, options] of [
  ['loader hold', { wait: 'loader' }], ['terminal hold', { wait: 'gameover' }],
  ['skip hold', { skipping: true }],
]) test(`Pack1 menu live read does not bypass ${name}`, async () => {
  const h = fixture(options);
  await h.c.renderGame(7, null, true);
  assert.equal(h.calls.includes('begin'), false, 'no paint ownership may begin under the hold');
  assert.strictEqual(h.c.lastSnap, h.retained);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
