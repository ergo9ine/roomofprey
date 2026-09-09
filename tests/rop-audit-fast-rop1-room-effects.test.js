import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import {
  CANDIDATE_IDS, readRoomEffectContract, readRoomHeader, nativeInitialOrder, nativeCullDraw,
  nativeCoverCompletion, nativeShakeFinish, loadRoomModules, extractRoomHost, makeRoomHost,
  replayRoomState, replayRoomRendering, replayInitialOrder, classifyRoomCandidates, runRoomEffectAudit,
} from '../tools/rop-audit/rop1-room-effects-fast-audit.mjs';
import { readVmCorpus } from '../tools/rop-audit/rop1-vm-boundaries-fast-audit.mjs';

const root = resolve(import.meta.dirname, '..');
const result = await runRoomEffectAudit(root, { measureSource: false });
const m = await loadRoomModules(root), corpus = readVmCorpus(root, m);
const source = readFileSync(resolve(root, 'src/app.js'), 'utf8'), host = extractRoomHost(source);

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
  const changed = host.source.replace(/const ordered = [^\n;]+;/, 'const ordered = [...layout.sprites].sort((a, b) => a.y - b.y);');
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
  const changed = source.replace('{ x: snap.focus.x, y: snap.focus.y, phase: snap.focus.phase, counter: snap.focus.counter }',
    '{ ...snap.focus }');
  assert.notEqual(changed, source);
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
