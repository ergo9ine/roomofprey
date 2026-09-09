import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import vm from 'node:vm';
import { syncBuiltinESMExports } from 'node:module';
import { runOpeningResourceAudit, readOpeningResourceContract, readFitDex, extractOpeningResourceHost, makeOpeningHost,
  nativeTimerDraws, reviewHostChrome, classifyOpeningResource, CANDIDATE_IDS, APK_SHA, DEX_SHA }
  from '../tools/rop-audit/rop1-opening-resource-fast-audit.mjs';
import { paintTimerReadout, timerDigitDraws } from '../src/render/native-hud.js';
import { loadRoomModules } from '../tools/rop-audit/rop1-room-effects-fast-audit.mjs';
import * as profile from '../src/game/profile.js';
import * as registry from '../src/game/registry.js';
import { trackNativeNotebookColor } from '../src/game/native-notebook-color.js';

const root=resolve(import.meta.dirname,'..'),source=readFileSync(resolve(root,'src/app.js'),'utf8');
const css=readFileSync(resolve(root,'public/styles.css'),'utf8'),html=readFileSync(resolve(root,'public/index.html'),'utf8');
// The legacy audit extracts app function bodies into VM sandboxes, omitting
// the module's GAME_PACK binding. Supply only that missing Pack-1 metadata;
// leave the real timer, view, painter, resource states and recorded calls intact.
// GameFrame_drawTimer 0x3d268-0x3d278 / 0x3d650-0x3d684 retains signed time,
// so the production timerRemainingMs(true) path must actually execute here.
const createContext=vm.createContext,timerContexts=[];
let result;
try {
  vm.createContext=function(sandbox,...options){
    if(sandbox) sandbox.trackNativeNotebookColor=trackNativeNotebookColor;
    if(sandbox&&Object.hasOwn(sandbox,'timerRun')){
      assert.equal(Object.hasOwn(sandbox,'GAME_PACK'),false,'remove this bridge when the audit supplies GAME_PACK');
      sandbox.GAME_PACK=Object.freeze({id:1});
      timerContexts.push(sandbox);
    }
    return createContext.call(this,sandbox,...options);
  };
  syncBuiltinESMExports();
  result=await runOpeningResourceAudit(root,{measureSource:false});
} finally {
  vm.createContext=createContext;
  syncBuiltinESMExports();
}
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
  const h=extractOpeningResourceHost(source);assert.match(h.opening_import,/OpeningHaltError/);assert.doesNotMatch(h.opening_import,/OpeningSession/);
  assert.deepEqual(Object.keys(h.hashes_lf).sort(),['enterGame','gameTouchClock','nativeUseDataForSession','notify','minigameTimerStrip','minigameAssets','mountMinigame',
    'pauseTimer','resumeTimer','shouldResumeTimer','timerRemainingMs','stopTimer',
    'miniTimerPaintIsCurrent','retainMiniTimerSurface','consumeMiniTimerPaint','handleMiniTimerPaint'].sort());
  assert.deepEqual(h.timer_cache_declarations,['mgTimerStripDecoded = null','mgTimerStripTask = null']);
  assert.throws(()=>extractOpeningResourceHost(source.replace('async function enterGame(', 'async function removedEntry(')),/Missing host function/);
  assert.throws(()=>extractOpeningResourceHost(source.replace('let mgTimerStripTask = null','let mgTimerStripTask = 1')));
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
  assert.equal(timerContexts.length,35,'every actual host timer sandbox receives Pack-1 metadata');
  assert.equal(vm.createContext,createContext,'the fixture bridge is scoped to this audit run');
  assert.equal(result.timer.rows.length,35);assert.equal(result.summary.initial_font_rows,0,'no font draw before the first complete art paint');
  assert.equal(result.summary.initial_native_clip_rows,0);assert.equal(result.summary.recovered_strip_rows,21);
  for(let id=0;id<7;id++)assert.equal(result.timer.rows.filter(r=>r.id===id).length,5);
  for(const r of result.timer.rows){assert.equal(r.host_timer.running,false);assert.equal(r.host_timer.remainingMs,r.scenario==='no-timer'?0:59990);
    assert.match(r.scope,/Actual mountMinigame/);}
});
// S22-01: commitPresentation (src/app.js 12644..12648) installs the Pack-1
// DEX display adapter on the canvas presentMini moved into .frame-wrap.
// replayMountedTimer executes mountMinigame from an extracted app.js slice, so
// the module import must be bound exactly as the browser module graph binds
// it; a missing attachRop1Display rejects the first paint before the buffered
// timer surface commit.
test('extracted timer host binds and invokes the real display adapter on every mount',()=>{
  // The failed strip decode never reaches the family-art presentation commit,
  // so only the four mounting states carry a presented canvas.
  const presented=result.timer.rows.filter(r=>r.scenario!=='rejected-renderer');
  assert.equal(presented.length,28);
  for(const r of presented)
    assert.equal(r.display_adapter_calls,1,`ID${r.id} ${r.scenario} must invoke attachRop1Display once`);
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
