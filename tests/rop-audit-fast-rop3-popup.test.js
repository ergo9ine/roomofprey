import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { test } from 'node:test';
import { POP_ART_PIN, POP_TEXT_PINS, extractPopupTextParser, nativeAlpha255, nativePopupFrame, nativePopupGate, nativePopupText,
  popupSwitchBytes, readPopupContract, readPopupText, runPopupAudit, webPopupContent } from '../tools/rop-audit/rop3-popup-fast-audit.mjs';
import { loadOriginalArt } from '../tools/rop-audit/rop3-digi-grasp-render-fast-audit.mjs';

const ROOT = resolve(import.meta.dirname, '..'), ELF = resolve(ROOT, '.analysis/rop3/native/guest3.arm32'), POP = POP_ART_PIN.name;
const fixture = { skip: !existsSync(ELF) && 'reviewed Pack3 ARM fixture unavailable' };
const contract = () => readPopupContract(readFileSync(ELF)), art = () => loadOriginalArt(ROOT, [POP_ART_PIN]);
const textBytes = (i) => readFileSync(resolve(ROOT, '.analysis/rop3/analysis/records', POP_TEXT_PINS[i].file));
const hash = (b) => createHash('sha256').update(b).digest('hex');
const paintStub = (paint) => ({ describeRoP3MinigameDraw: () => ({ draws: [] }), paintRoP3Minigame: paint });

test('Popup contract follows percent-to-byte conversion, true fill/divider colors and signed outcome tables', fixture, () => {
  const c = contract(); assert.equal(c.alphaPct, 90); assert.equal(c.alpha255, 229);
  assert.equal(c.fillRgb, 0x736d64); assert.equal(c.dividerRgb, 0x423e37); assert.equal(c.titleOutlineRgb, 0x423e47);
  assert.equal(c.bodyRgb, 0xcbcbcb); assert.equal(c.bodyOutlineRgb, 0x615b54); assert.equal(c.reviewed.length, 6);
  assert.deepEqual(c.success, [51, 255, 52, 53, 54, 56, 58, 60, 62, 64, 66, 67, 255, 69, 71, 73]);
  assert.deepEqual(c.failure, [255, 255, 255, 255, 55, 57, 59, 61, 63, 65, 255, 255, 255, 70, 72, 74]);
});

test('Popup contract rejects changed native bytes before accepting an apparent alpha literal', fixture, () => {
  const bytes = Buffer.from(readFileSync(ELF)); bytes[0x7a590] ^= 1;
  assert.throws(() => readPopupContract(bytes), /Unreviewed native binary/);
});

test('Native alpha conversion truncates percent times255 over100 rather than treating90 as a byte', () => {
  assert.deepEqual([0, 1, 50, 90, 100].map(nativeAlpha255), [0, 2, 127, 229, 255]);
  for (let p = 0; p <= 100; p += 1) { const n = nativeAlpha255(p); assert.ok(n <= p * 2.55 + 1e-12 && n > p * 2.55 - 1 - 1e-12); }
  for (const p of [-1, 101, NaN, 1.5]) assert.throws(() => nativeAlpha255(p), /alpha percent/);
});

test('Event switch comparison treats absent bytes as zero but preserves every one of the94 native bytes', () => {
  const sparse = []; sparse[1] = 16; sparse[6] = 8;
  const dense = Array(94).fill(0); dense[1] = 16; dense[6] = 8;
  assert.notEqual(JSON.stringify(sparse), JSON.stringify(dense));
  assert.deepEqual(popupSwitchBytes(sparse), dense);
  assert.deepEqual(popupSwitchBytes(new Uint8Array(dense)), dense);
  for (let byte = 0; byte < 94; byte += 1) for (let bit = 0; bit < 8; bit += 1) {
    const changed = dense.slice(); changed[byte] ^= 1 << bit;
    assert.notDeepEqual(popupSwitchBytes(sparse), popupSwitchBytes(changed));
  }
  assert.equal(sparse.length, 7); assert.equal(0 in sparse, false); // No source mutation.
});

test('Event switch comparison rejects malformed bytes or overflowing banks instead of hiding them', () => {
  for (const value of [-1, 256, 1.5, NaN, null, '0']) assert.throws(() => popupSwitchBytes([value]), /Invalid event switch byte/);
  assert.throws(() => popupSwitchBytes(Array(95)), /capacity/);
  assert.throws(() => popupSwitchBytes({ length: 0 }), /switch bank/);
});

test('Original popup art consists of7x72 and113x7 pieces, not a precomposed full-screen card', fixture, () => {
  const a = art(); assert.deepEqual(a.evidence[0].dimensions, [{ width: 7, height: 72 }, { width: 113, height: 7 }]);
  assert.match(a.evidence[0].png_check, /NOT checked/);
});

test('Both original CP949 tables decode70 exact-EOF entries and retain keypad versus touch instructions', fixture, () => {
  const [keypad, touch] = POP_TEXT_PINS.map((p, i) => readPopupText(textBytes(i), p));
  assert.equal(keypad.length, 70); assert.equal(touch.length, 70);
  assert.equal(keypad[0], '아날로그 도어락'); assert.equal(touch[0], keypad[0]);
  assert.equal(keypad[12], '---;좌우: 조합 선택;OK: 조합 입력'); assert.equal(touch[12], '---;터치: 조합 선택;OK 터치: 조합 입력');
  assert.equal(keypad[69], ''); assert.equal(touch[69], '');
});

test('Text reader rejects changed hashes, total lengths, nonmonotonic offsets and missing NUL terminators', fixture, () => {
  const original = textBytes(0); assert.throws(() => readPopupText(original, { ...POP_TEXT_PINS[0], sha256: '0'.repeat(64) }), /Unreviewed/);
  for (const change of [(b) => b.writeUInt16LE(b.length - 1), (b) => b.writeUInt16LE(143, 4), (b) => b.writeUInt16LE(144, 6), (b) => { b[b.length - 1] = 65; }]) {
    const b = Buffer.from(original); change(b); assert.throws(() => readPopupText(b, { ...POP_TEXT_PINS[0], sha256: hash(b) }));
  }
});

test('Popup text indexing shares variant groups but preserves independent title/description/controls/results', () => {
  const entries = Array.from({ length: 70 }, (_, i) => String(i)), bases = [0, 5, 10, 10, 20, 20, 30, 30, 40, 40, 50, 55, 60, 0, 0, 0];
  for (const [slot, base] of bases.entries()) {
    assert.deepEqual(nativePopupText(slot, 'intro', entries), { title: String(base), body: [String(base + 1), String(base + 2)] });
    for (const [popup, delta] of [['success', 3], ['failure', 4]]) assert.deepEqual(nativePopupText(slot, popup, entries), { title: String(base), body: [String(base + delta)] });
  }
});

test('Popup OK,5 and CLR open intro or exit results; only timed slots resume their paused timer', () => {
  for (let slot = 0; slot < 16; slot += 1) for (const key of [-5, 53, -16]) {
    assert.deepEqual(nativePopupGate(slot, 'intro', key), { popup: 'play', done: false, success: false, timerPaused: slot >= 6 && slot <= 9 ? false : null });
    for (const popup of ['success', 'failure']) {
      const r = nativePopupGate(slot, popup, key); assert.equal(r.done, true); assert.equal(r.success, popup === 'success'); assert.equal(r.popup, popup);
    }
    assert.equal(nativePopupGate(slot, 'intro', -1).popup, 'intro'); assert.equal(nativePopupGate(slot, 'success', -9999).done, false);
  }
});

test('Native intro uses eight pieces, results six, with explicit caller flags/180-degree anchors retained', fixture, () => {
  const a = art(), c = contract(), intro = nativePopupFrame('intro', c, a.images), result = nativePopupFrame('success', c, a.images);
  assert.deepEqual(intro.images.map((i) => i.child), [1, 1, 1, 1, 0, 0, 0, 0]);
  assert.deepEqual(result.images.map((i) => i.child), [1, 1, 1, 1, 0, 0]);
  assert.deepEqual(intro.images.map((i) => [i.x, i.y]), [[8, 110], [121, 110], [8, 261], [121, 261], [6, 117], [6, 189], [229, 117], [229, 189]]);
  assert.deepEqual(result.images.map((i) => [i.x, i.y]), [[8, 155], [121, 155], [8, 234], [121, 234], [6, 162], [229, 162]]);
  assert.deepEqual(intro.raw_image_calls.filter((i) => i.angle === 180).map((i) => [i.x, i.y, i.anchor]), [[177, 264, 18], [232, 225, 18]]);
  assert.ok(intro.images.every((i) => i.alpha === 229 / 255)); assert.deepEqual(nativePopupFrame('failure', c, a.images), result);
});

test('Native center fills and divider keep their own dimensions, colors and alpha domains', fixture, () => {
  const c = contract(), a = art();
  for (const [popup, y, height] of [['intro', 117, 144], ['success', 162, 72], ['failure', 162, 72]]) {
    assert.deepEqual(nativePopupFrame(popup, c, a.images).fills, [
      { x: 13, y, w: 216, h: height, color: '#736d64', alpha: 0.9, composite: 'source-over' },
      { x: 47, y: y + 31, w: 146, h: 1, color: '#423e37', alpha: 1, composite: 'source-over' },
    ]);
  }
});

test('Popup oracle rejects invalid states and keys instead of treating them as a known result phase', fixture, () => {
  assert.throws(() => nativePopupGate(16, 'intro', -5), /popup domain/);
  assert.throws(() => nativePopupGate(0, 'play', -5), /popup domain/);
  assert.throws(() => nativePopupGate(0, 'intro', 2 ** 31), /signed popup key/);
  assert.throws(() => nativePopupFrame('play', contract(), art().images), /popup domain/);
  assert.throws(() => nativePopupText(0, 'intro', []));
});

test('Corrected painter call projection can match geometry, fills and alpha without retaining existing game defects', fixture, () => {
  const a = art(), expected = nativePopupFrame('intro', contract(), a.images);
  const painter = paintStub((ctx) => {
    for (const i of expected.images) { ctx.globalAlpha = i.alpha; ctx.drawImage(a.images[i.src][i.child], i.x, i.y); }
    for (const f of expected.fills) { ctx.globalAlpha = f.alpha; ctx.fillStyle = f.color; ctx.fillRect(f.x, f.y, f.w, f.h); }
  });
  const actual = webPopupContent(painter, {}, a, {}); assert.deepEqual(actual.images, expected.images); assert.deepEqual(actual.fills, expected.fills);
  assert.deepEqual(actual.fonts, []); // This is a call-box control, NOT transformed pixel equivalence.
});

test('Popup projection fails closed for new image/fill compositing, unknown art, scaling, filters and invalid alpha', fixture, () => {
  const a = art(), im = a.images[POP][0], project = (paint) => webPopupContent(paintStub(paint), {}, a, {});
  for (const paint of [(ctx) => ctx.drawImage(im, 0, 0), (ctx) => ctx.fillRect(0, 0, 1, 1)]) {
    assert.throws(() => project((ctx) => { ctx.globalCompositeOperation = 'lighter'; paint(ctx); }), /blending/);
    assert.throws(() => project((ctx) => { ctx.globalAlpha = NaN; paint(ctx); }), /alpha fraction/);
  }
  assert.throws(() => project((ctx) => ctx.drawImage({ ...im }, 0, 0)), /popup image only/);
  assert.throws(() => project((ctx) => ctx.drawImage(im, 0, 0, 1, 1, 0, 0, 2, 2)), /scaling/);
  assert.throws(() => project((ctx) => { ctx.filter = 'blur(2px)'; }), /filter/);
});

test('Actual parser extraction is hash-tracked and permits a future bank-selection implementation', () => {
  const source = 'function parseRoP3MiniTexts(json){return json.banks["t/T_MINI"];}';
  const a = extractPopupTextParser(source), b = extractPopupTextParser(source.replace('t/T_MINI', 't/T_TOUCH_MINI'));
  const json = { banks: { 't/T_MINI': 'keypad', 't/T_TOUCH_MINI': 'touch' } };
  assert.equal(a.parse(json), 'keypad'); assert.equal(b.parse(json), 'touch'); assert.notEqual(a.sha256, b.sha256);
  assert.throws(() => extractPopupTextParser('function renamed(){}'), /parser declaration/);
});

test('Popup audit covers declared domains, real host popup paths and synthetic VM returns without certifying unsealed parity', fixture, async () => {
  const r = await runPopupAudit(ROOT, { measureSource: false });
  assert.equal(r.status, 'INCOMPLETE'); assert.equal(r.full_minigame_parity, 'NOT_PROVEN'); assert.equal(r.tools_unchanged, true);
  assert.deepEqual(r.checks.map((c) => c.cases), [140, 13200, 48, 48, 48, 48, 48, 32, 27]); assert.equal(r.cases, 13639);
  assert.equal(r.mismatches, r.checks.reduce((n, c) => n + c.mismatches, 0));
  assert.equal(r.host_traces.filter((t) => t.target === 'intro').length, 13); assert.equal(r.host_traces.filter((t) => t.slot === 11 && t.target === 'success').length, 6);
  assert.equal(r.original_text.length, 2); assert.equal(r.original_art.length, 1); assert.equal(Object.keys(r.host_sha256).length, 12); // includes text/env seams and both real v6 delivery helpers
  // DrawPopUp @0x7ade8 `movne r7,#0xb` selects bank 0xb (t/T_TOUCH_MINI) because the
  // shipped build's _isTouchPhone (0xb3357) is 1 (pinned in rop3-parity-minigames):
  // the native popup text is the touch bank, so that is the zero-mismatch domain,
  // not the keypad bank 4 (move back only if a keypad build is targeted).
  for (const id of ['original-staged-text-control', 'popup-key-gate-control', 'popup-touch-text-bank', 'vm-exit-switch-control']) {
    assert.equal(r.checks.find((c) => c.id === id).mismatches, 0, id);
  }
  assert.match(r.not_checked.join(' '), /synthetic map/); assert.match(r.diagnostics.typography, /NOT compared/);
  // Do not assert that the current missing frame, wrong alpha or keypad-only choice persists.
  await assert.rejects(runPopupAudit(ROOT), /fresh process/);
});

test('Popup CLI rejects unknown switches and preserves existing evidence files', fixture, () => {
  const tool = resolve(ROOT, 'tools/rop-audit/rop3-popup-fast-audit.mjs');
  const bad = spawnSync(process.execPath, [tool, '--unknown'], { cwd: ROOT, encoding: 'utf8', windowsHide: true });
  assert.equal(bad.status, 2); assert.match(bad.stderr, /usage:/);
  const dir = mkdtempSync(join(tmpdir(), 'rop3-popup-audit-'));
  try {
    const output = join(dir, 'prior.json'); writeFileSync(output, 'preserve');
    const r = spawnSync(process.execPath, [tool, '--root', ROOT, '--output', output], { cwd: ROOT, encoding: 'utf8', windowsHide: true });
    assert.equal(r.status, 2); assert.match(r.stderr, /EEXIST/); assert.equal(readFileSync(output, 'utf8'), 'preserve');
  } finally {
    assert.ok(resolve(dir).startsWith(`${resolve(tmpdir())}${sep}rop3-popup-audit-`)); rmSync(dir, { recursive: true, force: true });
  }
});
