/** Pack-1 title PAINT faithful vs native (READ-ONLY job; src/ closed).
 *
 * Native: TitleFrame_Render @0x5de7c (+ drawTitleBack @0x5ddc0,
 * KeyPressed @0x5e1e8) in .analysis/rop4/native/libroomofprey1.arm32
 * (VA == file offset). Port: titleDrawList/titleLayout (src/render/title.js)
 * + titleOps wiring (src/app.js) + renderTitle (src/render/renderer.js).
 * NEVER opens images. Run alone: `node --test tests/rop1-title-paint-faithful.test.js`.
 *
 * Relation to committed tests (read as models, NOT edited, NOT duplicated):
 * - tests/title.test.js pins the PORT's titleDrawList geometry/order/blink.
 *   EVERY binary-word assertion below is NEW (title.test.js names no address).
 * - tests/title-audio-and-loader5.test.js (R21/R48/R49) pins INPUT + AUDIO
 *   (clip 8, 10-tick gate behaviour, loader-5). This file pins PAINT only;
 *   the gate/exit appear solely as the motion/state map with native words.
 * - tests/rop1-surface-census.test.js ranks title-paint-layout UNCOMPARED;
 *   this file closes that row (verdict: FAITHFUL).
 * - tests/boot-title-faithful.test.js is pack-2/3-only by construction.
 *
 * Verdict: FAITHFUL. Zero disagreements: same assets, positions, anchors,
 * alphas, order, blink, wrap, cadence, version-only (no badge/EA), cells not
 * container. Two documented nuances (both observably identical, NOT defects):
 * N1 the steady-cycle phase (native 1..41 vs port 0..40 paints the same
 * 41-frame multiset in the same order); N2 the exit immediate is loadWhat 4
 * (not the sibling packs' 5) while the port routes title-dismissed -> main
 * with no loadWhat concept (same visible five-row menu, clip 8 continuous).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  TITLE_FRAME_COUNT, TITLE_PROMPT, TITLE_VERSION, titleDrawList, titleLayout,
} from '../src/render/title.js';
import { directionParts } from '../src/resources/sprites.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(here, '..');
const words = JSON.parse(fs.readFileSync(
  path.join(here, 'fixtures', 'rop1-title-paint-faithful', 'native-words.json'), 'utf8'));
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey1.arm32'));
const u32 = (addr) => BIN.readUInt32LE(addr);
const cstr = (addr) => {
  const end = BIN.indexOf(0, addr);
  return BIN.subarray(addr, end);
};

/* ---------------- fixture cross-check (doc drift fails) ---------------- */

test('fixture names the native render and carries zero disagreements', () => {
  assert.equal(words.native_render, 'TitleFrame_Render @0x5de7c (ARM, libroomofprey1.arm32; VA == file offset)');
  assert.deepEqual(words.disagreements, []);
  assert.equal(words.parity_gate.split(' ')[0], 'ABSENT');
});

/* ---------------- native draw-list words, one per address ---------------- */

test('native sprite origin: x = CX+3, y = CY-10 (port 123,190)', () => {
  assert.equal(u32(0x5ded0), 0xe2877003); // add r7,r7,#3 @0x5ded0
  assert.equal(u32(0x5ded4), 0xe249a00a); // sub sl,sb,#0xa @0x5ded4
  assert.deepEqual({ ...titleLayout.spriteOrigin }, { x: 123, y: 190 });
});

test('native background: i/RTBP at (CX, CY+5+(CY>>2)) = (120,255) anchor 0x12, opaque', () => {
  assert.equal(u32(0x5dde0), 0xe2837005); // add r7,r3,#5 @0x5dde0
  assert.equal(u32(0x5dde4), 0xe0877143); // add r7,r7,r3,asr#2 @0x5dde4
  assert.equal(u32(0x5de1c), 0xa00000a); // beq -> opaque 0x341f8 arm when arg == 0xff
  assert.equal(u32(0x5de28), 0xe3a0c012); // mov ip,#0x12 (anchor) @0x5de28
  assert.deepEqual(
    { record: titleLayout.background.record, x: 120, y: 255, anchor: 0x12 },
    { record: 'i/RTBP', x: titleLayout.background.x, y: titleLayout.background.y, anchor: titleLayout.background.anchor },
  );
  // Literals both exist exactly once in .rodata (pack-1 spellings with underscore).
  const count = (n) => BIN.toString('latin1').split(n).length - 1;
  assert.equal(count('i/RTBP'), 1);
  assert.equal(count('s/RMT'), 1);
  assert.equal(count('s/RPA'), 1);
  assert.equal(count('s/RCT'), 1);
});

test('native flash arms: frames 4/10/13 at alpha 30, frame 7 at alpha 130 (port frameDirects identical)', () => {
  assert.equal(u32(0x5dec4), 0xe3a0001e); // mov r0,#0x1e (alpha 30) @0x5dec4
  assert.equal(u32(0x5df10), 0xe3a00082); // mov r0,#0x82 (alpha 130) @0x5df10
  assert.equal(u32(0x5df74), 0xe2491009); // sub r1,sb,#9 -> 191 @0x5df74
  assert.equal(u32(0x5df90), 0xe249103e); // sub r1,sb,#0x3e -> 138 @0x5df90
  assert.equal(u32(0x5df9c), 0xe1a03005); // mov r3,r5 (index = counter = 4 in this arm) @0x5df9c
  assert.equal(u32(0x5e15c), 0xe249102c); // sub r1,sb,#0x2c -> 156 @0x5e15c
  assert.equal(u32(0x5e180), 0xe2891064); // add r1,sb,#0x64 -> 300 @0x5e180
  assert.equal(u32(0x5df2c), 0xe2891037); // add r1,sb,#0x37 -> 255 @0x5df2c
  assert.equal(u32(0x5df48), 0xe2891002); // add r1,sb,#2 -> 202 @0x5df48
  assert.equal(u32(0x5df24), 0xe3a0c010); // mov ip,#0x10 (anchor) @0x5df24
  const f4 = titleDrawList(4).filter((o) => o.op === 'image' && o.alpha === 30 / 255);
  assert.deepEqual(f4.map((o) => [o.index, o.x, o.y, o.anchor]), [[3, 123, 191, 0x10], [4, 123, 138, 0x10]]);
  const f7 = titleDrawList(7).filter((o) => o.op === 'image' && o.alpha === 130 / 255);
  assert.deepEqual(f7.map((o) => [o.index, o.x, o.y, o.anchor]), [[3, 123, 255, 0x10], [4, 123, 202, 0x10]]);
  assert.deepEqual(titleDrawList(10).filter((o) => o.op === 'image').map((o) => [o.index, o.x, o.y]),
    [[3, 123, 156], [5, 120, 350]]);
  assert.deepEqual(titleDrawList(13).filter((o) => o.op === 'image').map((o) => [o.index, o.x, o.y]),
    [[4, 123, 300], [5, 120, 350]]);
});

test('native sprite calls: seq 2 @30, seq 1 @130, seq 0 opaque, all dir 1 (port order + alphas match)', () => {
  assert.equal(u32(0x5def0), 0xe3a01002); // mov r1,#2 (seq2) @0x5def0
  assert.equal(u32(0x5def4), 0xe3a02001); // mov r2,#1 (dir1) @0x5def4
  assert.equal(u32(0x5dfd8), 0xe3a01001); // mov r1,#1 (seq1) @0x5dfd8
  assert.equal(u32(0x5dffc), 0xe3a01000); // mov r1,#0 (seq0) @0x5dffc
  assert.equal(u32(0x5e000), 0xe3a02001); // mov r2,#1 (dir1) @0x5e000
  for (const f of [0, 4, 7, 10, 13]) {
    assert.deepEqual(titleDrawList(f).filter((o) => o.op === 'sprite').map((o) => [o.seq, o.alpha]),
      [[2, 30 / 255], [1, 130 / 255], [0, 1]], `frame ${f} sprite order/alphas`);
  }
  // Full per-frame op order (native: directs-30, seq2, directs-130, seq1, seq0, version, prompt?, bar, corner).
  const kinds = (f) => titleDrawList(f).map((o) => o.op);
  assert.deepEqual(kinds(0), ['sprite', 'sprite', 'sprite', 'text', 'text', 'image', 'corner']);
  assert.deepEqual(kinds(4), ['image', 'image', 'sprite', 'sprite', 'sprite', 'text', 'text', 'image', 'corner']);
  assert.deepEqual(kinds(7), ['sprite', 'image', 'image', 'sprite', 'sprite', 'text', 'text', 'image', 'corner']);
  assert.deepEqual(kinds(10), ['image', 'sprite', 'sprite', 'sprite', 'text', 'text', 'image', 'corner']);
  assert.deepEqual(kinds(13), ['image', 'sprite', 'sprite', 'sprite', 'text', 'text', 'image', 'corner']);
});

test('native texts: version 1.0.0 #999999 at (120,250), prompt #AC0012 at (120,300), width 1000 centered', () => {
  assert.equal(cstr(0x6e998).toString(), '1.0.0');
  assert.equal(u32(0x5e01c), 0xe3a00099); // mov r0,#0x99 (colour) @0x5e01c
  assert.equal(u32(0x5e03c), 0xe08aa14a); // add sl,sl,sl,asr#2 (y = 200+50 = 250) @0x5e03c
  assert.equal(u32(0x5e054), 0xe3a09ffa); // mov sb,#0x3e8 (width 1000) @0x5e054
  assert.equal(u32(0x5e09c), 0xe3a000ac); // mov r0,#0xac (prompt colour) @0x5e09c
  assert.equal(u32(0x5e0a4), 0xe3a02012); // mov r2,#0x12 (-> 0xAC0012) @0x5e0a4
  assert.equal(u32(0x5e080), 0xe3a0000d); // mov r0,#0xd (x13) @0x5e080
  assert.equal(u32(0x5e090), 0xe353000c); // cmp r3,#0xc (hide iff post%13==12) @0x5e090
  assert.equal(BIN.readUInt32LE(0x5e1b0), 0x4ec4ec4f); // divide-by-13 magic literal
  const nativePrompt = new TextDecoder('euc-kr').decode(cstr(0x6e9a0));
  assert.equal(TITLE_PROMPT, nativePrompt);
  assert.equal(TITLE_VERSION, '1.0.0');
  const v = titleDrawList(0).find((o) => o.id === 'version');
  const p = titleDrawList(0).find((o) => o.id === 'prompt');
  assert.deepEqual([v.x, v.y, v.color], [120, 250, '#999999']);
  assert.deepEqual([p.x, p.y, p.color], [120, 300, '#ac0012']);
  for (const f of [11, 24, 37]) {
    assert.deepEqual(titleDrawList(f).filter((o) => o.op === 'text').map((o) => o.id), ['version'],
      `frame ${f}: prompt hidden iff (frame+1)%13==12, the post-increment rule`);
  }
});

test('native bar + corner: s/RMT[5] at (120,350) anchor 0x11; s/RPA at (239,1) anchor 0x21', () => {
  assert.equal(u32(0x5e0e8), 0xe3a0c011); // mov ip,#0x11 @0x5e0e8
  assert.equal(u32(0x5e0ec), 0xe2822014); // add r2,r2,#0x14 (s/RMT group) @0x5e0ec
  assert.equal(u32(0x5e0f0), 0xe3a03005); // mov r3,#5 (bar child) @0x5e0f0
  assert.equal(u32(0x5e104), 0xe3a01001); // mov r1,#1 (corner y) @0x5e104
  assert.equal(u32(0x5e10c), 0xe2400001); // sub r0,r0,#1 (corner x = W-1) @0x5e10c
  assert.equal(u32(0x5e110), 0xe3a03021); // mov r3,#0x21 (anchor) @0x5e110
  assert.deepEqual(
    { index: titleLayout.bar.index, x: titleLayout.bar.x, y: titleLayout.bar.y, anchor: titleLayout.bar.anchor },
    { index: 5, x: 120, y: 350, anchor: 0x11 },
  );
  assert.deepEqual(
    { record: titleLayout.corner.record, x: titleLayout.corner.x, y: titleLayout.corner.y, anchor: titleLayout.corner.anchor },
    { record: 's/RPA', x: 239, y: 1, anchor: 0x21 },
  );
  // No version badge, no EA mark, no PRESS art on either side (packs 2/3 have
  // badges; pack 1 must not gain one). kinds stay within the native four.
  for (let f = 0; f < TITLE_FRAME_COUNT; f++) {
    for (const op of titleDrawList(f)) {
      assert.ok(['image', 'sprite', 'text', 'corner'].includes(op.op), `frame ${f}: no badge/EA op`);
      assert.ok(!/grade|press|ea/i.test(JSON.stringify(op)), `frame ${f}: no badge/EA payload`);
    }
  }
});

/* ---------------- no sibling rules: parity gate / tables / cadence ---------------- */

test('pack 1 has NO even-tick gate and NO jump table in the title path (PC+8 applied, none present)', () => {
  const range = (lo, hi) => {
    const out = [];
    for (let a = lo; a < hi; a += 4) out.push(BIN.readUInt32LE(a));
    return out;
  };
  const render = range(0x5de7c, 0x5e120);
  const key = range(0x5e1e8, 0x5e230);
  const isTst = (w) => ((w >>> 26) & 0x3) === 0 && ((w >>> 21) & 0xf) === 8;
  const isAddlsPc = (w) => (w & 0x0ffffff0) === 0x009ff100;
  for (const [name, arr] of [['render', render], ['key', key]]) {
    assert.equal(arr.filter(isTst).length, 0, `${name}: no tst (pack-2 @0x38718 gate has no pack-1 counterpart)`);
    assert.equal(arr.filter(isAddlsPc).length, 0, `${name}: no addls-pc table (no PC+8 DEFAULT to misread)`);
  }
  assert.equal(TITLE_FRAME_COUNT, 41);
  // Cadence: pack-1 menu timer is 20fps -> 50ms, same shape as pack 2.
  assert.equal(u32(0x56760), 0xe3a00014); // MyTimer_setFrameRateMenu mov r0,#0x14 @0x56760
});

test('s/RCT cells: 3 seqs x 41 frames paired with s/RMT; every tick paints new cells (no gate to skip)', () => {
  const sprites = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets', 'sprites.json'), 'utf8'));
  const rct = sprites.sprites.find((s) => s.name === 's/RCT');
  assert.equal(rct.status, 'parsed-exact-eof');
  assert.equal(rct.imageGroup, 's/RMT');
  assert.deepEqual(rct.parsed.sequences.map((s) => s.frameCount), [41, 41, 41]);
  const cells = (seq, frame) => directionParts(rct, seq, frame, 1).map((p) => [p.image, p.x, p.y]);
  assert.deepEqual(cells(2, 4), [[2, -87, -97]]);
  assert.deepEqual(cells(0, 0), [[1, -80, -110]]);
  assert.deepEqual(cells(0, 1), [[0, -69, -107]]);
  assert.notDeepEqual(cells(0, 0), cells(0, 1), 'cells advance on consecutive frames (ungated)');
  for (let f = 0; f < 41; f++) {
    for (const s of [0, 1, 2]) directionParts(rct, s, f, 1); // never out-of-range, never resets
  }
  // The port paints CELLS (part blits), never the raw container (pack-3 lesson).
  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  assert.ok(appSrc.includes('directionParts(rct, op.seq, frame, 1)'), 'titleOps resolves sprite ops to s/RCT cells');
  assert.ok(appSrc.includes('x: titleLayout.spriteOrigin.x'), 'cells paint at the native origin');
  const rendSrc = fs.readFileSync(path.join(ROOT, 'src', 'render', 'renderer.js'), 'utf8');
  assert.ok(rendSrc.includes('this.drawSpriteParts(spriteImages[index], op.parts, op.x, op.y, op.alpha, true)'));
  assert.ok(rendSrc.includes('this.drawAnchored(group[op.index], op.x, op.y, op.anchor, op.alpha, true)'));
});

/* ---------------- motion/state map + exit ---------------- */

test('motion map: no motion byte; gated -> any-key/tap -> menu via loadWhat 4 (native word pinned)', () => {
  assert.equal(u32(0x5e1f8), 0xe3530009); // cmp r3,#9 (gate) @0x5e1f8
  assert.equal(u32(0x5e200), 0xca000000); // bgt -> live past counter 9 @0x5e200
  assert.equal(u32(0x5e224), 0xe3a00004); // mov r0,#4 (exit loadWhat) @0x5e224
  // fix means: if this word ever reads 5, pack 1 was overwritten with a
  // sibling pack's exit (packs 2/3 use 5); both reach the main menu (NF2),
  // so the defect would be word-level, invisible, and still must be fixed.
  assert.equal(words.exit.word, '0xe3a00004 (mov r0,#4 @0x5e224)');
});

/* ---------------- phone-case blindness (pinned, not fixed here) ---------------- */

test('phone cases cannot catch a title-paint defect (presence-only oracles)', () => {
  const cases = fs.readFileSync(path.join(ROOT, 'tests', 'headless', 'cases.mjs'), 'utf8');
  assert.ok(cases.includes('lit > 200'), 'boot-title oracle is nonblank-canvas presence');
  for (const token of ['titleDrawList', 'directionParts', 's/RMT', 'TITLE_PROMPT']) {
    assert.equal(cases.includes(token), false, `cases.mjs never names paint geometry (${token})`);
  }
  // Blindness name: PRESENT IS NOT FAITHFUL — any arrangement of cells at
  // any positions with any blink passes lit-pixels + status-text + control-mounted.
});
