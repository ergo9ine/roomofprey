// Pure finite fake traces only. No worker, product, Canvas, file or CPU import.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { deflateSync } from 'node:zlib';
import { verifyPopupNativeProtocol, verifyPopupEvidenceProtocol } from '../tools/rop-audit/rop1-popup-evidence.mjs';

const APK = 'f59c1a42021bb78f36ab18706e0c29796f748ec5b1a0f70cfc348fc4e63a846a';
const GUEST = 'efbedbeca638108836ab7a01c1a9e56f9a88ef38626a4f6d6de07627a87ba930';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const BUFFER = Buffer.alloc(192000), PACKED = deflateSync(BUFFER), DESCRIPTOR = 0x30000100;
const u32 = value => { const b = Buffer.alloc(4); b.writeUInt32LE(value); return b.toString('hex'); };
function fakeNative(id) {
  const observations = [], calls = [], runtime = { files: { 'synthetic-runtime.py': 'd'.repeat(64) } };
  const call = (name, args = []) => { observations.push({ call: name, r0: 0 }); calls.push({ name, args, at_ms: 100000,
    instruction_limit: 0, timeout_ms: 30000, elapsed_ms: 0, pc: 0x200ff000, lr: 0x200ff000,
    args_at_return: [0, 0, 0, 0], stack_tail: Array(16).fill(0) }); };
  for (const name of ['AndroidInit_initGlobal', 'DM_Initialize', 'HF_Initialize', 'MainFrame_Initialize',
    'loadCommon', 'loadGameEtc', 'Cursor_loadCursor', 'initSwitch']) call(name);
  call('onMsgLoadMap', [[17, 19, 20, 22, 22, 25, 25][id]]); call('MiniGame_LoadMiniGame', [id]);
  call('MiniGame_LoadRes'); call('MiniGame_SetElementFunc'); observations.push({ read: { symbol: '_lcdG', size: 4 }, hex: u32(DESCRIPTOR) });
  let cursor = 0;
  for (const phase of [0, 1, 2, 6, 7]) {
    for (; cursor < phase; cursor++) call('MainFrame_Process');
    for (const popup of [0, 2, 3]) {
      call('MiniGame_SetPop', [popup]); call('DM_FillRectRGB', [DESCRIPTOR, 0, 0, 240, 400, 56, 132, 216]); call('MiniGame_DrawPopUp');
      observations.push({ read: { symbol: 'mainFrame', size: 4 }, hex: u32(phase) });
      observations.push({ frame: `${id}-${popup}-${phase}`, width: 240, height: 400, format: 'RGB565LE',
        sha256: sha(BUFFER), deflate_base64: PACKED.toString('base64') });
    }
  }
  return { status: 'CALLS_RETURNED', error: null, apk_sha256: APK, guest_sha256: GUEST,
    runtime_before: runtime, runtime_after: structuredClone(runtime), observations, calls };
}
function fakeEvidence() {
  const natives = new Map(Array.from({ length: 7 }, (_, id) => [id, fakeNative(id)])), rows = [];
  for (let id = 0; id < 7; id++) for (const phase of [0, 1, 2, 6, 7]) for (const popup of [0, 2, 3]) {
    const index = rows.length, label = `${id}-${popup}-${phase}`;
    rows.push({ id, popup, phase, frame: phase, index, label, different_pixels: 0,
      screenshots: { id, popup, phase, index, label, original: `owned/popup-${index}-native.png`, web: `owned/popup-${index}-web.png`,
        original_sha256: 'a'.repeat(64), web_sha256: 'b'.repeat(64) } });
  }
  return { natives, result: { schema_version: 1, pack: 1, audit_kind: 'original-arm-mini-popup-primitive-frame-comparison',
    full_pack_parity: 'NOT_PROVEN', all_shots: true, failures: [], rows,
    native_artifacts: [...natives.keys()].map(id => ({ id, path: `owned/native-${id}.json`, sha256: 'c'.repeat(64), guest_sha256: GUEST })),
    screenshot_coverage: { complete: true, screenshot_pairs: 105, png_files: 210 } } };
}
function mutateNative(change) { const n = fakeNative(4); change(n); assert.throws(() => verifyPopupNativeProtocol(n, 4)); }

test('independent popup grammar closes all seven native recipes and 105 PNG descriptors', { timeout: 30000 }, () => {
  const f = fakeEvidence(); let checkpoints = 0;
  const checked = verifyPopupEvidenceProtocol(f.result, f.natives, { checkpoint: () => checkpoints++ });
  assert.deepEqual(checked.input_counts, { commands: 665, calls: 448, lcd_pointer_reads: 7, mainframe_reads: 105, process_calls: 49, frames: 105 });
  assert.deepEqual(checked.counts, checked.input_counts);
  assert.equal(checked.frames.length, 105); assert.equal(checked.frames[0].label, '0-0-0'); assert.equal(checked.frames.at(-1).label, '6-3-7');
  assert.equal(checked.frames[63].label, '4-0-1'); assert.equal(checked.frames[63].framebuffer.length, 192000);
  assert.equal(checked.screenshot_pairs, 105); assert.equal(checked.all_frame_png_correspondence, true); assert.ok(checkpoints > 100);
  assert.equal(checked.physical_android_rgba, 'NOT_PROVEN'); assert.equal(checked.full_pack_parity, 'NOT_PROVEN');
  assert.equal(checked.pixel_match, 'CALLER_MUST_REDERIVE_FROM_PINNED_PNGS');
});
test('popup direct call arguments are bound to exact pointer, geometry, color, ID and map', () => {
  for (const change of [n => n.calls[8].args[0]++, n => n.calls[9].args[0] = 3,
    n => n.calls.find(c => c.name === 'DM_FillRectRGB').args[0]++,
    n => n.calls.find(c => c.name === 'DM_FillRectRGB').args[3] = 239,
    n => n.calls.find(c => c.name === 'DM_FillRectRGB').args[6] = 131,
    n => n.calls.find(c => c.name === 'MiniGame_SetPop').args[0] = 1,
    n => n.calls[0].at_ms++, n => n.calls[0].args = [false]]) mutateNative(change);
});
test('popup return receipts bind observed R0, real return PC, finite time and fixed CPU limits', () => {
  for (const change of [n => delete n.calls[0].args_at_return, n => n.calls[0].args_at_return[0] = 1,
    n => n.calls[0].pc++, n => n.calls[0].instruction_limit = 1, n => n.calls[0].timeout_ms = 29999,
    n => n.calls[0].elapsed_ms = -1, n => n.calls[0].elapsed_ms = Infinity, n => n.calls[0].lr = -1,
    n => n.calls[0].args_at_return.pop(), n => n.calls[0].args_at_return[1] = false,
    n => n.calls[0].stack_tail.pop(), n => n.calls[0].stack_tail[0] = 0x100000000]) mutateNative(change);
});
test('popup pointer/counter reads have exact symbol, size, wire and observed phases', () => {
  for (const change of [n => n.observations[12].read.size = 3, n => n.observations[12].hex += '00',
    n => n.observations[12].hex = u32(0), n => n.observations[12].hex = u32(0x34000000),
    n => n.observations.find(o => o.read?.symbol === 'mainFrame').hex = u32(1),
    n => n.observations.find(o => o.read?.symbol === 'mainFrame').read.symbol = 'fakeFrame']) mutateNative(change);
});
test('popup missing, reordered and injected commands cannot hide behind valid frame pixels', () => {
  for (const change of [n => n.observations.pop(), n => n.calls.pop(),
    n => n.observations[0].write = { symbol: 'state', hex: '00' },
    n => n.observations[0].call = 'MiniGame_KeyPressed',
    n => { [n.observations[0], n.observations[1]] = [n.observations[1], n.observations[0]]; },
    n => n.observations.find(o => o.frame).frame = '4-0-1']) mutateNative(change);
});
test('popup raw frame decoder checks exact extent, SHA, codec and compressed EOF', () => {
  for (const change of [n => n.observations.find(o => o.frame).width = 239,
    n => n.observations.find(o => o.frame).sha256 = '0'.repeat(64),
    n => n.observations.find(o => o.frame).deflate_base64 = Buffer.concat([PACKED, Buffer.from([1])]).toString('base64'),
    n => n.observations.find(o => o.frame).deflate_base64 = PACKED.toString('base64') + '\n',
    n => n.observations.find(o => o.frame).deflate_base64 = deflateSync(Buffer.alloc(191999)).toString('base64'),
    n => n.observations.find(o => o.frame).format = 'RGBA8']) mutateNative(change);
});
test('popup protocol rejects native failure, original hash drift and runtime membership drift', () => {
  for (const change of [n => n.status = 'INCOMPLETE', n => n.error = 'timeout', n => n.apk_sha256 = '0'.repeat(64),
    n => n.guest_sha256 = '0'.repeat(64), n => n.runtime_after.files.extra = 'a'.repeat(64),
    n => n.runtime_before.files = {}]) mutateNative(change);
});
test('popup row/native/artifact/PNG tuples must correlate one to one', () => {
  for (const change of [f => f.result.rows[0].phase = 1, f => f.result.rows[0].frame = 1,
    f => f.result.rows[0].screenshots.index = 1, f => f.result.rows[0].screenshots.original_sha256 = 'bad',
    f => f.result.rows[1].screenshots.web = f.result.rows[0].screenshots.web,
    f => f.result.native_artifacts[0].id = 1, f => f.natives.set(0, f.natives.get(1)),
    f => f.result.rows[0].screenshots = undefined, f => f.result.rows.pop(), f => f.result.native_artifacts.pop()]) {
    const f = fakeEvidence(); change(f); assert.throws(() => verifyPopupEvidenceProtocol(f.result, f.natives));
  }
});
test('partial screenshot mode fails closed and cannot manufacture 105 paired pixels', () => {
  const f = fakeEvidence(); f.result.all_shots = false;
  for (const r of f.result.rows) if (r.index !== 63) delete r.screenshots;
  f.result.screenshot_coverage = { complete: false, screenshot_pairs: 1, png_files: 2 };
  assert.throws(() => verifyPopupEvidenceProtocol(f.result, f.natives), /All popup PNGs required/);
  assert.throws(() => verifyPopupEvidenceProtocol(f.result, f.natives, { requireAllShots: false }), /All popup PNGs required/);
});
test('popup checkpoint denial and forged coverage/full-pass claims fail closed', () => {
  const f = fakeEvidence(); assert.throws(() => verifyPopupNativeProtocol(f.natives.get(0), 0, { checkpoint: () => { throw new Error('fake budget stop'); } }), /fake budget stop/);
  f.result.screenshot_coverage.png_files = 209; assert.throws(() => verifyPopupEvidenceProtocol(f.result, f.natives));
  f.result.screenshot_coverage.png_files = 210; f.result.full_pack_parity = 'PASS'; assert.throws(() => verifyPopupEvidenceProtocol(f.result, f.natives));
  assert.throws(() => verifyPopupNativeProtocol(f.natives.get(0), true));
});
