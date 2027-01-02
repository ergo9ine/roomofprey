// Consolidated unit suite (12 source files): tests/unit/audit/audit-rop1-fast-p1.test.js
import { describe as __suiteDescribe } from 'node:test';
import { resolve as __suiteResolve } from 'node:path';
import * as actions from '../../../src/packs/rop1/application/player-actions.js';
import * as core from '../../../src/packs/rop1/application/vm.js';
import { paintSteamImageAlpha } from '../../../src/packs/rop1/domain/minigames/steam.js';
import { createPatchPolicy, getActivePatchPolicy, setActivePatchPolicy } from '../../../src/packs/rop1/domain/patches/policy.js';
import * as font from '../../../src/platform/classic/font.js';
import { auditManifestAssets, discoverOriginalImages, inspectOgg, nameHash, readAssetVfs, readPngSpan, runAssetsAudit } from '../../../tools/rop-audit/rop1-assets-fast-audit.mjs';
import { extractHostFunctions, readRop1HostSources } from '../../../tools/rop-audit/rop1-audio-fast-audit.mjs';
import { classifyClocks, createClockHost, createNativeGas, createNativePlaytime, extractClockHost, readClockContract, runClockAudit } from '../../../tools/rop-audit/rop1-clock-lifecycle-fast-audit.mjs';
import { createSoftwareCanvas } from '../../../tools/rop-audit/rop1-cpu-render-harness.mjs';
import { cursorHost, extractCursorHost, nativeCenter, nativeDoubleTap, nativeKeyStep, nativeMove, nativeViewport, readCursorContract, readCursorCorpus, replayMapEntry, runCursorAudit } from '../../../tools/rop-audit/rop1-cursor-fast-audit.mjs';
import { CANDIDATE_IDS as __imp_0_CANDIDATE_IDS, HOST_NAMES as __imp_1_HOST_NAMES, loadDialogueChoiceModules, makeDialogueChoiceHost, nativeChoiceInput, nativePortraitStep, nativeTextGlyphs, nativeTextLines, readDialogueChoiceContract, replayCaption, replayChoiceBody, replayChoiceFallback, replayChoiceKeys, replayCorpusChoices, replayPortrait, runDialogueChoiceAudit, scanDialogueChoiceCorpus } from '../../../tools/rop-audit/rop1-dialogue-choice-fast-audit.mjs';
import { compareFont, glyphMask, nativeKoreanGlyph, readFontContract, readFontRecords, runFontAudit } from '../../../tools/rop-audit/rop1-font-fast-audit.mjs';
import { CAUSES as __imp_2_CAUSES, classifyLockHold, nativeCounterNext, NativeLockHold, readLockHoldContract, replayLockHold, runLockHoldAudit } from '../../../tools/rop-audit/rop1-lock-hold-fast-audit.mjs';
import { createMenuReturnHost, HOST_NAMES as __imp_4_HOST_NAMES, loadMenuModules, nativeHelpClose, nativeQuitInstall, openMenuThroughProcess, probeQuitSaveGate, readMenuReturnContract, replayHelpReturn, replayTitleOptions, runMenuReturnAudit } from '../../../tools/rop-audit/rop1-menu-return-fast-audit.mjs';
import { compareBackgroundStrip, nativeMiniPicture, pictureFrames, preDrawRepeatControl, readMiniArtContract, replayMiniArt, runMiniArtAudit } from '../../../tools/rop-audit/rop1-mini-art-fast-audit.mjs';
import { createMiniArtEnvironment, loadMiniArtCorpus, nativeSpriteParts, observedMiniArtView, parseMiniSprite } from '../../../tools/rop-audit/rop1-mini-art-harness.mjs';
import { createMiniExitDom, createMiniExitDomFactory, createMiniExitHost, ENTRY, GAS_SOURCE, HOST_NAMES as __imp_3_HOST_NAMES, loadMiniExitModules, nativeDrawExpiry, nativeExitFlags, readMiniExitContract, runMiniExitAudit } from '../../../tools/rop-audit/rop1-mini-exit-fast-audit.mjs';
import { auditDexBridge, CAUSES as __imp_5_CAUSES, classifyMiniLifecycle, createDexBridge, createDexBridgeFactory, extractMiniLifecycleHost, readArm64Host, readDexMembers, readMiniLifecycleContract, runMiniLifecycleAudit } from '../../../tools/rop-audit/rop1-mini-lifecycle-fast-audit.mjs';
import { layoutMiniPopupBytes, nativeMiniPopupPlan, POPUP_CAUSE, readMiniPopupContract, readMiniPopupTexts, runMiniPopupAudit } from '../../../tools/rop-audit/rop1-mini-popup-fast-audit.mjs';
import { auditNotebookChrome, CANDIDATE_GROUPS, CANDIDATE_IDS as __imp_6_CANDIDATE_IDS, classifyNotebookCandidates, extractNotebookHost, loadNotebookItemsModules, makeNotebookItemsHost, nativeChoiceOverviewTouch, nativeKeywordTouch, nativeTransferLatch, nativeUseState, readKeywordCorpus, readNotebookItemsContract, replayChoiceOverview, replayDisabledTransfer, replayItemCursor, replayKeywordCategory, replayKeywordGrid, replayTransferLatch, reviewedNotebookCss, runNotebookItemsAudit } from '../../../tools/rop-audit/rop1-notebook-items-fast-audit.mjs';
import { APK_SHA, DEX_SHA, readPack1ApkMember, readPack1Dex } from '../../../tools/rop-audit/rop1-opening-resource-fast-audit.mjs';
import { loadRoomModules } from '../../../tools/rop-audit/rop1-room-effects-fast-audit.mjs';
import { crc32 } from '../../../tools/rop-audit/rop1-room-visibility-fast-audit.mjs';
import { parse } from 'espree';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmdirSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve, sep } from 'node:path';
import test, { before } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
const __TESTS_DIR = __suiteResolve(import.meta.dirname, '../..');
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

/** Map each modular host source's UTF-8 text without losing its lane name. */
const mapHostText = (sources, transform) => sources.map((source) =>
  typeof source === 'string' ? transform(source) : { ...source, text: transform(source.text) });

/** Replace one host seam inside the matching lane; fail if no lane contains it. */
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

/** Replace every occurrence of a host seam inside the matching lanes. */
const replaceAllHostText = (sources, target, replacement) => {
  let matched = 0;
  const changed = sources.map((source) => {
    const text = typeof source === 'string' ? source : source.text;
    if (!text.includes(target)) return source;
    matched += 1;
    const next = text.replaceAll(target, replacement);
    return typeof source === 'string' ? next : { ...source, text: next };
  });
  assert.ok(matched > 0, `Missing host text ${target}`);
  return changed;
};

/** Append reviewed text to exactly one named lane module. */
const appendHostText = (sources, extra, lane) => {
  let matched = 0;
  const changed = sources.map((source) => {
    if (typeof source === 'string' || !source.name.endsWith(`/${lane}`)) return source;
    matched += 1;
    return { ...source, text: source.text + extra };
  });
  assert.equal(matched, 1, `Host module ${lane} occurs exactly once`);
  return changed;
};

/** Negative control: the retired prefix-based right anchor for Pack-1 captions. */
const prefixRightSlice = (page, revealed, layout = null) => {
  let remaining = Number.isInteger(revealed) && revealed >= 0 ? revealed : 0;
  const rightEdge = layout?.rightEdge ?? null;
  const lines = page.lines.map((line) => {
    if (remaining <= 0) return { ...line, items: [] };
    const take = line.items.slice(0, remaining);
    remaining -= take.length;
    if (layout?.align === 'right' && Number.isFinite(rightEdge)) {
      let sum = 0;
      for (const item of take) sum += Number.isFinite(item?.advance) ? item.advance : 0;
      const shift = rightEdge - (take.length === 0 ? 0 : sum + 1);
      if (shift !== 0) {
        return { ...line, items: take.map((item) => ({ ...item,
          x: item.x + shift, drawX: (item.drawX ?? item.x) + shift })) };
      }
    }
    return { ...line, items: take };
  });
  return { ...page, lines };
};

// --- tests/rop-audit-fast-rop1-assets.test.js ---
await __suiteDescribe("rop-audit-fast-rop1-assets", async () => {
const root = resolve(__TESTS_DIR, '..'); let records, manifest, result;
before(async () => {
  const apk = readFileSync(resolve(root, 'roomofprey1_64bit_v6.apk')), vfs = readPack1ApkMember(apk, 'assets/data.vfs.mp3');
  records = readAssetVfs(vfs); manifest = JSON.parse(readFileSync(resolve(root, 'public/assets/manifest.json'), 'utf8'));
  result = await runAssetsAudit(root, { measureSource: false });
});
const copy = () => structuredClone(manifest);
test('all522 records have original header/size/digest coverage before manifest use', () => {
  assert.equal(records.length, 522); assert.equal(records[0].headerOffset, 0);
  assert.equal(records.at(-1).payloadOffset + records.at(-1).size, 3871981);
  assert.equal(nameHash('i/_IMG_M_3'), 0x997ce7b7); assert.equal(nameHash('mt/_IMG_M_22'), 0xc8ed6760);
});
test('rejects modified VFS even if a web manifest could be made to agree', () => {
  const bytes = Buffer.alloc(3871981); assert.throws(() => readAssetVfs(bytes), /Pinned/);
});
test('whole image/audio census is exact and does not imply full parity', () => {
  assert.equal(result.status, 'INCOMPLETE'); assert.equal(result.full_pack_parity, 'NOT_PROVEN');
  assert.deepEqual(result.summary, { records: 522, named_records: 521, image_records: 267, image_occurrences: 707, unique_images: 692,
    packed_occurrences: 142, packed_pixels: 191297, packed_differing_pixels: 0, plain_png_byte_identical_occurrences: 565,
    audio_streams: 20, audio_pages: 20518, nonimage_nonaudio_records: 235 });
});
test('discovers all four packed type variants including24 from original bytes', () => {
  const images = records.flatMap(r => discoverOriginalImages(r.bytes));
  assert.deepEqual([...new Set(images.filter(i => i.format === 'rgb565-indexed').map(i => i.source_type))].sort((a, b) => a - b), [4, 8, 20, 24]);
  assert.equal(images.length, 707);
});
test('discovers u32 and u16 nested image groups at exact offsets', () => {
  const im = discoverOriginalImages(records[27].bytes)[0], b = im.source_bytes;
  const group = n => { const header = Buffer.alloc(n + 4); if (n === 4) header.writeUInt32LE(1); else header.writeUInt16LE(1); header.writeUInt32LE(b.length, n); return Buffer.concat([header, b]); };
  for (const n of [2, 4]) { const found = discoverOriginalImages(group(n)); assert.equal(found.length, 1); assert.equal(found[0].offset, n + 4); assert.deepEqual(found[0].path, [0]); }
});
test('scans embedded PNG with prefix/trailer and keeps exact span', () => {
  const b = records[124].bytes, combined = Buffer.concat([Buffer.from('prefix'), b, Buffer.from('trailer')]);
  assert.equal(readPngSpan(combined, 6), b.length); const found = discoverOriginalImages(combined);
  assert.equal(found.length, 1); assert.equal(found[0].offset, 6); assert.equal(found[0].size, b.length);
});
test('PNG CRC and missing tail are not silently accepted', () => {
  const b = Buffer.from(records[124].bytes); b[40] ^= 1; assert.throws(() => readPngSpan(b), /CRC/);
  assert.throws(() => readPngSpan(records[124].bytes.subarray(0, -1)));
});
test('duplicate PNG IHDR is rejected even with a valid CRC', () => {
  const b = records[124].bytes, header = b.subarray(8, 33), doubled = Buffer.concat([b.subarray(0, 33), header, b.subarray(33)]);
  assert.throws(() => readPngSpan(doubled), /Duplicate/); assert.equal(crc32(header.subarray(4, -4)), header.readUInt32BE(header.length - 4));
});
test('original Ogg pages have sound identification, real sample positions and exact bytes', () => {
  assert.equal(result.audio.length, 20); assert.ok(result.audio.every(x => x.bytes_equal && x.duration_seconds > 0 && x.samples > 0 && x.channels > 0));
});
test('Ogg corruption and truncation fail CRC/bounds checks', () => {
  const b = Buffer.from(records.find(r => r.bytes.toString('ascii', 0, 4) === 'OggS').bytes);
  assert.throws(() => inspectOgg(b.subarray(0, -1))); b[40] ^= 1; assert.throws(() => inspectOgg(b), /CRC/);
});
test('manifest source/record metadata cannot substitute for original values', () => {
  const m = copy(); m.source.vfsSha256 = '0'.repeat(64); assert.throws(() => auditManifestAssets(root, records, m));
  const n = copy(); n.records[0].size++; assert.throws(() => auditManifestAssets(root, records, n));
});
test('wrong record name and falsely classified data are rejected', () => {
  const m = copy(); m.records[0].name = 'invented'; assert.throws(() => auditManifestAssets(root, records, m), /Name hash/);
  const n = copy(); n.records[0].kind = 'data'; assert.throws(() => auditManifestAssets(root, records, n));
});
test('missing child cannot make the image count look complete', () => {
  const m = copy(); m.records[0].imageIds.pop(); assert.throws(() => auditManifestAssets(root, records, m), /Original image count/);
});
test('original occurrence offsets and hashes are checked', () => {
  const m = copy(); const im = m.images.find(x => x.id === m.records[0].imageIds[0]); im.occurrences[0].offset++;
  assert.throws(() => auditManifestAssets(root, records, m), /occurrence/);
});
test('unreferenced extra images and duplicate occurrence records are rejected', () => {
  const m = copy(); m.images.push(structuredClone(m.images[0])); assert.throws(() => auditManifestAssets(root, records, m), /Unique manifest/);
  const n = copy(); const im = n.images.find(x => x.id === n.records[0].imageIds[0]); im.occurrences.push(structuredClone(im.occurrences[0]));
  assert.throws(() => auditManifestAssets(root, records, n), /occurrence/);
});
test('asset path must be content-addressed under the local image directory', () => {
  const m = copy(); m.images.find(x => x.id === m.records[0].imageIds[0]).src = '/elsewhere.png';
  assert.throws(() => auditManifestAssets(root, records, m));
});
test('nonimage records and media decoding keep explicit semantic limitations', () => {
  assert.equal(result.data_records.length, 235);
  assert.ok(result.data_records.every(r => r.scope.includes('not certified')));
  assert.ok(result.not_checked.some(s => s.includes('no native/media decoder')));
});
test('CLI refuses overwriting and duplicate/unknown options before an audit', () => {
  const script = resolve(root, 'tools/rop-audit/rop1-assets-fast-audit.mjs');
  for (const args of [['--output', 'package.json'], ['--root', '.', '--root', '.'], ['--unknown', 'x']])
    assert.throws(() => execFileSync(process.execPath, [script, ...args], { cwd: root, stdio: 'pipe', windowsHide: true }));
});
});

// --- tests/rop-audit-fast-rop1-clock-lifecycle.test.js ---
await __suiteDescribe("rop-audit-fast-rop1-clock-lifecycle", async () => {
const root=resolve(__TESTS_DIR,'..'),source=readRop1HostSources(root);
const result=await runClockAudit(root,{measureSource:false}),host=extractClockHost(source),m=await loadRoomModules(root);

test('unsealed clock result is incomplete and never whole-pack parity',()=>{
  assert.equal(result.status,'INCOMPLETE');assert.equal(result.full_pack_parity,'NOT_PROVEN');
  assert.equal(result.source_before,null);assert.equal(result.source_after,null);assert.equal(result.tools_unchanged,true);
  assert.equal(result.reviewed_native.length,34);
  assert.ok(result.not_checked.some(x=>/ranking service/.test(x)));
});
test('ESM-cached repeated audit refuses instead of reusing an old source image',async()=>{
  await assert.rejects(runClockAudit(root),/fresh process.*ESM/);
});
test('reviewed binary, owner slots and all direct clock callers are pinned',()=>{
  const bytes=readFileSync(resolve(root,'.analysis/rop4/native/libroomofprey1.arm32'));
  const p=readClockContract(bytes);assert.deepEqual(p.slots.event.map(x=>x.target),[0x4e230,0x4e228]);
  assert.deepEqual(p.slots.room.map(x=>x.target),[0x3d768,0x3d748]);assert.deepEqual(p.refs.playtime_start,[0x4d79c]);
  assert.equal(p.refs.timer_pause.length,17);assert.equal(p.refs.playtime_pause.length,6);
  assert.ok(p.pauseFlags.every(a=>!p.lifecycleFlags.includes(a)),'timerCB global pauses are not lifecycle once flags');
  bytes[500]^=1;assert.throws(()=>readClockContract(bytes),/Unreviewed native binary/);
});
test('real AST extraction refuses missing functions and changed registration counts',()=>{
  const removed=replaceHostText(replaceHostText(source,'function startTimer(', 'function removedStartTimer('),
    'startTimer: (minutes, token)','removedStartTimer: (minutes, token)');
  assert.throws(()=>extractClockHost(removed),/Missing host function/);
  assert.throws(()=>extractClockHost(replaceAllHostText(source, 'addWinListener', 'removedWinListener')),/registration/);
  assert.equal(Object.keys(host.piece_hashes_lf).length,3);
});
test('both lifecycle callback families and the real pause callback are installed',()=>{
  const h=createClockHost(host,m);
  const lifecycleKeys=['document:visibilitychange','document:pagehide','document:pageshow',
    'window:blur','window:focus','window:pagehide','window:pageshow'];
  assert.deepEqual([...h.listeners].filter(([key])=>lifecycleKeys.includes(key)).map(([key,fns])=>[key,fns.length]),
    lifecycleKeys.map(key=>[key,1]));
});
test('native gas pause/resume is idempotent and preserves elapsed but excludes paused time',()=>{
  const n=createNativeGas();n.on(10);n.advance(4000);n.pause(true);n.advance(7000);n.pause(true);
  assert.equal(n.state.accum,4000);assert.equal(n.remaining(),596000);n.pause(false);n.advance(3000);n.pause(false);
  assert.equal(n.remaining(),593000);assert.equal(n.state.start,111000);
});
test('native TimerOn keeps folded accumulator while TimerOff resets it',()=>{
  const n=createNativeGas();n.on(10);n.advance(4000);n.pause(true);n.advance(7000);n.on(5);
  assert.equal(n.state.accum,4000);assert.equal(n.remaining(),296000);assert.equal(n.state.paused,false);
  n.off();assert.equal(n.state.accum,0);assert.equal(n.state.limit,0);n.on(5);assert.equal(n.remaining(),300000);
  assert.throws(()=>n.advance(-1));assert.throws(()=>n.on(0));assert.throws(()=>n.lifecycle('unknown',true));
});
test('all direct owner/route states are counted and only three states per route differ',()=>{
  assert.equal(result.lifecycle.length,18);assert.equal(result.summary.lifecycle_differences,6);
  for(const route of ['visibility','focus','page']){
    const rows=result.lifecycle.filter(r=>r.route===route);assert.equal(rows.length,6);
    assert.deepEqual(rows.filter(r=>!r.equal).map(r=>[r.owner,r.initialPaused]),[['event',false],['mini',false]]);
    assert.ok(rows.every(r=>r.before.web===r.before.native));
  }
});
test('running event loses hidden 7s while confirm-paused event incorrectly spends post-show 3s',()=>{
  const running=result.lifecycle.find(r=>r.route==='visibility'&&r.owner==='event'&&!r.initialPaused);
  assert.deepEqual(running.expected,{remaining:586000,running:true});assert.deepEqual(running.actual,{remaining:593000,running:true});
  const paused=result.lifecycle.find(r=>r.route==='visibility'&&r.owner==='event'&&r.initialPaused);
  assert.deepEqual(paused.expected,{remaining:596000,running:false});assert.deepEqual(paused.actual,{remaining:596000,running:false});
});
test('actual confirmation predicate excludes entry/edge/no-hit and failed dispatch',()=>{
  const h=createClockHost(host,m),c=h.ctx;
  assert.equal(c.shouldPauseTimerOnConfirm({dispatched:true},{kind:'sprite'}),true);
  for(const pair of [[null,{}],[{dispatched:false},{}],[{dispatched:true},null]])assert.equal(c.shouldPauseTimerOnConfirm(...pair),false);
});
test('memory-only owner-aware lifecycle callbacks remove the event discrepancy causally',()=>{
  for(const initialPaused of [false,true]){
    const h=createClockHost(host,m,{wait:'dialogue'}),n=createNativeGas();h.ctx.startTimer(10,1);n.on(10);h.advance(4000);n.advance(4000);
    if(initialPaused){h.ctx.pauseTimer();n.pause(true);}
    // Override only the owner-aware hide/show seams for the callback sequence.
    h.ctx.pauseTimerForAppHide=()=>{};h.ctx.resumeTimerAfterAppShow=()=>{};
    h.visibility(true);h.advance(7000);n.advance(7000);h.visibility(false);h.advance(3000);n.advance(3000);
    assert.equal(h.ctx.timerRemainingMs(),n.remaining());assert.equal(h.ctx.timerRun.running,!n.state.paused);
  }
});
test('duplicate hide/show notifications do not double-charge room time',()=>{
  const h=createClockHost(host,m);h.ctx.startTimer(10,1);h.advance(4000);h.visibility(true);h.visibility(true);h.advance(7000);
  h.visibility(false);h.visibility(false);h.frame();h.advance(3000);assert.equal(h.ctx.timerRemainingMs(),593000);assert.equal(h.ctx.appHidden,false);
});
test('20 original opcode/prior-state rows separate fresh, running, paused, resumed and stopped timers',()=>{
  assert.equal(result.rearm.length,20);assert.equal(result.summary.rearm_differences,0);assert.equal(result.summary.timer_sites,4);
  assert.ok(result.rearm.every(r=>r.equal));
  assert.ok(result.rearm.filter(r=>r.site.operands[0]===0).every(r=>r.equal&&!r.actual.running&&r.actual.remaining===0));
});
test('all five option cadences retain their old period after the actual resume handlers',()=>{
  assert.deepEqual(result.cadence.map(r=>r.option_period),[166,100,71,55,45]);assert.equal(result.summary.cadence_differences,5);
  assert.deepEqual(result.cadence.map(r=>r.actual_steps_at_50ms),[1,1,1,1,1]);
  assert.ok(result.cadence.every(r=>r.expected_resume_period===50&&r.actual_period===r.option_period));
  assert.ok(result.cadence.every(r=>r.native_first_arm_delay_ms===30));
});
test('memory-only resume period correction changes the real frameLoop due-step boundary',()=>{
  const h=createClockHost(host,m,{wait:'dialogue',period:55});h.visibility(true);h.advance(7000);h.visibility(false);h.ctx.gameTickMs=50;
  h.frame();h.advance(50);h.frame();assert.equal(h.events.filter(x=>x==='game-step').length,1);
});
test('native focus-loss pause exists and blur is not separately counted as a no-native-entry bug',()=>{
  const f=result.candidates.find(c=>c.ids.includes('blur-pauses-gas-clock'));
  assert.equal(f.cause,null);assert.match(f.classification,/PREMISE_REFUTED/);
  const h=createClockHost(host,m);h.ctx.startTimer(10,1);h.dispatch('window','blur');assert.equal(h.ctx.timerRun.running,false);assert.equal(h.ctx.appHidden,true);
});
test('26 original gameover handoffs preserve kinds and show kind2 as the no-difference control',()=>{
  const counts={};for(const r of result.terminal.rows)counts[r.kind]=(counts[r.kind]??0)+1;
  // GO0/1/3 retain the running native playtime segment and the host now accrues it too
  // (000f4d8c, b57fe403): 10000 supplied + 8000 dwell. kind2 pauses (control), so it keeps 10000.
  assert.deepEqual(counts,{0:4,1:1,2:1,3:20});assert.equal(result.summary.terminal_differences,0);
  assert.ok(result.terminal.rows.every(r=>r.difference_ms===0&&r.actual_host_total===(r.kind===2?10000:18000)
    &&r.expected_at_next_accounting_boundary===r.actual_host_total));
});
test('native playtime resume does not reanchor unless paused and kind2 pause stops accrual',()=>{
  const n=createNativePlaytime();n.advance(8000);n.pause(false);assert.equal(n.state.start,90000);assert.equal(n.value(),18000);
  n.pause(true);n.advance(9000);assert.equal(n.value(),18000);n.pause(false);assert.equal(n.state.start,117000);
  n.advance(2000);assert.equal(n.value(),20000);
});
test('actual kind1 typed VM effect resets host but native zero-only preserves the old running segment',()=>{
  const r=result.terminal.new_cycle;assert.equal(r.original_kind1_site.map,109);assert.equal(r.original_kind1_site.chunk,1);
  // Loader6/-3 zeroes only _lPlayTime and keeps the running segment's anchor; the host resets
  // the running anchor too per Approved ROP1-B63 (S17-06): 2000 dwell.
  assert.equal(r.expected_native_next_pause_ms,20000);assert.equal(r.actual_host_total,2000);assert.equal(result.summary.newcycle_control_difference_ms,18000);
  const paused=createNativePlaytime({paused:true});paused.newCycle();paused.advance(8000);paused.pause(false);paused.advance(2000);paused.pause(true);
  assert.equal(paused.state.total,2000,'already-paused native entry is a distinct no-old-segment control');
});
test('host playtime reset rejects other effects and wrong kind types',()=>{
  for(const effect of [null,{type:'gameoverResolve',kind:0},{type:'gameoverResolve',kind:2},{type:'gameoverResolve',kind:'1'},{type:'credits',kind:1}]){
    const h=createClockHost(host,m);h.ctx.playtimeMs=123;assert.equal(h.ctx.handleGameoverResolveClock(effect),false);assert.equal(h.ctx.playtimeMs,123);
  }
});
test('three original timer tails reach their own real dialogue and run both lifecycle registrations',()=>{
  assert.deepEqual(result.original_function_tails.map(r=>[r.site.map,r.site.chunk,r.site.offset]),[[17,14,161],[17,26,118],[17,27,131]]);
  assert.ok(result.original_function_tails.every(r=>r.wait==='dialogue'&&r.remaining_after_hidden_7s-r.native_direct_path_expected===7000));
  assert.ok(result.original_function_tails.every(r=>/Blank-C0/.test(r.scope)));
});
test('three original C11 timeout paths reach kind0 with event110 and both clocks stopped',()=>{
  assert.equal(result.original_expiry.length,3);
  for(const row of result.original_expiry){assert.equal(row.wait,'gameover');assert.equal(row.kind,0);assert.equal(row.event110,1);
    assert.equal(row.host_clock_running,false);assert.deepEqual(row.vm_timer,{minutes:0,running:false});assert.ok(row.steps>0&&row.steps<2000);}
});
test('screen-reader timer and credits notices are not mislabeled normal visible canvas defects',()=>{
  // S18-01: the native countdown is picture digits only (GameFrame_drawTimer 0x3d240 draws 8 DM_DrawImageClip cells, no text API), so the live region never carries a countdown announcement.
  // Pack 1 also paints ending credits on the native canvas: room-paint only
  // writes the #status sentence for packs 2-6, so the accessible status stays empty.
  assert.equal(result.chrome.timer_live_text,'');assert.equal(result.chrome.credits_status_text,'');
  assert.equal(result.chrome.normal_status_visually_clipped,true);assert.equal(result.chrome.normal_status_is_aria_live,true);
  assert.match(result.chrome.audited_css_rules_lf_sha256,/^[0-9a-f]{64}$/);
  assert.equal(result.candidates.find(c=>c.ids.includes('credits-entry-status-notice')).classification,'ACCESSIBILITY_OR_INSPECT_CHROME_NOT_NORMAL_CANVAS_DEFECT');
});
test('normal play hides pause while its inspect/programmatic callback can still expire the timer',()=>{
  assert.equal(result.chrome.normal_pause_button_hidden,true);assert.equal(result.chrome.normal_pause_button_tab_index,-1);
  assert.equal(result.chrome.programmatic_hidden_pause_toggles,false);
  // Pack 1 has no host pause button; the hidden control is removed, so a
  // programmatic click cannot toggle it and no hidden expiry is host-driven.
  // (The real expiry path is covered by the original opcode/C11 timer rows.)
  assert.equal(result.chrome.hidden_pause_expiry,false);
  const h=createClockHost(host,m,{inspect:true});h.chrome();assert.equal(h.ctx.pauseBtn.hidden,true);
});
test('13 candidates are unique and skip duplicates retain their previous cause identity',()=>{
  const ids=result.candidates.flatMap(c=>c.ids);assert.equal(ids.length,13);assert.equal(new Set(ids).size,13);
  for(const id of ['skip-drain-one-wait-per-tick','skip-animation-ignores-sprite-mode'])assert.equal(result.candidates.find(c=>c.ids.includes(id)).cause,'P1-SKIP-BARRIER-PACING');
  assert.throws(()=>classifyClocks({}),/Missing clock evidence/);
  assert.throws(()=>classifyClocks({...result.summary,lifecycle_rows:0}),/Contradictory/);
  assert.equal(classifyClocks({...result.summary,lifecycle_differences:0})[0].classification,'REVIEW_REQUIRED');
});
test('CLI preserves files and rejects unknown, duplicate and missing flags',()=>{
  const path=resolve(root,'package.json'),before=readFileSync(path),tool=resolve(root,'tools/rop-audit/rop1-clock-lifecycle-fast-audit.mjs');
  for(const args of [['--output',path],['--root'],['--unknown','.'],['--root','.','--root','.']]){
    const r=spawnSync(process.execPath,[tool,...args],{encoding:'utf8',windowsHide:true});assert.equal(r.status,2);assert.match(r.stderr,/Usage|Refusing to overwrite/);}
  assert.deepEqual(readFileSync(path),before);
});
});

// --- tests/rop-audit-fast-rop1-cursor.test.js ---
await __suiteDescribe("rop-audit-fast-rop1-cursor", async () => {
const ROOT = resolve(__TESTS_DIR, '..'), ELF = resolve(ROOT, '.analysis/rop4/native/libroomofprey1.arm32');
const TOOL = resolve(ROOT, 'tools/rop-audit/rop1-cursor-fast-audit.mjs');
const source = () => readRop1HostSources(ROOT);
const nativeFixture = { skip: !existsSync(ELF) && 'Original Pack1 ELF unavailable' };
const corpusFixture = { skip: (!existsSync(ELF) || !existsSync(resolve(ROOT, '.analysis/rop1/analysis/records/mf__FILE_M_00.bin'))) && 'Original Pack1 corpus unavailable' };

test('Cursor proof pins26 reviewed spans, dispatch, coordinates, OK byte, literal6/9/40 and199/500ms thresholds', nativeFixture, () => {
  const p = readCursorContract(readFileSync(ELF)); assert.equal(p.reviewed.length, 26);
  for (const at of [0x505c4, 0x50bfc, 0x30cfc, 0x30418, 0x31118, 0x30e3c, 0x3109c, 0x31b3c, 0x3162c, 0x3dc44, 0x3cfe4]) {
    assert.ok(p.reviewed.some(s => s.address === at));
  }
});
test('Changed native bytes refuse reuse, including data outside locally sampled instructions', nativeFixture, () => {
  for (const at of [16, 0x30dd8, 0x31644, 0x3dd38]) {
    const b = Buffer.from(readFileSync(ELF)); b[at] ^= 1; assert.throws(() => readCursorContract(b), /Unreviewed native binary/);
  }
});
test('Native viewport distinguishes DP origin from letterboxed show origin and centers odd image dimensions', () => {
  const v = nativeViewport(249, 206);
  assert.deepEqual(v.origin, { x: 0, y: 97 }); assert.deepEqual(v.camera, { x: 4, y: 0 });
  assert.deepEqual(nativeCenter({ x: 17, y: 29 }, v.camera, v, true), { x: 124, y: 155 });
  const small = nativeViewport(174, 206); assert.deepEqual(small.origin, { x: 33, y: 97 });
  assert.deepEqual(nativeCenter({ x: 0, y: 0 }, small.camera, small, true), { x: 87, y: 155 });
  for (const x of [0, 39, 4097, NaN, 200.1]) assert.throws(() => nativeViewport(x, 206));
});
test('Inside test uses inclusive deadzone limits relaxed only at camera endpoints', () => {
  const v = nativeViewport(350, 410), c = { x: 55, y: 57 }, keep = { x: 95, y: 77 };
  assert.deepEqual(nativeCenter(keep, c, v), keep);
  assert.deepEqual(nativeCenter({ x: 94, y: 77 }, c, v), { x: 175, y: 257 });
  assert.deepEqual(nativeCenter({ x: 95, y: 76 }, c, v), { x: 175, y: 257 });
  const zero = { x: 0, y: 0 }; assert.deepEqual(nativeCenter(zero, zero, v), zero);
  const end = { x: 350, y: 410 }; assert.deepEqual(nativeCenter(end, { x: 110, y: 114 }, v), end);
});
test('Original moves camera by raw delta even when positive cursor is already clamped', () => {
  const v = nativeViewport(275, 206), p = { x: 265, y: 80 }, c = { x: 20, y: 0 };
  const before = JSON.stringify({ p, c, v });
  assert.deepEqual(nativeMove(p, c, v, 6, 0), { cursor: p, camera: { x: 26, y: 0 } });
  assert.equal(JSON.stringify({ p, c, v }), before);
  // Negative scrolling has NO unconditional final cursor clamp in native.
  assert.deepEqual(nativeMove({ x: 4, y: 80 }, c, v, -6, 0), { cursor: { x: -2, y: 80 }, camera: { x: 14, y: 0 } });
});
test('Small/equal-screen images clamp normally; both axes use independent camera limits', () => {
  for (const w of [174, 240]) {
    const v = nativeViewport(w, 206);
    assert.deepEqual(nativeMove({ x: w - 11, y: 195 }, { x: 0, y: 0 }, v, 9, 9),
      { cursor: { x: w - 10, y: 196 }, camera: { x: 0, y: 0 } });
  }
  const v = nativeViewport(350, 410);
  assert.deepEqual(nativeMove({ x: 340, y: 400 }, { x: 20, y: 20 }, v, 6, 9),
    { cursor: { x: 340, y: 400 }, camera: { x: 26, y: 29 } });
});
test('Native step and double-tap oracle distinguish timestamp0,500/501,199/200 and direction changes', () => {
  assert.equal(nativeKeyStep({ timestampPresent: false }), 5);
  for (const elapsed of [0, 199, 499, 500]) assert.equal(nativeKeyStep({ elapsed }), 6);
  assert.equal(nativeKeyStep({ elapsed: 501 }), 9);
  assert.equal(nativeKeyStep({ double: true, elapsed: 1000 }), 40);
  assert.equal(nativeKeyStep({ double: true, visible: false }), 0);
  for (const key of ['left', 'right', 'up', 'down']) {
    assert.equal(nativeDoubleTap(key, key, 199), true); assert.equal(nativeDoubleTap(key, key, 200), false);
    assert.equal(nativeDoubleTap(null, key, 199), false);
  }
  assert.equal(nativeDoubleTap('up', 'down', 100), false);
  assert.throws(() => nativeKeyStep({ elapsed: -1 })); assert.throws(() => nativeDoubleTap('up', 'up', -1));
});
test('Host extraction retains actual helpers and clauses; changed frame/keyup owner fails closed', () => {
  const text = source(), h = extractCursorHost(text); assert.equal(h.movement_calls, 4);
  assert.ok(h.source.includes('function moveSessionCursor(')); assert.ok(h.source.includes("callLane(c, 'moveSessionCursor'"));
  assert.throws(() => extractCursorHost(replaceHostText(text, "callLane(c, 'moveSessionCursor', dirX, dirY, fast, nativeKey, event);", "callLane(c, 'moveSessionCursor', dirX, dirY, fast, nativeKey, event); callLane(c, 'moveSessionCursor', dirX, dirY, fast, nativeKey, event);")), /moveSessionCursor seam|caller count changed/);
  assert.throws(() => extractCursorHost(appendHostText(text, '\nfunction newRelease(){cursorHoldState.dir=null;}', 'keyboard-router.js')), /Hold owner changed/);
  assert.throws(() => extractCursorHost(replaceHostText(text, "if (mapped.action === 'left') dirX = -1;", "if (mapped.action === 'not-left') dirX = -1;")), /idle input switch|Movement branches changed/);
});
test('Host seam does not hardcode current wrong5px: controlled facade observes host decisions without browser', () => {
  const h = extractCursorHost(source()), calls = [];
  const map = { id: 0, musicId: 0, imageId: 0, name: 'controlled cursor', floor: '', sprites: [], doors: [],
    conditions: { chunks: [{ id: 0, hex: '' }] }, functions: { chunks: [] }, strings: { entries: [] } };
  const s = new core.GameSession({ mapsJson: { maps: [map] }, spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 1024, h: 1024 } } });
  s.enterMap(0); s.game.cursor = { x: 400, y: 400 }; s.camera = { x: 300, y: 300 };
  const move = s.movePlayer.bind(s);
  s.movePlayer = (x, y, opts) => { calls.push({ x, y, fast: opts.fast }); return move(x, y, opts); };
  const host = cursorHost(h, s, actions);
  assert.equal(host.map({ key: 'ArrowRight' }).action, 'right');
  for (const at of [1000, 1300, 1501]) { host.press({ key: 'ArrowRight' }, at); host.process(at); }
  assert.equal(calls.length, 3); assert.equal(calls[0].x, 1);
  assert.equal(host.map({ key: 'ArrowRight', ctrlKey: true }), null);
});
test('Raw71-record proof and one-shot target-C0 replay keep map109 recursive entry and all terminal boundaries visible', corpusFixture, () => {
  const c = readCursorCorpus(ROOT); assert.equal(c.records.length, 71);
  const visits = [];
  class TracedSession extends core.GameSession {
    evaluateAndQueue(map, chunk, id) {
      if (map.id === 109 && id === 0) visits.push({ ...this.game.cursor });
      return super.evaluateAndQueue(map, chunk, id);
    }
  }
  const r = replayMapEntry({ GameSession: TracedSession }, c.context, 109, { x: 17, y: 29 }, true);
  // Approved ROP1-B15 (S05-02): the harness injects the APK centre once (y 155).
  // The re-entry is production Cursor_moveCenter, which omits DPY, so y is 103.
  assert.deepEqual(visits, [{ x: 125, y: 155 }, { x: 125, y: 103 }], 'Production loader now centers each re-entry; the harness injects only once');
  assert.ok(r.beforeC0); assert.notEqual(r.after.reason, 'limit');
  const map1 = replayMapEntry(core, c.context, 1, { x: 17, y: 29 }, true);
  assert.equal(map1.after.reason, 'idle'); assert.equal(map1.after.mapId, 1);
});
// Harness binding for openNativeMenu in the cursor sandbox (modular Pack-1 host).
test('Unsealed real audit reports complete counted domains, bounded evidence and derived mismatches, not mandatory persistent bugs', corpusFixture, async () => {
  const r = await runCursorAudit(ROOT, { measureSource: false });
  assert.equal(r.status, 'INCOMPLETE'); assert.equal(r.full_pack_parity, 'NOT_PROVEN'); assert.equal(r.tools_unchanged, true);
  assert.equal(r.original_records, 71); assert.equal(r.function_chunks, 1017); assert.equal(r.entry_isolation.length, 71);
  assert.equal(r.geometry_domains.filter(g => g.domain === 'staged-corpus-dimensions').length, 15);
  assert.equal(r.groups.movement.comparisons, r.geometry_domains.reduce((n, g) => n + g.comparisons, 0));
  assert.equal(r.comparisons, Object.values(r.groups).reduce((n, g) => n + g.comparisons, 0));
  assert.equal(r.mismatches, Object.values(r.groups).reduce((n, g) => n + g.mismatches, 0));
  for (const group of Object.values(r.groups)) for (const e of group.examples) assert.notDeepEqual(e.expected, e.actual);
  assert.equal(r.key_sequences.length, 28);
  for (const seq of r.key_sequences) for (const row of seq.rows) {
    assert.equal(row.equal, JSON.stringify(row.expected) === JSON.stringify(row.actual)
      && JSON.stringify(row.expected_delta) === JSON.stringify(row.actual_delta));
  }
  assert.equal(r.entry_isolation_mismatches, r.entry_isolation.filter(x => !x.equal).length);
  const noRepeat = r.key_sequences.find(k => k.direction === 'right' && k.label === 'held-single-keydown');
  assert.deepEqual(noRepeat.rows.map(r => r.expected.cursor.x), [406, 412, 418, 424, 430, 439]);
  const boundary = r.key_sequences.find(k => k.direction === 'right' && k.label === 'held-repeat-boundary');
  assert.deepEqual(boundary.rows.map(r => r.expected_delta.x), [6, 6, 6, 6, 9]);
  const double = r.key_sequences.find(k => k.direction === 'right' && k.label === 'double-tap-199');
  assert.equal(double.rows.at(-1).expected_delta.x, 40);
  assert.ok(r.not_checked.some(s => s.includes('not original CPU')));
  await assert.rejects(() => runCursorAudit(ROOT, { measureSource: false }), /fresh process/);
});
test('CLI rejects malformed flags before expensive audit and preserves existing evidence', () => {
  for (const args of [['--pack', '1'], ['--root'], ['--root', ROOT, '--root', ROOT], ['--output', '--root']]) {
    const r = spawnSync(process.execPath, [TOOL, ...args], { encoding: 'utf8', windowsHide: true });
    assert.equal(r.status, 2); assert.match(r.stderr, /usage:/);
  }
  const dir = mkdtempSync(join(tmpdir(), 'rop1-cursor-audit-'));
  try {
    const file = join(dir, 'evidence.json'); writeFileSync(file, 'preserved');
    const r = spawnSync(process.execPath, [TOOL, '--root', join(dir, 'missing'), '--output', file], { encoding: 'utf8', windowsHide: true });
    assert.equal(r.status, 2); assert.match(r.stderr, /EEXIST/); assert.equal(readFileSync(file, 'utf8'), 'preserved');
  } finally {
    assert.ok(resolve(dir).startsWith(resolve(tmpdir()) + sep)); assert.match(dir.split(sep).at(-1), /^rop1-cursor-audit-/);
    rmSync(dir, { recursive: true, force: true });
  }
});
});

// --- tests/rop-audit-fast-rop1-dialogue-choice.test.js ---
await __suiteDescribe("rop-audit-fast-rop1-dialogue-choice", async () => {
  const CANDIDATE_IDS = __imp_0_CANDIDATE_IDS;
  const HOST_NAMES = __imp_1_HOST_NAMES;
const root = resolve(__TESTS_DIR, '..');
const bytes = readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32'));
const host = extractHostFunctions(readRop1HostSources(root), HOST_NAMES);
const modules = await loadDialogueChoiceModules(root);
const plain = value => JSON.parse(JSON.stringify(value));
const patched = (needle, replacement) => {
  assert.equal(host.source.split(needle).length, 2, 'one reviewed seam; changed source needs review');
  return { ...host, source: host.source.replace(needle, replacement) };
};

test('reviewed ARM calls, parity, full-line width and same face GOT are pinned', () => {
  const proof = readDialogueChoiceContract(bytes);
  assert.equal(proof.native.sha256, 'efbedbeca638108836ab7a01c1a9e56f9a88ef38626a4f6d6de07627a87ba930');
  assert.equal(proof.faceData, 0x8bbdc);
  assert.equal(proof.reviewed.length, 23);
  assert.ok(proof.reviewed.every(r => r.size > 0 && /^[a-f0-9]{64}$/.test(r.sha256)));
});

test('a changed native instruction is refused, not silently re-blessed', () => {
  const changed = Buffer.from(bytes); changed[0x37de8] ^= 1;
  assert.throws(() => readDialogueChoiceContract(changed), /Unreviewed native binary/);
});

test('independent full-line caption anchors stay fixed while center prefixes move', () => {
  for (let n = 1; n <= 4; n++) assert.equal(nativeTextGlyphs('ABCD', n)[0].x, 201);
  assert.equal(nativeTextGlyphs('ABCD', 1, { align: 'center' })[0].x, 116);
  assert.equal(nativeTextGlyphs('ABCD', 4, { align: 'center' })[0].x, 106);
  assert.deepEqual(nativeTextGlyphs('ABCD', 0), []);
  assert.deepEqual(nativeTextLines('A'.repeat(40)).map(line => line.length), [31, 9]);
  assert.deepEqual(nativeTextLines('가나다라;ABCD').map(line => line.length), [4, 4]);
  assert.equal(nativeTextGlyphs('가나다라', 1)[0].x, 185);
});

test('text oracle rejects unreviewed icons, escapes, widths and invalid reveal', () => {
  for (const value of ['abc', '&AB', 'A B', '', 'A'.repeat(121)]) assert.throws(() => nativeTextLines(value));
  assert.throws(() => nativeTextLines('A', 10), RangeError);
  assert.throws(() => nativeTextGlyphs('A', -1), RangeError);
  assert.throws(() => nativeTextGlyphs('A', 1, { align: 'other' }), TypeError);
});

test('native odd motions persist, even motions idle and restore exactly once', () => {
  for (let b = 1; b <= 10; b++) {
    const idle = nativePortraitStep(b, b, false);
    assert.equal(idle.motion, (b & 1) ? b : b - 1);
    assert.equal(idle.reset, !(b & 1));
    assert.equal(nativePortraitStep(b, idle.motion, false).reset, false);
    const resumed = nativePortraitStep(b, idle.motion, true);
    assert.equal(resumed.motion, b); assert.equal(resumed.reset, !(b & 1));
  }
  assert.throws(() => nativePortraitStep(0, 1, true), RangeError);
  assert.throws(() => nativePortraitStep(1, 1, 0), TypeError);
});

test('native choice model separates input codes and the confirmed-phase lock', () => {
  assert.deepEqual(nativeChoiceInput(3, 0, 50), { effect: 'select', selection: 2, phase: 9 });
  assert.deepEqual(nativeChoiceInput(3, 2, 56), { effect: 'select', selection: 0, phase: 9 });
  assert.deepEqual(nativeChoiceInput(3, 0, -16), { effect: 'notebook', selection: 0, phase: 9, target: 'menu' });
  assert.equal(nativeChoiceInput(2, 0, 13).effect, 'none');
  for (const key of [-5, -16, 50, 56]) assert.equal(nativeChoiceInput(3, 1, key, 8).effect, 'ignored');
  assert.throws(() => nativeChoiceInput(4, 0, 50), RangeError);
});

test('actual builder, real bitmap glyphs and oracle equality agree on recorded captions', () => {
  for (const raw of ['ABCD', '가나다라', 'ABCD;WXYZ', 'A'.repeat(40)]) {
    const result = replayCaption(host, modules, raw);
    for (const row of result.rows) assert.equal(row.equal, JSON.stringify(row.expected) === JSON.stringify(row.actual));
    assert.ok(result.rows.slice(1).every(row => row.pixels > 0));
    assert.equal(result.rows.at(-1).equal, true, 'fully revealed bounded samples share the final position');
  }
  for (const opcode of [34, 37]) assert.ok(replayCaption(host, modules, 'ABCD', opcode).rows.every(r => r.equal));
});

test('actual Pack1 full-line anchor matches and the old prefix-alignment negative control fails', () => {
  const prefixOnly = { ...host, overrides: { slicePageForReveal: prefixRightSlice } };
  for (const raw of ['ABCD', '가나다라', 'ABCD;WXYZ', 'A'.repeat(40)]) {
    assert.ok(replayCaption(host, modules, raw).rows.every(r => r.equal));
    const old = replayCaption(prefixOnly, modules, raw);
    assert.ok(old.rows.some(r => !r.equal));
    assert.equal(old.rows.at(-1).equal, true, 'negative changes partial alignment, not the final line');
  }
});

test('actual portrait part observations retain the independent native sequence', () => {
  const corpus = scanDialogueChoiceCorpus(modules);
  for (const [a, b] of corpus.portrait_pairs) {
    const result = replayPortrait(host, modules, a, b);
    for (const row of result.rows) {
      assert.equal(row.equal, JSON.stringify(row.expected) === JSON.stringify(row.actual));
      assert.ok(row.equal, 'every portrait step matches the native frame sequence');
    }
  }
});

test('parity-corrected host control accepts all corpus portrait parameter pairs', () => {
  for (const [a, b] of scanDialogueChoiceCorpus(modules).portrait_pairs) {
    assert.ok(replayPortrait(host, modules, a, b).rows.every(row => row.equal),
      'the default Pack1 host matches every native portrait frame');
    if ((b & 1) !== 0) {
      assert.ok(replayPortrait({ ...host, nativePack1: false }, modules, a, b).rows.some(row => !row.equal),
        'disabling Pack1 native portrait expression must diverge on odd motions');
    }
  }
});

test('actual choice VM, native owner and text painter preserve diagnostic boundaries', () => {
  for (const opcode of [50, 51, 37]) for (const textMode of ['basic', 'word']) {
    const r = replayChoiceBody(host, modules, { opcode, textMode });
    assert.equal(r.final.wait, opcode === 37 ? 'dialogue' : 'select');
    assert.equal(r.body_advance_missing, false);
    assert.equal(r.final.drawn, 4); assert.ok(r.final.pixels > 0);
    if (opcode === 37) { assert.equal(r.normal_dialogue_control, true); }
    else { assert.equal(r.owner_live, true); assert.equal(r.legacy_hidden, true); }
  }
});

test('synthetic same-object layout cache reuse survives; it is not native setter inheritance', () => {
  // replayChoiceBody warms the cache for the SAME VM textbox object. It
  // does not execute a new native setTextBox or supply native page scalars.
  for (const opcode of [50, 51]) {
    assert.equal(replayChoiceBody(host, modules, { opcode, warm: 'same-key' }).initial.revealed, 2);
    const full = replayChoiceBody(host, modules, { opcode, warm: 'same-key-full' });
    assert.equal(full.initial.revealed, 4); assert.equal(full.final.revealed, 4); assert.equal(full.body_advance_missing, false);
    assert.equal(replayChoiceBody(host, modules, { opcode, warm: 'different-key' }).initial.revealed, 0);
  }
});

test('actual production guard makes every controlled body reveal without a local fix', () => {
  for (const opcode of [50, 51, 37]) for (const textMode of ['basic', 'word']) for (const warm of ['fresh', 'same-key', 'same-key-full', 'different-key']) {
    const r = replayChoiceBody(host, modules, { opcode, textMode, warm });
    assert.equal(r.final.drawn, 4); assert.ok(r.final.pixels > 0); assert.equal(r.body_advance_missing, false);
  }
});

test('negative control restoring dialogue-only service reproduces the missing choice body', () => {
  const bad = { ...host, overrides: { syncChoiceOwner: () => null } };
  for (const opcode of [50, 51]) for (const textMode of ['basic', 'word']) {
    const r = replayChoiceBody(bad, modules, { opcode, textMode });
    assert.equal(r.final.drawn, 0); assert.equal(r.final.pixels, 0); assert.equal(r.body_advance_missing, true);
  }
  assert.equal(replayChoiceBody(bad, modules, { opcode: 37 }).final.drawn, 4);
});

test('the complete decoded corpus binds 56 portrait pairs and 31 real choice commands', () => {
  const c = scanDialogueChoiceCorpus(modules);
  assert.equal(c.maps, 71); assert.equal(c.chunks, 1017);
  assert.deepEqual(c.by_opcode, { 35: 1395, 38: 51, 50: 12, 51: 19 });
  assert.equal(c.portrait_pairs.length, 56); assert.equal(c.odd_portrait_sites, 29);
  assert.ok(c.sites.every(s => s.text_length >= 0 && s.offset >= 0));
});

test('all real choice bodies/labels reach the owner in isolated command replays', () => {
  const rows = replayCorpusChoices(host, modules, scanDialogueChoiceCorpus(modules));
  assert.equal(rows.length, 31);
  for (const r of rows) {
    assert.equal(r.owner_live, true); assert.equal(r.legacy_hidden, true);
    assert.ok(r.first_page_items > 0);
    assert.equal(r.body_remains_empty, false);
    assert.ok(r.glyphs_after_12 > 0); assert.ok(r.pixel_calls_after_12 > 0);
    assert.ok(/^[a-f0-9]{64}$/.test(r.body_sha256));
  }
});

test('negative control exposes missing text at every real choice command', () => {
  const bad = { ...host, overrides: { syncChoiceOwner: () => null } };
  for (const r of replayCorpusChoices(bad, modules, scanDialogueChoiceCorpus(modules))) {
    assert.equal(r.body_remains_empty, true); assert.equal(r.glyphs_after_12, 0); assert.equal(r.pixel_calls_after_12, 0);
  }
});

test('choice key mismatches are classified by row count, code and phase', () => {
  const keys = replayChoiceKeys(host, modules); assert.equal(keys.rows.length, 120); assert.equal(keys.aliases.length, 25);
  for (const r of keys.rows) {
    assert.equal(r.equal, JSON.stringify(r.expected) === JSON.stringify(r.actual));
    if (!r.equal) assert.ok(r.n === 3 && r.phase === 9 && [50, 56].includes(r.key));
  }
  for (const row of keys.aliases) assert.equal(row.effect, ['Enter', ' '].includes(row.key) ? 'confirm' : row.key === 'Escape' ? 'notebook' : 'select');
});

test('actual panel branch hides its legacy list normally and routes injected fallback clicks', () => {
  const normal = replayChoiceFallback(host, modules);
  assert.equal(normal.owner_live, true); assert.equal(normal.visible, false); assert.deepEqual(plain(normal.buttons), []);
  const fallback = { ...host, overrides: { syncChoiceOwner: () => null, choiceOwnerLive: () => false } };
  for (const failure of ['request', 'controller']) {
    const r = replayChoiceFallback(fallback, modules, failure);
    assert.equal(r.owner_live, false); assert.equal(r.visible, true); assert.deepEqual(plain(r.buttons), ['YES', 'NO']);
    assert.deepEqual(r.requested_indices, [0, 1]); assert.equal(r.wait_after, 'select'); assert.deepEqual(r.errors, []);
  }
});

test('host artifacts cannot silently substitute missing functions or a stale paint', () => {
  assert.equal(Object.keys(host.hashes_lf).length, 34);
  assert.match(host.hashes_lf.tickDialogueReveal, /^[a-f0-9]{64}$/);
  assert.throws(() => extractHostFunctions('function elsewhere() {}', HOST_NAMES), /Missing host function/);
  const h = makeDialogueChoiceHost(host, modules); assert.equal(h.ctx.renderGame(2), undefined); assert.equal(h.paints.length, 0);
  assert.throws(() => makeDialogueChoiceHost(host, modules, { opcode: 49 }), RangeError);
});

test('unsealed audit never declares completion and same-process repeated root is refused', async () => {
  const r = await runDialogueChoiceAudit(root, { measureSource: false });
  assert.equal(r.status, 'INCOMPLETE'); assert.equal(r.full_pack_parity, 'NOT_PROVEN');
  assert.equal(r.tools_unchanged, true); assert.equal(r.source_before, null); assert.equal(r.source_after, null);
  assert.deepEqual(r.candidate_ids, CANDIDATE_IDS); assert.equal(new Set(CANDIDATE_IDS).size, 6);
  assert.equal(r.summary.corpus_choice_cases, r.corpus_choices.length);
  assert.ok(r.not_checked.some(s => s.includes('synthetic room')));
  await assert.rejects(runDialogueChoiceAudit(root), /fresh process/);
});

test('CLI refuses an existing artifact and malformed flags before running', () => {
  const dir = mkdtempSync(resolve(tmpdir(), 'rop-dialogue-audit-')), output = resolve(dir, 'kept.json');
  writeFileSync(output, 'keep');
  try {
    for (const args of [['--output', output], ['--output'], ['--root', root, '--root', root], ['--unknown']]) {
      const r = spawnSync(process.execPath, ['tools/rop-audit/rop1-dialogue-choice-fast-audit.mjs', ...args], { cwd: root, encoding: 'utf8', windowsHide: true });
      assert.equal(r.status, 2); assert.match(r.stderr, /Refusing to overwrite|Usage:/);
    }
    assert.equal(readFileSync(output, 'utf8'), 'keep');
  } finally { unlinkSync(output); rmdirSync(dir); }
});
});

// --- tests/rop-audit-fast-rop1-font.test.js ---
await __suiteDescribe("rop-audit-fast-rop1-font", async () => {
const root = resolve(__TESTS_DIR, '..'), apk = readFileSync(resolve(root, 'roomofprey1_64bit_v6.apk'));
const guest = readPack1ApkMember(apk, 'assets/guest/libroomofprey1.arm32');
const records = readFontRecords(readPack1ApkMember(apk, 'assets/data.vfs.mp3'));
const data = JSON.parse(readFileSync(resolve(root, 'public/assets/font.json')));

test('font oracle independently pins actual APK records and reviewed native spans', () => {
  assert.equal(readFontContract(guest).reviewed.length, 4);
  assert.deepEqual(records.pins.map(p => [p.index, p.size]), [[461, 199], [462, 1045], [463, 7920], [464, 4700]]);
  const wrong = Buffer.from(guest); wrong[0] ^= 1;
  assert.throws(() => readFontContract(wrong));
});
test('all2350 Korean glyphs compose from original tables, all95 ASCII masks and advances match', () => {
  const r = compareFont(records, data, font);
  assert.deepEqual(r.summary, { korean_glyphs: 2350, ascii_glyphs: 95, mask_pixels_compared: 1056240,
    data_differences: 0, glyphs_with_pixel_differences: 0, pixel_differences: 0, advance_differences: 0 });
  assert.deepEqual(r.differences, []); assert.match(r.trace_sha256, /^[0-9a-f]{64}$/);
});
test('independent composition rejects missing bytes and index wraparound', () => {
  for (const i of [-1, 2350, 0.5, NaN]) assert.throws(() => nativeKoreanGlyph(records, i));
  assert.throws(() => nativeKoreanGlyph({ ...records, K: records.K.subarray(1) }, 0));
  assert.equal(nativeKoreanGlyph(records, 2349).length, 22);
});
test('glyph bit order covers both Korean bytes and ASCII baseline+2', () => {
  const k = Buffer.alloc(22); k[0] = 128; k[1] = 1;
  const mask = glyphMask(k, true); assert.equal(mask[2 * 24 + 3], 1); assert.equal(mask[2 * 24 + 18], 1);
  assert.equal(mask.reduce((a, b) => a + b), 2);
  const e = Buffer.alloc(11); e[0] = 128; const a = glyphMask(e, false);
  assert.equal(a[4 * 24 + 3], 1); assert.equal(a[2 * 24 + 3], 0);
  assert.throws(() => glyphMask(e, true));
});
test('a served glyph mutation cannot be hidden by using the served glyph as oracle', () => {
  const changed = structuredClone(data); changed.koreanBytes[0] ^= 128;
  const r = compareFont(records, changed, font);
  assert.equal(r.summary.data_differences, 1); assert.equal(r.summary.glyphs_with_pixel_differences, 1);
  assert.equal(r.summary.pixel_differences, 1); assert.equal(r.differences[0].index, 0);
});
test('a renderer-only baseline mutation is observed even with pristine source data', () => {
  const shifted = { createBitmapFont: json => {
    const f = font.createBitmapFont(json); return { drawGlyph: (c, ch, x, y, color) => f.drawGlyph(c, ch, x, y + 1, color) };
  } };
  const r = compareFont(records, data, shifted);
  assert.equal(r.summary.data_differences, 0); assert.ok(r.summary.glyphs_with_pixel_differences > 2400);
});
test('advance mismatches are separate from pixel and data changes', () => {
  const altered = { createBitmapFont: json => {
    const f = font.createBitmapFont(json); return { drawGlyph: (...args) => f.drawGlyph(...args) + 1 };
  } };
  const r = compareFont(records, data, altered);
  assert.equal(r.summary.advance_differences, 2445); assert.equal(r.summary.pixel_differences, 0);
});
test('unsealed run is incomplete and does not certify text layout or final screens', async () => {
  const r = await runFontAudit(root, { measureSource: false });
  assert.equal(r.status, 'INCOMPLETE'); assert.equal(r.full_pack_parity, 'NOT_PROVEN');
  assert.ok(r.not_checked.some(s => s.includes('whole normal story')));
  assert.equal(r.summary.pixel_differences, 0);
  await assert.rejects(runFontAudit(root, { measureSource: false }), /fresh process/);
});
test('CLI rejects existing output and malformed options without overwriting', () => {
  const tool = resolve(root, 'tools/rop-audit/rop1-font-fast-audit.mjs');
  for (const args of [['--output', tool], ['--root'], ['--root', '.', '--root', '.'], ['--unknown', 'x']]) {
    const r = spawnSync(process.execPath, [tool, ...args], { encoding: 'utf8', windowsHide: true });
    assert.equal(r.status, 2); assert.match(r.stderr, /Refusing|Usage/);
  }
});
});

// --- tests/rop-audit-fast-rop1-lock-hold.test.js ---
await __suiteDescribe("rop-audit-fast-rop1-lock-hold", async () => {
  const CAUSES = __imp_2_CAUSES;
  const HOST_NAMES = __imp_3_HOST_NAMES;
const root=resolve(__TESTS_DIR,'..'),tool=resolve(root,'tools/rop-audit/rop1-lock-hold-fast-audit.mjs');
const result=await runLockHoldAudit(root,{measureSource:false});
const row=name=>{const r=result.rows.find(r=>r.name===name);assert.ok(r);return r;};
const point=(dir,index=0)=>({x:106+15*index,y:dir==='digit'?190:dir==='up'?172:208});

test('unsealed audits remain incomplete and same-root cached imports cannot be reused',async()=>{
  assert.equal(result.status,'INCOMPLETE');assert.equal(result.full_pack_parity,'NOT_PROVEN');
  assert.equal(result.source_before,null);assert.equal(result.source_after,null);assert.equal(result.tools_unchanged,true);
  await assert.rejects(runLockHoldAudit(root),/fresh process.*ESM/);
});

test('native signed counter, strict time gate, input guard and global timestamps are binary-bound',()=>{
  const bytes=readFileSync(resolve(root,'.analysis/rop4/native/libroomofprey1.arm32')),c=readLockHoldContract(bytes);
  assert.equal(c.reviewed.length,12);assert.equal(c.press_clock,0x8f598);assert.equal(c.release_clock,0x8f570);
  assert.match(c.gate,/strictly >1000/);assert.match(c.counter,/signed16 -1\.\.99/);
  bytes[500]^=1;assert.throws(()=>readLockHoldContract(bytes),/Unreviewed native binary/);
});

test('all 101 reachable counter states advance with one reset and 25 repeats per cycle',()=>{
  const domain=Array.from({length:101},(_,i)=>i-1),next=domain.map(nativeCounterNext);
  assert.deepEqual(next,[...Array.from({length:100},(_,i)=>i),-1]);
  assert.equal(next.filter(x=>(x&3)===0).length,25);assert.equal(next.filter(x=>x===-1).length,1);
  let v=-1;for(let i=0;i<101;i++)v=nativeCounterNext(v);assert.equal(v,-1);
  for(const bad of [-2,100,1.5,'1',NaN])assert.throws(()=>nativeCounterNext(bad));
});

test('counter reset deliberately inserts a no-repeat -1 pass rather than modulo100',()=>{
  const sequence=[];let c=97;for(let i=0;i<7;i++){c=nativeCounterNext(c);sequence.push(c);}
  assert.deepEqual(sequence,[98,99,-1,0,1,2,3]);assert.deepEqual(sequence.map(v=>(v&3)===0),[false,false,false,true,false,false,false]);
});

test('native touch waits for Render and counters do not advance at or before1000ms',()=>{
  const n=new NativeLockHold(4);n.render(100000);n.down(point('up'),100000);
  assert.deepEqual(n.digits,[0,0,0]);n.render(100050);assert.deepEqual(n.digits,[1,0,0]);
  n.render(100999);assert.equal(n.counter,-1);n.render(101000);assert.equal(n.counter,-1);
  n.render(101001);assert.equal(n.counter,0);assert.deepEqual(n.digits,[2,0,0]);
});

test('native pending touch survives up/cancel and refuses a second down before Render',()=>{
  const n=new NativeLockHold(5);assert.equal(n.down(point('up'),100001),true);n.up(100008);
  assert.equal(n.down(point('down'),100016),false);assert.equal(n.pressedAt,100001);n.up(100023);
  assert.deepEqual(n.pending,point('up'));n.render(100050);assert.equal(n.pending,null);assert.deepEqual(n.digits,[1,0,0]);
  assert.equal(n.down(point('down'),100051),true);n.up(100058);n.render(100100);assert.deepEqual(n.digits,[0,0,0]);
});

test('native release blocks later repeats without clearing the last direction',()=>{
  const n=new NativeLockHold(4);n.down(point('up'),100000);n.render(100050);n.render(101050);n.up(101051);
  const before=n.snapshot();n.render(106000);assert.deepEqual(n.snapshot(),before);assert.equal(n.direction,'up');assert.equal(n.counter,0);
});

test('each accepted new press resets clock, release sentinel and repetition phase',()=>{
  const n=new NativeLockHold(4);n.down(point('up'),100000);n.render(100050);n.render(101050);n.render(101100);n.up(101101);
  n.down(point('down'),102000);assert.equal(n.counter,-1);assert.equal(n.pressedAt,102000);assert.equal(n.releasedAt,-1);
  n.render(102050);assert.equal(n.direction,'down');assert.deepEqual(n.digits,[1,0,0]);
});

test('native selection clears direction and preserves all three digit positions',()=>{
  for(const index of [0,1,2]){const n=new NativeLockHold(5);n.down(point('digit',index),100000);n.up(100001);n.render(100050);
    assert.equal(n.selected,index);n.down(point('down',index),100051);n.up(100052);n.render(100100);
    const digits=[0,0,0];digits[index]=9;assert.deepEqual(n.digits,digits);
    n.down(point('digit',(index+1)%3),100101);n.render(100150);assert.equal(n.direction,null);n.render(102000);assert.deepEqual(n.digits,digits);
  }
});

test('native modulo10 is checked through repeated taps in both directions',()=>{
  for(const dir of ['up','down']){const n=new NativeLockHold(4);for(let i=1;i<=20;i++){
    n.down(point(dir),100000+i*50);n.up(100001+i*50);n.render(100002+i*50);
    assert.equal(n.digits[0],(dir==='up'?i:100-i)%10);
  }}
});

test('ID6 never receives a positive touch press time and thus does not repeat',()=>{
  const n=new NativeLockHold(6);n.down(point('up'),100000);n.render(100050);for(let i=1;i<=300;i++)n.render(100050+i*50);
  assert.equal(n.pressedAt,0);assert.equal(n.releasedAt,0);assert.equal(n.counter,-1);
  assert.equal(n.changes.length,1);assert.deepEqual(n.digits,[1,0,0]);
});

test('oracle rejects backwards/unbounded time, unsupported ID and nonreviewed touch targets',()=>{
  assert.throws(()=>new NativeLockHold(3));const n=new NativeLockHold(4);n.render(100000);
  assert.throws(()=>n.render(99999));assert.throws(()=>n.render(100000001));assert.throws(()=>n.render(100000.5));
  assert.throws(()=>n.down({x:0,y:172},100000));n.down({x:107,y:250},100000);assert.throws(()=>n.render(100050),/reviewed interior/);
});

test('raw original corpus binds all three locks and supplied timer independently of web input plans',()=>{
  assert.equal(result.census.maps,71);assert.equal(result.census.raw_map_digest,'e007531c225ffb34f6e4a40d8c1dbfd118a0e10d21b0b52d99f7873cc4512419');
  assert.deepEqual(result.census.entries.map(e=>[e.id,e.map,e.chunk,e.offset]),[[4,22,19,8],[5,25,19,11],[6,25,18,11]]);
  assert.deepEqual(result.census.supplied_gas_source,{map:17,chunk:26,offset:118,opcode:22,operands:[5]});
  assert.equal(result.bridge.guest_sha256,result.native.native_sha256);assert.equal(result.bridge.slots[0].name,'nativeTouchHandleEvent');
});

test('all 236 input plans have distinct names and separate frame/checkpoint accounting',()=>{
  assert.equal(result.rows.length,236);assert.equal(new Set(result.rows.map(r=>r.name)).size,236);
  assert.deepEqual(Object.fromEntries(Object.entries(result.summary.categories).map(([k,v])=>[k,v.rows])),{hold:72,legacy:36,control:12,taps:36,release:80});
  for(const r of result.rows){assert.equal(r.samples,r.frame_ticks+2+r.checkpoints.length);assert.equal(r.equal,r.mismatches===0);
    assert.match(r.trace_sha256,/^[0-9a-f]{64}$/);assert.ok(r.examples.length<=4);for(const e of r.examples)assert.notDeepEqual(e.expected,e.actual);}
});

test('every mounted input uses the APK-delivered event type, coordinates and pointer identity',()=>{
  for(const r of result.rows){assert.equal(r.bridge_calls.length,r.inputs.length);
    r.inputs.forEach((input,i)=>{const p=point(input.dir,r.params.index);
      assert.deepEqual(r.bridge_calls[i],{name:'touch',args:[input.type==='pointerdown'?19:20,p.x,p.y,0]});
    });
  }
});

test('every ID4/5 held reference crosses two counter wraps and earns 51 repeats',()=>{
  for(const r of result.rows.filter(r=>r.category==='hold')){
    assert.equal(r.native_resets.length,2);assert.equal(r.native_changes.filter(x=>x.kind==='repeat').length,51);
    assert.equal(r.native_changes.filter(x=>x.kind==='touch').length,1);
    const digits=[0,0,0];digits[r.params.index]=r.params.dir==='up'?2:8;assert.deepEqual(r.final.expected.digits,digits);
  }
});

test('50ms schedule exposes early native repeats even when final digits later coincide',()=>{
  const r=row('hold-4-0-up-50');assert.deepEqual(r.native_changes.slice(0,3).map(x=>[x.at,x.kind,x.digit]),
    [[50,'touch',1],[1050,'repeat',2],[1250,'repeat',3]]);
  assert.deepEqual(r.native_resets,[6050,11100]);assert.equal(r.final.expected.digits[0],2);
  assert.equal(r.equal,r.mismatches===0); // No requirement that the web bug persist.
});

test('100ms schedule includes the overflow pause at11100ms, not just first-repeat timing',()=>{
  const r=row('hold-4-0-up-100');assert.deepEqual(r.native_resets,[11100,21200]);
  assert.equal(r.native_changes.find(x=>x.kind==='repeat').at,1100);
  assert.ok(!r.native_changes.some(x=>x.at===11100));assert.ok(r.native_changes.some(x=>x.at===11200));
});

test('bursts have distinct millisecond timestamps and first pending touch wins including opposite arrows',()=>{
  const a=row('taps-4-0-up-three');assert.deepEqual(a.inputs.map(x=>x.at_ms),[1,8,16,23,31,38]);
  assert.deepEqual(a.inputs.filter(x=>x.type==='pointerdown').map(x=>x.native_accepted),[true,false,false]);
  assert.deepEqual(a.final.expected.digits,[1,0,0]);assert.equal(a.native_changes.length,1);
  const b=row('taps-5-2-down-opposite');assert.deepEqual(b.inputs.filter(x=>x.type==='pointerdown').map(x=>x.dir),['down','up']);
  assert.deepEqual(b.final.expected.digits,[0,0,9]);
});

test('taps separated by a frame are actual positive controls in all digits/directions/IDs',()=>{
  const controls=result.rows.filter(r=>r.category==='control');assert.equal(controls.length,12);assert.ok(controls.every(r=>r.equal));
  for(const r of controls){assert.deepEqual(r.inputs.filter(x=>x.type==='pointerdown').map(x=>x.native_accepted),[true,true,true]);
    const expected=[0,0,0];expected[r.params.index]=r.params.dir==='up'?3:7;assert.deepEqual(r.final.expected.digits,expected);}
});

test('UP/CANCEL boundary rows stop repeats; differences before release are not new release defects',()=>{
  const rows=result.rows.filter(r=>r.category==='release');assert.equal(rows.length,80);
  for(const r of rows){assert.ok(!r.native_changes.some(x=>x.kind==='repeat'&&x.at>r.params.at));
    // Native lock touches queue until Render (731b6076), so the web digits at the release
    // callback can still lack the pending first step. The release must stop every later
    // change: nothing moves after the first scheduled frame that follows it.
    const firstFrameAfter=(Math.floor(r.params.at/r.params.period)+1)*r.params.period;
    assert.ok(r.web_frame_changes.every(c=>c.at_ms<=firstFrameAfter),`${r.name}: web changed after the first post-release Render`);
    assert.deepEqual(r.final.actual.digits,r.checkpoints.at(-1).actual.digits);
    assert.equal(r.bridge_calls.at(-1).args[0],20);
    if(r.params.at<=1000)assert.equal(r.equal,true);
  }
});

test('mounted audit plan never injects digits, pending touch, counters, popups or answers into web state',()=>{
  const ast=parse(readFileSync(tool,'utf8'),{ecmaVersion:'latest',sourceType:'module'});
  const fn=ast.body.map(x=>x.declaration??x).find(x=>x.id?.name==='replayLockHold');assert.ok(fn);
  const walk=n=>{if(!n||typeof n!=='object')return;
    if(n.type==='AssignmentExpression'&&n.left.type==='MemberExpression')
      assert.ok(!['digits','selectedDigit','counter','pending','popup','result'].includes(n.left.property.name));
    if(n.type==='CallExpression'&&n.callee.type==='MemberExpression')assert.ok(!['dispatch','openPopup','finish','step','setDigits'].includes(n.callee.property.name));
    for(const v of Object.values(n))if(Array.isArray(v))v.forEach(walk);else if(v&&typeof v==='object')walk(v);
  };walk(fn);
});

test('in-memory reversed web digit actions are caught by the independent original oracle',async()=>{
  const m=await loadMiniExitModules(root),Base=m.mini.MiniGameSession;
  class Reversed extends Base {dispatch(a){return super.dispatch(a?.type==='digit'?{...a,dir:a.dir==='up'?'down':'up'}:a);}}
  const host=extractHostFunctions(readRop1HostSources(root),HOST_NAMES);
  const bad={...m,mini:{...m.mini,MiniGameSession:Reversed}},dex=readPack1Dex(readFileSync(resolve(root,'roomofprey1_64bit_v6.apk')));
  const r=await replayLockHold(root,host,bad,dex);assert.equal(r.rows.filter(x=>x.category==='control'&&!x.equal).length,12);
});

test('cause classification separates two new causes from known ID6 and is removed by matching observations',()=>{
  assert.deepEqual(result.causes,classifyLockHold(result.rows));
  assert.deepEqual(classifyLockHold(result.rows.map(r=>({...r,equal:true}))),{additional:[],previously_reported:[]});
  assert.deepEqual(classifyLockHold([{category:'legacy',equal:false}]),{additional:[],previously_reported:[CAUSES.legacy]});
  assert.deepEqual(classifyLockHold([{category:'hold',equal:false},{category:'release',equal:false}]),{additional:[CAUSES.hold],previously_reported:[]});
});

test('scope separates conditional schedules, raw vs frame observations, existing bugs and full-game gaps',()=>{
  for(const re of [/No native CPU/,/real frame cadence/,/positive bounded/,/at least205/,/NOT directly read\/injected/,
    /not a measured player rate/,/No new complete edge/,/Original C0/,/mini art is absent/,/already reported cause/,/completion percentage/,/NOT_PROVEN/])
    assert.ok(result.not_checked.some(x=>re.test(x)),String(re));
});

test('CLI rejects ambiguous options and refuses to overwrite evidence or source',()=>{
  for(const args of [['--bad'],['--root'],['--root',root,'--root',root],['--output',tool]]){
    const before=readFileSync(tool),r=spawnSync(process.execPath,[tool,...args],{encoding:'utf8',windowsHide:true});
    assert.equal(r.status,2);assert.match(r.stderr,/Usage|overwrite/);assert.deepEqual(readFileSync(tool),before);
  }
});
});

// --- tests/rop-audit-fast-rop1-menu-return.test.js ---
await __suiteDescribe("rop-audit-fast-rop1-menu-return", async () => {
  const HOST_NAMES = __imp_4_HOST_NAMES;
const ROOT = resolve(__TESTS_DIR, '..'), ELF = resolve(ROOT, '.analysis/rop4/native/libroomofprey1.arm32');
const TOOL = resolve(ROOT, 'tools/rop-audit/rop1-menu-return-fast-audit.mjs');
const nativeFixture = { skip: !existsSync(ELF) && 'Original Pack1 ELF unavailable' };
const source = readRop1HostSources(ROOT);
const host = extractHostFunctions(source, HOST_NAMES), modules = await loadMenuModules(ROOT);
const idle = { error: null, wait: null, queue: [], pendingMapId: null, pendingRequest: null, select: null };

test('Menu proof pins21 spans, distinct help/quit/state GOT objects, reset gate, audio and save callers', nativeFixture, () => {
  const p = readMenuReturnContract(readFileSync(ELF)); assert.equal(p.reviewed.length, 21);
  assert.equal(p.quitAddress, 0x8bc08); assert.equal(p.helpAddress, 0x8f990);
  assert.equal(p.quitStateAddress, 0x90ed1); assert.notEqual(p.quitStateAddress, p.quitAddress + 3);
  for (const at of [0x5b958, 0x49b6c, 0x499c8, 0x4a0dc, 0x5b80c, 0x51508, 0x51554, 0x5a908, 0x51ee4, 0x5b8d4]) {
    assert.ok(p.reviewed.some(s => s.address === at && /^[a-f0-9]{64}$/.test(s.sha256)));
  }
});

test('Native proof refuses any changed ELF, not only changed sampled instructions', nativeFixture, () => {
  for (const at of [16, 0x5b814, 0x51f24, 0x766b0]) {
    const b = Buffer.from(readFileSync(ELF)); b[at] ^= 1;
    assert.throws(() => readMenuReturnContract(b), /Unreviewed native binary/);
  }
});

test('Original reinstallation retains all four selections; reset initializes0; title close has no quit selection', () => {
  for (let sel = 0; sel < 4; sel++) {
    assert.equal(nativeQuitInstall(sel, false), sel); assert.equal(nativeQuitInstall(sel, true), 0);
    for (const key of [-5, 53, -16]) {
      assert.deepEqual(nativeHelpClose('ingame', sel, key), { destination: 'quit', selection: sel });
      assert.deepEqual(nativeHelpClose('nogame', sel, key), { destination: 'title-main', selection: null });
    }
  }
  for (const bad of [-1, 4, 0.5, NaN]) assert.throws(() => nativeQuitInstall(bad, false));
  assert.throws(() => nativeQuitInstall(2, 0)); assert.throws(() => nativeHelpClose('title', 2, 53));
  assert.throws(() => nativeHelpClose('ingame', 2, 5), 'Web normalized5 is not native ASCII53');
});

test('Host extractor requires each actual helper once and LF-normalizes its source seals', () => {
  assert.equal(Object.keys(host.hashes_lf).length, HOST_NAMES.length);
  const lf = extractHostFunctions(mapHostText(source, (text) => text.replace(/\r\n/g, '\n')), HOST_NAMES);
  assert.deepEqual(host.hashes_lf, lf.hashes_lf);
  assert.throws(() => extractHostFunctions(source, [...HOST_NAMES, 'missingAuditMethod']), /missing/i);
});

test('menu fixture consumes one real Process before confirmation and preserves timer ownership', () => {
  const h = createMenuReturnHost(host, modules), c = h.ctx, timer = c.timerRun;
  assert.equal(c.openNativeMenu(4), true);
  assert.equal(c.nativeMenu.isOpen(), false);
  assert.equal(c.timerRun, timer);
  assert.equal(c.timerRun.running, true);
  assert.equal(c.pendingNativeMenuOpen.session, h.session);
  assert.equal(h.events.filter(e => e.type === 'pauseTimer').length, 0);
  h.process();
  assert.equal(c.nativeMenu.isOpen(), true);
  assert.equal(c.nativeMenu.snapshot().tab, 4);
  assert.equal(c.timerRun.running, false);
  assert.equal(c.timerRun.remainingMs, 60000 - c.gameTickMs);
  assert.equal(c.gameFrame, 1);
  assert.equal(c.pendingNativeMenuOpen, null);
  assert.equal(h.events.filter(e => e.type === 'pauseTimer').length, 1);
  assert.deepEqual(h.events.filter(e => e.type === 'supplied-render'), [{ type: 'supplied-render', frame: 1, menu: true }]);
  assert.equal(c.nativeMenu.confirm().effect, 'open-saves-fallback');
});

test('menu fixture rejects an omitted Process and never promotes pending admission to an open menu', () => {
  const h = createMenuReturnHost(host, modules);
  h.process = () => {};
  assert.throws(() => openMenuThroughProcess(h, 4), /Process consumes the queued input/);
  assert.equal(h.ctx.nativeMenu.isOpen(), false);
  assert.equal(h.ctx.timerRun.running, true);
});

test('queued menu refuses replaced timer ownership and out-of-scope effects fail closed', () => {
  const h = createMenuReturnHost(host, modules), c = h.ctx;
  assert.equal(c.openNativeMenu(4), true);
  c.timerRun = { ...c.timerRun };
  h.process();
  assert.equal(c.nativeMenu.isOpen(), false);
  assert.equal(c.pendingNativeMenuOpen, null);
  assert.equal(h.events.filter(e => e.type === 'pauseTimer').length, 0);
  assert.throws(() => c.processEffects([{ type: 'timer', minutes: 99, running: true }], 1), /controlled menu selection effects/);
});

test('Help replay executes outer Quit entry, topic/page input and every close path; title is a no-quit control', () => {
  for (const close of ['confirm', 'cancel', 'host-cancel']) for (const phase of ['ingame', 'nogame']) {
    const r = replayHelpReturn(host, modules, { topic: 3, page: 4, close, phase });
    assert.equal(r.equal, JSON.stringify(r.expected) === JSON.stringify(r.actual));
    assert.equal(r.before.topic, 3); assert.equal(r.before.page, 4);
    if (phase === 'nogame') { assert.equal(r.equal, true); assert.equal(r.next_confirm_effect, null); }
    else {
      assert.equal(r.actual.destination, 'quit'); assert.equal(r.expected.selection, 2);
      assert.deepEqual(r.next_confirm_effect, { type: 'quit-action', index: r.actual.selection });
    }
  }
});

test('Controlled retained/reset variants prove the help detector without requiring the game bug to persist', () => {
  const opening = /returnTo: \{ type: 'quit', sel: packIdOf\(c\) === 1 \? sec\.leaf\.selectedIndex : 0 \}/g;
  const lane = readRop1HostSources(ROOT).find((source) => source.name.endsWith('/menus-secondary.js'));
  assert.ok(lane, 'Pack-1 secondary lane present');
  assert.equal([...lane.text.matchAll(opening)].length, 1, 'one reviewed help-return owner');
  for (const sel of [0, 2]) {
    for (const close of ['confirm', 'cancel', 'host-cancel']) {
      const h = createMenuReturnHost(host, modules), c = h.ctx;
      assert.equal(openMenuThroughProcess(h, 4), true);
      assert.equal(c.nativeMenu.confirm().effect, 'open-saves-fallback');
      assert.equal(c.openSecondary('quit', { phase: 'ingame', returnTo: { type: 'overview' } }), true);
      assert.equal(c.openSecondary('help', { phase: 'ingame', returnTo: { type: 'quit', sel } }), true);
      assert.equal(c.secondary.kind, 'help');
      assert.equal(c.secondary.returnTo.sel, sel, 'help retains the quit selection at open time');
      if (close === 'host-cancel') c.secondaryCancel(); else c.secondaryKey(close);
      const actual = c.secondary ? { destination: c.secondary.kind, selection: c.secondary.leaf.selectedIndex }
        : { destination: c.screen === 'title' ? 'title-main' : 'overview', selection: null };
      const expected = nativeHelpClose('ingame', 2, close === 'confirm' ? 53 : -16);
      assert.equal(actual.destination, expected.destination);
      assert.equal(actual.selection, sel);
      assert.equal(actual.selection === expected.selection, sel === 2,
        'the detector distinguishes a reset selection from the native retained one');
    }
  }
});

test('Approved ROP1-B96 (S16-03): warm title options keep the live clip and its position', () => {
  for (const close of ['confirm', 'cancel', 'host-cancel']) {
    const r = replayTitleOptions(host, modules, { volume: 5, bgmOff: 0, warm: true, muted: false, close });
    // Native OptionMenu_OnMsgOpen 0x5a930 frees the clip (res_freeBGMSound
    // 0x5c62c); the approved Pack-1 port keeps the live player instead, and
    // the audit's expected rule now records that kept clip.
    assert.equal(r.equal, true);
    assert.equal(r.expected.releasedAtEntry, false);
    assert.equal(r.actual.releasedAtEntry, false);
    assert.equal(r.actual.noPlayerCreatedOnEntry, true);
    assert.equal(r.actual.newPlayersOnClose, 0);
    assert.equal(r.before.length, 1); assert.equal(r.before[0].time, 37);
    assert.deepEqual(r.entry, r.before); assert.deepEqual(r.during, r.before);
    assert.equal(r.after.length, 1); assert.equal(r.after[0].time, 37);
    assert.equal(r.after[0].pauses, 0);
    assert.equal(r.storage_writes, 1);
  }
});

test('Approved ROP1-B96 (S16-03): the reviewed guard is the only path to the native options free', () => {
  const guard = 'if (!keep) c?.api?.stopBgmPlayback?.({ nativeFree: true });';
  const lane = readRop1HostSources(ROOT).find((source) => source.name.endsWith('/menus-secondary.js'));
  assert.ok(lane, 'Pack-1 secondary lane present');
  assert.equal(lane.text.split(guard).length, 2);
  const r = replayTitleOptions(host, modules, { volume: 5, bgmOff: 0, warm: true, muted: false });
  assert.equal(r.equal, true); assert.equal(r.actual.releasedAtEntry, false);
  assert.equal(r.actual.newPlayersOnClose, 0); assert.equal(r.after[0].time, 37);
});

test('Muted/off controls do not play; ROP1-B10 failed storage keeps the approved live clip', () => {
  const muted = replayTitleOptions(host, modules, { volume: 0, bgmOff: 0, warm: true, muted: true });
  assert.equal(muted.equal, true); assert.equal(muted.actual.newPlayersOnClose, 0);
  // Approved ROP1-B96 (S16-03) also keeps a warm live clip when the persisted
  // BGM row is off but the player still exists; no new playback is created.
  const off = replayTitleOptions(host, modules, { volume: 0, bgmOff: 1, warm: true, muted: false });
  assert.equal(off.equal, true); assert.equal(off.actual.releasedAtEntry, false);
  assert.equal(off.actual.newPlayersOnClose, 0); assert.equal(off.before[0].time, 37);
  const both = replayTitleOptions(host, modules, { volume: 0, bgmOff: 1, warm: true, muted: true });
  assert.equal(both.equal, true); assert.equal(both.actual.newPlayersOnClose, 0);
  for (const close of ['confirm', 'cancel', 'host-cancel']) {
    const r = replayTitleOptions(host, modules, { volume: 4, bgmOff: 0, warm: true, muted: false, failStorage: true, close });
    // OptionMenu_KeyPressed 0x5b31c..0x5b348 ignores the write result and
    // returns through MenuFrame. ROP1-B10 adds one truthful notice afterwards,
    // and the approved improvement keeps the already-playing clip.
    assert.deepEqual(r.actual, { releasedAtEntry: false, noPlayerCreatedOnEntry: true,
      noGestureRestartInside: false, activeKind: null, newPlayersOnClose: 0, freshStartAtZero: true });
    assert.equal(r.storage_writes, 0);
    assert.equal(r.after.length, 1);
    assert.equal(r.after[0].time, 37);
    assert.deepEqual(r.notices.filter(e => e.type === 'notice'), [{ type: 'notice', text: '설정을 저장하지 못했습니다' }]);
  }
});

test('Busy snapshots fail outer entry and unconfirmed choice opens only reference tabs, not Quit', async () => {
  for (const extra of [{ wait: 'dialogue' }, { wait: 'delay' }, { error: { message: 'controlled' } }, { queue: [{ id: 0 }] }]) {
    const r = await probeQuitSaveGate(host, modules, { ...idle, ...extra });
    assert.equal(r.opened, false); assert.equal(r.saveEntry, 'not-reached');
  }
  const r = await probeQuitSaveGate(host, modules, { ...idle, wait: 'select', select: { id: 'controlled-select', confirmed: false } });
  assert.equal(r.opened, true); assert.equal(r.choiceRef, true); assert.equal(r.quitOpened, false);
  assert.notEqual(r.outerEffect, 'open-saves-fallback'); assert.equal(r.saveEntry, 'not-reached');
});

test('Injected idle+pending flags reach refusal; plain idle passes only the pre-write boundary', async () => {
  const normal = await probeQuitSaveGate(host, modules, idle);
  assert.equal(normal.quitOpened, true); assert.equal(normal.saveEntry, 'passed-eligibility-boundary');
  for (const extra of [{ pendingMapId: 4 }, { pendingRequest: { type: 'controlled' } }, { pendingMapId: 4, pendingRequest: { type: 'controlled' } }]) {
    const r = await probeQuitSaveGate(host, modules, { ...idle, ...extra });
    assert.equal(r.quitOpened, true); assert.equal(r.saveEntry, 'refused-before-saving');
    assert.equal(r.saveEligibility.ok, false); assert.ok(r.notices.some(e => e.type === 'notice'));
  }
});

test('Counted real replay remains INCOMPLETE without source seals and never promotes synthetic gates to reachability', nativeFixture, async () => {
  const r = await runMenuReturnAudit(ROOT, { measureSource: false });
  assert.equal(r.status, 'INCOMPLETE'); assert.equal(r.full_pack_parity, 'NOT_PROVEN'); assert.equal(r.tools_unchanged, true);
  assert.equal(r.summary.help_cases, r.help_web_page_counts.reduce((a, b) => a + b, 0) * 6);
  assert.equal(r.summary.help_mismatches, r.help.filter(x => !x.equal).length);
  assert.equal(r.summary.options_cases, 147); assert.equal(r.summary.options_mismatches, r.options.filter(x => !x.equal).length);
  assert.equal(r.summary.gate_cases, 64);
  assert.equal(r.summary.gate_menu_refused + r.summary.gate_reference_without_quit
    + r.summary.gate_quit_save_refused + r.summary.gate_save_boundary_passed, r.summary.gate_cases);
  assert.equal(new Set(r.save_entry_gates.map(x => JSON.stringify(x.input))).size, 64);
  for (const row of [...r.help, ...r.options]) assert.equal(row.equal, JSON.stringify(row.expected) === JSON.stringify(row.actual));
  assert.ok(r.not_checked.some(s => s.includes('counterfactual snapshots')));
  assert.ok(r.not_checked.some(s => s.includes('not certified reachable')));
  await assert.rejects(() => runMenuReturnAudit(ROOT, { measureSource: false }), /fresh process/);
});

test('CLI rejects malformed flags before auditing and never overwrites prior evidence', () => {
  for (const args of [['--pack', '1'], ['--root'], ['--root', ROOT, '--root', ROOT], ['--output', '--root']]) {
    const r = spawnSync(process.execPath, [TOOL, ...args], { encoding: 'utf8', windowsHide: true });
    assert.equal(r.status, 2); assert.match(r.stderr, /usage:/);
  }
  const dir = mkdtempSync(join(tmpdir(), 'rop1-menu-return-audit-'));
  try {
    const file = join(dir, 'evidence.json'); writeFileSync(file, 'preserved');
    const r = spawnSync(process.execPath, [TOOL, '--root', join(dir, 'missing'), '--output', file], { encoding: 'utf8', windowsHide: true });
    assert.equal(r.status, 2); assert.match(r.stderr, /EEXIST/); assert.equal(readFileSync(file, 'utf8'), 'preserved');
  } finally {
    assert.ok(resolve(dir).startsWith(resolve(tmpdir()) + sep)); assert.match(dir.split(sep).at(-1), /^rop1-menu-return-audit-/);
    rmSync(dir, { recursive: true, force: true });
  }
});
});

// --- tests/rop-audit-fast-rop1-mini-art.test.js ---
await __suiteDescribe("rop-audit-fast-rop1-mini-art", async () => {
  const HOST_NAMES = __imp_3_HOST_NAMES;
const root = resolve(__TESTS_DIR, '..'), apk = readFileSync(resolve(root, 'roomofprey1_64bit_v6.apk'));
const guest = readPack1ApkMember(apk, 'assets/guest/libroomofprey1.arm32'), vfs = readPack1ApkMember(apk, 'assets/data.vfs.mp3');
let result, modules, b143Modules, art, contract, host;
before(async () => {
  // Approved ROP1-B143 (S20-02): production minigames/view.js keeps PNG tRNS
  // alpha on Pack-1 art while B143 is enabled (the patched default this
  // replay runs under; strict-original strips before decode instead).
  // The unretarged audit now runs against the real modular lanes and must
  // stay explicitly incomplete, with every observed
  // picture/alpha/background sample matching.
  const unretarged = await runMiniArtAudit(root, { measureSource: false });
  assert.equal(unretarged.status, 'INCOMPLETE'); assert.equal(unretarged.full_pack_parity, 'NOT_PROVEN');
  assert.equal(unretarged.summary.picture_differences, 0);
  assert.equal(unretarged.summary.alpha_differences, 0);
  assert.equal(unretarged.summary.background_differences, 0);
  modules = await loadMiniExitModules(root);
  b143Modules = {
    ...modules,
    assets: {
      ...modules.assets,
      stripPngTrns: (bytes, opts) => modules.assets.stripPngTrns(bytes, { keepTrns: true, ...opts }),
      applyPngColorkey: (pixels, opts) => modules.assets.applyPngColorkey(pixels, { preserveAlpha: true, ...opts }),
    },
  };
  art = loadMiniArtCorpus(root, vfs, b143Modules);
  const wallBase = art.groups.get('i/_IMG_M_0_01')[2];
  const apkTransparent = wallBase.rgba.reduce((n, v, i) => n + (i % 4 === 3 && v === 0 ? 1 : 0), 0);
  const env = createSoftwareCanvas(root);
  let canvasRuntime;
  try {
    canvasRuntime = env.runtime;
    const kept = modules.assets.stripPngTrns(wallBase.bytes, { keepTrns: true }).bytes;
    const bmp = await globalThis.createImageBitmap(new Blob([kept], { type: 'image/png' }));
    const canvas = env.createCanvas(bmp.width, bmp.height);
    const ctx = canvas.getContext('2d');
    ctx.drawImage(bmp, 0, 0);
    const frame = ctx.getImageData(0, 0, bmp.width, bmp.height);
    modules.assets.applyPngColorkey(frame.data, { preserveAlpha: true });
    wallBase.rgba = Uint8ClampedArray.from(frame.data);
  } finally {
    env.restore();
  }
  const b143Transparent = wallBase.rgba.reduce((n, v, i) => n + (i % 4 === 3 && v === 0 ? 1 : 0), 0);
  assert.equal(b143Transparent - apkTransparent, 12732, 'i/_IMG_M_0_01[2] gains 12,732 tRNS-transparent pixels under ROP1-B143');
  contract = readMiniArtContract(guest);
  host = extractHostFunctions(readRop1HostSources(root), HOST_NAMES);
  const replay = await replayMiniArt(root, host, b143Modules, art, contract);
  result = {
    ...replay,
    summary: {
      picture_samples: replay.rows.length,
      picture_differences: replay.rows.filter(r => !r.equal).length,
      alpha_samples: replay.alpha.length,
      alpha_differences: replay.alpha.filter(a => !a.equal).length,
    },
    software_canvas_runtime: canvasRuntime,
  };
});
test('native draw order and current-map background are pinned before inspecting web packets', () => {
  assert.deepEqual(contract.lock_x, [40, 56, 72]); assert.deepEqual(contract.puzzle_x, [21, 47, 73]);
  assert.deepEqual(contract.wall_order, [1, 0, 2, 3, 5, 4]); assert.deepEqual(contract.steam_alpha, [40, 110, 180]);
  const changed = Buffer.from(guest); changed[0] ^= 1; assert.throws(() => readMiniArtContract(changed));
});
test('original77 image occurrences and all9 sprite records are independently consumed', () => {
  assert.equal(art.checks.length, 77); assert.equal(art.spriteChecks.length, 9);
  assert.deepEqual(art.spriteChecks.at(-1).frame_counts, [1, 5]);
  assert.equal(art.spriteChecks.filter(s => s.collision).length, 1);
});
test('sprite parser handles signed offsets and rejects truncated/trailing records', () => {
  const b = Buffer.from([0, 1, 1, 1, 0, 3, 255, 128, 0, 0, 0]);
  const p = parseMiniSprite(b); assert.deepEqual(p, [[[[{ flags: 0, image: 3, x: -1, y: -128 }], [], [], []]]]);
  assert.throws(() => parseMiniSprite(b.subarray(0, -1))); assert.throws(() => parseMiniSprite(Buffer.concat([b, Buffer.from([0])])));
  assert.throws(() => parseMiniSprite(Buffer.from([255])));
});
test('native sprite frame normalization is reset-to-zero, not modulo', () => {
  const s = art.nativeSprites.get('s/_SPR_M_1_06');
  assert.equal(nativeSpriteParts(s, 1, 6, 1).frame, 0); assert.equal(nativeSpriteParts(s, 1, -1, 1).frame, 0);
  assert.equal(nativeSpriteParts(s, 1, 4, 1).frame, 4); assert.throws(() => nativeSpriteParts(s, 2, 0, 1));
  assert.throws(() => nativeSpriteParts(s, 0, 0, 0));
});
test('all recorded non-slate picture packets match conditional native geometry and original art', () => {
  assert.equal(result.summary.picture_samples, 745); assert.equal(result.summary.picture_differences, 0);
  assert.deepEqual([...new Set(result.rows.map(r => r.id))].sort(), [0, 1, 2, 4, 5, 6]);
  assert.equal(result.rows.filter(r => r.id === 0).length, 37);
  assert.equal(result.rows.filter(r => r.id === 2).length, 24);
});
test('actual steam get/put output and original RGBA provenance agree with independent packed565 arithmetic', () => {
  assert.ok(result.summary.alpha_samples > 0); assert.equal(result.summary.alpha_differences, 0);
  assert.deepEqual([...new Set(result.alpha.map(a => a.alpha_byte))].sort((a, b) => a - b), [40, 110, 180]);
  const originals = new Set(art.checks.filter(a => /^i\/_IMG_M_1_0[0-5]$/.test(a.name)).map(a => a.served_sha256));
  for (const sample of result.alpha) {
    assert.ok(originals.has(sample.source)); assert.match(sample.source_rgba_sha256, /^[a-f0-9]{64}$/);
    assert.match(sample.original_rgba_key, /^\d+:\d+:[a-f0-9]{64}$/);
    assert.deepEqual(sample.calls.map(c => c.kind), ['get', 'put']);
    assert.equal(sample.actual_sha256, sample.expected_sha256); assert.equal(sample.equal, true);
  }
  assert.equal(result.software_canvas_runtime.version, '1.0.9');
  assert.ok(Object.keys(result.software_canvas_runtime.files).some(f => f.endsWith('.node')));
});
test('steam observation fails closed on unknown RGBA, alpha bytes, skipped writes and clipping, and detects wrong blending', () => {
  const env = createMiniArtEnvironment(root, art, modules);
  try {
    const canvas = env.dom.document.createElement('canvas'); canvas.width = 240; canvas.height = 400;
    const ctx = canvas.getContext('2d'), asset = art.groups.get('i/_IMG_M_1_00')[0];
    const source = { w: asset.width, h: asset.height, data: Uint8ClampedArray.from(asset.rgba) };
    ctx.fillStyle = '#89abcd'; ctx.fillRect(0, 0, 240, 400);
    env.observeSteam(paintSteamImageAlpha, ctx, source, 5, 6, 110);
    assert.equal(env.alphaSamples.at(-1).equal, true);
    env.observeSteam((context, image, x, y) => paintSteamImageAlpha(context, image, x, y, 180), ctx, source, 5, 6, 110);
    assert.equal(env.alphaSamples.at(-1).equal, false, 'Wrong /alpha arithmetic must be observed from actual pixels');
    const unknown = { ...source, data: Uint8ClampedArray.from(source.data) };
    const opaque = unknown.data.findIndex((v, i) => i % 4 === 3 && v !== 0); assert.ok(opaque >= 3); unknown.data[opaque - 3] ^= 8;
    assert.throws(() => env.observeSteam(paintSteamImageAlpha, ctx, unknown, 5, 6, 110), /Unprovided steam pixels/);
    assert.throws(() => env.observeSteam(paintSteamImageAlpha, ctx, source, 5, 6, 111), /Unreviewed steam alpha byte/);
    assert.throws(() => env.observeSteam(() => {}, ctx, source, 5, 6, 110), /read and write/);
    assert.throws(() => env.observeSteam(paintSteamImageAlpha, ctx, source, -1, 6, 110), /clipped steam/);
    assert.equal(env.errors.length, 4, 'Errors must remain visible even if a production best-effort painter catches them');
    assert.equal(env.alphaSamples.length, 2);
  } finally { env.restore(); }
});
test('steam cadence oracle rejects advancing sync paints and missing hold-start counter reset', async () => {
  const source = readFileSync(resolve(root, 'src/packs/rop1/presentation/minigames/view.js'), 'utf8');
  for (const [before, after] of [
    ['if (advance) st.visual = steamVisualAdvanceAfterPaint', 'st.visual = steamVisualAdvanceAfterPaint'],
    ['st.visual = { ...st.visual, renderCount: 0 };\n        st.pressRevision = ctl._nativeDryerPressRevision;', 'st.pressRevision = ctl._nativeDryerPressRevision; /* negative control: omit native hold-start counter reset */'],
  ]) {
    assert.equal(source.split(before).length, 2, 'Single scoped in-memory negative mutation');
    const altered = { ...b143Modules, miniView: await observedMiniArtView(root, source.replace(before, after)) };
    const replay = await replayMiniArt(root, host, altered, art, contract);
    assert.ok(replay.rows.some(r => r.id === 1 && !r.equal));
    assert.ok(replay.rows.filter(r => r.id !== 1).every(r => r.equal));
    assert.ok(replay.alpha.every(a => a.equal), 'Cadence-only mutation must not become an alpha false positive');
  }
  assert.equal(readFileSync(resolve(root, 'src/packs/rop1/presentation/minigames/view.js'), 'utf8'), source, 'No production files changed');
});
test('steam cadence oracle rejects wrong production advance metadata independently of draw packets', async () => {
  let controller = readFileSync(resolve(root, 'src/packs/rop1/presentation/minigames/controller.js'), 'utf8');
  assert.equal(controller.split('this._paint(true) === true').length, 2);
  controller = controller.replace('this._paint(true) === true', 'this._paint(session.id !== 1) === true');
  controller = controller.replace(/from (['"])(\.[^'"]+)\1/g, (_, q, file) => `from ${JSON.stringify(pathToFileURL(resolve(root, 'src/packs/rop1/presentation/minigames', file)).href)}`);
  const controllerUrl = `data:text/javascript;base64,${Buffer.from(controller).toString('base64')}`;
  const source = readFileSync(resolve(root, 'src/packs/rop1/presentation/minigames/view.js'), 'utf8').replace("'./controller.js'", JSON.stringify(controllerUrl));
  const altered = { ...b143Modules, miniView: await observedMiniArtView(root, source) };
  await assert.rejects(replayMiniArt(root, host, altered, art, contract), /Paint advance metadata differs from scheduled callback boundary/);
});
test('stripped PNG is keyed by the real loader and bad writeback pixels are never replaced by oracle pixels', async () => {
  const env = createMiniArtEnvironment(root, art, modules);
  try {
    const asset = [...art.urls.values()].find(a => a.name === 'i/_IMG_M_1_00' && a.format === 'png' && a.rgba.some((v, i) => i % 4 === 3 && v === 0));
    assert.ok(asset);
    const raw = modules.assets.stripPngTrns(asset.bytes).bytes;
    const bitmap = await globalThis.createImageBitmap(new Blob([raw], { type: 'image/png' }));
    const canvas = env.dom.document.createElement('canvas'); canvas.width = asset.width; canvas.height = asset.height;
    const ctx = canvas.getContext('2d'); ctx.drawImage(bitmap, 0, 0);
    const unkeyed = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const key = asset.rgba.findIndex((v, i) => i % 4 === 3 && v === 0); assert.ok(key >= 3);
    assert.equal(unkeyed.data[key], 255, 'Native color key must not be applied by audit bitmap input');
    assert.throws(() => ctx.putImageData(unkeyed, 0, 0), /writeback differs/);
    modules.assets.applyPngColorkey(unkeyed.data); ctx.putImageData(unkeyed, 0, 0);
    assert.equal(ctx.getImageData(0, 0, canvas.width, canvas.height).data[key], 0);
    const pixel = unkeyed.data.findIndex((v, i) => i % 4 === 3 && v === 255) - 3; assert.ok(pixel >= 0);
    unkeyed.data[pixel] ^= 128;
    assert.throws(() => ctx.putImageData(unkeyed, 0, 0), /writeback differs/);
    assert.equal(ctx.getImageData(0, 0, canvas.width, canvas.height).data[pixel], unkeyed.data[pixel], 'Observe the changed raster even when provenance verification fails');
    assert.equal(env.errors.length, 2);
  } finally { env.restore(); }
});
test('failed mini corpus preparation leaves all global descriptors unchanged', () => {
  const names = ['document', 'window', 'Image', 'fetch', 'createImageBitmap'];
  const before = names.map(name => Object.getOwnPropertyDescriptor(globalThis, name));
  const broken = { ...modules, assets: { ...modules.assets, stripPngTrns() { throw new Error('negative corpus preparation'); } } };
  assert.throws(() => createMiniArtEnvironment(root, art, broken), /negative corpus preparation/);
  assert.deepEqual(names.map(name => Object.getOwnPropertyDescriptor(globalThis, name)), before);
});
test('popup font and raw pixel writeback observations cannot pollute mini picture packets', () => {
  const base = art.groups.get('i/_IMG_M_1_06')[1], steam = art.groups.get('i/_IMG_M_1_00')[0];
  const clean = [
    { kind: 'draw', name: base.name, source: base.source, x: 60, y: 127, w: 120, h: 146, alpha: 1, miniState: { heat: [500, 0, 0, 0, 0, 0] }, advance: true },
    { kind: 'draw-alpha-565', name: steam.name, source: steam.source, x: 61, y: 111, w: steam.width, h: steam.height, alpha_byte: 40 },
  ];
  const noise = [
    { kind: 'raster-writeback', x: 5, y: 6, w: 12, h: 13 },
    { kind: 'draw', name: 'bitmap-popup-font', source: 'glyph', x: 60, y: 127, w: 120, h: 146 },
    { kind: 'draw', name: 'composed-cache', source: null, x: 0, y: 0, w: 240, h: 400 },
  ];
  assert.deepEqual(pictureFrames({ auditOps: [clean[0], ...noise, clean[1], ...noise] }, 1, art), pictureFrames({ auditOps: clean }, 1, art));
});
test('all lock backgrounds select their original maps, including map25 IDs5/6', () => {
  assert.deepEqual(result.backgrounds.filter(r => !r.equal).map(r => r.id), []);
  for (const r of result.backgrounds) {
    assert.equal(r.source_strip.differing_source_pixels > 0, !r.equal);
    if (r.id === 5 || r.id === 6) { assert.equal(r.expected_map, 25); assert.equal(r.actual_name, 'mt/_IMG_M_25'); }
  }
});
test('background strip comparison excludes the full mini/popup picture rather than counting hidden pixels', () => {
  const a = art.groups.get('mt/_IMG_M_25')[0], b = art.groups.get('mt/_IMG_M_22')[0];
  assert.equal(compareBackgroundStrip(a, a).differing_source_pixels, 0);
  const r = compareBackgroundStrip(a, b); assert.ok(r.example.x <= 58); assert.ok(r.example.y >= 140 && r.example.y <= 260);
});
test('every eligible repeat draws pre-repeat digits and ID6 long-press repeats per Approved ROP1-B48', () => {
  assert.equal(result.order.length, 18); const all = result.order.flatMap(r => r.samples), repeats = all.filter(r => r.repeat);
  assert.equal(all.length, 936); assert.equal(repeats.length, 144);
  assert.ok(repeats.every(s => s.equal_to_pre_repeat && !s.equal_to_post_repeat));
  // Native Render consumes a queued lock touch BEFORE drawing (731b6076): that frame shows the post-touch digits, so it is
  // not a pre-repeat picture. Every other non-repeat frame must match both states.
  const touches = all.filter(r => r.touch);
  assert.equal(touches.length, 18); assert.ok(touches.every(s => !s.repeat && s.equal_to_post_repeat && !s.equal_to_pre_repeat));
  assert.ok(all.filter(r => !r.repeat && !r.touch).every(s => s.equal_to_pre_repeat && s.equal_to_post_repeat));
  assert.ok(result.order.filter(r => r.id === 6).every(r => r.samples.some(s => s.repeat)));
});
test('moving only the corrected repeat block before drawing reproduces phase differences', async () => {
  const altered = { ...b143Modules, miniView: await preDrawRepeatControl(root) };
  const r = await replayMiniArt(root, host, altered, art, contract), all = r.order.flatMap(r => r.samples);
  const repeats = all.filter(s => s.repeat);
  assert.equal(repeats.length, 144); assert.ok(repeats.every(s => !s.equal_to_pre_repeat && s.equal_to_post_repeat));
  assert.ok(all.filter(s => !s.repeat && !s.touch).every(s => s.equal_to_pre_repeat));
  assert.deepEqual(r.backgrounds.filter(b => !b.equal).map(b => b.id), [], 'Repeat control must preserve corrected background selection');
});
test('oracle rejects unprovided parts and observes source/position mutations', () => {
  const p = nativeMiniPicture(4, { digits: [1, 2, 3], selectedDigit: 2 }, art, contract).packets;
  assert.equal(p[1].x, 100); assert.equal(p[2].x, 116); assert.equal(p[3].x, 132);
  const changed = { ...contract, lock_x: [41, 56, 72] };
  assert.notDeepEqual(nativeMiniPicture(4, { digits: [1, 2, 3], selectedDigit: 2 }, art, changed).packets, p);
  assert.throws(() => nativeMiniPicture(4, { digits: [100, 0, 0], selectedDigit: 0 }, art, contract));
});
test('Approved ROP1-B143 (S20-02): strict-original loader matches APK corpus and same-root ESM reuse is refused', async () => {
  // Real strict-original path, no source mutation: production view now
  // strips tRNS before decode whenever ROP1-B143 is disabled, so the
  // unmodified loader under a strict-original active policy must
  // reproduce the native stripped corpus (replayMiniArt wraps the real
  // view with its observer). The guards keep the negative-control
  // sensitivity of the retired mutated-source control: the harness
  // retry would otherwise mask a kept-tRNS blob at decode time, so pin
  // the single policy-conditional strip call at the production site.
  const source = readFileSync(resolve(root, 'src/packs/rop1/presentation/minigames/view.js'), 'utf8');
  assert.equal(source.split('stripPngTrns(raw, { keepTrns })').length, 2, 'Single policy-conditional tRNS strip in the production loader');
  assert.equal(source.split('applyPngColorkey(fr.data, { preserveAlpha: true })').length, 2);
  const apkArt = loadMiniArtCorpus(root, vfs, modules);
  const previousPolicy = getActivePatchPolicy();
  setActivePatchPolicy(createPatchPolicy({ mode: 'strict-original' }));
  let apkReplay;
  try {
    apkReplay = await replayMiniArt(root, host, { ...modules }, apkArt, contract);
  } finally {
    setActivePatchPolicy(previousPolicy);
  }
  assert.equal(apkReplay.rows.length, 745);
  assert.equal(apkReplay.rows.filter(r => !r.equal).length, 0);
  assert.equal(apkReplay.alpha.filter(a => !a.equal).length, 0);
  await assert.rejects(runMiniArtAudit(root, { measureSource: false }), /fresh process/);
});
test('CLI rejects duplicate/unknown/missing options and existing output', () => {
  const tool = resolve(root, 'tools/rop-audit/rop1-mini-art-fast-audit.mjs');
  for (const args of [['--output', tool], ['--root'], ['--root', '.', '--root', '.'], ['--bad', 'x']]) {
    const r = spawnSync(process.execPath, [tool, ...args], { encoding: 'utf8', windowsHide: true }); assert.equal(r.status, 2);
  }
});
});

// --- tests/rop-audit-fast-rop1-mini-exit.test.js ---
await __suiteDescribe("rop-audit-fast-rop1-mini-exit", async () => {
  const HOST_NAMES = __imp_3_HOST_NAMES;
const root=resolve(__TESTS_DIR,'..'),tool=resolve(root,'tools/rop-audit/rop1-mini-exit-fast-audit.mjs');
const result=await runMiniExitAudit(root,{measureSource:false});
const native=result.native;
const normal=result.regular.filter(r=>r.outcome!=='timeout');

test('unsealed run cannot certify a pack or silently promote partial evidence',()=>{
  assert.equal(result.status,'INCOMPLETE');assert.equal(result.full_pack_parity,'NOT_PROVEN');
  assert.equal(result.source_before,null);assert.equal(result.source_after,null);assert.equal(result.tools_unchanged,true);
  // Approved ROP1-B330 (S13-04, IDs 0/1/2 gas clock): 6 success boundaries
  // (IDs 0/1/2, popup 2, remaining 0/-1) stand as wins against the native
  // timeout contract; all other boundaries still match.
  assert.deepEqual(result.summary,{writer_rows:56,writer_differences:0,regular_rows:29,regular_differences:0,
    result_boundary_rows:30,result_boundary_differences:6,instruction_boundary_rows:14,instruction_boundary_differences:0});
  assert.deepEqual(result.causes,['P1-MINI-EXPIRED-RESULT-DROPS-TIMEOUT']);
});
test('same-root ESM cache reuse is refused',async()=>{
  await assert.rejects(runMiniExitAudit(root),/fresh process.*ESM/);
});
test('original ELF, success table, current-map and loader pointers are pinned',()=>{
  const bytes=readFileSync(resolve(root,'.analysis/rop4/native/libroomofprey1.arm32'));
  assert.deepEqual(readMiniExitContract(bytes).success_flags,[104,105,106,107,108,109,109]);
  assert.deepEqual(native.got,{mini_id:0x8f628,current_map:0x8bdad,map_to_load:0x8bd8d});
  assert.equal(native.reviewed.length,10);bytes[500]^=1;
  assert.throws(()=>readMiniExitContract(bytes),/Unreviewed native binary/);
});
test('71 raw records bind every original opcode19 and all seven mini IDs',()=>{
  assert.equal(result.census.maps,71);
  assert.equal(result.census.raw_map_digest,'e007531c225ffb34f6e4a40d8c1dbfd118a0e10d21b0b52d99f7873cc4512419');
  assert.deepEqual(result.census.mini_sites,ENTRY.map(e=>({map:e.map,chunk:e.chunk,offset:e.offset,opcode:19,operands:[e.id]})));
  assert.equal(result.census.timer_sites.length,4);assert.deepEqual(result.census.supplied_gas_source,GAS_SOURCE);
  assert.ok(result.census.timer_sites.some(s=>JSON.stringify(s)===JSON.stringify(GAS_SOURCE)));
});
test('actual host bodies include all input-exit-timer-VM seams and fail if missing',()=>{
  const source=readRop1HostSources(root);
  assert.equal(Object.keys(result.host_function_lf_sha256).length,HOST_NAMES.length);
  const removed=replaceHostText(replaceHostText(source,'function onMiniExit(', 'function removedMiniExit('),
    'onMiniExit: (result,','removedMiniExit: (result,');
  assert.throws(()=>extractHostFunctions(removed,HOST_NAMES),/Missing host function/);
});
test('normal entry uses unmodified C0 and original item-use/inspect conditions',()=>{
  for(const e of ENTRY){const r=normal.find(r=>r.id===e.id);
    assert.equal(r.entry.map,e.map);assert.equal(r.entry.event,e.event);assert.equal(r.entry.item,e.item);
    assert.deepEqual(r.entry.flags,e.flags);assert.ok(r.entry.entry.length>0);assert.ok(r.entry.trigger.length>0);
    assert.match(r.entry.scope,/not a fresh-game physical route/);
    assert.equal(r.entry.tail_checkpoint,'yieldTo-op19-before-loader-retirement');
    // The real entry now stops before reservation, not after loader init.
    // Its exhausted queue descriptor remains until endEvent discards it;
    // no unexecuted original instruction may be hidden by that boundary.
    for(const tail of r.entry.original_tail)assert.equal(tail.pc,tail.length);
  }
});
test('actual mounted UI earns six successes, four failures and slate return with/without gas',()=>{
  assert.equal(normal.length,22);
  for(const armed of [false,true]){
    assert.deepEqual(normal.filter(r=>r.armed===armed&&r.outcome==='success').map(r=>r.id),[0,1,2,4,5,6]);
    assert.deepEqual(normal.filter(r=>r.armed===armed&&r.outcome==='failure').map(r=>r.id),[2,4,5,6]);
    assert.deepEqual(normal.filter(r=>r.armed===armed&&r.outcome==='return').map(r=>r.id),[3]);
  }
});
test('UI input plan cannot inject board, counters, heat, digits, popups or outcomes',()=>{
  const source=readFileSync(tool,'utf8'),ast=parse(source,{ecmaVersion:'latest',sourceType:'module'});
  const fn=ast.body.map(n=>n.declaration??n).find(n=>n.type==='FunctionDeclaration'&&n.id.name==='prepareOutcome');assert.ok(fn);
  const walk=n=>{if(!n||typeof n!=='object')return;
    if(n.type==='AssignmentExpression'&&n.left.type==='MemberExpression')assert.ok(!['popup','result','board','heat','digits','counters'].includes(n.left.property.name));
    if(n.type==='CallExpression'&&n.callee.type==='MemberExpression')assert.ok(!['dispatch','onSetDigits','finish'].includes(n.callee.property.name));
    for(const v of Object.values(n))if(Array.isArray(v))v.forEach(walk);else if(v&&typeof v==='object')walk(v);
  };walk(fn);
});
test('steam wins through continuous real controller heat frames, not a stages fixture',()=>{
  const c=result.calibration.find(r=>r.id===1);assert.equal(c.prefix_ms,13500);assert.equal(c.final_ms,100);
  for(const r of normal.filter(r=>r.id===1)){assert.equal(r.result.outcome,'success');assert.equal(r.result.successFlag,105);}
});
test('native exit writer matches all 7 IDs x 4 supplied outcomes x 2 prior-bit states',()=>{
  assert.equal(result.writer.length,56);
  for(const r of result.writer){assert.equal(r.equal,true);assert.deepEqual(r.actual,r.expected);assert.ok(r.actual.includes(238));
    assert.ok(!r.actual.includes(237));assert.equal(r.origin_reload,r.outcome==='timeout'?null:ENTRY[r.id].map);
    if(r.prior&&['failure','return','timeout'].includes(r.outcome))assert.ok(r.actual.includes(native.success_flags[r.id]));
    assert.equal(r.ack_origin_entries,0);
    assert.equal(r.ack_wait,r.outcome==='timeout'?'gameover':'loader');
    assert.deepEqual(r.ack_pending_loader,r.outcome==='timeout'?null:
      {kind:7,reason:'minigame-exit',originMapId:ENTRY[r.id].map,targetMapId:ENTRY[r.id].map});
  }
});
test('all normal ACKs retain one complete surface and reserve loader7 before any origin C0 or room paint',()=>{
  for(const r of normal){const ack=r.ack_boundary;
    assert.equal(ack.wait,'loader');assert.equal(ack.origin_entries,0);assert.equal(ack.remaining_callbacks,0);
    assert.deepEqual(ack.pending_loader,{kind:7,reason:'minigame-exit',originMapId:ENTRY[r.id].map,targetMapId:ENTRY[r.id].map});
    assert.deepEqual(ack.surface_copies,[{width:240,height:400,bytes:240*400*4}]);
    assert.deepEqual(ack.surface_events,['invalidate-room-render','copy-mini-surface','restore-room-surface']);
    assert.equal(ack.room_render_requests,0);assert.deepEqual(r.flags_at_ack,r.expected_flags_before_reentry);
    const nativeKeyRender=[0,2,3,4,5,6].includes(r.id);
    assert.equal(ack.native_key_render,nativeKeyRender);
    // Commits 526979403 and 81c392fbee route slate cancel clicks through ctl.routeKeyEvent('Escape') under nativeKeyRender,
    // so all nativeKeyRender minigames (including ID 3) emit a scheduled-render exit receipt.
    const scheduledRenderAck=[0,2,3,4,5,6].includes(r.id);
    assert.equal(ack.scheduled_render_ack,scheduledRenderAck);
    assert.equal(ack.exit_receipt.kind,'native-key-render-exit');
    assert.equal(ack.exit_receipt.boundary,scheduledRenderAck?'scheduled-render':'semantic-action');
    assert.equal(ack.exit_receipt.controller_bound,true);assert.equal(ack.exit_receipt.session_bound,true);
    assert.equal(ack.exit_receipt.canvas_bound,true);
    assert.equal(ack.main_frame,scheduledRenderAck?(ack.phase_before_ack>1000?0:ack.phase_before_ack+1):ack.phase_before_ack);
  }
});

test('native-enabled ID3 routes cancel click and keyboard through scheduled render',async()=>{
  const m=await loadMiniExitModules(root),host=extractHostFunctions(readRop1HostSources(root),HOST_NAMES);
  const env=createMiniExitDom(root);let h;
  try{
    for(const kind of ['keyboard','click']){
      h=createMiniExitHost(host,m,env,3);await new Promise(resolve=>setImmediate(resolve));
      assert.equal(h.mounted.controller.nativeKeyRender,true);h.confirm();
      const before=h.ctx.gameFrame;
      if(kind==='keyboard'){
        h.pressKey('Escape');assert.equal(h.exitDeliveries.length,0);assert.equal(h.ctx.gameFrame,before);
        assert.equal(h.ctx.mg.id,3);h.advanceFrame(0);h.releaseKey('Escape');
      }else{
        h.click('취소');assert.equal(h.exitDeliveries.length,0);assert.equal(h.ctx.gameFrame,before);
        assert.equal(h.ctx.mg.id,3);h.advanceFrame(0);
      }
      assert.equal(h.exitDeliveries.length,1);assert.equal(h.resolves.length,1);assert.equal(h.entries.length,0);
      assert.equal(h.session.wait,'loader');assert.equal(h.pending(),0);
      const d=h.exitDeliveries[0];assert.equal(d.result.outcome,'return');
      assert.equal(d.controller,h.mounted.controller);assert.equal(d.miniSession,h.mounted.session);
      assert.equal(d.mainFrame,before+1);
      assert.equal(h.ctx.gameFrame,d.mainFrame);
      assert.equal(d.receipt.kind,'native-key-render-exit');assert.equal(d.receipt.boundary,'scheduled-render');
      assert.equal(d.receipt.controller,d.controller);assert.equal(d.receipt.session,d.miniSession);
      assert.equal(d.receipt.canvas,d.canvas);
      assert.deepEqual(h.surfaceCopies,[{width:240,height:400,bytes:240*400*4}]);
      h.close();h=null;
    }
  }finally{h?.close();env.restore();}
});
test('Pack1 ID4/5/6 UI keys stay unchanged on press and release; existing Render consumes before release',()=>{
  const rows=normal.filter(r=>[4,5,6].includes(r.id));assert.equal(rows.length,12);
  for(const r of rows){const steps=r.ack_boundary.key_steps;
    assert.equal(steps.length,r.outcome==='success'?{4:38,5:48,6:32}[r.id]:6);
    for(let i=0;i<steps.length;i+=2){
      assert.equal(steps[i].type,'keydown');assert.equal(steps[i+1].type,'keyup');
      assert.equal(steps[i].key,steps[i+1].key);
      assert.deepEqual(steps[i].after,steps[i].before);assert.deepEqual(steps[i+1].after,steps[i+1].before);
    }
    assert.equal(steps[0].before.popup,0);assert.equal(steps[0].after.popup,0);
    assert.equal(steps[1].before.popup,-1,'instruction is dismissed by intervening scheduled Render');
    assert.equal(steps.at(-2).before.popup,r.outcome==='success'?2:3);
    assert.equal(steps.at(-1).before.resultTaken,true,'ACK is finalized by intervening Render before physical release');
    assert.equal(steps.at(-1).before.result.outcome,r.outcome);
  }
  for(const id of [4,5,6]){
    const calibration=result.calibration.find(r=>r.id===id&&r.outcome==='success');
    assert.equal(calibration.prefix_ms,{4:800,5:1050,6:650}[id]);assert.equal(calibration.final_ms,50);
  }
});
test('slate success is only an explicit lower-level API fixture, not a reachable minigame win',()=>{
  assert.ok(result.writer.filter(r=>r.id===3&&r.outcome==='success').every(r=>r.synthetic_completion&&r.actual.includes(107)));
  assert.ok(!normal.some(r=>r.id===3&&r.outcome==='success'));
  assert.ok(result.not_checked.some(x=>/unreachable slate success/.test(x)));
});
test('native writer retains arbitrary unrelated bits and rejects out-of-domain input',()=>{
  for(let id=0;id<7;id++)for(let bit=0;bit<256;bit++)for(const outcome of ['success','failure','return','timeout']){
    const before=[bit],actual=nativeExitFlags(before,id,outcome,native.success_flags);
    assert.ok(actual.includes(bit));assert.deepEqual(before,[bit]);
    if(outcome==='success')assert.ok(actual.includes(native.success_flags[id]));
    if(outcome==='timeout')assert.ok(actual.includes(110));
    if(outcome==='failure'||outcome==='return')assert.deepEqual(actual,[bit]);
  }
  for(const id of [-1,7,0.5,'1'])assert.throws(()=>nativeExitFlags([],id,'success',native.success_flags));
  assert.throws(()=>nativeExitFlags([],0,'invented',native.success_flags));
});
test('only the native success flag is written before original room C0 runs again',()=>{
  for(const r of normal){assert.equal(r.equal,true);assert.deepEqual(r.actual_flags_before_reentry,r.expected_flags_before_reentry);
    assert.equal(r.origin_reload,ENTRY[r.id].map);assert.equal(r.resolver_calls,1);assert.ok(r.return_trace.length>0);
  }
});
test('wall return includes original reward-driven map17-to-map19 transition',()=>{
  for(const r of normal.filter(r=>r.id===0)){
    assert.equal(r.origin_reload,17);assert.deepEqual(r.subsequent_map_entries,[19]);assert.equal(r.final_map,19);
    assert.ok(r.actual_flags_before_reentry.includes(104));assert.ok(!r.final_flags.includes(104));assert.ok(r.final_flags.includes(74));
  }
});
test('original success followups consume bits and deliver the actual item/progress rewards',()=>{
  for(const id of [1,2,4,5,6])for(const r of normal.filter(r=>r.id===id&&r.outcome==='success')){
    assert.equal(r.final_map,ENTRY[id].map);assert.ok(r.final_flags.includes({1:80,2:87,4:103,5:115,6:115}[id]));
    if(id===1)assert.ok(r.inventory.includes(35));
    if([1,2,4].includes(id))assert.ok(!r.final_flags.includes(native.success_flags[id]));
  }
});
test('result is consumed once and teardown cancels view scheduling and restores surface once',()=>{
  for(const r of normal){assert.equal(r.result_consumed,true);assert.equal(r.controller_destroyed,true);
    assert.equal(r.remaining_callbacks,0);assert.equal(r.surface_restored,1);assert.equal(r.resolver_calls,1);
  }
});
test('ordinary result dwell pauses positive gas and idle reentry resumes only an armed clock',()=>{
  for(const r of normal){assert.equal(r.final_timer.running,r.armed);
    assert.equal(r.final_timer.remainingMs>0,r.armed);assert.equal(r.final_timer.minutes,r.armed?5:0);
    assert.equal(r.final_vm_timer.running,r.armed);assert.equal(r.final_vm_timer.minutes,r.armed?5:0);
  }
});
test('interactive expiry follows approved B64 event11 handoff in all seven IDs without origin reload or success',()=>{
  const rows=result.regular.filter(r=>r.outcome==='timeout');assert.equal(rows.length,7);
  const expectedSummary={event110:1,timer:{minutes:0,running:false},minigame_results:1,timer_expiries:1,
    direct_minigame_timeout:0,resolutions:1,origin_entries:0,destroyed:true,callbacks:0,surface_copies:1};
  // Script-derived per-room event11 finals (Approved ROP1-B64 route; map bytes
  // verified against the APK VFS in scratch/review-chore3/event11-vfs-proof.json;
  // branch inputs observed in scratch/fix/probe-cursor-branch): maps 17/19/20
  // unlock ending0, save once and end at gameover0; map22 runs func13 for ID3
  // (item-use entry) or func26 for ID4 (inspect entry, adds only bit 101);
  // map25 runs func24 for ID5/6. Non-gameover rooms settle to idle, no save.
  const scripted={
    0:{extra:[],observation:{wait:'gameover',gameover:0,event110:1},endings:[1,0,0],saves:1},
    1:{extra:[],observation:{wait:'gameover',gameover:0,event110:1},endings:[1,0,0],saves:1},
    2:{extra:[],observation:{wait:'gameover',gameover:0,event110:1},endings:[1,0,0],saves:1},
    3:{extra:[],observation:{wait:null,gameover:null,event110:1},endings:[0,0,0],saves:0},
    4:{extra:[101],observation:{wait:null,gameover:null,event110:1},endings:[0,0,0],saves:0},
    5:{extra:[],observation:{wait:null,gameover:null,event110:1},endings:[0,0,0],saves:0},
    6:{extra:[],observation:{wait:null,gameover:null,event110:1},endings:[0,0,0],saves:0},
  };
  for(const r of rows){assert.equal(r.equal,true);
    // Native direct GameOver0 stays separate evidence; the real armed port
    // follows Approved ROP1-B64's room event11 path instead.
    assert.deepEqual(r.native_contract,{wait:'gameover',gameover:0,event110:1});
    assert.deepEqual(r.expiry.summary,expectedSummary);assert.deepEqual(r.final.summary,expectedSummary);
    assert.equal(r.expiry.observation.event110,1);assert.equal(r.final.observation.event110,1);
    const want=[...new Set([...nativeExitFlags(r.flags_before,r.id,'timeout',native.success_flags),...scripted[r.id].extra])].sort((a,b)=>a-b);
    assert.deepEqual(r.actual_flags,want);
    assert.deepEqual(r.final.observation,scripted[r.id].observation);
    assert.deepEqual(r.final.endings,scripted[r.id].endings);
    assert.equal(r.final.profile_saves,scripted[r.id].saves);
    assert.ok(!r.actual_flags.includes(native.success_flags[r.id]));
    assert.deepEqual(r.vm_timer,{minutes:0,running:false});
    assert.equal(r.reentries,0);assert.equal(r.resolver_calls,1);assert.equal(r.controller_destroyed,true);assert.equal(r.remaining_callbacks,0);
  }
  const gas=rows.find(r=>r.id===0);
  assert.equal(gas.expiry.observation.wait,'fade','map17 mini0 expiry enters the room event11 fade');
  assert.deepEqual(gas.final.observation,{wait:'gameover',gameover:0,event110:1});
  assert.deepEqual(gas.final.endings,[1,0,0],'event11 unlocks Time Over ending0');
  assert.equal(gas.final.profile_saves,1,'event11 persists the ending once');
  assert.ok(gas.handoff_trace.some(step=>step.wait==='fade'));
});
test('native expiry is independent of instruction/result popup when armed strip exists',()=>{
  for(const popup of [-1,0,2,3])for(const remaining of [-1,0,1,59999]){
    assert.equal(nativeDrawExpiry({armed:true,popup,remaining}).wait,remaining<=0?'gameover':'minigame');
    assert.equal(nativeDrawExpiry({armed:false,popup,remaining}).wait,'minigame');
    assert.equal(nativeDrawExpiry({armed:true,image:false,popup,remaining}).wait,'minigame');
  }
});
test('expiry oracle rejects unsupported states instead of masking them into a match',()=>{
  for(const remaining of [NaN,Infinity,0.2,255*60000+1])assert.throws(()=>nativeDrawExpiry({armed:true,popup:2,remaining}));
  assert.throws(()=>nativeDrawExpiry({armed:true,popup:1,remaining:0}));
  assert.throws(()=>nativeDrawExpiry({armed:1,popup:2,remaining:0}));
});
test('all 30 result boundaries start with positive armed gas rather than expired instructions',()=>{
  assert.equal(result.boundaries.length,30);
  for(const r of result.boundaries){assert.ok(r.initial_gas_ms>0);assert.equal(r.at_result.mini_popup,r.outcome==='success'?2:3);}
});
test('+1ms result control holds its time correctly throughout popup dwell',()=>{
  const rows=result.boundaries.filter(r=>r.remaining_at_result===1);assert.equal(rows.length,10);
  for(const r of rows){assert.equal(r.at_result.equal,true);assert.equal(r.at_result.timer.remainingMs,1);
    assert.deepEqual(r.after_wait,{wait:'minigame',gameover:null,event110:0});assert.equal(r.final_timer.running,true);
    assert.equal(r.result_ack_rejected,false);assert.equal(r.resolved.length,1);assert.equal(r.resolved[0].result.outcome,r.outcome);
  }
});
test('zero and late result popups follow approved B64 event11 once and reject ACK of the destroyed UI',()=>{
  const rows=result.boundaries.filter(r=>r.remaining_at_result<=0);assert.equal(rows.length,20);
  const expectedSummary={event110:1,timer:{minutes:0,running:false},minigame_results:1,timer_expiries:1,
    direct_minigame_timeout:0,resolutions:1,origin_entries:0,destroyed:true,callbacks:0,surface_copies:1};
  // Same script-derived per-room event11 finals as the interactive-expiry test:
  // exact flags (only ID4 adds bit 101), exact endpoint, endings and saves.
  const scripted={
    0:{extra:[],observation:{wait:'gameover',gameover:0,event110:1},endings:[1,0,0],saves:1},
    1:{extra:[],observation:{wait:'gameover',gameover:0,event110:1},endings:[1,0,0],saves:1},
    2:{extra:[],observation:{wait:'gameover',gameover:0,event110:1},endings:[1,0,0],saves:1},
    3:{extra:[],observation:{wait:null,gameover:null,event110:1},endings:[0,0,0],saves:0},
    4:{extra:[101],observation:{wait:null,gameover:null,event110:1},endings:[0,0,0],saves:0},
    5:{extra:[],observation:{wait:null,gameover:null,event110:1},endings:[0,0,0],saves:0},
    6:{extra:[],observation:{wait:null,gameover:null,event110:1},endings:[0,0,0],saves:0},
  };
  for(const r of rows){
    // Approved ROP1-B330 (S13-04, IDs 0/1/2 gas clock): a success popup held
    // while the clock runs out stands as a win, not a B64 timeout.
    const isB330 = r.id <= 2 && r.at_result?.mini_popup === 2;
    if (isB330) {
      assert.equal(r.at_result.equal,false);assert.equal(r.at_result.expired,false);
      assert.deepEqual(r.at_result.actual,{wait:'minigame',gameover:null,event110:0});
      assert.deepEqual(r.at_result.native_contract,{wait:'gameover',gameover:0,event110:1});
      assert.deepEqual(r.after_wait,{wait:'minigame',gameover:null,event110:0});
      assert.deepEqual(r.after_ack,{wait:'loader',gameover:null,event110:0});
      assert.equal(r.resolved.length,1);assert.equal(r.resolved[0].result.outcome,'success');
      assert.ok(r.flags_after_ack.includes(native.success_flags[r.id]));
      assert.ok(!r.flags_after_ack.includes(110));
      assert.equal(r.result_ack_attempted,false);assert.equal(r.result_ack_rejected,false);
      continue;
    }
    assert.equal(r.at_result.equal,true);assert.equal(r.at_result.timer.running,false);assert.equal(r.at_result.timer.remainingMs,0);
    assert.deepEqual(r.at_result.native_contract,{wait:'gameover',gameover:0,event110:1});
    assert.equal(r.at_result.expired,true);
    assert.deepEqual(r.timeout.expiry.summary,expectedSummary);assert.deepEqual(r.timeout.final.summary,expectedSummary);
    assert.deepEqual(r.after_wait,r.timeout.final.observation);assert.deepEqual(r.after_ack,r.timeout.final.observation);
    assert.equal(r.result_ack_attempted,true);
    assert.equal(r.result_ack_rejected,true);
    assert.equal(r.controller_destroyed,true);assert.equal(r.remaining_callbacks,0);assert.deepEqual(r.reentries,[]);
    assert.equal(r.resolved.length,1);assert.equal(r.resolved[0].result.outcome,'timeout');
    const base=nativeExitFlags(r.resolved[0].flags_before,r.id,'timeout',native.success_flags);
    const want=[...new Set([...base,...scripted[r.id].extra])].sort((a,b)=>a-b);
    assert.deepEqual(r.flags_after_ack,want);
    assert.deepEqual(r.timeout.final.flags,want);
    assert.deepEqual(r.timeout.final.observation,scripted[r.id].observation);
    assert.deepEqual(r.timeout.final.endings,scripted[r.id].endings);
    assert.equal(r.timeout.final.profile_saves,scripted[r.id].saves);
    assert.ok(!r.flags_after_ack.includes(native.success_flags[r.id]));
    assert.deepEqual(r.final_flags,r.flags_after_ack);
    assert.equal(r.final_timer.running,false);assert.equal(r.final_timer.remainingMs,0);
    if(r.id===0){assert.deepEqual(r.timeout.final.observation,{wait:'gameover',gameover:0,event110:1});
      assert.deepEqual(r.timeout.final.endings,[1,0,0]);assert.equal(r.timeout.final.profile_saves,1);}
  }
});
test('expired instructions follow approved B64 event11 after completed mount paint; positive dwell remains mounted',()=>{
  assert.equal(result.instructions.length,14);
  const expectedSummary={event110:1,timer:{minutes:0,running:false},minigame_results:1,timer_expiries:1,
    direct_minigame_timeout:0,resolutions:1,origin_entries:0,destroyed:true,callbacks:0,surface_copies:1};
  // Same script-derived per-room event11 finals as the interactive-expiry test:
  // exact flags (only ID4 adds bit 101), exact endpoint, endings and saves.
  const scripted={
    0:{extra:[],observation:{wait:'gameover',gameover:0,event110:1},endings:[1,0,0],saves:1},
    1:{extra:[],observation:{wait:'gameover',gameover:0,event110:1},endings:[1,0,0],saves:1},
    2:{extra:[],observation:{wait:'gameover',gameover:0,event110:1},endings:[1,0,0],saves:1},
    3:{extra:[],observation:{wait:null,gameover:null,event110:1},endings:[0,0,0],saves:0},
    4:{extra:[101],observation:{wait:null,gameover:null,event110:1},endings:[0,0,0],saves:0},
    5:{extra:[],observation:{wait:null,gameover:null,event110:1},endings:[0,0,0],saves:0},
    6:{extra:[],observation:{wait:null,gameover:null,event110:1},endings:[0,0,0],saves:0},
  };
  for(const r of result.instructions){assert.equal(r.equal,true);
    assert.equal(r.timer.running,false);assert.equal(r.timer.remainingMs,r.remaining);
    assert.deepEqual(r.reentries,[]);
    if(r.remaining===0){
      assert.equal(r.expired,true);
      assert.deepEqual(r.native_contract,{wait:'gameover',gameover:0,event110:1});
      assert.notEqual(r.actual.wait,'minigame');
      assert.deepEqual(r.timeout.expiry.summary,expectedSummary);assert.deepEqual(r.timeout.final.summary,expectedSummary);
      assert.equal(r.resolved.length,1);assert.deepEqual(r.resolved[0].result,{id:r.id,outcome:'timeout'});
      assert.equal(r.controller_destroyed,true);assert.equal(r.remaining_callbacks,0);
      assert.equal(r.timer.minutes,0);assert.deepEqual(r.vm_timer,{minutes:0,running:false});
      const base=nativeExitFlags(r.resolved[0].flags_before,r.id,'timeout',native.success_flags);
      assert.deepEqual(r.timeout.final.flags,[...new Set([...base,...scripted[r.id].extra])].sort((a,b)=>a-b));
      assert.deepEqual(r.timeout.final.observation,scripted[r.id].observation);
      assert.deepEqual(r.timeout.final.endings,scripted[r.id].endings);
      assert.equal(r.timeout.final.profile_saves,scripted[r.id].saves);
      if(r.id===0){assert.deepEqual(r.timeout.final.observation,{wait:'gameover',gameover:0,event110:1});
        assert.deepEqual(r.timeout.final.endings,[1,0,0]);assert.equal(r.timeout.final.profile_saves,1);}
    }else{
      assert.equal(r.expired,false);
      assert.deepEqual(r.actual,{wait:'minigame',gameover:null,event110:0});
      assert.deepEqual(r.native_contract,r.actual);
      assert.deepEqual(r.resolved,[]);assert.equal(r.controller_destroyed,false);assert.equal(r.remaining_callbacks,1);
      assert.equal(r.timer.minutes,5);assert.deepEqual(r.surface_copies,[]);
    }
  }
});
test('all 34 expired view boundaries copy one complete surface before teardown using explicit IO doubles',()=>{
  const rows=[...result.regular.filter(r=>r.outcome==='timeout'),
    ...result.boundaries.filter(r=>r.remaining_at_result<=0),...result.instructions.filter(r=>r.remaining===0)];
  assert.equal(rows.length,34);
  for(const r of rows){
    assert.deepEqual(r.surface_copies,[{width:240,height:400,bytes:240*400*4}]);
    const events=r.surface_events.filter(e=>['invalidate-room-render','copy-mini-surface','restore-room-surface'].includes(e));
    assert.deepEqual(events,['invalidate-room-render','copy-mini-surface','restore-room-surface']);
  }
});
test('controlled DOM does not suppress product surface-copy failure',async()=>{
  const m=await loadMiniExitModules(root),host=extractHostFunctions(readRop1HostSources(root),HOST_NAMES);
  const env=createMiniExitDom(root);let h;
  try{
    h=createMiniExitHost(host,m,env,6,{gasMs:1,beforeMount:c=>{
      c.canvas.getContext('2d').putImageData=()=>{throw new Error('controlled surface-copy failure');};
    }});
    await new Promise(resolve=>setImmediate(resolve));
    h.confirm();h.advance(1,{mini:false});h.frame();assert.equal(h.session.wait,'minigame');
    assert.throws(()=>h.advanceFrame(0),/controlled surface-copy failure/);
    assert.equal(h.ctx.mg.timerPaintOwner.failed,true);assert.equal(h.mounted.controller.active,false);
    assert.equal(h.session.wait,'minigame');assert.equal(h.resolves.length,0);assert.equal(h.entries.length,0);
    assert.deepEqual(h.surfaceCopies,[]);assert.ok(!h.events.includes('restore-room-surface'));
  }finally{h?.close();env.restore();}
});
test('normal ID6 ACK surface-copy failure blocks before VM resolution and room restoration',async()=>{
  const m=await loadMiniExitModules(root),host=extractHostFunctions(readRop1HostSources(root),HOST_NAMES);
  const env=createMiniExitDom(root);let h;
  try{
    h=createMiniExitHost(host,m,env,6);await new Promise(resolve=>setImmediate(resolve));
    h.confirm();h.confirm({nativeMs:h.ctx.gameTickMs});
    assert.equal(h.mounted.session.popup,3);assert.equal(h.session.wait,'minigame');
    h.ctx.canvas.getContext('2d').putImageData=()=>{throw new Error('controlled normal ACK surface-copy failure');};
    assert.throws(()=>h.confirm(),/controlled normal ACK surface-copy failure/);
    assert.equal(h.ctx.mg.timerPaintOwner.failed,true);assert.equal(h.mounted.controller.active,false);
    assert.equal(h.session.wait,'minigame');assert.equal(h.session.pendingLoader,null);
    assert.equal(h.resolves.length,0);assert.equal(h.entries.length,0);
    assert.deepEqual(h.surfaceCopies,[]);assert.ok(!h.events.includes('restore-room-surface'));
  }finally{h?.close();env.restore();}
});
test('timed ordering and visual/audio/native execution limits remain explicit',()=>{
  for(const pattern of [/native CPU/,/initial gas remaining are supplied/,/mini art intentionally absent/,/explicit ordering/,/opcode19 is at the tail/,
    /ROP1-B64 room event11/,/typed GameOver0 handoff/,/terminal presenter\/assets\/paint are unsupported/,/not actual pixel proof/])
    assert.ok(result.not_checked.some(x=>pattern.test(x)));
});
test('CLI refuses existing evidence without modifying its target',()=>{
  const target=resolve(root,"tests/unit/audit/audit-rop1-fast-p1.test.js"),before=readFileSync(target);
  const r=spawnSync(process.execPath,[tool,'--output',target],{encoding:'utf8',windowsHide:true});
  assert.equal(r.status,2);assert.match(r.stderr,/Refusing to overwrite/);assert.deepEqual(readFileSync(target),before);
});
test('CLI rejects duplicate flags instead of silently choosing a different source',()=>{
  const r=spawnSync(process.execPath,[tool,'--root',root,'--root',root],{encoding:'utf8',windowsHide:true});
  assert.equal(r.status,2);assert.match(r.stderr,/Usage:/);
});
});

// --- tests/rop-audit-fast-rop1-mini-lifecycle.test.js ---
await __suiteDescribe("rop-audit-fast-rop1-mini-lifecycle", async () => {
  const CAUSES = __imp_5_CAUSES;
const root=resolve(__TESTS_DIR,'..'),tool=resolve(root,'tools/rop-audit/rop1-mini-lifecycle-fast-audit.mjs');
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
  const source=readRop1HostSources(root),host=extractMiniLifecycleHost(source);
  assert.match(host.lifecycle,/onAppHidden\b/);assert.match(host.lifecycle,/onAppVisible\b/);
  assert.throws(()=>extractMiniLifecycleHost(replaceAllHostText(source,'onAppHidden','missingHidden')));
  // Host lifecycle groups first (12), then the mounted view's own window blur,
  // layout observers (resize, orientationchange, pointer capture), then its
  // capture-phase document key owners, which every native key-render/dryer view
  // (IDs 1,4,5 here) registers on mount (handlePanelKey/routeKeyUp, not a host group).
  for(const r of result.rows){
    const order=r.registration_order;
    const hostGroup=['document:visibilitychange','document:pagehide','document:pageshow','window:blur','window:focus','window:pagehide','window:pageshow'];
    const at=order.indexOf('document:visibilitychange');
    assert.ok(at>=0,'host visibility group registered');
    assert.deepEqual(order.slice(at,at+hostGroup.length),hostGroup);
    for(const key of ['window:resize','window:orientationchange','document:keydown','document:keyup'])assert.ok(order.includes(key),`${key} mounted owner registered`);
  }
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

test('native hide reference releases dryer hold on the bridge pause touch UP, then burns hidden grace on resume',()=>{
  // No user pointerup: v6 pauseGuestForActivity cancels the tracked touch
  // before pause, emitting touch 20 in order; the audit forwards exactly
  // that emitted UP to the native reference. (Patched web B379 instead
  // pauses hidden cooling; this reference is the native-clock expectation.)
  const r=row('steam-held-visibility-1000-3000'),[before,hidden,first,oneSecond]=r.checkpoints;
  assert.deepEqual(r.checkpoints.slice(0,4).map(c=>c.label),['before-hide','hidden','first-resume-frame','one-second-after-first-resume']);
  assert.deepEqual(r.bridge_calls.slice(0,3).map(c=>c.name),['touch','touch','pause']);
  assert.deepEqual(r.bridge_calls[0].args,[19,90,150,0]);assert.deepEqual(r.bridge_calls[1].args,[20,90,150,0]);
  assert.deepEqual(r.bridge_calls[2],{name:'pause',args:[]});
  assert.equal(r.inputs.filter(x=>x.type==='pointerup'||x.type==='pointercancel').length,0);
  assert.equal(before.at_ms,1000);assert.deepEqual(before.expected,before.actual);
  assert.equal(before.expected.holding,0);assert.equal(before.expected.heat[0],1000);assert.equal(before.expected.delay[0],0);
  assert.equal(hidden.at_ms,4000);
  assert.equal(hidden.expected.holding,null);assert.equal(hidden.expected.heat[0],1000);assert.equal(hidden.expected.delay[0],3000);
  assert.equal(first.at_ms,4050);
  assert.equal(first.expected.holding,null);assert.equal(first.expected.heat[0],1000);assert.equal(first.expected.delay[0],0);
  assert.equal(oneSecond.at_ms,5050);
  assert.equal(oneSecond.expected.holding,null);assert.equal(oneSecond.expected.heat[0],0);assert.equal(oneSecond.expected.delay[0],0);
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
});

// --- tests/rop-audit-fast-rop1-mini-popup.test.js ---
await __suiteDescribe("rop-audit-fast-rop1-mini-popup", async () => {
// Dryer pointerdown in prepareOutcome (tools/rop-audit/rop1-mini-exit-fast-audit.mjs) supplies coordinates per e73745347.
const root = resolve(__TESTS_DIR, '..'), apk = readFileSync(resolve(root, 'roomofprey1_64bit_v6.apk'));
const guest = readPack1ApkMember(apk, 'assets/guest/libroomofprey1.arm32'), vfs = readPack1ApkMember(apk, 'assets/data.vfs.mp3');
const texts = readMiniPopupTexts(vfs);
test('popup contract pins original load filename, bank and H2 rather than H3 wrapper', () => {
  const n = readMiniPopupContract(guest); assert.equal(n.filename_address, 0x6e6b0); assert.equal(n.text_bank, 2);
  assert.deepEqual(n.reviewed.map(s => s.address), [0x5390c, 0x561d0, 0x48efc, 0x48570]);
  const wrong = Buffer.from(guest); wrong[0] ^= 1; assert.throws(() => readMiniPopupContract(wrong));
});
test('all20 texts come from strict original record/NUL boundaries, not JS constants', () => {
  assert.equal(texts.record.index, 473); assert.equal(texts.record.size, 448); assert.equal(texts.entries.length, 20);
  assert.deepEqual(texts.entries.filter(e => e.text === '').map(e => e.id), [3, 7, 14, 15]);
  const wrong = Buffer.from(vfs); wrong[wrong.length - 1] ^= 1; assert.throws(() => readMiniPopupTexts(wrong));
});
test('ASCII extent/advance, wrap retry and leading-space rules are independent', () => {
  const r = layoutMiniPopupBytes(Buffer.from(' AAAAAAAAAAAAA'), 80, 149, 85);
  assert.deepEqual(r.lines, ['AAAAAAAAAAAA', 'A']); assert.equal(r.glyphs[12].x, 80); assert.equal(r.glyphs[12].y, 164);
  assert.equal(r.glyphs[0].ascii_baseline_delta, 2); assert.equal(r.consumed_bytes, 14);
});
test('semicolon consumes a byte without a glyph and adds one15-pixel row even at wrap boundary', () => {
  const r = layoutMiniPopupBytes(Buffer.from('AAA; B'), 80, 149, 20);
  assert.deepEqual(r.lines, ['AAA', 'B']); assert.equal(r.glyphs.length, 4); assert.equal(r.glyphs.at(-1).y, 164);
  assert.deepEqual(layoutMiniPopupBytes(Buffer.from(';;')).lines, ['', '', '']);
});
test('Korean source characters have11 advance and wrap using10 extent', () => {
  const bytes = Buffer.from([0xb0, 0xa1, 0xb0, 0xa1]);
  const r = layoutMiniPopupBytes(bytes, 80, 149, 20); assert.deepEqual(r.lines, ['가', '가']);
  assert.deepEqual(r.glyphs.map(g => [g.x, g.y, g.ascii_baseline_delta]), [[80, 149, 0], [80, 164, 0]]);
  assert.equal(layoutMiniPopupBytes(bytes, 80, 149, 21).lines.length, 1);
});
test('unreviewed encoding/escapes and accidental NUL are rejected, not treated as native proof', () => {
  for (const b of [Buffer.from([0]), Buffer.from('&'), Buffer.from([0xb0]), Buffer.from([0xa1, 0xa1]), Buffer.from([31])])
    assert.throws(() => layoutMiniPopupBytes(b));
  assert.throws(() => layoutMiniPopupBytes(Buffer.from('A'), 80, 149, 0));
});
test('all native popup IDs share the reviewed geometry and high IDs share the text bank base', () => {
  for (let id = 0; id < 7; id++) {
    const p = nativeMiniPopupPlan(id, 0, texts); assert.deepEqual(p.box, [70, 137, 100, 120]); assert.equal(p.lines.length, 2);
    assert.equal(p.lines[0].text_id, id < 5 ? id * 4 : 16);
    assert.deepEqual(nativeMiniPopupPlan(id, 2, texts).box, [70, 170, 100, 54]);
  }
  assert.throws(() => nativeMiniPopupPlan(7, 0, texts)); assert.throws(() => nativeMiniPopupPlan(0, -1, texts));
});
test('original corpus needs wrapping but24-character slice does not truncate any source string', () => {
  assert.equal(Math.max(...texts.entries.map(e => e.text.length)), 24);
  const p = nativeMiniPopupPlan(4, 0, texts); assert.equal(p.lines[1].lines.length, 4);
  assert.equal(p.lines[1].glyphs.some(g => g.ch === ';'), false);
});
test('seventeen actual input-earned popups use exact bitmap layout, alpha and arrow; unsealed is incomplete', async () => {
  const r = await runMiniPopupAudit(root, { measureSource: false });
  assert.equal(r.status, 'INCOMPLETE'); assert.equal(r.full_pack_parity, 'NOT_PROVEN'); assert.deepEqual(r.causes, []);
  assert.deepEqual(r.resolved_causes, [POPUP_CAUSE]);
  assert.equal(r.summary.mounted_popups, 17); assert.equal(r.summary.observed_text_calls, 24);
  assert.equal(r.summary.system_text_calls, 0); assert.equal(r.summary.literal_semicolon_calls, 0);
  assert.equal(r.summary.truncated_characters, 0); assert.ok(r.summary.bitmap_glyph_pixels > 1000);
  assert.ok(r.rows.every(r => r.alpha_pixel.join(',') === '104,112,104,255' && r.arrow.x === 158));
  assert.deepEqual(r.rows.filter(x => x.outcome === 'success').map(x => x.id), [0, 1, 2, 4, 5, 6]);
  assert.deepEqual(r.rows.filter(x => x.outcome === 'failure').map(x => x.id), [2, 4, 5, 6]);
  assert.ok(r.rows.every(x => x.original_entry.trigger.length));
  await assert.rejects(runMiniPopupAudit(root, { measureSource: false }), /fresh process/);
});
test('CLI refuses malformed options and existing evidence', () => {
  const tool = resolve(root, 'tools/rop-audit/rop1-mini-popup-fast-audit.mjs');
  for (const args of [['--output', tool], ['--root'], ['--root', '.', '--root', '.'], ['--bad', 'x']]) {
    const r = spawnSync(process.execPath, [tool, ...args], { encoding: 'utf8', windowsHide: true });
    assert.equal(r.status, 2); assert.match(r.stderr, /Refusing|Usage/);
  }
});
});

// --- tests/rop-audit-fast-rop1-notebook-items.test.js ---
await __suiteDescribe("rop-audit-fast-rop1-notebook-items", async () => {
  const CANDIDATE_IDS = __imp_6_CANDIDATE_IDS;
const ROOT = resolve(dirname(fileURLToPath(__TESTS_URL)), '..');
const bytes = readFileSync(resolve(ROOT, '.analysis/rop4/native/libroomofprey1.arm32'));
const host = extractNotebookHost(readRop1HostSources(ROOT));
const m = await loadNotebookItemsModules(ROOT); m.host = host;
const plain = x => JSON.parse(JSON.stringify(x));
const emptyUse = { useData: [-1, -1, -1], useCursorIdx: -1, cursorType: 0 };
function replacement(source, from, to) { assert.equal(source.split(from).length, 2); return source.replace(from, to); }

test('native bytes, GOT aliases, complete direct-call scan and unknown-binary rejection', () => {
  const proof = readNotebookItemsContract(bytes);
  assert.equal(proof.reviewed.length, 36); assert.equal(proof.enableLiterals.length, 9);
  assert.deepEqual(proof.directReferences[0x4bcfc], [0x2f1ec]);
  const changed = Buffer.from(bytes); changed[0x4b924] ^= 1;
  assert.throws(() => readNotebookItemsContract(changed), /Unreviewed native/);
});
test('ten recovered IDs map to six root groups, two visual refutations and an unresolved boundary', () => {
  assert.equal(new Set(CANDIDATE_IDS).size, 10); assert.equal(CANDIDATE_GROUPS.length, 10);
  assert.equal(CANDIDATE_GROUPS.filter(r => r.finding !== null).length, 7);
  assert.equal(new Set(CANDIDATE_GROUPS.map(r => r.finding).filter(Boolean)).size, 6);
  assert.ok(CANDIDATE_GROUPS.every(r => !r.normal_route_proven));
  const zero = Object.fromEntries(['item_cursor_state_differences', 'disabled_transfer_tuple_differences', 'transfer_latch_differences',
    'keyword_touch_differences', 'keyword_category_differences', 'choice_body_differences', 'choice_tab_coordinate_differences'].map(k => [k, 0]));
  const clear = classifyNotebookCandidates(zero, { verdict: 'chrome-review' }, { verdict: 'boundary-review' });
  assert.ok(clear.filter(r => r.finding).every(r => r.verdict === 'CHECKED_CASES_MATCH'), 'do not bake current mismatches into later verdicts');
  assert.throws(() => classifyNotebookCandidates({}, {}, {}), /Missing verdict evidence/);
});
test('native use-cursor index is the ITEM TYPE, not the inventory slot, and key3 preserves after key1', () => {
  const used = nativeUseState([13, 14], emptyUse, 'use', 1);
  assert.deepEqual(used, { useData: [14, 1, 0], useCursorIdx: 14, cursorType: 1 });
  const reset = nativeUseState([13, 14], used, 'reset');
  assert.deepEqual(nativeUseState([13, 14], reset, 'cycle'), { useData: [14, 1, -1], useCursorIdx: 14, cursorType: 1 });
  assert.deepEqual(nativeUseState([13, 14], used, 'cycle').useData, [13, 0, -1]);
  assert.throws(() => nativeUseState([], emptyUse, 'cycle'));
  assert.throws(() => nativeUseState([13], { ...emptyUse, cursorType: 2 }, 'cycle'));
});
test('real item-menu confirmation, actual key1/key3 app functions, no array-rebuilt output', () => {
  const rows = replayItemCursor(host, m); assert.equal(rows.length, 10);
  assert.ok(rows.every(r => r.stages.length === 3));
  assert.ok(rows.every(r => r.stages[0].tuple_equal));
  assert.equal(rows[0].stages.at(-1).tuple_equal, true, 'one-item control keeps same tuple even when index differs');
  for (const row of rows) for (const stage of row.stages) assert.equal(stage.equal, JSON.stringify(stage.expected) === JSON.stringify(stage.actual));
});

test('notebook fixture preserves queued Process ownership and records actual selection effects', () => {
  const h = makeNotebookItemsHost(host, m), c = h.ctx;
  assert.equal(c.openNativeMenu(2), true);
  assert.equal(c.nativeMenu.isOpen(), false);
  assert.equal(c.pendingNativeMenuOpen.session, h.session);
  h.process();
  assert.equal(c.nativeMenu.isOpen(), true);
  assert.equal(c.nativeMenu.snapshot().tab, 2);
  assert.equal(c.gameFrame, 1);
  assert.equal(c.timerRun.remainingMs, 60000 - c.gameTickMs);
  c.armedUseSlot = 1; c.transferDraft = { controlled: true }; c.useCursorArmed = true;
  c.processEffects([{ type: 'useClear' }], c.request);
  assert.equal(c.armedUseSlot, null);
  assert.equal(c.transferDraft, null);
  assert.equal(c.useCursorArmed, false, 'execute the actual dispatcher, not a no-op drain');
  assert.deepEqual(h.events.at(-1), { type: 'process-effects', effects: [{ type: 'useClear' }] });
  assert.deepEqual(c.session.game.useData, [-1, -1, -1], 'the real useClear effect reaches the session');
});
test('native sticky transfer byte recognizes state1 only, while ordinary state2 display is not transfer eligibility', () => {
  for (const value of [0, 1, 2, 3]) {
    const states = Array(25).fill(0); states[24] = value;
    assert.equal(nativeTransferLatch(0, states), value === 1 ? 0 : -2);
    assert.equal(nativeTransferLatch(-2, states), -2);
  }
  assert.throws(() => nativeTransferLatch(1, Array(25).fill(0)));
});
test('Approved ROP1-B148 (S11-01): disabled transfer restores the armed tuple before refusing to open its owner', () => {
  const rows = replayDisabledTransfer(host, m); assert.equal(rows.length, 8);
  // The APK clears at ItemPopupList_select 0x4b79c before its disabled-transfer
  // gate; Approved ROP1-B148 restores the tuple because no item changed, and
  // the refused transfer keeps the popup open.
  const disabled = rows.filter(r => r.effect === 'transfer-disabled');
  assert.equal(disabled.length, 6);
  for (const r of disabled) {
    assert.deepEqual(r.after, r.before, 'the refused transfer leaves the tuple exactly as it found it');
    assert.equal(r.popup_open, true);
  }
  // A completed/open transfer keeps the native clear and re-arms [type,slot,-1].
  for (const r of rows.filter(r => r.effect === 'transfer-open')) assert.ok(r.tuple_equal);
  const strictHost = { ...host, patchPolicy: createPatchPolicy({ mode: 'strict-original' }) };
  assert.ok(
    replayDisabledTransfer(strictHost, m).some(
      r => r.effect === 'transfer-disabled' && r.before.useData[0] >= 0 && JSON.stringify(r.after) !== JSON.stringify(r.before),
    ),
    'disabling ROP1-B148 under strict-original must drop the armed tuple again',
  );
});
test('latch observations include original row-color intent and repeated popup re-entry', () => {
  const rows = replayTransferLatch(host, m); assert.equal(rows.length, 4);
  assert.ok(rows.at(-1).stages.every(r => r.equal));
  for (const row of rows) for (const stage of row.stages) {
    assert.equal(stage.web_disabled, stage.gray_label_requested);
    assert.equal(stage.equal, stage.web_disabled === stage.expected_disabled);
  }
});
test('native keyword table uses page-local cells, inclusive 12x14 zones, and last-row blank cells', () => {
  const keywordStates = Array(80).fill(3);
  const state = m.secondary.createKeywordMenu({ keywordStates, catalogs: m.catalogs, category: 0, selectedIndex: 25, focus: 'grid' });
  assert.equal(nativeKeywordTouch(state, 66, 138).selectedIndex, 0);
  assert.equal(nativeKeywordTouch(state, 78, 152).selectedIndex, 0);
  assert.equal(nativeKeywordTouch(state, 79, 138).selectedIndex, 25);
  assert.equal(nativeKeywordTouch(state, 88, 138).selectedIndex, 1, 'blank page2 cell is accepted natively');
  const first = m.secondary.createKeywordMenu({ keywordStates, catalogs: m.catalogs, category: 2, selectedIndex: 10, focus: 'grid' });
  assert.equal(nativeKeywordTouch(first, 88, 178).selectedIndex, 11, 'record invalid native selection without simulating later memory reads');
  assert.throws(() => nativeKeywordTouch({ ...state, count: 81 }, 66, 138));
  assert.throws(() => nativeKeywordTouch({ ...state, page: 0 }, 66, 138));
});
test('all 80 list selections and two foci, six cell-boundary points; actual host route cases are separate', () => {
  const result = replayKeywordGrid(host, m);
  assert.equal(result.comparisons, 80 * 2 * 25 * 6); assert.equal(result.host_rows.length, 42);
  assert.ok(result.examples.some(r => r.page === 1));
  assert.ok(result.host_rows.some(r => r.actual.detailId !== null), 'same-cell success must actually open a detail');
  assert.equal(result.host_rows.filter(r => !r.equal).length, result.host_rows.filter(r => JSON.stringify(r.expected) !== JSON.stringify(r.actual)).length);
});
test('category reinit covers current/different category, first/page2 selections and both focus states', () => {
  const rows = replayKeywordCategory(host, m);
  assert.equal(rows.length, 39);
  assert.ok(rows.filter(r => r.kind === 'selection-reset' && (r.target !== r.category || r.selectedIndex === 0)).every(r => r.equal));
  assert.ok(rows.some(r => r.before.page === 1));
  assert.equal(rows.filter(r => r.kind === 'read-mark-list-rebuild').length, 3);
});
test('native choice-reference tab strip includes boundaries and excludes overview body', () => {
  assert.deepEqual(nativeChoiceOverviewTouch(1, 13, 117), { tab: 1, secondary: 'char' });
  assert.deepEqual(nativeChoiceOverviewTouch(1, 28, 132), { tab: 1, secondary: 'char' });
  assert.deepEqual(nativeChoiceOverviewTouch(1, 12, 117), { tab: 1, secondary: null });
  assert.deepEqual(nativeChoiceOverviewTouch(1, 13, 139), { tab: 2, secondary: null });
  assert.deepEqual(nativeChoiceOverviewTouch(2, 100, 150), { tab: 2, secondary: null });
});
test('real choice VM + canvas host + mounted DOM callbacks retain the choice; ordinary body controls work', () => {
  const result = replayChoiceOverview(host, m);
  assert.equal(result.comparisons, 40 * 112 * 2);
  assert.equal(result.body_rows.length, 4); assert.ok(result.ordinary_controls.every(r => r.equal));
  assert.equal(result.mounted_rects.length, 2); assert.ok(result.mounted_rects.every(r => r.tabs.length === 5));
});
test('strict-original choice-reference host matches native while the independent DOM layer mounts', () => {
  const strictHost = { ...host, patchPolicy: createPatchPolicy({ mode: 'strict-original' }) };
  const result = replayChoiceOverview(strictHost, m);
  assert.equal(result.differences, 0);
  assert.ok(result.body_rows.filter(r => r.method === 'canvas').every(r => r.equal));
  assert.ok(result.ordinary_controls.every(r => r.equal));
  assert.equal(result.body_rows.filter(r => r.method === 'dom').length, 2);
  assert.equal(result.mounted_rects.length, 2);
  assert.ok(result.mounted_rects.every(r => r.tabs.length === 5), 'the mounted notebook exposes all five tabs');
});
test('both raw keyword catalogs and every raw map section are bound; ID80 is not fabricated', () => {
  const corpus = readKeywordCorpus(ROOT, m);
  assert.deepEqual(corpus.records.map(r => r.rows), [80, 80]);
  assert.deepEqual(corpus.records[0].category_counts, [26, 43, 11]);
  assert.equal(corpus.maps, 71); assert.equal(corpus.chunks, 1017); assert.equal(corpus.instructions, 9540);
  assert.equal(corpus.keyword_commands, 162); assert.deepEqual(corpus.writes80, []); assert.equal(corpus.max_id, 79);
  assert.equal(corpus.model_accepts_81_zero_tail, true); assert.match(corpus.enabled80_error, /no row 80/);
  assert.equal(corpus.verdict, 'BOUNDARY_DIFFERENCE_NORMAL_CONTENT_LOSS_NOT_PROVEN');
});
test('actual nativeMenu initializer and syncChrome respect normal/inspect boundary; CSS hides visual status only', () => {
  const rows = auditNotebookChrome(ROOT, host, m);
  // S22-10 (ef9a8d3e) and S06-V02 (757889657) add unreviewed CSS overrides, keeping verdict at REVIEW_REQUIRED.
  assert.equal(rows.verdict, 'REVIEW_REQUIRED'); assert.equal(rows.status_keeps_aria_live, true);
  assert.equal(rows.minimap_rows[0].button_hidden, true); assert.equal(rows.minimap_rows[1].button_hidden, false);
  assert.ok(rows.minimap_rows.every(r => r.minimap_toggles === 0 && r.button_tab_index === -1));
  const h = makeNotebookItemsHost(host, m); assert.equal(h.ctx.nativeMenu.isOpen(), false);
  // Approved ROP1-B129 (S11-02, round 14): port starts from reset tuple {-1,-1,-1}.
  assert.deepEqual(plain(h.session.game.useData), [-1, -1, -1]); assert.equal(Object.keys(host.initializers).length, 2);
});
test('unreviewed CSS override cannot inherit an old visually-hidden verdict', () => {
  const css = readFileSync(resolve(ROOT, 'public/styles.css'), 'utf8');
  // S22-10 adds the Pack1 available-surface fit (host 0x1a9e64..0x1a9ea4);
  // S06-V02 adds the Pack1 transparent native-layer outline suppression.
  // Keep the original sealed CSS as the positive control by removing only
  // those additions. The changed product must NOT inherit its reviewed seal.
  // S15-04 (QuitMenu_ProcessSave 0x5b8d4 calls GameData_SaveGame 0x3be64 at
  // 0x5b90c; the QuitMenu cancel zone from MainFrame_checkPointCancel 0x4dc94
  // is (W-0x34,H-0x20,0x32,0x1e) = (188,368,50,30) and reaches the 8 px rim
  // outside #frame-error): the approved CSS addition is ONLY the comment
  // delta, the #secondary-menu-layer pointer-events block and the pack-1
  // focus rule. The pre-existing #native-menu-layer rule stays hashed.
  function stripToSealed(inputCss) {
    const start = inputCss.indexOf('/* Pack 1: fit the full logical frame inside the safe-area content box.');
    const end = inputCss.indexOf('/* Diagnostic mode only (?inspect=1):', start);
    assert.ok(start >= 0 && end > start);
    let sealed = inputCss.slice(0, start) + inputCss.slice(end);

    // ce61fa3e5 adds ten Pack-5-only CSS lines: the crisp TrueType canvas
    // comment/rendering and border rules plus explicit RoP5 face weights and
    // styles. Pack 1 never selects html[data-pack="5"] or an RoP5* face, so
    // reverse only that complete exact signature for this historical control.
    // Both hunks must match verbatim at their local neighbors; partial, moved,
    // repeated, malformed or edited copies stay hashed and fail the seal.
    const p5CanvasCurrent = `html[data-pack="5"] canvas#game {
  /* Pack 5 renders crisp TrueType glyphs, not nearest-neighbour LCD art. */
  image-rendering: auto;
  aspect-ratio: 960 / 640;
}

html[data-pack="5"]:not([data-inspect="1"]) canvas#game {
  border: 0;
}

/* Wave 1 pack-neutral shell tokens (RW-3): custom properties only, no`;
    const p5CanvasSealed = `html[data-pack="5"] canvas#game {
  aspect-ratio: 960 / 640;
}

/* Wave 1 pack-neutral shell tokens (RW-3): custom properties only, no`;
    const p5FacesCurrent = `@font-face {
  font-family: "RoP5NanumGothic";
  src: url("assets5/fonts/NanumGothic.ttf") format("truetype");
  font-weight: 400 700;
  font-style: normal;
  font-display: swap;
}

@font-face {
  font-family: "RoP5Yba";
  src: url("assets5/fonts/yba.ttf") format("truetype");
  font-weight: 400;
  font-style: normal;
  font-display: swap;
}

/* Original notebook interaction layer: positioned over the rendered`;
    const p5FacesSealed = `@font-face {
  font-family: "RoP5NanumGothic";
  src: url("assets5/fonts/NanumGothic.ttf") format("truetype");
  font-display: swap;
}

@font-face {
  font-family: "RoP5Yba";
  src: url("assets5/fonts/yba.ttf") format("truetype");
  font-display: swap;
}

/* Original notebook interaction layer: positioned over the rendered`;
    if (sealed.includes(p5CanvasCurrent) && sealed.includes(p5FacesCurrent)) {
      sealed = replacement(sealed, p5CanvasCurrent, p5CanvasSealed);
      sealed = replacement(sealed, p5FacesCurrent, p5FacesSealed);
    }

    // Wave 1 RW-3 (24a9f09b5) added the approved pack-neutral shell token
    // block. Strip exactly that reviewed block so the 2026-10-05 sealed CSS
    // epoch stays the positive control; every other CSS edit still fails.
    const rw3Tokens = `/* Wave 1 pack-neutral shell tokens (RW-3): custom properties only, no
   geometry change. The neutral default mirrors the shared 240:400 portrait
   frame; Packs 4/5 declare their own landscape stage ratios so the runtime
   shell can read one token instead of re-deriving per-pack geometry. */
.frame-wrap {
  --rop-stage-aspect: 240 / 400;
  --rop-inspect-max-width: 360px;
}

html[data-pack="4"] {
  --rop-stage-aspect: 400 / 240;
  --rop-inspect-max-width: 480px;
}

html[data-pack="5"] {
  --rop-stage-aspect: 960 / 640;
  --rop-inspect-max-width: 720px;
}

`;
    assert.ok(sealed.includes(rw3Tokens), 'RW-3 pack-neutral shell token block found');
    sealed = sealed.replace(rw3Tokens, '');

    // The Pack-1 acquisition owner was later lifted above the open bag. Strip
    // exactly that reviewed z-index block so the 2026-10-05 seal stays the
    // positive control; any other stacking edit remains hashed.
    const acquireOwner = `/* Pack 1 acquisition is a separate owner above the open bag, even when
   the bag was appended later. Recovery still paints above both. */
html[data-pack="1"] #acquire-layer {
  z-index: 20;
}

`;
    assert.ok(sealed.includes(acquireOwner), 'Pack-1 acquisition owner block found');
    sealed = sealed.replace(acquireOwner, '');

    // The same acquisition owner also joins the frame-error pointer guard.
    // Restore the reviewed two-selector guard so only the original notebook
    // rule remains hashed.
    const acquireGuard = `.frame-wrap:has(#frame-error:not([hidden])) #native-menu-layer button,
html[data-pack="1"] .frame-wrap:has(#frame-error:not([hidden])) #acquire-layer button {`;
    assert.ok(sealed.includes(acquireGuard), 'Pack-1 acquisition pointer guard found');
    sealed = sealed.replace(acquireGuard, '.frame-wrap:has(#frame-error:not([hidden])) #native-menu-layer button {');

    const v02Start = sealed.indexOf('/* Pack-1 transparent native layers (S06-V02):');
    const v02End = sealed.indexOf('#secondary-menu-layer button[disabled],', v02Start);
    if (v02Start >= 0 && v02End > v02Start) {
      sealed = sealed.slice(0, v02Start) + sealed.slice(v02End);
    }
    const rkStart = sealed.indexOf('html[data-pack="1"] #native-ranking-layer button:focus-visible,');
    const rkEnd = sealed.indexOf('/* Exit adapter stage:', rkStart);
    if (rkStart >= 0 && rkEnd > rkStart) {
      sealed = sealed.slice(0, rkStart) + sealed.slice(rkEnd);
    }
    // S23-V01 adds a pack-1 z-index for the browser exit adapter so it paints
    // above the WebGL presenter. Strip that reviewed addition too so the
    // original seal stays the positive control.
    const v01Rule = `/* S23-V01: the pack-1 visible image is the WebGL presenter canvas (z-index
   auto, appended to main.stage after .frame-wrap). The browser exit adapter
   must paint above it; packs 2-6 keep their present paint order. */
html[data-pack="1"] #native-exit-layer {
  z-index: 10;
}

`;
    if (sealed.includes(v01Rule)) sealed = sealed.replace(v01Rule, '');
    // S15-04 adds the visible recovery panel's modal isolation next to the
    // Approved ROP1-B08 correction: the covered secondary layer never takes
    // hits and Pack 1 draws no focus ring on the recovery buttons. Strip
    // exactly that approved addition so the original seal stays the positive
    // control; the product file must still never inherit the seal.
    const s1504NewComment = `/* While the recovery panel shows, the transparent layers beneath it never
   intercept pointer hits (the host additionally marks them inert; this rule
   holds even across a layer remount). S15-04: the live secondary leaf
   (QuitMenu etc.) mounts its own wrapper with inline pointer-events:auto
   and its cancel zone reaches into the 8-px rim outside the panel, so both
   the layer and its descendants must be forced off. */`;
    const s1504OldComment = `/* While the recovery panel shows, the transparent notebook layer beneath
   it never intercepts pointer hits (the host additionally marks it inert;
   this rule holds even across a layer remount). */`;
    sealed = replacement(sealed, s1504NewComment, s1504OldComment);
    const s1504Secondary = `.frame-wrap:has(#frame-error:not([hidden])) #secondary-menu-layer,
.frame-wrap:has(#frame-error:not([hidden])) #secondary-menu-layer * {
  pointer-events: none !important;
}

`;
    sealed = replacement(sealed, s1504Secondary, '');
    const s1504Focus = `/* S15-04 / owner rule 2026-11-02: Pack 1 draws no browser focus ring, not
   even for Tab. The recovery panel can receive programmatic focus when a
   failure opens over a focused native layer, and Tab can reach it, so keep
   the visible recovery buttons on their native border in Pack 1. Packs 2-6
   keep the ring above. */
html[data-pack="1"] #frame-error button:focus-visible {
  border-color: #888;
  outline: none;
}

`;
    assert.ok(sealed.includes(s1504Focus), 'S15-04 pack-1 recovery focus rule found');
    sealed = sealed.replace(s1504Focus, '');
    // S15-V02 follow-up: pack-1 frame-error panels mark the selected action
    // with inverted colours (the native two-option popups always draw the
    // selected option) because pack 1 draws no focus ring. Strip exactly
    // that approved addition so the original seal stays the positive
    // control; the product file must still never inherit the seal.
    const s15v02Selected = `/* S15-V02 follow-up: pack-1 frame-error panels mark the selected action with
   inverted colours (the native two-option popups always draw the selected
   option) because pack 1 draws no focus ring. */
html[data-pack="1"] #frame-error button.is-selected {
  background: var(--fg);
  color: #161616;
  border-color: var(--fg);
}
html[data-pack="1"] #frame-error button.is-selected:hover,
html[data-pack="1"] #frame-error button.is-selected:focus-visible {
  background: var(--fg);
  color: #161616;
  border-color: var(--fg);
  outline: none;
}

`;
    if (sealed.includes(s15v02Selected)) sealed = sealed.replace(s15v02Selected, '');
    // S24-08 adds the visible boot-loading text over the black frame,
    // self-retiring; the clipped #status above remains the live region
    // and the seal is unchanged. X-05 generalizes the gate from
    // html[data-pack="1"] to html[data-pack] so every pack's boot shows
    // it until cleared; normalize the selector back to the sealed
    // pack-1 form here, then strip exactly that reviewed addition.
    assert.ok(sealed.includes('html[data-pack] #boot-loading'), 'X-05 generalized boot-loading selector found');
    sealed = sealed.replace('html[data-pack] #boot-loading', 'html[data-pack="1"] #boot-loading');
    const s24Boot = `/* S24-08 / X-05: visible boot indication over the black 240x400 frame, from
 * the first paint until enterStartupSplash or the error panel removes
 * it. Cross-pack and self-retiring: hidden by default, shown only
 * under html[data-pack], so every pack's boot sees it until cleared.
 * Plain centred text only; the clipped #status above remains live. */
#boot-loading {
  display: none;
}
html[data-pack="1"] #boot-loading {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  margin: 0;
  padding: 16px;
  color: #ffffff;
  font: 14px/20px sans-serif;
  text-align: center;
  pointer-events: none;
}

`;
    assert.ok(sealed.includes(s24Boot), 'S24-08 boot-loading rule found');
    sealed = sealed.replace(s24Boot, '');
    // Phase 0 dead-CSS prune (22495381b) removed the unused .inspector
    // button.linklike rule; restore only that exact removed rule so the
    // 2026-10-05 sealed CSS epoch stays the positive control.
    const p0RemovedLinklike = `.inspector button.linklike {
  background: none;
  border: none;
  padding: 0;
  color: var(--accent);
  cursor: pointer;
  font: inherit;
  text-decoration: underline;
}

`;
    if (!sealed.includes('.inspector button.linklike {')) {
      assert.ok(sealed.includes('\n.visually-hidden {'), 'visually-hidden anchor present');
      sealed = sealed.replace('\n.visually-hidden {', `\n${p0RemovedLinklike}.visually-hidden {`);
    }
    // Unified Pack 4-6 shell hiding hides #rop4-shell, #rop5-shell, and
    // #rop6-shell outside ?inspect=1; restore the original 2026-10-05
    // #rop6-shell-only rule so the sealed CSS epoch remains exact.
    const newShellHiding = `/* [p6-PP] H4 / unified shell chrome: body-level diagnostic shells for packs
   4-6 are flex siblings of .stage; left visible in normal play they push
   .stage off-center/off-screen or leave debug controls in the Tab focus
   order. Out of layout unless ?inspect=1 (the DOM nodes and host handles
   stay attached: verbs + paintShell keep working, only the boxes go). */
html:not([data-inspect="1"]) #rop4-shell,
html:not([data-inspect="1"]) #rop5-shell,
html:not([data-inspect="1"]) #rop6-shell {
  display: none;
}`;
    const origShellHiding = `/* [p6-PP] H4: the pack-6 diagnostic shell is a body-level flex item; left
   visible in production it shoves the stage left and crops 58 px of the
   portrait canvas (QA1 M1/B1). Out of layout unless ?inspect=1 (the object
   stays: verbs + paintShell keep working, only the box goes). */
html:not([data-inspect="1"]) #rop6-shell {
  display: none;
}`;
    sealed = replacement(sealed, newShellHiding, origShellHiding);
    // X-01 (w9-css-seals): e1ab9be7e deliberately removed the [p4-H2]
    // cursor rule from the product CSS so the OS pointer stays visible
    // on Pack 4. Restore exactly that removed 8-line block here, only
    // inside stripToSealed, right before /* Series front door, so the
    // 2026-10-05 sealed epoch stays the positive control while proving
    // e1ab9be7e and today's reviewed CSS changes were intentional.
    // Everything at/after /* Series front door is replaced wholesale
    // below, so X-06/P4-G11, P1-G04 and P5-G13 (all after that anchor)
    // are stripped by the chooser slice and never reach the seal.
    const p4H2Block = `/* [p4-H2] cursor-reticle-never-painted: the pack-4 room shows the game
   reticle (Cursor::DrawCursor @0x5e7d8 staged via Cursor::LoadRes @0x60508)
   and composited every frame by the host painter — the OS pointer is the
   device cursor the handheld never had over the playfield. */
canvas[data-game="4"] {
  cursor: none;
}

`;
    assert.ok(!sealed.includes('canvas[data-game="4"]'), '[p4-H2] product rule stays removed (e1ab9be7e)');
    const p4H2Anchor = sealed.indexOf('/* Series front door');
    assert.ok(p4H2Anchor >= 0, 'series front door anchor present for [p4-H2] restore');
    sealed = sealed.slice(0, p4H2Anchor) + p4H2Block + sealed.slice(p4H2Anchor);
    // Selector Obsidian Sanctuary redesign updates the .series-select CSS below
    // /* Series front door; restore the exact 2026-10-05 chooser suffix so the
    // 2026-10-05 sealed CSS epoch remains the positive control while any edit
    // above /* Series front door (#native-menu-layer, #status, etc.) still fails.
    const chooserStart = sealed.indexOf('/* Series front door');
    assert.ok(chooserStart >= 0, 'series-select front door anchor present');
    const origChooserCss = `/* Series front door (src/ui/game-select.js; mounted by src/entry.js for a
   URL with no canonical game choice) and its coming-soon page. Only
   .series-select rules and the html[data-series-select] flag: the in-game
   shell and every html[data-pack] rule above are untouched. */
html[data-series-select] main.stage {
  display: none;
}

/* The chooser is an ordinary text page: the game shell's body-wide
   user-select: none does not apply to it (unmount removes the flag). */
html[data-series-select] body {
  -webkit-user-select: auto;
  user-select: auto;
}

.series-select {
  width: 100%;
  min-height: 100vh;
  min-height: 100svh;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 16px;
  padding: 20px 16px;
  padding: max(20px, env(safe-area-inset-top)) max(16px, env(safe-area-inset-right)) max(20px, env(safe-area-inset-bottom)) max(16px, env(safe-area-inset-left));
}

.series-select .series-head {
  text-align: center;
}

.series-select h1 {
  margin: 0;
  font-size: 1.6rem;
  letter-spacing: 0.04em;
}

.series-select .series-lead {
  margin: 6px 0 0;
  color: #a8b0ba;
  font-size: 0.95rem;
}

.series-select nav {
  width: min(100%, 440px);
}

.series-select .series-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  grid-template-columns: 1fr;
  gap: 10px;
}

.series-select .series-card {
  display: flex;
  align-items: center;
  gap: 14px;
  min-height: 72px;
  padding: 10px 14px;
  color: var(--fg);
  background: #0d0f12;
  border: 1px solid #2a2f36;
  border-radius: 12px;
  text-decoration: none;
  -webkit-tap-highlight-color: transparent;
  touch-action: manipulation;
}

.series-select .series-card.is-last {
  border-color: var(--accent);
  background: #101822;
}

.series-select .series-card:hover {
  border-color: var(--accent);
}

.series-select .series-card:active {
  background: #16212e;
}

.series-select .series-card:focus-visible {
  outline: 3px solid #fff;
  outline-offset: 2px;
  border-color: var(--accent);
}

.series-select .series-num {
  flex: none;
  width: 2.2ch;
  text-align: center;
  font-size: 2.6rem;
  font-weight: 700;
  line-height: 1;
  color: var(--accent);
}

.series-select .series-body {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}

.series-select .series-name {
  font-size: 1.15rem;
  font-weight: 700;
  white-space: nowrap;
}

.series-select .series-caption {
  color: #c9d1da;
  font-size: 0.95rem;
}

/* A caption that is the entry's product name (회색도시 / 회색도시 2): the
   series numeral stays the prominent label, the product name is accented. */
.series-select .series-caption-product {
  color: var(--accent);
  font-weight: 700;
}

.series-select .series-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 2px;
}

.series-select .series-tag {
  white-space: nowrap;
  padding: 1px 8px;
  border: 1px solid #3a414a;
  border-radius: 999px;
  color: #a8b0ba;
  font-size: 0.75rem;
}

.series-select .series-tag-landscape {
  color: #d8ecff;
  border-color: #4a6a8a;
}

.series-select .series-tag-last {
  color: #000;
  background: var(--accent);
  border-color: var(--accent);
}

/* Keyboard hint: three phrases that each stay on one line (wrapping happens
   between them). Hidden until a keyboard can exist: a fine pointer anywhere
   on the device, or the first key pressed (src/ui/game-select.js sets
   data-keyboard on the root), so a tablet with only a keyboard gets it too. */
.series-select .series-hint {
  display: none;
  flex-wrap: wrap;
  justify-content: center;
  gap: 2px 14px;
  margin: 0;
  max-width: 440px;
  text-align: center;
  color: #7f8892;
  font-size: 0.8rem;
}

.series-select .series-hint span {
  white-space: nowrap;
}

@media (any-pointer: fine) {
  .series-select .series-hint {
    display: flex;
  }
}

.series-select[data-keyboard] .series-hint {
  display: flex;
}

/* Three columns on wide viewports and on landscape phones (iPhone SE 568x320
   and the like, which would otherwise be one scrolling column). */
@media (min-width: 640px), (orientation: landscape) and (min-width: 480px) {
  .series-select nav {
    width: min(100%, 880px);
  }

  .series-select .series-list {
    grid-template-columns: repeat(3, 1fr);
    gap: 12px;
  }
}

/* Short portrait phones (360x640, 375x667, 360x740 ...): one column that
   still fits the viewport, so the heading is on screen when the remembered
   card is focused. Name + caption on the left, tags on the right. */
@media (orientation: portrait) and (max-width: 639px) and (max-height: 780px) {
  .series-select {
    gap: 12px;
    padding-top: 12px;
    padding-bottom: 12px;
  }

  .series-select h1 {
    font-size: 1.4rem;
  }

  .series-select .series-lead {
    margin-top: 2px;
    font-size: 0.9rem;
  }

  .series-select .series-list {
    gap: 8px;
  }

  .series-select .series-card {
    min-height: 0;
    padding: 8px 14px;
  }

  .series-select .series-num {
    font-size: 2.2rem;
  }

  .series-select .series-body {
    flex: 1;
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    column-gap: 8px;
    row-gap: 2px;
    align-items: center;
  }

  .series-select .series-tags {
    grid-column: 2;
    grid-row: 1 / span 2;
    flex-direction: column;
    align-items: flex-end;
    gap: 4px;
    margin-top: 0;
  }
}

@media (max-height: 460px) {
  .series-select {
    gap: 10px;
    padding-top: 10px;
    padding-bottom: 10px;
  }

  .series-select h1 {
    font-size: 1.25rem;
  }

  .series-select .series-lead {
    display: none;
  }

  .series-select .series-list {
    gap: 8px;
  }

  .series-select .series-card {
    min-height: 0;
    padding: 8px 12px;
    gap: 10px;
  }

  .series-select .series-num {
    font-size: 2.1rem;
  }
}

/* Very narrow landscape (480-559px wide, 320px tall): tighter cards so the
   three-column grid still fits without wrapping names or tags. */
@media (orientation: landscape) and (max-width: 559px) {
  .series-select .series-card {
    gap: 6px;
    padding: 6px 8px;
  }

  .series-select .series-num {
    width: 1.5ch;
    font-size: 1.8rem;
  }

  .series-select .series-name {
    font-size: 1rem;
  }

  .series-select .series-caption {
    font-size: 0.85rem;
  }
}

/* Coming-soon page (?game=7..99, no registered pack): the chooser's centred
   layout and card styling, one clear way back. */
.series-select.series-soon {
  text-align: center;
  gap: 22px;
}

.series-select .series-soon-name {
  margin: 0 0 6px;
  font-size: 2.6rem;
  font-weight: 700;
  line-height: 1.1;
  color: var(--accent);
}

.series-select.series-soon h1 {
  font-size: 1.4rem;
}

.series-select.series-soon .series-lead {
  max-width: 24em;
  word-break: keep-all;
  text-wrap: balance;
}

.series-select .series-soon-back {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 48px;
  padding: 10px 24px;
  color: var(--fg);
  background: #0d0f12;
  border: 1px solid #2a2f36;
  border-radius: 12px;
  font-size: 1.05rem;
  font-weight: 700;
  text-decoration: none;
  -webkit-tap-highlight-color: transparent;
  touch-action: manipulation;
}

.series-select .series-soon-back:hover {
  border-color: var(--accent);
}

.series-select .series-soon-back:active {
  background: #16212e;
}

.series-select .series-soon-back:focus-visible {
  outline: 3px solid #fff;
  outline-offset: 2px;
  border-color: var(--accent);
}

@media (max-height: 460px) {
  .series-select .series-soon-name {
    font-size: 2rem;
  }

  .series-select.series-soon {
    gap: 12px;
  }
}

@media (prefers-reduced-motion: no-preference) {
  .series-select .series-card,
  .series-select .series-soon-back {
    transition: border-color 0.12s ease, background-color 0.12s ease;
  }
}
`;
    sealed = sealed.slice(0, chooserStart) + origChooserCss;
    return sealed;
  }
  const sealedCss = stripToSealed(css);
  assert.equal(reviewedNotebookCss(sealedCss).reviewed, true);
  assert.equal(reviewedNotebookCss(sealedCss).css_lf_sha256, '273508cfdeb2fdf44eab49678be72bf23976cf07ac441d5426a9416bf6aa2a7c');
  // S15-04 round 3: the strip must not hide edits to the pre-existing
  // #native-menu-layer rule (QuitMenu_ProcessSave 0x5b8d4 / setPopupMsg
  // 0x516d8 modal; MainFrame_checkPointCancel 0x4dc94). It stays inside the
  // hashed text, so mutating it in the product CSS breaks the seal.
  const productNativeRule = `.frame-wrap:has(#frame-error:not([hidden])) #native-menu-layer,
.frame-wrap:has(#frame-error:not([hidden])) #native-menu-layer button,
html[data-pack="1"] .frame-wrap:has(#frame-error:not([hidden])) #acquire-layer button {
  pointer-events: none;
}`;
  const nativeRule = `.frame-wrap:has(#frame-error:not([hidden])) #native-menu-layer,
.frame-wrap:has(#frame-error:not([hidden])) #native-menu-layer button {
  pointer-events: none;
}`;
  assert.equal(css.split(productNativeRule).length, 2, 'S15-04: native-menu-layer rule occurs exactly once in the product CSS');
  assert.equal(sealedCss.split(nativeRule).length, 2, 'S15-04: native-menu-layer rule stays inside the hashed text');
  const mutatedSealed = stripToSealed(css.replace(productNativeRule, productNativeRule.replace('pointer-events: none;', 'pointer-events: auto;')));
  assert.equal(reviewedNotebookCss(mutatedSealed).reviewed, false, 'S15-04 strip must not hide edits to the pre-existing #native-menu-layer rule');
  assert.equal(reviewedNotebookCss(css).reviewed, false);
  assert.notEqual(reviewedNotebookCss(css).css_lf_sha256, reviewedNotebookCss(sealedCss).css_lf_sha256);
  assert.equal(reviewedNotebookCss(sealedCss.replaceAll('\r\n', '\n').replaceAll('\n', '\r\n')).reviewed, true);
  assert.equal(reviewedNotebookCss(`${sealedCss}\n#status { clip: auto !important; }`).reviewed, false);
  assert.equal(reviewedNotebookCss(`${sealedCss}\n/* unreviewed epoch, even without a status override */`).reviewed, false);
  assert.equal(reviewedNotebookCss(sealedCss.replace('clip: rect(0 0 0 0)', 'clip: rect(1px 1px 1px 1px)')).reviewed, false);
  assert.equal(reviewedNotebookCss('').ordinary_status_clipped_by_css, false);
  // Pack-5 CSS negative controls: edits around the Pack-5 canvas/font context
  // on every epoch, and edited, partial, moved, repeated or neighbor-extended
  // ce61fa3e5 additions when present, must not be hidden by the control strip.
  const p5BorderRule = `html[data-pack="5"]:not([data-inspect="1"]) canvas#game {
  border: 0;
}

`;
  const p5CrispRule = `  /* Pack 5 renders crisp TrueType glyphs, not nearest-neighbour LCD art. */
  image-rendering: auto;`;
  const p5Mutations = [
    ['Pack-5 canvas rule edit', () => replacement(
      css, 'html[data-pack="5"] canvas#game {\n', 'html[data-pack="5"] canvas#game {\n  opacity: 0.5;\n')],
    ['Pack-5 face source edit', () => replacement(
      css, '  src: url("assets5/fonts/NanumGothic.ttf") format("truetype");\n',
      '  src: url("assets5/fonts/NanumGothic.ttf") format("truetype");\n  font-display: block;\n')],
  ];
  if (css.includes(p5CrispRule) && css.includes(p5BorderRule)) {
    p5Mutations.push(
      ['edited Pack-5 declaration', () => replacement(css, p5CrispRule, p5CrispRule.replace('auto;', 'pixelated;'))],
      ['partial Pack-5 face edit', () => replacement(css, '  font-weight: 400 700;\n', '')],
      ['moved Pack-5 border rule', () => replacement(
        replacement(css, p5BorderRule, ''),
        '/* Original notebook interaction layer: positioned over the rendered',
        `${p5BorderRule}/* Original notebook interaction layer: positioned over the rendered`,
      )],
      ['repeated Pack-5 border rule', () => replacement(css, p5BorderRule, `${p5BorderRule}${p5BorderRule}`)],
      ['unknown Pack-5 neighbor', () => replacement(css, p5BorderRule,
        `${p5BorderRule}html[data-pack="5"] canvas#game {\n  border: 1px solid red;\n}\n\n`)],
    );
  }
  for (const [label, mutate] of p5Mutations) {
    assert.equal(reviewedNotebookCss(stripToSealed(mutate())).reviewed, false,
      `Pack-5 historical-control rewrite must not hide ${label}`);
  }
});
test('without source seals the complete bounded audit stays INCOMPLETE; duplicate ESM root is refused', async () => {
  const result = await runNotebookItemsAudit(ROOT, { measureSource: false });
  assert.equal(result.status, 'INCOMPLETE'); assert.equal(result.full_pack_parity, 'NOT_PROVEN');
  assert.equal(result.source_before, null); assert.equal(result.source_after, null);
  assert.equal(result.tools_unchanged, true); assert.equal(result.summary.candidates_reviewed, 10);
  await assert.rejects(runNotebookItemsAudit(ROOT, { measureSource: false }), /fresh process/);
});
});
