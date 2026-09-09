/** RoP4 timeline frame WIRED: model (src/game/rop4/timeline4.js) + paint
 *  (src/render/rop4/timeline.js) + touch (src/ui/rop4/timeline.js) against
 *  the native Timeline frame (2,14) contract (timeline-qte-faithful.md §1):
 *  the 165-word bank at gd+0x16b8 (row*5+col, -1 locked, >=0 a
 *  CSVData::Set_TimeLine index @0x90f70/@0x90fa4), the 5 tabs [1,2,0,4,6]
 *  locked by gd+0x58+tab (@0x901fc, writer @0x9019c via op28 SetHeroChar
 *  tail @0x901f8), the page at 5 live-anchored rows (x = trunc(W/2)-92
 *  @0xcbf10/@0xcbf20, text y 58 @0xcbea0, marker y 66 @0xcbe9c, pitch 23
 *  @0xcbf68), paging +/-6 clamped 0..27 (comps 11/105 @0xcb824/@0xcb968/
 *  @0xcb838/@0xcb97c, SFX 1622), row selects writing the sel register =
 *  row*5+col with the detail flag @0xcb758-@0xcb794, the detail box at
 *  (W/2-100, H/2+77/93) @0xcc654-@0xcc6b4 reading line 1 through the PROVEN
 *  room-name join (@0xcc64c/@0xcc658/@0xcc664) and line 2 the event dsc
 *  (@0xcc6a8), and close (state 0xe @0xcb900, SFX 1618 @0xcb928/@0xcb940)
 *  to the host back.
 *
 *  Proofs: every anchored pair shifts EXACTLY (+200,+120) 400x240 ->
 *  800x480 (row x, detail box — the 58/66/pitch-23 Ys are CONSTANT-RAM and
 *  must NOT move); a bank with rows set for chars 1 and 4 shows them under
 *  tabs 0 and 3 only; pages clamp at 0 and 27; a locked tab tap is refused;
 *  a row tap sets the detail flag and repaints the two lines; the model
 *  round-trips (set/get/reset, select latch); the scene-10 blob table is
 *  re-walked byte-exact from record df1882_0 (106 comps, exact EOF); the
 *  blank canvas scores 0 (nothing is staged for this frame, every surface
 *  fails closed BY NAME). No image is opened; no browser run; no git.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

import {
  ROP4_TIMELINE_ROWS,
  ROP4_TIMELINE_TOTAL,
  ROP4_TIMELINE_LOCKED,
  ROP4_TIMELINE_CHAR_IDS,
  makeTimelineBank,
  makeTimelineSwitches,
  setTimeLineData,
  getTimeLineData,
  resetTimeLineData,
  setTimeCharOn,
  getTimeCharOn,
  getTimeLineCharIdx,
  getCharTimeLineIdx,
  clampTimelinePage,
} from '../src/game/rop4/timeline4.js';
import {
  buildRoP4TimelinePage,
  paintRoP4TimelinePage,
  hitRoP4Timeline,
  TIMELINE_SCENE10_BLOBS,
  ROP4_TIMELINE_LAYOUT,
  ROP4_TIMELINE_TOUCH,
} from '../src/render/rop4/timeline.js';
import { createRoP4TimelineController, ROP4_TIMELINE_SFX } from '../src/ui/rop4/timeline.js';
import { CHARMENU_TIMELINE_OPEN_DISPATCH_ROP4 } from '../src/render/rop4/charactermenu.js';
import { UISCENE_BLOB_ROP4 } from '../src/render/rop4/controls.js';
import { countRop4PaintedPixels } from '../src/render/rop4/itempopup.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const CONTENT = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'content.json'), 'utf8'));

/** putImageData-backed 2D context over a real RGBA buffer (no DOM). */
function fakeCtx(w, h) {
  const data = new Uint8ClampedArray(w * h * 4);
  return {
    width: w, height: h, data,
    createImageData(cw, ch) { return { width: cw, height: ch, data: new Uint8ClampedArray(cw * ch * 4) }; },
    putImageData(img, x, y) {
      for (let r = 0; r < img.height; r += 1) {
        for (let c = 0; c < img.width; c += 1) {
          const dx = x + c; const dy = y + r;
          if (dx < 0 || dy < 0 || dx >= w || dy >= h) continue;
          const si = (r * img.width + c) * 4; const di = (dy * w + dx) * 4;
          data[di] = img.data[si]; data[di + 1] = img.data[si + 1];
          data[di + 2] = img.data[si + 2]; data[di + 3] = img.data[si + 3];
        }
      }
    },
  };
}

/** Synthetic served catalogs: timeline rows 5/9 + the rooms they point at +
 *  the five CharData names (ids 1,2,0,4,6). */
const TIMELINE_ROWS = Object.freeze([
  { id: 5, roomIdx: 3, dsc: 'event-5 dsc', link: -1 },
  { id: 9, roomIdx: 4, dsc: 'event-9 dsc', link: 7 },
]);
const ROOMS_ROWS = Object.freeze([
  { id: 3, episode: 1, name: 'room-3', bgIdx: 0, sceneIdx: 0 },
  { id: 4, episode: 1, name: 'room-4', bgIdx: 0, sceneIdx: 0 },
]);
const CHARS_ROWS = Object.freeze([0, 1, 2, 4, 6].map((id) => ({ id, name: `char-${id}` })));

/** bank with an event for char 1 (tab 0, row 7) and char 4 (tab 3, row 7)
 *  plus a second event for char 1 at row 0; tabs 1/2/4 (chars 2/0/6) empty. */
function wiredBanks() {
  const bank = makeTimelineBank();
  setTimeLineData(bank, 7, 0, 5); // char 1 row 7
  setTimeLineData(bank, 0, 0, 9); // char 1 row 0
  setTimeLineData(bank, 7, 3, 9); // char 4 row 7
  const switches = makeTimelineSwitches();
  setTimeCharOn(switches, 1); // tab 0 (char 1)
  return { bank, switches };
}

/* ---------------- 1. model round-trip (set/get/reset, maps, latches) ---------------- */

test('model: 165-word bank set/get/reset + the SetTimeLineSelect latch + both char maps', () => {
  assert.deepEqual(ROP4_TIMELINE_CHAR_IDS, [1, 2, 0, 4, 6], 'Init @0xcc90c tab order');
  assert.equal(getTimeLineCharIdx(4), 6);
  assert.equal(getTimeLineCharIdx(5), -1, 'outside the @0x901bc guard');
  assert.equal(getCharTimeLineIdx(4), 3);
  assert.equal(getCharTimeLineIdx(3), -1, 'char 3 never opens a tab (@0x9019c guard, no write)');
  const bank = makeTimelineBank();
  assert.equal(bank.length, ROP4_TIMELINE_TOTAL);
  assert.ok(bank.every((v) => v === ROP4_TIMELINE_LOCKED), '@0x90fc0 fills 165 words with -1');
  const idx = setTimeLineData(bank, 23, 1, 33);
  assert.equal(idx, 23 * 5 + 1);
  assert.equal(getTimeLineData(bank, 23, 1), 33);
  assert.deepEqual(bank.timelineSelect4, { row: 23, col: 1 }, 'SetTimeLineSelect latch @0x90f8c');
  assert.equal(clampTimelinePage(-6), 0, '@0xcb838 movle r3,#0');
  assert.equal(clampTimelinePage(27 + 6), 27, '@0xcb97c movgt r3,#0x1b');
  const s = makeTimelineSwitches();
  assert.deepEqual(s, [0, 0, 0, 0, 0]);
  assert.equal(getTimeCharOn(s, 0), 0, 'locked until SetSwitchTimeCharOn @0x9019c');
  assert.equal(getTimeCharOn(s, 9), 0, 'tab > 4 reads locked (@0x90200 and #4 guard)');
  assert.deepEqual(setTimeCharOn(s, 4), { wrote: true, tab: 3, value: 1 });
  assert.deepEqual(setTimeCharOn(s, 3), { wrote: false, tab: null, value: null }, 'char 3 -> tab -1 -> no byte');
  assert.equal(getTimeCharOn(s, 3), 1);
  resetTimeLineData(bank);
  assert.ok(bank.every((v) => v === -1), '@0x90fc0 reset');
  assert.equal(bank.timelineSelect4, null);
  assert.throws(() => setTimeLineData(bank, 33, 0, 1), /outside 0..32/);
  assert.throws(() => setTimeLineData(bank, 0, 5, 1), /outside 0..4/);
});

/* ---------------- 2. live halves: the (+200,+120) proof ---------------- */

test('page at 400x240 and 800x480: row x and the detail box shift EXACTLY (+200,+120); Ys stay 58/66+23k (CONSTANT-RAM)', () => {
  const { bank, switches } = wiredBanks();
  const small = buildRoP4TimelinePage({
    w: 400, h: 240, bank, switches, tab: 0, page: 0, selected: 5,
    timeline: TIMELINE_ROWS, rooms: ROOMS_ROWS, chars: CHARS_ROWS,
  });
  const big = buildRoP4TimelinePage({
    w: 800, h: 480, bank, switches, tab: 0, page: 0, selected: 5,
    timeline: TIMELINE_ROWS, rooms: ROOMS_ROWS, chars: CHARS_ROWS,
  });
  assert.equal(small.rowX.x, 400 / 2 - 92, 'x = trunc(W/2) - 92 (@0xcbf10/@0xcbf20)');
  assert.equal(big.rowX.x - small.rowX.x, 200, 'row x is DEVICE-DERIVED: +200 with the halves');
  assert.deepEqual(small.rows.map((r) => r.textY), [58, 81, 104, 127, 150], 'text y from 58, pitch 23 — @0xcbea0/@0xcbf68 CONSTANT-RAM');
  assert.deepEqual(small.rows.map((r) => r.markerY), [66, 89, 112, 135, 158], 'time/marker column from 66 — @0xcbe9c/@0xcbf6c');
  assert.deepEqual(big.rows.map((r) => r.textY), [58, 81, 104, 127, 150], '800x480 does NOT move the constant y start');
  assert.deepEqual(big.rows.map((r) => r.x), [308, 308, 308, 308, 308], 'every row x shifted +200');
  assert.equal(small.detail.line1.x, 400 / 2 - 100);
  assert.equal(small.detail.line1.y, 240 / 2 + 77);
  assert.equal(small.detail.line2.y, 240 / 2 + 93);
  assert.equal(big.detail.line1.x - small.detail.line1.x, 200, 'detail x DEVICE-DERIVED');
  assert.equal(big.detail.line1.y - small.detail.line1.y, 120, 'detail y1 DEVICE-DERIVED (H/2+77)');
  assert.equal(big.detail.line2.y - small.detail.line2.y, 120, 'detail y2 DEVICE-DERIVED (H/2+93)');
  assert.equal(small.tabs[0].nameY, 240 / 2 - 81, 'TL_DrawName y = H/2-81 (@0xcc2a8/@0xcc2ac) — live');
  assert.equal(big.tabs[0].nameY, 480 / 2 - 81);
  assert.throws(() => buildRoP4TimelinePage({ bank, switches }), /DEVICE-DERIVED.*never baked/, 'no halves -> fail closed, no default size');
  assert.throws(() => buildRoP4TimelinePage({ w: 400, h: 240, bank, switches, page: 28 }), /clamps/, 'page past the @0xcb97c clamp fails closed');
});

/* ---------------- 3. the READER decides: rows under their tab's column ---------------- */

test('rows set for chars 1 and 4 show under tabs 0 and 3 only (bank column = tab)', () => {
  const { bank, switches } = wiredBanks();
  const base = { w: 400, h: 240, bank, switches, timeline: TIMELINE_ROWS, rooms: ROOMS_ROWS, chars: CHARS_ROWS };
  const byTab = {};
  for (const tab of [0, 1, 2, 3, 4]) {
    const p = buildRoP4TimelinePage({ ...base, tab, page: 7 });
    byTab[tab] = p.rows.map((r) => r.value).filter((v) => v !== ROP4_TIMELINE_LOCKED);
  }
  assert.deepEqual(byTab[0], [5], 'char 1 (tab 0): the row-7 event, page 7 = rows 7..11');
  assert.deepEqual(byTab[3], [9], 'char 4 (tab 3): its own event');
  assert.deepEqual([byTab[1], byTab[2], byTab[4]], [[], [], []], 'chars 2/0/6 (tabs 1/2/4): empty column');
  const t0 = buildRoP4TimelinePage({ ...base, tab: 0, page: 7 });
  assert.equal(t0.tabs[0].charId, 1);
  assert.equal(t0.tabs[0].locked, false, 'gd+0x58 byte set via setTimeCharOn(char 1)');
  assert.equal(t0.tabs[3].locked, true, 'tab 3 still locked — its byte was never written (the lock follows the SWITCH bank, not the rows)');
  assert.equal(t0.tabCharId, 1);
  assert.equal(t0.rows[0].text, 'room-3', 'row text rides the proven room join (detail-1 reader); -1 slots keep the named fail-close');
});

/* ---------------- 4. touch: tab refusal, paging clamps, detail + close ---------------- */

test('touch: locked tab tap refused; pages clamp at 0 and 27 with SFX 1622 and detail clear', () => {
  const { bank, switches } = wiredBanks();
  const played = [];
  const ctl = createRoP4TimelineController({
    bank, switches, timeline: TIMELINE_ROWS, rooms: ROOMS_ROWS, chars: CHARS_ROWS,
    sfx: (id) => played.push(id),
  });
  const refused = ctl.tapTab(3); // char 4 tab — byte never written -> locked
  assert.equal(refused.action, 'tab-refused');
  assert.equal(refused.locked, true);
  assert.equal(refused.sfx, null);
  assert.match(refused.via, /GetSwitchTimeCharOn @0x901fc/);
  const ok = ctl.tapTab(0);
  assert.equal(ok.action, 'timeline-tab');
  assert.equal(ok.charId, 1);
  // a tap on the locked tab's header strip refuses too:
  const strip = ctl.plan({ w: 400, h: 240 }).tabs.find((t) => t.tab === 3);
  const hitRefused = ctl.tap(strip.rect.x + 2, strip.rect.y + 2, { w: 400, h: 240 });
  assert.equal(hitRefused.action, 'tab-refused', 'locked tab tap refused via tap(x,y)');
  // paging clamps: 6-step down to 27, 6-step up to 0, nothing invents a page.
  let page = 0;
  for (let i = 0; i < 12; i += 1) page = ctl.tapPage(105).page;
  assert.equal(page, 27, 'add #6 clamps at 27 (@0xcb97c)');
  for (let i = 0; i < 12; i += 1) page = ctl.tapPage(11).page;
  assert.equal(page, 0, 'sub #6 clamps at 0 (@0xcb838)');
  assert.deepEqual([...new Set(played)], [1622], 'paging SFX 1622 only (0x650+6 @0xcb9b4)');
  assert.equal(ROP4_TIMELINE_SFX.page, 1622);
  assert.equal(ROP4_TIMELINE_SFX.close, 1618);
});

test('touch: an unlocked row tap sets the detail flag, moves the tab to sel%5, and repaints the two lines', () => {
  const { bank, switches } = wiredBanks();
  const played = [];
  let backed = 0;
  const ctl = createRoP4TimelineController({
    bank, switches, page: 7, timeline: TIMELINE_ROWS, rooms: ROOMS_ROWS, chars: CHARS_ROWS,
    sfx: (id) => played.push(id), back: () => { backed += 1; },
  });
  const rec = ctl.tapCell(0, 3); // row 7, char 4's column
  assert.equal(rec.action, 'timeline-cell');
  assert.equal(rec.sel, 7 * 5 + 3);
  assert.equal(rec.value, 9);
  assert.equal(rec.detail, true, '[this,#0x8d] := 1 (@0xcb768/@0xcb76c)');
  assert.equal(rec.detailShown, true);
  assert.equal(rec.tab, 3, 'drawn tab = sel%5 (TL_DrawName @0xcc264-@0xcc270)');
  assert.equal(rec.comp, 43 + 0 * 5 + 3, 'i-band comp (comps 43..72 select a row)');
  const p = ctl.plan({ w: 400, h: 240 });
  assert.equal(p.selected, 38);
  assert.equal(p.detail.line1.text, 'room-4', 'line 1 = room name via the proven join (@0xcc64c ldrsb roomIdx / @0xcc658 mla Room+12*idx / @0xcc664 [row,#4])');
  assert.equal(p.detail.line2.text, 'event-9 dsc', 'line 2 = event dsc (@0xcc6a8 [TimeLine row,#4])');
  assert.equal(p.detail.line1.y, 197);
  assert.equal(p.detail.line2.y, 213);
  // a locked-slot tap answers as the DOT arm: flag 0, no box (@0xcb7bc / @0xcc614)
  const locked = ctl.tapCell(0, 1);
  assert.equal(locked.action, 'timeline-cell-locked');
  assert.equal(locked.detail, false);
  assert.equal(ctl.plan({ w: 400, h: 240 }).detail, null, 'no box while the flag is 0');
  // paging drops the flag (@0xcb9c0)
  ctl.tapCell(0, 3);
  ctl.tapPage(105);
  assert.equal(ctl.plan({ w: 400, h: 240 }).detail, null, 'page arm clears the detail flag');
  // close: state 0xe + SFX 1618 + the host back
  const close = ctl.tapClose();
  assert.equal(close.action, 'back');
  assert.equal(close.state, 0xe);
  assert.equal(close.sfx, 1618);
  assert.equal(played[played.length - 1], 1618);
  assert.equal(backed, 1, 'close -> the host back');
  assert.match(close.via, /0xcb900/);
});

test('hit test: page arrows, close, tab strip and the reader-chosen cell band answer from the LIVE rects', () => {
  const { bank, switches } = wiredBanks();
  const display = { w: 400, h: 240 };
  const plan = buildRoP4TimelinePage({ ...display, bank, switches, tab: 0, page: 7, timeline: TIMELINE_ROWS, rooms: ROOMS_ROWS, chars: CHARS_ROWS });
  assert.equal(plan.rowX.x, 108);
  const up = plan.pageUpRect; const down = plan.pageDownRect;
  assert.equal(up.x, 121 + Math.trunc(50 * 400 / 100) + 0, 'comp 11 blob x + wp (05_time_scroll at 8695)');
  assert.deepEqual(hitRoP4Timeline(plan, down.x + 2, down.y + 2), { kind: 'page', comp: 105 });
  assert.deepEqual(hitRoP4Timeline(plan, up.x + 2, up.y + 2), { kind: 'page', comp: 11 });
  assert.equal(hitRoP4Timeline(plan, plan.closeRect.x + 1, plan.closeRect.y + 1).comp, ROP4_TIMELINE_TOUCH.close.comp, 'close = comp 42 (00_c_close; spec "41" is the cmp #0x29 bound @0xcb7f0)');
  const cell = plan.cells.find((c) => c.slot === 0 && c.col === 0);
  const h1 = hitRoP4Timeline(plan, cell.rect.x + 2, cell.rect.y + 2);
  assert.equal(h1.kind, 'cell');
  assert.equal(h1.comp, 43, 'unlocked cell answers on the i band (comps 43..72)');
  const dot = plan.cells.find((c) => c.slot === 0 && c.col === 1);
  assert.equal(dot.locked, true);
  assert.equal(hitRoP4Timeline(plan, dot.dotRect.x + 2, dot.dotRect.y + 2).comp, 75, 'locked cell answers on the dot band, dot2 = comp 75 (TL_ReplaceComponent @0xcb58c/@0xcb2e8 arms)');
  assert.equal(hitRoP4Timeline(plan, 2, 2), null);
});

/* ---------------- 5. pixels: NOTHING is staged, the canvas scores 0 ---------------- */

test('paint: every timeline surface fails closed by NAME and the full page paints 0 pixels', () => {
  assert.ok(!fs.existsSync(path.join(ROOT, 'public', 'assets4', 'images', 'df2127_0.json')),
    'merger df2127_0 stays UNSTAGED (staging is another job\'s) — named, not faked');
  const { bank, switches } = wiredBanks();
  const display = { w: 400, h: 240 };
  const plan = buildRoP4TimelinePage({
    ...display, bank, switches, tab: 0, page: 0, selected: 0,
    timeline: TIMELINE_ROWS, rooms: ROOMS_ROWS, chars: CHARS_ROWS,
  });
  assert.equal(plan.stagedArt.length, 0, 'no staged record backs any comp today');
  const names = JSON.stringify({
    chrome: plan.chrome.map((c) => c.artFailClosed),
    rows: plan.rows.map((r) => r.artFailClosed),
    cells: plan.cells.map((c) => c.artFailClosed),
    tabs: plan.tabs.map((t) => t.artFailClosed),
    staged: plan.stagedArtFailClosed,
  });
  for (const art of ['df2127_0', 'tag_GbmData_for_UI']) assert.ok(names.includes(art), `${art} named in the fail-closed set`);
  const ctx = fakeCtx(display.w, display.h);
  const receipt = paintRoP4TimelinePage(ctx, plan, null);
  assert.equal(receipt.paintedPixels, 0);
  assert.equal(countRop4PaintedPixels(ctx.data, display.w * display.h), 0, 'blank canvas scores 0 — no invented pixels');
  assert.throws(() => paintRoP4TimelinePage(null, plan), /2D context/);
  // row text fails closed BY NAME when the catalogs are not supplied:
  const bare = buildRoP4TimelinePage({ ...display, bank, switches, tab: 0, page: 7, selected: 35 });
  assert.ok(bare.rows[0].textFailClosed.includes('TL_DrawTime row text'), 'the native row strings are not statically decodable — named, not invented');
  assert.ok(bare.tabs[0].nameFailClosed, 'char name needs the served CharData rows');
  assert.equal(bare.detail.line1.text, null);
  assert.ok(bare.detail.line1.failClosed.includes('fail closed by name'));
});

/* ---------------- 6. geometry provenance: re-walk scene 10 from the record ---------------- */

test('scene-10 blob: all 106 comps re-walked byte-exact from record df1882_0 match the painted table', () => {
  const blob = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records', '0980-e7806031.bin'));
  assert.equal(crypto.createHash('sha256').update(blob).digest('hex'), UISCENE_BLOB_ROP4.recordSha256, 'record identity');
  let p = 0;
  const nlen = blob[p]; p += 1; p += nlen; p += 2;
  const sceneCount = blob[p]; p += 1;
  assert.equal(sceneCount, 27);
  const seen = [];
  for (let s = 0; s < sceneCount; s += 1) {
    const sl = blob[p]; p += 1; p += sl;
    p += 1;
    const compCount = blob[p]; p += 1;
    for (let c = 0; c < compCount; c += 1) {
      const at = p;
      const cl = blob[p]; p += 1;
      const label = blob.toString('latin1', p, p + cl).replace(/\x00+$/, ''); p += cl;
      const x = blob.readInt16LE(p); const y = blob.readInt16LE(p + 2);
      const wp = blob[p + 4]; const hp = blob[p + 5]; const art = blob[p + 6];
      p += 8;
      const nf = blob[p]; p += 1;
      const frames = [];
      for (let f = 0; f < nf; f += 1) {
        frames.push(Object.freeze({ dx: blob.readInt16LE(p + f * 8), dy: blob.readInt16LE(p + 2 + f * 8), w: blob.readInt16LE(p + 4 + f * 8), h: blob.readInt16LE(p + 6 + f * 8) }));
      }
      p += nf * 8;
      const subs = blob[p]; p += 1; p += subs * 0x56;
      if (s === 10) seen.push({ comp: c, at, label, x, y, wp, hp, art, frame: frames.length ? frames[0] : null });
    }
  }
  assert.equal(p, blob.length, 'exact-EOF walk');
  assert.equal(seen.length, 106, '10_GITA_TIMELINE ships 106 comps (uiscene.md §4)');
  assert.deepEqual(TIMELINE_SCENE10_BLOBS.comps.map((c) => ({ ...c, frame: c.frame ? { ...c.frame } : null })),
    seen.map((c) => ({ ...c, frame: c.frame ? { ...c.frame } : null })),
    'the painted table is the record, comp for comp, byte for byte');
  // the touch bands sit on the 330px-wide grid the spec names: i-band first = 43
  assert.equal(ROP4_TIMELINE_TOUCH.iBandFirst, 43);
  assert.equal(ROP4_TIMELINE_TOUCH.nBandFirst, 12);
  assert.equal(ROP4_TIMELINE_TOUCH.dotFirst, 74);
  assert.equal(ROP4_TIMELINE_TOUCH.pageUpComp, 11);
  assert.equal(ROP4_TIMELINE_TOUCH.pageDownComp, 105);
  assert.equal(ROP4_TIMELINE_LAYOUT.rowsPerPage, 5);
  assert.equal(ROP4_TIMELINE_LAYOUT.pitch, 23);
});

/* ---------------- 7. the served catalog: Set_TimeLine group 8 is real bytes ---------------- */

test('CSV Set_TimeLine (staged group 8 = df1590_0): 262 rows {id, roomIdx, dsc, link} served through content.json', () => {
  assert.equal(CONTENT.counts.timeline, 262, '262 rows @0x90f70 index domain (no re-staging happened for this build)');
  assert.ok(CONTENT.timeline.every((r) => typeof r.id === 'number' && 'roomIdx' in r && typeof r.dsc === 'string' && 'link' in r));
  assert.equal(CHARMENU_TIMELINE_OPEN_DISPATCH_ROP4, 'menu:timeline-open', 'the comp-10 live route shares the menu-side dispatch word');
  const { bank, switches } = wiredBanks();
  const first = CONTENT.timeline[getTimeLineData(bank, 0, 0)];
  assert.equal(first.id, 9, 'word 9 at (0,0) indexes the 9th served Set_TimeLine row');
  const room = CONTENT.rooms.find((r) => r.id === first.roomIdx) ?? null;
  const plan = buildRoP4TimelinePage({
    w: 400, h: 240, bank, switches, tab: 0, page: 0,
    timeline: CONTENT.timeline, rooms: CONTENT.rooms, chars: CONTENT.chars,
  });
  assert.equal(plan.rows[0].text, room ? room.name : null, 'the join lands real served bytes or fails closed by name — never invented');
});
