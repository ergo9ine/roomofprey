// Metadata-only source qualification tests. No platform, VM/game or Canvas boot.
//
// Contract under test: the whole-file source/product hashes are PROVENANCE, not a gate. The host records the actual working-tree
// hashes and labels them 'reviewed' (exactly one complete reviewed epoch) or 'unreviewed' (anything else: an edit, or files mixed from
// two epochs). Drift never throws; an unreadable/missing file still does. Nothing here pins the CURRENT working-tree hash of an
// application file: epoch membership is proven from the immutable historical commit blobs below.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { parse } from 'acorn';
import { reviewInt5AppTransition, reviewPack4AppTransition, reviewPack4VmTransition, INT5_APP_SHA, PACK4_APP_SHA, PACK4_VM_SHA } from '../tools/rop-audit/rop1-app-integration-review.mjs';
import { extractNormalAppClosure, freeNames } from '../tools/rop-audit/rop1-normal-app-closure.mjs';
import { ROP1_HOST_FILES } from '../tools/rop-audit/pack-config.mjs';

const root=path.resolve(import.meta.dirname,'..');
// The reviewed master epoch (mini-timer-paint app, mini-loader vm) right before the pack-4 native-frame port + series selector was merged:
// the immutable `before` of the pack-4 transition proofs, read from history so the working tree can move on.
const MASTER_COMMIT='6facaf80ca1ffb1f328ba23d89ad9b2fce6c0cd2';
const MENU_ENTRY_COMMIT='560c23137a3aa9376d9adecf2d7b5affa113f765';
// The newest reviewed epoch (FIRST_ENDING_NATIVE_MENU_BGM_RETURN_SOURCE_SHA256 and its ten-file product closure) as immutable bytes.
const LATEST_REVIEWED_COMMIT='543ce62e5ada9d95d538c3c8e7745f22b925667b';
const LATEST_REVIEWED_NAME='FIRST_ENDING_NATIVE_MENU_BGM_RETURN_SOURCE_SHA256';
// The previous complete ID0/2 tuple. Its original commit id (35f3a36b9) is not in origin's history; this commit carries the same bytes.
const PREVIOUS_ID02_COMMIT='97a84ee4d5f9f8f46031d8db32aa23a8a8466e2e';
const gitShow=file=>execFileSync('git',['show',`${MASTER_COMMIT}:${file}`],{cwd:root,windowsHide:true,maxBuffer:16*1024*1024,encoding:'utf8'});
const menuEntryShow=file=>execFileSync('git',['show',`${MENU_ENTRY_COMMIT}:${file}`],{cwd:root,windowsHide:true,maxBuffer:16*1024*1024,encoding:'utf8'});
const commitBytes=(commit,file)=>execFileSync('git',['show',`${commit}:${file}`],{cwd:root,windowsHide:true,maxBuffer:16*1024*1024});
const latestReviewedBytes=p=>commitBytes(LATEST_REVIEWED_COMMIT,path.relative('/fixture',p).split(path.sep).join('/'));
const source=fs.readFileSync(path.join(root,'tools/rop-audit/rop1-normal-gameplay-host.mjs'),'utf8');
const start=source.indexOf('const FIRST_ENDING_SEGMENT_SOURCE_SHA256 =');
const end=source.indexOf('const FIRST_ENDING_NATIVE_KEY_PRODUCT_SHA256 =',start);
assert.ok(start>=0&&end>start);
const code=source.slice(start,end);
const allCode=source.slice(start,source.indexOf('function assertFirstEndingSegmentReceipts(',end));
const sha=b=>createHash('sha256').update(b).digest('hex');
// The forty-five reviewed epochs below were recorded against the pre-cutover monolithic app. Their proofs replay that exact
// single-app tuple from immutable commit blobs, so the sandbox is told that `src/app.js` is the whole-file host for those
// fixtures. The live working tree instead probes the modular Pack-1 corpus (`src/packs/rop1/**`), which is the current host.
const LEGACY_APP_PATH='src/app.js';
const MODULAR_HOST_ENTRY='src/packs/rop1/index.js';
const LEGACY_HOST_FILES=Object.freeze([LEGACY_APP_PATH]);
const hostExists=read=>p=>{try{return Boolean(read(p));}catch{return false;}};
const hostSurface=(read,{entry=LEGACY_APP_PATH,hostFiles=LEGACY_HOST_FILES,exists=hostExists(read)}={})=>
 ({ROP1_HOST_ENTRY:entry,ROP1_HOST_FILES:hostFiles,existsSync:exists});
const modularHost={entry:MODULAR_HOST_ENTRY,hostFiles:ROP1_HOST_FILES};
// The recorded pins must be exactly what was actually read and hashed: an unreviewed edit is never hidden, rounded or defaulted.
function recordedEqualsActual(pins,read,hash){
 assert.ok(pins.length>0);
 for(const pin of pins){
  const bytes=read(path.resolve('/fixture',pin.path));
  assert.equal(pin.sha256,hash(bytes),`recorded hash of ${pin.path} is the actual hash`);
  assert.equal(pin.bytes,bytes.length);
 }
 return true;
}
function assertReviewed(g,count){
 const pins=g.run();if(count!==undefined)assert.equal(pins.length,count);
 const epoch=g.epoch(pins);assert.equal(epoch.status,'reviewed');g.recorded(pins);
 return {pins,epoch};
}
function assertUnreviewed(g){
 const pins=g.run(),epoch=g.epoch(pins);
 assert.equal(epoch.status,'unreviewed');g.recorded(pins);
 if('reviewed_epoch' in epoch)assert.equal(epoch.reviewed_epoch,null);
 return {pins,epoch};
}
function gate(read,hash=sha,surface={}){
 const ctx=vm.createContext({assert,resolve:path.resolve,readFileSync:read,sha:hash,Object,...hostSurface(read,surface)});
 vm.runInContext(code,ctx);
 return {run:()=>vm.runInContext('fixedEndingSegmentSourcePins("/fixture")',ctx),
  epoch:pins=>{ctx.pins=pins;return JSON.parse(JSON.stringify(vm.runInContext('classifyFixedEndingSegmentSourceEpoch(pins)',ctx)));},
  recorded:pins=>recordedEqualsActual(pins,read,hash),
  table:name=>Object.fromEntries(Object.entries(vm.runInContext(name,ctx)).map(([k,v])=>[k,v])),
  baseline:vm.runInContext('FIRST_ENDING_SEGMENT_SOURCE_SHA256',ctx),
  current:vm.runInContext('FIRST_ENDING_CHOICE_LIFECYCLE_SOURCE_SHA256',ctx),
  placed:vm.runInContext('FIRST_ENDING_PLACED_ORDER_SOURCE_SHA256',ctx),
  integrated:vm.runInContext('FIRST_ENDING_INT5_SOURCE_SHA256',ctx),
  nativeAck:vm.runInContext('FIRST_ENDING_NATIVE_ACK_SOURCE_SHA256',ctx),
  textboxProceed:vm.runInContext('FIRST_ENDING_TEXTBOX_PROCEED_SOURCE_SHA256',ctx),
  miniLoader:vm.runInContext('FIRST_ENDING_MINI_LOADER_SOURCE_SHA256',ctx),
  menuTimer:vm.runInContext('FIRST_ENDING_MENU_TIMER_SOURCE_SHA256',ctx),
  miniTimerPaint:vm.runInContext('FIRST_ENDING_MINI_TIMER_PAINT_SOURCE_SHA256',ctx),
  pack4:vm.runInContext('FIRST_ENDING_PACK4_SOURCE_SHA256',ctx),
  menuEntry:vm.runInContext('FIRST_ENDING_MENU_ENTRY_SOURCE_SHA256',ctx),
  mini6RenderAck:vm.runInContext('FIRST_ENDING_MINI6_RENDER_ACK_SOURCE_SHA256',ctx),
  lockRenderAck:vm.runInContext('FIRST_ENDING_LOCK_RENDER_ACK_SOURCE_SHA256',ctx),
  mini02RenderAck:vm.runInContext('FIRST_ENDING_MINI02_RENDER_ACK_SOURCE_SHA256',ctx),
  nativeDryerInput:vm.runInContext('FIRST_ENDING_NATIVE_DRYER_INPUT_SOURCE_SHA256',ctx),
  nativeFallingInput:vm.runInContext('FIRST_ENDING_NATIVE_FALLING_INPUT_SOURCE_SHA256',ctx),
  nativeMenuClock:vm.runInContext('FIRST_ENDING_NATIVE_MENU_CLOCK_SOURCE_SHA256',ctx),
  nativeHelpPuzzle:vm.runInContext('FIRST_ENDING_NATIVE_HELP_PUZZLE_SOURCE_SHA256',ctx),
  nativeWorldTouch:vm.runInContext('FIRST_ENDING_NATIVE_WORLD_TOUCH_SOURCE_SHA256',ctx),
  nativeCreditsAlpha:vm.runInContext('FIRST_ENDING_NATIVE_CREDITS_ALPHA_SOURCE_SHA256',ctx),
  nativeTerminalDryer:vm.runInContext('FIRST_ENDING_NATIVE_TERMINAL_DRYER_SOURCE_SHA256',ctx),
  nativeMenuSky:vm.runInContext('FIRST_ENDING_NATIVE_MENU_SKY_SOURCE_SHA256',ctx),
  nativeUseData:vm.runInContext('FIRST_ENDING_NATIVE_USE_DATA_SOURCE_SHA256',ctx),
  nativePortraitFocus:vm.runInContext('FIRST_ENDING_NATIVE_PORTRAIT_FOCUS_SOURCE_SHA256',ctx),
  nativeQuickSavePhase:vm.runInContext('FIRST_ENDING_NATIVE_QUICKSAVE_PHASE_SOURCE_SHA256',ctx),
  nativeQuitLoader:vm.runInContext('FIRST_ENDING_NATIVE_QUIT_LOADER_SOURCE_SHA256',ctx),
  nativeGameoverRetry:vm.runInContext('FIRST_ENDING_NATIVE_GAMEOVER_RETRY_SOURCE_SHA256',ctx),
  nativeQuickSaveTouch:vm.runInContext('FIRST_ENDING_NATIVE_QUICKSAVE_TOUCH_SOURCE_SHA256',ctx),
  nativeNewGameTick:vm.runInContext('FIRST_ENDING_NATIVE_NEW_GAME_TICK_SOURCE_SHA256',ctx),
  nativeHostClock:vm.runInContext('FIRST_ENDING_NATIVE_HOST_CLOCK_SOURCE_SHA256',ctx),
  nativePlaytimeCap:vm.runInContext('FIRST_ENDING_NATIVE_PLAYTIME_CAP_SOURCE_SHA256',ctx),
  nativeFreshLoader:vm.runInContext('FIRST_ENDING_NATIVE_FRESH_LOADER_SOURCE_SHA256',ctx),
  nativeCreditsLoader:vm.runInContext('FIRST_ENDING_NATIVE_CREDITS_LOADER_SOURCE_SHA256',ctx),
  nativeSplashGamma:vm.runInContext('FIRST_ENDING_NATIVE_SPLASH_GAMMA_SOURCE_SHA256',ctx),
  nativeTitleLoader:vm.runInContext('FIRST_ENDING_NATIVE_TITLE_LOADER_SOURCE_SHA256',ctx),
  nativeRop6Integration:vm.runInContext('FIRST_ENDING_NATIVE_ROP6_INTEGRATION_SOURCE_SHA256',ctx),
  nativeTitleProcessGate:vm.runInContext('FIRST_ENDING_NATIVE_TITLE_PROCESS_GATE_SOURCE_SHA256',ctx),
  nativeWorldTimerProcess:vm.runInContext('FIRST_ENDING_NATIVE_WORLD_TIMER_PROCESS_SOURCE_SHA256',ctx),
  nativeContinueLoader:vm.runInContext('FIRST_ENDING_NATIVE_CONTINUE_LOADER_SOURCE_SHA256',ctx),
  nativeMapAudio:vm.runInContext('FIRST_ENDING_NATIVE_MAP_AUDIO_SOURCE_SHA256',ctx),
  nativeCursorMap:vm.runInContext('FIRST_ENDING_NATIVE_CURSOR_MAP_SOURCE_SHA256',ctx),
  nativeCoverComplete:vm.runInContext('FIRST_ENDING_NATIVE_COVER_COMPLETE_SOURCE_SHA256',ctx),
  nativeSfxPool:vm.runInContext('FIRST_ENDING_NATIVE_SFX_POOL_SOURCE_SHA256',ctx),
  nativeRoomCamera:vm.runInContext('FIRST_ENDING_NATIVE_ROOM_CAMERA_SOURCE_SHA256',ctx),
  nativeMenuLive:vm.runInContext('FIRST_ENDING_NATIVE_MENU_LIVE_SOURCE_SHA256',ctx)};
}
function synthetic(choose){
 const seen=[];
 // Every table path of a synthetic epoch exists by construction; probing it must not be recorded as an extra file read.
 const g=gate(p=>{const rel=path.relative('/fixture',p).split(path.sep).join('/');seen.push(rel);return Buffer.from(rel);},b=>choose(b.toString()),{exists:()=>true});
 return {g,seen};
}
test('the newest reviewed epoch is admitted exactly from its immutable commit blobs before any game boot',()=>{
 const g=gate(latestReviewedBytes);
 const {pins,epoch}=assertReviewed(g,7);
 assert.equal(epoch.reviewed_epoch,LATEST_REVIEWED_NAME);
 assert.equal(epoch.latest_reviewed_epoch,LATEST_REVIEWED_NAME);
 assert.deepEqual(epoch.files_differing_from_latest_reviewed,[]);
 assert.deepEqual(Object.fromEntries(Array.from(pins,p=>[p.path,p.sha256])),{
  'public/assets/maps.json':'bd9ac829214a294a064fd8fc3d93d43fc275a4b137f77c713e253bed03866868',
  'public/assets/font.json':'dfd4db154f5cb712a58d74d931979d6d59d3d5ad06b7d82858bf317d3f6c7a74',
  'src/game/vm.js':'8024898d56b1b7b35904d481d0819f714d67629daa89a85f4d242ad021ce01db',
  'src/game/state.js':'21f49abfeab712998d1500c3c33d31922e5cdf5cf00be0fb0534f22b7176d2b7',
  'src/app.js':'41bebbbc103699638d872cb79aa8dffbcaa1cd6b55c1a0b9f43f59e5d5c43431',
  'src/render/scene.js':'e2cd2bc656ee03e45f2bcc0f94d2c143e6646b27b3e1b3847a9ebb84233c8393',
  'src/render/text.js':'48f0b0d38dfe8f68c5da5cc45dad5f950eceef25386be72829b263918fdaf7ba',
 });
 assert.deepEqual(g.table(LATEST_REVIEWED_NAME),Object.fromEntries(Array.from(pins,p=>[p.path,p.sha256])));
});
test('the working tree is recorded with its actual hashes and labelled reviewed or unreviewed, never rejected',()=>{
 // Deliberately no constant hash of the live modular Pack-1 host or src/game/vm.js: every routine edit changes those, and an edit is not a failure.
 const read=p=>fs.readFileSync(path.resolve(root,path.relative('/fixture',p)));
 const g=gate(read,sha,modularHost),pins=g.run();
 // The legacy whole-file app is retired; the modular entry/descriptor/lane corpus takes its place in the same tuple.
 const expected=[...Object.keys(g.baseline).filter(p=>p!==LEGACY_APP_PATH),...ROP1_HOST_FILES.filter(p=>fs.existsSync(path.join(root,p)))].sort();
 assert.deepEqual(Array.from(pins,p=>p.path),expected);
 assert.ok(g.recorded(pins),'recorded hashes are the actual working-tree hashes');
 const epoch=g.epoch(pins);
 assert.ok(['reviewed','unreviewed'].includes(epoch.status));
 assert.equal(epoch.latest_reviewed_epoch,LATEST_REVIEWED_NAME);
 if(epoch.status==='reviewed'){
  assert.match(epoch.reviewed_epoch,/^FIRST_ENDING_.*_SOURCE_SHA256$/);
  assert.deepEqual(Object.fromEntries(Array.from(pins,p=>[p.path,p.sha256])),g.table(epoch.reviewed_epoch));
 } else {
  assert.equal(epoch.reviewed_epoch,null);
  assert.ok(epoch.files_differing_from_latest_reviewed.length>0);
  const latest=g.table(LATEST_REVIEWED_NAME);
  assert.deepEqual(epoch.files_differing_from_latest_reviewed,Array.from(pins).filter(p=>p.sha256!==latest[p.path]).map(p=>p.path));
 }
});
test('a missing or unreadable pinned file is a real fault and still throws; only drift is tolerated',()=>{
 const reads=[];
 const missing=gate(p=>{reads.push(path.relative('/fixture',p));if(p===path.resolve('/fixture','src/game/state.js'))throw Object.assign(new Error('ENOENT: no such file'),{code:'ENOENT'});return Buffer.from('x');});
 assert.throws(()=>missing.run(),/ENOENT/);
 const productMissing=productGate(p=>{if(p===path.resolve('/fixture','src/minigames/view.js'))throw Object.assign(new Error('ENOENT: no such file'),{code:'ENOENT'});return Buffer.from(path.relative('/fixture',p));});
 assert.throws(()=>productMissing.run(),/ENOENT/);
});
test('map cursor index reset admits only its exact VM tuple and preserves the previous INT7 tuple',()=>{
 const ctx=vm.createContext({assert,resolve:path.resolve,readFileSync:()=>Buffer.alloc(0),sha,Object});
 vm.runInContext(code,ctx);
 const previous=vm.runInContext('FIRST_ENDING_NATIVE_ROP6_INT7_SOURCE_SHA256',ctx);
 const current=vm.runInContext('FIRST_ENDING_NATIVE_MAP_CURSOR_INDEX_SOURCE_SHA256',ctx);
 assert.deepEqual(Object.keys(previous).filter(key=>previous[key]!==current[key]),['src/game/vm.js']);
 for(const epoch of [previous,current]){
  assertReviewed(synthetic(key=>epoch[key]).g,7);
  for(const changed of Object.keys(epoch)){
   assertUnreviewed(synthetic(key=>key===changed?'0'.repeat(64):epoch[key]).g);
  }
 }
 const earlierApp=vm.runInContext('FIRST_ENDING_NATIVE_MINI_TIMER_ENTRY_SOURCE_SHA256',ctx)['src/app.js'];
 assertUnreviewed(synthetic(key=>key==='src/app.js'?earlierApp:current[key]).g);
});

test('menu BGM return adds only its reviewed app and retains the previous complete tuple',()=>{
 const ctx=vm.createContext({assert,resolve:path.resolve,readFileSync:()=>Buffer.alloc(0),sha,Object});
 vm.runInContext(allCode,ctx);
 const previous=vm.runInContext('FIRST_ENDING_NATIVE_MAP_CURSOR_INDEX_SOURCE_SHA256',ctx);
 const current=vm.runInContext('FIRST_ENDING_NATIVE_MENU_BGM_RETURN_SOURCE_SHA256',ctx);
 assert.deepEqual(Object.keys(previous).filter(key=>previous[key]!==current[key]),['src/app.js']);
 for(const epoch of [previous,current]){
  assertReviewed(synthetic(key=>epoch[key]).g,7);
  for(const changed of Object.keys(epoch)){
   assertUnreviewed(synthetic(key=>key===changed?'0'.repeat(64):epoch[key]).g);
  }
  const product=vm.runInContext('FIRST_ENDING_NATIVE_MINI_TIMER_ENTRY_PRODUCT_SHA256',ctx);
  const tuple={'src/app.js':epoch['src/app.js'],...product};
  const closure=values=>productGate(p=>Buffer.from(path.relative('/fixture',p).split(path.sep).join('/')),b=>values[b.toString()]);
  assertReviewed(closure(tuple),Object.keys(tuple).length);
  assertUnreviewed(closure({...tuple,'src/minigames/view.js':'0'.repeat(64)}));
 }
 const oldVm=vm.runInContext('FIRST_ENDING_NATIVE_ROP6_INT7_SOURCE_SHA256',ctx)['src/game/vm.js'];
 assertUnreviewed(synthetic(key=>key==='src/game/vm.js'?oldVm:current[key]).g);
});

test('zero-alpha source changes only the app and preserves the complete contact epoch',()=>{
 const ctx=vm.createContext({assert,resolve:path.resolve,readFileSync:()=>Buffer.alloc(0),sha,Object});
 vm.runInContext(code,ctx);
 const previous=vm.runInContext('FIRST_ENDING_NATIVE_CURSOR_CONTACT_SOURCE_SHA256',ctx);
 const current=vm.runInContext('FIRST_ENDING_NATIVE_ZERO_ALPHA_SOURCE_SHA256',ctx);
 assert.deepEqual(Object.keys(previous).filter(key=>previous[key]!==current[key]),['src/app.js']);
 for(const epoch of [previous,current]){
  assertReviewed(synthetic(key=>epoch[key]).g,7);
  for(const changed of Object.keys(epoch)){
   assertUnreviewed(synthetic(key=>key===changed?'0'.repeat(64):epoch[key]).g);
  }
 }
});
test('mini timer entry pins its app and view together, without changing historical zero-alpha admission',()=>{
 const ctx=vm.createContext({assert,resolve:path.resolve,readFileSync:()=>Buffer.alloc(0),sha,Object});
 vm.runInContext(allCode,ctx);
 const previous=vm.runInContext('FIRST_ENDING_NATIVE_ZERO_ALPHA_SOURCE_SHA256',ctx);
 const current=vm.runInContext('FIRST_ENDING_NATIVE_MINI_TIMER_ENTRY_SOURCE_SHA256',ctx);
 const integrated=vm.runInContext('FIRST_ENDING_NATIVE_ROP6_INT7_SOURCE_SHA256',ctx);
 const before=vm.runInContext('FIRST_ENDING_NATIVE_CURSOR_CONTACT_PRODUCT_SHA256',ctx);
 const after=vm.runInContext('FIRST_ENDING_NATIVE_MINI_TIMER_ENTRY_PRODUCT_SHA256',ctx);
 assert.deepEqual(Object.keys(previous).filter(key=>previous[key]!==current[key]),['src/app.js']);
 assert.deepEqual(Object.keys(before).filter(key=>before[key]!==after[key]),['src/minigames/view.js']);
 assert.deepEqual(Object.keys(current).filter(key=>current[key]!==integrated[key]),['src/app.js']);
 for(const [source,product] of [[previous,before],[current,after],[integrated,after]]){
  assertReviewed(synthetic(key=>source[key]).g,7);
  const tuple={'src/app.js':source['src/app.js'],...product};
  const closure=values=>productGate(p=>Buffer.from(path.relative('/fixture',p).split(path.sep).join('/')),b=>values[b.toString()]);
  assertReviewed(closure(tuple),Object.keys(tuple).length);
  const other=product===before?after:before;
  assertUnreviewed(closure({...tuple,'src/minigames/view.js':other['src/minigames/view.js']}));
 }
});

test('all forty-five declared source epochs are reviewed for exactly their seven files, not a caller hash override',()=>{
 for(const name of ['baseline','current','placed','integrated','nativeAck','textboxProceed','miniLoader','menuTimer','miniTimerPaint','pack4','menuEntry','mini6RenderAck','lockRenderAck','mini02RenderAck','nativeDryerInput','nativeFallingInput','nativeMenuClock','nativeHelpPuzzle','nativeWorldTouch','nativeCreditsAlpha','nativeTerminalDryer','nativeMenuSky','nativeUseData','nativePortraitFocus','nativeQuickSavePhase','nativeQuitLoader','nativeGameoverRetry','nativeQuickSaveTouch','nativeNewGameTick','nativeHostClock','nativePlaytimeCap','nativeFreshLoader','nativeCreditsLoader','nativeSplashGamma','nativeTitleLoader','nativeRop6Integration','nativeTitleProcessGate','nativeWorldTimerProcess','nativeContinueLoader','nativeMapAudio','nativeCursorMap','nativeCoverComplete','nativeSfxPool','nativeRoomCamera','nativeMenuLive']){
  let epoch;const {g,seen}=synthetic(key=>epoch[key]);epoch=g[name];
  const pins=g.run();assert.equal(pins.length,7);
  assert.deepEqual(seen,[...Object.keys(epoch)].sort(),'each declared epoch file is read exactly once');
  for(const p of pins)assert.equal(p.sha256,epoch[p.path]);
  const label=g.epoch(pins);assert.equal(label.status,'reviewed');
  assert.deepEqual(g.table(label.reviewed_epoch),Object.fromEntries(Object.entries(epoch)),'the recorded label names exactly the matched epoch table');
 }
});

test('cover-completion VM stays paired with the current app while the previous complete tuple remains admitted',()=>{
 const fixture=gate(()=>Buffer.alloc(0)),old=fixture.nativeCursorMap,current=fixture.nativeCoverComplete;
 assert.deepEqual(Object.keys(old).filter(key=>old[key]!==current[key]),['src/game/vm.js']);
 for(const epoch of [old,current]) {
  const {g}=synthetic(key=>epoch[key]);assertReviewed(g,7);
 }
 for(const app of [fixture.nativeMapAudio,fixture.nativeContinueLoader,fixture.nativeWorldTimerProcess]) {
  const {g}=synthetic(key=>key==='src/app.js'?app[key]:current[key]);
  assertUnreviewed(g);
 }
});

test('checkpoint-loader app and VM with the previous immediate-load partner are unreviewed in either direction',()=>{
 for(const oldVm of [false,true]){
  let old,current;const {g}=synthetic(key=>((key==='src/game/vm.js')===oldVm?old:current)[key]);
  old=g.nativeWorldTimerProcess;current=g.nativeContinueLoader;
  assertUnreviewed(g);
 }
});

test('native SFX app adds only its frozen app to the cover-complete source tuple',()=>{
 const fixture=gate(()=>Buffer.alloc(0)),old=fixture.nativeCoverComplete,current=fixture.nativeSfxPool;
 assert.deepEqual(Object.keys(old).filter(key=>old[key]!==current[key]),['src/app.js']);
 for(const epoch of [old,current])assertReviewed(synthetic(key=>epoch[key]).g,7);
 const mixed=synthetic(key=>key==='src/game/vm.js'?fixture.nativeCursorMap[key]:current[key]);
 assertUnreviewed(mixed.g);
});
test('room camera app and VM form one new tuple, never a mixed SFX partner',()=>{
 const fixture=gate(()=>Buffer.alloc(0)),old=fixture.nativeSfxPool,current=fixture.nativeRoomCamera;
 assert.deepEqual(Object.keys(old).filter(key=>old[key]!==current[key]),['src/game/vm.js','src/app.js']);
 for(const epoch of [old,current])assertReviewed(synthetic(key=>epoch[key]).g,7);
 for(const useOldVm of [false,true]){
  const mixed=synthetic(key=>((key==='src/game/vm.js')===useOldVm?old:current)[key]);
  assertUnreviewed(mixed.g);
 }
});
test('live menu app adds only its frozen app while preserving the historical camera tuple',()=>{
 const fixture=gate(()=>Buffer.alloc(0)),old=fixture.nativeRoomCamera,current=fixture.nativeMenuLive;
 assert.deepEqual(Object.keys(old).filter(key=>old[key]!==current[key]),['src/app.js']);
 for(const epoch of [old,current])assertReviewed(synthetic(key=>epoch[key]).g,7);
 const mixed=synthetic(key=>key==='src/game/vm.js'?fixture.nativeSfxPool[key]:current[key]);
 assertUnreviewed(mixed.g);
});
test('mixing the old maps with the new app or the reverse is recorded as unreviewed',()=>{
 for(const oldMaps of [true,false]){
  let baseline,current;const {g}=synthetic(key=>((key==='public/assets/maps.json')===oldMaps?baseline:current)[key]);
  baseline=g.baseline;current=g.current;
  // Common files have the same hash. Only maps/app choose opposing epochs.
  assertUnreviewed(g);
 }
});
test('credits-loader source borrowing the fresh-loader app or VM in either direction is unreviewed',()=>{
 for(const oldVm of [true,false]){
  let old,current;const {g}=synthetic(key=>((key==='src/game/vm.js')===oldVm?old:current)[key]);
  old=g.nativeFreshLoader;current=g.nativeCreditsLoader;
  assertUnreviewed(g);
 }
});

test('a one-file unknown hash is recorded as unreviewed for each path and never reaches a game platform',()=>{
 const fixture=gate(()=>Buffer.alloc(0));
 for(const name of ['baseline','current','placed','integrated','nativeAck','textboxProceed','miniLoader','menuTimer','miniTimerPaint','pack4','menuEntry','mini6RenderAck','lockRenderAck','mini02RenderAck','nativeDryerInput','nativeFallingInput','nativeMenuClock','nativeHelpPuzzle','nativeWorldTouch','nativeCreditsAlpha','nativeTerminalDryer','nativeMenuSky','nativeUseData','nativePortraitFocus','nativeQuickSavePhase','nativeQuitLoader','nativeGameoverRetry','nativeQuickSaveTouch','nativeNewGameTick','nativeHostClock','nativePlaytimeCap','nativeFreshLoader','nativeCreditsLoader','nativeSplashGamma','nativeTitleLoader','nativeRop6Integration','nativeTitleProcessGate','nativeWorldTimerProcess','nativeContinueLoader','nativeMapAudio','nativeCursorMap','nativeCoverComplete','nativeSfxPool','nativeRoomCamera','nativeMenuLive'])for(const changed of Object.keys(fixture[name])){
  let epoch;const {g,seen}=synthetic(key=>key===changed?'0'.repeat(64):epoch[key]);epoch=g[name];
  const pins=g.run();assert.equal(seen.length,7);
  const label=g.epoch(pins);assert.equal(label.status,'unreviewed');assert.equal(label.reviewed_epoch,null);
  assert.equal(pins.find(p=>p.path===changed).sha256,'0'.repeat(64),'the unknown hash itself is recorded');
  for(const p of pins)if(p.path!==changed)assert.equal(p.sha256,epoch[p.path]);
 }
});
test('the new placed-order app mixed with the old map serialization is unreviewed',()=>{
 let baseline,placed;const {g}=synthetic(key=>(key==='public/assets/maps.json'?baseline:placed)[key]);
 baseline=g.baseline;placed=g.placed;
 assertUnreviewed(g);
});
test('no source metadata getter, arbitrary external file or real game module is needed',()=>{
 assert.ok(!code.includes('createRasterMiniEnvironment'));
 assert.ok(!code.includes('import('));assert.ok(!code.includes('await'));
 assert.ok(!code.includes('process.env'));assert.ok(!code.includes('JSON.parse'));
 // The classifier admits at most one reviewed epoch table and no longer asserts that a tuple MUST match one (drift is not a failure).
 assert.ok(code.includes('matched.length <= 1'));
 assert.ok(!code.includes('one complete reviewed source epoch'));
 assert.ok(!allCode.includes('requires a reviewed app epoch'));
 assert.ok(!allCode.includes('Fixed corrected native-key product source'));
});
function productGate(read,hash=sha,surface={}){
 const ctx=vm.createContext({assert,resolve:path.resolve,readFileSync:read,sha:hash,Object,...hostSurface(read,surface)});
 vm.runInContext(allCode,ctx);
 return {run:()=>vm.runInContext('fixedNativeKeyProductPins("/fixture")',ctx),
  epoch:pins=>{ctx.pins=pins;return JSON.parse(JSON.stringify(vm.runInContext('classifyFixedNativeKeyProductEpoch(pins)',ctx)));},
  recorded:pins=>recordedEqualsActual(pins,read,hash),
  context:ctx,
  old:vm.runInContext('FIRST_ENDING_NATIVE_KEY_PRODUCT_SHA256',ctx),
  placed:vm.runInContext('FIRST_ENDING_PLACED_ORDER_PRODUCT_SHA256',ctx),
  nativeAck:vm.runInContext('FIRST_ENDING_NATIVE_ACK_PRODUCT_SHA256',ctx),
  miniTimerPaint:vm.runInContext('FIRST_ENDING_MINI_TIMER_PAINT_PRODUCT_SHA256',ctx),
  mini6RenderAck:vm.runInContext('FIRST_ENDING_MINI6_RENDER_ACK_PRODUCT_SHA256',ctx),
  lockRenderAck:vm.runInContext('FIRST_ENDING_LOCK_RENDER_ACK_PRODUCT_SHA256',ctx),
  mini02RenderAck:vm.runInContext('FIRST_ENDING_MINI02_RENDER_ACK_PRODUCT_SHA256',ctx),
  nativeDryerInput:vm.runInContext('FIRST_ENDING_NATIVE_DRYER_INPUT_PRODUCT_SHA256',ctx),
  nativeFallingInput:vm.runInContext('FIRST_ENDING_NATIVE_FALLING_INPUT_PRODUCT_SHA256',ctx),
  nativeFallingHold:vm.runInContext('FIRST_ENDING_NATIVE_FALLING_HOLD_PRODUCT_SHA256',ctx),
  nativeSlatePointer:vm.runInContext('FIRST_ENDING_NATIVE_SLATE_POINTER_PRODUCT_SHA256',ctx),
  nativeMenuClock:vm.runInContext('FIRST_ENDING_NATIVE_MENU_CLOCK_PRODUCT_SHA256',ctx),
  nativeHelpPuzzle:vm.runInContext('FIRST_ENDING_NATIVE_HELP_PUZZLE_PRODUCT_SHA256',ctx),
  nativeWorldTouch:vm.runInContext('FIRST_ENDING_NATIVE_WORLD_TOUCH_PRODUCT_SHA256',ctx),
  nativeWallPointer:vm.runInContext('FIRST_ENDING_NATIVE_WALL_POINTER_PRODUCT_SHA256',ctx),
  nativeTerminalDryer:vm.runInContext('FIRST_ENDING_NATIVE_TERMINAL_DRYER_PRODUCT_SHA256',ctx),
  nativeDryerMixedInput:vm.runInContext('FIRST_ENDING_NATIVE_DRYER_MIXED_INPUT_PRODUCT_SHA256',ctx),
  nativeCursorMap:vm.runInContext('FIRST_ENDING_NATIVE_CURSOR_MAP_PRODUCT_SHA256',ctx),
  nativeHudAlpha:vm.runInContext('FIRST_ENDING_NATIVE_HUD_ALPHA_PRODUCT_SHA256',ctx),
  nativeMenuCovered:vm.runInContext('FIRST_ENDING_NATIVE_MENU_COVERED_PRODUCT_SHA256',ctx),
  nativeMenuShake:vm.runInContext('FIRST_ENDING_NATIVE_MENU_SHAKE_PRODUCT_SHA256',ctx),
  nativeMini1KeySlot:vm.runInContext('FIRST_ENDING_NATIVE_MINI1_KEY_SLOT_PRODUCT_SHA256',ctx),
  nativeMini1ReleaseOnce:vm.runInContext('FIRST_ENDING_NATIVE_MINI1_RELEASE_ONCE_PRODUCT_SHA256',ctx),
  nativeMini1ToolFrame:vm.runInContext('FIRST_ENDING_NATIVE_MINI1_TOOL_FRAME_PRODUCT_SHA256',ctx),
  nativeCursorKeyStep:vm.runInContext('FIRST_ENDING_NATIVE_CURSOR_KEY_STEP_PRODUCT_SHA256',ctx),
  nativeCursorKeyStepApp:vm.runInContext('FIRST_ENDING_NATIVE_CURSOR_KEY_STEP_SOURCE_SHA256',ctx)['src/app.js'],
  nativeSfxApp:vm.runInContext('FIRST_ENDING_NATIVE_SFX_POOL_SOURCE_SHA256',ctx)['src/app.js'],
  nativeRoomCameraApp:vm.runInContext('FIRST_ENDING_NATIVE_ROOM_CAMERA_SOURCE_SHA256',ctx)['src/app.js'],
  nativeMenuLiveApp:vm.runInContext('FIRST_ENDING_NATIVE_MENU_LIVE_SOURCE_SHA256',ctx)['src/app.js'],
  nativeQuitSaveRenderApp:vm.runInContext('FIRST_ENDING_NATIVE_QUIT_SAVE_RENDER_SOURCE_SHA256',ctx)['src/app.js'],
  apps:['FIRST_ENDING_SEGMENT_SOURCE_SHA256','FIRST_ENDING_CHOICE_LIFECYCLE_SOURCE_SHA256','FIRST_ENDING_PLACED_ORDER_SOURCE_SHA256','FIRST_ENDING_INT5_SOURCE_SHA256','FIRST_ENDING_NATIVE_ACK_SOURCE_SHA256','FIRST_ENDING_TEXTBOX_PROCEED_SOURCE_SHA256','FIRST_ENDING_MINI_LOADER_SOURCE_SHA256','FIRST_ENDING_MENU_TIMER_SOURCE_SHA256','FIRST_ENDING_MINI_TIMER_PAINT_SOURCE_SHA256','FIRST_ENDING_PACK4_SOURCE_SHA256','FIRST_ENDING_MENU_ENTRY_SOURCE_SHA256','FIRST_ENDING_MINI6_RENDER_ACK_SOURCE_SHA256','FIRST_ENDING_LOCK_RENDER_ACK_SOURCE_SHA256','FIRST_ENDING_MINI02_RENDER_ACK_SOURCE_SHA256','FIRST_ENDING_NATIVE_DRYER_INPUT_SOURCE_SHA256','FIRST_ENDING_NATIVE_FALLING_INPUT_SOURCE_SHA256']
   .map(name=>vm.runInContext(name,ctx)['src/app.js'])
   // Product epochs17/18 share epoch16's exact source/app.
   .concat(Array(2).fill(vm.runInContext('FIRST_ENDING_NATIVE_FALLING_INPUT_SOURCE_SHA256',ctx)['src/app.js']))
   .concat(vm.runInContext('FIRST_ENDING_NATIVE_MENU_CLOCK_SOURCE_SHA256',ctx)['src/app.js'])
   .concat(vm.runInContext('FIRST_ENDING_NATIVE_HELP_PUZZLE_SOURCE_SHA256',ctx)['src/app.js'])
   .concat(vm.runInContext('FIRST_ENDING_NATIVE_WORLD_TOUCH_SOURCE_SHA256',ctx)['src/app.js'])
   .concat(Array(2).fill(vm.runInContext('FIRST_ENDING_NATIVE_CREDITS_ALPHA_SOURCE_SHA256',ctx)['src/app.js']))
   .concat(vm.runInContext('FIRST_ENDING_NATIVE_TERMINAL_DRYER_SOURCE_SHA256',ctx)['src/app.js'])
   .concat(vm.runInContext('FIRST_ENDING_NATIVE_MENU_SKY_SOURCE_SHA256',ctx)['src/app.js'])
   .concat(vm.runInContext('FIRST_ENDING_NATIVE_USE_DATA_SOURCE_SHA256',ctx)['src/app.js'])
   .concat(vm.runInContext('FIRST_ENDING_NATIVE_PORTRAIT_FOCUS_SOURCE_SHA256',ctx)['src/app.js'])
   .concat(vm.runInContext('FIRST_ENDING_NATIVE_QUICKSAVE_PHASE_SOURCE_SHA256',ctx)['src/app.js'])
   .concat(vm.runInContext('FIRST_ENDING_NATIVE_QUIT_LOADER_SOURCE_SHA256',ctx)['src/app.js'])
   .concat(vm.runInContext('FIRST_ENDING_NATIVE_GAMEOVER_RETRY_SOURCE_SHA256',ctx)['src/app.js'])
   .concat(vm.runInContext('FIRST_ENDING_NATIVE_QUICKSAVE_TOUCH_SOURCE_SHA256',ctx)['src/app.js'])
   .concat(vm.runInContext('FIRST_ENDING_NATIVE_NEW_GAME_TICK_SOURCE_SHA256',ctx)['src/app.js'])
   .concat(vm.runInContext('FIRST_ENDING_NATIVE_HOST_CLOCK_SOURCE_SHA256',ctx)['src/app.js'])
   .concat(vm.runInContext('FIRST_ENDING_NATIVE_PLAYTIME_CAP_SOURCE_SHA256',ctx)['src/app.js'])
   .concat(vm.runInContext('FIRST_ENDING_NATIVE_FRESH_LOADER_SOURCE_SHA256',ctx)['src/app.js'])
   .concat(vm.runInContext('FIRST_ENDING_NATIVE_CREDITS_LOADER_SOURCE_SHA256',ctx)['src/app.js'])
   .concat(vm.runInContext('FIRST_ENDING_NATIVE_SPLASH_GAMMA_SOURCE_SHA256',ctx)['src/app.js'])
   .concat(vm.runInContext('FIRST_ENDING_NATIVE_TITLE_LOADER_SOURCE_SHA256',ctx)['src/app.js'])
   .concat(vm.runInContext('FIRST_ENDING_NATIVE_ROP6_INTEGRATION_SOURCE_SHA256',ctx)['src/app.js'])
   .concat(vm.runInContext('FIRST_ENDING_NATIVE_TITLE_PROCESS_GATE_SOURCE_SHA256',ctx)['src/app.js'])
   .concat(vm.runInContext('FIRST_ENDING_NATIVE_WORLD_TIMER_PROCESS_SOURCE_SHA256',ctx)['src/app.js'])
   .concat(vm.runInContext('FIRST_ENDING_NATIVE_CONTINUE_LOADER_SOURCE_SHA256',ctx)['src/app.js'])
   .concat(vm.runInContext('FIRST_ENDING_NATIVE_MAP_AUDIO_SOURCE_SHA256',ctx)['src/app.js'])
   .concat(vm.runInContext('FIRST_ENDING_NATIVE_CURSOR_MAP_SOURCE_SHA256',ctx)['src/app.js'])};
}
test('the newest reviewed app binds input/player-actions/helper to one reviewed product closure, from immutable commit blobs',()=>{
 const {pins,epoch}=assertReviewed(productGate(latestReviewedBytes),10);
 assert.equal(epoch.app_in_reviewed_epoch,true);
 assert.deepEqual(epoch.files_differing_from_latest_reviewed,[]);
 assert.deepEqual(Object.fromEntries(Array.from(pins,p=>[p.path,p.sha256])),{
  'src/app.js':'41bebbbc103699638d872cb79aa8dffbcaa1cd6b55c1a0b9f43f59e5d5c43431',
  'src/minigames/input.js':'5785dd70243245f140c63200d926605830b1ce8d2bb3679883ebf26d6bfb7269',
  'src/game/player-actions.js':'23ba026ac06c0fa1ec3c1991e1367bcffc4bdc05f35bccedc2edf9c896b7d2ad',
  'src/render/native-placed-order.js':'2c27d800f1dea7ce5dfa279c3d0c39a074437f673fda79224ae18f5a6bfdd792',
  'src/minigames/view.js':'5ff125153fb626aafd205cf75edecef8e12fe595af13f9784acf8ae98f7eb8e0',
  'src/minigames/controller.js':'1f52ded708f2ce268454174971c8895a9d39ad09784ea01e86aec95fbd4eb8cc',
  'src/minigames/session.js':'cb22a93026a6b695db2c7afed0820ab794192100783adcdb1e9db70bbdd21ded',
  'src/render/renderer.js':'e37466a0452f6581a6765ba7e439d4f73f2e16edc7bea323c32d7d8227ff8307',
  'src/game/native-direction-key.js':'c9236dbd388d256b92e476e12e5f119f7e192925edaf27501f2cdbe047a3c888',
  'src/render/native-cursor.js':'f1a559d689a14767b211a300253283d23daaf9d0081c663f0705661e2b51d44a',
 });
});
test('the working-tree modular entry and product closure are recorded with their actual hashes, reviewed or unreviewed, never rejected',()=>{
 // No constant hash of the live modular Pack-1 entry: any routine entry edit changes it, and an edit is a labelled record, not a failure.
 const readLive=p=>{const rel=path.relative('/fixture',p).split(path.sep).join('/');try{return fs.readFileSync(path.resolve(root,rel));}catch(error){if(rel==='src/render/renderer.js'&&error.code==='ENOENT')return commitBytes(LATEST_REVIEWED_COMMIT,rel);throw error;}};
 const g=productGate(readLive,sha,modularHost);
 const pins=g.run(),epoch=g.epoch(pins);
 assert.equal(pins[0].path,MODULAR_HOST_ENTRY);assert.ok(g.recorded(pins),'recorded hashes are the actual working-tree hashes');
 assert.ok(['reviewed','unreviewed'].includes(epoch.status));
 if(epoch.status==='reviewed')assert.equal(epoch.app_in_reviewed_epoch,true);
 else assert.ok(Array.isArray(epoch.files_differing_from_latest_reviewed));
});

test('cursor key-step app with every old movement helper or mixed product partner is unreviewed',()=>{
 const fixture=productGate(()=>Buffer.alloc(0)),current=fixture.nativeCursorKeyStep;
 const read=p=>Buffer.from(path.relative('/fixture',p).split(path.sep).join('/'));
 const select=key=>key==='src/app.js'?fixture.nativeCursorKeyStepApp:current[key];
 assertReviewed(productGate(read,b=>select(b.toString())),8);
 for(const changed of ['src/app.js',...Object.keys(current)]){
  assertUnreviewed(productGate(read,b=>b.toString()===changed?'0'.repeat(64):select(b.toString())));
 }
 const borrowed=assertUnreviewed(productGate(read,b=>b.toString()==='src/game/player-actions.js'
  ?fixture.nativeMini1ToolFrame[b.toString()]:select(b.toString())));
 assert.equal(borrowed.pins.find(p=>p.path==='src/game/player-actions.js').sha256,fixture.nativeMini1ToolFrame['src/game/player-actions.js'],'the borrowed partner is recorded, not hidden');
});

test('quit-save Render app admits only its complete current product tuple',()=>{
 const fixture=productGate(()=>Buffer.alloc(0)),current=fixture.nativeMini1ToolFrame;
 const read=p=>Buffer.from(path.relative('/fixture',p).split(path.sep).join('/'));
 const select=key=>key==='src/app.js'?fixture.nativeQuitSaveRenderApp:current[key];
 assertReviewed(productGate(read,b=>select(b.toString())),8);
 for(const changed of ['src/app.js',...Object.keys(current)]){
  assertUnreviewed(productGate(read,b=>b.toString()===changed?'0'.repeat(64):select(b.toString())));
 }
 for(const previous of [fixture.nativeMenuShake,fixture.nativeMini1KeySlot,fixture.nativeMini1ReleaseOnce]){
  for(const key of ['src/minigames/view.js','src/minigames/controller.js']){
   if(previous[key]===current[key])continue;
   assertUnreviewed(productGate(read,b=>b.toString()===key?previous[key]:select(b.toString())));
  }
 }
});

test('historical 560c23137 menu-entry source and product closure remain independently reviewed',()=>{
 const read=p=>Buffer.from(menuEntryShow(path.relative('/fixture',p).split(path.sep).join('/')),'utf8');
 const pins=assertReviewed(gate(read),7).pins, productPins=assertReviewed(productGate(read),6).pins;
 assert.equal(pins.find(p=>p.path==='src/app.js').sha256,'1c45ba2e7bb7b7fd95c456cb8f64138f8ed3c35dfd01beb8eedef4d3f39f6d88');
 assert.equal(pins.find(p=>p.path==='src/game/vm.js').sha256,PACK4_VM_SHA);
 assert.equal(productPins.find(p=>p.path==='src/minigames/view.js').sha256,'4094133f13d74436a636b899c5fc98578692cf4e90345df7a4c53c64b0b55c6d');
 assert.equal(productPins.find(p=>p.path==='src/minigames/controller.js').sha256,'2a61fe28e69ce4a2aba6f2369f8b6cec9eb7242571d56863f7e13ccfb57a61a5');
});
test('all forty-three historical app variants select their entire product closure, never a per-file union',()=>{
 for(let i=0;i<43;i++){
  let g;g=productGate(p=>Buffer.from(path.relative('/fixture',p).split(path.sep).join('/')),
   b=>b.toString()==='src/app.js'?g.apps[i]:(i>=35?g.nativeDryerMixedInput:i>=23?g.nativeTerminalDryer:i===22?g.nativeWallPointer:i>=20?g.nativeWorldTouch:i===19?g.nativeHelpPuzzle:i===18?g.nativeMenuClock:i===17?g.nativeSlatePointer:i===16?g.nativeFallingHold:i===15?g.nativeFallingInput:i===14?g.nativeDryerInput:i===13?g.mini02RenderAck:i===12?g.lockRenderAck:i===11?g.mini6RenderAck:i>=8?g.miniTimerPaint:i>=4?g.nativeAck:i>=2?g.placed:g.old)[b.toString()]);
  assertReviewed(g,i>=13?7:i>=8?6:i>=2?4:3);
 }
});

test('cursor-map app requires its complete eight-file product tuple including the synchronous renderer',()=>{
 const fixture=productGate(()=>Buffer.alloc(0));
 assert.equal(fixture.apps.length,44);
 const expected=fixture.nativeCursorMap;
 const read=p=>Buffer.from(path.relative('/fixture',p).split(path.sep).join('/'));
 const makeGate=changed=>productGate(read,b=>{
  const key=b.toString();
  return key===changed?'0'.repeat(64):key==='src/app.js'?fixture.apps[43]:expected[key];
 });
 const {pins}=assertReviewed(makeGate(null),8);
 assert.deepEqual(Array.from(pins,p=>p.path),['src/app.js',...Object.keys(expected)]);
 for(const changed of ['src/app.js',...Object.keys(expected)]) {
  assertUnreviewed(makeGate(changed));
 }
 const oldRenderer=execFileSync('git',['show','26d8ddcc9:src/render/renderer.js'],
  {cwd:root,windowsHide:true,maxBuffer:16*1024*1024});
 assert.notEqual(sha(oldRenderer),expected['src/render/renderer.js']);
 // The newest reviewed app/product bytes (immutable commit) with only the pre-cursor renderer swapped in.
 const actual=p=>{
  const rel=path.relative('/fixture',p).split(path.sep).join('/');
  return rel==='src/render/renderer.js'?oldRenderer:commitBytes(LATEST_REVIEWED_COMMIT,rel);
 };
 const swapped=assertUnreviewed(productGate(actual));
 assert.equal(swapped.pins.find(p=>p.path==='src/render/renderer.js').sha256,sha(oldRenderer),'the old renderer is recorded, not hidden');
});

test('the unchanged cursor app admits both complete old and native-HUD renderer tuples only',()=>{
 const fixture=productGate(()=>Buffer.alloc(0));
 const old=fixture.nativeCursorMap,current=fixture.nativeHudAlpha;
 assert.deepEqual(Object.keys(old),Object.keys(current));
 assert.deepEqual(Object.keys(old).filter(key=>old[key]!==current[key]),['src/render/renderer.js']);
 assert.equal(old['src/render/renderer.js'],'76d63e1efdbc36aa2b28da708fd658a2377de6f69747bf4610b9b63ea169ddcf');
 const read=p=>Buffer.from(path.relative('/fixture',p).split(path.sep).join('/'));
 for(const epoch of [old,current]) {
  const select=(key,changed=null)=>key===changed?'0'.repeat(64):key==='src/app.js'?fixture.apps[43]:epoch[key];
  const {pins}=assertReviewed(productGate(read,b=>select(b.toString())),8);
  for(const pin of pins)assert.equal(pin.sha256,select(pin.path));
  for(const changed of Object.keys(epoch)) {
   assertUnreviewed(productGate(read,b=>select(b.toString(),changed)));
  }
 }
 // Keeping the prior renderer is intentional; arbitrary or historical
 // pre-cursor renderer hashes do not become a per-file allowlist.
 const previousApp=fixture.apps[42];
 assert.notEqual(previousApp,fixture.apps[43]);
});

test('credits-loader app requires the latest complete dryer controller/session pair',()=>{
 for(const appIndex of [35,36,37,38,39,40,41,42])for(let mask=0;mask<4;mask++){
  let g;g=productGate(p=>Buffer.from(path.relative('/fixture',p).split(path.sep).join('/')),b=>{
   const key=b.toString();if(key==='src/app.js')return g.apps[appIndex];
   const useNew=key==='src/minigames/controller.js'?(mask&1):key==='src/minigames/session.js'?(mask&2):true;
   return (useNew?g.nativeDryerMixedInput:g.nativeTerminalDryer)[key];
  });
  if(mask===3)assertReviewed(g,7);
  else assertUnreviewed(g);
 }
});

test('native SFX app requires the current HUD tuple and rejects the old renderer or unknown partner',()=>{
 const fixture=productGate(()=>Buffer.alloc(0)),expected=fixture.nativeHudAlpha;
 const read=p=>Buffer.from(path.relative('/fixture',p).split(path.sep).join('/'));
 const select=(key,changed=null)=>key===changed?'0'.repeat(64):key==='src/app.js'?fixture.nativeSfxApp:expected[key];
 const {pins}=assertReviewed(productGate(read,b=>select(b.toString())),8);
 assert.deepEqual(Array.from(pins,p=>p.path),['src/app.js',...Object.keys(expected)]);
 for(const pin of pins)assert.equal(pin.sha256,select(pin.path));
 for(const changed of ['src/app.js',...Object.keys(expected)]){
  assertUnreviewed(productGate(read,b=>select(b.toString(),changed)));
 }
 const oldRenderer=assertUnreviewed(productGate(read,b=>b.toString()==='src/render/renderer.js'
  ?fixture.nativeCursorMap[b.toString()]:select(b.toString())));
 assert.equal(oldRenderer.pins.find(p=>p.path==='src/render/renderer.js').sha256,fixture.nativeCursorMap['src/render/renderer.js'],'the old renderer is recorded, not hidden');
});
test('room camera apps admit only the current HUD tuple and keep historical SFX admitted',()=>{
 const fixture=productGate(()=>Buffer.alloc(0)),expected=fixture.nativeHudAlpha;
 const read=p=>Buffer.from(path.relative('/fixture',p).split(path.sep).join('/'));
 for(const app of [fixture.nativeRoomCameraApp,fixture.nativeSfxApp]){
  const select=key=>key==='src/app.js'?app:expected[key];
  assertReviewed(productGate(read,b=>select(b.toString())),8);
  for(const changed of Object.keys(expected)){
   assertUnreviewed(productGate(read,b=>b.toString()===changed?'0'.repeat(64):select(b.toString())));
  }
  const oldRenderer=assertUnreviewed(productGate(read,b=>b.toString()==='src/render/renderer.js'
  ?fixture.nativeCursorMap[b.toString()]:select(b.toString())));
 assert.equal(oldRenderer.pins.find(p=>p.path==='src/render/renderer.js').sha256,fixture.nativeCursorMap['src/render/renderer.js'],'the old renderer is recorded, not hidden');
 }
});
test('only live menu app admits complete HUD, covered-badge and shake tuples, never unknown partners',()=>{
 const fixture=productGate(()=>Buffer.alloc(0));
 const old=fixture.nativeHudAlpha,covered=fixture.nativeMenuCovered,current=fixture.nativeMenuShake;
 for(const epoch of [covered,current])assert.deepEqual(Object.keys(old).filter(key=>old[key]!==epoch[key]),['src/render/renderer.js']);
 const read=p=>Buffer.from(path.relative('/fixture',p).split(path.sep).join('/'));
 for(const epoch of [old,covered,current]){
  const select=key=>key==='src/app.js'?fixture.nativeMenuLiveApp:epoch[key];
  const {pins}=assertReviewed(productGate(read,b=>select(b.toString())),8);
  for(const pin of pins)assert.equal(pin.sha256,select(pin.path));
  for(const changed of ['src/app.js',...Object.keys(epoch)]){
   assertUnreviewed(productGate(read,b=>b.toString()===changed?'0'.repeat(64):select(b.toString())));
  }
 }
 for(const app of [fixture.nativeRoomCameraApp,fixture.nativeSfxApp,fixture.apps[43]])for(const epoch of [covered,current]){
  const select=key=>key==='src/app.js'?app:epoch[key];
  assertUnreviewed(productGate(read,b=>select(b.toString())));
 }
 const olderRenderer=productGate(read,b=>b.toString()==='src/app.js'?fixture.nativeMenuLiveApp:fixture.nativeCursorMap[b.toString()]);
 assertUnreviewed(olderRenderer);
});

test('mini1 key-slot input requires its complete controller/view pair and current renderer on the live-menu app',()=>{
 const fixture=productGate(()=>Buffer.alloc(0)),old=fixture.nativeMenuShake,current=fixture.nativeMini1KeySlot;
 assert.deepEqual(Object.keys(old).filter(key=>old[key]!==current[key]),['src/minigames/view.js','src/minigames/controller.js']);
 const read=p=>Buffer.from(path.relative('/fixture',p).split(path.sep).join('/'));
 for(let mask=0;mask<4;mask++){
  const select=key=>key==='src/app.js'?fixture.nativeMenuLiveApp
   :key==='src/minigames/controller.js'?(mask&1?current:old)[key]
   :key==='src/minigames/view.js'?(mask&2?current:old)[key]:current[key];
  const mixed=productGate(read,b=>select(b.toString()));
  if(mask===0||mask===3)assertReviewed(mixed,8);
  else assertUnreviewed(mixed);
 }
 const select=key=>key==='src/app.js'?fixture.nativeMenuLiveApp:current[key];
 for(const changed of ['src/app.js',...Object.keys(current)]){
  assertUnreviewed(productGate(read,b=>b.toString()===changed?'0'.repeat(64):select(b.toString())));
 }
 for(const renderer of [fixture.nativeHudAlpha,fixture.nativeMenuCovered,fixture.nativeCursorMap]){
  assertUnreviewed(productGate(read,b=>b.toString()==='src/render/renderer.js'?renderer[b.toString()]:select(b.toString())));
 }
 for(const app of [fixture.nativeRoomCameraApp,fixture.nativeSfxApp,...fixture.apps]){
  assertUnreviewed(productGate(read,b=>b.toString()==='src/app.js'?app:current[b.toString()]));
 }
});

test('mini1 release-once view keeps the observed key-slot tuple and rejects borrowed partners',()=>{
 const fixture=productGate(()=>Buffer.alloc(0)),old=fixture.nativeMini1KeySlot,current=fixture.nativeMini1ReleaseOnce;
 assert.deepEqual(Object.keys(old).filter(key=>old[key]!==current[key]),['src/minigames/view.js']);
 const read=p=>Buffer.from(path.relative('/fixture',p).split(path.sep).join('/'));
 for(const epoch of [old,current]){
  const select=key=>key==='src/app.js'?fixture.nativeMenuLiveApp:epoch[key];
  assertReviewed(productGate(read,b=>select(b.toString())),8);
 }
 const select=key=>key==='src/app.js'?fixture.nativeMenuLiveApp:current[key];
 for(const changed of ['src/app.js',...Object.keys(current)]){
  assertUnreviewed(productGate(read,b=>b.toString()===changed?'0'.repeat(64):select(b.toString())));
 }
 for(const changed of ['src/minigames/controller.js','src/render/renderer.js','src/minigames/session.js']){
  const oldPartner=changed==='src/render/renderer.js'?fixture.nativeHudAlpha:fixture.nativeTerminalDryer;
  assertUnreviewed(productGate(read,b=>b.toString()===changed?oldPartner[changed]:select(b.toString())));
 }
 for(const app of [fixture.nativeRoomCameraApp,fixture.nativeSfxApp,...fixture.apps]){
  assertUnreviewed(productGate(read,b=>b.toString()==='src/app.js'?app:current[b.toString()]));
 }
});

test('mini1 tool-frame revision admits its complete pair without mixing previously observed closures',()=>{
 const fixture=productGate(()=>Buffer.alloc(0)),old=fixture.nativeMini1ReleaseOnce,current=fixture.nativeMini1ToolFrame;
 assert.deepEqual(Object.keys(old).filter(key=>old[key]!==current[key]),['src/minigames/view.js','src/minigames/controller.js']);
 const read=p=>Buffer.from(path.relative('/fixture',p).split(path.sep).join('/'));
 for(const previous of [fixture.nativeMenuShake,fixture.nativeMini1KeySlot,old])for(let mask=0;mask<4;mask++){
  const select=key=>key==='src/app.js'?fixture.nativeMenuLiveApp
   :key==='src/minigames/controller.js'?(mask&1?current:previous)[key]
   :key==='src/minigames/view.js'?(mask&2?current:previous)[key]:current[key];
  const mixed=productGate(read,b=>select(b.toString()));
  if(mask===0||mask===3)assertReviewed(mixed,8);
  else assertUnreviewed(mixed);
 }
 const select=key=>key==='src/app.js'?fixture.nativeMenuLiveApp:current[key];
 for(const changed of ['src/app.js',...Object.keys(current)]){
  assertUnreviewed(productGate(read,b=>b.toString()===changed?'0'.repeat(64):select(b.toString())));
 }
 for(const renderer of [fixture.nativeHudAlpha,fixture.nativeMenuCovered,fixture.nativeCursorMap]){
  assertUnreviewed(productGate(read,b=>b.toString()==='src/render/renderer.js'?renderer[b.toString()]:select(b.toString())));
 }
 for(const app of [fixture.nativeRoomCameraApp,fixture.nativeSfxApp,...fixture.apps]){
  assertUnreviewed(productGate(read,b=>b.toString()==='src/app.js'?app:current[b.toString()]));
 }
});

test('the credits app admits complete wall tuples, never mixed controller/view partners',()=>{
 for(let mask=0;mask<4;mask++){
  let g;g=productGate(p=>Buffer.from(path.relative('/fixture',p).split(path.sep).join('/')),b=>{
   const key=b.toString();if(key==='src/app.js')return g.apps[22];
   const useNew=key==='src/minigames/controller.js'?(mask&1):key==='src/minigames/view.js'?(mask&2):true;
   return (useNew?g.nativeWallPointer:g.nativeWorldTouch)[key];
  });
  if(mask===0||mask===3)assertReviewed(g,7);
  else assertUnreviewed(g);
 }
});

test('terminal/dryer app requires its new session and complete wall pointer pair',()=>{
 // Preserve both historical credits tuples, but do not let either app borrow
 // the other session or let the new app borrow an older controller/view.
 for(const mode of ['current','new-app-old-session','old-app-new-session','old-controller','old-view']){
  let g;g=productGate(p=>Buffer.from(path.relative('/fixture',p).split(path.sep).join('/')),b=>{
   const key=b.toString();
   if(key==='src/app.js')return g.apps[mode==='old-app-new-session'?22:23];
   if(mode==='new-app-old-session'&&key==='src/minigames/session.js')return g.nativeWallPointer[key];
   if((mode==='old-controller'&&key==='src/minigames/controller.js')||
      (mode==='old-view'&&key==='src/minigames/view.js'))return g.nativeWorldTouch[key];
   return g.nativeTerminalDryer[key];
  });
  if(mode==='current')assertReviewed(g,7);
  else assertUnreviewed(g);
 }
});

test('mixed-input dryer shares only the fresh-loader app and admits two complete controller/session tuples',()=>{
 for(let mask=0;mask<4;mask++){
  let g;g=productGate(p=>Buffer.from(path.relative('/fixture',p).split(path.sep).join('/')),b=>{
   const key=b.toString();if(key==='src/app.js')return g.apps[34];
   const useNew=key==='src/minigames/controller.js'?(mask&1):key==='src/minigames/session.js'?(mask&2):true;
   return (useNew?g.nativeDryerMixedInput:g.nativeTerminalDryer)[key];
  });
  if(mask===0||mask===3)assertReviewed(g,7);
  else assertUnreviewed(g);
 }
 for(let i=23;i<34;i++){
  let g;g=productGate(p=>Buffer.from(path.relative('/fixture',p).split(path.sep).join('/')),
   b=>b.toString()==='src/app.js'?g.apps[i]:g.nativeDryerMixedInput[b.toString()]);
  assertUnreviewed(g);
 }
 const fixture=productGate(()=>Buffer.alloc(0));
 for(const changed of Object.keys(fixture.nativeDryerMixedInput)){
  let g;g=productGate(p=>Buffer.from(path.relative('/fixture',p).split(path.sep).join('/')),
   b=>b.toString()==='src/app.js'?g.apps[34]:b.toString()===changed?'0'.repeat(64):g.nativeDryerMixedInput[b.toString()]);
  assertUnreviewed(g);
 }
});

test('INT5 exact transition retains every other ordered app statement, without executing imports',()=>{
 const before=execFileSync('git',['show','c26347b6931142a58f3c75ca27e517584ad0f691:src/app.js'],
  {cwd:root,windowsHide:true,maxBuffer:8*1024*1024,encoding:'utf8'});
 const after=execFileSync('git',['show','f027a39b62614d23c0d71be0ef7ef16f6e5ca32d:src/app.js'],
  {cwd:root,windowsHide:true,maxBuffer:8*1024*1024,encoding:'utf8'});
 assert.equal(sha(after),INT5_APP_SHA,'Historical INT5 transition remains independently pinned');
 const proof=reviewInt5AppTransition(before,after);
 assert.ok(proof.unchanged_ordered_top_level_statements>100);
 assert.equal(proof.runtime_execution,false); assert.equal(proof.full_pack_parity,false);
 assert.throws(()=>reviewInt5AppTransition(before,after+'\n'),/Reviewed INT5 app required/);
 assert.throws(()=>reviewInt5AppTransition(before+'\n',after),/Reviewed pre-integration app required/);
});

test('historical pack-4 native-frame port changes only its imports/entry and adds eventWouldFire',()=>{
 const before=gitShow('src/app.js');
 const after=execFileSync('git',['show','5ab76f4cf50e6a5487a7fad030761d2f9d2e44a7:src/app.js'],
   {cwd:root,windowsHide:true,maxBuffer:8*1024*1024,encoding:'utf8'});
 const proof=reviewPack4AppTransition(before,after);
 assert.equal(proof.scope,'ONLY_ROP4_IMPORTS_AND_startRoP4');
 assert.ok(proof.unchanged_ordered_top_level_statements>700,'every ROP1/other-pack statement is the same bytes in the same order');
 assert.equal(proof.runtime_execution,false); assert.equal(proof.full_pack_parity,false);
 assert.throws(()=>reviewPack4AppTransition(before,after+'\n'),/Reviewed pack-4 app required/);
 assert.throws(()=>reviewPack4AppTransition(before+'\n',after),/Reviewed master app required/);
 const vmBefore=gitShow('src/game/vm.js');
 const vmAfter=menuEntryShow('src/game/vm.js');
 const vmProof=reviewPack4VmTransition(vmBefore,vmAfter);
 assert.equal(vmProof.added_member.name,'eventWouldFire');
 assert.ok(vmProof.unchanged_class_members>=88);
 assert.throws(()=>reviewPack4VmTransition(vmBefore,vmAfter+'\n'),/Reviewed pack-4 vm required/);
 assert.throws(()=>reviewPack4VmTransition(vmBefore+'\n',vmAfter),/Reviewed master vm required/);
 // no ROP1 page code reaches the added probe: the master app never names it, every retained statement is master's bytes, so the only
 // reader is the changed pack-4 host function
 assert.equal(before.includes('eventWouldFire'),false);
 assert.ok(after.includes('eventWouldFire'));
});

test('Pack4 merge preserves every other ordered statement of the reviewed menu-input correction',()=>{
 const before=execFileSync('git',['show','f98682baa94f07dedeb7d089dcfb7d0a87d11554:src/app.js'],
   {cwd:root,windowsHide:true,maxBuffer:8*1024*1024,encoding:'utf8'});
 const after=menuEntryShow('src/app.js');
 assert.equal(sha(before),'d37be47e2ff588eb1f20cd3143b2d7d8c369eba07608609a272bfb31a3ff14a1');
 assert.equal(sha(after),'1c45ba2e7bb7b7fd95c456cb8f64138f8ed3c35dfd01beb8eedef4d3f39f6d88');
 const retained=text=>parse(text,{ecmaVersion:'latest',sourceType:'module'}).body
   .filter(n=>!(n.type==='ImportDeclaration'&&/\/rop4\//.test(n.source.value))
     &&!(n.type==='FunctionDeclaration'&&n.id.name==='startRoP4'))
   .map(n=>({type:n.type,text:text.slice(n.start,n.end)}));
 assert.deepEqual(retained(after),retained(before));
 assert.equal(retained(after).length,760);
});
test('ACK app and VM mixed with the older epoch are unreviewed in either direction',()=>{
 for(const oldVm of [true,false]){
  let old,ack;const {g}=synthetic(key=>((key==='src/game/vm.js')===oldVm?old:ack)[key]);
  old=g.integrated;ack=g.nativeAck;
  assertUnreviewed(g);
 }
});

test('ACK facade mixed with an older app or vice versa is unreviewed',()=>{
 for(const newApp of [true,false]){
  let g;g=productGate(p=>Buffer.from(path.relative('/fixture',p).split(path.sep).join('/')),b=>{
   const key=b.toString();
   if(key==='src/app.js')return g.apps[newApp?4:3];
   return (newApp?g.placed:g.nativeAck)[key];
  });
  assertUnreviewed(g);
 }
});

test('native mini6 Render ACK host and loader7 VM form one complete source epoch',()=>{
 for(const oldVm of [true,false]){
  let old,current;const {g}=synthetic(key=>((key==='src/game/vm.js')===oldVm?old:current)[key]);
  old=g.menuEntry;current=g.mini6RenderAck;
  assertUnreviewed(g);
 }
});

test('native mini6 app, view and controller admit only their two whole historical/current closures',()=>{
 for(let mask=0;mask<8;mask++){
  let g;g=productGate(p=>Buffer.from(path.relative('/fixture',p).split(path.sep).join('/')),b=>{
   const key=b.toString();
   if(key==='src/app.js')return g.apps[(mask&1)?11:10];
   const useNew=key==='src/minigames/view.js'?(mask&2):key==='src/minigames/controller.js'?(mask&4):true;
   return (useNew?g.mini6RenderAck:g.miniTimerPaint)[key];
  });
  if(mask===0||mask===7)assertReviewed(g,6);
  else assertUnreviewed(g);
 }
});

test('native mini6 product records unknown hashes for every closure partner as unreviewed, without overrides',()=>{
 const fixture=productGate(()=>Buffer.alloc(0));
 for(const changed of Object.keys(fixture.mini6RenderAck)){
  let g;g=productGate(p=>Buffer.from(path.relative('/fixture',p).split(path.sep).join('/')),b=>{
   const key=b.toString();
   return key==='src/app.js'?g.apps[11]:key===changed?'0'.repeat(64):g.mini6RenderAck[key];
  });
  assertUnreviewed(g);
 }
});

function assertMiniExitHelpersRetained(app){
 const manifest=extractNormalAppClosure(app);
 const declarations=parse(app,{ecmaVersion:'latest',sourceType:'module'}).body;
 const functions=new Map(declarations.filter(n=>n.type==='FunctionDeclaration').map(n=>[n.id.name,app.slice(n.start,n.end)]));
 for(const name of ['onMiniExit','miniExitDeliveryIsCurrent','retainMiniExitSurface']){
  assert.ok(functions.has(name),`Actual app must retain ${name}`);
 }
 const dependencies=freeNames(functions.get('onMiniExit'));
 assert.ok(dependencies.includes('miniExitDeliveryIsCurrent'));
 assert.ok(dependencies.includes('retainMiniExitSurface'));
 assert.ok(!manifest.functions.some(fn=>fn.name==='onMiniExit'),'Boot metadata must not be mistaken for the runtime full-app module');
 assert.equal(manifest.source_sha256,sha(app),'the manifest records the actual hash of the app it compiled');
}
test('the newest reviewed app retains both mini-exit helpers while boot-only metadata excludes mini execution',()=>{
 const app=latestReviewedBytes('/fixture/src/app.js').toString('utf8');
 assert.equal(sha(app),'41bebbbc103699638d872cb79aa8dffbcaa1cd6b55c1a0b9f43f59e5d5c43431');
 assertMiniExitHelpersRetained(app);
});
const MINI_EXIT_LANE='src/packs/rop1/host/minigames.js';
function assertModularMiniExitHelpersRetained(lane,app){
 assert.ok(ROP1_HOST_FILES.includes(lane),'the modular mini-exit lane is part of the canonical Pack-1 host corpus');
 const declarations=parse(app,{ecmaVersion:'latest',sourceType:'module'}).body;
 const functions=new Map(declarations.filter(n=>n.type==='FunctionDeclaration').map(n=>[n.id.name,app.slice(n.start,n.end)]));
 for(const name of ['onMiniExit','miniExitDeliveryIsCurrent','retainMiniExitSurface']){
  assert.ok(functions.has(name),`Actual modular host lane must retain ${name}`);
 }
 const dependencies=freeNames(functions.get('onMiniExit'));
 assert.ok(dependencies.includes('miniExitDeliveryIsCurrent'));
 // The lane routes staged retention through its named before-resolve helper, which calls retainMiniExitSurface itself.
 assert.ok(dependencies.includes('rop1RetainMiniExitBeforeResolve'));
 assert.ok(freeNames(functions.get('rop1RetainMiniExitBeforeResolve')).includes('retainMiniExitSurface'));
 // The same lane compiles as source metadata with the runtime mini owner excluded from boot units.
 const manifest=extractNormalAppClosure([{path:lane,source:app}],{roots:['onMiniExit'],includeRegistrations:false});
 const closure=manifest.modules[0].closure;
 assert.ok(closure.excluded.includes('onMiniExit'),'Boot metadata must not be mistaken for the runtime full-app module');
 assert.ok(!closure.functions.some(fn=>fn.name==='onMiniExit'));
 assert.equal(manifest.modules[0].source_sha256,sha(app),'the manifest records the actual hash of the source it compiled');
}
test('the working-tree modular host retains both mini-exit helpers; its hash is recorded, not pinned',()=>{
 assertModularMiniExitHelpersRetained(MINI_EXIT_LANE,fs.readFileSync(path.join(root,MINI_EXIT_LANE),'utf8'));
});

test('historical V18 mini6-only source and controller remain pinned independently',()=>{
 const read=p=>execFileSync('git',['show',`5e2e4201ae82127b9d2d4ae11cd45936501dbe17:${path.relative('/fixture',p).split(path.sep).join('/')}`],
   {cwd:root,windowsHide:true,maxBuffer:16*1024*1024});
 assertReviewed(gate(read),7);
 const {pins}=assertReviewed(productGate(read),6);
 assert.equal(pins.find(p=>p.path==='src/app.js').sha256,'db939189c486cd204e86150286ab1c84b582c5a6e7cdc2bd704d66c5acf0512a');
 assert.equal(pins.find(p=>p.path==='src/minigames/controller.js').sha256,'5ce506cbc069c72313910b3435ba0f74e99a09e3da693442c4c63d8f1209983c');
});

test('ID4/5/6 lock epoch mixing old/new app and controller in both directions is unreviewed',()=>{
 for(let mask=0;mask<4;mask++){
  let g;g=productGate(p=>Buffer.from(path.relative('/fixture',p).split(path.sep).join('/')),b=>{
   const key=b.toString();if(key==='src/app.js')return g.apps[(mask&1)?12:11];
   return (key==='src/minigames/controller.js'&&!(mask&2)?g.mini6RenderAck:g.lockRenderAck)[key];
  });
  if(mask===0||mask===3)assertReviewed(g,6);
  else assertUnreviewed(g);
 }
});

test('ID4/5/6 current product records unknown hashes for every closure partner as unreviewed before boot',()=>{
 const fixture=productGate(()=>Buffer.alloc(0));
 for(const changed of Object.keys(fixture.lockRenderAck)){
  let g;g=productGate(p=>Buffer.from(path.relative('/fixture',p).split(path.sep).join('/')),b=>{
   const key=b.toString();return key==='src/app.js'?g.apps[12]:key===changed?'0'.repeat(64):g.lockRenderAck[key];
  });
  assertUnreviewed(g);
 }
});
test('historical ff48 lock source and product remain independently reviewed from Git bytes',()=>{
 const read=p=>execFileSync('git',['show',`ff48fb333:${path.relative('/fixture',p).split(path.sep).join('/')}`],
   {cwd:root,windowsHide:true,maxBuffer:16*1024*1024});
 const pins=assertReviewed(gate(read),7).pins, productPins=assertReviewed(productGate(read),6).pins;
 assert.equal(pins.find(p=>p.path==='src/app.js').sha256,'1ce1364a6042cb4d3dc1a316da4aa2efe19e4d638eafda8c6ef22361d4e7a506');
 assert.equal(productPins.find(p=>p.path==='src/minigames/controller.js').sha256,'37221b8f2e008688f0b06924a2b3b527d882d83c30d10939cad5db4d74178283');
 assert.ok(!productPins.some(p=>p.path==='src/minigames/session.js'),'Historical closure never pinned session');
});

test('ID0/2 current app and VM with every older source partner are unreviewed in either direction',()=>{
 for(const name of ['baseline','current','placed','integrated','nativeAck','textboxProceed','miniLoader','menuTimer','miniTimerPaint','pack4','menuEntry','mini6RenderAck','lockRenderAck']){
  for(const oldVm of [true,false]){
   let old,current;const {g}=synthetic(key=>((key==='src/game/vm.js')===oldVm?old:current)[key]);
   old=g[name];current=g.mini02RenderAck;
   assertUnreviewed(g);
  }
 }
});

test('every historical product closure records an unknown app or any actually pinned partner as unreviewed',()=>{
 for(let i=0;i<43;i++){
  const fixture=productGate(()=>Buffer.alloc(0));
  const expected=i>=35?fixture.nativeDryerMixedInput:i>=23?fixture.nativeTerminalDryer:i===22?fixture.nativeWallPointer:i>=20?fixture.nativeWorldTouch:i===19?fixture.nativeHelpPuzzle:i===18?fixture.nativeMenuClock:i===17?fixture.nativeSlatePointer:i===16?fixture.nativeFallingHold:i===15?fixture.nativeFallingInput:i===14?fixture.nativeDryerInput:i===13?fixture.mini02RenderAck:i===12?fixture.lockRenderAck:i===11?fixture.mini6RenderAck:i>=8?fixture.miniTimerPaint:i>=4?fixture.nativeAck:i>=2?fixture.placed:fixture.old;
  for(const changed of ['src/app.js',...Object.keys(expected)]){
   let g;g=productGate(p=>Buffer.from(path.relative('/fixture',p).split(path.sep).join('/')),b=>{
    const key=b.toString();if(key===changed)return '0'.repeat(64);
    if(key==='src/app.js')return g.apps[i];return expected[key];
   });
   assertUnreviewed(g);
  }
 }
});

test('ID0/2 app, view and controller borrowing the historical lock closure in either direction are unreviewed',()=>{
 for(let mask=0;mask<8;mask++){
  let g;g=productGate(p=>Buffer.from(path.relative('/fixture',p).split(path.sep).join('/')),b=>{
   const key=b.toString();if(key==='src/app.js')return g.apps[(mask&1)?13:12];
   const useNew=key==='src/minigames/view.js'?(mask&2):key==='src/minigames/controller.js'?(mask&4):true;
   return (useNew?g.mini02RenderAck:g.lockRenderAck)[key];
  });
  if(mask===0||mask===7)assertReviewed(g,mask===7?7:6);
  else assertUnreviewed(g);
 }
});

test('the newest reviewed app with an old view, controller or session as its single borrowed partner is unreviewed',()=>{
 for(const commit of ['560c23137a3aa9376d9adecf2d7b5affa113f765','5e2e4201ae82127b9d2d4ae11cd45936501dbe17','ff48fb333']){
  for(const changed of ['src/minigames/view.js','src/minigames/controller.js','src/minigames/session.js']){
   const old=commitBytes(commit,changed);
   const current=commitBytes(LATEST_REVIEWED_COMMIT,changed);assert.notEqual(sha(old),sha(current),'Fixture must actually replace one pinned byte source');
   const read=p=>{const rel=path.relative('/fixture',p).split(path.sep).join('/');return rel===changed?old:commitBytes(LATEST_REVIEWED_COMMIT,rel);};
   const {pins}=assertUnreviewed(productGate(read));
   assert.equal(pins.find(p=>p.path===changed).sha256,sha(old),'the borrowed partner is recorded, not hidden');
  }
 }
});

test('historical ID0/2/3 closures read session; thirteen earlier closures keep their original scope',()=>{
 for(let i=0;i<43;i++){
  const seen=[];let g;
  g=productGate(p=>{const key=path.relative('/fixture',p).split(path.sep).join('/');seen.push(key);return Buffer.from(key);},b=>{
   const key=b.toString();if(key==='src/app.js')return g.apps[i];
   return (i>=35?g.nativeDryerMixedInput:i>=23?g.nativeTerminalDryer:i===22?g.nativeWallPointer:i>=20?g.nativeWorldTouch:i===19?g.nativeHelpPuzzle:i===18?g.nativeMenuClock:i===17?g.nativeSlatePointer:i===16?g.nativeFallingHold:i===15?g.nativeFallingInput:i===14?g.nativeDryerInput:i===13?g.mini02RenderAck:i===12?g.lockRenderAck:i===11?g.mini6RenderAck:i>=8?g.miniTimerPaint:i>=4?g.nativeAck:i>=2?g.placed:g.old)[key];
  });
  const pins=g.run();assert.equal(g.epoch(pins).status,'reviewed');assert.equal(seen.includes('src/minigames/session.js'),i>=13);
  assert.equal(pins.some(p=>p.path==='src/minigames/session.js'),i>=13);
 }
});

test('native dryer app, controller and view admit only the two complete old/new tuples',()=>{
 for(let mask=0;mask<8;mask++){
  let g;g=productGate(p=>Buffer.from(path.relative('/fixture',p).split(path.sep).join('/')),b=>{
   const key=b.toString();if(key==='src/app.js')return g.apps[(mask&1)?14:13];
   const useNew=key==='src/minigames/view.js'?(mask&2):key==='src/minigames/controller.js'?(mask&4):true;
   return (useNew?g.nativeDryerInput:g.mini02RenderAck)[key];
  });
  if(mask===0||mask===7)assertReviewed(g,7);
  else assertUnreviewed(g);
 }
});

test('native falling app, controller and view admit only the complete fifteenth/sixteenth tuples',()=>{
 for(let mask=0;mask<8;mask++){
  let g;g=productGate(p=>Buffer.from(path.relative('/fixture',p).split(path.sep).join('/')),b=>{
   const key=b.toString();if(key==='src/app.js')return g.apps[(mask&1)?15:14];
   const useNew=key==='src/minigames/view.js'?(mask&2):key==='src/minigames/controller.js'?(mask&4):true;
   return (useNew?g.nativeFallingInput:g.nativeDryerInput)[key];
  });
  if(mask===0||mask===7)assertReviewed(g,7);
  else assertUnreviewed(g);
 }
});

test('falling held-duration closure shares one source epoch and preserves both exact controllers',()=>{
 const fixture=productGate(()=>Buffer.alloc(0));
 assert.equal(fixture.apps[15],fixture.apps[16]);
 assert.equal(fixture.nativeFallingInput['src/minigames/controller.js'],'c92f84de6ee60a571b3479a7d48918dcb0d5ef7928c747ea29723b722ad0db8b');
 assert.equal(fixture.nativeFallingHold['src/minigames/controller.js'],'89a52d8baa1e069c7e08b057fb8b47a155c42898738e2df36d8d3c71bfc4195e');
 for(let mask=0;mask<8;mask++){
  let g;g=productGate(p=>Buffer.from(path.relative('/fixture',p).split(path.sep).join('/')),b=>{
   const key=b.toString();if(key==='src/app.js')return g.apps[(mask&1)?16:14];
   const useNew=key==='src/minigames/view.js'?(mask&2):key==='src/minigames/controller.js'?(mask&4):true;
   return (useNew?g.nativeFallingHold:g.nativeDryerInput)[key];
  });
  if(mask===0||mask===7)assertReviewed(g,7);
  else assertUnreviewed(g);
 }
});

test('slate pointer closure retains the old complete tuple and rejects mixed view/controller partners',()=>{
 const fixture=productGate(()=>Buffer.alloc(0));
 assert.equal(fixture.apps[16],fixture.apps[17]);
 for(const older of ['nativeFallingInput','nativeFallingHold'])for(let mask=0;mask<4;mask++){
  let g;g=productGate(p=>Buffer.from(path.relative('/fixture',p).split(path.sep).join('/')),b=>{
   const key=b.toString();if(key==='src/app.js')return g.apps[17];
   const useNew=key==='src/minigames/view.js'?(mask&1):key==='src/minigames/controller.js'?(mask&2):true;
   return (useNew?g.nativeSlatePointer:g[older])[key];
  });
  if(mask===0||mask===3)assertReviewed(g,7);
  else assertUnreviewed(g);
 }
 const read=p=>execFileSync('git',['show',`318b67a2f94c18169ad7e25ee4f0cbc37658f19f:${path.relative('/fixture',p).split(path.sep).join('/')}`],
   {cwd:root,windowsHide:true,maxBuffer:16*1024*1024});
 assertReviewed(gate(read),7);
 const {pins}=assertReviewed(productGate(read),7);
 assert.equal(pins.find(p=>p.path==='src/minigames/controller.js').sha256,fixture.nativeFallingHold['src/minigames/controller.js']);
 assert.equal(pins.find(p=>p.path==='src/minigames/view.js').sha256,fixture.nativeFallingHold['src/minigames/view.js']);
});

test('menu-clock app admits only the full current pointer closure and refuses earlier partners',()=>{
 const fixture=productGate(()=>Buffer.alloc(0));
 assert.notEqual(fixture.apps[17],fixture.apps[18]);
 assert.deepEqual(fixture.nativeMenuClock,fixture.nativeSlatePointer);
 for(const older of ['nativeFallingInput','nativeFallingHold'])for(const changed of ['src/minigames/controller.js','src/minigames/view.js']){
  let g;g=productGate(p=>Buffer.from(path.relative('/fixture',p).split(path.sep).join('/')),b=>{
   const key=b.toString();if(key==='src/app.js')return g.apps[18];
   return (key===changed?g[older]:g.nativeMenuClock)[key];
  });
  assertUnreviewed(g);
 }
});

test('previous complete ID0/2 tuple remains independently reviewed from committed bytes',()=>{
 const read=p=>commitBytes(PREVIOUS_ID02_COMMIT,path.relative('/fixture',p).split(path.sep).join('/'));
 const sourcePins=assertReviewed(gate(read),7).pins, productPins=assertReviewed(productGate(read),7).pins;
 assert.equal(sourcePins.find(p=>p.path==='src/app.js').sha256,'90b4723fb0b1915377dc025244e0a47de42cbd7770a6da0daf06bf6d3bf0e7fa');
 assert.equal(productPins.find(p=>p.path==='src/minigames/controller.js').sha256,'856f78cfad8644b27a85d4efc6ceff6b403dcbceb5cc18e314a37f47cc856da4');
 assert.equal(productPins.find(p=>p.path==='src/minigames/view.js').sha256,'4374a9ef7bb13fefc9a70d77d87404b71d07d3b47ea2cef82bc973766d498ef6');
});

test('ordinary proceed host and final-only VM mixed in either direction are unreviewed',()=>{
 for(const oldVm of [true,false]){
  let old,current;const {g}=synthetic(key=>((key==='src/game/vm.js')===oldVm?old:current)[key]);
  old=g.nativeAck;current=g.textboxProceed;
  assertUnreviewed(g);
 }
});
test('mini-loader host and preceding VM mixed in either direction are unreviewed',()=>{
 for(const oldVm of [true,false]){
  let old,current;const {g}=synthetic(key=>((key==='src/game/vm.js')===oldVm?old:current)[key]);
  old=g.textboxProceed;current=g.miniLoader;
  assertUnreviewed(g);
 }
});

test('menu timer app with every older non-loader VM is unreviewed and V13 is retained unchanged',()=>{
 const fixture=gate(()=>Buffer.alloc(0));
 assert.notEqual(fixture.menuTimer['src/app.js'],fixture.miniLoader['src/app.js']);
 assert.equal(fixture.menuTimer['src/game/vm.js'],fixture.miniLoader['src/game/vm.js']);
 for(const name of ['baseline','nativeAck','textboxProceed']){
  let old,current;const {g}=synthetic(key=>(key==='src/game/vm.js'?old:current)[key]);
  old=g[name];current=g.menuTimer;
  assertUnreviewed(g);
 }
});
test('new app with old player-actions, old app with new player-actions and unknown helper are unreviewed',()=>{
 for(const mode of ['new-old','old-new','helper','unknown-app']){
  let g;g=productGate(p=>Buffer.from(path.relative('/fixture',p).split(path.sep).join('/')),b=>{
   const key=b.toString();
   if(key==='src/app.js')return mode==='unknown-app'?'0'.repeat(64):g.apps[mode==='old-new'?1:2];
   if(mode==='helper'&&key==='src/render/native-placed-order.js')return '0'.repeat(64);
   return (mode==='new-old'?g.old:g.placed)[key];
  });
  assertUnreviewed(g);
 }
});

test('mini timer paint app with an unknown view or controller is unreviewed before game boot',()=>{
 for(const changed of ['src/minigames/view.js','src/minigames/controller.js']){
  let g;g=productGate(p=>Buffer.from(path.relative('/fixture',p).split(path.sep).join('/')),b=>{
   const key=b.toString();
   return key==='src/app.js'?g.apps[8]:key===changed?'0'.repeat(64):g.miniTimerPaint[key];
  });
  assertUnreviewed(g);
 }
});

// ---- The relaxed contract itself: drift is recorded and labelled, never a failure --------------------------------------------------

const editedLatest=(file,suffix)=>p=>{
 const rel=path.relative('/fixture',p).split(path.sep).join('/');
 const bytes=latestReviewedBytes(p);
 return rel===file?Buffer.concat([bytes,Buffer.from(suffix)]):bytes;
};
test('a routine edit to src/app.js or src/game/vm.js is recorded as unreviewed with its actual hash and never throws',()=>{
 const comment='\n// routine edit that no reviewed epoch contains\n';
 for(const file of ['src/app.js','src/game/vm.js','src/game/state.js','src/render/scene.js','src/render/text.js']){
  const read=editedLatest(file,comment);
  const source=gate(read),{pins,epoch}=assertUnreviewed(source);
  assert.equal(epoch.reviewed_epoch,null);assert.equal(epoch.latest_reviewed_epoch,LATEST_REVIEWED_NAME);
  assert.deepEqual(epoch.files_differing_from_latest_reviewed,[file],'only the edited file differs from the newest reviewed epoch');
  assert.equal(pins.find(p=>p.path===file).sha256,sha(read(path.resolve('/fixture',file))),'the edited file is recorded with its actual hash');
  assert.notEqual(pins.find(p=>p.path===file).sha256,source.table(LATEST_REVIEWED_NAME)[file]);
  assert.equal(pins.length,7);
 }
 for(const file of ['src/app.js','src/minigames/view.js','src/minigames/controller.js','src/minigames/session.js','src/render/renderer.js','src/render/native-cursor.js','src/game/player-actions.js']){
  const closure=productGate(editedLatest(file,comment)),{pins,epoch}=assertUnreviewed(closure);
  assert.equal(pins.length,10,'an unreviewed app still records the newest reviewed closure file list, so no hash is dropped');
  assert.deepEqual(epoch.files_differing_from_latest_reviewed,[file]);
  assert.equal(epoch.app_in_reviewed_epoch,file!=='src/app.js');
 }
});

test('an edited reviewed source is never a hard failure but the same tuple unedited is reviewed (no hash is a magic constant of the working tree)',()=>{
 assertReviewed(gate(latestReviewedBytes),7);
 assertReviewed(productGate(latestReviewedBytes),10);
 assertUnreviewed(gate(editedLatest('src/app.js','\n')));
 assertUnreviewed(productGate(editedLatest('src/app.js','\n')));
});

test('mid-run mutation detection stays strict: the same files hashed twice must be identical',()=>{
 let mutate=false;
 const read=p=>{const bytes=latestReviewedBytes(p);return mutate&&p===path.resolve('/fixture','src/game/vm.js')?Buffer.concat([bytes,Buffer.from('\n// changed during the run\n')]):bytes;};
 const g=gate(read),before=g.run();
 assert.doesNotThrow(()=>assert.deepEqual(g.run(),before));
 mutate=true;
 assert.throws(()=>assert.deepEqual(g.run(),before),'a file that changes between the start and a later check of one run is still rejected');
 const text=source;
 for(const expected of ["assert.deepEqual(fixedEndingSegmentSourcePins(root), report.ending_scene_source_pins,","'Same source epoch through automatic next cycle'",
   "assert.deepEqual(fixedNativeKeyProductPins(root), report.native_key_product_source_pins, 'Corrected native-key product unchanged during actual execution')",
   "'Corrected native-key source epoch through automatic next cycle'","'GO1 owner source unchanged'"])assert.ok(text.includes(expected),expected);
});

test('source_epoch combines the recorded parts, labels unreviewed ones, and warns exactly once per run',()=>{
 const make=(read,warnings)=>{
  const g=productGate(read);
  g.context.console={warn:(...args)=>warnings.push(args.join(' '))};
  const ending=vm.runInContext('fixedEndingSegmentSourcePins("/fixture")',g.context);
  const product=g.run();
  const owner={path:'src/ui/native-gameover.js',bytes:1,sha256:'23eb15557c4a01641cae7587bbb1af9a7ae0dea390eca2c84f54dd81598bcd6c'};
  return {g,report:{ending_scene_source_pins:ending,native_key_product_source_pins:product,nextcycle_owner_source:owner}};
 };
 const summary=(g,report)=>{g.context.report=report;return JSON.parse(JSON.stringify(vm.runInContext('sourceEpochReport(report)',g.context)));};
 const warn=(g,epoch)=>{g.context.epoch=epoch;return vm.runInContext('warnUnreviewedSourceEpoch(epoch)',g.context);};

 const cleanWarnings=[];const clean=make(latestReviewedBytes,cleanWarnings);
 const reviewed=summary(clean.g,clean.report);
 assert.equal(reviewed.status,'reviewed');assert.deepEqual(reviewed.unreviewed_parts,[]);
 assert.deepEqual(Object.keys(reviewed),['status','unreviewed_parts','ending_scene_source','native_key_product','nextcycle_owner_source','note']);
 assert.equal(reviewed.ending_scene_source.reviewed_epoch,LATEST_REVIEWED_NAME);
 assert.equal(reviewed.nextcycle_owner_source.status,'reviewed');
 assert.equal(warn(clean.g,reviewed),false);assert.deepEqual(cleanWarnings,[],'a reviewed epoch prints nothing');

 const warnings=[];
 const drifted=make(editedLatest('src/app.js','\n// edit\n'),warnings);
 const unreviewed=summary(drifted.g,drifted.report);
 assert.equal(unreviewed.status,'unreviewed');
 assert.deepEqual(unreviewed.unreviewed_parts,['ending_scene_source','native_key_product']);
 assert.equal(unreviewed.nextcycle_owner_source.status,'reviewed','an untouched part stays reviewed');
 assert.deepEqual(Object.keys(unreviewed),Object.keys(reviewed),'the report shape is identical for reviewed and unreviewed evidence');
 assert.equal(warn(drifted.g,unreviewed),true);
 assert.equal(warnings.length,1,'exactly one warning');
 assert.match(warnings[0],/UNREVIEWED/);assert.match(warnings[0],/ending_scene_source, native_key_product/);
 // Recorded provenance is the same object in both statuses: the actual hashes, not a placeholder.
 assert.equal(drifted.report.ending_scene_source_pins.find(p=>p.path==='src/app.js').sha256,sha(Buffer.concat([latestReviewedBytes('/fixture/src/app.js'),Buffer.from('\n// edit\n')])));
 // Deterministic: the same inputs give an identical label (stable between runs).
 const again=make(editedLatest('src/app.js','\n// edit\n'),[]);
 assert.deepEqual(summary(again.g,again.report),unreviewed);

 // The GO1 owner-step pin is classified like the others instead of being a hard-coded assertion.
 const owner=summary(drifted.g,{...drifted.report,nextcycle_owner_source:{...drifted.report.nextcycle_owner_source,sha256:'0'.repeat(64)}});
 assert.equal(owner.nextcycle_owner_source.status,'unreviewed');
 assert.deepEqual(owner.unreviewed_parts,['ending_scene_source','native_key_product','nextcycle_owner_source']);
});

test('the host records source_epoch before any platform boot, warns once, and no longer hard-asserts whole-file hashes',()=>{
 const run=source.slice(source.indexOf('async function runNormalHost('));
 const wired=run.indexOf('report.source_epoch = sourceEpochReport(report)');
 assert.ok(wired>0,'source_epoch is recorded');
 assert.ok(run.indexOf('warnUnreviewedSourceEpoch(report.source_epoch)')>wired);
 assert.equal(run.split('warnUnreviewedSourceEpoch(').length-1,1,'one warning call site per run');
 assert.ok(wired>run.indexOf('report.nextcycle_owner_source = {'),'the GO1 pin is recorded before the epoch is labelled');
 assert.ok(wired<run.indexOf('createRasterMiniEnvironment(root)'),'labelled before any platform or game boot');
 assert.ok(!source.includes('Fixed GO1 owner-step source'),'the GO1 owner-step whole-file pin is a label, not an assert');
 assert.ok(!source.includes('one complete reviewed source epoch'));
 assert.ok(!source.includes('Native-key closure requires a reviewed app epoch'));
 // Reviewed epoch tables are still present as documentation (the first and the newest).
 assert.ok(source.includes("'public/assets/maps.json': '13ab83a53256461d5708a3c45c22aaa1c263bdba41d7b81f6f64192e6d11608a'"));
 assert.ok(source.includes(LATEST_REVIEWED_NAME));
 assert.equal(Object.keys(gate(()=>Buffer.alloc(0)).table('FIRST_ENDING_SOURCE_EPOCH_CHAIN')).length,54,'all fifty-four reviewed epochs remain declared');
});
