import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { readPack1ApkMember } from '../tools/rop-audit/rop1-opening-resource-fast-audit.mjs';
import { readMiniPopupContract, readMiniPopupTexts, layoutMiniPopupBytes, nativeMiniPopupPlan, runMiniPopupAudit, POPUP_CAUSE } from '../tools/rop-audit/rop1-mini-popup-fast-audit.mjs';

// Dryer pointerdown in prepareOutcome (tools/rop-audit/rop1-mini-exit-fast-audit.mjs) supplies coordinates per e73745347.
const root = resolve(import.meta.dirname, '..'), apk = readFileSync(resolve(root, 'roomofprey1_64bit_v6.apk'));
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
