/** Pack-5 backlog (form 9, P5-C58 / G-BL) proofs: native pins (form tree,
 * anchored geometry, sprite ticks, image headers), the pure form-9 model
 * (OnConstruct metrics, scroll machine, drag/flick/thumb, voice latch,
 * back button), the painter, and the play-loop mount.
 *
 * Native ground: cGameInBackLogMenu OnConstruct @0x13d8cc, __CheckLogData
 * @0x13d76c, __CheckScrollBarEnable @0x13d7f8, __ScrollProc @0x13dbc0,
 * __InputProc_TextArea @0x13dcfc, __DrawLogData @0x13d564, BackBtn
 * @0x13d1c8, TalkS entry @0x145e3c. NB-03 flick entry @0x145ebc has zero
 * xrefs (dead code) and is intentionally absent.
 *
 * Suite by name: `node --test tests/rop5-backlog.test.js`.
 * @module tests/rop5-backlog
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  ROP5_BACKLOG_APPEAR_TICKS,
  ROP5_BACKLOG_ART_DEFAULTS,
  ROP5_BACKLOG_FORM,
  ROP5_BACKLOG_IMG,
  createRoP5Backlog,
  createRoP5BacklogCache,
  measureRoP5BacklogRecords,
  roP5BacklogArtCfg,
  roP5BacklogGeometry,
  roP5BacklogNameOf,
  roP5BacklogTouch,
  roP5BacklogView,
  stepRoP5Backlog,
} from '../src/ui/rop5/backlog.js';
import { parseRoP5Form } from '../src/ui/rop5/forms.js';
import { roP5AnchoredLayout } from '../src/ui/rop5/coords.js';
import { parseRoP5SpriteSet } from '../src/render/rop5/sprite.js';
import { createRop5AssetLoader } from '../src/render/rop5/assets.js';
import { paintRoP5Backlog, planRoP5Backlog } from '../src/render/rop5/backlog-paint.js';
import {
  ROP5_PLAY_FONT,
  ROP5_PLAY_PANEL_RECTS,
  classifyRoP5Flick,
  createRoP5Boot,
  createRoP5PlayLoop,
  createRoP5TitleHosts,
} from '../src/game/rop5/boot.js';
import { getRoP5Text } from '../src/game/rop5/tables.js';
import { DEFAULT_PACK, extractEntry } from '../scripts/rop5-pack.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const ASSETS5 = path.join(ROOT, 'public', 'assets5');
const fetchJson = async (rel) => JSON.parse(fs.readFileSync(path.join(ASSETS5, rel), 'utf8'));
const BLOB_TO_ENTRY = {
  'blobs/xlsx.png/container.bin': 'xlsx.png',
  'blobs/script000.png/container.bin': 'script000.png',
};
const fetchBytes = async (rel) => {
  const staged = path.join(ASSETS5, rel);
  if (fs.existsSync(staged)) return new Uint8Array(fs.readFileSync(staged));
  const entry = BLOB_TO_ENTRY[rel];
  if (!entry) throw new Error(`test double: no staged path '${rel}'`);
  const { data } = await extractEntry(DEFAULT_PACK, entry);
  return new Uint8Array(data.buffer, data.byteOffset, data.length);
};

const SURFACE = { width: 960, height: 640 };
const measure = (bytes, pos, len) => (len === 3 ? 14 : 7);

const R25 = Array.from({ length: 25 }, () => ({ speaker: -1, voice: -1, text: 'a' }));
const RV = [{ speaker: 24, voice: 239, text: '젠장, 갑자기 나타나서는..!' }];

function make(records, opts = {}) {
  return createRoP5Backlog({
    records, surface: SURFACE, fontHeight: 14, measure,
    nameOf: (s) => `N${s}`, ...opts,
  });
}
const step = (st) => stepRoP5Backlog(st);
const touch = (st, phase, x, y, t = 0) => roP5BacklogTouch(st, { phase, x, y }, { now: t, classifyFlick: classifyRoP5Flick });
const afterAppear = (st) => { for (let i = 0; i < 13; i += 1) step(st); };

function recordingCtx() {
  const log = [];
  const st = { font: '', fillStyle: '#000', strokeStyle: '#000', globalAlpha: 1, lineWidth: 1 };
  const push = (kind, args) => log.push({ kind, args, font: st.font, fill: st.fillStyle, stroke: st.strokeStyle, alpha: st.globalAlpha });
  return {
    log,
    ...st,
    set font(v) { st.font = v; }, get font() { return st.font; },
    set fillStyle(v) { st.fillStyle = v; }, get fillStyle() { return st.fillStyle; },
    set strokeStyle(v) { st.strokeStyle = v; }, get strokeStyle() { return st.strokeStyle; },
    set globalAlpha(v) { st.globalAlpha = v; }, get globalAlpha() { return st.globalAlpha; },
    set lineWidth(v) { st.lineWidth = v; }, get lineWidth() { return st.lineWidth; },
    save() { push('save', []); }, restore() { push('restore', []); },
    translate(x, y) { push('translate', [x, y]); },
    beginPath() { push('beginPath', []); },
    rect(x, y, w, h) { push('rect', [x, y, w, h]); },
    clip() { push('clip', []); },
    fillRect(x, y, w, h) { push('fillRect', [x, y, w, h]); },
    drawImage(img, ...rest) { push('drawImage', [img?.w ?? '?', ...rest]); },
    measureText(s) {
      let w = 0;
      for (const ch of s) w += ch.codePointAt(0) > 0x2000 ? 14 : 7;
      return { width: w };
    },
    fillText(s, x, y) { push('fillText', [s, x, y]); },
    strokeText(s, x, y) { push('strokeText', [s, x, y]); },
  };
}

// ---- 5.1 native pins ------------------------------------------------------

test('T1 form tree: ROP5_BACKLOG_FORM pins the staged 1_8.bin blob', () => {
  const bytes = new Uint8Array(fs.readFileSync(path.join(ASSETS5, 'blobs/gameui.png/1_8.bin')));
  const parsed = parseRoP5Form(bytes, { formIndex: 8 });
  assert.equal(parsed.header.w, 960);
  assert.equal(parsed.header.h, 640);
  assert.equal(parsed.regOrder.length, 27);
  const regOf = new Map(parsed.regOrder.map((c, i) => [c.offset, i]));
  const cmp = (a, b) => {
    assert.equal(a.offset, b.offset, `offset @${b.offset}`);
    assert.equal(a.kind, b.kind, `kind @${b.offset}`);
    assert.equal(a.idWord >>> 0, b.idWord >>> 0, `idWord @${b.offset}`);
    assert.deepEqual([a.x, a.y, a.w, a.h], [b.x, b.y, b.w, b.h], `rect @${b.offset}`);
    assert.equal(a.reg, regOf.get(b.offset) ?? -1, `reg @${b.offset}`);
    if (b.kind === 8) {
      assert.equal(a.tail.UNKNOWN_HEAD_S8, b.tail.UNKNOWN_HEAD_S8, `s8 @${b.offset}`);
      assert.equal(a.tail.UNKNOWN_HEAD_U16B, b.tail.UNKNOWN_HEAD_U16B, `m1 @${b.offset}`);
      assert.equal(a.tail.UNKNOWN_HEAD_U16C, b.tail.UNKNOWN_HEAD_U16C, `m2 @${b.offset}`);
    } else {
      assert.equal(a.tail.spriteSetId, b.tail.spriteSetId, `set @${b.offset}`);
      assert.equal(a.tail.spriteIndex, b.tail.spriteIndex, `data @${b.offset}`);
    }
    assert.equal(a.children.length, b.children.length, `children @${b.offset}`);
    a.children.forEach((ch, i) => cmp(ch, b.children[i]));
  };
  assert.equal(ROP5_BACKLOG_FORM.children.length, parsed.children.length);
  ROP5_BACKLOG_FORM.children.forEach((ch, i) => cmp(ch, parsed.children[i]));
});

test('T2 geometry: anchored rects at 960x640 / 1136x640 / 800x480', () => {
  const g = roP5BacklogGeometry(960, 640);
  assert.deepEqual({ ...g.area }, { x: 65, y: 23, w: 833, h: 559 });
  assert.deepEqual({ ...g.body }, { x: 904, y: 50, w: 31, h: 505 });
  assert.deepEqual({ ...g.up }, { x: 904, y: 23, w: 31, h: 27 });
  assert.deepEqual({ ...g.down }, { x: 904, y: 555, w: 31, h: 27 });
  assert.deepEqual({ ...g.back }, { x: 0, y: 582, w: 880, h: 58 });
  assert.deepEqual({ ...g.titleSprite }, { x: 393, y: 602, w: 169, h: 36 });
  const w = roP5BacklogGeometry(1136, 640);
  assert.deepEqual({ ...w.area }, { x: 65, y: 23, w: 1009, h: 559 });
  assert.deepEqual({ ...w.body }, { x: 1080, y: 50, w: 31, h: 505 });
  assert.deepEqual({ ...w.back }, { x: 0, y: 582, w: 1056, h: 58 });
  const s = roP5BacklogGeometry(800, 480);
  assert.equal(s.smallUi, true);
  assert.deepEqual({ ...s.area }, { x: 65, y: 23, w: 673, h: 399 });
  assert.deepEqual({ ...s.body }, { x: 744, y: 50, w: 31, h: 345 });
  assert.deepEqual({ ...s.back }, { x: 0, y: 422, w: 720, h: 58 });
  // equals the blob-anchored layout for the same offsets
  const bytes = new Uint8Array(fs.readFileSync(path.join(ASSETS5, 'blobs/gameui.png/1_8.bin')));
  const parsed = parseRoP5Form(bytes, { formIndex: 8 });
  const L = roP5AnchoredLayout(parsed, 960, 640);
  const byOff = new Map([...L].map(([c, r]) => [c.offset, r]));
  assert.deepEqual({ ...byOff.get(860) }, { ...g.area });
  assert.deepEqual({ ...byOff.get(752) }, { ...g.body });
  assert.deepEqual({ ...byOff.get(920) }, { ...g.back });
});

test('T3 sprite set 15: appear ticks 9/25/13, rest datas single-cut', () => {
  const sp = parseRoP5SpriteSet(new Uint8Array(fs.readFileSync(path.join(ASSETS5, 'blobs/sprite.png/1_15.bin'))), 15);
  const ticks = (d) => sp.spriteDatas[d].cuts.reduce((sum, c) => sum + c.duration + 1, 0);
  assert.equal(ticks(1), ROP5_BACKLOG_APPEAR_TICKS.line);
  assert.equal(ticks(4), ROP5_BACKLOG_APPEAR_TICKS.deco);
  assert.equal(ticks(7), ROP5_BACKLOG_APPEAR_TICKS.title);
  for (const d of [0, 3, 6, 9, 12, 13, 14, 15]) assert.equal(sp.spriteDatas[d].cuts.length, 1, `data ${d}`);
});

test('T4 image sizes: voice/thumb/track/rule headers', async () => {
  const loader = createRop5AssetLoader({ fetchBytes, fetchJson });
  const dims = async (set, img) => { const r = await loader.loadImage(set, img); return [r.w, r.h]; };
  assert.deepEqual(await dims(16, 3), [28, 38]);
  assert.deepEqual(await dims(16, 5), [28, 38]);
  assert.deepEqual(await dims(16, 11), [31, 2]);
  assert.deepEqual(await dims(16, 12), [31, 37]);
  for (const img of [25, 26, 27]) assert.deepEqual(await dims(17, img), [40, 1]);
  assert.deepEqual({ ...ROP5_BACKLOG_IMG.voice }, { w: 28, h: 38 });
  assert.deepEqual({ ...ROP5_BACKLOG_IMG.thumb }, { w: 31, h: 37 });
  assert.deepEqual({ ...ROP5_BACKLOG_IMG.track }, { w: 31, h: 2 });
});

// ---- 5.2 model ------------------------------------------------------------

test('M1 open metrics (RV): lineH/visible/voiceDy, no scrollbar, open voice cut', () => {
  const { state: st, fx } = make(RV);
  assert.equal(st.lineH, 27);
  assert.equal(st.visible, 20);
  assert.equal(st.voiceDy, -6);
  assert.equal(st.textW, 833);
  assert.equal(st.areaH, 559);
  assert.equal(st.total, 2);
  assert.equal(st.scrollbarShown, false);
  assert.equal(st.offset, 0);
  assert.equal(st.firstLine, 0);
  assert.equal(fx.length, 1);
  assert.deepEqual(fx[0].event, { k: 'stop', bus: 2, ch: 0 }); // OnConstruct tail @0x13da84
});

test('M2 bottom anchor (R25): opens on the latest lines', () => {
  const { state: st } = make(R25);
  assert.equal(st.bottom, -135);
  assert.equal(st.offset, -135);
  assert.equal(st.firstLine, 5);
  assert.equal(st.thumbY, 468);
  assert.equal(st.travel, 468);
  assert.equal(st.pxPerLine, Math.fround(468 / 5));
  assert.equal(st.scrollbarShown, true);
  afterAppear(st);
  assert.deepEqual(st.drawn.rows.map((r) => r.index), Array.from({ length: 21 }, (_, i) => i + 4));
  assert.deepEqual(st.drawn.rows.map((r) => r.top), Array.from({ length: 21 }, (_, i) => -4 + 27 * i));
  assert.equal(st.drawn.rules.length, 21);
  assert.equal(st.drawn.rules[0], 15);
  assert.equal(st.drawn.rules.at(-1), 555);
});

test('M3 title clock: area/back live only after the 13th step', () => {
  const { state: st } = make(R25);
  const early = touch(st, 'press', 440, 610);
  assert.equal(early.panel, null);
  for (let i = 0; i < 12; i += 1) step(st);
  assert.equal(st.areaShown, false);
  assert.equal(st.backShown, false);
  assert.equal(st.artState.title.mode, 'appear');
  assert.equal(st.artState.line.mode, 'rest'); // from step 9
  step(st);
  assert.equal(st.areaShown, true);
  assert.equal(st.backShown, true);
  assert.equal(st.artState.title.mode, 'rest');
  for (let i = 0; i < 12; i += 1) step(st);
  assert.equal(st.artState.deco.mode, 'rest'); // from step 25
});

test('M4 up button: release scrolls one line, thumb animates to 374', () => {
  const { state: st } = make(R25);
  afterAppear(st);
  touch(st, 'press', 919, 36);
  step(st);
  const rel = touch(st, 'release', 919, 36);
  assert.equal(rel.verb, 'scroll-up');
  const seq = [];
  for (let i = 0; i < 13; i += 1) { step(st); seq.push([st.offset, st.firstLine, st.thumbY]); }
  assert.deepEqual(seq, [
    [-120, 4, 468], [-110, 4, 445], [-108, 4, 428], [-108, 4, 415], [-108, 4, 405], [-108, 4, 398],
    [-108, 4, 392], [-108, 4, 388], [-108, 4, 384], [-108, 4, 380], [-108, 4, 376], [-108, 4, 374], [-108, 4, 374],
  ]);
});

test('M5 down button at the bottom: no movement', () => {
  const { state: st } = make(R25);
  afterAppear(st);
  touch(st, 'press', 919, 568);
  step(st);
  touch(st, 'release', 919, 568);
  step(st);
  step(st);
  assert.equal(st.offset, -135);
  assert.equal(st.firstLine, 5);
  assert.equal(st.snap, false);
});

test('M6 drag: offset follows the finger, snaps on release, clamps both ends', () => {
  const { state: st } = make(R25);
  afterAppear(st);
  touch(st, 'press', 400, 300, 1000);
  step(st);
  touch(st, 'moved', 400, 354, 1500);
  step(st);
  assert.equal(st.offset, -81);
  assert.equal(st.firstLine, 3);
  assert.equal(st.lineChanged, true);
  assert.equal(st.thumbY, 468);
  touch(st, 'release', 400, 354, 2000); // held 1000ms: no flick (gate 500ms @0x1b9cfa)
  const thumbs = [];
  for (let i = 0; i < 13; i += 1) { step(st); thumbs.push(st.thumbY); }
  assert.equal(st.offset, -81);
  assert.equal(st.snap, false);
  assert.deepEqual(thumbs, [422, 387, 361, 341, 326, 315, 307, 301, 296, 292, 288, 284, 281]);

  const { state: st2 } = make(R25);
  afterAppear(st2);
  touch(st2, 'press', 400, 100);
  step(st2);
  touch(st2, 'moved', 400, 800);
  step(st2);
  assert.equal(st2.offset, 0);
  touch(st2, 'moved', 400, 0);
  step(st2);
  assert.equal(st2.offset, -135);
});

test('M7 flick: qualifying flick scrolls with decaying speed', () => {
  assert.equal(classifyRoP5Flick(0, 200, 100).pctY, 25);
  const { state: st } = make(R25);
  afterAppear(st);
  touch(st, 'press', 400, 300, 1000);
  step(st);
  touch(st, 'release', 400, 500, 1100);
  step(st);
  assert.equal(st.dir, 1);
  assert.equal(st.speed, 6);
  assert.equal(st.offset, -135);
  assert.equal(st.snap, false);
  const offs = [];
  const firsts = [];
  for (let i = 0; i < 6; i += 1) { step(st); offs.push(st.offset); firsts.push(st.firstLine); }
  assert.deepEqual(offs, [-95, -60, -35, -15, 0, 0]);
  assert.deepEqual(firsts, [4, 2, 1, 1, 0, 0]);
  assert.equal(st.dir, 0);
});

test('M8 weak flick does not scroll', () => {
  const { state: st } = make(R25);
  afterAppear(st);
  touch(st, 'press', 400, 300, 1000);
  step(st);
  touch(st, 'release', 400, 316, 1499);
  step(st);
  assert.equal(st.dir, 0);
  assert.equal(st.offset, -135);
});

test('M9 thumb: capture, drag to line 3, release animates to 281', () => {
  const { state: st } = make(R25);
  afterAppear(st);
  touch(st, 'press', 910, 530);
  step(st);
  assert.equal(st.thumbCaptured, true);
  // a text-area press during the capture does not capture the area
  touch(st, 'press', 400, 300);
  step(st);
  assert.equal(st.textCaptured, false);
  touch(st, 'moved', 910, 296);
  step(st);
  assert.equal(st.thumbY, 234);
  assert.equal(st.firstLine, 3);
  assert.equal(st.offset, -115);
  const offs = [];
  for (let i = 0; i < 3; i += 1) { step(st); offs.push(st.offset); }
  assert.deepEqual(offs, [-100, -90, -81]);
  touch(st, 'release', 910, 296);
  step(st);
  assert.equal(st.thumbCaptured, false);
  assert.equal(st.thumbY, 245);
  const thumbs = [];
  for (let i = 0; i < 7; i += 1) { step(st); thumbs.push(st.thumbY); }
  assert.deepEqual(thumbs, [254, 260, 265, 269, 273, 277, 281]);
});

test('M10 voice replay: latch on press, stop+play on release-inside', () => {
  const { state: st } = make(RV);
  afterAppear(st);
  touch(st, 'press', 100, 40);
  step(st);
  assert.equal(st.voiceHeld, 0);
  assert.deepEqual(st.voiceRect, { x: 95, y: 17, w: 56, h: 76 });
  assert.equal(st.drawn.rows[0].voice.pressed, true);
  assert.equal(st.drawn.rows[0].voice.imgNo, 5);
  touch(st, 'release', 100, 40);
  const { fx } = step(st);
  assert.deepEqual(fx.map((f) => f.event), [
    { k: 'stop', bus: 2, ch: 0 },
    { k: 'play', bus: 2, ch: 0, id: 239, loop: 1 },
  ]);
});

test('M10b same-frame press+release: no replay (one-frame mask)', () => {
  const { state: st } = make(RV);
  afterAppear(st);
  touch(st, 'press', 100, 40);
  touch(st, 'release', 100, 40);
  assert.deepEqual(step(st).fx, []);
  assert.deepEqual(step(st).fx, []);
});

test('M10c drag away while held: no scroll, no replay', () => {
  const recs = [...R25, RV[0]];
  const { state: st } = make(recs);
  assert.equal(st.total, 27);
  assert.equal(st.bottom, -189);
  afterAppear(st);
  touch(st, 'press', 100, 510);
  step(st);
  assert.equal(st.voiceHeld, 25);
  touch(st, 'moved', 100, 300);
  step(st);
  assert.equal(st.offset, -189);
  touch(st, 'release', 100, 300);
  assert.deepEqual(step(st).fx, []);
});

test('M10d short-log quirk: hidden scrollbar skips the move leg, stale point replays', () => {
  const { state: st } = make(RV);
  afterAppear(st);
  touch(st, 'press', 100, 40);
  step(st);
  touch(st, 'moved', 300, 300);
  step(st);
  touch(st, 'release', 300, 300);
  const { fx } = step(st);
  assert.deepEqual(fx.map((f) => f.event), [
    { k: 'stop', bus: 2, ch: 0 },
    { k: 'play', bus: 2, ch: 0, id: 239, loop: 1 },
  ]);
});

test('M11 back button: press art, release-out cancels, release-in closes silently', () => {
  const { state: st } = make(RV);
  afterAppear(st);
  const p = touch(st, 'press', 440, 610);
  assert.equal(p.panel, 'back');
  assert.equal(p.verb, 'back-press');
  assert.equal(st.artState.title.mode, 'pressed');
  touch(st, 'moved', 440, 500);
  assert.equal(st.artState.title.mode, 'rest');
  const out = touch(st, 'release', 440, 500);
  assert.equal(out.type, 4);
  assert.equal(out.close, false);
  touch(st, 'press', 440, 610);
  const close = touch(st, 'release', 440, 610);
  assert.equal(close.close, true);
  assert.deepEqual(close.fx.map((f) => f.event), [{ k: 'stop', bus: 2, ch: 0 }]);
});

test('M12 empty records: no draw, back still closes', () => {
  const { state: st } = make([]);
  assert.equal(st.total, 0);
  assert.equal(st.scrollbarShown, false);
  afterAppear(st);
  assert.equal(st.drawn, null);
  touch(st, 'press', 440, 610);
  assert.equal(touch(st, 'release', 440, 610).close, true);
});

test('M13 hit-rect quirk: the voice rect is 2x the image, top-left anchored', () => {
  const { state: a } = make(RV);
  afterAppear(a);
  touch(a, 'press', 150, 92);
  step(a);
  assert.equal(a.voiceHeld, 0);
  const { state: b } = make(RV);
  afterAppear(b);
  touch(b, 'press', 151, 40);
  step(b);
  assert.equal(b.voiceHeld, -1);
});

test('M14 cache: second measure is free; a shorter list resets', () => {
  let calls = 0;
  const counting = (bytes, pos, len) => { calls += 1; return len === 3 ? 14 : 7; };
  const cache = createRoP5BacklogCache();
  measureRoP5BacklogRecords(RV, { textW: 833, measure: counting, nameOf: (s) => `N${s}`, cache });
  const first = calls;
  assert.ok(first > 0);
  measureRoP5BacklogRecords(RV, { textW: 833, measure: counting, nameOf: (s) => `N${s}`, cache });
  assert.equal(calls, first);
  measureRoP5BacklogRecords([], { textW: 833, measure: counting, cache });
  measureRoP5BacklogRecords(RV, { textW: 833, measure: counting, nameOf: (s) => `N${s}`, cache });
  assert.ok(calls > first);
});

test('M15 names + art config from the real tables', async () => {
  const boot = await createRoP5Boot({ fetchJson, fetchBytes, surface: SURFACE, hosts: {} });
  const tables = boot.tables;
  assert.equal(tables.sheets.SET_06.stride, 0x34);
  const s6 = tables.sheets.SET_06.rows;
  const dv6 = new DataView(s6.buffer, s6.byteOffset, s6.byteLength);
  assert.equal(roP5BacklogNameOf(tables, 24), getRoP5Text(tables, 'pool', dv6.getUint32(24 * 52 + 4, true)));
  const s39 = tables.sheets.SET_39.rows;
  const dv39 = new DataView(s39.buffer, s39.byteOffset, s39.byteLength);
  assert.equal(roP5BacklogNameOf(tables, 100), getRoP5Text(tables, 'pool', dv39.getUint32(0xc0, true)));
  assert.equal(roP5BacklogNameOf(tables, 60), null); // OOB natively; no name drawn
  assert.deepEqual({ ...roP5BacklogArtCfg(tables) }, { ...ROP5_BACKLOG_ART_DEFAULTS });
});

// ---- 5.3 paint ------------------------------------------------------------

const IMG_SIZES = new Map([
  ['16:3', [28, 38]], ['16:5', [28, 38]], ['16:11', [31, 2]], ['16:12', [31, 37]],
  ['17:25', [40, 1]], ['17:26', [40, 1]], ['17:27', [40, 1]],
]);
function fakeAssets() {
  return {
    imageAt: (set, img) => {
      const s = IMG_SIZES.get(`${set}:${img}`);
      return s ? { drawable: { w: s[0], h: s[1], tag: `${set}:${img}` }, w: s[0], h: s[1] } : null;
    },
    spriteSet: () => ({ spriteDatas: [], frames: [], header: {}, links: [], areas: [] }),
    spriteImage: () => null,
    imageSize: () => null,
    measure,
  };
}

test('P1 paint (RV): dim, voice blit, name/body text, rules, area clip', () => {
  const { state: st } = make(RV);
  afterAppear(st);
  const ctx = recordingCtx();
  paintRoP5Backlog(ctx, roP5BacklogView(st), fakeAssets(), { font: ROP5_PLAY_FONT });
  const fills = ctx.log.filter((e) => e.kind === 'fillRect');
  assert.deepEqual(fills[0].args, [0, 0, 960, 640]);
  assert.equal(fills[0].alpha, 0.8);
  assert.equal(fills[0].fill, '#000000');
  const draws = ctx.log.filter((e) => e.kind === 'drawImage').map((e) => e.args);
  // [imgW, sx,sy,sw,sh, dx,dy,dw,dh]
  assert.ok(draws.some((a) => a.slice(5).join(',') === '95,17,28,38'), 'voice blit at (95,17) 28x38');
  for (const dy of [42, 69]) {
    assert.ok(draws.some((a) => a.slice(5).join(',') === `65,${dy},40,1`), `rule L dy ${dy}`);
    assert.ok(draws.some((a) => a.slice(5).join(',') === `105,${dy},753,1`), `rule M dy ${dy}`);
    assert.ok(draws.some((a) => a.slice(5).join(',') === `858,${dy},40,1`), `rule R dy ${dy}`);
  }
  const texts = ctx.log.filter((e) => e.kind === 'fillText');
  const name = texts.find((e) => e.args[0] === 'N24');
  assert.deepEqual(name.args, ['N24', 133, 23]);
  assert.equal(name.fill, '#748790');
  const body = texts.find((e) => e.args[0] === '젠장, 갑자기 나타나서는..!');
  assert.deepEqual(body.args, ['젠장, 갑자기 나타나서는..!', 95, 50]);
  assert.equal(body.fill, '#ffffff');
  assert.ok(ctx.log.some((e) => e.kind === 'rect' && e.args.join(',') === '65,23,833,559'), 'area clip rect');
  assert.ok(ctx.log.some((e) => e.kind === 'clip'));
});

test('P2 paint (R25): track/thumb blits and 21 rules', () => {
  const { state: st } = make(R25);
  afterAppear(st);
  const ctx = recordingCtx();
  paintRoP5Backlog(ctx, roP5BacklogView(st), fakeAssets(), { font: ROP5_PLAY_FONT });
  const draws = ctx.log.filter((e) => e.kind === 'drawImage').map((e) => e.args);
  assert.ok(draws.some((a) => a.slice(5).join(',') === '904,50,31,505'), 'track at (904,50) 31x505');
  assert.ok(draws.some((a) => a.slice(5).join(',') === '904,518,31,37'), 'thumb at (904,518) 31x37');
  const ruleDraws = draws.filter((a) => a[8] === 1);
  assert.equal(ruleDraws.length, 63);
  const plan = planRoP5Backlog(roP5BacklogView(st));
  assert.equal(plan.groups.length, 8); // dim + 3 sprites + 3 scrollbar + area
});

test('P3 paint with no assets: never throws, text still paints', () => {
  const { state: st } = make(RV);
  afterAppear(st);
  const ctx = recordingCtx();
  const none = { imageAt: () => null, spriteSet: () => null, spriteImage: () => null, imageSize: () => null, measure };
  const n = paintRoP5Backlog(ctx, roP5BacklogView(st), none, { font: ROP5_PLAY_FONT });
  assert.ok(n >= 2);
  assert.equal(ctx.log.filter((e) => e.kind === 'fillText').length, 2);
});

// ---- 5.4 loop integration -------------------------------------------------

function stubElements() {
  const els = [];
  return {
    els,
    create() {
      const el = {
        src: '', loop: false, volume: 1, paused: true, ended: null,
        play() { this.paused = false; return Promise.resolve(); },
        pause() { this.paused = true; },
      };
      els.push(el);
      return el;
    },
  };
}
function memStorage() {
  const m = new Map();
  return { map: m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, removeItem: (k) => { m.delete(k); } };
}
async function mountedLoop() {
  const boot = await createRoP5Boot({ fetchJson, fetchBytes, surface: SURFACE, hosts: {} });
  const stub = stubElements();
  const hosts = await createRoP5TitleHosts({
    fetchJson, fetchBytes, tables: boot.tables, surface: boot.surface,
    createDrawable: async ({ w, h }) => ({ w, h }),
    createAudioElement: () => stub.create(),
  });
  hosts.formHost.enterForm(44);
  const spy = [];
  const audioSpy = Object.create(hosts.audio);
  audioSpy.playAudioEvent = (e) => { spy.push(e); return hosts.audio.playAudioEvent(e); };
  let clock = 1000;
  const play = createRoP5PlayLoop({
    boot, tables: boot.tables, audio: audioSpy, surface: boot.surface,
    storage: memStorage(), measure, now: () => clock,
  });
  return { boot, hosts, play, spy, advance: (ms = 16) => { clock += ms; } };
}
const BL_RECT = ROP5_PLAY_PANEL_RECTS.find((p) => p.name === 'backlog').rect;
const BL_TAP = [BL_RECT.x + (BL_RECT.w >> 1), BL_RECT.y + (BL_RECT.h >> 1)];
const AUTO_RECT = ROP5_PLAY_PANEL_RECTS.find((p) => p.name === 'auto').rect;
const AUTO_TAP = [AUTO_RECT.x + (AUTO_RECT.w >> 1), AUTO_RECT.y + (AUTO_RECT.h >> 1)];
let seq = 0;
const press = (play, x, y) => play.handleTouch({ seq: (seq += 1), kind: 'touch', phase: 'press', x, y });
const release = (play, x, y) => play.handleTouch({ seq: (seq += 1), kind: 'touch', phase: 'release', x, y });
const tapAt = (play, x, y) => { press(play, x, y); return release(play, x, y); };

async function openAtFirstLine() {
  const m = await mountedLoop();
  m.play.enterChapter(1, 1002);
  let f = null;
  for (let i = 0; i < 60; i += 1) { f = m.play.frame(); if (f.waits.includes('text')) break; }
  assert.ok(f.waits.includes('text'), 'reached the first text wait');
  return m;
}

test('L1 open: BackLogBtn mounts form 9, auto off, voice cut, typewriter held', async () => {
  const m = await openAtFirstLine();
  const last = m.play.sessionOf().vmPrintState().backlog.at(-1);
  assert.deepEqual({ speaker: last.speaker, voice: last.voice }, { speaker: 24, voice: 239 });
  m.play.handleTouch({ seq: 900, kind: 'touch', phase: 'press', x: AUTO_TAP[0], y: AUTO_TAP[1] });
  m.play.handleTouch({ seq: 901, kind: 'touch', phase: 'release', x: AUTO_TAP[0], y: AUTO_TAP[1] });
  const n0 = m.spy.length;
  const v = tapAt(m.play, BL_TAP[0], BL_TAP[1]);
  assert.equal(v.panel, 'backlog');
  assert.equal(m.play.status().backlog.open, true);
  assert.equal(m.play.status().backlog.total, 2);
  assert.equal(m.play.status().backlog.scrollbar, false);
  assert.equal(m.play.status().autoMode, false); // SetAutoMode(0,1) @0x145e94
  assert.deepEqual(m.spy[n0], { k: 'stop', bus: 2, ch: 0 }); // OnConstruct tail @0x13da84
  assert.equal(m.play.takeBacklogRequest().via, 'cEventTalkS::_pnlTouch_BackLogBtn__OnKeypress @0x145e3c');
  assert.ok(m.play.status().events.includes('backlog:open:talkS'));
  const r = JSON.stringify(m.play.frame().revealed);
  assert.equal(JSON.stringify(m.play.frame().revealed), r);
  assert.equal(JSON.stringify(m.play.frame().revealed), r);
  assert.equal(JSON.stringify(m.play.frame().revealed), r);
});

test('L1b typewriter hold on a ticking line: frozen while open, resumes after close', async () => {
  const m = await mountedLoop();
  m.play.startBlock(1);
  let f = null;
  for (let i = 0; i < 30; i += 1) { f = m.play.frame(); if (f.waits.includes('text')) break; }
  assert.ok(f.waits.includes('text'));
  assert.ok(f.revealed[0] > 0, 'the line ticks before the backlog opens');
  tapAt(m.play, BL_TAP[0], BL_TAP[1]);
  assert.equal(m.play.status().backlog.open, true);
  const frozen = JSON.stringify(m.play.frame().revealed);
  for (let i = 0; i < 12; i += 1) assert.equal(JSON.stringify(m.play.frame().revealed), frozen);
  assert.equal(m.play.status().backlog.areaShown, true);
  press(m.play, 440, 610);
  assert.equal(JSON.stringify(m.play.frame().revealed), frozen);
  release(m.play, 440, 610);
  assert.equal(m.play.status().backlog, null);
  const after = m.play.frame().revealed;
  assert.ok(after[0] > JSON.parse(frozen)[0], 'reveal resumes after SetDead');
});

test('L2 appear, voice replay, close, focus return', async () => {
  const m = await openAtFirstLine();
  tapAt(m.play, BL_TAP[0], BL_TAP[1]);
  for (let i = 0; i < 13; i += 1) m.play.frame();
  assert.equal(m.play.status().backlog.areaShown, true);
  const n0 = m.spy.length;
  press(m.play, 100, 40);
  m.play.frame();
  release(m.play, 100, 40);
  m.play.frame();
  const tail = m.spy.slice(n0);
  const si = tail.findIndex((e) => e.k === 'stop' && e.bus === 2 && e.ch === 0);
  assert.ok(si >= 0, 'voice stop before replay');
  assert.deepEqual(tail[si + 1], { k: 'play', bus: 2, ch: 0, id: 239, loop: 1 });
  press(m.play, 440, 610);
  m.play.frame();
  const cv = release(m.play, 440, 610);
  assert.equal(cv.verb, 'close');
  assert.equal(m.play.status().backlog, null);
  assert.deepEqual(m.spy.at(-1), { k: 'stop', bus: 2, ch: 0 }); // close cuts the voice, silent otherwise
  // Focus returns to the talk form. (This block-1002 line never ticks in the
  // offline loop on the base tree either — revealed stays [0] with no backlog
  // open; the hold itself is proven by L1b on a ticking line.)
  const av = tapAt(m.play, 500, 300);
  assert.ok(['reveal-skip', 'advanceText'].includes(av.verb), `talk tap verb ${av.verb}`);
});

test('L3 TalkN gate: print type 2 has no BackLogBtn', async () => {
  const m = await mountedLoop();
  m.play.enterChapter(1, 1002);
  let found = false;
  for (let i = 0; i < 150 && !found; i += 1) {
    const f = m.play.frame();
    if (!f.waits.includes('text')) continue;
    if (m.play.sessionOf().vmPrintState().type === 2) { found = true; break; }
    const a = tapAt(m.play, 500, 300);
    if (a.verb === 'reveal-skip') { m.play.frame(); tapAt(m.play, 500, 300); }
  }
  assert.ok(found, 'reached a type-2 (TalkN) text wait');
  const v = tapAt(m.play, BL_TAP[0], BL_TAP[1]);
  assert.notEqual(v.panel, 'backlog');
  assert.equal(m.play.status().backlog, null);
});

test('L4 focus: while form 9 exists every touch is its own', async () => {
  const m = await openAtFirstLine();
  tapAt(m.play, BL_TAP[0], BL_TAP[1]);
  const v = tapAt(m.play, AUTO_TAP[0], AUTO_TAP[1]);
  assert.equal(v.where, 'backlog');
  assert.equal(m.play.status().autoMode, false);
});
