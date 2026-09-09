/** P6-CD mission screen (gap G5): form 18 against real sheets + real blob.
 *
 * Real inputs: `public/assets6/containers/gameui.png` form 18 (1588 B, 28
 * registered) and `public/assets6/blobs/xlsx.png/container.bin` (SET_07/
 * SET_15/SET_16/SET_17). Pools are synthetic but follow the device's rules
 * (compact fills, s16 -1 = empty, states 0/1/2/3). No image file is opened;
 * pixels are counted numerically through a stub target.
 */
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseFttContainer, decodeFttEntry } from '../src/render/rop6/ftt.js';
import { parseRoP6Forms } from '../src/ui/rop6/forms.js';
import { rop6UiFormElements } from '../src/ui/rop6/binder.js';
import { rop6AbsoluteRects } from '../src/ui/rop6/screens.js';
import { parseRoP6Tables, getRoP6Cell, getRoP6Text } from '../src/game/rop6/tables.js';
import { createRop6AssetLoader } from '../src/render/rop6/assets.js';
import {
  ROP6_MISSION_BINDS,
  ROP6_MISSION_FORM_ID,
  ROP6_MISSION_HINT_LIST,
  ROP6_MISSION_HINT_PARTS,
  ROP6_MISSION_MEMBERS,
  ROP6_MISSION_TEXT,
  bindRoP6MissionInputs,
  createRoP6MissionModel,
  missionHintColor,
  missionHintFrame,
  missionReleaseOnHide,
  missionReleaseOnScroll,
  missionSubFrame,
  mountRoP6MissionScreen,
  rop6MissionAlignDecode,
  rop6MissionHintRowRect,
  rop6MissionHintScroll,
  rop6MissionLocationForField,
} from '../src/ui/rop6/mission.js';
import { paintRoP6MissionPlan, planRoP6MissionPaint } from '../src/render/rop6/mission-paint.js';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const A6 = path.join(ROOT, 'public', 'assets6');

let form18;
let blob18;
let info0;
let tables;

function loadForm18() {
  const bytes = new Uint8Array(fs.readFileSync(path.join(A6, 'containers', 'gameui.png')));
  const parsed = parseFttContainer(bytes, { name: 'gameui.png' });
  const kids = [];
  const walk = (l) => {
    for (const e of l) {
      if (e.file) kids.push(e);
      else if (e.children) walk(e.children);
    }
  };
  walk(parsed.entries);
  const dec = new Map();
  for (const k of kids) dec.set(k.path, decodeFttEntry(bytes, k, { name: 'gameui.png' }).data);
  const blobs = [];
  for (let i = 0; i < 56; i += 1) blobs.push(dec.get(`/1/${i}`));
  return { blobs, info: dec.get('/0'), forms: parseRoP6Forms(dec.get('/0'), blobs).forms };
}

before(() => {
  const loaded = loadForm18();
  blob18 = loaded.blobs[17];
  info0 = loaded.info;
  form18 = loaded.forms[17];
  tables = parseRoP6Tables(new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'xlsx.png', 'container.bin'))));
});

const s16at = (setNo, row, byteOff) => {
  const key = `SET_${String(setNo).padStart(2, '0')}`;
  const s = tables.sheets[key];
  return new DataView(s.rows.buffer, s.rows.byteOffset, s.rows.byteLength).getInt16(row * s.stride + byteOff, true);
};
const P = (n) => new Array(n).fill(-1);

test('P6-CD members: 28 joins match the real blob bytes', () => {
  assert.equal(ROP6_MISSION_FORM_ID, 18);
  assert.equal(blob18.length, 1588);
  assert.equal(form18.regOrder.length, 28);
  assert.equal(ROP6_MISSION_MEMBERS.length, 28);
  const els = rop6UiFormElements(blob18, info0, form18);
  assert.equal(els.length, 28);
  const abs = rop6AbsoluteRects(form18);
  const byOff = new Map(els.map((e) => [e.offset, e]));
  const kindsSeen = new Set();
  ROP6_MISSION_MEMBERS.forEach((m, i) => {
    const e = byOff.get(m.off);
    assert.ok(e, `member ${m.name} @${m.off} present in blob`);
    assert.equal(e.name, m.name);
    assert.equal(e.kindName, m.kind);
    assert.equal(e.id16, m.id16);
    assert.equal(e.id16, i + 1); // link words run 1..28 in member order
    const r = abs.get(m.off);
    assert.deepEqual({ x: r.x, y: r.y, w: r.w, h: r.h }, { ...m.rect });
    kindsSeen.add(m.kind);
    const reg = form18.regOrder.find((c) => c.offset === m.off);
    assert.ok(reg, `${m.name} registered`);
    if (m.touch) assert.equal(reg.idWord >>> 0, 0x4001);
    else assert.ok(reg.idWord === 0x1 || reg.idWord === 0x8001, `${m.name} idw`);
  });
  assert.deepEqual([...kindsSeen].sort(), ['Panel', 'Sprite', 'SpriteGroup']);
  // The hint templates are authored hidden (0x8001); the viewport is the
  // only touchable (0x4001).
  for (const m of ROP6_MISSION_MEMBERS) {
    const reg = form18.regOrder.find((c) => c.offset === m.off);
    if (m.off >= 728 && m.off <= 1160) assert.equal(reg.idWord >>> 0, 0x8001, m.name);
  }
  assert.equal(ROP6_MISSION_MEMBERS.filter((m) => m.touch).length, 1);
});

test('P6-CD binds: 6 base + 7 sub-row draws, zero OnAction', () => {
  assert.equal(ROP6_MISSION_BINDS.length, 13);
  const base = ROP6_MISSION_BINDS.filter((b) => b.row === undefined);
  assert.equal(base.length, 6);
  assert.deepEqual(base.map((b) => [b.mem, b.id]), [[0xb0, 3], [0x100, 3], [0xd4, 3], [0xd4, 1], [0x10c, 3], [0x110, 3]]);
  assert.ok(base.every((b) => b.id === 1 || b.id === 3)); // draw/keypress only
  const subs = ROP6_MISSION_BINDS.filter((b) => b.row !== undefined);
  assert.deepEqual(subs.map((b) => b.row), [0, 1, 2, 3, 4, 5, 6]);
  assert.ok(subs.every((b) => b.id === 3 && b.handler === 'OnDraw_SubMissionInfo'));
  // Sub rows are a 38px pitch starting at y 103.
  subs.forEach((b, i) => {
    const m = ROP6_MISSION_MEMBERS.find((x) => x.mem === b.mem);
    assert.deepEqual({ ...m.rect }, { x: 198, y: 103 + 38 * i, w: 863, h: 35 });
  });
});

test('P6-CD model: invalid big goal draws nothing (early return @0x17094e)', () => {
  for (const big of [-1, 278, 999]) {
    const m = createRoP6MissionModel({
      tables, epi: 0, bigGoalIdx: big, smallSlots: P(7), goalStateOf: () => 1,
      hintSlots: P(100), hintStateOf: () => 1, hintNewOf: () => 1, locationText: 'x',
    });
    assert.equal(m.empty, true);
    assert.equal(m.title, '');
    assert.deepEqual([...m.subs], []);
    assert.deepEqual([...m.hints], []);
    assert.equal(m.newCount, 0);
    assert.equal(m.chapter, '');
    assert.equal(m.location, '');
    assert.ok(m.refused.some((r) => r.startsWith('rop6-mission-big-oob-')));
  }
});

test('P6-CD model: title is "%d.%s" of ordinal+1 on real rows', () => {
  assert.equal(s16at(16, 111, 16), 0); // goal 111 opens episode 0
  assert.equal(s16at(16, 0, 16), 1);
  const m111 = createRoP6MissionModel({
    tables, epi: 0, bigGoalIdx: 111, smallSlots: P(7), goalStateOf: () => 0,
    hintSlots: P(100), hintStateOf: () => 0, hintNewOf: () => 0,
  });
  assert.equal(m111.empty, false);
  assert.equal(m111.ordinal, 0);
  assert.equal(m111.title, `1.${getRoP6Text(tables, getRoP6Cell(tables, 16, 111, 0))}`);
  const m0 = createRoP6MissionModel({
    tables, epi: 0, bigGoalIdx: 0, smallSlots: P(7), goalStateOf: () => 0,
    hintSlots: P(100), hintStateOf: () => 0, hintNewOf: () => 0,
  });
  assert.equal(m0.title, `2.${getRoP6Text(tables, getRoP6Cell(tables, 16, 0, 0))}`);
});

function subModel(slots, states) {
  return createRoP6MissionModel({
    tables, epi: 0, bigGoalIdx: 111, smallSlots: slots,
    goalStateOf: (idx) => states.get(idx) ?? 0,
    hintSlots: P(100), hintStateOf: () => 0, hintNewOf: () => 0,
  });
}

test('P6-CD model: subs list bare titles, state 2 sets the cleared bit', () => {
  const slots = P(7);
  slots[0] = 9;
  slots[1] = 10;
  const m = subModel(slots, new Map([[9, 1], [10, 2]]));
  assert.equal(m.shownSubs, 2);
  assert.equal(m.subs.length, 2);
  assert.deepEqual(m.subs.map((s) => [s.pos, s.goalIdx, s.state, s.cleared]), [[0, 9, 1, false], [1, 10, 2, true]]);
  assert.equal(m.clearedMask, 0b10);
  assert.equal(m.subs[0].text, getRoP6Text(tables, getRoP6Cell(tables, 16, 9, 0)));
  assert.ok(!/^\d+\./.test(m.subs[0].text), 'sub titles carry no ordinal prefix');
  // Seven valid slots fill all seven rows.
  const full = [6, 7, 8, 9, 10, 11, 12];
  const m7 = subModel(full, new Map(full.map((g) => [g, 1])));
  assert.equal(m7.shownSubs, 7);
  assert.equal(m7.clearedMask, 0);
});

test('P6-CD model: sub skips (state 0, OOB row) + positional slots', () => {
  const slots = P(7);
  slots[0] = 9;
  slots[1] = 10;
  slots[2] = 999;
  const m = subModel(slots, new Map([[9, 0], [10, 1]]));
  assert.equal(m.shownSubs, 1); // state-0 row 9 skipped, OOB 999 skipped
  assert.equal(m.subs[0].goalIdx, 10);
  assert.equal(m.subs[0].pos, 0); // accepted index compacts (r7, not r6)
  // The device reads slots 0..cnt-1 positionally: a hole at 0 hides slot 1.
  const hole = P(7);
  hole[1] = 9;
  const mh = subModel(hole, new Map([[9, 1]]));
  assert.equal(mh.shownSubs, 0);
});

function hintModel(slots, states, news) {
  return createRoP6MissionModel({
    tables, epi: 0, bigGoalIdx: 111, smallSlots: P(7), goalStateOf: () => 0,
    hintSlots: slots,
    hintStateOf: (i) => states.get(i) ?? 0,
    hintNewOf: (i) => news.get(i) ?? 0,
  });
}

test('P6-CD model: hints lock/show/clear with real sheet text', () => {
  const slots = P(100);
  slots[0] = 0;
  slots[1] = 1;
  slots[2] = 2;
  const m = hintModel(slots, new Map([[0, 1], [1, 2], [2, 3]]), new Map([[0, 1], [1, 0], [2, 1]]));
  assert.equal(m.hints.length, 3);
  assert.deepEqual(m.hints.map((h) => [h.order, h.xlsIdx, h.state, h.rowByte5, h.locked, h.isNew, h.clearMark]), [
    [0, 0, 1, 0, true, 1, false],
    [1, 1, 2, 1, false, 0, false],
    [2, 2, 3, 2, false, 1, true],
  ]);
  assert.deepEqual(m.hints.map((h) => h.number), ['01', '02', '03']); // "%.2d"
  assert.equal(m.newCount, 2);
  // Locked row shows SET_07 row 18 (pool 205508); shown rows show SET_17 col1.
  assert.equal(m.hints[0].text, getRoP6Text(tables, getRoP6Cell(tables, 7, 18, 0)));
  assert.ok(m.hints[0].text.startsWith('--'));
  assert.equal(getRoP6Cell(tables, 7, 18, 0), 205508);
  assert.equal(m.hints[1].text, getRoP6Text(tables, getRoP6Cell(tables, 17, 1, 1)));
  assert.notEqual(m.hints[1].text, m.hints[0].text);
  assert.equal(missionHintFrame(0), 1);
  assert.equal(missionHintFrame(1), 2);
  assert.equal(missionHintFrame(2), 1);
  assert.equal(missionHintColor(1), ROP6_MISSION_TEXT.hint.shownColor);
  assert.equal(missionHintColor(0), ROP6_MISSION_TEXT.hint.color);
  assert.equal(missionSubFrame(true), 0);
  assert.equal(missionSubFrame(false), 1);
});

test('P6-CD model: hint skips (state 0, OOB row) + new-bit normalisation', () => {
  const slots = P(100);
  slots[0] = 0;
  slots[1] = 1;
  slots[2] = 999;
  const m = hintModel(slots, new Map([[0, 0], [1, 2]]), new Map([[1, -1]]));
  assert.equal(m.hints.length, 1); // state-0 row 0 skipped, OOB 999 skipped
  assert.equal(m.hints[0].xlsIdx, 1);
  assert.equal(m.hints[0].isNew, 0); // -1 coerces to 0 (rsbs/adc @0x170a3c)
  assert.equal(m.newCount, 0);
});

test('P6-CD model: out-of-range hint states fall back to LOCKED (D1)', () => {
  const slots = P(100);
  slots[0] = 0;
  slots[1] = 1;
  const m = hintModel(slots, new Map([[0, -1], [1, 9]]), new Map());
  assert.equal(m.hints.length, 2);
  // byte5 keeps its init 0 (strb @0x1709de) -> the LOCKED leg @0x170c16.
  assert.deepEqual(m.hints.map((h) => [h.rowByte5, h.locked, h.clearMark]), [[0, true, false], [0, true, false]]);
  assert.equal(m.hints[0].text, getRoP6Text(tables, getRoP6Cell(tables, 7, 18, 0)));
  assert.equal(m.hints[1].text, m.hints[0].text);
});

test('P6-CD model: chapter from SET_15 col3, location is a host input', () => {
  const m = createRoP6MissionModel({
    tables, epi: 0, bigGoalIdx: 111, smallSlots: P(7), goalStateOf: () => 0,
    hintSlots: P(100), hintStateOf: () => 0, hintNewOf: () => 0, locationText: 'L0',
  });
  const dv = new DataView(
    tables.sheets.SET_16.rows.buffer,
    tables.sheets.SET_16.rows.byteOffset,
    tables.sheets.SET_16.rows.byteLength,
  );
  const epi2 = dv.getInt32(111 * 20 + 12, true);
  assert.ok(epi2 >= 0 && epi2 < 24);
  assert.equal(m.chapter, getRoP6Text(tables, getRoP6Cell(tables, 15, epi2, 3)));
  assert.ok(m.chapter.length > 0);
  assert.equal(m.location, 'L0');
  const m2 = createRoP6MissionModel({
    tables, epi: 0, bigGoalIdx: 111, smallSlots: P(7), goalStateOf: () => 0,
    hintSlots: P(100), hintStateOf: () => 0, hintNewOf: () => 0,
  });
  assert.equal(m2.location, '');
});

test('P6-CD scroll: GetDrawItemIndex shape on viewport 324 / rowH 117', () => {
  assert.equal(ROP6_MISSION_HINT_LIST.viewportH, 324);
  assert.equal(ROP6_MISSION_HINT_LIST.rowH, 117);
  assert.deepEqual(rop6MissionHintScroll(0, 0), { first: 0, last: -1, y0: 0, max: 0, count: 0, scroll: 0 });
  const two = rop6MissionHintScroll(2, 50);
  assert.equal(two.max, 0); // 2*117 < 324: no travel
  assert.deepEqual([two.first, two.last, two.y0], [0, 1, 0]);
  const ten = rop6MissionHintScroll(10, 0);
  assert.equal(ten.max, 10 * 117 - 324);
  assert.deepEqual([ten.first, ten.last, ten.y0], [0, 2, 0]); // 324/117 = 2.76
  const exact = rop6MissionHintScroll(10, 27);
  assert.deepEqual([exact.first, exact.last], [0, 2]); // span 351 = 3*117 -> -1
  const sc = rop6MissionHintScroll(10, 200);
  assert.deepEqual([sc.first, sc.last, sc.y0], [1, 4, 1 * 117 - 200]);
  const clamped = rop6MissionHintScroll(10, 99999);
  assert.equal(clamped.scroll, clamped.max);
  assert.equal(clamped.last, 9); // count-1 clamp
  const rr = rop6MissionHintRowRect(2, ten);
  assert.deepEqual(rr, { x: 0, y: 385 + 2 * 117, w: 1155, h: 117 });
});

test('P6-CD taps: viewport scrolls, everything else is display-only', () => {
  const slots = P(100);
  for (let i = 0; i < 8; i += 1) slots[i] = i;
  const states = new Map();
  const news = new Map();
  for (let i = 0; i < 8; i += 1) {
    states.set(i, 2);
    news.set(i, 1);
  }
  const model = hintModel(slots, states, news);
  const screen = mountRoP6MissionScreen(model);
  assert.equal(screen.formId, 18);
  assert.equal(screen.badge, 8);
  // A tap without drag is a no-op, wherever it lands.
  assert.equal(screen.tap(500, 500).intent, 'mission-hint-tap');
  assert.deepEqual(screen.tap(500, 500).released, []);
  assert.equal(screen.tap(500, 40).intent, 'none'); // title area
  assert.equal(screen.tap(500, 120).intent, 'none'); // sub row 0
  assert.equal(screen.tap(300, 30).intent, 'none'); // chapter/location band
  // Drag scrolls and releases scrolled-out new-marks by xls row.
  const d = screen.drag(200);
  assert.equal(d.intent, 'mission-hint-scroll');
  assert.equal(d.scroll, 200);
  assert.deepEqual(d.released, [0]); // oldFirst 0 .. newFirst-1 0
  assert.equal(screen.badge, 7); // live: 8 - 1 (@0x17006a-@0x170078)
  const d2 = screen.drag(-200);
  assert.equal(d2.scroll, 0);
  assert.deepEqual(d2.released, [3, 4]); // newLast+1 .. oldLast
  assert.equal(screen.badge, 5); // 7 - 2
  assert.deepEqual(missionReleaseOnScroll(model.hints, screen.scroll, screen.scroll), []);
  // Hiding releases the drawable window minus already-released rows.
  assert.deepEqual(screen.hide(), { intent: 'mission-hide', released: [1, 2] });
  assert.equal(screen.badge, 3); // 5 - 2; row 0 never re-releases
  // Show sets: first shownSubs sub panels visible.
  const sm = subModel([9, 10, -1, -1, -1, -1, -1], new Map([[9, 1], [10, 1]]));
  const ss = mountRoP6MissionScreen(sm);
  assert.equal(ss.shownSubs, 2);
  assert.equal(ss.subShown(0), true);
  assert.equal(ss.subShown(1), true);
  assert.equal(ss.subShown(2), false);
});

test('P6-CD adapter: missing loop getters refuse by name', () => {
  const small = P(7);
  const hints = P(100);
  const full = bindRoP6MissionInputs({
    tables, epi: 3, bigGoalIdxOf: () => 111, smallSlots: small, goalStateOf: () => 1,
    hintSlots: hints, hintStateOf: () => 1, hintNewOf: () => 0, locationText: 'L',
  });
  assert.deepEqual(full.refused, []);
  assert.equal(full.bigGoalIdx, 111);
  const bare = bindRoP6MissionInputs({});
  for (const tag of ['loop:tables', 'loop:epiNum', 'loop:bigGoalIdxOf', 'loop:smallSlots', 'loop:hintSlots', 'host:locationText']) {
    assert.ok(bare.refused.includes(tag), tag);
  }
  assert.ok(bare.refused.includes('loop:getGoalState'));
  assert.ok(bare.refused.includes('loop:getHintStateByGetIdx'));
  assert.ok(bare.refused.includes('loop:getHintNewByGetIdx'));
});

test('P6-CD indent: real set-138 frames measure the +0x144 rule', async () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(A6, 'manifest.json'), 'utf8'));
  const loader = createRop6AssetLoader({ manifest, fetchBytes: async (rel) => fs.readFileSync(path.join(A6, rel)) });
  const f0 = await loader.loadImage(138, 0);
  const f1 = await loader.loadImage(138, 1);
  assert.deepEqual([f0.w, f0.h, f1.w, f1.h], [27, 27, 27, 27]);
  const indent = Math.max(f0.w, f1.w) + 8; // max(W0,W1)+8 @0x16f7ba-@0x16f7f4, >0 guard @0x16f7ee
  assert.equal(indent, 35);
  const h0 = await loader.loadImage(94, 1);
  const h1 = await loader.loadImage(94, 2);
  assert.deepEqual([h0.w, h0.h, h1.w, h1.h], [66, 55, 66, 55]);
});

function populatedScreen() {
  const small = P(7);
  small[0] = 9;
  small[1] = 10;
  const hslots = P(100);
  hslots[0] = 0;
  hslots[1] = 1;
  hslots[2] = 2;
  const model = createRoP6MissionModel({
    tables, epi: 0, bigGoalIdx: 111, smallSlots: small,
    goalStateOf: (idx) => (idx === 9 ? 1 : idx === 10 ? 2 : 0),
    hintSlots: hslots,
    hintStateOf: (i) => [1, 2, 3][i] ?? 0,
    hintNewOf: (i) => (i === 0 || i === 2 ? 1 : 0),
    locationText: 'LOC',
  });
  return mountRoP6MissionScreen(model);
}

test('P6-CD plan: texts, bullets and marks with byte-cited layout', () => {
  const screen = populatedScreen();
  const { ops, refused } = planRoP6MissionPaint(screen, { indent: 35 });
  assert.deepEqual(refused, []);
  const texts = ops.filter((o) => o.t === 'text');
  const byArea = new Map(texts.map((o) => [o.area, o]));
  // Title: x = panel.x, y = panel.y + H/2, pale cyan, mode 0x10.
  const title = byArea.get('title');
  assert.equal(title.str, screen.model.title);
  assert.deepEqual([title.x, title.y, title.w, title.mode, title.color], [178, 20 + 32, 883, 0x10, ROP6_MISSION_TEXT.title.color]);
  // Sub rows: bare titles at row.x + indent, y = H/2 + 3, mauve.
  const sub0 = byArea.get('sub0');
  assert.equal(sub0.str, screen.model.subs[0].text);
  assert.deepEqual([sub0.x, sub0.y, sub0.color], [198 + 35, 103 + 17 + 3, ROP6_MISSION_TEXT.sub.color]);
  // Bullets request the proven sets/frames; anchors are byte-proven (round 10).
  const blits = ops.filter((o) => o.t === 'blit');
  const subBullets = blits.filter((o) => o.set === 138);
  assert.deepEqual(subBullets.map((o) => o.frame), [1, 0]); // active, cleared
  assert.ok(subBullets.every((o) => o.rectProof === 'byte'));
  assert.ok(subBullets.every((o) => o.anchor === 'left-center'));
  const hintBullets = blits.filter((o) => o.set === 94);
  assert.deepEqual(hintBullets.map((o) => o.frame), [1, 2, 1]); // byte5 0/1/2
  assert.deepEqual([hintBullets[0].x, hintBullets[0].y], [140, 385 + 25]); // IndexBG rel
  assert.ok(hintBullets.every((o) => o.rectProof === 'byte' && o.anchor === 'top-left'));
  // Hint numbers are centered "%.2d" in dark ink; texts carry state colors.
  assert.equal(byArea.get('hint0-num').str, '01');
  assert.equal(byArea.get('hint1-num').color, ROP6_MISSION_TEXT.hintNum.color);
  assert.equal(byArea.get('hint1-text').color, ROP6_MISSION_TEXT.hint.shownColor);
  assert.equal(byArea.get('hint0-text').color, ROP6_MISSION_TEXT.hint.color);
  assert.equal(byArea.get('hint2-text').color, ROP6_MISSION_TEXT.hint.color);
  // New-mark XOR clear-mark: hint0 new, hint1 neither, hint2 new (wins).
  const areas = new Set(ops.map((o) => o.area));
  assert.ok(areas.has('hint0-new') && !areas.has('hint0-clear'));
  assert.ok(!areas.has('hint1-new') && !areas.has('hint1-clear'));
  assert.ok(areas.has('hint2-new') && !areas.has('hint2-clear'));
  // Chapter + location both draw (independent legs).
  assert.equal(byArea.get('chapter').str, screen.model.chapter);
  assert.equal(byArea.get('location').x, 16 + 629); // x = panel.x + W (right rule)
  // Hint part offsets are template-abs minus box-abs.
  assert.deepEqual({ ...ROP6_MISSION_HINT_PARTS.text }, { dx: 243, dy: 18, w: 742, h: 70 });
  // Empty model: backgrounds only, zero texts.
  const empty = mountRoP6MissionScreen(createRoP6MissionModel({ tables, epi: 0, bigGoalIdx: -1 }));
  const pe = planRoP6MissionPaint(empty, { indent: 35 });
  assert.ok(pe.ops.length > 0 && pe.ops.every((o) => o.t === 'blob'));
  // Missing indent refuses the sub texts, keeps the bullets.
  const pi = planRoP6MissionPaint(screen, {});
  assert.ok(pi.refused.includes('rop6-mission-indent-missing'));
  assert.ok(pi.ops.some((o) => o.area === 'sub0-bullet'));
  assert.ok(!pi.ops.some((o) => o.area === 'sub0'));
});

function makeTarget(w, h) {
  const data = new Uint8Array(w * h * 4);
  const calls = [];
  const put = (x, y, ww, hh, argb) => {
    const a = (argb >>> 24) & 255;
    const r = (argb >>> 16) & 255;
    const g = (argb >>> 8) & 255;
    const b = argb & 255;
    for (let yy = y; yy < y + hh; yy += 1) {
      for (let xx = x; xx < x + ww; xx += 1) {
        if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
        const q = (yy * w + xx) * 4;
        data[q] = r;
        data[q + 1] = g;
        data[q + 2] = b;
        data[q + 3] = a;
      }
    }
  };
  return {
    calls,
    data,
    fillRect: (x, y, ww, hh, argb) => {
      calls.push(['fillRect', x, y, ww, hh, argb]);
      put(x, y, ww, hh, argb);
    },
    blit: (set, frame, x, y, info) => {
      calls.push(['blit', set, frame, x, y]);
      put(x, y, info.w, info.h, 0xff808080);
    },
    blitBlob: (off, x, y, info) => {
      calls.push(['blitBlob', off, x, y]);
      put(x, y, Math.min(info.w, 64), Math.min(info.h, 16), 0xff404040);
    },
    text: (str, x, y, info) => {
      calls.push(['text', str, x, y, info.color, info.mode]);
      put(x, y, Math.min(info.w, 64), 12, info.color);
    },
    ink: () => {
      let n = 0;
      for (let i = 3; i < data.length; i += 4) if (data[i] !== 0) n += 1;
      return n;
    },
    px: (x, y) => Array.from(data.subarray((y * w + x) * 4, (y * w + x) * 4 + 4)),
  };
}

test('P6-CD paint: populated plan inks every layer; gaps refuse, never throw', () => {
  const screen = populatedScreen();
  const plan = planRoP6MissionPaint(screen, { indent: 35 });
  const art = {
    image: (set, frame) => {
      if (set === 138 && (frame === 0 || frame === 1)) return { w: 20 + frame, h: 22 };
      if (set === 94 && (frame === 1 || frame === 2)) return { w: 30, h: 30 };
      return null;
    },
    blob: (off) => ({ w: 8, h: 8 }),
  };
  const t = makeTarget(1280, 768);
  const r = paintRoP6MissionPlan(plan, t, art);
  assert.deepEqual(r.refused, []);
  assert.ok(r.painted.text > 0 && r.painted.blit > 0 && r.painted.blob > 0);
  assert.ok(t.ink() > 2000, `ink landed (${t.ink()} px)`);
  // The title ink sits where the title op says, in title color.
  const titleCall = t.calls.find((c) => c[0] === 'text' && c[1] === screen.model.title);
  assert.ok(titleCall);
  assert.deepEqual([titleCall[2], titleCall[3], titleCall[4]], [178, 52, ROP6_MISSION_TEXT.title.color]);
  assert.deepEqual(t.px(178, 52), [0xc9, 0xe5, 0xe5, 0xff]);
  // A blank buffer fails: the empty plan paints zero texts.
  const empty = mountRoP6MissionScreen(createRoP6MissionModel({ tables, epi: 0, bigGoalIdx: -1 }));
  const t2 = makeTarget(1280, 768);
  const r2 = paintRoP6MissionPlan(planRoP6MissionPaint(empty, { indent: 35 }), t2, art);
  assert.equal(r2.painted.text, 0);
  assert.ok(t2.ink() < t.ink());
  // Missing art refuses the op by name and skips it.
  const t3 = makeTarget(1280, 768);
  const r3 = paintRoP6MissionPlan(plan, t3, { image: () => null, blob: () => null });
  assert.ok(r3.refused.includes('rop6-mission-art-missing-138:1'));
  assert.ok(r3.refused.includes('rop6-mission-art-missing-94:2'));
  assert.ok(r3.refused.some((x) => x.startsWith('rop6-mission-blob-missing-')));
  assert.ok(r3.painted.text > 0, 'texts survive missing art');
  assert.ok(t3.ink() > 0);
});

test('P6-CD refusals: garbage inputs never throw', () => {
  const m = createRoP6MissionModel(null);
  assert.equal(m.empty, true);
  assert.ok(m.refused.length > 0);
  const m2 = createRoP6MissionModel({
    tables, epi: 0, bigGoalIdx: 111, smallSlots: [9], goalStateOf: () => { throw new Error('x'); },
    hintSlots: [0], hintStateOf: () => 1, hintNewOf: () => { throw new Error('y'); },
  });
  assert.equal(m2.empty, false);
  assert.ok(m2.refused.some((r) => r.includes('goalState-threw')));
  assert.ok(m2.refused.some((r) => r.includes('hintNew-threw')));
  assert.ok(m2.refused.some((r) => r.includes('pool-short')));
  const r = paintRoP6MissionPlan({ ops: [{ t: 'bogus' }, null], refused: [] }, makeTarget(8, 8), {});
  assert.equal(r.painted.skipped, 2);
  assert.deepEqual(rop6MissionHintScroll(-5, -9), { first: 0, last: -1, y0: 0, max: 0, count: 0, scroll: 0 });
});

// ---------- P6-CE round 10 ----------
test('P6-CE round 10: align bytes decode (retires rop6-mission-drawstring-align)', () => {
  // GetXByAlign @0x192e3c / GetYByAlign @0x192e54 (+ DrawImg's inline twins
  // @0x1a024a-5c): bit1 = h-center, bit2 = h-right, bit4 = v-middle,
  // bit5 = v-bottom; bits 0/3/6/7 never tested.
  assert.deepEqual(rop6MissionAlignDecode(0x10), { h: 'left', v: 'middle' });
  assert.deepEqual(rop6MissionAlignDecode(0x11), { h: 'left', v: 'middle' }); // bit0 ignored
  assert.deepEqual(rop6MissionAlignDecode(0x12), { h: 'center', v: 'middle' }); // DrawStringCenter @0x193100
  assert.deepEqual(rop6MissionAlignDecode(0x14), { h: 'right', v: 'middle' });
  assert.deepEqual(rop6MissionAlignDecode(9), { h: 'left', v: 'top' }); // DrawImg [sp+4]: hint IndexBG, mov @0x1702d2 / str @0x1702da
  assert.deepEqual(rop6MissionAlignDecode(0x11), rop6MissionAlignDecode(0x10)); // DrawImg [sp+4]: sub bullet, mov @0x17052e / str @0x170536
  // Every shipped mission text area decodes; all are vertically middle.
  for (const st of Object.values(ROP6_MISSION_TEXT)) {
    const a = rop6MissionAlignDecode(st.align);
    assert.equal(a.v, 'middle');
    assert.ok(['left', 'center', 'right'].includes(a.h));
  }
  assert.equal(rop6MissionAlignDecode(ROP6_MISSION_TEXT.location.align).h, 'right'); // x = panel.x + W
});

test('P6-CE round 10: location resolves from shipped field bytes (retires rop6-mission-location-source)', () => {
  const slm = new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'slm.png', '0.bin')));
  const f1 = new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'slm.png', '1_1.bin')));
  const f0 = new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'slm.png', '1_0.bin')));
  // field+0x64 = pool + s32(rec+0x2c) @0x1ab182-96 = the map DESC string.
  assert.equal(rop6MissionLocationForField(f1, slm), '서울역 광장');
  assert.equal(rop6MissionLocationForField(f0, slm), ''); // both offs -1 @0x1ab182 blt
  // Device-empty legs (cbz/ldrb @0x170ad8-86): malformed input draws nothing.
  assert.equal(rop6MissionLocationForField(new Uint8Array(16), slm), '');
  assert.equal(rop6MissionLocationForField(f1, new Uint8Array(4)), '');
  assert.equal(rop6MissionLocationForField(null, slm), '');
  assert.equal(rop6MissionLocationForField(f1, null), '');
  const bad = new Uint8Array(f1);
  new DataView(bad.buffer).setInt32(44, -1, true);
  assert.equal(rop6MissionLocationForField(bad, slm), '');
  const oob = new Uint8Array(f1);
  new DataView(oob.buffer).setInt32(44, 0x7fffffff, true);
  assert.equal(rop6MissionLocationForField(oob, slm), '');
});

test('P6-CE round 10: plan carries decoded aligns; anchors are byte-proven', () => {
  const screen = populatedScreen();
  const { ops } = planRoP6MissionPaint(screen, { indent: 35 });
  const texts = ops.filter((o) => o.t === 'text');
  assert.ok(texts.length > 0 && texts.every((o) => o.align && o.align.v === 'middle'));
  assert.deepEqual(texts.find((o) => o.area === 'location').align, { h: 'right', v: 'middle' });
  assert.deepEqual(texts.find((o) => o.area === 'hint0-num').align, { h: 'center', v: 'middle' });
  assert.deepEqual(texts.find((o) => o.area === 'title').align, { h: 'left', v: 'middle' });
  // Sub bullet: X = 0 const @0x170512, Y = H/2 @0x17051e, align left-middle.
  const sub = ops.find((o) => o.area === 'sub0-bullet');
  assert.deepEqual([sub.x, sub.y, sub.h, sub.anchor, sub.rectProof], [198, 103, 35, 'left-center', 'byte']);
  // Hint IndexBG: X/Y = [menu+0x168]/[menu+0x16c] = IndexBG minus HintBox =
  // (140-0, 410-385) = (140, 25) @0x16f86e/@0x16f880, align left-top.
  const hint = ops.find((o) => o.area === 'hint0-bullet');
  assert.deepEqual([hint.x, hint.y, hint.anchor, hint.rectProof], [140, 385 + 25, 'top-left', 'byte']);
  // The IndexNumber (151,35,44,35) centers EXACTLY on the IndexBG (140,25
  // +66x55): both rects proven by the shipped art, not just the code.
  const P = ROP6_MISSION_HINT_PARTS;
  assert.equal(P.indexBg.dx + (P.indexBg.w >> 1), P.indexNum.dx + (P.indexNum.w >> 1)); // 173 == 173
  assert.equal(P.indexBg.dy + (P.indexBg.h >> 1), P.indexNum.dy + (P.indexNum.h >> 1)); // 52 == 52
});

test('P6-CE round 10: executor left-center matches the device adjust legs', () => {
  // Device: top = Y - imgH/2 with Y = H/2 (middle leg @0x1a02b4); row H = 35,
  // set-138 art 27x27 -> top = rowTop + 17 - 13 = rowTop + 4.
  const screen = populatedScreen();
  const plan = planRoP6MissionPaint(screen, { indent: 35 });
  const art = { image: (set) => (set === 138 ? { w: 27, h: 27 } : null), blob: () => ({ w: 8, h: 8 }) };
  const t = makeTarget(1280, 768);
  paintRoP6MissionPlan(plan, t, art);
  const subBlit = t.calls.find((c) => c[0] === 'blit' && c[1] === 138);
  assert.deepEqual([subBlit[3], subBlit[4]], [198, 103 + 4]); // x = row-left, y = centered top
});
