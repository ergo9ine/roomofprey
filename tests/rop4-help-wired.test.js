/** RoP4 HELP FRAME (2,25) wired: proof for src/render/rop4/help.js +
 *  src/ui/rop4/help.js — 17 pages, five topic tabs, group paging, the staged
 *  df2131_0 illustration, the t_ko header/body texts, close.
 *
 *  Staged bytes proven by size + sha256 and pixel COUNTS only (NO image is
 *  opened/viewed anywhere — hard rule). Native words read from
 *  libroomofprey4.arm32 (VA == file offset); scene-21 cells re-walked from
 *  the df1882_0 record; texts proven against the committed decodeTextBank.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

import {
  buildRoP4HelpPage,
  paintRoP4HelpPage,
  hitRoP4Help,
  roP4HelpTabPages,
  roP4HelpTexts,
  ROP4_HELP_FRAME,
  ROP4_HELP_PAGES,
  ROP4_HELP_TABS_PER_VIEW,
  ROP4_HELP_TEXT_BASES,
  ROP4_HELP_COLORS_ROP4,
  ROP4_HELP_ILLUSTRATION_ROP4,
  HELP_SCENE21_BLOBS,
} from '../src/render/rop4/help.js';
import { createRoP4HelpController, ROP4_HELP_DISPATCH } from '../src/ui/rop4/help.js';
import { decodeTextBank } from '../src/render/rop4/font.js';
import { UISCENE_BLOB_ROP4 } from '../src/render/rop4/controls.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const BLOB = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records', '0980-e7806031.bin'));
const IMG = path.join(ROOT, 'public', 'assets4', 'images');
const DATA = path.join(ROOT, 'public', 'assets4', 'data');
const u32 = (va) => BIN.readUInt32LE(va);
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const BANK = decodeTextBank(new Uint8Array(fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records', '2205-7c9e4dd2.bin'))), { name: 't_ko', encoding: 'utf16be' }).strings;

function walkComp(off) {
  const cl = BLOB.readUInt8(off);
  const label = BLOB.subarray(off + 1, off + 1 + cl).toString('latin1').replace(/\0.*$/, '');
  const p = off + 1 + cl;
  const nf = BLOB.readUInt8(p + 8);
  const frames = [];
  for (let f = 0; f < nf; f += 1) {
    frames.push({ dx: BLOB.readInt16LE(p + 9 + f * 8), dy: BLOB.readInt16LE(p + 9 + f * 8 + 2), w: BLOB.readInt16LE(p + 9 + f * 8 + 4), h: BLOB.readInt16LE(p + 9 + f * 8 + 6) });
  }
  return { label, x: BLOB.readInt16LE(p), y: BLOB.readInt16LE(p + 2), wp: BLOB.readUInt8(p + 4), hp: BLOB.readUInt8(p + 5), art: BLOB.readUInt8(p + 6), frames };
}

function fakeCtx(w, h) {
  const data = new Uint8ClampedArray(w * h * 4);
  const state = { put: 0, drawnPixels: 0, data };
  return {
    width: w, height: h, state,
    createImageData(cw, ch) { return { width: cw, height: ch, data: new Uint8ClampedArray(cw * ch * 4) }; },
    putImageData(img, x, y) {
      state.put += 1;
      for (let r = 0; r < img.height; r += 1) {
        for (let c = 0; c < img.width; c += 1) {
          const dx = x + c; const dy = y + r;
          if (dx < 0 || dy < 0 || dx >= w || dy >= h) continue;
          const si = (r * img.width + c) * 4; const di = (dy * w + dx) * 4;
          data[di] = img.data[si]; data[di + 1] = img.data[si + 1];
          data[di + 2] = img.data[si + 2]; data[di + 3] = img.data[si + 3];
          if (img.data[si + 3] > 127) state.drawnPixels += 1;
        }
      }
    },
  };
}

/* ---------------------------- 1. native words ---------------------------- */

test('help: CreateFrame arms, page count, illustration load and text bases pin to the binary', () => {
  assert.equal(u32(0x97140), 0xe3510004, 'SelectSystemMenu bound @0x97140 (Help row reaches frame 25)');
  assert.equal(branchTarget(0x98018), 0x983b8, 'frame 25 slot @0x98018 -> @0x983b8');
  assert.equal(branchTarget(0x983cc), 0x9f8f8, 'bl Help::Help @0x983cc');
  assert.equal(branchTarget(0x980fc), 0x98170, 'scene slot @0x980fc -> @0x98170');
  assert.equal(u32(0x98174), 0xe3a01015, 'mov r1,#0x15 @0x98174 (Scene 21 21_HELP_CONTACT)');
  assert.equal(u32(0x9f728), 0xe3a03011, 'mov r3,#0x11 @0x9f728 (17 pages)');
  assert.equal(u32(0x9f72c), 0xe3a02005, 'mov r2,#5 @0x9f72c (5 topic tabs per view)');
  assert.equal(u32(0x9f81c), 0xe3a01e85, 'mov r1,#0x850 @0x9f81c');
  assert.equal(u32(0x9f824), 0xe2811003, 'add r1,#3 (0x853 = 2131 df2131_0) @0x9f824');
  assert.equal(branchTarget(0x9f828), 0x9ea64, 'bl LoadGbmMerger @0x9f828');
  assert.equal(u32(0x9f2c0), 0xe280006a, 'add r0,#0x6a @0x9f2c0 (header text base)');
  assert.equal(branchTarget(0x9f2c4), 0x77748, 'bl GetText @0x9f2c4');
  assert.equal(u32(0x9f368), 0xe280007c, 'add r0,#0x7c @0x9f368 (body text base)');
  assert.equal(branchTarget(0x9f36c), 0x77748, 'bl GetText @0x9f36c');
  assert.equal(u32(0x9f434), 0xe3a0e02f, "mov lr,#0x2f '/' @0x9f434 (page indicator)");
  assert.equal(branchTarget(0x9f4cc), 0x7d9e4, 'bl draw @0x9f4cc');
  for (const [va, col] of [[0x9f5e4, 0x00645a4e], [0x9f5e8, 0x00222222], [0x9f5ec, 0x00948b7f], [0x9f5f0, 0xffff5838]]) {
    assert.equal(u32(va), col, `literal @0x${va.toString(16)}`);
  }
  assert.equal(branchTarget(0x9f5d4 - 8 + 8), 0x9e63c, 'bl SP_Draw @0x9f5d4 (illustration blit)');
  // onReleasedComponent @0x9ee34 PC+8 table.
  assert.equal(u32(0x9ee3c), 0xe2413003, 'sub r3,r1,#3 @0x9ee3c');
  assert.equal(u32(0x9ee4c), 0xe353000b, 'cmp r3,#0xb @0x9ee4c');
  assert.equal(u32(0x9ee50), 0x908ff103, 'addls pc,pc,r3,lsl#2 @0x9ee50 (base @0x9ee58)');
  assert.equal(branchTarget(0x9ee58), 0x9ef3c, 'comp 3 (back) -> @0x9ef3c');
  assert.equal(branchTarget(0x9ee60), 0x9ef8c, 'comp 5 (next) -> @0x9ef8c');
  assert.equal(branchTarget(0x9ee64), 0x9ef8c, 'comp 6 (prev) -> @0x9ef8c');
  assert.equal(branchTarget(0x9ee68), 0x9efc4, 'comp 7 (tnextp) -> @0x9efc4');
  assert.equal(branchTarget(0x9ee6c), 0x9f00c, 'comp 8 (tprep) -> @0x9f00c');
  assert.equal(branchTarget(0x9ee70), 0x9ee8c, 'comp 9 (tab 0) -> @0x9ee8c');
  assert.equal(branchTarget(0x9ee84), 0x9ef3c, 'comp 14 (close) -> @0x9ef3c');
  assert.equal(branchTarget(0x9ef58 - 8 + 8), 0x97bc8, 'bl ChangeFrame @0x9ef58 (3,0 pop)');
  assert.equal(ROP4_HELP_FRAME.ctor, 0x9f8f8);
  assert.equal(ROP4_HELP_FRAME.uiScene, '21_HELP_CONTACT');
});

/* ----------------------------- 2. blob re-walk ----------------------------- */

test('help: scene-21 blob cells re-walk from df1882_0 and the rects ride the LIVE halves (+200/+120)', () => {
  assert.equal(UISCENE_BLOB_ROP4.record, 'df1882_0');
  const scOffset = 0x4696;
  const scNameLen = BLOB.readUInt8(scOffset);
  assert.equal(BLOB.subarray(scOffset + 1, scOffset + 1 + scNameLen).toString('latin1'), '21_HELP_CONTACT\0');
  for (const [comp, off] of [[3, 18155], [4, 18184], [5, 18202], [6, 18230], [7, 18257], [8, 18288], [9, 18318], [10, 18344], [11, 18370], [12, 18396], [13, 18422], [14, 18448], [15, 18478], [16, 18507]]) {
    const w = walkComp(off);
    const cell = HELP_SCENE21_BLOBS.comps[comp];
    assert.equal(w.label, cell.label, `comp ${comp} label`);
    assert.equal(cell.at, off, `comp ${comp} at-offset`);
    assert.deepEqual({ x: w.x, y: w.y, wp: w.wp, hp: w.hp, art: w.art }, { x: cell.x, y: cell.y, wp: cell.wp, hp: cell.hp, art: cell.art }, `comp ${comp} cell`);
    if (cell.frame) assert.deepEqual(w.frames[0], { ...cell.frame }, `comp ${comp} frame 0`);
  }
  const small = buildRoP4HelpPage({ w: 400, h: 240 });
  const big = buildRoP4HelpPage({ w: 800, h: 480 });
  assert.equal(small.comps.find((c) => c.comp === 5).rect.x, 97 + 15 + 200, 'btn_next at (312,146,27,31) at 400x240');
  assert.equal(big.comps.find((c) => c.comp === 5).rect.x - small.comps.find((c) => c.comp === 5).rect.x, 200);
  assert.equal(big.tabs[0].rect.y - small.tabs[0].rect.y, 120);
  assert.throws(() => buildRoP4HelpPage({}), /LIVE display halves/);
});

/* -------------------------- 3. pages, tabs, paging -------------------------- */

test('help: 17 pages, five tabs per view, group paging with clamps, indicator (page+1)/17', () => {
  assert.equal(ROP4_HELP_PAGES, 17);
  assert.equal(ROP4_HELP_TABS_PER_VIEW, 5);
  const v0 = roP4HelpTabPages(0);
  assert.equal(v0.group, 0);
  assert.equal(v0.groups, 4, 'ceil(17/5) — last window holds pages 15/16 only');
  assert.deepEqual(v0.pages.map((t) => t.page), [0, 1, 2, 3, 4]);
  assert.deepEqual(roP4HelpTabPages(16).pages.map((t) => t.page), [15, 16, null, null, null], 'window 3 holds pages 15/16, tabs 2..4 deactivated');
  assert.throws(() => roP4HelpTabPages(17), /0\.\.16/);
  assert.equal(ROP4_HELP_TEXT_BASES.header, 0x6a);
  assert.equal(ROP4_HELP_TEXT_BASES.body, 0x7c);

  const fired = [];
  const ctl = createRoP4HelpController({
    bank: BANK,
    sfx: (id) => fired.push(id),
    changeFrame: (v, s) => fired.push(['frame', v, s]),
  });
  const tap = (x, y) => ctl.tap(x, y, { w: 400, h: 240 });

  // Paging clamps at the edges (no pinned wrap arm @0x9ef8c).
  const pageRect = buildRoP4HelpPage({ w: 400, h: 240 }).comps;
  const next = pageRect.find((c) => c.comp === 5).rect; // (312,146,27,31)
  const prev = pageRect.find((c) => c.comp === 6).rect; // (74,146,27,31)
  let at = (r) => tap(r.x + 4, r.y + 4);
  for (let i = 0; i < 20; i += 1) assert.equal(at(next).page, Math.min(16, i + 1 < 17 ? i + 1 : 16));
  assert.equal(ctl.snapshot().page, 16, 'clamped at the last page');
  assert.equal(at(next).clamped, true);
  for (let i = 0; i < 20; i += 1) at(prev);
  assert.equal(ctl.snapshot().page, 0, 'clamped at the first page');
  assert.equal(at(prev).clamped, true);
  assert.ok(fired.includes(1622), 'page steps play SFX 1622 @0x9ef8c');

  // Tabs: page 2 by tab 2 (SFX 1618 @0x9ee8c arm).
  const tabPlan = buildRoP4HelpPage({ w: 400, h: 240, page: 0 });
  const tab2 = tabPlan.tabs[2];
  assert.equal(tab2.comp, 11);
  assert.equal(tab2.rect.x, -9 - 1 + 200, 'list03 rect (190,48,28,30)');
  assert.equal(tap(tab2.rect.x + 4, tab2.rect.y + 4).action, 'tab');
  assert.equal(ctl.snapshot().page, 2);
  assert.ok(fired.includes(1618));

  // Tab-group fwd/back (silent — no SFX arm pinned @0x9efc4/@0x9f00c).
  const group7 = tabPlan.comps.find((c) => c.comp === 7).rect; // (282,46,32,33)
  const g = tap(group7.x + 2, group7.y + 2);
  assert.equal(g.action, 'tab-group');
  assert.equal(g.window, 1);
  assert.equal(ctl.snapshot().page, 5, 'forward lands on the next window first page');
  const beforeSfx = fired.length;
  const group8 = tabPlan.comps.find((c) => c.comp === 8).rect; // (95,47,32,32)
  tap(group8.x + 2, group8.y + 2);
  assert.equal(ctl.snapshot().page, 0, 'back returns to window 0');
  assert.equal(fired.length, beforeSfx, 'the tab-group arms play NOTHING (unsilent)');
  assert.equal(tap(group8.x + 2, group8.y + 2).clamped, true, 'window clamp at 0');

  // Close/back -> ChangeFrame(3,0).
  const close = tabPlan.comps.find((c) => c.comp === 14).rect; // (311,0,31,31)
  const rec = tap(close.x + 2, close.y + 2);
  assert.equal(rec.action, 'close');
  assert.deepEqual([...rec.changeFrame], [3, 0]);
  assert.equal(rec.dispatch, ROP4_HELP_DISPATCH.close);
  // The indicator carries the slash id and the /17 form.
  assert.equal(ctl.plan({ w: 400, h: 240 }).indicator.text, '1/17');
  assert.equal(ctl.plan({ w: 400, h: 240 }).indicator.slash, 0x2f);
  // Deactivated tabs take no tap: window 3 tab 1 (page 16+1 > 16) -> null page.
  const win3 = buildRoP4HelpPage({ w: 400, h: 240, page: 16 });
  assert.equal(win3.tabs[1].deactivated, false);
  assert.equal(win3.tabs[2].deactivated, true);
  assert.equal(hitRoP4Help(win3, win3.tabs[2].rect.x + 2, win3.tabs[2].rect.y + 2), null, 'a past-total tab is not hit at all');
});

/* ---------------------------- 4. texts from the bank ---------------------------- */

test('help: header/body texts come from the t_ko tables — ids 0x6a/0x7c + page, staged provenance, no invented strings', () => {
  const staged = JSON.parse(fs.readFileSync(path.join(DATA, 't_ko.json'), 'utf8'));
  assert.deepEqual(staged.strings, [...BANK], 'the staged bank IS the committed decode');
  for (let page = 0; page < 17; page += 1) {
    const t = roP4HelpTexts(page, BANK);
    assert.equal(t.header.id, 0x6a + page);
    assert.equal(t.body.id, 0x7c + page);
    assert.equal(t.header.text, BANK[0x6a + page], `page ${page} header`);
    assert.equal(t.body.text, BANK[0x7c + page], `page ${page} body`);
    assert.ok(t.header.text.length > 0 && t.body.text.length > 0);
  }
  assert.equal(roP4HelpTexts(0, BANK).header.text, '게임 소개');
  assert.equal(roP4HelpTexts(1, BANK).header.text, '조작 방식 : 터치 (1)');
  assert.equal(roP4HelpTexts(16, BANK).header.text, '청소년 요금제');
  // No bank handed in: ids carried, text FAILS CLOSED BY NAME (never invented).
  const noBank = roP4HelpTexts(3, null);
  assert.equal(noBank.header.text, null);
  assert.match(noBank.header.failClosed, /UNKNOWN-ui-string-109|UNKNOWN-ui-string-\d+ .*no invented string/);
});

/* ------------------------- 5. illustration: paint + 0 px ------------------------- */

test('help: df2131_0 staged byte-verified, paints its opaque-pixel COUNT on the live halves; unstaged canvas paints 0', () => {
  const raw = new Uint8Array(fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records', '1258-e9541b25.bin')));
  assert.equal(raw.length, 9086);
  assert.equal(sha256(raw), '6201c9ed1754203401f79983b61d6ea5188ca6eed60e2b19bcdc27ca28661e73', 'record dump sha == manifest sha');
  const doc = JSON.parse(fs.readFileSync(path.join(IMG, 'df2131_0.json'), 'utf8'));
  assert.deepEqual(doc.record, {
    index: 1258, hash: 'e9541b25', size: 9086,
    sha256: '6201c9ed1754203401f79983b61d6ea5188ca6eed60e2b19bcdc27ca28661e73',
  }, 'staged provenance == the manifest record');
  assert.equal(doc.children.length, 1, 'ONE 226x80 child');
  assert.equal(doc.children[0].w, ROP4_HELP_ILLUSTRATION_ROP4.w);
  assert.equal(doc.children[0].h, ROP4_HELP_ILLUSTRATION_ROP4.h);

  const plan = buildRoP4HelpPage({ w: 400, h: 240 });
  assert.deepEqual({ ...plan.illustration.at }, { x: 200 - 93, y: 120 - 27 }, 'the centring anchor (W>>1)-93,(H>>1)-27 at 400x240');
  const big = buildRoP4HelpPage({ w: 800, h: 480 });
  assert.deepEqual({ ...big.illustration.at }, { x: 400 - 93, y: 240 - 27 }, 'the anchor follows the LIVE halves');

  // Blank canvas: no records handed in -> 0 px, everything named, nothing invented.
  const blank = fakeCtx(400, 240);
  const r0 = paintRoP4HelpPage(blank, plan, null);
  assert.equal(r0.paintedPixels, 0, 'blank canvas 0');
  assert.equal(blank.state.drawnPixels, 0);
  assert.ok(r0.failClosedNames.some((n) => /df2131_0/.test(n)), 'the missing illustration is NAMED');
  assert.ok(r0.failClosedNames.some((n) => /listbg|04_c_back|btn_next/.test(n)), 'unstaged chrome is NAMED');

  // Staged record: opaque pixel COUNT > 0 (pixel counting, no image viewing).
  const filled = fakeCtx(400, 240);
  const r1 = paintRoP4HelpPage(filled, plan, { records: { df2131_0: doc } });
  assert.ok(r1.paintedPixels > 0, 'the staged illustration paints pixels');
  assert.equal(r1.paintedPixels, filled.state.drawnPixels, 'receipt count == what the canvas saw');
  assert.equal(r1.painted[0].record, 'df2131_0');
});
