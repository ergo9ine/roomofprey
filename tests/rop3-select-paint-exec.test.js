/** Pack-3 select PAINT EXECUTION proof: the decoded paint lands pixels.
 *
 *  Paints a 3-choice select (op 87) at TWO display sizes plus the 2-choice
 *  popup arm (op 88), asserting: the backdrop rect (live W/H, bl @0x38fb0
 *  @0x47658 / 0x4B4A4A @0x479ac / level 3 @0x47644), the divider rect +
 *  colour (bl @0x3e2b4 @0x47750 / 0x3B352C @0x479b8 / (CX-66, boxY+30,
 *  134, 1)), each row's TEXT COLOUR for cursor 0 and cursor 1 (the colour
 *  follows the cursor cell the touch code writes — strhne @0x41f10), the
 *  text x per arm (CX @0x47520 / CX-66 @0x47740 / boxX+7 @0x47b28), and
 *  the STimer clock cells at (W-19, H-25) — bl @0x42094 @0x47618 draws the
 *  SERVED children 0x11/0x12 of i/MGR_GUI (rec 82; _cGUIImage Gbm bank,
 *  Gbm_getGbm bl @0x5a374, DM_DrawEffect bl @0x3da44: 0x11 at x+3 @0x421dc,
 *  0x12 at x @0x4214c). A BLANK canvas scores 0: every refusal path throws
 *  BEFORE any pixel lands, and a clock whose host seam is absent fails
 *  closed on the CLOCK ONLY, by the record NAME.
 *
 *  All coordinates are computed from the LIVE screen inputs the plan was
 *  built with — no device-derived value is baked anywhere (proven by the
 *  CX=118@W=240 case: text follows the seam, never W>>1).
 *
 *  Native binary is never opened here; words are pinned by
 *  tests/rop3-select-paint-words2.test.js; geometry by
 *  tests/rop3-select-build.test.js. Run individually:
 *  `node --test tests/rop3-select-paint-exec.test.js`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { rop3Css565 } from '../src/render/rop3/prim565.js';
import {
  rop3SelectGeometry,
  describeRoP3SelectDraw,
  paintRoP3SelectPlan,
  rop3SelectTextX,
  ROP3_PAINT,
} from '../src/render/rop3/select.js';
import { createRoP3SelectAdapter } from '../src/ui/rop3/select.js';
import { loadRoP3Scenario } from '../src/game/rop3/scenario.js';
import { RoP3GameSession } from '../src/game/rop3/vm-rop3.js';
import { ROP3_PACK } from '../src/game/registry.js';

const PW = ROP3_PAINT.paint;

/** Recording 2D sink: logs every pixel-landing call with the style state. */
function makeSink() {
  const log = [];
  return {
    log,
    globalAlpha: 1, fillStyle: '', textBaseline: '', textAlign: '',
    save() { log.push(['save']); },
    restore() { log.push(['restore']); },
    fillRect(x, y, w, h) { log.push(['fillRect', { x, y, w, h, rgb: this.fillStyle, alpha: this.globalAlpha }]); },
    fillText(text, x, y) { log.push(['fillText', { text, x, y, rgb: this.fillStyle, align: this.textAlign }]); },
    drawImage(img, x, y) { log.push(['drawImage', { img: img.tag, x, y }]); },
  };
}
const fills = (sink) => sink.log.filter(([k]) => k === 'fillRect');
const texts = (sink) => sink.log.filter(([k]) => k === 'fillText');
const images = (sink) => sink.log.filter(([k]) => k === 'drawImage');

/* ---------------- 3-choice at TWO display sizes ---------------- */

function paintThreeChoice(W, H, CX, sel) {
  const g = rop3SelectGeometry({ op: 87, W, H, rowHs: [26, 26, 26] });
  const plan = describeRoP3SelectDraw({
    geometry: g, texts: ['go', 'stay', 'use'], sel,
    screen: { W, H, CX },
  });
  const sink = makeSink();
  const audit = paintRoP3SelectPlan(sink, plan, {});
  return { g, plan, sink, audit };
}

test('3-choice @240x400: backdrop rect live, cursor colours, text at live CX', () => {
  const { sink, audit } = paintThreeChoice(240, 400, 120, 0);
  assert.deepEqual(audit.backdrop, { x: 0, y: 279, w: 240, h: 121, rgb: '#4b4a4a', blendLevel: 3 });
  assert.deepEqual(fills(sink)[0][1], { x: 0, y: 279, w: 240, h: 121, rgb: '#4b4a4a', alpha: 0.5 },
    'the FIRST pixel is the dim panel below the box (50/50 approximation of the level-3 LUT)');
  assert.equal(fills(sink).length, 1, 'NO row background fills (@0x6631c calls zero fill routines)');
  assert.equal(audit.divider, null, '3-choice is not the 2-choice popup arm: no divider');
  assert.deepEqual(audit.texts.map((t) => [t.row, t.x, t.y, t.color]), [
    [0, 120, 279, '#ffffff'],
    [1, 120, 313, '#c7c1b8'],
    [2, 120, 347, '#c7c1b8'],
  ], 'cursor 0 white @0x4746c, unselected 0xC7C1B8 @0x47530, block tops on the pinned row rects');
  assert.deepEqual(texts(sink).map(([, t]) => [t.text, t.x, t.rgb]), [
    ['go', 120, '#ffffff'], ['stay', 120, '#c7c1b8'], ['use', 120, '#c7c1b8'],
  ]);
});

test('3-choice @200x360: every position moved with the live screen (nothing baked)', () => {
  const { sink, audit } = paintThreeChoice(200, 360, 100, 1);
  assert.deepEqual(audit.backdrop, { x: 0, y: 239, w: 200, h: 121, rgb: '#4b4a4a', blendLevel: 3 });
  assert.deepEqual(audit.texts.map((t) => [t.row, t.x, t.y, t.color]), [
    [0, 100, 239, '#c7c1b8'],
    [1, 100, 273, '#ffffff'],
    [2, 100, 307, '#c7c1b8'],
  ], 'cursor 1 moved the WHITE word with the cursor (strhne @0x41f10 decides, not the row)');
  assert.deepEqual(fills(sink)[0][1], { x: 0, y: 239, w: 200, h: 121, rgb: '#4b4a4a', alpha: 0.5 });
});

test('live CX is honoured over W>>1 (never derived, never baked)', () => {
  const { plan } = paintThreeChoice(240, 400, 118, 0);
  const pt = plan.draws.filter((d) => d.kind === 'text');
  assert.deepEqual([...new Set(pt.map((t) => t.x))], [118], 'text follows the seam CX=118 at W=240');
});

/* ---------------- 2-choice popup arm: the divider + 0xC6BEAF ---------------- */

test('2-choice @240x400 and @200x360: divider rect+colour, cursor-decided pair', () => {
  for (const [W, H, CX, boxY] of [[240, 400, 120, 279], [200, 360, 100, 239]]) {
    const g = rop3SelectGeometry({ op: 88, W, H, rowHs: [26, 26] });
    for (const sel of [0, 1]) {
      const plan = describeRoP3SelectDraw({ geometry: g, texts: ['yes', 'no'], sel, screen: { W, H, CX } });
      const sink = makeSink();
      const audit = paintRoP3SelectPlan(sink, plan, {});
      const div = plan.draws.find((d) => d.kind === 'divider');
      assert.deepEqual([div.x, div.y, div.w, div.h, div.rgb], [CX - 66, boxY + 30, 134, 1, '#3b352c'],
        `divider (CX-66, boxY+30, 134, 1) 0x3B352C @ W=${W} sel=${sel}`);
      const divFill = fills(sink)[1];
      assert.deepEqual(divFill[1], { x: CX - 66, y: boxY + 30, w: 134, h: 1, rgb: '#3b352c', alpha: 1 },
        'DM_FillRectRGB lands opaque right after the backdrop');
      assert.deepEqual(audit.texts.map((t) => t.color),
        sel === 0 ? ['#ffffff', '#c6beaf'] : ['#c6beaf', '#ffffff'],
        'popup pair: cursor row white @0x47754, the other 0xC6BEAF @0x477d4');
      assert.deepEqual([...new Set(plan.draws.filter((d) => d.kind === 'text').map((t) => t.x))], [CX - 66],
        'popup text x-arm CX-66 (@0x47740)');
    }
  }
});

/* ---------------- text x per arm ---------------- */

test('rop3SelectTextX places the three pinned arms live', () => {
  assert.equal(rop3SelectTextX('center', { CX: 120, boxX: 23 }), 120, '@0x47520 live CX');
  assert.equal(rop3SelectTextX('center', { CX: 100, boxX: 3 }), 100, 'live, not 120');
  assert.equal(rop3SelectTextX('popup', { CX: 120, boxX: 23 }), 54, '@0x47740 CX-66');
  assert.equal(rop3SelectTextX('popup', { CX: 100, boxX: 3 }), 34, 'CX-66 on the smaller screen');
  assert.equal(rop3SelectTextX('inset', { CX: 120, boxX: 23 }), 30, '@0x47b28 mov #0x1e == boxX+7 @ W=240');
  assert.equal(rop3SelectTextX('inset', { CX: 100, boxX: 3 }), 10, 'boxX+7 live — the IMMEDIATE 30 was the 240 layout');
  assert.throws(() => rop3SelectTextX('right-edge', { CX: 120, boxX: 23 }), RangeError);
  assert.throws(() => rop3SelectTextX('center', { CX: 120 }), /boxX/);
});

/* ---------------- clock: wired to the STimer the port already runs ---------------- */

test('clock wired: the two digit cells land at (W-19, H-25) on their native offsets', () => {
  // MOVE-BACK-MEANS: the (x+3 / x) cell pair goes BACK to the old
  // width-adjacent guess ONLY IF the native cell geometry stops standing —
  // id 0x11 drawn at x+3 (`add r1,r6,#3 @0x421dc`, `bl @0x3da44 @0x421ec`)
  // THEN id 0x12 at x (`mov r1,r6 @0x4214c`, `bl @0x4215c` after
  // `b @0x420e0`), both cells from `i/MGR_GUI` children 17/18 via
  // Gbm_getGbm `bl @0x5a374` (@0x42184/@0x420f0) on _cGUIImage [GOT+0x5a4].
  // MOVE-BACK-MEANS: the turned pins below (`tens`/`units` FROM THE
  // COUNTDOWN, e.g. [42,4,2] for 42 s) go back ONLY if the words2 clock
  // decode stops standing — the value word is mainFrame[0] (`ldr r3,[r0]
  // @0x420ac`, MainFrame_Get @0x84df8), tens is DISCARDED (`mul r2 @0x420c4`
  // overwrites), and units = frameCount mod 10 gates 0x11 (`cmp #4 @0x420d0`
  // / `ble @0x420d4`). Until then the gate runs on the live frameNo twin.
  const g = rop3SelectGeometry({ op: 87, W: 240, H: 400, rowHs: [26, 26, 26] });
  const plan = describeRoP3SelectDraw({
    geometry: g, texts: ['a', 'b', 'c'], sel: 0,
    screen: { W: 240, H: 400, CX: 120 }, timer: { displaySeconds: 42, frameNo: 2 },
  });
  const clock = plan.draws.at(-1);
  assert.equal(clock.kind, 'clock');
  assert.deepEqual([clock.x, clock.y], [221, 375], '(W-19 @0x47604, H-25 @0x47600)');
  assert.deepEqual([clock.value, clock.frameNo, clock.units, clock.gateOpen, ...clock.sprites], [42, 2, 2, true, 0x11, 0x12]);
  assert.equal(clock.record, 'i/MGR_GUI', 'the op names the served bank record');
  assert.deepEqual([clock.cells.tens.dx, clock.cells.units.dx], [3, 0], '@0x421dc / @0x4214c');
  const sink = makeSink();
  const audit = paintRoP3SelectPlan(sink, plan, {
    clockSprites: { 0x11: { tag: 'gated', width: 9 }, 0x12: { tag: 'steady', width: 15 } },
  });
  assert.deepEqual(audit.clock, { x: 221, y: 375, value: 42, frameNo: 2, units: 2, gateOpen: true });
  assert.deepEqual(images(sink).map(([, i]) => i), [
    { img: 'gated', x: 224, y: 375 },
    { img: 'steady', x: 221, y: 375 },
  ], '0x11 at anchor+3 FIRST (gate-open arm @0x42168), 0x12 at the anchor (@0x420e0)');
  // Second display size: the anchor moves with W/H — nothing is baked.
  const g2 = rop3SelectGeometry({ op: 87, W: 200, H: 360, rowHs: [26, 26, 26] });
  const p2 = describeRoP3SelectDraw({ geometry: g2, texts: ['a', 'b', 'c'], sel: 0, screen: { W: 200, H: 360, CX: 100 }, timer: { displaySeconds: 9, frameNo: 19 } });
  const c2 = p2.draws.at(-1);
  assert.deepEqual([c2.x, c2.y, c2.frameNo, c2.units, c2.gateOpen], [181, 335, 19, 9, false],
    '9@200x360 vs 42@240x400 — live (W-19, H-25); frame 19 mod 10 = 9 closes the gate');
});

test('clock gate closed: the paint takes the 0x12-only arm and missing 0x11 is irrelevant', () => {
  const g = rop3SelectGeometry({ op: 87, W: 240, H: 400, rowHs: [26, 26, 26] });
  const plan = describeRoP3SelectDraw({
    geometry: g, texts: ['a', 'b', 'c'], sel: 0,
    screen: { W: 240, H: 400, CX: 120 }, timer: { displaySeconds: 42, frameNo: 8 },
  });
  const clock = plan.draws.at(-1);
  assert.deepEqual([clock.units, clock.gateOpen], [8, false]);
  // Native's gate-closed arm (@0x420d8) never loads 0x11 — a seam carrying
  // ONLY 0x12 still paints (no refusal for the unneeded cell).
  const sink = makeSink();
  const audit = paintRoP3SelectPlan(sink, plan, { clockSprites: { 0x12: { tag: 'steady', width: 15 } } });
  assert.equal(audit.clock.refused, undefined, '0x12 present + gate closed => no refusal');
  assert.deepEqual(images(sink).map(([, i]) => i), [{ img: 'steady', x: 221, y: 375 }]);
});

test('clock seam absent: fails closed on the CLOCK ONLY, by the RECORD name', () => {
  // MOVE-BACK-MEANS: the old "digit sprite bank 0x11/0x12 not staged for
  // pack 3" refusal is NOT coming back — the bank IS served (i/MGR_GUI rec
  // 82, children 17/18 in public/assets3/images/). This refusal only ever
  // returns while the host supplies neither assets.clockBank nor
  // assets.clockSprites; it goes back to the old text only if the served
  // record itself were removed from the pack (see
  // tests/rop3-select-paint-clock.test.js for the served-cell proof).
  const g = rop3SelectGeometry({ op: 87, W: 240, H: 400, rowHs: [26, 26, 26] });
  const plan = describeRoP3SelectDraw({
    geometry: g, texts: ['a', 'b', 'c'], sel: 0,
    screen: { W: 240, H: 400, CX: 120 }, timer: { displaySeconds: 15 },
  });
  const sink = makeSink();
  const audit = paintRoP3SelectPlan(sink, plan, {});
  assert.match(audit.clock.refused, /i\/MGR_GUI.*Gbm_getGbm bl @0x5a374.*not supplied.*CLOCK only, by name/s);
  assert.deepEqual(audit.clock.at, { x: 221, y: 375 });
  assert.equal(images(sink).length, 0, 'no digit pixels — and NO fallback glyph was guessed');
  assert.equal(fills(sink).length, 1, 'the backdrop still landed: only the clock failed');
  assert.equal(audit.texts.length, 3, 'and every row text still landed');
  // A bank too SHORT to carry children 17/18 is still "absent by name" —
  // never a remap onto whichever cells happen to exist.
  const shortSink = makeSink();
  const shortAudit = paintRoP3SelectPlan(shortSink, plan, { clockBank: Array.from({ length: 17 }, (_, i) => ({ tag: `c${i}`, width: 9, height: 5 })) });
  assert.match(String(shortAudit.clock.refused), /i\/MGR_GUI.*children 0x11\/0x12.*not supplied/s);
  assert.equal(images(shortSink).length, 0, 'a missing cell is refused, never guessed from a neighbour');
});

test('untimed select: no clock op at all (native arms no STimer); >99 refuses by name', () => {
  const g = rop3SelectGeometry({ op: 87, W: 240, H: 400, rowHs: [26, 26, 26] });
  const base = { geometry: g, texts: ['a', 'b', 'c'], sel: 0, screen: { W: 240, H: 400, CX: 120 } };
  const untimed = describeRoP3SelectDraw({ ...base, timer: { displaySeconds: -1 } });
  assert.equal(untimed.draws.some((d) => d.kind === 'clock'), false, 'displaySeconds -1 = unarmed (vm-rop3.js)');
  assert.equal(untimed.refused.some((r) => /^clock:/.test(r)), false, 'absence is not a refusal');
  const big = describeRoP3SelectDraw({ ...base, timer: { displaySeconds: 127 } });
  assert.equal(big.draws.some((d) => d.kind === 'clock'), false);
  assert.ok(big.refused.some((r) => /clock: displaySeconds 127.*two-digit.*failing closed by name/.test(r)),
    'three digits need a third sprite slot — pinned pair is 0x11/0x12, refuse');
});

/* ---------------- a blank canvas scores 0 ---------------- */

test('blank canvas scores 0: every refusal throws BEFORE any pixel lands', () => {
  const g = rop3SelectGeometry({ op: 87, W: 240, H: 400, rowHs: [26, 26, 26] });
  const plan = describeRoP3SelectDraw({ geometry: g, texts: ['a', 'b', 'c'], sel: 0, screen: { W: 240, H: 400, CX: 120 } });
  assert.throws(() => paintRoP3SelectPlan(null, plan, {}), /blank canvas scores 0/);
  assert.throws(() => paintRoP3SelectPlan({}, plan, {}), /blank canvas scores 0/);
  const sink = makeSink();
  assert.throws(() => paintRoP3SelectPlan(sink, { ...plan, draws: [{ kind: 'text', row: 0, text: '' }] }, {}), /empty row label/);
  assert.equal(sink.log.length, 0, 'zero recorded calls — a blank canvas scores 0');
  const unplaced = describeRoP3SelectDraw({ geometry: g, texts: ['a', 'b', 'c'], sel: 0 });
  const sink2 = makeSink();
  assert.throws(() => paintRoP3SelectPlan(sink2, unplaced, {}), /no live placement/);
  assert.equal(sink2.log.length, 0, 'the unplaced plan bakes NO rescue pixels');
});

/* ---------------- adapter wiring: the paint rides the VM's live state ---------------- */

function makeExecHost({ opcode = 87, selected = 0, timerTotalSec = -1, displaySeconds = -1, frameNo = 3, center = { CX: 120, CY: 200 }, paintAssets = null } = {}) {
  const sink = makeSink();
  const rows = opcode === 87 || opcode === 89 ? 3 : 2;
  const session = {
    selectState: () => ({
      options: Array.from({ length: rows }, (_, i) => ({ labelText: `opt${i}` })),
      selected, closePhase: 0, id: 'select:1:2:3', opcode, timerTotalSec, displaySeconds,
    }),
    selectShift: () => ({}), selectConfirm: () => ({}), selectBack: () => true,
  };
  const adapter = createRoP3SelectAdapter({
    ctx: sink,
    canvas: { dataset: {} },
    publish: () => {},
    session,
    deviceSize: () => ({ W: 240, H: 400 }),
    deviceCenter: center === null ? undefined : () => ({ ...center }),
    selectRowHs: () => Array.from({ length: rows }, () => 26),
    selectM: () => null,
    selectContentH: () => null,
    // The live MainFrame_Process twin (default frame 3 => gate open); pass
    // frameNo: null for the absent-seam twin (0x12-only + named refusal).
    ...(frameNo === null ? {} : { selectFrameNo: () => frameNo }),
    ...(paintAssets ? { paintAssets } : {}),
  });
  adapter.mount();
  return { adapter, sink };
}

// [rop3-parity-select] the adapter now executes the NATIVE drawSelect plan
// (src/render/rop3/selectbar.js; proven against the guest on every corpus
// select by tests/rop3-parity-select.test.js): drawSelectBar rows through the
// pack-3 565 primitives — the old backdrop/divider/white-text plan (the
// dialogue drawTextFrame) and its (W-19, H-25) "clock" (drawContinue) were not
// the select. The STimer face (drawSTimer @0x48d64) is reported, not painted.
test('adapter paint() executes the native drawSelectBar plan on ctx.ctx and returns null', () => {
  const { adapter, sink } = makeExecHost({ selected: 1 });
  assert.equal(adapter.paint(), null);
  const rgbs = new Set(fills(sink).map(([, r]) => r.rgb));
  for (const want of [0x32302d, 0x404040, 0x5a554e, 0x5b5b5b]) {
    assert.ok([...rgbs].some((c) => c.toLowerCase() === rop3Css565(want)), `row/check/border colour ${want.toString(16)} painted (565-quantized)`);
  }
  assert.equal(texts(sink).length, 0, 'labels are HF glyphs (font asset), never canvas fillText');
});

test('a producer WITHOUT the live STimer words degrades to the old placeholder the painter refuses', () => {
  const timed = makeExecHost({ timerTotalSec: 15, displaySeconds: 9 });
  const plan = timed.adapter.drawPlan().plan;
  assert.deepEqual(plan.calls.at(-1), ['stimer', 120 - 0x3b, 279 + 3 * (22 + 8)]);
  const untimed = makeExecHost({});
  assert.ok(!untimed.adapter.drawPlan().plan.calls.some((c) => c[0] === 'stimer'));
});

/* ---------------- live STimer: the shipped app.js seam, executed ---------------- */

/** The SHIPPED src/app.js RoP3 selectState() body, compiled (codex port-probes). */
function appSelectStateSeam() {
  const app = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  const seam = app.slice(app.indexOf('// ---- [p3-G3] select surface seam'));
  const m = seam.match(/      selectState\(\) \{([\s\S]*?)\n      \},\n      selectShift/);
  assert.ok(m, 'src/app.js RoP3 selectState seam found');
  return new Function('rop3', 'rop3StimerImage', m[1]);
}
function openSceneOneSelect(op, operands) {
  const scenario = loadRoP3Scenario(JSON.parse(fs.readFileSync(new URL('../public/assets3/maps.json', import.meta.url), 'utf8')));
  const maps = [...scenario.byScene.values()].map((sc) => ({ ...sc, id: sc.sceneId }));
  const s = new RoP3GameSession({ maps, sprites: [], imageDimensions: new Map([[scenario.byScene.get(1).imageId, { w: 480, h: 272 }]]), gamePack: ROP3_PACK, clearCount: 0, endSections: null });
  s.loadMap(1);
  s._executeSelect(op, operands, { id: 2 });
  return s;
}
/** Records every drawImage argument (the 9-arg clipped digit blits). */
function makeClockSink() {
  const log = [];
  return {
    log, canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '',
    fillRect() {}, save() {}, restore() {}, beginPath() {}, fill() {}, stroke() {}, rect() {}, putImageData() {},
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    drawImage: (...a) => log.push(a),
  };
}
const STIMER = (c) => ['round', 'blend', 'fill', 'clip'].includes(c[0]);

test('live STimer: the shipped seam carries limit/elapsed/show/loaded and the adapter paints the native drawSTimer list', () => {
  const seam = appSelectStateSeam();
  const s = openSceneOneSelect(90, [10, 1, 44, 45, 46, 1]); // scene 1 op90, showY 45 (codex timer probes)
  let image = { tag: 'stimer', width: 80, height: 11 };
  const published = {};
  const sink = makeClockSink();
  const adapter = createRoP3SelectAdapter({
    publish: (k, v) => { published[k] = v; },
    session: {
      selectState: () => seam({ session: s }, () => image),
      selectShift: (d) => s.moveSelectCursor(d),
      selectConfirm: (r, id) => s.beginSelectConfirm(r, id),
      selectBack: () => true,
    },
    deviceSize: () => ({ W: 240, H: 400 }),
    deviceCenter: () => ({ CX: 120, CY: 200 }),
    selectM: () => 45,
    selectFrameNo: () => 0,
    paintAssets: () => ({ stimerImage: image }),
    ctx: sink,
  });
  adapter.mount();
  // 1. the shipped seam carries the four live words (limit/elapsed/show/loaded)
  const st = seam({ session: s }, () => image);
  assert.deepEqual([st.timerLimitMs, st.timerElapsedMs, st.timerShow, st.timerLoaded], [10000, 0, 1, true]);
  // 2. the open plan is the native drawSTimer call list (codex timer_initial_draw)
  const OPEN = [
    ['round', 61, 220, 118, 15, 0x45423c, 0x9c9488, 100],
    ['blend', 63, 235, 114, 2, 3, 0x847c74],
    ['fill', 66, 225, 87, 5, 0x847c74],
    ['fill', 66, 225, 87, 5, 0x32302d],
    ['clip', 159, 222, 8, 11, 8, 0, 0x10, 0, 0xff, 9],
    ['clip', 166, 222, 8, 11, 0, 0, 0x10, 0, 0xff, 9],
  ];
  assert.deepEqual(adapter.drawPlan().plan.calls.filter(STIMER), OPEN);
  // 3. after a row is chosen and 4 s pass: the bar + "06" (codex timer_4seconds_draw)
  s.moveSelectCursor(-s.select.selected);
  s.advanceGameTime(50);
  s.advanceGameTime(4000);
  const FROZEN = [
    ['fill', 66, 225, 52, 5, 0x32302d],
    ['clip', 159, 222, 8, 11, 0, 0, 0x10, 0, 0xff, 9],
    ['clip', 166, 222, 8, 11, 48, 0, 0x10, 0, 0xff, 9],
  ];
  assert.deepEqual(adapter.drawPlan().plan.calls.filter(STIMER).slice(-3), FROZEN);
  // 4. paint executes the two digit clips against the host sheet
  adapter.paint();
  assert.equal(JSON.parse(published.rop3SelectPaintAudit).stimer, 'drawn');
  assert.ok(sink.log.some((a) => a[0] === image && a[1] === 0 && a[2] === 0 && a[3] === 8 && a[4] === 11 && a[5] === 159 && a[6] === 222 && a[7] === 8 && a[8] === 11), 'tens digit blit (img,0,0,8,11,159,222,8,11)');
  assert.ok(sink.log.some((a) => a[0] === image && a[1] === 48 && a[2] === 0 && a[3] === 8 && a[4] === 11 && a[5] === 166 && a[6] === 222 && a[7] === 8 && a[8] === 11), 'ones digit blit (img,48,0,8,11,166,222,8,11)');
  // 5. the close fade KEEPS counting down (EventMgr_setSelectOkKey @0x48cdc
  // never pauses STimer; drawSelect/drawSTimer read the wall clock through
  // phases 1..7). 16 fade frames of 1 ms pass the 4.000 -> 4.016 s boundary,
  // so the displayed floor seconds drop 06 -> 05 (bar 43, ones digit 40) while
  // closePhase != 0 suppresses a second automatic confirmation.
  s.beginSelectConfirm(0, s.select.id);
  assert.equal(s.select.confirmed, true, 'one confirmation');
  for (let i = 0; i < 200 && s.select.closePhase < 5; i += 1) s.advanceGameTime(1);
  assert.ok(s.select.closePhase >= 5, `fade reached phase 5 (${s.select.closePhase})`);
  assert.deepEqual(adapter.drawPlan().plan.calls.filter(STIMER).slice(-3), [
    ['fill', 66, 225, 43, 5, 0x32302d],
    ['clip', 159, 222, 8, 11, 0, 0, 0x10, 0, 0xff, 9],
    ['clip', 166, 222, 8, 11, 40, 0, 0x10, 0, 0xff, 9],
  ]);
  assert.equal(s.select.confirmedIndex, 0, 'the fade never commits a second answer');
  // 6. the loaded gate: a missing sheet leaves the clock wholly undrawn
  image = null;
  assert.equal(seam({ session: s }, () => image).timerLoaded, false);
  assert.deepEqual(adapter.drawPlan().plan.calls.filter(STIMER), []);
  // 7. an UNshown clock (ops 87/88) still counts down, but draws nothing
  const u = openSceneOneSelect(87, [10, 11, 12, 13, 7]);
  image = { tag: 'stimer', width: 80, height: 11 };
  const ustate = seam({ session: u }, () => image);
  assert.equal(ustate.timerTotalSec, 10);
  assert.equal(ustate.timerShow, 0);
  assert.equal(ustate.timerLoaded, false, 'show 0 => STimerOn never loads i/IMG_STIMER (@0x42a44)');
  const uAdapter = createRoP3SelectAdapter({
    publish: () => {},
    session: { selectState: () => seam({ session: u }, () => image), selectShift: () => ({}), selectConfirm: () => ({}), selectBack: () => true },
    deviceSize: () => ({ W: 240, H: 400 }), deviceCenter: () => ({ CX: 120, CY: 200 }), selectM: () => 45,
  });
  uAdapter.mount();
  assert.deepEqual(uAdapter.drawPlan().plan.calls.filter(STIMER), [], 'unshown clock draws no plate/bar/digits');
});

/* ---------------- honesty ---------------- */

test('pinned paint words table: every colour/level/offset is a named word', () => {
  assert.equal(PW.backdrop.rgbWord, 0x4b4a4a);
  assert.equal(PW.backdrop.level, 3);
  assert.equal(PW.backdrop.call, 0x38fb0);
  assert.equal(PW.divider.rgbWord, 0x3b352c);
  assert.equal(PW.divider.call, 0x3e2b4);
  assert.deepEqual(PW.clock.sprites, [0x11, 0x12]);
  assert.equal(PW.clock.xSub, 19);
  assert.equal(PW.clock.ySub, 25);
  assert.equal(PW.clock.frameWrap, 1002, 'MainFrame_Process period (0..1001, reset when old > 1000 @0x6e4f8)');
  assert.equal(PW.clock.gateMax, 4, 'units<=4 shows 0x11 (cmp @0x420d0 / ble @0x420d4)');
  assert.equal(PW.hb, 11);
  assert.equal(PW.lineAdvance, PW.hb + 5, 'line advance = Hb + the 5 px draw gaps');
  assert.equal(PW.text.selectedWord, 0x00ffffff);
  assert.equal(PW.text.generalWord, 0xc7c1b8);
  assert.equal(PW.text.popupUnselectedWord, 0xc6beaf);
});
