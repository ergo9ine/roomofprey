// Consolidated unit suite (8 source files): tests/unit/audit/audit-rop1-fast-p2.test.js
import { describe as __suiteDescribe } from 'node:test';
import { resolve as __suiteResolve } from 'node:path';
import { trackNativeNotebookColor } from '../../../src/packs/rop1/domain/native-notebook-color.js';
import * as profile from '../../../src/platform/classic/profile.js';
import * as registry from '../../../src/game/registry.js';
import { compositeSlate } from '../../../src/packs/rop1/domain/minigames/compose.js';
import { MiniGameSession } from '../../../src/packs/rop1/domain/minigames/session.js';
import { buildSlateDrawList } from '../../../src/packs/rop1/domain/minigames/slate.js';
import { centerBackingRows, leftBackingRows, paintTimerReadout, rightBackingRows, timerDigitDraws } from '../../../src/platform/classic/native-hud.js';
import { networkMenuPlan } from '../../../src/packs/rop1/presentation/render/native-network-menu.js';
import { Renderer } from '../../helpers/legacy-canvas2d-renderer.js';
import { VIEWPORT, viewportGeometry } from '../../../src/platform/classic/viewport.js';
import { groupChildren, loadManifest, singleImage } from '../../../src/resources/assets.js';
import { getRtcm } from '../../../src/resources/native-menu-text.js';
import { getNetworkText } from '../../../src/resources/native-network-text.js';
import { createNativeNetworkMenu } from '../../../src/packs/rop1/presentation/ui/native-network-menu.js';
import { extractHostFunctions, readRop1HostSources } from '../../../tools/rop-audit/rop1-audio-fast-audit.mjs';
import { createSoftwareCanvas } from '../../../tools/rop-audit/rop1-cpu-render-harness.mjs';
import { createMiniExitDomFactory, HOST_NAMES as __imp_4_HOST_NAMES, loadMiniExitModules } from '../../../tools/rop-audit/rop1-mini-exit-fast-audit.mjs';
import { APK_SHA, CANDIDATE_IDS as __imp_0_CANDIDATE_IDS, classifyOpeningResource, DEX_SHA, extractOpeningResourceHost, makeOpeningHost, nativeTimerDraws, readFitDex, readOpeningResourceContract, readPack1ApkMember, readPack1Dex, reviewHostChrome, runOpeningResourceAudit } from '../../../tools/rop-audit/rop1-opening-resource-fast-audit.mjs';
import { attachAuditRaster, countPixelDifferences, parseAuditColor } from '../../../tools/rop-audit/rop1-raster-canvas.mjs';
import { CANDIDATE_IDS as __imp_1_CANDIDATE_IDS, classifyRoomCandidates, extractRoomHost, loadRoomModules, makeRoomHost, nativeCoverCompletion, nativeCullDraw, nativeInitialOrder, nativeShakeFinish, readRoomEffectContract, readRoomHeader, replayInitialOrder, replayRoomRendering, replayRoomState, runRoomEffectAudit } from '../../../tools/rop-audit/rop1-room-effects-fast-audit.mjs';
import { censusCulling, classifyVisibility, clipAdmits, crc32, decodeVisibilityPng, nativeSpriteCullBox, parseNativeCollision, readImageGroup, readVisibilityContract, readVisibilityCorpus, recordVisibilityPaint, replayClipRows, replayOriginalMap20, runVisibilityAudit, signedByteCullAlwaysDraws } from '../../../tools/rop-audit/rop1-room-visibility-fast-audit.mjs';
import { CAUSES as __imp_2_CAUSES, classifySlateRender, decodeSlatePacked, loadSlateRasters, nativeSlatePicture, readSlateRenderContract, runSlateRenderAudit, SLATE_RENDER_LAYOUTS } from '../../../tools/rop-audit/rop1-slate-render-fast-audit.mjs';
import { auditSlateAdapter, auditSlateGeometry, CAUSES as __imp_3_CAUSES, classifySlate, extractSlatePointAdapter, GROUP_SHA, nativeSlateHit, nativeSlatePosition, NativeSlateTouch, readSlateGeometry, readSlateTouchContract, replaySlateTouch, runSlateTouchAudit, VFS_SHA } from '../../../tools/rop-audit/rop1-slate-touch-fast-audit.mjs';
import { CAUSES as __imp_5_CAUSES, classifySteamClocks, compareSteamRules, nativeCool, nativeGrace, nativeHeldHeat, nativeStage, NativeSteamClock, readSteamClockContract, runSteamClockAudit } from '../../../tools/rop-audit/rop1-steam-clock-fast-audit.mjs';
import { CANDIDATE_IDS as __imp_6_CANDIDATE_IDS, HOST_NAMES as __imp_7_HOST_NAMES, loadTitlePolicyModules, nativeNetworkAnchors, nativeRankEntryState, nativeSplashStep, nativeTitleMove, readTitlePolicyContract, replayAdSites, replayNetworkGeometry, replayTitleEntry, replayTitleKeyMatrix, replayTitleOverlays, runTitlePolicyAudit, titlePolicyHost } from '../../../tools/rop-audit/rop1-title-policy-fast-audit.mjs';
import { CANDIDATE_IDS as __imp_8_CANDIDATE_IDS, classifyVmCandidates, executeOne, loadVmBoundaryModules, nativeEdgeStore, nativeFlashArgs, nativeMarkerTrace, nativeNegativeChar, readVmBoundaryContract, readVmCorpus, replayFlash, replaySkipBarriers, replaySkipMovement, replaySkipWrites, runVmBoundaryAudit, vmFixture, vmStepHost } from '../../../tools/rop-audit/rop1-vm-boundaries-fast-audit.mjs';
import { parse } from 'espree';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import test, { before, describe, it } from 'node:test';
import vm from 'node:vm';
import { deflateSync } from 'node:zlib';
const __TESTS_DIR = __suiteResolve(import.meta.dirname, '../..');

/** Replace one host seam inside exactly one modular lane source. */
const replaceHostText = (sources, target, replacement) => {
  let matched = 0;
  const changed = sources.map((source) => {
    const text = typeof source === 'string' ? source : source.text;
    if (!text.includes(target)) return source;
    matched += 1;
    const next = text.replace(target, replacement);
    return typeof source === 'string' ? next : { ...source, text: next };
  });
  assert.equal(matched, 1, `Missing unique host text ${target}`);
  return changed;
};

// --- tests/rop-audit-fast-rop1-opening-resource.test.js ---
await __suiteDescribe("rop-audit-fast-rop1-opening-resource", async () => {
  const CANDIDATE_IDS = __imp_0_CANDIDATE_IDS;
const root=resolve(__TESTS_DIR,'..'),source=readRop1HostSources(root);
const css=readFileSync(resolve(root,'public/styles.css'),'utf8'),html=readFileSync(resolve(root,'public/index.html'),'utf8');
// The modular audit executes the real Pack-1 lanes through
// createRop1AuditContext, which supplies GAME_PACK/ROP1_PACK natively.
// GameFrame_drawTimer 0x3d268-0x3d278 / 0x3d650-0x3d684 retains signed time,
// so the production timerRemainingMs(true) path must actually execute here.
const result=await runOpeningResourceAudit(root,{measureSource:false});
const clone=x=>JSON.parse(JSON.stringify(x));

test('unsealed audit remains incomplete and keeps all original coverage boundaries',()=>{
  assert.equal(result.status,'INCOMPLETE');assert.equal(result.full_pack_parity,'NOT_PROVEN');
  assert.equal(result.source_before,null);assert.equal(result.source_after,null);assert.equal(result.tools_and_apk_unchanged,true);
  assert.equal(result.summary.maps,71);assert.equal(result.summary.raw_map_digest,'e007531c225ffb34f6e4a40d8c1dbfd118a0e10d21b0b52d99f7873cc4512419');
  assert.ok(result.not_checked.some(x=>/replaced before presentation/.test(x)));
  assert.ok(result.not_checked.some(x=>/normal timer reachability/.test(x)));
});
test('repeated same-root import cannot masquerade as a fresh audit',async()=>{
  await assert.rejects(runOpeningResourceAudit(root),/fresh process.*ESM/);
});
test('reviewed native timer load, eight clip calls and skip branch are binary-bound',()=>{
  const bytes=readFileSync(resolve(root,'.analysis/rop4/native/libroomofprey1.arm32'));
  const p=readOpeningResourceContract(bytes);assert.equal(p.clip_calls.length,8);assert.equal(p.reviewed.length,9);
  bytes[500]^=1;assert.throws(()=>readOpeningResourceContract(bytes),/Unreviewed native binary/);
});
test('fit reads original APK and DEX class/method instructions, not a JSON oracle',()=>{
  const apk=readFileSync(resolve(root,'roomofprey1_64bit_v6.apk')),fit=readFitDex(apk);
  assert.equal(fit.apk_sha256,APK_SHA);assert.equal(fit.dex_sha256,DEX_SHA);
  assert.equal(fit.code_offset,250000);assert.equal(fit.min_method,'java/lang/Math.min(FF)F');
  assert.equal(fit.min_double_method,'java/lang/Math.min(DD)D');assert.equal(fit.round_method,'java/lang/Math.round(D)J');
  assert.deepEqual([fit.geometry_init,fit.fit,fit.touchX,fit.touchY,fit.on_measure],[247340,247192,247032,247112,249836]);
  assert.match(fit.reviewed_fit_sha256,/^[0-9a-f]{64}$/);
  assert.deepEqual(fit.logical,[240,400]);assert.deepEqual(fit.touch_clamps,[239,399]);
  apk[400]^=1;assert.throws(()=>readFitDex(apk),/Unreviewed Pack1 APK/);
});
test('host extraction excludes OpeningSession from production and binds actual cache declarations',()=>{
  const h=extractOpeningResourceHost(source);assert.equal(h.opening_import,null);
  assert.deepEqual(Object.keys(h.hashes_lf).sort(),['enterGame','gameTouchClock','nativeUseDataForSession','notify','minigameTimerStrip','minigameAssets','mountMinigame',
    'pauseTimer','resumeTimer','shouldResumeTimer','timerRemainingMs','stopTimer',
    'miniTimerPaintIsCurrent','retainMiniTimerSurface','consumeMiniTimerPaint','handleMiniTimerPaint'].sort());
  assert.deepEqual(h.timer_cache_declarations,['mgTimerStripDecoded: null','mgTimerStripTask: null']);
  assert.throws(()=>extractOpeningResourceHost(source.map((entry)=>({...entry,text:entry.text.replaceAll('enterGame','removedEntry')}))),/Missing host function/);
  assert.throws(()=>extractOpeningResourceHost(replaceHostText(source,'mgTimerStripTask: null','mgTimerStripTask: 1')));
});
test('both ordinary and supplied-unlocked cycle start through actual host and unmodified C0',()=>{
  assert.equal(result.opening.length,4);
  for(const r of result.opening){assert.deepEqual(r.maps,[105,106,0]);assert.deepEqual(r.initial,{map:105,wait:'delay',delay:4});
    assert.deepEqual(r.reserved,{map:null,wait:'loader',loader:{kind:6,reason:'new-game',originMapId:null,targetMapId:105,route:r.route}});
    assert.deepEqual(r.final,{map:0,wait:null,skipping:false});assert.match(r.scope,/unmodified original C0/);}
  // Synthetic acknowledgement steps, not native/physical frame counts. SKIP
  // now returns at retirement; the next outer tick owns destination loading.
  // Loader6's first service is explicit before this loop, so each ordinary
  // route needs one fewer remaining delay tick; initial SKIP totals are unchanged.
  assert.deepEqual(result.opening.map(r=>r.steps),[355,161,278,137]);
});
test('normal routes consume all 38 and 63 original dialogue IDs in order',()=>{
  assert.deepEqual(result.opening.filter(r=>!r.skip_first_delay).map(r=>r.dialogues.length),[38,63]);
  assert.deepEqual(result.opening.filter(r=>!r.skip_first_delay).map(r=>r.original_dialogue_count),[38,63]);
  assert.deepEqual(result.opening.filter(r=>!r.skip_first_delay).map(r=>r.popups.map(p=>p.keyword)),[[2,79,0,1],[47,49,53,0,1,2,79,48]]);
});
test('single initial SKIP retains map105 until the next loader tick, then reaches idle map0',async()=>{
  for(const r of result.opening){assert.deepEqual(r.first_skip_tick.legacy,{map:105,chunk:1-r.route,wait:'delay',delay:4});
    assert.deepEqual(r.first_skip_tick.production,{map:105,chunk:1-r.route,wait:'image',delay:0});}
  assert.deepEqual(result.opening.filter(r=>r.skip_first_delay).map(r=>r.dialogues.length),[28,40]);
  // ARM EventMgr_Render @0x3962c..638 retires without repainting/loading;
  // next LoadFrame_Process @0x4d728 initializes C0 before destination Render.
  // Existing loader CPU stages establish that owner boundary. Replay actual
  // enterGame + shipped C0 here; do not replace it with a skip-result fixture.
  const m={...await loadRoomModules(root),profile,registry};
  const host=extractOpeningResourceHost(source);
  for(const route of [0,1]){
    const h=makeOpeningHost(host,m,route);h.ctx.trackNativeNotebookColor=trackNativeNotebookColor;await h.ctx.enterGame(route);const s=h.ctx.session;
    assert.equal(s.mapId,null);assert.equal(s.wait,'loader');assert.equal(s.delayTicks,0);
    assert.deepEqual(s.drainEffects(),[],'Callback cannot initialize the opening before loader6 Process');
    s.tick();
    assert.equal(s.mapId,105);assert.equal(s.wait,'delay');assert.equal(s.delayTicks,4);
    assert.deepEqual(s.drainEffects().filter(e=>e.type==='frameBoundary').map(e=>[e.kind,e.phase,e.targetMapId]),
      [[6,'initialized',105]]);
    s.setSkipEvent(true);while(s.skipping)s.tick();
    assert.equal(s.mapId,105);assert.equal(s.wait,'loader');assert.equal(s.delayTicks,0);
    assert.equal(s.skipping,false);assert.equal(s.pendingMapId,null);
    assert.deepEqual(s.pendingLoader,{kind:7,reason:'event-map',originMapId:105,targetMapId:106});
    const retired=s.drainEffects();
    assert.deepEqual(retired.filter(e=>e.type==='frameBoundary').map(e=>[e.owner,e.phase,e.targetMapId]),
      [['loader','retired',106]]);
    assert.equal(retired.some(e=>e.type==='mapEnter'),false,'old event retirement cannot load map106');
    const held=clone(s.snapshot());s.didRender();
    assert.deepEqual(clone(s.snapshot()),held,'a render receipt cannot consume the pending loader');
    assert.deepEqual(s.drainEffects(),[]);
    s.tick();
    assert.equal(s.mapId,106);assert.equal(s.wait,'delay');assert.equal(s.delayTicks,9);
    assert.equal(s.snapshot().funcId,1-route);assert.equal(s.pendingLoader,null);
    const initialized=s.drainEffects();
    assert.deepEqual(initialized.filter(e=>e.type==='frameBoundary').map(e=>[e.owner,e.phase,e.targetMapId]),
      [['loader','initialized',106]]);
    assert.deepEqual(initialized.filter(e=>e.type==='mapEnter').map(e=>e.mapId),[106]);
    s.tick();assert.equal(s.delayTicks,8,'destination delay is serviced once per subsequent tick');
    assert.equal(s.drainEffects().some(e=>e.type==='frameBoundary'||e.type==='mapEnter'),false);
  }
});
test('actual boot notifications remain accessible or inspect-only, not normal visible canvas',()=>{
  // S06-R30-02/S15-01/S17-V01: LoadFrame_Process 0x4d774 loader 6 shows no
  // text for a new game / second cycle; pack 1 writes no #status sentence.
  for(const r of result.opening){assert.deepEqual(r.boot_notices,[],`no boot notice in pack 1 (route ${r.route})`);}
  assert.equal(result.chrome.status_normal,'1px clipped aria-live');
});
test('all seven minigame views run each of the five resource states',()=>{
  assert.equal(result.timer.rows.length,35,'every actual modular host timer row runs mountMinigame');
  for(const r of result.timer.rows)assert.match(r.scope,/Actual mountMinigame/);
  for(let id=0;id<7;id++)assert.equal(result.timer.rows.filter(r=>r.id===id).length,5);
  for(const r of result.timer.rows){assert.equal(r.host_timer.running,false);assert.equal(r.host_timer.remainingMs,r.scenario==='no-timer'?0:59990);}
  assert.equal(result.timer.rows.filter(r=>r.scenario!=='rejected-renderer'&&r.display_adapter_calls>0).length,28,
    'presented Pack-1 mountMinigame rows invoke the real display adapter');
  assert.ok(result.timer.rows.every(r=>r.display_adapter_calls>0),
    'every actual mountMinigame row reaches the Pack-1 display adapter seam');
  assert.equal(result.summary.initial_font_rows,0,'no font draw before the first complete art paint');
  assert.equal(result.summary.initial_native_clip_rows,0);assert.equal(result.summary.recovered_strip_rows,21);
});
// S22-01: commitPresentation (the Pack-1 minigames lane presentation seam)
// installs the Pack-1 DEX display adapter on the canvas presentMini moved into
// .frame-wrap. replayMountedTimer executes the real modular mountMinigame, so
// the module import must be bound exactly as the browser module graph binds
// it; a missing attachRop1Display rejects the first paint before the buffered
// timer surface commit.
test('extracted timer host binds and invokes the real display adapter on every mount',()=>{
  // The failed strip decode never reaches the family-art presentation commit,
  // so only the four mounting states carry a presented canvas.
  const presented=result.timer.rows.filter(r=>r.scenario!=='rejected-renderer');
  assert.equal(presented.length,28);
  for(const r of presented)
    assert.ok(r.display_adapter_calls>0,`ID${r.id} ${r.scenario} must reach attachRop1Display`);
});
// Every timer paint is a whole native tail of eight clips (GameFrame_drawTimer); one mount may paint it
// more than once (ready paint plus controller.sync repaint), never a partial tail.
const wholeTails=clips=>clips.length>0&&clips.length%8===0;
test('resolved renderer cache gives the digits on the first complete art paint, never a font draw',()=>{
  for(const r of result.timer.rows.filter(r=>r.scenario==='resolved-renderer')){
    assert.equal(r.initial.text.length+r.initial.clips.length,0,'placeholder mount paints no timer');
    for(const k of ['initial','after_import','after_promise','after_recovery'])assert.equal(r[k].text.length,0);
    assert.ok(wholeTails(r.after_import.clips),`ID${r.id} first art paint carries the strip`);
    assert.ok(wholeTails(r.after_promise.clips));assert.ok(wholeTails(r.after_recovery.clips));
  }
});
test('pending decode paints nothing, not a fallback, until controlled promise resolves',()=>{
  for(const r of result.timer.rows.filter(r=>r.scenario==='pending-renderer')){
    for(const k of ['initial','after_import','after_promise']){assert.equal(r[k].text.length,0);assert.equal(r[k].clips.length,0);}
    assert.equal(r.after_recovery.text.length,0);assert.ok(wholeTails(r.after_recovery.clips));
  }
});
test('failed strip decode is the only path to the visible font fallback and is never retried',()=>{
  for(const r of result.timer.rows.filter(r=>r.scenario==='rejected-renderer')){
    assert.equal(r.initial.text.length,0);
    for(const k of ['initial','after_import','after_promise','after_recovery'])assert.equal(r[k].clips.length,0);
    assert.ok(r.after_import.text.length>0,'art-ready paint falls back to text once the decode has failed');
    assert.ok(r.after_recovery.text.length>0,'the failed task is cached; repairing the renderer cache does not re-run it');
  }
});
test('predecoded host cache still waits for the family art before its first strip paint',()=>{
  for(const r of result.timer.rows.filter(r=>r.scenario==='predecoded-host')){
    assert.equal(r.initial.text.length,0);assert.equal(r.initial.clips.length,0);
    assert.equal(r.after_import.text.length,0);assert.ok(wholeTails(r.after_import.clips));
  }
});
test('failed host task remains fallback after the renderer cache is repaired',()=>{
  for(const r of result.timer.rows.filter(r=>r.scenario==='rejected-renderer')){
    assert.ok(r.after_recovery.text.length>0);assert.equal(r.after_recovery.clips.length,0);
  }
});
test('unarmed timer positive control paints neither text nor digit strip',()=>{
  for(const r of result.timer.rows.filter(r=>r.scenario==='no-timer')){
    assert.equal(r.remaining_ms,null);assert.deepEqual(r.native_successful_load_draws,[]);
    for(const stage of [r.initial,r.after_import,r.after_promise,r.after_recovery])assert.deepEqual(stage,{text:[],clips:[]});
  }
});
test('fallback text is white at the recorded native-area coordinates',()=>{
  for(const r of result.timer.rows)for(const t of r.initial.text)assert.deepEqual(t,{kind:'text',text:'00:59.99',x:178,y:17,color:'#fff'});
});
test('decoded paints preserve original eight clip order including wall duplicate paint',()=>{
  const want=nativeTimerDraws(59990);
  for(const r of result.timer.rows)for(const stage of [r.initial,r.after_import,r.after_promise,r.after_recovery]){
    assert.equal(stage.clips.length%8,0);for(let i=0;i<stage.clips.length;i+=8)assert.deepEqual(stage.clips.slice(i,i+8),want);
  }
});
test('independent digit oracle covers every hundredth display in a full hour plus wrapped boundaries',()=>{
  for(let ms=0;ms<3600000;ms+=10){const want=nativeTimerDraws(ms),got=timerDigitDraws(ms);
    for(let i=0;i<8;i++)if(want[i][0]!==got[i].srcX||want[i][4]!==got[i].x)assert.fail(`digit mismatch at ${ms}/${i}`);}
  for(const ms of [0,1,9,10,59999,60000,3599999,3600000,3600001,15300000]){
    const calls=[];paintTimerReadout({drawImage:(im,...args)=>calls.push(args)},{width:107,height:11},ms);
    assert.deepEqual(calls,nativeTimerDraws(ms));
  }
});
test('native null-image/unarmed guards and numeric scope fail closed',()=>{
  assert.deepEqual(nativeTimerDraws(60000,{image:false}),[]);assert.deepEqual(nativeTimerDraws(60000,{armed:false}),[]);
  for(const v of [-1,0.5,NaN,Infinity,15300001])assert.throws(()=>nativeTimerDraws(v));
});
test('legacy 360px premise is refuted by later vh declaration even without svh/dvh',()=>{
  const r=reviewHostChrome(css,html);assert.equal(r.base_width_declarations.length,3);
  assert.equal(r.base_legacy_winning_declaration,'min(100vw, calc(100vh * 0.6))');
  assert.throws(()=>reviewHostChrome(css.replace('width: min(100vw, calc(100vh * 0.6));',''),html));
  assert.throws(()=>reviewHostChrome(css.replace(/clip: rect\(0 0 0 0\);/g,''),html));
});
test('fresh-buffer logical fit executes v6 DEX and compares actual browser helper without a cap',()=>{
  assert.equal(result.fit.length,6);
  assert.ok(result.fit.every(r=>r.box_error<0.0002),'Actual DEX float32 logical content, not hand-coded rounded outer view');
  assert.ok(result.fit.every(r=>r.margin_error<0.0002),'Centered margins stay float-exact');
  assert.equal(result.fit.find(r=>r.viewport[0]===1280).actual.width,480);
  assert.equal(result.fit.find(r=>r.viewport[0]===1920).actual.width,648);
  assert.ok(result.fit.some(r=>r.max_numeric_error>0),'Float32 differences are reported, not claimed bit-identical');
  const row=result.fit.find(r=>r.viewport[0]===320);
  assert.deepEqual(row.native,{width:320,height:533.3333740234375,marginX:0,marginY:17.33331298828125});
  assert.deepEqual(row.native_view,[320,568]);
  assert.deepEqual(row.native_buffer,[320,568]);
});
test('retained-buffer resize histories use actual DEX and explicitly document browser adaptation',()=>{
  const rows=result.fit[0].browser_adaptation;
  assert.equal(rows.length,5);
  for(const r of rows){assert.deepEqual(r.native_buffer,[540,800]);assert.equal(r.parity_required,false);
    assert.equal(r.policy,'BROWSER_ADAPTIVE_CURRENT_LAYOUT');}
  assert.deepEqual(rows[1].native_view,[320,474]);
  assert.deepEqual(rows[1].native_point,[57,171]);
  assert.deepEqual(rows[1].browser_point,[64,174]);
  assert.notDeepEqual(rows[1].browser_box,rows[1].native_view);
  assert.deepEqual(rows[4].native_view,rows[1].native_view,'Repeated measure retains original geometry');
});
test('candidate accounting refuses missing or duplicate rows and never counts 35 game defects',()=>{
  assert.deepEqual(result.candidates.map(x=>x.id),CANDIDATE_IDS);assert.equal(result.candidates.filter(x=>x.cause).length,0);
  assert.equal(result.candidates.find(x=>x.id===CANDIDATE_IDS[2]).classification,'PREMISE_REFUTED_STRIP_DECODE_JOINED_TO_FAMILY_ART_PAINT');
  const bad=clone(result.timer);bad.rows.pop();assert.throws(()=>classifyOpeningResource(result.opening,bad,result.chrome));
  const dup=clone(result.timer);dup.rows[0]=dup.rows[1];assert.throws(()=>classifyOpeningResource(result.opening,dup,result.chrome));
  assert.throws(()=>classifyOpeningResource(result.opening.slice(1),result.timer,result.chrome));
});
test('a reintroduced pre-decode font fallback re-derives the difference verdict from the rows',()=>{
  const changed=clone(result.timer);
  for(const r of changed.rows.filter(r=>r.scenario==='pending-renderer'))r.after_promise.text=[{kind:'text',text:'00:59.99',x:178,y:17}];
  const verdict=classifyOpeningResource(result.opening,changed,result.chrome).find(x=>x.id===CANDIDATE_IDS[2]);
  assert.equal(verdict.classification,'DRAW_COMMAND_DIFFERENCE_DISPLAYED_DURATION_UNPROVEN');assert.equal(verdict.cause,'P1-MINI-TIMER-ASYNC-FALLBACK');
});
test('a lost recovered strip does not retain a hardcoded refutation verdict',()=>{
  const changed=clone(result.timer);for(const r of changed.rows)r.after_recovery.clips=[];
  const verdict=classifyOpeningResource(result.opening,changed,result.chrome).find(x=>x.id===CANDIDATE_IDS[2]);
  assert.equal(verdict.classification,'REVIEW_REQUIRED');assert.equal(verdict.cause,null);
});
test('CLI rejects unknown, duplicate and missing options before expensive work',()=>{
  for(const args of [['--unknown'],['--root'],['--root','.','--root','.']]){
    const r=spawnSync(process.execPath,['tools/rop-audit/rop1-opening-resource-fast-audit.mjs',...args],{cwd:root,encoding:'utf8',windowsHide:true});
    assert.equal(r.status,2);assert.match(r.stderr,/Usage:/);
  }
});
test('CLI will not overwrite an existing source or evidence file',()=>{
  const before=readFileSync(resolve(root,'package.json'));
  const r=spawnSync(process.execPath,['tools/rop-audit/rop1-opening-resource-fast-audit.mjs','--output','package.json'],{cwd:root,encoding:'utf8',windowsHide:true});
  assert.equal(r.status,2);assert.match(r.stderr,/Refusing to overwrite/);assert.deepEqual(readFileSync(resolve(root,'package.json')),before);
});
});

// --- tests/rop-audit-fast-rop1-room-effects.test.js ---
await __suiteDescribe("rop-audit-fast-rop1-room-effects", async () => {
  const CANDIDATE_IDS = __imp_1_CANDIDATE_IDS;
const root = resolve(__TESTS_DIR, '..');
const result = await runRoomEffectAudit(root, { measureSource: false });
const m = await loadRoomModules(root), corpus = readVmCorpus(root, m);
const source = readRop1HostSources(root), host = extractRoomHost(source);

test('unsealed room audit cannot certify a pack or the remaining clipping/cull candidates', () => {
  assert.equal(result.status, 'INCOMPLETE'); assert.equal(result.full_pack_parity, 'NOT_PROVEN');
  assert.equal(result.source_before, null); assert.equal(result.source_after, null);
  assert.equal(result.tools_unchanged, true); assert.equal(result.reviewed_native.length, 19);
  for (const i of [4, 7]) assert.equal(result.candidates[i].classification, 'REVIEW_REQUIRED');
});
test('one root must run in a fresh process, not reuse cached source modules', async () => {
  await assert.rejects(runRoomEffectAudit(root), /fresh process.*ESM/);
});
test('native contract rejects any unreviewed ELF rather than trusting symbolic names', () => {
  const bytes = readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32'));
  assert.equal(readRoomEffectContract(bytes).native.sha256, result.native_sha256);
  bytes[0x50edc] ^= 1; assert.throws(() => readRoomEffectContract(bytes), /Unreviewed native binary/);
});
test('independent header walk binds all zero object lists and 69 artless doors', () => {
  assert.equal(result.summary.maps, 71); assert.equal(result.summary.object_records, 0);
  assert.equal(result.summary.door_records, 69); assert.equal(result.summary.doors_with_art_index, 0);
  const map = m.mapsJson.maps[0], raw = readFileSync(resolve(root, '.analysis/rop1/analysis/records', map.path.replace('/', '_') + '.bin'));
  assert.equal(readRoomHeader(raw, map).doors[0].resourceIndex, 0);
  const changed = structuredClone(map); changed.doors[0].resourceIndex = 1;
  assert.throws(() => readRoomHeader(raw, changed));
  assert.throws(() => readRoomHeader(raw.subarray(0, 23), map), /Truncated room header/);
});
test('initial insertion is ascending with stable equal-y load order, not prepend order', () => {
  assert.deepEqual(nativeInitialOrder([{ y: 4 }, { y: 1 }, { y: 4 }, { y: 2 }, { y: 4 }]), [1, 3, 0, 2, 4]);
  assert.deepEqual(nativeInitialOrder([]), []);
  assert.throws(() => nativeInitialOrder([{ y: 32768 }]), /signed16/);
  for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) for (let c = 0; c < 4; c++) {
    const ys = [a, b, c], expected = [0, 1, 2].sort((i, j) => ys[i] - ys[j] || i - j);
    assert.deepEqual(nativeInitialOrder(ys.map(y => ({ y }))), expected);
  }
});
test('actual draw-order comparator accepts a memory-only corrected initial ordering', () => {
  assert.match(host.source, /const ordered = [^\n;]+;/);
  const changed = readRop1HostSources(root).map((entry) => ({
    ...entry,
    text: entry.text.replace(/const ordered = [^\n;]+;/,
      'const ordered = [...layout.sprites].sort((a, b) => a.y - b.y);'),
  }));
  const fixed = replayInitialOrder(extractRoomHost(changed), m);
  assert.equal(fixed.cases, 71); assert.equal(fixed.differences, 0);
  // These are corpus layout properties, not bug verdicts or silent exclusions.
  assert.equal(fixed.full_list_order.differences, 26); assert.equal(fixed.excluded.length, 6);
  assert.ok(fixed.excluded.every(x => x.skipped.length === 1 && x.skipped[0].includes('_99')));
});
test('native cull predicate retains its unusual branch order and equality boundaries', () => {
  const v = { x: 10, y: 20, w: 100, h: 80 };
  assert.equal(nativeCullDraw({ left: 10, top: -99, right: 500, bottom: 500 }, v), true);
  assert.equal(nativeCullDraw({ left: 9, top: 19, right: 109, bottom: 100 }, v), false);
  assert.equal(nativeCullDraw({ left: 9, top: 20, right: 109, bottom: 100 }, v), true);
  assert.equal(nativeCullDraw({ left: 9, top: 20, right: 110, bottom: 100 }, v), false);
  assert.equal(nativeCullDraw({ left: 9, top: 19, right: 500, bottom: 99 }, v), true);
  assert.throws(() => nativeCullDraw({ left: NaN, top: 0, right: 0, bottom: 0 }, v));
});
test('cover completion has explicit packed domains and original operand coverage', () => {
  for (const opcode of [41, 45]) for (let packed = 0; packed < 256; packed++)
    assert.equal(nativeCoverCompletion(opcode, packed), packed >= 100);
  assert.throws(() => nativeCoverCompletion(48, 100)); assert.throws(() => nativeCoverCompletion(41, -1));
  assert.equal(result.state.cover.cases, corpus.sites.filter(s => [41, 45].includes(s.opcode)).length);
  assert.equal(result.state.active_skip_completion.cases, result.state.cover.cases);
});
test('memory-only completion repair removes the covered-state differences, normal and active skip', () => {
  class CompleteCover extends m.core.GameSession {
    latch() { if (this.mapFx) this.game.covered = this.mapFx.kind === 'coverOut' || (this.mapFx.kind === 'blind' && this.mapFx.mode !== 0); }
    progressMapFx() { if (this.mapFx?.counter === 0) this.latch(); return super.progressMapFx(); }
    tickSkipping() { if (this.wait === 'mapEffect') this.latch(); return super.tickSkipping(); }
  }
  const fixed = replayRoomState({ ...m, core: { GameSession: CompleteCover } }, corpus);
  assert.equal(fixed.cover.differences, 0); assert.equal(fixed.active_skip_completion.differences, 0);
});
test('production loader clears all 71 blank-C0 flashlight states', () => {
  const fixed = replayRoomState(m, corpus);
  assert.equal(fixed.flashlight_load.cases, 71); assert.equal(fixed.flashlight_load.differences, 0);
});
test('shake completion clears offsets at N+1 but resumes script at N+2', () => {
  assert.deepEqual(nativeShakeFinish(3, 3), { offsetCleared: false, resume: false });
  assert.deepEqual(nativeShakeFinish(3, 4), { offsetCleared: true, resume: false });
  assert.deepEqual(nativeShakeFinish(3, 5), { offsetCleared: true, resume: true });
  assert.deepEqual(nativeShakeFinish(0, 1), { offsetCleared: true, resume: false });
  assert.throws(() => nativeShakeFinish(3, 6)); assert.throws(() => nativeShakeFinish(-1, 1));
  assert.equal(result.state.shake_resume_tick.differences, 0);
});
test('memory-only terminal-offset repair leaves the resume tick unchanged', () => {
  class EndShakeAtZero extends m.core.GameSession {
    progressShake() { super.progressShake(); if (this.game.shake?.settle) Object.assign(this.game.shake, { dx: 0, dy: 0 }); }
  }
  const fixed = replayRoomState({ ...m, core: { GameSession: EndShakeAtZero } }, corpus);
  assert.equal(fixed.shake_terminal_offset.differences, 0); assert.equal(fixed.shake_resume_tick.differences, 0);
});
test('room host runs actual cursor and badge gates, and strips cursor spot aliases', () => {
  const h = makeRoomHost(host, m), s = h.session;
  // Pack1 cursor mode is Process-owned: select item mode through the actual setter, not a bare game.cursorType write.
  s.game.useData = [0, 0, 1]; s.setCursorType(1);
  const snap = s.snapshot(); snap.focus = { x: 21, y: 54, phase: 'spot', counter: 0, spotX: 150, spotY: 140 };
  const scene = h.ctx.buildSceneState(snap);
  assert.ok(scene.map.cursor); assert.ok(scene.badge);
  assert.equal(Object.hasOwn(scene.map.focusSpot, 'spotX'), false);
  // Cursor visibility gates Cursor_draw only; the drawMap transfer badge is an independent branch (d21a42b2,
  // tests/rop1-transfer-badge-visibility.test.js): hidden cursor => no cursor art, badge still painted.
  const hidden = h.ctx.buildSceneState({ ...snap, cursor: { ...snap.cursor, visible: false } });
  assert.equal(hidden.map.cursor, null); assert.deepEqual(hidden.badge, scene.badge);
  assert.equal(h.ctx.buildSceneState({ ...snap, useData: [0, 0, -1] }).badge, null);
});
test('all five shipped direct-focus sites are non-scrolling, unlike the large controlled fixture', () => {
  const actual = result.state.direct_focus_actual_map_geometry;
  assert.equal(actual.cases, 5); assert.equal(actual.differences, 0);
  assert.ok(actual.sites.every(s => s.maxscroll.x === 0 && s.maxscroll.y === 0));
  assert.equal(result.candidates[14].classification, 'NON_SCROLLING_SHIPPED_SITES');
  const uncertain = classifyRoomCandidates({ ...result.summary, direct_focus_scrolling_sites: 1 });
  assert.equal(uncertain[14].classification, 'REVIEW_REQUIRED');
});
test('actual host-to-renderer traces include baseline controls and all 66 signed shake pairs', () => {
  assert.equal(result.rendering.shake_delivery.cases, 66); assert.equal(result.rendering.mask_centers_during_shake.cases, 66);
  assert.equal(result.rendering.focus_centers.cases, 3); assert.equal(result.rendering.focus_centers.differences, 0);
  assert.equal(result.rendering.mask_centers_during_shake.differences, 0);
  assert.equal(result.rendering.covered_badge.cases, 2);
  assert.deepEqual(result.rendering.effect_layer_order.map(r => r.label), ['flash', 'cover', 'blind', 'focus']);
  assert.equal(result.rendering.vm_shake_trace_count3.length, 6);
  assert.ok(result.rendering.vm_shake_trace_count3.some(r => r.vm_offset.some(n => n !== 0)));
});
test('a host spot-alias spread cannot move the steady spot off the stored point', async () => {
  // ME-1: native drawMap 0x4fbac..0x4fbe0 centers the steady spotlight on
  // the stored [cam,#0x38/#0x3c] words, never on cursor aliases. The replay
  // harness synthesizes focus records WITH spotX/spotY (150,140 vs stored
  // 21,54), so spreading the full record used to move the mask; the
  // renderer now ignores the aliases in every phase.
  const changed = replaceHostText(source, '{ x: snap.focus.x, y: snap.focus.y, phase: snap.focus.phase, counter: snap.focus.counter }',
    '{ ...snap.focus }');
  assert.notEqual(JSON.stringify(changed), JSON.stringify(source));
  const bad = await replayRoomRendering(extractRoomHost(changed), m);
  assert.equal(bad.focus_centers.differences, 0); // stored center in all phases
});
test('two original entry/selected-exit traces retain explicit route limits', () => {
  assert.deepEqual(result.original_lamp_exits.map(x => [x.from, x.chunk, x.to]), [[24, 15, 22], [27, 11, 29]]);
  for (const row of result.original_lamp_exits) {
    assert.equal(row.native_after_load_flashlight, false); assert.ok(row.entry_steps > 0);
    assert.match(row.scope, /guard.*NOT proved/);
    assert.equal(Boolean(row.host_flashlight), row.web_after_destination_entry_flashlight);
  }
});
test('all 15 candidates are unique and contradictory or missing evidence fails closed', () => {
  assert.equal(CANDIDATE_IDS.length, 15); assert.equal(new Set(CANDIDATE_IDS).size, 15);
  assert.deepEqual(result.candidates.map(c => c.id), CANDIDATE_IDS);
  assert.throws(() => classifyRoomCandidates({}), /Missing evidence/);
  const contradicted = classifyRoomCandidates({ ...result.summary, focus_center_differences: 1, shake_resume_differences: 1 });
  for (const i of [0, 11, 12]) assert.equal(contradicted[i].classification, 'REVIEW_REQUIRED');
  const fixed = classifyRoomCandidates({ ...result.summary, cover_completion_differences: 0, shake_delivery_differences: 0 });
  assert.equal(fixed[8].classification, 'NOT_REPRODUCED'); assert.equal(fixed[5].classification, 'NOT_REPRODUCED');
});
test('CLI rejects overwrite and duplicate/unknown/missing arguments before doing work', () => {
  const tool = resolve(root, 'tools/rop-audit/rop1-room-effects-fast-audit.mjs'), existing = resolve(root, 'package.json');
  const before = readFileSync(existing);
  for (const args of [['--output', existing], ['--unknown', 'x'], ['--root'], ['--root', '.', '--root', '.']]) {
    const run = spawnSync(process.execPath, [tool, ...args], { encoding: 'utf8', windowsHide: true });
    assert.equal(run.status, 2); assert.match(run.stderr, /Refusing to overwrite|Usage/);
  }
  assert.deepEqual(readFileSync(existing), before);
});
});

// --- tests/rop-audit-fast-rop1-room-visibility.test.js ---
await __suiteDescribe("rop-audit-fast-rop1-room-visibility", async () => {
// Approved ROP1-B380 (S03-01): single declaration of the exact outside-room
// pixel delta. Native drawMap 0x4f71c paints placed sprites with only the
// LCD clip (MC_grpInitContext 0x60420 leaves clip at (0,0)-(0x7fffffff)),
// so the 11 rest rows below overhang the show rect (17,97,206,206); pack 1
// clips exactly these native margin pixels to the room rect. Every
// clip assertion below is bound to this declaration, including the rendered-
// pixel test, which renders the complete shipped frame and compares the
// port framebuffer with the independent native composite for each
// placement/sequence/frame listed here.
// Native background bound: drawMap 0x4f870 bl to DM_DrawTileMirror 0x3309c;
// sprite call: drawMap 0x4f9e4..0x4fa0c to drawAniObj 0x3a21c with no clip.
// Native part loop: SS_DrawSpriteColl 0x5cf40, count at 0x5d098, per-part
// bl at 0x5d10c, loop at 0x5d120.
// Digests below come from executing the original ELF (SS_DrawSpriteColl to
// MI_DrawImage to DM_DrawImageClip, 0x5264c/0x5d110) against the APK VFS:
// frameSha256 is the SHA-256 of the 240x400 RGB565 room-layer framebuffer
// with only the declared outside pixels masked to zero (B380), and
// outsideSha256 is the SHA-256 of JSON.stringify of the native outside
// [x,y,rgb565] list in row-major order. Both are pinned per row.
const B380_ROWS = [
  { map: 17, index: 3, sequence: 1, frame: 0, origin: { x: -2, y: 2 }, pixels: 91, frameSha256: '110f4a7903fdef9bee19a27fbe1511b955cfd9fca3af2597cead49c1e6bfec41', outsideSha256: 'ff3f395c9fc5d5be8d100435f26ef62e65ec672f20d2a5df4cbb8448bf5933c0', extraInside: 0 },
  { map: 17, index: 3, sequence: 2, frame: 0, origin: { x: -2, y: 2 }, pixels: 91, frameSha256: '5895e9ffa278a99f1532e4d6a30dd4dcfa03ddc93bf871ad83db508147df8235', outsideSha256: 'aea0121213c47d062853e78aa717d57df183eb4815bc391f849944d3e1f3a4c0', extraInside: 0 },
  { map: 20, index: 1, sequence: 1, frame: 0, origin: { x: -1, y: 134 }, pixels: 24, frameSha256: '6a3b9b5193763a8b269d57779f0df006cbbf089db89272766fe6c76726ec6afa', outsideSha256: '482267c77848e7f18638ecda5b34d5bcbaa5742e419cd89ba71e6aed64d8e2f0', extraInside: 0 },
  { map: 20, index: 1, sequence: 2, frame: 0, origin: { x: -1, y: 134 }, pixels: 24, frameSha256: 'd50cb7094bfd265fc5723448e760399d5228813f302eeaac75e75058787f9c61', outsideSha256: 'cbff937357b1d0b55a2e874ba0331f9e739b5490181c8092b2ddb66d31e2bb80', extraInside: 0 },
  { map: 20, index: 4, sequence: 1, frame: 0, origin: { x: 126, y: 139 }, pixels: 32, frameSha256: '6de5be612d16fdc9be12e0a5570926ee03537d2b68b3eff11989388e5fbde650', outsideSha256: 'b5dd05cb6b93debc6e294d091590efe709249e60f097827ac7eecd2855cba9fe', extraInside: 0 },
  { map: 20, index: 6, sequence: 0, frame: 0, origin: { x: 36, y: 148 }, pixels: 45, frameSha256: '5dfaed87ec0b0e23476c3e288b367351da015ad2cc0443dd2f45870cdba87fd0', outsideSha256: '76b2d7e3356d421e1671807944f6e58cfb34e52d08c8cea5d4e9982d977b173f', extraInside: 0 },
  { map: 21, index: 1, sequence: 1, frame: 0, origin: { x: -1, y: 52 }, pixels: 124, frameSha256: 'c3e8d539f6ed5baf0a6a19840f74dc4bceae25602110eb44a75d3fd69dd60905', outsideSha256: '752aa66a5c96cca967f3972d738881010ef28832018b944b7292939388a44972', extraInside: 26 },
  { map: 21, index: 1, sequence: 2, frame: 0, origin: { x: -1, y: 52 }, pixels: 124, frameSha256: 'aea9b723036ae1822277d2c23e97595081bfe58247ce780e6d2b2e142a9330b1', outsideSha256: '752aa66a5c96cca967f3972d738881010ef28832018b944b7292939388a44972', extraInside: 0 },
  { map: 114, index: 1, sequence: 1, frame: 0, origin: { x: -1, y: 139 }, pixels: 15, frameSha256: '1be184c2afe6db3774938352cf2165fe6fc625b013e26438c85e98a977331ffb', outsideSha256: '2ba175a17a979de9f70637adf5a19b20880af73816aea9516ae7d19b6157e11e', extraInside: 0 },
  { map: 114, index: 1, sequence: 2, frame: 0, origin: { x: -1, y: 139 }, pixels: 15, frameSha256: 'a7cf2cf35dc7b2374b83d3635d58eb286115cc01250fad154a4bf0172fbfe078', outsideSha256: '2ba175a17a979de9f70637adf5a19b20880af73816aea9516ae7d19b6157e11e', extraInside: 803 },
  { map: 115, index: 0, sequence: 0, frame: 0, origin: { x: 43, y: 148 }, pixels: 45, frameSha256: 'f442f61e132dc0afb27fbd8e2be8ce59a1285225bf26892ea58475bf6845b987', outsideSha256: '6364baddb95b203384b0c5b1a3883815f840c4afa39484072cb4b17a0e1efd8d', extraInside: 0 },
];
const B380_APPROVED_MARGIN_PIXELS = B380_ROWS.map(r => r.pixels);
const B380_SHOW_RECT = { left: 17, top: 97, right: 223, bottom: 303 };
const root = resolve(__TESTS_DIR, '..'), result = await runVisibilityAudit(root, { measureSource: false });
const m = await loadRoomModules(root), corpus = readVisibilityCorpus(root, m), vmCorpus = readVmCorpus(root, m);
const host = extractRoomHost(readRop1HostSources(root));
// Rendered-pixel B380 checker: loads the complete shipped frame for each
// declared row through the production asset/part path (loadManifest,
// singleImage/groupChildren, sprites.directionParts, Renderer.loadImage,
// Renderer.paintMap with the world placement), hashes the RGB565
// room-layer framebuffer against the independent native composite in
// B380_ROWS, and derives the native outside list with an unclipped manual
// blit of the same loaded canvases (independent paint, no paintMap clip).
// The same render runs against the controls below and must reject them.
const manifestJson = JSON.parse(readFileSync(resolve(root, 'public/assets/manifest.json'), 'utf8'));
const b380Manifest = loadManifest(manifestJson, { base: '/' });
const mapsById = new Map(m.mapsJson.maps.map(mp => [mp.id, mp]));
const b380Sprites = m.spriteModule.loadSprites(m.spritesJson);
function rgb565Buffer(lcd) {
  const { data } = lcd.getContext('2d').getImageData(0, 0, 240, 400);
  const pixels = Buffer.alloc(240 * 400 * 2);
  for (let n = 0; n < data.length; n += 4) {
    const r = data[n] >> 3, g = data[n + 1] >> 2, b = data[n + 2] >> 3;
    pixels.writeUInt16LE((r << 11) | (g << 5) | b, n / 2);
  }
  return pixels;
}
function rgb565Diff(actual, expected) {
  let inside = 0, outside = 0, firstInside = null;
  for (let y = 0; y < 400; y++) for (let x = 0; x < 240; x++) {
    const off = (y * 240 + x) * 2;
    if (actual.readUInt16LE(off) === expected.readUInt16LE(off)) continue;
    if (x >= 17 && x < 223 && y >= 97 && y < 303) {
      inside++;
      if (!firstInside) firstInside = { x, y, actual: actual.readUInt16LE(off), expected: expected.readUInt16LE(off) };
    } else outside++;
  }
  return { inside, outside, firstInside };
}
function outsideLitCount(buffer) {
  let lit = 0;
  for (let y = 0; y < 400; y++) for (let x = 0; x < 240; x++) {
    if (x >= 17 && x < 223 && y >= 97 && y < 303) continue;
    if (buffer.readUInt16LE((y * 240 + x) * 2)) lit++;
  }
  return lit;
}
async function b380Assets(env) {
  const staging = new Renderer(env.createCanvas(240, 400));
  const assets = [];
  for (const declared of B380_ROWS) {
    const map = mapsById.get(declared.map);
    assert.ok(map, `map ${declared.map}`);
    const spot = map.sprites[declared.index];
    assert.ok(spot, `sprite ${declared.map}/${declared.index}`);
    assert.ok(Number.isInteger(spot.resourceId), 'resource id');
    const id = String(spot.resourceId).padStart(2, '0');
    const entry = b380Sprites.get(`os/_SPR_ANI_${id}`);
    assert.ok(entry, `sprite definition ${id}`);
    const parts = m.spriteModule.directionParts(entry, declared.sequence, declared.frame, 1);
    const bgRef = singleImage(b380Manifest, `mt/_IMG_M_${String(map.imageId).padStart(2, '0')}`);
    const background = await staging.loadImage(bgRef.src, bgRef.format);
    assert.deepEqual([background.width, background.height], [206, 206], `background size for map ${declared.map}`);
    const images = await Promise.all(groupChildren(b380Manifest, `o/_IMG_ANI_${id}`)
      .map(ref => staging.loadImage(ref.src, ref.format, { discardGamma: true })));
    assets.push({ declared, x: spot.x, y: spot.y, parts, background, images });
  }
  return assets;
}
function b380RenderAll(env, RendererClass, assets) {
  const rows = [];
  for (const asset of assets) {
    const lcd = env.createCanvas(240, 400);
    const renderer = new RendererClass(lcd);
    renderer.clear();
    renderer.paintMap(viewportGeometry(206, 206), asset.background, [asset.images],
      [{ x: asset.x, y: asset.y, parts: asset.parts }], []);
    const buffer = rgb565Buffer(lcd);
    rows.push({ declared: asset.declared, asset, buffer,
      sha256: createHash('sha256').update(buffer).digest('hex'), outsideLit: outsideLitCount(buffer) });
  }
  return rows;
}
function b380ManualOutside(env, assets) {
  const rows = [];
  for (const asset of assets) {
    const lcd = env.createCanvas(240, 400);
    const ctx = lcd.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, 240, 400);
    ctx.drawImage(asset.background, 17, 97);
    for (const part of asset.parts) ctx.drawImage(asset.images[part.image], 17 + asset.x + part.x, 97 + asset.y + part.y);
    const { data } = ctx.getImageData(0, 0, 240, 400);
    const list = [];
    for (let y = 0; y < 400; y++) for (let x = 0; x < 240; x++) {
      const n = (y * 240 + x) * 4;
      const word = ((data[n] >> 3) << 11) | ((data[n + 1] >> 2) << 5) | (data[n + 2] >> 3);
      if (word === 0) continue;
      if (x >= 17 && x < 223 && y >= 97 && y < 303) continue;
      list.push([x, y, word]);
    }
    rows.push({ declared: asset.declared, list,
      sha256: createHash('sha256').update(JSON.stringify(list)).digest('hex') });
  }
  return rows;
}

test('unsealed visibility audit is incomplete and never a complete pack certificate', () => {
  assert.equal(result.status, 'INCOMPLETE'); assert.equal(result.full_pack_parity, 'NOT_PROVEN');
  assert.equal(result.source_before, null); assert.equal(result.source_after, null);
  assert.equal(result.tools_unchanged, true); assert.equal(result.raw_inputs_unchanged, true);
  assert.equal(result.reviewed_native.length, 20);
  assert.ok(result.not_checked.some(s => /indirect\/external/.test(s)));
  assert.ok(result.not_checked.some(s => /Special GM/.test(s)));
});
test('same root cannot reuse cached modules for another audit', async () => {
  await assert.rejects(runVisibilityAudit(root), /fresh process.*ESM/);
});
test('context proof binds ELF, calloc relocation, all 34 direct callers and the initialized clip', () => {
  const bytes = readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32'));
  const proof = readVisibilityContract(bytes); assert.equal(proof.context_calls.length, 34);
  assert.deepEqual([...new Set(proof.context_calls.map(c => c.selector))].sort(), [1, 2, 3]);
  assert.deepEqual(proof.initialized_clip, { left: 0, top: 0, right: 2147483647, bottom: 2147483647 });
  bytes[500] ^= 1; assert.throws(() => readVisibilityContract(bytes), /Unreviewed native binary/);
});

const direction = (a = [127], b = [127], parts = []) => [...a, ...b, parts.length, ...parts.flat()];
const frame = a => [...direction(a, [99, 88, 77, 66]), ...direction([111, 112, 113, 114]), ...direction(), ...direction()];
test('collision loader is last PRESENT direction-1 A box, not first/current/B/other direction', () => {
  const raw = Buffer.from([0, 2, 3, ...frame([1, 2, 126, 127]), ...frame([248, 247, 129, 127]), ...frame(), 0]);
  const got = parseNativeCollision(raw);
  assert.deepEqual(got.collisions, [{ x: -8, y: -9, w: -126, h: -128, last_frame: 1 }, { x: 0, y: 0, w: 0, h: 0, last_frame: null }]);
  assert.equal(got.parsed.sequences[0].frames.length, 3); assert.equal(got.parsed.sequences[1].frameCount, 0);
});
test('width/height increment is truncated to a signed byte and absent-only sequences remain calloc zero', () => {
  const wrap = parseNativeCollision(Buffer.from([0, 1, 1, ...frame([255, 254, 127, 255])]));
  assert.deepEqual(wrap.collisions[0], { x: -1, y: -2, w: -128, h: 0, last_frame: 0 });
  assert.deepEqual(parseNativeCollision(Buffer.from([0, 1, 1, ...frame()])).collisions[0], { x: 0, y: 0, w: 0, h: 0, last_frame: null });
});
test('collision parser rejects truncated and trailing bytes and negative signed header fields', () => {
  for (const raw of [[], [0], [128], [0, 128], [0, 1], [0, 1, 1, 127]]) assert.throws(() => parseNativeCollision(Buffer.from(raw)));
  assert.throws(() => parseNativeCollision(Buffer.from([0, 0, 0])), /exact EOF/);
});
test('108 original definitions and paired image groups are independently bound to pinned raw digests', () => {
  assert.equal(corpus.sprites.size, 108); assert.equal(corpus.art.size, 108); assert.equal(corpus.pins.length, 216);
  assert.equal(result.summary.maps, 71); assert.equal(result.summary.placement_sequence_combinations, 374);
  assert.equal(corpus.sprites.get(0).collisions[0].x, -7);
  assert.equal(corpus.sprites.get(0).collisions[0].w, 12);
  const changed = { ...m, spritesJson: structuredClone(m.spritesJson) };
  changed.spritesJson.sprites.find(d => d.name === 'os/_SPR_ANI_00').parsed.sequences[0].frames[0].directions[0].collisionA.width++;
  assert.throws(() => readVisibilityCorpus(root, changed));
});
test('normal u16 and GM u32 image-group headers keep exact child order and reject truncation', () => {
  assert.equal(readImageGroup(Buffer.from([1, 0, 1, 0, 0, 0, 42]), 2)[0].bytes[0], 42);
  assert.equal(readImageGroup(Buffer.from([1, 0, 0, 0, 1, 0, 0, 0, 43]), 4)[0].bytes[0], 43);
  assert.throws(() => readImageGroup(Buffer.from([1, 0, 9, 0, 0, 0, 42]), 2), /Truncated/);
  assert.throws(() => readImageGroup(Buffer.from([0, 0, 0]), 2), /exact EOF/);
});
test('culling preserves native double-position sums rather than substituting normal AABB geometry', () => {
  assert.deepEqual(nativeSpriteCullBox({ x: 5, y: 6 }, { x: -8, y: -9, w: 127, h: 0 }), { left: 2, top: 3, right: 129, bottom: 3 });
  assert.throws(() => nativeSpriteCullBox({ x: 32768, y: 0 }, { x: 0, y: 0, w: 0, h: 0 }), /Signed16/);
  assert.throws(() => nativeSpriteCullBox({ x: 0, y: 0 }, { x: 0, y: 0, w: 128, h: 0 }), /Signed8/);
});
test('signed-byte size bound proves every valid box draws for shipped show dimensions', () => {
  assert.deepEqual(result.culling.minimum_show, { w: 174, h: 176 }); assert.equal(result.culling.signed8_bound_always_draws, true);
  assert.equal(signedByteCullAlwaysDraws({ w: 127, h: 127 }), true);
  assert.equal(signedByteCullAlwaysDraws({ w: 126, h: 127 }), false);
  assert.throws(() => signedByteCullAlwaysDraws({ w: 0, h: 127 }));
  const v = { x: 50, y: 60, w: 127, h: 127 };
  for (let w = -128; w <= 127; w++) for (let h = -128; h <= 127; h++)
    for (const [left, top] of [[49, 59], [49, 60], [50, 59], [-100000, 100000]])
      assert.equal(nativeCullDraw({ left, top, right: left + w, bottom: top + h }, v), true);
});
test('culling census covers all 4141 legal camera predicates and exposes empty-sequence exclusions', () => {
  assert.equal(result.culling.camera_predicates, 4141); assert.equal(result.culling.native_skips, 0);
  assert.equal(result.culling.request_and_advance_differences, 0); assert.equal(result.culling.empty_sequences_not_compared.length, 6);
  assert.equal(result.culling.sprite_position_write_sites, 0);
  assert.equal(result.culling.original_position_write_sites.length, 5);
  assert.ok(result.culling.original_position_write_sites.every(s => s.operands[0] === 4));
});
test('a non-shipped small-view/collision control detects missing culling instead of always passing', () => {
  const sample = structuredClone(m.mapsJson.maps.find(map => map.sprites.some(s => s.resourceId === 0)));
  sample.sprites = [{ resourceId: 0, x: 0, y: 0, eventId: null }]; sample.spriteResources = [0];
  const changed = { ...m, mapsJson: { ...m.mapsJson, maps: [sample] }, originalContext: { ...m.originalContext,
    imageDimensions: { ...m.originalContext.imageDimensions, [sample.imageId]: { w: 40, h: 40 } } } };
  const sprites = new Map(corpus.sprites), def = structuredClone(sprites.get(0));
  def.collisions = def.collisions.map(() => ({ x: -8, y: -9, w: 100, h: 100, last_frame: 0 })); sprites.set(0, def);
  const bad = censusCulling(changed, host, { ...corpus, sprites }, vmCorpus);
  assert.ok(bad.request_and_advance_differences > 0); assert.equal(bad.signed8_bound_always_draws, false);
});

function pngChunk(type, bytes) {
  const head = Buffer.alloc(8), tail = Buffer.alloc(4); head.writeUInt32BE(bytes.length); head.write(type, 4);
  tail.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), bytes]))); return Buffer.concat([head, bytes, tail]);
}
function png(width, height, color, raw, palette = null, extra = []) {
  const header = Buffer.alloc(13); header.writeUInt32BE(width); header.writeUInt32BE(height, 4); header[8] = 8; header[9] = color;
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), pngChunk('IHDR', header),
    ...(palette ? [pngChunk('PLTE', Buffer.from(palette))] : []), ...extra, pngChunk('IDAT', deflateSync(Buffer.from(raw))), pngChunk('IEND', Buffer.alloc(0))]);
}
test('palette PNG ignores tRNS, keeps black opaque and keys RGB565-quantized magenta', () => {
  const bytes = png(3, 1, 3, [0, 0, 1, 2], [0, 0, 0, 255, 0, 255, 248, 3, 248], [pngChunk('tRNS', Buffer.from([0, 255, 255]))]);
  const { rgba } = decodeVisibilityPng(bytes, 'png'); assert.deepEqual([rgba[3], rgba[7], rgba[11]], [255, 0, 0]);
});
test('all five PNG filters decode to the same native RGBA source values', () => {
  const row = [10, 20, 30, 40, 50, 60, 70, 80];
  for (let filter = 0; filter <= 4; filter++) {
    const encoded = row.map((v, i) => { const a = i >= 4 ? row[i - 4] : 0; return (v - (filter === 1 || filter === 4 ? a : filter === 3 ? a >> 1 : 0) + 256) & 255; });
    const decoded = decodeVisibilityPng(png(2, 1, 6, [filter, ...encoded]), 'rgb565-indexed');
    assert.deepEqual([...decoded.rgba], row);
  }
});
test('PNG previous-row Up/Average/Paeth predictors reconstruct known two-row palette indices', () => {
  const palette = Array.from({ length: 32 }, (_, i) => [i * 3, i * 2, i]).flat();
  // Known encoded rows include Paeth choosing above, left and upper-left.
  for (const [filter, encoded, indices] of [[2, [5, 254, 255], [15, 18, 29]], [3, [10, 1, 5], [15, 18, 29]],
    [4, [5, 254, 255], [15, 18, 29]], [4, [5, 245, 9], [15, 9, 29]], [4, [15, 4, 255], [25, 29, 29]]]) {
    const got = decodeVisibilityPng(png(3, 2, 3, [0, 10, 20, 30, filter, ...encoded], palette), 'png');
    assert.deepEqual([...got.rgba.slice(12)], indices.flatMap(i => [i * 3, i * 2, i, 255]));
  }
});
test('PNG bounds, CRC, palette index, filter, EOF and format corruption fail closed', () => {
  const good = png(1, 1, 3, [0, 0], [10, 20, 30]);
  assert.throws(() => decodeVisibilityPng(good.subarray(0, good.length - 1), 'png'));
  const crcBad = Buffer.from(good); crcBad[20] ^= 1; assert.throws(() => decodeVisibilityPng(crcBad, 'png'), /CRC/);
  assert.throws(() => decodeVisibilityPng(png(1, 1, 3, [0, 1], [10, 20, 30]), 'png'), /palette index/);
  assert.throws(() => decodeVisibilityPng(png(1, 1, 3, [5, 0], [10, 20, 30]), 'png'), /filter/);
  assert.throws(() => decodeVisibilityPng(Buffer.concat([good, Buffer.from([0])]), 'png'));
  assert.throws(() => decodeVisibilityPng(good, 'made-up'), /format/);
});
test('overhang census distinguishes LCD rejection, black margin, special path and normal source pixels', () => {
  assert.equal(result.margins.direction1_frames, 414); assert.equal(result.margins.direction1_parts, 233);
  assert.equal(result.margins.rows.length, 15);
  const black = result.margins.rows.find(r => r.map === 27); assert.equal(black.opaque_pixels, 11); assert.equal(black.colored_pixels, 0);
  assert.ok(result.margins.rows.filter(r => r.map === 32).every(r => r.unmasked_inner_margin_pixels === 0));
  assert.equal(result.margins.rows.filter(r => r.special_GM_path).length, 1);
  assert.equal(result.clip_controls.length, B380_APPROVED_MARGIN_PIXELS.length);
  assert.deepEqual(result.clip_controls.map(r => r.native_inner_margin_pixels), B380_APPROVED_MARGIN_PIXELS);
  assert.ok(result.clip_controls.every(r => r.web_clipped_pixels === r.native_inner_margin_pixels));
  assert.ok(result.clip_controls.every(r => JSON.stringify(r.recorded_clip) === JSON.stringify(B380_SHOW_RECT)),
    'production records the exact room-rect clip (B380 declaration)');
  // Tool-internal legacy rows only flip nativeLcdClip, which the B380 sprite
  // path no longer reads; they are reported for completeness, not used as
  // the negative control (the 1px-inside control below is).
  assert.ok(result.legacy_negative_control.rows.every(r => r.web_clipped_pixels === r.native_inner_margin_pixels));
});
test('clip boundary is inclusive at left/top and exclusive at right/bottom', () => {
  const c = { left: 17, top: 97, right: 223, bottom: 303 };
  assert.equal(clipAdmits(c, 17, 97), true); assert.equal(clipAdmits(c, 222, 302), true);
  for (const [x, y] of [[16, 99], [223, 100], [53, 303]]) assert.equal(clipAdmits(c, x, y), false);
});

test('geometry recorder executes actual native HUD writes and does not pretend synthetic readback is pixel parity', async () => {
  const ref = image => ({ url: image.src, format: image.format });
  const scene = { screen: 'scene', map: null, hud: { outer: false, bottom: 'full', textRight: null,
    ui: m.assets.groupChildren(m.manifest, 'p/_IMG_G_UI').map(ref),
    touch: ref(m.assets.singleImage(m.manifest, 'c/RPT_Touch')) } };
  const labels = [[73, 386, 9, 12], [94, 386, 10, 12], [115, 386, 10, 12], [137, 386, 8, 12], [157, 386, 10, 12]];
  const boundsOf = rects => {
    const minX = Math.min(...rects.map(r => r[0])), minY = Math.min(...rects.map(r => r[1]));
    const maxX = Math.max(...rects.map(r => r[0] + r[2])), maxY = Math.max(...rects.map(r => r[1] + r[3]));
    return [minX, minY, maxX - minX, maxY - minY];
  };
  const toRects = rows => rows.map(r => [r.x, r.y, r.w, r.h]);
  // Pack1 LBack/center/RBack are DM_FillRectAlphaRGB black150 (2134a845) plus
  // the five center-strip label clips. Phase 3A batches the full bottom strip
  // into one putImageData covering the exact bounding union of all 18 rounded
  // backing rows and 5 label clips; when drawNativeScreenImageClip is replaced
  // (DroppedHud), the unbatched fallback writes each of the three consolidated
  // backing panel bounding boxes without the 5 label clips.
  const panels = [leftBackingRows(), centerBackingRows(), rightBackingRows()].map(toRects);
  const backingPanels = panels.map(boundsOf);
  const expected = [boundsOf([...panels.flat(), ...labels])];
  class ClippedHud extends m.renderer.Renderer {
    paintHudFullBottom(...args) {
      this.ctx.save(); this.ctx.beginPath(); this.ctx.rect(0, 0, 1, 1); this.ctx.clip();
      try { return super.paintHudFullBottom(...args); } finally { this.ctx.restore(); }
    }
  }
  const paint = await recordVisibilityPaint({ ...m, renderer: { ...m.renderer, Renderer: ClippedHud } }, scene);
  const writes = paint.ops.filter(o => o.op === 'pixelWrite');
  assert.deepEqual(writes.map(o => o.args), expected);
  assert.ok(writes.every(o => o.raster === 'synthetic-opaque-readback'));
  assert.ok(writes.every(o => JSON.stringify(o.clip) === JSON.stringify({ left: 0, top: 0, right: 240, bottom: 400 })),
    'actual putImageData writes ignore even an explicitly active narrow Canvas clip');
  assert.match(paint.raster_scope, /Geometry only.*synthetic/);
  class DroppedHud extends m.renderer.Renderer { drawNativeScreenImageClip() {} }
  const dropped = await recordVisibilityPaint({ ...m, renderer: { ...m.renderer, Renderer: DroppedHud } }, scene);
  assert.deepEqual(dropped.ops.filter(o => o.op === 'pixelWrite').map(o => o.args), backingPanels,
    'a missing production helper cannot be supplied by the recorder: only the native backing panel writes remain, no label clips');
  assert.notDeepEqual(dropped.ops.filter(o => o.op === 'pixelWrite').map(o => o.args), expected);
});
test('Approved B380 delta is exact; a 1px-inside clip is detected beyond it', async () => {
  // The old LegacyClip only set nativeLcdClip:false, which the B380 sprite
  // path no longer reads (renderer.js clips every placed sprite to the show
  // rect), so it produced identical pixels and could not prove the audit
  // detects a non-approved clip. This control really narrows the clip 1px
  // inside the show rect via an extra Canvas clip around paintMap.
  class InsideClip extends m.renderer.Renderer {
    paintMap(geometry, background, images, sprites, markers, options) {
      const showX = geometry.mapW >= VIEWPORT.w ? VIEWPORT.x : VIEWPORT.x + ((VIEWPORT.w - geometry.displayedW) >> 1);
      const showY = geometry.mapH >= VIEWPORT.h ? VIEWPORT.y : VIEWPORT.y + ((VIEWPORT.h - geometry.displayedH) >> 1);
      this.ctx.save();
      this.ctx.beginPath();
      this.ctx.rect(showX + 1, showY + 1, geometry.displayedW - 2, geometry.displayedH - 2);
      this.ctx.clip();
      try { return super.paintMap(geometry, background, images, sprites, markers, options); }
      finally { this.ctx.restore(); }
    }
  }
  const inside = { ...m, renderer: { ...m.renderer, Renderer: InsideClip } };
  const rows = await replayClipRows(root, inside, host, result.margins);
  assert.equal(rows.length, B380_APPROVED_MARGIN_PIXELS.length);
  assert.deepEqual(rows.map(r => r.native_inner_margin_pixels), B380_APPROVED_MARGIN_PIXELS);
  // Narrowing does not change the outside-room margin count...
  assert.ok(rows.every(r => r.web_clipped_pixels === r.native_inner_margin_pixels));
  // ...but the recorded geometry moves 1px inside on every side, which the
  // audit records exactly. The next test measures the actual rendered
  // in-room loss this causes; rectangle-area arithmetic is not used.
  const narrowed = { left: 18, top: 98, right: 222, bottom: 302 };
  assert.ok(rows.every(r => JSON.stringify(r.recorded_clip) === JSON.stringify(narrowed)),
    '1px-inside control is recorded as a different clip');
  assert.ok(rows.every(r => JSON.stringify(r.recorded_clip) !== JSON.stringify(B380_SHOW_RECT)),
    'control differs from the approved production clip');
  const entry = await replayOriginalMap20(root, inside, host, result.margins, corpus);
  assert.equal(entry.web_clipped_pixels, B380_APPROVED_MARGIN_PIXELS[5]);
  assert.equal(entry.native_inner_margin_pixels, B380_APPROVED_MARGIN_PIXELS[5]);
});
test('Approved B380 delta matches actual rendered pixels inside and outside the room', async () => {
  // Native rule: drawMap 0x4f870 bounds the background to the 206x206 show
  // rect, while placed sprites use only the LCD clip (MC_grpInitContext
  // 0x60420 leaves clip (0,0)-(0x7fffffff)). SS_DrawSpriteColl 0x5cf40 loops
  // over every part of the frame (count at 0x5d098, bl at 0x5d10c, loop at
  // 0x5d120), so the port renders the complete shipped frame: every part in
  // order through the production asset/part path. Pack 1 clips exactly the
  // 11 declared outside-room pixels; inside the room every pixel must equal
  // the independent native composite (frameSha256 above), and the
  // unclipped manual blit must reproduce the declared outside list
  // (outsideSha256). Geometry counts alone accept a dropped part, so the
  // check below renders real pixels and a dropped-part control must fail.
  class InsideClipPixels extends Renderer {
    paintMap(geometry, background, images, sprites, markers, options) {
      const showX = geometry.mapW >= VIEWPORT.w ? VIEWPORT.x : VIEWPORT.x + ((VIEWPORT.w - geometry.displayedW) >> 1);
      const showY = geometry.mapH >= VIEWPORT.h ? VIEWPORT.y : VIEWPORT.y + ((VIEWPORT.h - geometry.displayedH) >> 1);
      this.ctx.save();
      this.ctx.beginPath();
      this.ctx.rect(showX + 1, showY + 1, geometry.displayedW - 2, geometry.displayedH - 2);
      this.ctx.clip();
      try { return super.paintMap(geometry, background, images, sprites, markers, options); }
      finally { this.ctx.restore(); }
    }
  }
  class BackgroundInsideClip extends Renderer {
    paintMap(geometry, background, images, sprites, markers, options) {
      const drawImage = this.ctx.drawImage;
      this.ctx.drawImage = (source, ...args) => {
        if (source !== background) return drawImage.call(this.ctx, source, ...args);
        this.ctx.save();
        this.ctx.beginPath();
        this.ctx.rect(18, 98, 204, 204);
        this.ctx.clip();
        try { return drawImage.call(this.ctx, source, ...args); }
        finally { this.ctx.restore(); }
      };
      try { return super.paintMap(geometry, background, images, sprites, markers, options); }
      finally { this.ctx.drawImage = drawImage; }
    }
  }
  class InvisibleSprites extends Renderer {
    drawSpriteParts(images, parts, x, y, _alpha, ...flags) {
      return super.drawSpriteParts(images, parts, x, y, 0, ...flags);
    }
  }
  class TruncatedPlacedParts extends Renderer {
    drawSpriteParts(images, parts, x, y, alpha, ...flags) {
      return super.drawSpriteParts(images, parts.slice(0, 1), x, y, alpha, ...flags);
    }
  }
  const env = createSoftwareCanvas(root);
  try {
    const assets = await b380Assets(env);
    assert.equal(assets.length, B380_ROWS.length);
    const production = b380RenderAll(env, Renderer, assets);
    const outside = b380ManualOutside(env, assets);
    const wordAt = (buffer, x, y) => buffer.readUInt16LE((y * 240 + x) * 2);
    for (let i = 0; i < production.length; i++) {
      const row = production[i], manual = outside[i], declared = row.declared;
      const label = `map ${declared.map}/${declared.index}/${declared.sequence}`;
      const margin = result.margins.rows.find(r => r.map === declared.map && r.index === declared.index
        && r.sequence === declared.sequence && r.frame === declared.frame);
      assert.ok(margin, `margin row for ${label}`);
      assert.deepEqual(margin.origin, declared.origin, `origin for ${declared.map}/${declared.index} matches B380 declaration`);
      assert.equal(margin.unmasked_inner_margin_pixels, declared.pixels, `audit margin for ${label}`);
      assert.equal(manual.list.length, declared.pixels, `native outside-room pixels for ${label} match declaration`);
      assert.equal(manual.sha256, declared.outsideSha256, `native outside digest for ${label} matches B380_ROWS`);
      assert.equal(row.sha256, declared.frameSha256, `approved framebuffer ${declared.map}/${declared.index}/${declared.sequence} must match`);
      assert.equal(row.outsideLit, 0, `port outside-room pixels are exactly the declared delta for ${label}`);
    }
    // The dropped-part control must lose these exact in-room pixels while
    // the outside delta stays identical.
    const truncated = b380RenderAll(env, TruncatedPlacedParts, assets);
    const map21 = production.find(row => row.declared.map === 21 && row.declared.sequence === 1);
    const map21Cut = truncated.find(row => row.declared.map === 21 && row.declared.sequence === 1);
    assert.equal(wordAt(map21.buffer, 35, 217), 27501, 'map 21 second-part pixel (35,217) keeps native RGB565 0x6b6d');
    assert.equal(wordAt(map21Cut.buffer, 35, 217), 8875, 'truncated map 21 loses the second part at (35,217)');
    const map114 = production.find(row => row.declared.map === 114 && row.declared.sequence === 2);
    const map114Cut = truncated.find(row => row.declared.map === 114 && row.declared.sequence === 2);
    assert.equal(wordAt(map114.buffer, 44, 219), 8454, 'map 114 second-part pixel (44,219) keeps native RGB565');
    assert.equal(wordAt(map114Cut.buffer, 44, 219), 0, 'truncated map 114 loses the second part at (44,219)');
    // The same checker must reject each control: all differ inside the room
    // while the outside-room delta stays unchanged. The dropped-part control
    // differs only on multi-part frames.
    for (const [name, mutant] of [['1px-inside clip', b380RenderAll(env, InsideClipPixels, assets)],
      ['background-only clip', b380RenderAll(env, BackgroundInsideClip, assets)],
      ['invisible sprite', b380RenderAll(env, InvisibleSprites, assets)],
      ['dropped parts', truncated]]) {
      for (let i = 0; i < production.length; i++) {
        const diff = rgb565Diff(mutant[i].buffer, production[i].buffer);
        const label = `map ${production[i].declared.map}/${production[i].declared.index}/${production[i].declared.sequence}`;
        if (name === 'dropped parts') {
          assert.equal(diff.inside, production[i].declared.extraInside, `${name} in-room loss for ${label}`);
        } else {
          assert.ok(diff.inside > 0, `${name} changes in-room pixels for ${label}`);
        }
        assert.equal(diff.outside, 0, `${name} keeps the outside delta for ${label}`);
      }
    }
  } finally { env.restore(); }
});
test('actual map20 entry reaches the original seq0 part with real HUD and no supplied motion change', () => {
  const e = result.original_entry; assert.equal(e.map, 20); assert.equal(e.entry_steps, 32); assert.equal(e.sequence, 0);
  // B380 declaration: map20 seq0 margin is B380_APPROVED_MARGIN_PIXELS[5].
  assert.equal(e.native_inner_margin_pixels, B380_APPROVED_MARGIN_PIXELS[5]);
  assert.equal(e.web_clipped_pixels, B380_APPROVED_MARGIN_PIXELS[5]);
  assert.equal(e.later_web_draw_bounds_cover_pixels, 0); assert.equal(e.native_later_placed_any_frame_bounds_cover_pixels, 0);
  assert.deepEqual(e.hud, { outer: true, bottom: 'full' }); assert.deepEqual(e.draw_xy, [53, 245]);
  assert.ok(e.examples.every(p => p.y === 303)); assert.match(e.scope, /not new-game/);
});
test('classification does not call absent culling a shipped bug or eleven clipping rows eleven causes', () => {
  assert.equal(result.candidates[0].classification, 'SHIPPED_SPRITE_CULL_ALWAYS_ADMITS_VALID_BOXES');
  assert.equal(result.candidates[0].cause, null); assert.equal(result.candidates[1].cause, 'P1-SHOW-RECT-CLIP');
  assert.throws(() => classifyVisibility({}), /Missing evidence/);
  assert.equal(classifyVisibility({ ...result.summary, cull_differences: 1 })[0].classification, 'REVIEW_REQUIRED');
  assert.equal(classifyVisibility({ ...result.summary, minimum_show_width: 100 })[0].classification, 'REVIEW_REQUIRED');
  // B380 declaration: the rest clip differs from native by exactly the
  // declared outside-room delta (B380_APPROVED_MARGIN_PIXELS).
  assert.equal(result.candidates[1].classification, 'DIFFERENCE_IN_INITIALIZED_NORMAL_IMAGE_PATH');
  assert.equal(classifyVisibility({ ...result.summary, legacy_clip_differences: 0, clip_control_differences: 0, original_entry_clipped_pixels: 0, legacy_entry_clipped_pixels: 0 })[1].classification, 'REVIEW_REQUIRED'); // zeroing both clip counters restores the no-difference branch.
});
test('CLI preserves existing evidence and rejects duplicate unknown and missing arguments', () => {
  const tool = resolve(root, 'tools/rop-audit/rop1-room-visibility-fast-audit.mjs'), path = resolve(root, 'package.json'), before = readFileSync(path);
  for (const args of [['--output', path], ['--root'], ['--unknown', '.'], ['--root', '.', '--root', '.']]) {
    const run = spawnSync(process.execPath, [tool, ...args], { encoding: 'utf8', windowsHide: true });
    assert.equal(run.status, 2); assert.match(run.stderr, /Refusing to overwrite|Usage/);
  }
  assert.deepEqual(readFileSync(path), before);
});
});

// --- tests/rop-audit-fast-rop1-slate-render.test.js ---
await __suiteDescribe("rop-audit-fast-rop1-slate-render", async () => {
  const CAUSES = __imp_2_CAUSES;
const root = resolve(__TESTS_DIR, '..');
let result, art, guest;
before(async () => {
  const apk = readFileSync(resolve(root, 'roomofprey1_64bit_v6.apk'));
  guest = readPack1ApkMember(apk, 'assets/guest/libroomofprey1.arm32');
  const vfs = readPack1ApkMember(apk, 'assets/data.vfs.mp3');
  art = loadSlateRasters(root, vfs, readSlateGeometry(vfs), JSON.parse(readFileSync(resolve(root, 'public/assets/manifest.json'), 'utf8')));
  result = await runSlateRenderAudit(root, { measureSource: false });
});

function packed({ width = 3, height = 1, palette = [0, 0xf81f, 0xffff], pixels = [0x12, 0x00], type = 20 } = {}) {
  const b = Buffer.alloc(6 + palette.length * 2 + pixels.length); b[0] = type; b[1] = palette.length;
  b.writeUInt16LE(width, 2); b.writeUInt16LE(height, 4);
  palette.forEach((v, i) => b.writeUInt16LE(v, 6 + i * 2)); b.set(pixels, 6 + palette.length * 2); return b;
}
function canvas(w, h, sources = new Map()) {
  const element = { width: w, height: h }, errors = [], raster = attachAuditRaster(element, sources, errors);
  return { element, errors, ...raster };
}
function correctedRows() {
  return result.rows.map(r => ({ ...r, composites: r.composites.map(c => ({ ...c, canvas: { differences: 0 }, composite: { differences: 0 } })),
    observations: r.observations.map(o => ({ ...o, differences: 0, base_draws: 1, puts: 1 })) }));
}
function nested(source, name) {
  const hits = [], walk = node => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration' && node.id?.name === name) hits.push(source.slice(...node.range));
    for (const v of Object.values(node)) if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') walk(v);
  };
  walk(parse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true })); assert.equal(hits.length, 1); return hits[0];
}

describe('Pack1 slate original pixels and actual mounted renderer audit', () => {
  it('does not certify an unsealed run or whole-pack parity', () => {
    assert.equal(result.status, 'INCOMPLETE'); assert.equal(result.full_pack_parity, 'NOT_PROVEN');
    assert.equal(result.source_before, null); assert.equal(result.source_after, null);
    assert.ok(result.not_checked.some(s => s.includes('physical')));
  });
  it('requires fresh processes for the same source', async () => {
    await assert.rejects(runSlateRenderAudit(root, { measureSource: false }), /fresh process/);
  });
  it('pins original guest identity and565 dispatch/render spans', () => {
    const proof = readSlateRenderContract(guest); assert.equal(proof.reviewed.length, 8);
    assert.ok(proof.rules.some(s => s.includes('INSTEAD')));
    const corrupt = Buffer.from(guest); corrupt[200] ^= 1; assert.throws(() => readSlateRenderContract(corrupt));
  });
  it('reads high nibble first, padded odd rows, first magenta and zero transparency', () => {
    const r = decodeSlatePacked(packed()); assert.deepEqual([...r.words], [0, 0xffff, 0]);
    assert.equal(r.stride, 2); assert.deepEqual([...r.data.slice(4, 8)], [255, 255, 255, 255]);
  });
  it('keys only the first duplicate magenta entry, independently of type flag', () => {
    for (const type of [4, 20]) {
      const r = decodeSlatePacked(packed({ width: 2, palette: [0xf81f, 0xf81f], pixels: [0x01], type }));
      assert.deepEqual([...r.words], [0, 0xf81f]); assert.equal(r.data[7], 255);
    }
  });
  it('reads eight-bit indices with the same zero skip', () => {
    const r = decodeSlatePacked(packed({ width: 2, palette: [0x7e0, 0], pixels: [0, 1], type: 8 }));
    assert.deepEqual([...r.words], [0x7e0, 0]);
  });
  it('rejects truncated, trailing, invalid type and absent palette indices', () => {
    const b = packed(); assert.throws(() => decodeSlatePacked(b.subarray(0, -1)));
    assert.throws(() => decodeSlatePacked(Buffer.concat([b, Buffer.from([0])])));
    const wrong = Buffer.from(b); wrong[0] = 0x18; assert.throws(() => decodeSlatePacked(wrong));
    assert.throws(() => decodeSlatePacked(packed({ pixels: [0xf2, 0] })));
  });
  it('compares all nine original image occurrences with the served PNG pixels', () => {
    assert.equal(result.summary.source_images, 9); assert.equal(result.summary.source_pixels, 42916);
    assert.equal(result.summary.source_differences, 0); assert.ok(art.checks.every(c => c.differences === 0));
  });
  it('references selected replacement last, not base-plus-highlight overlay', () => {
    const positions = [{ x: 77, y: 103 }, { x: 69, y: 95 }, { x: 23, y: 49 }];
    for (const selected of [0, 1, 2]) {
      const r = nativeSlatePicture(art.images, positions, selected, new Uint8ClampedArray(120 * 146 * 4));
      assert.equal(r.plan.length, 4); assert.equal(r.plan.at(-1).child, 4 + 2 * selected);
      assert.ok(!r.plan.some(d => d.child === 3 + 2 * selected));
    }
  });
  it('has18 unique controlled entries, all positions earned through real inputs', () => {
    assert.equal(SLATE_RENDER_LAYOUTS.length, 6); assert.equal(result.rows.length, 18);
    assert.equal(new Set(result.rows.map(r => r.name)).size, 18);
    assert.ok(result.rows.every(r => r.entry.map === 22 && r.entry.item === 43 && r.entry.chunk === 20 && r.inputs.length >= 2));
  });
  it('keeps canvas-before-put as an independent painter control', () => {
    assert.equal(result.summary.canvas_control_differences, 0);
    assert.ok(result.rows.every(r => r.composites.every(c => c.canvas.differences === 0)));
  });
  it('observes the changed frame and three bounded idle checkpoints per trace', () => {
    assert.equal(result.summary.observed_frames, 72); assert.equal(result.summary.idle_samples, 54);
    assert.ok(result.rows.every(r => r.observations.map(o => o.label).join('|') === 'changed-selection|idle-next-frame|idle-second-frame|idle-ten-more-frames'));
  });
  it('classifies failures dynamically and allows all checks to match after a future fix', () => {
    assert.deepEqual(classifySlateRender(correctedRows()), { additional: [], review_required: false });
    const rows = correctedRows(); rows[0].composites[0].composite.differences = 1;
    assert.deepEqual(classifySlateRender(rows).additional, [CAUSES.composite]);
  });
  it('requires clear-without-base-write evidence for the cache finding', () => {
    const rows = correctedRows(), o = rows[0].observations[1]; o.differences = 1; o.full_clears = 2; o.base_draws = 0; o.puts = 0;
    assert.deepEqual(classifySlateRender(rows), { additional: [CAUSES.cache], review_required: false });
    o.full_clears = 0; assert.equal(classifySlateRender(rows).review_required, true);
  });
  it('does not fold unexplained canvas/selector failures into known causes', () => {
    const rows = correctedRows(); rows[0].composites[0].canvas.differences = 1;
    assert.equal(classifySlateRender(rows).review_required, true);
    rows[0].composites[0].canvas.differences = 0; rows[0].observations[0].differences = 1;
    assert.equal(classifySlateRender(rows).review_required, true);
  });
  it('rejects missing rows, duplicate names and absent observation evidence', () => {
    assert.throws(() => classifySlateRender([])); const rows = correctedRows(); rows[1].name = rows[0].name;
    assert.throws(() => classifySlateRender(rows)); const missing = correctedRows(); missing[0].observations.pop();
    assert.throws(() => classifySlateRender(missing));
  });
  it('actual production painter preserves original layers on repeated unchanged frames', () => {
    const source = readFileSync(resolve(root, 'src/packs/rop1/presentation/minigames/view.js'), 'utf8');
    const paint = nested(source, 'paintSlate'), chrome = nested(source, 'paintSlateChrome');
    const sources = new Map(), pieces = art.images.map((im, i) => {
      const src = `fixture:${i}`; sources.set(src, { width: im.width, height: im.height, data: im.data });
      return { img: { src, width: im.width, height: im.height }, buf: { w: im.width, h: im.height, data: im.data } };
    });
    const c = canvas(240, 400, sources), slate = { loaded: true, lastKey: '', base: pieces[2], layers: [pieces[3], pieces[5], pieces[7]],
      frames: [pieces[4], pieces[6], pieces[8]], boxes: [pieces[0], pieces[1]], bg: null, cancel: null };
    const ctx = vm.createContext({ slate, art12: {}, loadSlateArt() {}, frameCtx: () => c.ctx,
      paintDimmedBackground(x) { x.fillStyle = '#000'; x.fillRect(0, 0, 240, 400); }, buildSlateDrawList, compositeSlate,
      SLATE_W: 120, SLATE_H: 146, SLATE_BASE_X: 60, SLATE_BASE_Y: 127 });
    vm.runInContext(`${paint}\n${chrome}`, ctx);
    for (const selectedLayer of [0, 1, 2]) {
      const snap = { positions: [{ x: 39, y: 41 }, { x: 35, y: 29 }, { x: 12, y: 6 }], selectedLayer };
      for (let frame = 0; frame < 3; frame++) {
        ctx.paintSlate(snap); const reference = nativeSlatePicture(art.images, snap.positions, selectedLayer, c.element.auditBackdrop, { boxes: true });
        assert.equal(countPixelDifferences(reference.data, c.ctx.getImageData(60, 127, 120, 146).data).differences, 0);
      }
    }
    assert.deepEqual(c.errors, []);
    assert.equal(result.summary.composite_differences, 0);
    assert.equal(result.summary.differing_frame_samples, 0);
    assert.equal(result.summary.idle_missing_picture_samples, 0);
  });
  it('CLI refuses overwriting evidence and rejects repeated/unknown arguments', () => {
    const script = resolve(root, 'tools/rop-audit/rop1-slate-render-fast-audit.mjs');
    for (const args of [['--output', 'package.json'], ['--root', '.', '--root', '.'], ['--what', 'x']]) {
      assert.throws(() => execFileSync(process.execPath, [script, ...args], { cwd: root, stdio: 'pipe', windowsHide: true }));
    }
  });
});

describe('bounded audit raster is an observable canvas, not last-put-only storage', () => {
  it('supports reviewed RGB, short hex and alpha-fill syntax', () => {
    assert.deepEqual(parseAuditColor('#000'), [0, 0, 0, 255]); assert.deepEqual(parseAuditColor('rgba(0,0,0,0.588)'), [0, 0, 0, 150]);
    assert.deepEqual(parseAuditColor('rgb(70,70,70)'), [70, 70, 70, 255]); assert.throws(() => parseAuditColor('red'));
  });
  it('clear after put actually erases old pixels', () => {
    const c = canvas(2, 1), im = c.ctx.createImageData(2, 1); im.data.fill(255); c.ctx.putImageData(im, 0, 0);
    c.ctx.fillStyle = '#000'; c.ctx.fillRect(0, 0, 2, 1); assert.deepEqual([...c.pixels()], [0, 0, 0, 255, 0, 0, 0, 255]);
  });
  it('transparent put overwrites destination while transparent draw preserves it', () => {
    const sources = new Map([['t', { width: 1, height: 1, data: Uint8ClampedArray.from([255, 0, 255, 0]) }]]), c = canvas(1, 1, sources);
    c.ctx.fillStyle = '#fff'; c.ctx.fillRect(0, 0, 1, 1); c.ctx.drawImage({ src: 't' }, 0, 0); assert.equal(c.pixels()[3], 255);
    c.ctx.putImageData(c.ctx.createImageData(1, 1), 0, 0); assert.deepEqual([...c.pixels()], [0, 0, 0, 0]);
  });
  it('decodes canvas-to-canvas draws and restores fill state', () => {
    const a = canvas(1, 1), b = canvas(1, 1); a.ctx.fillStyle = '#f00'; a.ctx.save(); a.ctx.fillStyle = '#0f0'; a.ctx.restore();
    a.ctx.fillRect(0, 0, 1, 1); b.ctx.drawImage(a.element, 0, 0); assert.deepEqual([...b.pixels()], [255, 0, 0, 255]);
  });
  it('retains errors even when a best-effort painter catches them', () => {
    const c = canvas(1, 1); assert.throws(() => c.ctx.drawImage({ src: 'missing' }, 0, 0)); assert.ok(c.errors.length);
    assert.throws(() => c.ctx.scale(2, 2)); assert.throws(() => { c.ctx.globalCompositeOperation = 'screen'; });
  });
  it('rejects fractional/scaled/non-binary image operations', () => {
    const sources = new Map([['x', { width: 1, height: 1, data: Uint8ClampedArray.from([1, 2, 3, 128]) }]]), c = canvas(2, 2, sources);
    assert.throws(() => c.ctx.drawImage({ src: 'x' }, 0, 0)); assert.throws(() => c.ctx.drawImage({ src: 'x' }, 0, 0, 1, 1, 0, 0, 2, 2));
    assert.throws(() => c.ctx.fillRect(0.5, 0, 1, 1));
  });
  it('resizes storage and clears without preserving stale put bytes', () => {
    const c = canvas(1, 1); c.ctx.fillStyle = '#fff'; c.ctx.fillRect(0, 0, 1, 1); c.element.width = 2;
    assert.deepEqual([...c.pixels()], new Array(8).fill(0));
  });
  it('ignores invisible RGB but compares alpha and visible pixel color', () => {
    assert.equal(countPixelDifferences(Uint8ClampedArray.from([255, 0, 255, 0]), new Uint8ClampedArray(4)).differences, 0);
    assert.equal(countPixelDifferences(Uint8ClampedArray.from([0, 0, 0, 255]), new Uint8ClampedArray(4)).differences, 1);
  });
});
});

// --- tests/rop-audit-fast-rop1-slate-touch.test.js ---
await __suiteDescribe("rop-audit-fast-rop1-slate-touch", async () => {
  const CAUSES = __imp_3_CAUSES;
  const HOST_NAMES = __imp_4_HOST_NAMES;
const root=resolve(__TESTS_DIR,'..'),tool=resolve(root,'tools/rop-audit/rop1-slate-touch-fast-audit.mjs');
const apk=readFileSync(resolve(root,'roomofprey1_64bit_v6.apk')),vfs=readPack1ApkMember(apk,'assets/data.vfs.mp3');
const result=await runSlateTouchAudit(root,{measureSource:false}),g=result.geometry;
const row=name=>{const r=result.rows.find(x=>x.name===name);assert.ok(r);return r;};
const observation=(r,label)=>{const o=r.observations.find(x=>x.label===label);assert.ok(o);return o;};

test('unsealed execution remains incomplete and same-root ESM reuse is refused',async()=>{
  assert.equal(result.status,'INCOMPLETE');assert.equal(result.full_pack_parity,'NOT_PROVEN');
  assert.equal(result.source_before,null);assert.equal(result.source_after,null);assert.equal(result.tools_unchanged,true);
  await assert.rejects(runSlateTouchAudit(root),/fresh process.*ESM/);
});

test('APK VFS and slate group are independently byte-bound before consulting port metadata',()=>{
  assert.equal(vfs.length,3871981);assert.equal(g.vfs_sha256,VFS_SHA);assert.equal(g.records,522);
  assert.deepEqual(g.record,{index:27,hash:0x997ce7b7,payload_offset:105382,size:30600,sha256:GROUP_SHA});
  assert.deepEqual(readSlateGeometry(vfs),g);
});

test('unreviewed APK/VFS bytes and member paths are refused without extraction',()=>{
  assert.throws(()=>readPack1ApkMember(apk,'assets/../data.vfs.mp3'),/Unreviewed APK member/);
  const bad=Buffer.from(vfs);bad[105390]^=1;assert.throws(()=>readSlateGeometry(bad),/Unreviewed original VFS/);
  assert.throws(()=>readSlateGeometry(vfs.subarray(0,-1)),/Unreviewed original VFS/);
});

test('all nine original dimensions include unequal layer widths and heights',()=>{
  assert.deepEqual(g.children.map(c=>[c.w,c.h]),[[7,7],[7,7],[120,146],[43,24],[43,24],[51,49],[51,49],[97,94],[97,94]]);
  assert.deepEqual(g.layers,[{w:43,h:24},{w:51,h:49},{w:97,h:94}]);
  assert.equal(g.children[0].offset,8);assert.equal(g.children.at(-1).offset+g.children.at(-1).size,g.record.size);
  assert.ok(g.children.every(c=>/^[a-f0-9]{64}$/.test(c.sha256)));
});

test('original initialization centers the picture and uses layer WIDTH for both limits',()=>{
  assert.deepEqual(g.base,{x:60,y:127,w:120,h:146});
  assert.deepEqual(g.limits,[{x:77,y:103},{x:69,y:95},{x:23,y:49}]);
  const n=new NativeSlateTouch(g);assert.deepEqual(n.positions,g.limits);assert.equal(n.selectedLayer,0);
  n.positions[0].x=0;assert.equal(g.limits[0].x,77);
});

test('native input dispatch, inclusive comparisons, loader and geometry calls are binary-bound',()=>{
  const b=readFileSync(resolve(root,'.analysis/rop4/native/libroomofprey1.arm32')),c=readSlateTouchContract(b);
  assert.equal(c.reviewed.length,24);assert.equal(c.resource_name,'i/_IMG_M_3');assert.match(c.move_event,/21 returns/);
  assert.match(c.geometry,/real layer width and height/);b[500]^=1;assert.throws(()=>readSlateTouchContract(b),/Unreviewed native binary/);
});

test('picture and selector right/bottom edges are included in the original',()=>{
  for(const [x,y]of [[60,127],[180,127],[60,273],[180,273]])assert.deepEqual(nativeSlateHit(g,x,y),{kind:'move'});
  for(let i=0;i<3;i++)for(const [dx,dy]of [[0,0],[7,0],[0,7],[7,7]])
    assert.deepEqual(nativeSlateHit(g,62+9*i+dx,262+dy),{kind:'select',layer:i});
  assert.deepEqual(nativeSlateHit(g,70,265),{kind:'move'});assert.equal(nativeSlateHit(g,181,200),null);
});

test('cancel has inclusive bounds, separate from picture and selector priority',()=>{
  for(const [x,y]of [[188,368],[238,368],[188,398],[238,398]])assert.deepEqual(nativeSlateHit(g,x,y),{kind:'cancel'});
  for(const [x,y]of [[187,380],[239,380],[200,367],[200,399]])assert.equal(nativeSlateHit(g,x,y),null);
});

test('absolute touch centers use actual heights, independently of the width-based y limits',()=>{
  assert.deepEqual([0,1,2].map(i=>nativeSlatePosition(g,i,120,180)),[{x:39,y:41},{x:35,y:29},{x:12,y:6}]);
  for(let i=0;i<3;i++){assert.deepEqual(nativeSlatePosition(g,i,0,0),{x:0,y:0});assert.deepEqual(nativeSlatePosition(g,i,239,399),g.limits[i]);}
});

test('native helpers reject unreviewed coordinates, layers and event types',()=>{
  for(const p of [[-1,5],[240,5],[5,-1],[5,400],[1.5,50]])assert.throws(()=>nativeSlateHit(g,...p));
  assert.throws(()=>nativeSlatePosition(g,3,100,180));assert.throws(()=>nativeSlatePosition(g,0,100.5,180));
  const n=new NativeSlateTouch(g);assert.throws(()=>n.event(22,100,180));assert.throws(()=>n.event(19,0,180));
});

test('DOWN waits for Render; UP/CANCEL do not clear the stored slate point',()=>{
  const n=new NativeSlateTouch(g),before=n.snapshot();assert.equal(n.event(19,120,180),true);
  assert.deepEqual(n.snapshot(),before);assert.equal(n.event(20,120,180),false);assert.deepEqual(n.pending,{x:120,y:180});
  n.render();assert.deepEqual(n.positions[0],{x:39,y:41});assert.equal(n.pending,null);
});

test('MOVE21 neither replaces a pending point nor moves an already rendered layer',()=>{
  const n=new NativeSlateTouch(g);n.event(19,120,180);assert.equal(n.event(21,160,230),false);
  n.render();const before=n.snapshot();n.event(21,30,80);n.render();assert.deepEqual(n.snapshot(),before);
  n.event(20,30,80);n.event(21,160,230);n.render();assert.deepEqual(n.snapshot(),before);
});

test('only the first positive-x DOWN before Render is kept; next frame accepts a new tap',()=>{
  const n=new NativeSlateTouch(g);n.event(19,100,180);n.event(20,100,180);assert.equal(n.event(19,160,230),false);
  n.render();assert.deepEqual(n.positions[0],{x:19,y:41});assert.equal(n.event(19,160,230),true);n.render();
  assert.deepEqual(n.positions[0],{x:77,y:91});
});

test('selection never moves the selected layer and cancel returns without a success flag',()=>{
  const n=new NativeSlateTouch(g),before=n.snapshot().positions;n.event(19,74,265);n.render();
  assert.equal(n.selectedLayer,1);assert.deepEqual(n.positions,before);n.event(19,238,398);n.render();assert.equal(n.result,'return');
  assert.equal(n.event(19,100,180),false);
});

test('geometry scans the complete logical screen and all original picture center points',()=>{
  assert.equal(result.rules.hit.checked,240*400);assert.equal(result.rules.position.checked,121*147*3);
  assert.equal(result.rules.position.differences,0);assert.equal(result.rules.hit.differences,
    Object.values(result.rules.hit.by_expected).reduce((s,n)=>s+n,0));
  for(const e of result.rules.hit.examples)assert.notDeepEqual(e.expected,e.actual);
});

test('independent matching geometry produces no differences and a shifted center is detected',()=>{
  const correct={slateHitFromPoint:(x,y)=>nativeSlateHit(g,x,y),slateAbsolutePos:({touchX,touchY,layerW})=>
    nativeSlatePosition(g,g.layers.findIndex(l=>l.w===layerW),touchX,touchY)};
  const equal=auditSlateGeometry(g,correct);assert.equal(equal.hit.differences,0);assert.equal(equal.position.differences,0);
  const bad=auditSlateGeometry(g,{...correct,slateAbsolutePos:a=>({...correct.slateAbsolutePos(a),x:-1})});
  assert.equal(bad.position.differences,53361);assert.equal(classifySlate(bad,[]).review_required,true);
});

test('all96 mounted input plans have unique identities and separate observation accounting',()=>{
  assert.equal(result.rows.length,96);assert.equal(new Set(result.rows.map(r=>r.name)).size,96);
  assert.deepEqual(Object.fromEntries(Object.entries(result.summary.categories).map(([k,v])=>[k,v.rows])),{control:24,adapter:12,edge:36,drag:12,queue:6,preload:6});
  assert.equal(result.summary.frame_ticks,222);assert.equal(result.summary.observed_samples,420);
  for(const r of result.rows){assert.equal(r.equal,r.mismatches===0);assert.equal(r.mismatches,r.observations.filter(o=>!o.equal).length);}
});

test('approved ROP1-B44 keeps the real port limits while the APK oracle stays explicit',()=>{
  const b44=result.approved.b44;
  assert.equal(b44.marker,'Approved ROP1-B44 (S14-02)');assert.equal(b44.doc,'docs/rop1-original-bug-fixes.md');
  assert.deepEqual(b44.native_limits,g.limits);assert.deepEqual(b44.port_limits,[{x:77,y:122},{x:69,y:97},{x:23,y:52}]);
  assert.deepEqual(b44.y_delta,[19,2,3]);
  for(const layer of [0,1,2]){
    const r=row(`tap-${layer}-0`),initial=observation(r,'initial');
    assert.deepEqual(initial.actual.positions,b44.port_limits);
    assert.deepEqual(initial.expected.positions,b44.port_limits);
    assert.deepEqual(initial.native_expected.positions,b44.native_limits);
    assert.deepEqual(initial.b44_delta,[{layer:0,native_y:103,port_y:122},{layer:1,native_y:95,port_y:97},{layer:2,native_y:49,port_y:52}]);
  }
});

test('all delivered APK events preserve type, coordinates and pointer identity through the actual bridge',()=>{
  for(const r of result.rows){assert.equal(r.inputs.reduce((s,v)=>s+v.delivered,0),r.bridge_calls.length);
    r.inputs.forEach((v,i)=>{
      assert.ok(v.delivered===0||v.delivered===1);
      if(v.delivered===0){assert.equal(v.event,null);assert.equal(v.type,'pointermove');assert.equal(v.native_accepted,false);return;}
      assert.deepEqual(v.event,{name:'touch',args:[v.type==='pointerdown'?19:v.type==='pointermove'?21:20,v.x,v.y,0]});
      if(v.type!=='pointerdown')assert.equal(v.native_accepted,false);
    });}
  assert.equal(result.bridge.guest_sha256,result.native.native_sha256);
});

test('unmodified DEX suppresses MOVE without DOWN and after UP with zero-event deltas',()=>{
  const bare=row('move-only-0');
  assert.equal(bare.bridge_calls.length,0);assert.deepEqual(bare.inputs.map(i=>[i.type,i.delivered]),[['pointermove',0]]);
  for(const r of result.rows.filter(r=>r.category==='drag')){
    const release=r.inputs.findIndex(i=>i.type==='pointerup'||i.type==='pointercancel');
    assert.ok(release>=0);const after=r.inputs.slice(release+1);
    assert.ok(after.length===1&&after.every(i=>i.type==='pointermove'&&i.delivered===0&&i.event===null));
  }
  const tap=row('tap-0-0');
  assert.deepEqual(tap.inputs.map(i=>[i.type,i.delivered]),[['pointerdown',1],['pointerup',1]]);
});

test('raw map22 item43 entry and native opcode19 are bound independently of the test input path',()=>{
  assert.equal(result.census.maps,71);assert.equal(result.census.raw_map_digest,'e007531c225ffb34f6e4a40d8c1dbfd118a0e10d21b0b52d99f7873cc4512419');
  assert.deepEqual(result.census.entry,{id:3,map:22,event:8,item:43,flags:[],chunk:20,offset:7});
});

test('normal taps, unpressed moves, outside taps and interior cancel are positive controls',()=>{
  const controls=result.rows.filter(r=>r.category==='control');assert.equal(controls.length,24);assert.ok(controls.every(r=>r.equal));
  for(let layer=0;layer<3;layer++){
    const r=row(`other-control-${layer}-0`);assert.equal(r.final.actual.result,'return');assert.equal(r.host_resolves.length,1);
    assert.deepEqual(r.host_resolves[0].result,{id:3,outcome:'return'});
  }
});

test('drag traces start from matching DOWN and record differences before possibly equal final positions',()=>{
  for(const r of result.rows.filter(r=>r.category==='drag')){
    assert.equal(observation(r,'down').equal,true);const release=observation(r,'release');
    assert.deepEqual(observation(r,'move-after-release').actual,release.actual);
    assert.deepEqual(observation(r,'move-after-release').expected,release.expected);
  }
  const r=row('drag-0-inside-pointerup');assert.deepEqual(observation(r,'down').expected.positions[0],{x:39,y:41});
  assert.deepEqual(observation(r,'move-0').expected.positions[0],{x:39,y:41});
});

test('pending-art rows observe unchanged reference geometry and a matching retap after actual loading',()=>{
  for(const r of result.rows.filter(r=>r.category==='preload')){
    const first=observation(r,'before-art');assert.deepEqual(observation(r,'after-art').expected,first.expected);
    assert.deepEqual(observation(r,'settled-art').expected,first.expected);assert.equal(observation(r,'retap-after-art').equal,true);
    assert.equal(first.at_ms,observation(r,'after-art').at_ms);
  }
});

test('real nested frame adapter is extracted exactly once and kept distinct from native coordinates',()=>{
  const a=extractSlatePointAdapter(readFileSync(resolve(root,'src/packs/rop1/presentation/minigames/view.js'),'utf8'));
  assert.equal(a.source_lf_sha256,result.frame_adapter_lf_sha256);
  assert.match(a.coordinate_helper_lf_sha256,/^[a-f0-9]{64}$/);
  assert.throws(()=>extractSlatePointAdapter('function unrelated(){}'),/Review changed frame adapter/);
  const plain=p=>JSON.parse(JSON.stringify(p));
  assert.deepEqual(plain(a.point(120,180)),{x:120,y:180});
  assert.deepEqual(plain(a.point(120.75,180.5)),{x:120,y:180});
  assert.deepEqual(plain(a.point(239.9,399.9)),{x:239,y:399});
});

test('adapter census covers only actual picture move targets and labels axis differences',()=>{
  assert.equal(result.rules.adapter.checked,(121*147-3*8*8)*3);
  assert.equal(result.rules.adapter.differences,Object.values(result.rules.adapter.by_axis).reduce((s,n)=>s+n,0));
  for(const e of result.rules.adapter.examples)assert.notDeepEqual(e.expected,e.actual);
  const r=row('adapter-0-0');assert.deepEqual(r.final.expected.positions[0],{x:42,y:41});
});

test('an exact-coordinate adapter removes roundoff without changing native center rules',()=>{
  const web={slateAbsolutePos:({touchX,touchY,layerW})=>nativeSlatePosition(g,g.layers.findIndex(l=>l.w===layerW),touchX,touchY)};
  assert.equal(auditSlateAdapter(g,web,{point:(x,y)=>({x,y})}).differences,0);
});

test('a clamped second touch can conceal the shared queue difference and is not forced to fail',()=>{
  const r=row('burst-1-select-then-position');assert.deepEqual(r.inputs.filter(i=>i.type==='pointerdown').map(i=>i.native_accepted),[true,false]);
  assert.equal(r.final.expected.selectedLayer,2);assert.deepEqual(r.final.expected.positions,result.approved.b44.port_limits);
  assert.deepEqual(r.final.native_expected.positions,g.limits);
  assert.equal(r.equal,r.observations.every(o=>o.equal));
});

test('shared DOM factory preserves optional raster sources while default audits keep no-op painting',()=>{
  const create=createMiniExitDomFactory(root),rasters=new Map([['fixture',{w:2,h:1,data:Uint8ClampedArray.from([1,2,3,4,5,6,7,8])}]]);
  const a=create();try{const canvas=a.dom.document.createElement('canvas');canvas.getContext('2d').drawImage({src:'fixture'});
    assert.equal(canvas._drawnSrc,null);}finally{a.restore();}
  const b=create({rasterSources:rasters,preserveImageDraw:true});try{const c=b.dom.document.createElement('canvas'),ctx=c.getContext('2d');
    ctx.drawImage({src:'fixture'});assert.deepEqual([...ctx.getImageData().data],[1,2,3,4,5,6,7,8]);}finally{b.restore();}
});

test('replay never assigns web positions, selection, limits, popup or results directly',()=>{
  const ast=parse(readFileSync(tool,'utf8'),{ecmaVersion:'latest',sourceType:'module'});
  const fn=ast.body.map(n=>n.declaration??n).find(n=>n.id?.name==='replaySlateTouch');assert.ok(fn);
  const walk=n=>{if(!n||typeof n!=='object')return;
    if(n.type==='AssignmentExpression'&&n.left.type==='MemberExpression')assert.ok(!['positions','selectedLayer','limits','popup','result'].includes(n.left.property.name));
    if(n.type==='CallExpression'&&n.callee.type==='MemberExpression')assert.ok(!['dispatch','finish','openPopup','setDigits','step'].includes(n.callee.property.name));
    for(const v of Object.values(n))if(Array.isArray(v))v.forEach(walk);else if(v&&typeof v==='object')walk(v);
  };walk(fn);
});

test('actual mounted reversed deltas are detected independently and marked for review',async()=>{
  const m=await loadMiniExitModules(root),Base=m.mini.MiniGameSession;
  class Reversed extends Base {dispatch(a){return super.dispatch(a?.type==='slateMove'?{...a,dx:-(a.dx??0),dy:-(a.dy??0)}:a);}}
  const host=extractHostFunctions(readRop1HostSources(root),HOST_NAMES);
  const r=await replaySlateTouch(root,host,{...m,mini:{...m.mini,MiniGameSession:Reversed}},readPack1Dex(apk),g);
  for(let layer=0;layer<3;layer++)assert.equal(r.rows.find(x=>x.name===`tap-${layer}-0`).equal,false);
  assert.equal(classifySlate(result.rules,r.rows).review_required,true);
});

test('classification is observation-based and the shared queue is not counted as a new cause',()=>{
  assert.deepEqual(result.causes,classifySlate(result.rules,result.rows));
  const clean={hit:{differences:0},position:{differences:0}};
  assert.deepEqual(classifySlate(clean,result.rows.map(r=>({...r,equal:true}))),{additional:[],previously_reported:[],review_required:false});
  assert.deepEqual(classifySlate(clean,[{category:'queue',equal:false}]),{additional:[],previously_reported:[CAUSES.queue],review_required:false});
});

test('scope discloses raster doubles, conditional loading, supplied routes and no full-pack certificate',()=>{
  for(const re of [/No native CPU/,/transparent raster/,/no complete DPR/,/non-IME/,/Original C0/,/earned by view inputs/,
    /duration on real connections/,/previously reported shared/,/completion percentage/,/NOT_PROVEN/])
    assert.ok(result.not_checked.some(s=>re.test(s)),String(re));
});

test('CLI rejects unknown, duplicate or missing options and refuses output overwrite',()=>{
  for(const args of [['--bad'],['--root'],['--root',root,'--root',root],['--output',tool]]){
    const before=readFileSync(tool),r=spawnSync(process.execPath,[tool,...args],{encoding:'utf8',windowsHide:true});
    assert.equal(r.status,2);assert.match(r.stderr,/Usage|overwrite/);assert.deepEqual(readFileSync(tool),before);
  }
});
});

// --- tests/rop-audit-fast-rop1-steam-clock.test.js ---
await __suiteDescribe("rop-audit-fast-rop1-steam-clock", async () => {
  const CAUSES = __imp_5_CAUSES;
const root=resolve(__TESTS_DIR,'..'),tool=resolve(root,'tools/rop-audit/rop1-steam-clock-fast-audit.mjs');
const result=await runSteamClockAudit(root,{measureSource:false});
const row=name=>{const r=result.rows.find(x=>x.name===name);assert.ok(r);return r;};

test('unsealed execution never certifies the whole pack',()=>{
  assert.equal(result.status,'INCOMPLETE');assert.equal(result.full_pack_parity,'NOT_PROVEN');
  assert.equal(result.source_before,null);assert.equal(result.source_after,null);assert.equal(result.tools_unchanged,true);
  assert.equal(result.summary.rule_cases,204339);assert.equal(result.summary.mounted_traces,44);
});
test('same-root ESM cache reuse is refused',async()=>{
  await assert.rejects(runSteamClockAudit(root),/fresh process.*ESM/);
});
test('native hash, branch order, threshold table, success cells and ftime import are pinned',()=>{
  const bytes=readFileSync(resolve(root,'.analysis/rop4/native/libroomofprey1.arm32'));
  const c=readSteamClockContract(bytes);assert.deepEqual(c.thresholds,[0,500,1000,1500,4000]);
  assert.deepEqual(c.check,[0,1,2,5]);assert.match(c.clock,/ftime/);assert.equal(c.reviewed.length,13);
  bytes[500]^=1;assert.throws(()=>readSteamClockContract(bytes),/Unreviewed native binary/);
});
test('original map corpus binds the dryer entry and both clock owners',()=>{
  assert.equal(result.census.maps,71);
  assert.equal(result.census.raw_map_digest,'e007531c225ffb34f6e4a40d8c1dbfd118a0e10d21b0b52d99f7873cc4512419');
  assert.deepEqual(result.census.steam_entry,{map:19,chunk:17,offset:14,opcode:19,operands:[1]});
  assert.deepEqual(result.census.supplied_entry.flags,[76,79]);assert.equal(result.census.supplied_entry.item,32);
  assert.deepEqual(result.census.supplied_gas_source,{map:17,chunk:26,offset:118,opcode:22,operands:[5]});
});
test('strict hold gate is applied after native time backdate; cap is independent',()=>{
  for(const [heat,dt,expected] of [[0,399,0],[0,400,0],[0,401,401],[399,1,399],[399,2,401],
    [400,0,400],[400,1,401],[500,0,500],[3999,1,4000],[3999,2,4000],[4000,10000,4000]])
    assert.equal(nativeHeldHeat(heat,dt),expected);
});
test('grace follows the last painted stage, not current heat or cap',()=>{
  assert.deepEqual([-1,0,1,2].map(nativeGrace),[3000,3000,3000,10000]);
  assert.deepEqual([0,499,500,999,1000,1499,1500,4000].map(nativeStage),[-1,-1,0,0,1,1,2,2]);
});
test('expired grace resets time without subtracting overshoot in that pass',()=>{
  const c={heat:1000,delay:3000,stamp:100000};
  assert.deepEqual(nativeCool(c,102999),c);
  assert.deepEqual(nativeCool(c,103000),{heat:1000,delay:0,stamp:103000});
  const late=nativeCool(c,110000);assert.deepEqual(late,{heat:1000,delay:0,stamp:110000});
  assert.deepEqual(nativeCool(late,110050),{heat:950,delay:0,stamp:110050});
});
test('cooling clears native release stamp at zero and ignores unstamped heat',()=>{
  assert.deepEqual(nativeCool({heat:500,delay:0,stamp:100000},100501),{heat:0,delay:0,stamp:0});
  assert.deepEqual(nativeCool({heat:500,delay:3000,stamp:0},100501),{heat:500,delay:3000,stamp:0});
  assert.deepEqual(nativeCool({heat:0,delay:3000,stamp:100000},100501),{heat:0,delay:3000,stamp:100000});
});
test('oracle refuses negative, fractional, backwards and unreviewed input ranges',()=>{
  for(const v of [-1,4001,1.5,'1',NaN])assert.throws(()=>nativeHeldHeat(v,1));
  for(const v of [-1,100001,0.5])assert.throws(()=>nativeHeldHeat(0,v));
  assert.throws(()=>nativeGrace(3));assert.throws(()=>nativeStage(4001));
  assert.throws(()=>nativeCool({heat:1,delay:1,stamp:100000},100001));
  assert.throws(()=>nativeCool({heat:1,delay:0,stamp:100002},100001));
  const n=new NativeSteamClock();n.frame(100000);assert.throws(()=>n.frame(99999));
  assert.throws(()=>new NativeSteamClock().frame(0));
});
test('native new press backdates by retained heat and valid release restarts grace',()=>{
  const n=new NativeSteamClock();n.frame(100000);n.press(0,100000);n.frame(101000);n.releaseKey(101025);
  assert.equal(n.heat[0],1000);assert.equal(n.release[0],101025);assert.equal(n.delay[0],3000);
  n.frame(104025);n.frame(104075);assert.equal(n.heat[0],950);
  n.press(0,104100);assert.equal(n.pressStamp,103150);n.frame(104200);assert.equal(n.heat[0],1050);
  assert.throws(()=>n.press(1,104200));n.releaseKey(104200);assert.equal(n.release[0],104200);
});
test('native phase reads previous stages and opens success in the next render',()=>{
  const n=new NativeSteamClock();n.frame(100000);let time=100000;
  for(const i of [0,1,2]){n.press(i,time);time+=1600;n.frame(time);n.releaseKey(time);}
  n.press(5,time);time+=1500;n.frame(time);
  assert.equal(n.popup,-1);assert.ok([0,1,2,5].every(i=>n.stages[i]===2));
  n.frame(time+50);assert.equal(n.popup,2);assert.equal(n.held,false);assert.equal(n.heat[5],1550);
});
test('bounded rule sweep includes independent painted-stage fixtures, not played games',()=>{
  assert.deepEqual(result.rules.map(x=>[x.id,x.cases,x.mismatches]),[
    ['backdated-hold',60015,0],['painted-stage-grace',288,0],['grace-and-decay',144036,0]]);
});
test('rule checker detects hold-gate mutation independently of the source oracle',()=>{
  class Broken extends MiniGameSession {updateHeat(now){super.updateHeat(now);if(this.holding){
    const age=now-this.holding.startMs;if(age===400)this.heat[this.holding.index]=400;}}}
  const r=compareSteamRules(Broken);assert.ok(r[0].mismatches>0);assert.equal(r[1].mismatches,0);
});
test('rule checker detects heat-based release grace mutation',()=>{
  class Broken extends MiniGameSession {onRelease(a){const i=this.holding?.index;const r=super.onRelease(a);
    if(i!==undefined)this.decayDelay[i]=this.heat[i]===4000?10000:3000;return r;}}
  assert.ok(compareSteamRules(Broken)[1].mismatches>0);
});
test('rule checker detects immediate subtraction of expired grace overshoot',()=>{
  class Broken extends MiniGameSession {updateHeat(now){const oldDelay=this.decayDelay[0],at=this.releasedAt[0];super.updateHeat(now);
    if(!this.holding&&at!==null&&oldDelay>0&&now-at>oldDelay)this.heat[0]=Math.max(0,this.heat[0]-(now-at-oldDelay));}}
  assert.ok(compareSteamRules(Broken)[2].mismatches>0);
});
test('mounted trace plan earns state without injecting thermal or result arrays',()=>{
  const ast=parse(readFileSync(tool,'utf8'),{ecmaVersion:'latest',sourceType:'module'});
  const fn=ast.body.map(x=>x.declaration??x).find(x=>x.id?.name==='replaySteamClocks');assert.ok(fn);
  const walk=n=>{if(!n||typeof n!=='object')return;
    if(n.type==='AssignmentExpression'&&n.left.type==='MemberExpression')
      assert.ok(!['popup','result','heat','stages','holding','decayDelay','releasedAt'].includes(n.left.property.name));
    if(n.type==='CallExpression'&&n.callee.type==='MemberExpression')assert.ok(!['dispatch','openPopup','finish','step'].includes(n.callee.property.name));
    for(const v of Object.values(n))if(Array.isArray(v))v.forEach(walk);else if(v&&typeof v==='object')walk(v);
  };walk(fn);
});
test('real scheduler counts distinguish callbacks from repeated checkpoint observations',()=>{
  assert.equal(result.rows.length,44);assert.equal(new Set(result.rows.map(x=>x.name)).size,44);
  for(const r of result.rows){assert.ok(r.frame_ticks>0);assert.equal(r.samples,r.frame_ticks+2+r.checkpoints.length);
    assert.match(r.trace_sha256,/^[0-9a-f]{64}$/);assert.equal(r.equal,r.mismatches===0);
    assert.ok(r.examples.length<=3);for(const e of r.examples)assert.notDeepEqual(e.expected,e.actual);
  }
});
test('off-frame keyboard reference uses actual input instant, not the prior sample',()=>{
  const r=row('press-50-25');assert.deepEqual(r.params,{period:50,offset:25});
  assert.equal(r.inputs[0].type,'keydown');assert.equal(r.inputs[0].native_press_stamp,25);
  assert.equal(r.final.expected.heat[0],1575);
  const release=row('release-25');assert.equal(release.inputs[1].at_ms,1025);
  assert.equal(release.inputs[1].native_release_stamp,1025);
  // Actual difference rows are diagnostic, not a requirement that the bug persist.
  assert.equal(r.equal,r.mismatches===0);assert.equal(release.equal,release.mismatches===0);
});
test('long-gap reference has exact 250ms control and keeps room clock independent',()=>{
  for(const mode of ['held','cooling'])for(const delta of [250,251,1000,9000]){
    const r=row(`${mode}-gap-${delta}`),[before,after]=r.checkpoints;
    assert.equal(before.gas_remaining_ms-after.gas_remaining_ms,delta);
    assert.equal(after.at_ms-before.at_ms,delta);
    assert.equal(after.expected.heat[0],mode==='held'?Math.min(4000,1000+delta):Math.max(0,1000-delta));
  }
});
test('aligned reheat controls cover short hold, warm and hot grace to zero',()=>{
  for(const duration of [350,1000,1500,4000]){const r=row(`aligned-reheat-${duration}`);
    assert.equal(r.equal,true);assert.ok(r.final.expected.heat.every(x=>x===0));
    assert.deepEqual(r.inputs.map(x=>x.type),['keydown','keyup','keydown','keyup']);
  }
});
test('success references are one supplied render later, not asserted native FPS',()=>{
  for(const period of [50,100,125,250]){const r=row(`success-phase-${period}`),first=r.checkpoints[0];
    assert.equal(first.expected.popup,-1);assert.equal(r.native_success_ms,first.at_ms+period);
    assert.equal(r.final.expected.popup,2);assert.equal(r.inputs.length,7);
    assert.deepEqual(r.inputs.filter(x=>x.type==='pointerdown').map(x=>x.index),[0,1,2,5]);
  }
});
test('classification is diagnostic and removes causes when observations agree',()=>{
  assert.deepEqual(result.causes,classifySteamClocks(result.rows));
  assert.deepEqual(classifySteamClocks(result.rows.map(r=>({...r,equal:true}))),[]);
  for(const category of Object.keys(CAUSES))assert.deepEqual(classifySteamClocks([{category,equal:false}]),[CAUSES[category]]);
  assert.deepEqual(classifySteamClocks([{category:'control',equal:false}]),[]);
});
test('scope records synthetic states, foreground gaps, no physical touch and incomplete full audit',()=>{
  for(const expression of [/Rule rows supply state/,/Off-frame.*ASCII5/,/Long gaps are foreground/,/starting map19/,
    /No native CPU/,/whole story/,/frame-rate/,/Inactive zero-heat/,/NOT_PROVEN/])
    assert.ok(result.not_checked.some(x=>expression.test(x)),String(expression));
});
test('CLI rejects unknown/duplicate flags and refuses to overwrite evidence',()=>{
  for(const args of [['--unknown','x'],['--root',root,'--root',root],['--output'],['--output',resolve(root,'package.json')]]){
    const r=spawnSync(process.execPath,[tool,...args],{encoding:'utf8',windowsHide:true});assert.equal(r.status,2);
    assert.match(r.stderr,/Usage|Refusing to overwrite/);
  }
});
});

// --- tests/rop-audit-fast-rop1-title-policy.test.js ---
await __suiteDescribe("rop-audit-fast-rop1-title-policy", async () => {
  const CANDIDATE_IDS = __imp_6_CANDIDATE_IDS;
  const HOST_NAMES = __imp_7_HOST_NAMES;
const ROOT = resolve(__TESTS_DIR, '..'), ELF = resolve(ROOT, '.analysis/rop4/native/libroomofprey1.arm32');
const TOOL = resolve(ROOT, 'tools/rop-audit/rop1-title-policy-fast-audit.mjs');
const nativeFixture = { skip: !existsSync(ELF) && 'Original Pack1 ELF unavailable' };
const host = extractHostFunctions(readRop1HostSources(ROOT), HOST_NAMES);
const modules = await loadTitlePolicyModules(ROOT);

test('Native title policy proof pins26 spans and shared latch/state plus distinct rank-read globals', nativeFixture, () => {
  const p = readTitlePolicyContract(readFileSync(ELF)); assert.equal(p.reviewed.length, 26);
  assert.equal(p.globals.titleLatchInit, 0x82a0d); assert.equal(p.globals.titleLatchRender, p.globals.titleLatchInit);
  assert.equal(p.globals.netStateWrite, 0x8f962); assert.equal(p.globals.netStateRead, p.globals.netStateWrite);
  assert.equal(p.globals.mustRankRead, 0x77ef0); assert.equal(p.globals.mustRead, 0x77ef1); assert.equal(p.globals.lcd, 0x8b948);
  for (const address of [0x51f54, 0x5de7c, 0x5e23c, 0x490cc, 0x4e3f8, 0x586f8, 0x587e8, 0x58a74, 0x69740]) {
    assert.ok(p.reviewed.some(s => s.address === address && /^[a-f0-9]{64}$/.test(s.sha256)));
  }
});

test('Changed ELF bytes anywhere refuse reuse of the manually reviewed contract', nativeFixture, () => {
  for (const at of [16, 0x5e128, 0x5873c, 0x766b0]) {
    const b = Buffer.from(readFileSync(ELF)); b[at] ^= 1; assert.throws(() => readTitlePolicyContract(b), /Unreviewed native binary/);
  }
});

test('Native title keys are phone2/up and8/down with wrap, not the PC-numpad policy', () => {
  for (const count of [3, 5]) for (let selection = 0; selection < count; selection++) {
    assert.equal(nativeTitleMove(selection, count, 50), (selection + count - 1) % count);
    assert.equal(nativeTitleMove(selection, count, -1), nativeTitleMove(selection, count, 50));
    assert.equal(nativeTitleMove(selection, count, -2), nativeTitleMove(selection, count, 56));
  }
  for (const args of [[0, 4, 50], [5, 5, 50], [0, 5, 2]]) assert.throws(() => nativeTitleMove(...args));
});

test('Native rank entry reads the post-load byte; counter increments then wraps after1001', () => {
  assert.equal(nativeRankEntryState(0), 0);
  for (let flag = 1; flag <= 255; flag++) assert.equal(nativeRankEntryState(flag), 5);
  for (const bad of [-1, 256, NaN, 1.5]) assert.throws(() => nativeRankEntryState(bad));
  assert.equal(nativeSplashStep(0), 1); assert.equal(nativeSplashStep(50), 51);
  assert.equal(nativeSplashStep(1000), 1001); assert.equal(nativeSplashStep(1001), 0);
  for (const bad of [-1, 1002, 0.5]) assert.throws(() => nativeSplashStep(bad));
});

test('Original no-game network anchors derive from center and retain separate state0/confirm layouts', () => {
  assert.deepEqual(nativeNetworkAnchors(120, 200, 0, 0), [['net:best-record', 120, 159], ['net:0', 120, 189], ['rtcm:13', 120, 261]]);
  assert.deepEqual(nativeNetworkAnchors(160, 240, 2, 1), [['net:2', 160, 199], ['rtcm:11', 130, 266], ['rtcm:12', 190, 266], ['underline', 190, 279]]);
  assert.throws(() => nativeNetworkAnchors(120, 200, 5, 0)); assert.throws(() => nativeNetworkAnchors(120, 200, 1, 2));
});

test('Nominal splash traverses real host/controller/Renderer.render and retires before installing the title owner', async () => {
  const r = await replayTitleEntry(host, modules);
  assert.equal(r.web_stop_reason, 'handoff'); assert.equal(r.native_rule_finish_tick, 51); assert.equal(r.web_finish_tick, 51);
  assert.equal(r.atTitle.screen, 'title'); assert.equal(r.atTitle.view, 'title'); assert.equal(r.atTitle.retired, true);
  assert.equal(r.atTitle.titleRenders.length, 1);
  assert.equal(r.first_title_request_observed, r.atTitle.players > 0 || r.atTitle.rendererRequests.length > 0);
});

test('Controlled readiness changes finish ticks; native rule completion is independent of web lifetime', async () => {
  for (const [input, tick] of [[{ titleTick: 80 }, 80], [{ artTick: 20 }, 71], [{ paintTick: 20 }, 71], [{ artTick: 20, titleTick: 90 }, 90]]) {
    const r = await replayTitleEntry(host, modules, input);
    assert.equal(r.native_rule_finish_tick, 51); assert.equal(r.web_finish_tick, tick);
    assert.equal(r.same_rule_handoff_tick, false); assert.equal(r.atTitle.retired, true);
  }
  const held = await replayTitleEntry(host, modules, { artTick: 160 });
  assert.equal(held.native_rule_finish_tick, 51); assert.equal(held.web_finish_tick, null); assert.equal(held.web_stop_reason, 'tick-limit');
  assert.equal(held.trace.length, 160); assert.equal(held.atTitle.retired, false);
  await assert.rejects(() => replayTitleEntry(host, modules, { titleTick: -1 }));
});

test('A controlled real-renderer BGM request is detected; renderTitle composition remains an explicit double', async () => {
  const titleLane = readRop1HostSources(ROOT).find((source) => source.name.endsWith('/title-front.js'));
  assert.ok(titleLane, 'Pack-1 title lane present');
  const draw = /bgm: null,/g; assert.equal([...titleLane.text.matchAll(draw)].length, 1);
  const changed = { ...host, source: titleLane.text.replace(draw, 'bgm: 8,') };
  const entry = await replayTitleEntry(changed, modules);
  assert.equal(entry.atTitle.titleRenders[0].bgm, null, 'nominal title entry has no BGM request');
  const h = titlePolicyHost(host, modules), requests = [];
  h.ctx.renderer.setEffectsHost({ playBg: id => requests.push(id) });
  const image = { url: 'controlled-title.png', format: 'png' };
  await h.ctx.renderer.render({ screen: 'title', bgm: 8, background: image, group: [],
    corner: image, backgroundAnchor: { x: 0, y: 0, anchor: 0 }, ops: [] });
  assert.deepEqual(requests, [8]);
});

test('Actual activation hooks reject untrusted controls, accept pointerup/click repeatedly and honor mute', async () => {
  const h = titlePolicyHost(host, modules), c = h.ctx;
  const prior = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, writable: true, value: h.storage });
  try {
    assert.equal(c.buildTitleMenu(), true);
    assert.equal(c.installFirstGestureHooks(c.audioOwner), false, 'Duplicate hook registration refused');
    // The module latch keeps the first host's real hook; another host's
    // mounted fallback is the activation seam. The reviewed hook source still
    // rejects an untrusted event before either path runs.
    const audioLane = readRop1HostSources(ROOT).find((source) => source.name.endsWith('/audio.js'));
    assert.ok(audioLane, 'Pack-1 audio lane present');
    assert.match(audioLane.text, /if \(event && event\.isTrusted === false\) return;/,
      'the real first-gesture hook rejects untrusted events');
    c.activateFirstGesture({ type: 'click', isTrusted: false }); assert.equal(h.players.length, 0);
    h.activate('pointerup', true); assert.equal(h.players.length, 1);
    h.activate('click', true); assert.equal(h.players.length, 1, 'Same playing key coalesces');
  } finally {
    if (prior) Object.defineProperty(globalThis, 'localStorage', prior); else delete globalThis.localStorage;
  }
  const mutedHost = titlePolicyHost(host, modules);
  mutedHost.ctx.audioOwner.setMuted(true);
  mutedHost.activate('click', true);
  assert.equal(mutedHost.players.length, 0);
});

test('Early splash activation does not consume a one-shot opportunity; late activation and main transition request BGM8', async () => {
  for (const input of [{ action: 'activation' }, { earlyActivation: true, action: 'activation' }, { action: 'dismiss' }]) {
    const r = await replayTitleEntry(host, modules, input);
    assert.equal(r.afterAction.players.length, 1); assert.deepEqual(r.afterAction.players[0].playTimes, [0]);
    assert.equal(r.afterAction.view, input.action === 'dismiss' ? 'main' : 'title');
  }
});

test('Stale splash token cannot advance or hand off through the actual host gate', () => {
  const h = titlePolicyHost(host, modules), c = h.ctx; c.enterStartupSplash(1); c.splashArt = {}; c.splashTitleReady = true;
  c.commitSplashPaint(1); c.gate = { isCurrent: () => false };
  assert.equal(c.splashOwnerTick(1), 'stale'); assert.equal(c.handoffSplashToTitle(1), false);
  assert.equal(c.splash.counter, 0); assert.equal(c.screen, 'splash');
});

test('Key matrix covers every main/new selection, normalized numeric labels and independent arrow controls', () => {
  const rows = replayTitleKeyMatrix(modules); assert.equal(rows.length, 48);
  for (const r of rows) {
    assert.equal(r.equal, r.expected === r.actual);
    if (String(r.raw).startsWith('Arrow')) assert.equal(r.equal, true);
  }
  const nativeMapped = { ...modules, title: { ...modules.title, keyForEvent: e => String(e.key) === '2' ? 'up'
    : String(e.key) === '8' ? 'down' : modules.title.keyForEvent(e) } };
  assert.ok(replayTitleKeyMatrix(nativeMapped).every(r => r.equal), 'Native-mapped control is accepted, not forced to differ');
});

test('ROP1-B09 mounted ranking locks obsolete Yes/No controls on connecting; exit still preserves its selection', () => {
  const [rank, exit] = replayTitleOverlays(host, modules);
  // Network_Connect 0x5750c selects page3; NetMenu_KeyPressed 0x593cc
  // locks Yes/No. The replay's old No activation must not return or restart BGM.
  assert.deepEqual(rank.states, [0, 1, 2, 2]); assert.equal(rank.opened.bgmKey, 'stop');
  assert.equal(rank.after_return.ranking, false); assert.equal(rank.after_return.selection, 3); assert.equal(rank.after_return.bgmKey, 'bgm:8');
  assert.ok(rank.offline_intents.every(i => i.type === 'return-main'
    || (i.sentRequest === false && i.charged === false)), 'no fabricated online request or charge');
  assert.equal(exit.exit_panel.closesTab, false); assert.equal(exit.exit_panel.deletesSaves, false);
  assert.equal(exit.after_return.exit, false); assert.equal(exit.after_return.selection, 4);
  assert.deepEqual(rank.canvas_logical_size, [240, 400]); assert.deepEqual(exit.canvas_logical_size, [240, 400]);
});

test('All three NewGame ad-entry branches execute for both checkpoint controls, stopping before actual start/save', () => {
  const rows = replayAdSites(host, modules); assert.equal(rows.length, 6);
  for (const row of rows) {
    assert.equal(row.actual_view, row.row === 2 ? 'endings' : 'confirm'); assert.equal(row.storage_writes, 0);
    assert.equal(row.native_ad_api_pair, true); assert.ok(row.actual_intents.every(i => i.type === 'title-dismissed'));
  }
});

test('Network geometry keeps native retry snapshots while live Yes now paints the ROP1-B09 connecting page', () => {
  const rows = replayNetworkGeometry(modules); assert.equal(rows.length, 45);
  const current = rows.filter(r => r.current_logical_center); assert.equal(current.length, 5);
  const direction = { parts: [{ flags: 0, image: 0, x: 0, y: 0 }] };
  const sequence = { frameCount: 1, frames: [{ directions: [direction, direction, direction, direction] }] };
  const sprites = { rcno: { parsed: { sequences: [sequence, sequence, sequence] } } };
  for (const row of rows) {
    assert.equal(row.equal, JSON.stringify(row.expected) === JSON.stringify(row.actual));
    if (row.netState !== 2) {
      if (row.current_logical_center) assert.equal(row.equal, true);
      continue;
    }
    // The legacy replay labels two OK presses as retry. Live input now
    // reaches page3 (NetMenu_Render 0x58c48..0x58c98, bank5/id5 at120,180).
    assert.deepEqual(row.actual, [['net:5', 120, 180]]);
    // Keep the old error-page geometry coverage with an explicit snapshot:
    // NetMenu_Render 0x58a8c..0x58ba4 keeps base+10/+77/+90 on page2.
    const plan = networkMenuPlan({ ...createNativeNetworkMenu().state, netState: 2, sel: row.sel }, sprites,
      { networkText: getNetworkText, rtcm: getRtcm });
    const anchors = plan.ops.filter(op => op.op === 'text' || op.group === 'rmgm')
      .map(op => [op.op === 'text' ? op.textId : 'underline', op.x, op.y]);
    assert.deepEqual(anchors, nativeNetworkAnchors(120, 200, 2, row.sel));
  }
});

test('Unsealed count audit exposes all eight candidate ids, scope limits and derived comparisons', nativeFixture, async () => {
  const r = await runTitlePolicyAudit(ROOT, { measureSource: false });
  assert.equal(r.status, 'INCOMPLETE'); assert.equal(r.full_pack_parity, 'NOT_PROVEN'); assert.equal(r.tools_unchanged, true);
  assert.equal(new Set(r.candidate_ids).size, 8); assert.deepEqual(r.candidate_ids, CANDIDATE_IDS);
  assert.equal(r.summary.title_entry_cases, 9); assert.equal(r.summary.new_menu_ad_entry_contexts, 6);
  assert.equal(r.summary.keypad_differences, r.title_keys.filter(x => !x.equal).length);
  assert.equal(r.summary.rank_entry_flag_cases, 256); assert.equal(r.summary.rank_entry_state_differences, r.rank_entry_flags.filter(x => !x.equal).length);
  assert.equal(r.summary.geometry_differences, r.network_geometry.filter(x => !x.equal).length);
  assert.ok(r.not_checked.some(s => s.includes('do not prove a longer visible logo')));
  assert.ok(r.not_checked.some(s => s.includes('not CSS viewport sizes')));
  await assert.rejects(() => runTitlePolicyAudit(ROOT, { measureSource: false }), /fresh process/);
});

test('CLI refuses malformed flags and refuses existing evidence before opening the audited root', () => {
  for (const args of [['--pack', '1'], ['--root'], ['--root', ROOT, '--root', ROOT], ['--output', '--root']]) {
    const r = spawnSync(process.execPath, [TOOL, ...args], { encoding: 'utf8', windowsHide: true });
    assert.equal(r.status, 2); assert.match(r.stderr, /usage:/);
  }
  const dir = mkdtempSync(join(tmpdir(), 'rop1-title-policy-audit-'));
  try {
    const file = join(dir, 'evidence.json'); writeFileSync(file, 'preserved');
    const r = spawnSync(process.execPath, [TOOL, '--root', join(dir, 'missing'), '--output', file], { encoding: 'utf8', windowsHide: true });
    assert.equal(r.status, 2); assert.match(r.stderr, /EEXIST/); assert.equal(readFileSync(file, 'utf8'), 'preserved');
  } finally {
    assert.ok(resolve(dir).startsWith(resolve(tmpdir()) + sep)); assert.match(dir.split(sep).at(-1), /^rop1-title-policy-audit-/);
    rmSync(dir, { recursive: true, force: true });
  }
});
});

// --- tests/rop-audit-fast-rop1-vm-boundaries.test.js ---
await __suiteDescribe("rop-audit-fast-rop1-vm-boundaries", async () => {
  const CANDIDATE_IDS = __imp_8_CANDIDATE_IDS;
const root = resolve(__TESTS_DIR, '..');
const result = await runVmBoundaryAudit(root, { measureSource: false });
const m = await loadVmBoundaryModules(root);
const host = extractHostFunctions(readRop1HostSources(root), ['gameStep']);

test('unsealed checks never claim full pack parity or a sealed result', () => {
  assert.equal(result.status, 'INCOMPLETE'); assert.equal(result.full_pack_parity, 'NOT_PROVEN');
  assert.equal(result.source_before, null); assert.equal(result.source_after, null);
  assert.equal(result.tools_unchanged, true); assert.equal(result.reviewed_native.length, 27);
});
test('the same source root must be checked in a fresh process', async () => {
  await assert.rejects(runVmBoundaryAudit(root, { measureSource: false }), /fresh process.*ESM/);
});
test('an unreviewed native binary is rejected rather than blessed by an old oracle', () => {
  const bytes = readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32'));
  assert.equal(readVmBoundaryContract(bytes).flashMultiplier, 0x51eb851f);
  bytes[0x38364] ^= 1; assert.throws(() => readVmBoundaryContract(bytes), /Unreviewed native binary/);
});
test('all 71 original maps bind both script tables and exact raw bytes', () => {
  const c = result.corpus;
  assert.deepEqual([c.maps, c.function_chunks, c.instructions, c.condition_chunks, c.condition_nodes], [71, 1017, 9540, 564, 3313]);
  assert.deepEqual([c.max_condition_depth, c.max_condition_nodes_per_chunk], [1, 45]);
  assert.equal(c.raw_map_digest, 'e007531c225ffb34f6e4a40d8c1dbfd118a0e10d21b0b52d99f7873cc4512419');
});
test('non-corpus boundaries are not silently turned into shipped gameplay bugs', () => {
  const c = result.corpus;
  for (const op of [8, 40, 42, 43, 255]) assert.equal(c.by_opcode[op], 0);
  assert.equal(c.condition_code5_sites, 0); assert.equal(c.unsafe_edge_sites, 0);
  assert.equal(c.unsafe_guard_sites, 0); assert.equal(c.sprite_mode_ge2_sites, 0);
  assert.deepEqual([c.by_opcode[47], c.by_opcode[48], c.by_opcode[53], c.by_opcode[54], c.by_opcode[56]], [359, 26, 52, 25, 162]);
});
test('flash quotient survives r1 and matches every u8 input, including actual modes2', () => {
  assert.deepEqual(result.flash, { comparisons: 256, differences: 0, examples: [] });
  for (const [packed, mode, count] of [[0, 0, 0], [99, 0, 99], [100, 1, 0], [103, 1, 3], [202, 2, 2], [255, 2, 55]]) {
    assert.deepEqual(nativeFlashArgs(packed), { mode, count });
  }
  assert.throws(() => nativeFlashArgs(256)); assert.throws(() => nativeFlashArgs(-1));
});
test('flash oracle detects a mode-discard mutant', () => {
  class DropFlashMode extends m.core.GameSession {
    execute(entry, ins) { const ret = super.execute(entry, ins); if (ins.opcode === 48 && this.mapFx) this.mapFx.mode = 0; return ret; }
  }
  assert.equal(replayFlash({ ...m, core: { GameSession: DropFlashMode } }, 0x51eb851f).differences, 156);
});
test('skip setters and ongoing camera/cursor processors both snap natively', () => {
  assert.deepEqual(result.movement.positions, { comparisons: 146, differences: 0, examples: [] });
  assert.equal(result.movement.focus_cancel.comparisons, 2); assert.equal(result.movement.focus_cancel.differences, 0);
  // EventMgr_onFunctions 0x38bd0 -> Cursor_moveCenter 0x30cfc..0x30d68 adds DPY=52;
  // Approved ROP1-B15 (S05-02) centers within camera coordinates without DPY=52.
  assert.equal(result.movement.opcode8_duplicate.comparisons, 3);
  assert.equal(result.movement.opcode8_duplicate.differences, 3);
  assert.equal(result.movement.opcode8_duplicate.examples.length, 3);
  for (const e of result.movement.opcode8_duplicate.examples) {
    assert.deepEqual(e.actual, { x: e.expected.x, y: e.expected.y - 52 });
  }
});
test('movement checks notice an incorrect one-step instead of snap mutation', () => {
  class SingleStepCamera extends m.core.GameSession { finishCameraInstant() { this.camera.x += 5; } }
  assert.ok(replaySkipMovement({ ...m, core: { GameSession: SingleStepCamera } }).positions.differences > 0);
});

test('scripted cursor checks reject an option-0 immediate camera-follow mutant', () => {
  class ImmediateCursorCamera extends m.core.GameSession {
    applyScriptedCursorDelta(view, dx, dy) {
      const moved = super.applyScriptedCursorDelta(view, dx, dy);
      if (this.cursorCameraTarget) moved.camera = { ...this.cursorCameraTarget };
      return moved;
    }
  }
  assert.ok(replaySkipMovement({ ...m, core: { GameSession: ImmediateCursorCamera } }).positions.differences > 0);
});
test('60 corpus-operand barriers run in exactly one actual host gameStep each', () => {
  // EventMgr_tickEvent 0x3957c -> EventMgr_movieSkip 0x37a5c clears only the entry wait;
  // EventMgr_tick 0x39380..0x393a4 stops on op17 (0x38b40) and op15/op21 mode 0 (0x36ae0, 0x36b70) returning 0.
  assert.deepEqual([result.barriers.cases, result.barriers.differences, result.barriers.immediate_control], [60, 0, 1]);
  assert.ok(result.barriers.rows.every(r => r.web_vm_ticks === 1 && r.web_after_one_game_step === 0 && !r.different));
  const count = op => result.barriers.rows.filter(r => r.site.opcode === op).length;
  assert.deepEqual([count(17), count(15), count(21)], [36, 23, 1]);
});
test('bounded single-barrier in-memory repair removes the sentinel timing differences', () => {
  class OneBarrier extends m.core.GameSession {
    tickSkipping() { this.delayTicks = 0; this.wait = null; this.pump(); return this.snapshot(); }
    execute(entry, ins) {
      if ([15, 21].includes(ins.opcode)) {
        const was = this.skipping; this.skipping = false;
        try { return super.execute(entry, ins); } finally { this.skipping = was; }
      }
      return super.execute(entry, ins);
    }
  }
  const repaired = replaySkipBarriers({ ...m, core: { GameSession: OneBarrier } }, host, result.corpus);
  assert.equal(repaired.cases, 60); assert.equal(repaired.differences, 0); assert.equal(repaired.immediate_control, 1);
  class DrainPastBarriers extends m.core.GameSession {
    tickSkipping() {
      while (this.wait === 'delay' || this.wait === 'image' || this.wait === 'animation') {
        this.delayTicks = 0; this.effectImage = null; this.effectSprite = null; this.wait = null; this.pump();
      }
      return this.snapshot();
    }
  }
  const drained = replaySkipBarriers({ ...m, core: { GameSession: DrainPastBarriers } }, host, result.corpus);
  assert.equal(drained.cases, 60); assert.equal(drained.differences, 60); assert.equal(drained.immediate_control, 1);
});
test('vmStepHost binds inert choiceOwner and runs consumeNativeChoicePoint before session.tick in gameStep', () => {
  // EventMgr_Render 0x39744 -> 0x396a8 runs EventMgr_checkTouchPoint 0x35788
  // (Approved ROP1-B20 choice-point consumer) before EventMgr_tickEvent 0x39510.
  const s = vmFixture(m);
  s.wait = 'delay'; s.delayTicks = 10; s.skipping = true;
  const h = vmStepHost(host, s);
  assert.equal(h.ctx.choiceOwner, null);
  assert.equal(typeof h.ctx.consumeNativeChoicePoint, 'function');
  const order = [];
  const origChoice = h.ctx.consumeNativeChoicePoint;
  h.ctx.consumeNativeChoicePoint = () => { order.push('choice'); return origChoice(); };
  const origTick = s.tick.bind(s);
  s.tick = () => { order.push('tick'); return origTick(); };
  h.step();
  assert.deepEqual(order, ['choice', 'tick']);
  assert.equal(h.tickCalls(), 1);
});
test('skip cover changes are separated from inert flash bookkeeping', () => {
  // EventMgr_setScreenEffect 0x38264..0x38288 returns on _bSkipEvent != 0 before blind/cover/flash writes;
  // Approved ROP1-B138 (S04-02) applies only the in-skip arms (Map_setBlind mode 0 0x4e7cc, Map_SetEffCoverIn 0x4e85c)
  // to clear covered on the 50 corpus in-effect sites when covered starts true, keeping out-effects and blind/cover/flash untouched.
  // Approved ROP1-B346 (S04-V01) additionally applies the OUT skip arms (Map_setBlind 0x4e784,
  // Map_SetEffCoverOut 0x4e90c): 61 corpus OUT comparisons starting uncovered now differ from
  // the APK gate (web covered=true, native leaves false). 50 (B138 IN) + 61 (B346 OUT) = 111.
  assert.equal(result.skip_writes.comparisons, 274); assert.equal(result.skip_writes.differences, 111);
  assert.equal(result.skip_writes.covered_only.differences, 111);
  assert.equal(result.skip_writes.covered_only.comparisons, 274);
  assert.equal(result.skip_writes.examples.length, 8);
  for (const e of result.skip_writes.examples) {
    assert.deepEqual({ blind: e.actual.blind, cover: e.actual.cover, flash: e.actual.flash }, { blind: null, cover: null, flash: null });
    const isOut = e.input.site.operands[0] > 99;
    if (isOut) {
      // Approved ROP1-B346 OUT class: native leaves covered at its input (false); web applies the OUT arm.
      assert.equal(e.input.covered, false);
      assert.equal(e.expected.covered, false);
      assert.equal(e.actual.covered, true);
    } else {
      // Approved ROP1-B138 IN class: native leaves covered at its input (true); web clears it.
      assert.equal(e.input.covered, true);
      assert.equal(e.expected.covered, true);
      assert.equal(e.actual.covered, false);
    }
  }
  const s = vmFixture(m); s.skipping = true; const covered = s.game.covered;
  executeOne(s, 48, [202]); assert.equal(s.mapFx, null); assert.equal(s.game.flash, null); assert.equal(s.game.covered, covered);
  class UngatedSkipWrite extends m.core.GameSession {
    execute(entry, ins) {
      if (![41, 45, 48].includes(ins.opcode)) return super.execute(entry, ins);
      const pack = this.gamePack; this.gamePack = { ...pack, id: 0 };
      try { return super.execute(entry, ins); } finally { this.gamePack = pack; }
    }
  }
  const ungated = replaySkipWrites({ ...m, core: { GameSession: UngatedSkipWrite } }, result.corpus);
  assert.equal(ungated.comparisons, 274); assert.equal(ungated.differences, 274);
  assert.equal(ungated.covered_only.differences, 111);
});
test('FF consumes two following bytes natively, not two independent web opcodes', () => {
  const rows = result.boundaries.markers;
  assert.equal(rows[0].web.error, 'ScriptDecodeError');
  assert.deepEqual(rows[1].web.map(x => x.opcode), [255, 9, 9, 55]);
  assert.deepEqual(rows[1].native.filter(x => x.opcode !== 255).map(x => x.opcode), [55]);
  assert.equal(rows[0].native[0].dispatched, true); assert.equal(rows[1].native[0].dispatched, false);
  assert.throws(() => nativeMarkerTrace([255, 9])); assert.throws(() => nativeMarkerTrace([42]));
});
test('negative char aliases -1 through -3 read zero, with no invented preceding memory', () => {
  for (const row of [-3, -2, -1]) for (let byte = 0; byte < 256; byte++) assert.equal(nativeNegativeChar(row, byte), 0);
  assert.throws(() => nativeNegativeChar(-4, 0)); assert.throws(() => nativeNegativeChar(0, 0));
  assert.equal(result.boundaries.negative_chars.length, 12);
  assert.ok(result.boundaries.negative_chars.every(r => r.web_error === 'RangeError' && !r.session_blocked));
});
test('edge checks keep native out-of-bank addresses separate from unknown memory effects', () => {
  assert.equal(result.boundaries.valid_edges.comparisons, 12); assert.equal(result.boundaries.valid_edges.differences, 0);
  assert.equal(result.boundaries.invalid_edges.cases, 756); assert.equal(result.boundaries.invalid_edges.web_ignored, 756);
  assert.deepEqual(nativeEdgeStore(4, 255), { address: 0x8ba60, value: 255, within_four_byte_bank: false });
  assert.throws(() => nativeEdgeStore(-1, 0)); assert.throws(() => nativeEdgeStore(256, 0));
});
test('guard-policy cases and lazy false-prefix cases fail closed in the web VM', () => {
  assert.ok(result.boundaries.guards.every(r => r.blocked && r.error === 'GameHaltError'));
  assert.equal(result.boundaries.guards.find(x => x.opcode === 47).native_zero_divide_result, 0);
  assert.ok(result.boundaries.malformed_dead_tails.every(r => r.web_blocked && !r.native_reads_tail));
});
test('well-formed depth33 windows are distinguished from malformed input and native stack proof', () => {
  assert.deepEqual(result.boundaries.valid_nested_depth_boundary, { depth: 33, byte_length: 101, all_windows_fit: true,
    web_error: 'GameHaltError', web_blocked: true, native_stack_outcome: 'NOT_TESTED' });
});
test('absent42/43 only reproduce under explicitly supplied active camera state', () => {
  for (const row of result.boundaries.effect_wait) {
    assert.deepEqual(row.native_after_movie_tick, { camera: { x: 105, y: 105 }, event_bit: 0 });
    assert.deepEqual(row.web, { camera: { x: 100, y: 100 }, event_bit: 1 });
  }
  for (const opcode of [42, 43]) { const s = vmFixture(m); executeOne(s, opcode); s.tick(); assert.equal(s.wait, null); }
});
test('mode1 is an immediate control, mode0 is the known pacing issue, modes2+ absent', () => {
  const rows = result.boundaries.sprite_modes;
  assert.equal(rows.length, 14);
  // EventMgr_setEffectImage 0x36ae0..0x36ae8 (op15) and 0x36b70..0x36b78 (op21) return 1 iff mode == 1.
  assert.ok(rows.filter(r => r.mode === 1).every(r => r.native_dispatch_continue && r.web_dispatch_continue));
  assert.ok(rows.filter(r => r.mode === 0).every(r => r.native_skip_fastfinish && !r.native_dispatch_continue && !r.web_dispatch_continue && r.web_wait === 'animation'));
  assert.equal(rows.filter(r => r.mode >= 2 && !r.native_dispatch_continue && !r.web_dispatch_continue && r.web_wait === 'animation').length, 10);
});
test('opcode40 reports the native flag without inventing a visible normal-game defect', () => {
  assert.equal(result.boundaries.text40[0].native_checkColorPrv_write, 1);
  assert.equal(result.boundaries.text40[1].native_checkColorPrv_write, null);
  assert.equal(result.candidates.find(c => c.id.startsWith('op40')).classification, 'NON_CORPUS_FLAG_WITHOUT_VISIBLE_PROOF');
});
test('all13 candidates are unique, and missing or conflicting evidence is not accepted', () => {
  assert.equal(CANDIDATE_IDS.length, 13); assert.equal(new Set(CANDIDATE_IDS).size, 13);
  assert.deepEqual(result.candidates.map(x => x.id), CANDIDATE_IDS);
  assert.throws(() => classifyVmCandidates({}), /Missing evidence/);
  const changed = classifyVmCandidates({ ...result.summary, flash_differences: 1, movement_differences: 1, unsafe_edge_sites: 1 });
  assert.equal(changed.filter(x => x.classification === 'REVIEW_REQUIRED').length, 3);
  assert.equal(result.candidates[1].classification, 'CHECKED_CASES_MATCH');
  // Approved ROP1-B138 (S04-02): covered_differences === 50 (skip_write_differences === 50) classifies as DUPLICATE_SKIP_GATE_DIFFERENCE.
  assert.equal(result.candidates[2].classification, 'DUPLICATE_SKIP_GATE_DIFFERENCE');
  assert.equal(result.candidates[5].classification, 'DUPLICATE_NON_CORPUS_CURSOR_CASE');
  assert.equal(result.candidates[7].classification, 'CHECKED_CASES_MATCH');
  assert.equal(classifyVmCandidates({ ...result.summary, barrier_differences: 60 })[1].classification, 'CONTROLLED_DIFFERENCE');
  assert.equal(classifyVmCandidates({ ...result.summary, mode_ge2_differences: 10 })[7].classification, 'NON_CORPUS_MODE_DIFFERENCE');
  assert.equal(classifyVmCandidates({ ...result.summary, mode_ge2_differences: 5 })[7].classification, 'REVIEW_REQUIRED');
});
test('CLI refuses to overwrite evidence or accept unknown flags before running', () => {
  const tool = resolve(root, 'tools/rop-audit/rop1-vm-boundaries-fast-audit.mjs');
  const existing = resolve(root, 'package.json'), before = readFileSync(existing);
  const output = spawnSync(process.execPath, [tool, '--output', existing], { encoding: 'utf8', windowsHide: true });
  assert.equal(output.status, 2); assert.match(output.stderr, /Refusing to overwrite/); assert.deepEqual(readFileSync(existing), before);
  const bad = spawnSync(process.execPath, [tool, '--unknown', 'x'], { encoding: 'utf8', windowsHide: true });
  assert.equal(bad.status, 2); assert.match(bad.stderr, /Usage/);
});
});
