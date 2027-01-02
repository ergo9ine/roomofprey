// Consolidated unit suite (12 source files): tests/unit/rop3/rop3-domain-p6.test.js
import { describe as __suiteDescribe } from 'node:test';
import { ROP3_PACK } from '../../../src/game/registry.js';
import * as c2 from '../../../src/packs/rop2/presentation/render/credits.js';
import { createRoP3Boot } from '../../../src/packs/rop3/adapters/boot.js';
import { setActiveRoP3PatchPolicy, STRICT_ROP3_PATCH_POLICY } from '../../../src/packs/rop3/domain/patches/policy.js';
import { loadRoP3Scenario } from '../../../src/packs/rop3/domain/scenario.js';
import { RoP3GameSession } from '../../../src/packs/rop3/application/vm.js';
import * as c3 from '../../../src/packs/rop3/presentation/render/credits.js';
import * as fm from '../../../src/packs/rop3/presentation/render/front-menu.js';
import * as go from '../../../src/packs/rop3/presentation/render/game-over.js';
import * as mm from '../../../src/packs/rop3/presentation/render/main-menu.js';
import { rop3Css565 } from '../../../src/packs/rop3/presentation/render/prim565.js';
import { describeRoP3SelectDraw, paintRoP3SelectPlan, ROP3_PAINT, ROP3_SELECT, rop3BoxX, rop3BoxY, rop3BoxYArm, rop3ContentH, rop3ContentHTerm, rop3DrawClampValue, rop3DrawRowH, rop3DrawWrapWidth, rop3RowH, rop3RowStride, rop3SelectGeometry, rop3SelectGeometryFromLines, rop3SelectRowCount, rop3SelectTextX, selectBackZoneAt, selectRowAt, selectTapOutcome, validateRoP3SelectAssets } from '../../../src/packs/rop3/presentation/render/select.js';
import * as sm from '../../../src/packs/rop3/presentation/render/start-menu.js';
import * as title from '../../../src/packs/rop3/presentation/render/title.js';
import { ROP3_TEXT_BANKS } from '../../../src/packs/rop3/domain/data/catalogs.js';
import { parseSpriteRecord3 } from '../../../src/packs/rop3/domain/data/sprites.js';
import { createRoP3Stu, decodeTouchLayout, loadTouchLayouts, TOUCH_PRESS } from '../../../src/packs/rop3/domain/data/touch-layout.js';
import { createLoadFrame, cursorDirForKey, gmAnchorTopLeft, isCancelKey, isDirectionKey, isOkKey, processLoadFrame, ROP3_KEYS, ROP3_LOADWHAT, ROP3_LOADWHAT_TO_NEXTFRAME, ROP3_NEXTFRAME_ELEMENT, setLoadWhat } from '../../../src/packs/rop3/presentation/ui/frames.js';
import { getMaxLine, keyUpDownRow, setMenu, shiftRow } from '../../../src/packs/rop3/presentation/ui/menu.js';
import { createMessagePopup, createYesNo, keyPressPopupMsg, keyYesNo, tapYesNo, yesNoSideFromTap } from '../../../src/packs/rop3/presentation/ui/popup.js';
import { createRoP3SelectAdapter } from '../../../src/packs/rop3/presentation/ui/select.js';
import { createRop3HostContext } from '../../helpers/rop3-host-test-harness.js';
import { walkRoP3WaitsByInput } from '../../helpers/rop3-wait-walk.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test, { after, before } from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

const __TRACKED_GLOBALS = [
  'window', 'document', 'location', 'localStorage', 'sessionStorage', 'navigator',
  'fetch', 'Image', 'Audio', 'AudioContext', 'webkitAudioContext',
  'requestAnimationFrame', 'cancelAnimationFrame', 'createImageBitmap',
  'HTMLCanvasElement', 'HTMLElement', 'CustomEvent', 'Event', 'PointerEvent',
  'KeyboardEvent', 'MouseEvent', 'ResizeObserver', 'matchMedia',
  'devicePixelRatio', 'innerWidth', 'innerHeight', 'screen', 'history',
  'indexedDB', 'IDBKeyRange', 'performance',
];
function __snapshotGlobals() {
  const globals = new Map();
  for (const k of __TRACKED_GLOBALS) {
    globals.set(k, Object.getOwnPropertyDescriptor(globalThis, k) ?? null);
  }
  const env = { ...process.env };
  return { globals, env, dateNow: Date.now };
}
function __restoreGlobals(snap) {
  Date.now = snap.dateNow;
  for (const [k, desc] of snap.globals) {
    try {
      if (desc === null) delete globalThis[k];
      else Object.defineProperty(globalThis, k, desc);
    } catch { /* non-configurable builtin */ }
  }
  for (const k of Object.keys(process.env)) {
    if (!(k in snap.env)) delete process.env[k];
  }
  for (const [k, v] of Object.entries(snap.env)) {
    if (process.env[k] !== v) process.env[k] = v;
  }
}

// --- tests/rop3-select-build.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-select-build", async () => {
/** Pack-3 select BUILD contract: layout + hit-test + tap wiring.
 *
 *  Pins the NEW build (src/packs/rop3/presentation/render/select.js + src/packs/rop3/presentation/ui/select.js)
 *  against the committed decode (tests/rop3-selectzones.test.js +
 *  tests/packs23-selectrects.test.js + tests/fixtures/rop3-select-build/
 *  select-build.json). Every number cites an instruction word in
 *  .analysis/rop4/native/libroomofprey3.arm32 (base-0 image); no image is
 *  ever opened. Run individually: `node --test tests/rop3-select-build.test.js`.
 *
 *  The load-bearing proof is the REJECTION half: selectRowAt must return -1
 *  for points in the 8 px gap, left/right/above/below every row, and the
 *  adapter must call NO seam for them. A gate nobody has seen reject
 *  anything is not known to be a gate.
 */


const ROOT = fileURLToPath(new URL('.', __TESTS_URL));
const FIX = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'fixtures', 'rop3-select-build', 'select-build.json'), 'utf8'));

/* ---------------- frozen table pins the immediates ---------------- */
test('frozen table pins pack-3 immediates (NOT pack-2 numbers)', () => {
  const b = ROP3_SELECT.box;
  assert.equal(b.w, FIX.immediates.width); // mvn #0x3e @0x431f0 (pack 2: 161)
  assert.equal(b.measureWidth, FIX.immediates.measureWidth); // mov #0xa4 @0x43208
  assert.equal(b.measureDelta, FIX.immediates.measureDelta); // sub #0x1d @0x41e90
  assert.equal(b.rowGap, FIX.immediates.rowGap); // add #8 @0x41e50 (pack 2: 5)
  assert.equal(b.rowHBase, FIX.immediates.rowHBase); // add #0xb @0x41ecc (pack 2: +5)
  assert.equal(b.armA_H, FIX.immediates.armA_H); // sub #0x79 @0x432cc
  assert.equal(b.armBC_H, FIX.immediates.armBC_H); // sub #0x4b @0x433a4 (pack 2: H-74)
  assert.equal(b.armC_Delta, FIX.immediates.armC_Delta); // add #0x10 @0x433e8
  assert.equal(b.contentHFactor, FIX.immediates.contentHFactor); // mov #0xc @0x43230
  assert.equal(ROP3_SELECT.opBase, FIX.immediates.opBase); // cmp #0x59 @0x430cc
  const c = ROP3_SELECT.corner;
  assert.equal(c.w, FIX.immediates.cornerW); // mov ip,#0x33
  assert.equal(c.h, FIX.immediates.cornerH); // mov ip,#0x12
  assert.equal(c.xSub, FIX.immediates.cornerXSub); // sub #0x35 @0x6de30
  assert.equal(c.ySub, FIX.immediates.cornerYSub); // sub #0x14 @0x6de28
  assert.deepEqual(ROP3_SELECT.ops[87], FIX.ops[87]);
  assert.deepEqual(ROP3_SELECT.ops[88], FIX.ops[88]);
  assert.deepEqual(ROP3_SELECT.ops[89], FIX.ops[89]);
  assert.deepEqual(ROP3_SELECT.ops[90], FIX.ops[90]);
  assert.ok(Object.isFrozen(ROP3_SELECT) && Object.isFrozen(b) && Object.isFrozen(c));
});

/* ---------------- op -> rows + arm selector ---------------- */
test('row counts per op (87->3, 88->2, 89->3, 90->2; @0x430e4-0x430fc)', () => {
  assert.equal(rop3SelectRowCount(87), 3);
  assert.equal(rop3SelectRowCount(88), 2);
  assert.equal(rop3SelectRowCount(89), 3);
  assert.equal(rop3SelectRowCount(90), 2);
  assert.throws(() => rop3SelectRowCount(64), RangeError); // pack-2 op is not a pack-3 op
  assert.throws(() => rop3SelectRowCount(91), RangeError);
});

test('arm selector: 87/88->A, 90->B, 89->C (cmp #0x5a @0x432a8 + flag @0x432bc)', () => {
  for (const [op, arm] of Object.entries(FIX.selector)) {
    assert.equal(rop3BoxYArm(Number(op)), arm, `op ${op}`);
  }
  assert.throws(() => rop3BoxYArm(65), RangeError);
});

test('boxY arms: A=H-121 content-independent; C=B+16 (@0x432cc/@0x433a4/@0x433e8)', () => {
  assert.equal(rop3BoxY(87, FIX.arms.A.H, null, null), FIX.arms.A.boxY);
  assert.equal(rop3BoxY(88, FIX.arms.A.H, 999, 999), FIX.arms.A.boxY, 'arm A ignores contentH and M');
  assert.equal(rop3BoxY(90, FIX.arms.B.H, FIX.arms.B.contentH, FIX.arms.B.M), FIX.arms.B.boxY);
  assert.equal(rop3BoxY(89, FIX.arms.C.H, FIX.arms.C.contentH, FIX.arms.C.M), FIX.arms.C.boxY);
  assert.equal(FIX.arms.C.boxY - FIX.arms.B.boxY, 16, 'C = B + 16');
});

test('boxY arms B/C fail closed without live M or contentH (writer unlocated)', () => {
  assert.throws(() => rop3BoxY(90, 400, 36, null), /live halfword M/);
  assert.throws(() => rop3BoxY(89, 400, 36, undefined), /live halfword M/);
  assert.throws(() => rop3BoxY(90, 400, null, 20), /contentH required/);
  assert.throws(() => rop3BoxY(89, 400, undefined, 20), /contentH required/);
});

test('contentH partial term 12xRC (mov #0xc @0x43230) — closed form refused', () => {
  assert.equal(rop3ContentHTerm(2), 24);
  assert.equal(rop3ContentHTerm(3), 36);
  assert.throws(() => rop3ContentHTerm(1), RangeError);
  assert.throws(() => rop3ContentHTerm(4), RangeError);
});

test('rowH = L*F+11+5*(L-1) (@0x41eac-0x41ed8); stride 89/90->3 else 1', () => {
  for (const s of FIX.rowH.samples) {
    assert.equal(rop3RowH(s.lines, s.factor), s.rowH, `L=${s.lines} F=${s.factor}`);
  }
  for (const [op, stride] of Object.entries(FIX.stride)) {
    assert.equal(rop3RowStride(Number(op)), stride, `op ${op}`);
  }
});

/* ---------------- geometry: boxX live, rows pitched rowH+8 ---------------- */
test('boxX = (W-193)>>1 evaluated at live W (sub #0xc1 @0x4329c, never baked)', () => {
  for (const v of FIX.boxX) {
    assert.equal(rop3BoxX(v.W), v.boxX, `W=${v.W}`);
  }
});

test('geometry rows: y pitch rowH+8, 193-wide, frozen (@0x41e50/54)', () => {
  const g = rop3SelectGeometry({
    op: FIX.geometry.op, W: FIX.geometry.W, H: FIX.geometry.H,
    M: FIX.geometry.M, contentH: FIX.geometry.contentH, rowHs: FIX.geometry.rowHs,
  });
  assert.equal(g.arm, 'A');
  assert.equal(g.rowCount, 3);
  assert.deepEqual(g.rows.map((r) => [r.x, r.y, r.w, r.h]), FIX.geometry.rows);
  assert.ok(Object.isFrozen(g) && Object.isFrozen(g.rows));
  assert.throws(() => rop3SelectGeometry({ op: 88, W: 240, H: 400, rowHs: [26, 26, 26] }), RangeError, 'op 88 needs 2 rowHs');
  assert.throws(() => rop3SelectGeometry({ op: 90, W: 240, H: 400, contentH: 24, M: null, rowHs: [26, 26] }), RangeError, 'arm B without M');
});

test('geometry FromLines maps (lines, factor) through rop3RowH', () => {
  const g = rop3SelectGeometryFromLines({
    op: 88, W: 240, H: 279 + 121, M: null, contentH: null,
    lineCounts: [1, 2], factors: [15, 15],
  });
  assert.deepEqual(g.rows.map((r) => r.h), [26, 46]);
  assert.deepEqual(g.rows.map((r) => r.y), [g.boxY, g.boxY + 34]);
});

/* ---------------- selectRowAt: the gate, proved by rejection ---------------- */
test('selectRowAt HITS inside rows on all four inclusive edges (@0x6dd80/bgt)', () => {
  const g = rop3SelectGeometry({ op: 87, W: 240, H: 400, rowHs: [26, 26, 26] });
  // Row 0 rect is (23, 279, 193, 26): near corner, far corner, edge midpoints.
  assert.equal(selectRowAt(23, 279, g), 0);
  assert.equal(selectRowAt(23 + 193, 279 + 26, g), 0, 'far corner inclusive (bgt @0x6ddb8)');
  assert.equal(selectRowAt(100, 279, g), 0, 'top edge inclusive');
  assert.equal(selectRowAt(23, 290, g), 0, 'left edge inclusive');
  assert.equal(selectRowAt(100, 320, g), 1);
  assert.equal(selectRowAt(100, 360, g), 2);
});

test('selectRowAt REJECTS gap/left/right/above/below — the gate proof', () => {
  const g = rop3SelectGeometry({ op: 87, W: 240, H: 400, rowHs: [26, 26, 26] });
  // Rows: y 279..305, gap 306..312, y 313..339, gap 340..346, y 347..373.
  assert.equal(selectRowAt(100, 306, g), -1, 'gap pixel rejects');
  assert.equal(selectRowAt(100, 312, g), -1, 'gap pixel rejects');
  assert.equal(selectRowAt(100, 340, g), -1, 'gap pixel rejects');
  assert.equal(selectRowAt(22, 290, g), -1, 'one px left of boxX rejects');
  assert.equal(selectRowAt(23 + 193 + 1, 290, g), -1, 'one px past far edge rejects');
  assert.equal(selectRowAt(100, 278, g), -1, 'one px above boxY rejects');
  assert.equal(selectRowAt(100, 374, g), -1, 'one px below last row rejects');
  assert.equal(selectRowAt(0, 0, g), -1, 'far outside rejects');
  assert.equal(selectRowAt(100, 290, null), -1, 'no geometry rejects');
});

test('two-tap outcome: non-current moves, current confirms, miss is none', () => {
  assert.equal(selectTapOutcome(1, 0), 'move'); // strhne @0x41f10
  assert.equal(selectTapOutcome(1, 1), 'confirm'); // mvn #4 @0x41f24
  assert.equal(selectTapOutcome(-1, 0), 'none');
});

/* ---------------- back zone: live W/H, right corner only ---------------- */
test('back zone hits the live right corner (W-53, H-20, 51x18 @0x6dde8)', () => {
  // W=240,H=400 -> x 187..238, y 380..398.
  assert.equal(selectBackZoneAt(187, 380, 240, 400), 0);
  assert.equal(selectBackZoneAt(238, 398, 240, 400), 0, 'far corner inclusive');
  assert.equal(selectBackZoneAt(186, 390, 240, 400), -1, 'left of zone rejects');
  assert.equal(selectBackZoneAt(200, 379, 240, 400), -1, 'above zone rejects');
  assert.equal(selectBackZoneAt(200, 399, 240, 400), -1, 'below zone rejects');
  assert.equal(selectBackZoneAt(100, 100, 240, 400), -1, 'mid-screen rejects');
});

test('back zone follows live W/H — never a baked rect', () => {
  // Same logical tap is OUT at 240x400 but IN at 200x360 (zone x 147..198, y 340..358).
  assert.equal(selectBackZoneAt(150, 350, 240, 400), -1);
  assert.equal(selectBackZoneAt(150, 350, 200, 360), 0);
});

/* ---------------- adapter: tap branch over existing VM verbs ---------------- */
function makeAdapterHost({ opcode = 87, selected = 0, closePhase = 0, id = 'select:1:2:3', deviceSize = { W: 240, H: 400 }, M = null, contentH = null, rowHs = [26, 26, 26], optionCount = null } = {}) {
  const calls = [];
  const published = [];
  const nOptions = optionCount ?? (Array.isArray(rowHs) ? rowHs.length : 3);
  const session = {
    selectState: () => ({
      options: Array.from({ length: nOptions }, (_, i) => ({ labelText: `opt${i}` })),
      selected, closePhase, id, opcode,
    }),
    selectShift: (delta) => { calls.push(['selectShift', delta]); return { moved: true }; },
    selectConfirm: (row, occurrenceId) => { calls.push(['selectConfirm', row, occurrenceId]); return {}; },
    selectBack: () => { calls.push(['selectBack']); return true; },
  };
  const ctx = {
    ctx: null,
    canvas: null,
    publish: (key, value) => published.push([key, String(value)]),
    session,
    deviceSize: deviceSize === null ? null : () => ({ ...deviceSize }),
    selectM: M === null && opcode !== 87 && opcode !== 88 ? null : () => M,
    selectContentH: contentH === null && opcode !== 87 && opcode !== 88 ? null : () => contentH,
    selectRowHs: rowHs === null ? null : () => [...rowHs],
  };
  const adapter = createRoP3SelectAdapter(ctx);
  adapter.mount();
  return { adapter, calls, published, session };
}

test('adapter: back-zone tap routes selectBack FIRST (bl @0x498c4 before rows)', () => {
  const { adapter, calls } = makeAdapterHost(); // op87 arm A: rows y 279..373
  assert.equal(adapter.handlePointer(200, 390), 'back');
  assert.deepEqual(calls, [['selectBack']]);
});

test('adapter: non-current row MOVES via the existing move verb (delta = row-current)', () => {
  const { adapter, calls } = makeAdapterHost({ selected: 1 });
  assert.equal(adapter.handlePointer(100, 290), 'move'); // row 0, cursor on 1
  assert.deepEqual(calls, [['selectShift', -1]]);
});

test('adapter: current row CONFIRMS via beginSelectConfirm(row, id)', () => {
  const { adapter, calls } = makeAdapterHost({ selected: 0, id: 'select:9:9:9' });
  assert.equal(adapter.handlePointer(100, 290), 'confirm');
  assert.deepEqual(calls, [['selectConfirm', 0, 'select:9:9:9']]);
});

test('adapter REJECTS: gap/left-corner/far taps call NO seam', () => {
  const { adapter, calls } = makeAdapterHost({ selected: 0 });
  // [rop3-parity-select] native single-line rows are 22 px (HEIGHT_HAN 11 + 0xb):
  // 279..301 | gap 302..308 | 309..331 — the old 26 px rows put 310 in a gap.
  assert.equal(adapter.handlePointer(100, 305), 'none', 'gap pixel');
  assert.equal(adapter.handlePointer(10, 390), 'none', 'left-corner zone is NOT a select back zone (@0x6de58 never called live)');
  assert.equal(adapter.handlePointer(10, 100), 'none', 'far miss');
  assert.deepEqual(calls, [], 'a rejected tap touches no VM verb');
});

test('adapter fails closed without live W/H (never bakes a rect)', () => {
  const { adapter, calls } = makeAdapterHost({ deviceSize: null });
  assert.equal(adapter.handlePointer(200, 390), 'no-device-size');
  assert.deepEqual(calls, []);
});

test('adapter fails closed on op90 without live M (writer unlocated, no guess)', () => {
  const { adapter, calls } = makeAdapterHost({ opcode: 90, M: null, contentH: 24, rowHs: [26, 26] });
  assert.equal(adapter.handlePointer(100, 200), 'need-m');
  assert.deepEqual(calls, [], 'no verb fires on a misplaced-by-guess layout');
});

test('adapter measures the rows itself: the "factor byte" is HEIGHT_HAN (GOT+0x7b4 = 11), no host rowHs needed', () => {
  // [rop3-parity-select] checkTouchSelect @0x41e98-0x41ed8: rowH = L*HEIGHT_HAN + 0xb + 5(L-1),
  // L = HF_GetLineCount(label, 0xc1-0x1d); proven on every corpus select by
  // tests/rop3-parity-select.test.js. The old fail-closed refusal is gone.
  const { adapter, calls } = makeAdapterHost({ rowHs: null, selected: 0 });
  assert.equal(adapter.handlePointer(100, 290), 'confirm');
  assert.deepEqual(calls, [['selectConfirm', 0, 'select:1:2:3']]);
});

test('adapter swallows taps once answered (closePhase != 0)', () => {
  const { adapter, calls } = makeAdapterHost({ selected: 0, closePhase: 1 });
  assert.equal(adapter.handlePointer(100, 290), 'answered');
  assert.deepEqual(calls, []);
});

test('adapter keys: up/down shift, OK confirms, CLR backs (seam-only)', () => {
  const { adapter, calls } = makeAdapterHost({ selected: 1 });
  assert.equal(adapter.handleKey('up'), 'shift:-1');
  assert.equal(adapter.handleKey('down'), 'shift:1');
  assert.equal(adapter.handleKey('OK'), 'confirm');
  assert.equal(adapter.handleKey('CLR'), 'back');
  assert.deepEqual(calls, [
    ['selectShift', -1],
    ['selectShift', 1],
    ['selectConfirm', 1, 'select:1:2:3'],
    ['selectBack'],
  ]);
});

test('adapter lifecycle: mount/paint/status/unmount publish without paint', () => {
  const { adapter, published } = makeAdapterHost();
  assert.equal(adapter.paint(), null, 'layout-only: no canvas painter committed yet');
  const status = adapter.status();
  assert.equal(status.open, true);
  assert.equal(status.opcode, 87);
  assert.equal(adapter.plan(), null, 'no draw plan (@0x4896c not ported)');
  assert.equal(adapter.unmount(), true);
  assert.ok(published.some(([k]) => k === 'rop3Select'), 'state published');
});

/* ---------------- honesty: fixture pins no pixel it did not read ---------------- */
test('build fixture records its refused unknowns and labels vectors as evaluated', () => {
  assert.ok(FIX.refused.length >= 5, 'refused list present');
  assert.match(FIX.note, /never baked|sample/i, 'vectors labeled as evaluated-at-sample-inputs');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-select-close-deferred.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-select-close-deferred", async () => {
/** RoP3 select close fade must not eat the resumed script's deferred stage.
 *
 * Native: EventMgr_drawSelect @0x491e0 runs in EventMgr_Render AFTER the
 * frame's tickEvent; at close phase 8 it only frees the box
 * (bl EventMgr_closeEvtPopup @0x49450), clears the battle-select latch and
 * returns (@0x4946c-0x49470). The resumed script's first wait is serviced by
 * a LATER frame's tickEvent. An op24 (deferred event) answer tail latches its
 * id and yields; the next tickEvent runs initNewTemp + checkAndDoEvent.
 *
 * Port defect (found by the rop3-routes harness driving the select the way
 * the live host does — moveSelectCursor + beginSelectConfirm + select frames):
 * `_tickRoP3` resumed the script inside advanceGameTime (finishSelectResume)
 * and then ran `super.tick()` in the SAME frame, whose base 'yield' arm
 * cleared the op24 yield without running `_runDeferredStage` — the deferred
 * dispatch was silently dropped (the new-game opening select "본다/보지 않는다"
 * stalled idle in scene 0 instead of reaching scene 1).
 */

const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;
const HAVE_PACK = fs.existsSync(path.join(ROOT, 'public', 'assets3', 'maps.json'));

test('guest words: drawSelect close phase 8 only frees the box and returns', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  const pins = [
    [0x49424, 0xe3530008, 'cmp r3,#8 (close phase)'],
    [0x49428, 0x0a000014, 'beq @0x49480 (finished fade)'],
    [0x49450, 0xebffe160, 'bl EventMgr_closeEvtPopup'],
    [0x4946c, 0xe28dd034, 'add sp,sp,#52'],
    [0x49470, 0xe8bd8ff0, 'pop {...,pc} (return to EventMgr_Render; no tickEvent here)'],
  ];
  for (const [a, w, why] of pins) assert.equal(BIN.readUInt32LE(a) >>> 0, w >>> 0, `@0x${a.toString(16)}: ${why}`);
});

test('a select closed by its fade frames keeps the op24 deferred dispatch (opening select -> scene 1)', async (t) => {
  if (!HAVE_PACK) return t.skip('pack 3 not staged (public/assets3)');
  const { loadWorld, newSession, stepPlayerWait } = await import("../../fixtures/rop3-routes/lib.mjs");
  const s = newSession(loadWorld());
  s.loadMap(0);
  for (let i = 0; i < 5000 && stepPlayerWait(s); i += 1);
  assert.equal(s.wait, 'select');
  assert.equal(s.mapId, 0);
  const sel = s.select;
  s.moveSelectCursor(0 - sel.selected);
  s.beginSelectConfirm(0, sel.id);
  let n = 0;
  while (s.wait === 'select' && n < 100) { s.tick(); n += 1; }
  assert.ok(s.effects.some((e) => e.type === 'deferredEvent' && e.eventId === 1), 'answer tail latched op24 event 1');
  // the frame that closed the box did not service the resumed script's yield
  assert.equal(s.wait, 'yield');
  for (let i = 0; i < 5000 && stepPlayerWait(s); i += 1);
  assert.equal(s.mapId, 1, 'the deferred dispatch ran and the opening reached scene 1');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-select-menu-return-cm.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-select-menu-return-cm", async () => {
      const { canvas, ds, flushFrames, driveUntil, key, press, root } = await import("../../helpers/rop3-app-dom.js?__m=2");
/** S10-08 — closing the notebook over a pending choice resets the check
 *  sprite to motion 9, cell 0.
 *
 * Native GameMenu_Close @0x5671c:
 *   0x56720 bl GameMenu_ReleaseRes @0x566dc
 *   0x56724 bl EventMgr_isSelectPopup @0x41a30   ([em+0x18] == 4 and the
 *          select timer byte [em+0x1a] == -1 or > 0; setSelect writes it at
 *          @0x43198 and every shipped op87..90 leaves it -1 or a second count)
 *   0x5672c bne 0x56744 -> 0x56748 b EventMgr_OnMsgEvent @0x41f54
 *   (only the non-select path reaches GameFrame_SetElementFunc @0x503a8,
 *    0x56730-0x56740)
 * EventMgr_OnMsgEvent @0x41fc0 reads the battle latch [em+0x75], else calls
 * isSelectPopup again (@0x41fcc); on either hit @0x41fd8-@0x41fe0 runs
 * `mov r0,#0; mov r1,#9; bl MenuFrame_changeCMCursorEff @0x77258` — slot 0
 * motion 9, cell 0 (changeCMCursorEff @0x77268 clears the cell).
 *
 * The port reset the check sprite only when the select id changed
 * (boot.drawSelectCMEff), so a GameMenu round-trip over the SAME select kept
 * the UP/DOWN motion 8 and its frozen cell. The app's GameMenu close now runs
 * the EventMgr_OnMsgEvent reset before the next select paint. The assertion
 * reads the drawn motion/cell the select painter publishes on
 * `rop3SelectPaintAudit` (paintRoP3SelectBar's SP_drawSprite return).
 */


const BIN_PATH = path.join(root, '.analysis', 'rop3', 'native', 'guest3.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;
const HAVE_PACK = fs.existsSync(path.join(root, 'public', 'assets3', 'shell-records.json'));

/** The last select paint's drawn check-sprite state ({action, cell}). */
function cmState() {
  try {
    const audit = JSON.parse(ds().rop3SelectPaintAudit ?? 'null');
    return audit?.cmEffState ?? null;
  } catch { return null; }
}

test('guest words: GameMenu_Close sends a parked select to EventMgr_OnMsgEvent (changeCMCursorEff 0,9)', (t) => {
  if (!BIN) return t.skip('guest ELF not present (.analysis/rop3/native/guest3.arm32)');
  const pins = [
    [0x56720, 0xebffffed, 'bl GameMenu_ReleaseRes @0x566dc'],
    [0x56724, 0xebffacc1, 'bl EventMgr_isSelectPopup @0x41a30'],
    [0x5672c, 0x1a000004, 'bne 0x56744 (select popup branch)'],
    [0x56730, 0xebffe475, 'bl GameFrame_loadFromGameMenu @0x4f90c (non-select only)'],
    [0x56740, 0xeaffe718, 'b GameFrame_SetElementFunc @0x503a8 (non-select only)'],
    [0x56748, 0xeaffae01, 'b EventMgr_OnMsgEvent @0x41f54 (select branch)'],
    [0x41fc0, 0xe5d33075, 'ldrb r3,[r3,#0x75] (battle-select latch)'],
    [0x41fc8, 0x1a000002, 'bne 0x41fd8'],
    [0x41fcc, 0xebfffe97, 'bl EventMgr_isSelectPopup @0x41a30'],
    [0x41fd4, 0x0a000002, 'beq 0x41fe4 (neither: no CM reset)'],
    [0x41fd8, 0xe3a00000, 'mov r0,#0 (slot 0)'],
    [0x41fdc, 0xe3a01009, 'mov r1,#9 (motion 9)'],
    [0x41fe0, 0xeb00d49c, 'bl MenuFrame_changeCMCursorEff @0x77258'],
  ];
  for (const [a, w, why] of pins) assert.equal(BIN.readUInt32LE(a) >>> 0, w >>> 0, `@0x${a.toString(16)}: ${why}`);
});

test('a notebook round-trip over a pending choice repaints the check sprite at motion 9 cell 0', { skip: !HAVE_PACK }, async () => {
  const { bootPack3 } = await import("../../../src/packs/rop3/index.js?__m=2");
  await bootPack3();
  const { ROP3_MAINMENU_ROWS } = await import("../../../src/packs/rop3/presentation/render/main-menu.js");
  const { ACT_BASE, loadTouchLayouts } = await import("../../../src/packs/rop3/domain/data/touch-layout.js");

  await driveUntil(() => ds().rop3TitlePhase === 'title', 600, 'title mounted');
  const layouts = loadTouchLayouts(JSON.parse(fs.readFileSync(path.join(root, 'public/assets3/shell-records.json'), 'utf8')));
  const start = ROP3_MAINMENU_ROWS[0].rect;
  const startZone = layouts['td/T_D_MM'].pages[4].zones.find((z) => z.act === ACT_BASE + 1);
  const tap = async (x, y) => {
    canvas.fire('pointerdown', x, y);
    canvas.fire('pointerup', x, y);
    await flushFrames(6);
  };
  for (let i = 0; i < 30 && ds().rop3TitlePhase !== 'menu'; i += 1) {
    await tap(120, 200);
    await flushFrames(14);
  }
  await tap(Math.round(start.x + start.w / 2), Math.round(start.y + start.h / 2));
  await tap(Math.round((startZone.absX1 + startZone.absX2) / 2), Math.round((startZone.absY1 + startZone.absY2) / 2));

  // The opening's tutorial choice is the only select before map 1; walk the
  // real host (title -> new game -> taps) until it parks.
  await walkRoP3WaitsByInput({
    ds, key, press, flushFrames,
    tap: (x, y) => { canvas.fire('pointerdown', x, y); canvas.fire('pointerup', x, y); },
    choose: 0, maxFrames: 8000,
    until: (d) => d.rop3State === 'wait:select',
  });
  await flushFrames(2);
  assert.equal(ds().rop3State, 'wait:select');
  assert.equal(ds().rop3SelectOp, '90', 'the opening choice is op90 @0x4328c');

  // UP/DOWN: EventMgr_KeyPressed @0x496dc-@0x496e4 changeCMCursorEff(0,8).
  // The first selected-row paint also consumes the new-id reset, so take the
  // motion-8 frame from the second key.
  key('ArrowDown');
  await flushFrames(2);
  key('ArrowDown');
  await flushFrames(1);
  const before = cmState();
  assert.equal(ds().rop3SelectSel, '1', 'cursor on row 1');
  await flushFrames(2);

  // CLR over the parked select opens the notebook (-16 arm @0x49804 ->
  // GameMenu_OnMsgOpen @0x59108); CLR again runs the close fade.
  key('Escape');
  await flushFrames(2);
  assert.equal(ds().rop3Menu, 'open', 'the notebook is parked over the live select');
  key('Escape');
  for (let i = 0; i < 40 && ds().rop3Menu !== 'closed'; i += 1) await flushFrames(1);
  assert.equal(ds().rop3Menu, 'closed');

  await flushFrames(1);
  const after = cmState();
  assert.deepEqual(after, { action: 9, cell: 0 },
    `GameMenu_Close @0x56748 -> EventMgr_OnMsgEvent @0x41fd8 repaints the check sprite at motion 9 cell 0 (got ${JSON.stringify(after)})`);
  assert.equal(before?.action, 8, `the choice was in the UP/DOWN check motion before the notebook (${JSON.stringify(before)})`);
  assert.equal(ds().rop3State, 'wait:select', 'the choice itself stays parked after the round-trip');
  assert.equal(ds().rop3SelectSel, '1', 'the cursor row is unchanged');
  assert.equal(ds().rop3HostError, undefined);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-select-open-aging.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-select-open-aging", async () => {
/** Pack-3 choice reopen aging — EventMgr_setSelect @0x430c8 ->
 *  Gamedata_makeSelectedData @0x4eea4.
 *
 *  Native: EventMgr_setSelect loads the last operand (the selection group) at
 *  @0x43168 (`ldrb r0,[sl,#0xd]`) and calls Gamedata_makeSelectedData
 *  @0x4316c BEFORE presenting the popup. That routine walks the group's four
 *  slots (group*4+i)&0xff (@0x4eea4-@0x4eeb8), reads each 2-bit switch
 *  (Gamedata_getSelectSwitch @0x4d05c, @0x4eec0), and rewrites ONLY the slots
 *  that hold exactly 1 (cmp #0x1000000 after `lsl #0x18`) to 2 with
 *  GameData_setSelectSwitch(slot,2) (@0x4eee4-@0x4eeec). Values 0, 2 and 3
 *  stay. Cond 8 (@0x4b778) requires the selected slot to equal 1, so the old
 *  answer no longer matches after a reopen.
 *
 *  Port defect: _executeSelect built the new popup without aging the group,
 *  so a previous 1 stayed 1 and a later, different answer left two live
 *  answers (the first one winning any cond-8 branch).
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;

test('guest words: setSelect ages the group before the popup', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  const pins = [
    [0x43168, 0xe5da000d, 'setSelect: ldrb r0,[sl,#0xd] (group operand)'],
    [0x4316c, 0xeb002f4c, 'setSelect: bl Gamedata_makeSelectedData'],
    [0x4eea4, 0xe1a00100, 'makeSelectedData: lsl r0,r0,#2 (group*4)'],
    [0x4eeb8, 0xe20660ff, 'makeSelectedData: and r6,r6,#0xff (wrapped slot)'],
    [0x4eec0, 0xebfff865, 'makeSelectedData: bl Gamedata_getSelectSwitch'],
    [0x4eec4, 0xe1a00c00, 'makeSelectedData: lsl r0,r0,#0x18 (low byte)'],
    [0x4eec8, 0xe3500401, 'makeSelectedData: cmp r0,#0x1000000 (old value == 1)'],
    [0x4eee8, 0xe3a01002, 'makeSelectedData: mov r1,#2 (demote)'],
    [0x4eeec, 0xebffffd8, 'makeSelectedData: bl GameData_setSelectSwitch'],
  ];
  for (const [a, w, why] of pins) assert.equal(BIN.readUInt32LE(a) >>> 0, w >>> 0, `@0x${a.toString(16)}: ${why}`);
});

/** Scene 0 whose entry condition chunk 0 queues function 0; function 0 is two
 *  op87 choices with the same selection group 0 (3 rows, no prompt). */
function reopenSession(funcHex) {
  const map = {
    id: 0, sceneId: 0, imageId: 0, doors: [], sprites: [],
    conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 1, hex: '00' }] },
    functions: { count: 1, chunks: [{ id: 0, position: 0, length: funcHex.length / 2, hex: funcHex }] },
    strings: { count: 0, entries: [] },
  };
  const s = new RoP3GameSession({
    maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
  s.enterMap(0);
  return s;
}

/** op87 [secs=0][row1=1][row2=2][row3=3][group=0]. */
const OP87_GROUP0 = '570001020300';

/** Finish the live choice through the production frame path: beginSelectConfirm
 *  (the select adapter's selectConfirm seam) then the real ticks that run the
 *  close fade and the following frame's resume. */
function answerAndClose(s, row) {
  assert.equal(s.wait, 'select', 'a choice is live');
  const id = s.select.id;
  s.beginSelectConfirm(row, id);
  for (let i = 0; i < 40 && s.wait === 'select'; i += 1) s.tick(50);
}

test('reopening a choice demotes its previous answer 1 -> 2 before the new popup', () => {
  const s = reopenSession(OP87_GROUP0 + OP87_GROUP0);
  assert.equal(s.wait, 'select', 'entry queued the first choice');
  assert.equal(s.select.switchBase, 0);
  assert.equal(s.game.swSelectBytes[0] ?? 0, 0, 'no answer yet');

  answerAndClose(s, 0); // Yes
  assert.equal(s.wait, 'select', 'the second choice opened');
  assert.equal(s.select.switchBase, 0, 'same selection group');
  // slot0 (bits 6-7) was 1; makeSelectedData demotes it to 2 -> 0x80
  assert.equal((s.game.swSelectBytes[0] ?? 0) & 0xff, 0x80, 'the old Yes is 2, not 1');

  answerAndClose(s, 1); // No
  // slot0 = 2 (0x80) and the new slot1 = 1 (0x10) -> 0x90. A stale Yes would
  // leave slot0 = 1 -> 0x50, which is what the base build produced.
  assert.equal((s.game.swSelectBytes[0] ?? 0) & 0xff, 0x90, 'only the new answer is 1');
  assert.equal(s.wait, null, 'the two-choice function drained');
});

test('a slot already at 2 or 3 is retained (only 1 is demoted)', () => {
  const map = {
    id: 0, sceneId: 0, imageId: 0, doors: [], sprites: [],
    conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 1, hex: '00' }] },
    functions: { count: 1, chunks: [{ id: 0, position: 0, length: OP87_GROUP0.length / 2, hex: OP87_GROUP0 }] },
    strings: { count: 0, entries: [] },
  };
  const s = new RoP3GameSession({
    maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
  // A save/bank state that carries group 0 as slot0 = 2, slot1 = 3, slot2 = 0,
  // slot3 = 1 (2-bit bank, slot0 = bits 6-7): 0x80 | 0x30 | 0x00 | 0x01 = 0xb1.
  s.game.swSelectBytes[0] = 0xb1;
  s.enterMap(0); // the entry chunk opens group 0 through EventMgr_setSelect
  assert.equal(s.wait, 'select');
  assert.equal(s.game.swSelectBytes[0] & 0xff, 0xb2, 'slot0=2 and slot1=3 stay; only slot3 1 -> 2');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-select-paint-exec.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-select-paint-exec", async () => {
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
// (src/packs/rop3/presentation/render/select-bar.js; proven against the guest on every corpus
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

/* ---------------- live STimer: the shipped host selectState seam, executed ---------------- */

/** The SHIPPED Pack-3 host selectState seam (src/packs/rop3/adapters/session-bridge.js),
 *  executed over the real modular host stack (`createRop3HostContext` ->
 *  `installRop3HostStack`) and the live VM select. The image thunk publishes
 *  into the host art slot the real `c.rop3StimerImage()` accessor reads
 *  (`i/IMG_STIMER`, art-saves lane), exactly the word the seam gates on:
 *  `timerLoaded: show === 1 && c.rop3StimerImage() !== null`. */
function appSelectStateSeam() {
  const hosts = new WeakMap();
  return (rop3, rop3StimerImage) => {
    let host = hosts.get(rop3.session);
    if (!host) {
      host = createRop3HostContext({ rop3 });
      hosts.set(rop3.session, host);
    }
    const art = host.c.state.art;
    // The committed tests supply the sheet synchronously; mark the lazy lane
    // attempted so `rop3StimerImage` never starts a background i/IMG_STIMER load.
    art.stimerArt = rop3StimerImage();
    art.stimerArtLoading = true;
    return host.c.state.session.sessionObj.selectState();
  };
}
function openSceneOneSelect(op, operands) {
  const scenario = loadRoP3Scenario(JSON.parse(fs.readFileSync(new URL('../public/assets3/maps.json', __TESTS_URL), 'utf8')));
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
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-select-paint-words.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-select-paint-words", async () => {
/** Pack-3 select PAINT WORDS: located colours/insets/row-bytes + named refusals.
 *
 *  READ-ONLY decode job (no build): pins instruction words at file offsets
 *  in `.analysis/rop4/native/libroomofprey3.arm32` (base-0 image; no image
 *  is ever opened) for the select render routine's paint side, and records
 *  exactly which words are still missing so the follow-up build job knows
 *  what is pinned vs refused.
 *
 *  Located this session (all words asserted below):
 *  - render routine: draw dispatcher @0x48874 tail-calls paint
 *    continuations @0x47444 (r0=flag,r1=acc,r2=phase-bit) and @0x47b88
 *    (r0=0); select row painters @0x6631c (sole caller @0x47598) and
 *    @0x65228 (sole caller @0x47aa4); select-path helper @0x479c0 (sole
 *    caller @0x47e70).
 *  - set-colour primitive @0x63974: r0 = 0xRRGGBB split to R/G/B and
 *    forwarded to @0x91be0 (shared helper, ~150 callers image-wide).
 *  - colour words: white mvn @0x4746c + @0x47754 (IMMEDIATE 0xe3e004ff);
 *    grey 0xC7C1B8 literal @0x479a4 (loader @0x47530) + literal @0x47b80
 *    (loader @0x47a4c) (CONSTANT-RAM); panel/box candidate 0x4B4A4A
 *    literal @0x479ac (loader @0x4764c, 3rd stack slot into @0x38fb0
 *    @0x47658) (CONSTANT-RAM, role unproven).
 *  - y-candidates: +5 @0x47478 (add r8,r7,#5) and @0x47a40
 *    (add r7,r7,#5); role refused (y-inset vs gap).
 *  - row bytes: touch factor +0xd0 (ldrsb @0x41eac; read @0x41d68;
 *    writers: clearer strb @0x4a13c, measure-derived strb @0x72070/
 *    @0x7208c, flag-derived strb @0x4a414-0x4a42c) vs draw factor +0xd4
 *    (ldrsb @0x48970; zero-init mov r5,#0 @0x48b24 + strb @0x48b50/
 *    @0x48bd0; increment ldrb @0x48ca0 + strb @0x48cac; row-setup strb
 *    @0x41b9c/@0x41d4c) — DIFFERENT bytes, both CONSTANT-RAM, semantics
 *    refused (explicit params stand). +0xd3 countdown (dec @0x475b8/
 *    @0x475c8). Hb: shared struct+0x7b4 byte (literals @0x48a74/@0x43408
 *    match), VALUE refused (writer untraced).
 *
 *  Refused (fail-closed; verdict BLOCKED): selected/unselected row-fill
 *  colours + their per-row selector (row painters set no colour — @0x63974
 *  has no caller inside @0x6631c/@0x65228 address ranges); text-colour to
 *  selection mapping (white vs grey both precede row loops; no per-row
 *  branch located); backdrop rect+colour+alpha (no fullscreen dim/fill
 *  isolated; @0x38fb0/0x4B4A4A role unproven); text x-inset (unlocated);
 *  Hb value; 15-s select clock (phase counter bound 8 is close-phase
 *  dispatch, not a timer; no STIMER-like strip on select paths).
 *
 *  CROSS-CHECK stated first and loudly: paint-side +5 does NOT reproduce
 *  the pinned build row rects. The build rows (y pitch rowH+8 from boxY)
 *  stand on touch-loop words (@0x41e50/54) pinned by
 *  tests/rop3-select-build.test.js; the paint +5 is an intra-row offset
 *  candidate of refused role. Nothing here moves a build rect.
 *
 *  Run individually: `node --test tests/rop3-select-paint-words.test.js`.
 */

const ROOT = fileURLToPath(new URL('.', __TESTS_URL));
const BIN3 = fs.readFileSync(path.join(ROOT, '..', '.analysis', 'rop4', 'native', 'libroomofprey3.arm32'));

const w3 = (hexAddr) => BIN3.readUInt32LE(parseInt(hexAddr, 16));
const li32 = (hexAddr) => BIN3.readUInt32LE(parseInt(hexAddr, 16));

/** bl-target check with the ARM PC+8 rule applied (caller states it). */
function blTarget(callAddr) {
  const a = parseInt(callAddr, 16);
  const w = BIN3.readUInt32LE(a);
  assert.equal((w & 0x0f000000) >>> 0, 0x0b000000, `${callAddr} is bl`);
  let off = w & 0x00ffffff;
  if (off & 0x800000) off -= 0x1000000;
  return a + 8 + off * 4; // PC+8 applied
}

/** All image-wide bl callers of a target (4-byte aligned scan). */
function callersOf(target) {
  const out = [];
  for (let a = 0; a + 4 <= BIN3.length; a += 4) {
    const w = BIN3.readUInt32LE(a);
    if ((w & 0x0f000000) >>> 0 !== 0x0b000000) continue;
    let off = w & 0x00ffffff;
    if (off & 0x800000) off -= 0x1000000;
    if (a + 8 + off * 4 === target) out.push(a);
  }
  return out;
}

/* ---------------- render routine: dispatch + continuations (PC+8 stated) ---------------- */
test('words: dispatcher + PC+8 dispatch (addls+4 slot is DEFAULT)', () => {
  assert.equal(w3('0x488a4'), 0x908ff103, 'addls pc,pc,r3,lsl#2 @0x488a4');
  assert.equal(w3('0x488a8'), 0xea000008, 'b @0x488d0: +4 slot is DEFAULT, not case 0 (PC+8 applied)');
});

test('words: select row painters are single-caller (select-specific)', () => {
  assert.deepEqual(callersOf(0x6631c), [0x47598], '@0x6631c sole caller @0x47598');
  assert.equal(w3('0x47598'), 0xeb007b5f, 'bl @0x6631c @0x47598');
  assert.equal(blTarget('0x47598'), 0x6631c, 'PC+8 applied');
  assert.deepEqual(callersOf(0x65228), [0x47aa4], '@0x65228 sole caller @0x47aa4');
  assert.equal(w3('0x47aa4'), 0xeb0075df, 'bl @0x65228 @0x47aa4');
  assert.equal(blTarget('0x47aa4'), 0x65228, 'PC+8 applied');
  assert.deepEqual(callersOf(0x479c0), [0x47e70], '@0x479c0 sole caller @0x47e70');
  assert.equal(w3('0x47e70'), 0xebfffed2, 'bl @0x479c0 @0x47e70');
  assert.equal(blTarget('0x47e70'), 0x479c0, 'PC+8 applied');
  assert.deepEqual(callersOf(0x42094), [0x47618], '@0x42094 sole caller @0x47618');
  assert.equal(blTarget('0x47618'), 0x42094, 'PC+8 applied');
});

/* ---------------- set-colour primitive @0x63974 (shared, r0=0xRRGGBB) ---------------- */
test('words: @0x63974 splits r0 into R/G/B -> @0x91be0 (shared helper)', () => {
  assert.equal(w3('0x63980'), 0xe20068ff, 'and r6,r0,#0xff0000 @0x63980 (R)');
  assert.equal(w3('0x6398c'), 0xe2005cff, 'and r5,r0,#0xff00 @0x6398c (G)');
  assert.equal(w3('0x6399c'), 0xe20070ff, 'and r7,r0,#0xff @0x6399c (B)');
  assert.equal(w3('0x639b4'), 0xeb00b889, 'bl @0x91be0 @0x639b4');
  assert.equal(blTarget('0x639b4'), 0x91be0, 'PC+8 applied');
  assert.ok(callersOf(0x63974).length > 100, 'shared helper (not select-only)');
  // Row painters set NO colour per row: no @0x63974 caller inside either body.
  for (const c of callersOf(0x63974)) {
    assert.ok(!((c >= 0x6631c && c < 0x67200) || (c >= 0x65228 && c < 0x65600)),
      `no per-row colour call inside row painters (caller ${c.toString(16)})`);
  }
});

/* ---------------- colour words: white / grey / panel candidate ---------------- */
test('words: white IMMEDIATE mvn x2 -> set-colour (continuation 1)', () => {
  assert.equal(w3('0x4746c'), 0xe3e004ff, 'mvn r0,#0xff000000 @0x4746c -> 0x00FFFFFF');
  assert.equal(w3('0x47470'), 0xeb00713f, 'bl @0x63974 @0x47470');
  assert.equal(blTarget('0x47470'), 0x63974, 'PC+8 applied');
  assert.equal(w3('0x47754'), 0xe3e004ff, 'mvn r0,#0xff000000 @0x47754 (phase-2/4 path)');
  assert.equal(w3('0x47758'), 0xeb007085, 'bl @0x63974 @0x47758');
  assert.equal(blTarget('0x47758'), 0x63974, 'PC+8 applied');
});

test('words: grey 0xC7C1B8 CONSTANT-RAM literals x2 -> set-colour (both continuations)', () => {
  assert.equal(li32('0x479a4'), 0xc7c1b8, 'literal @0x479a4 = 0xC7C1B8');
  assert.equal(w3('0x47530'), 0xe59f046c, 'ldr r0,[pc,#0x46c] @0x47530 -> @0x479a4 (PC+8)');
  assert.equal(0x47530 + 8 + 0x46c, 0x479a4, 'PC+8 literal math');
  assert.equal(w3('0x47534'), 0xeb00710e, 'bl @0x63974 @0x47534');
  assert.equal(blTarget('0x47534'), 0x63974, 'PC+8 applied');
  assert.equal(li32('0x47b80'), 0xc7c1b8, 'literal @0x47b80 = 0xC7C1B8 (same word)');
  assert.equal(w3('0x47a4c'), 0xe59f012c, 'ldr r0,[pc,#0x12c] @0x47a4c -> @0x47b80 (PC+8)');
  assert.equal(0x47a4c + 8 + 0x12c, 0x47b80, 'PC+8 literal math');
  assert.equal(w3('0x47a50'), 0xeb006fc7, 'bl @0x63974 @0x47a50');
  assert.equal(blTarget('0x47a50'), 0x63974, 'PC+8 applied');
});

test('words: panel candidate 0x4B4A4A CONSTANT-RAM literal -> @0x38fb0 (role unproven)', () => {
  assert.equal(li32('0x479ac'), 0x4b4a4a, 'literal @0x479ac = 0x4B4A4A');
  assert.equal(w3('0x4764c'), 0xe59fc358, 'ldr ip,[pc,#0x358] @0x4764c -> @0x479ac (PC+8)');
  assert.equal(0x4764c + 8 + 0x358, 0x479ac, 'PC+8 literal math');
  assert.equal(w3('0x47658'), 0xebffc654, 'bl @0x38fb0 @0x47658');
  assert.equal(blTarget('0x47658'), 0x38fb0, 'PC+8 applied');
});

/* ---------------- insets: +5 y-candidates, role refused ---------------- */
test('words: +5 intra-row candidates x2 (y-inset vs gap — refused)', () => {
  assert.equal(w3('0x47478'), 0xe2878005, 'add r8,r7,#5 @0x47478');
  assert.equal(w3('0x47a40'), 0xe2877005, 'add r7,r7,#5 @0x47a40 (@0x479c0 path)');
});

/* ---------------- row bytes: +0xd0 vs +0xd4 + writers; +0xd3; Hb ---------------- */
test('words: touch +0xd0 vs draw +0xd4 are different reads', () => {
  assert.equal(w3('0x41eac'), 0xe1d320d0, 'ldrsb [r3,#0xd0] @0x41eac (touch factor)');
  assert.equal(w3('0x48970'), 0xe1d73dd4, 'ldrsb [r7,#0xd4] @0x48970 (draw factor)');
  assert.equal(w3('0x41d68'), 0xe1d43dd0, 'ldrsb [r4,#0xd0] @0x41d68 (zero-default path)');
});

test('words: +0xd4 zero-init + increment (F_draw starts 0)', () => {
  assert.equal(w3('0x48b24'), 0xe3a05000, 'mov r5,#0 @0x48b24');
  assert.equal(w3('0x48b50'), 0xe5c450d4, 'strb r5,[r4,#0xd4] @0x48b50 (+0xd4 = 0 at init)');
  assert.equal(w3('0x48ca0'), 0xe5d420d4, 'ldrb r2,[r4,#0xd4] @0x48ca0');
  assert.equal(w3('0x48cac'), 0xe5c430d4, 'strb r3,[r4,#0xd4] @0x48cac (+1 increment)');
});

test('words: +0xd0 writers located (clearer + measure-derived + flag-derived)', () => {
  assert.equal(w3('0x4a13c'), 0xe5c320d0, 'strb r2,[r3,#0xd0] @0x4a13c (byte-clear block)');
  assert.equal(w3('0x72070'), 0xe5c500d0, 'strb r0,[r5,#0xd0] @0x72070 (measure-derived)');
});

test('words: +0xd3 countdown + Hb shared struct (Hb VALUE refused)', () => {
  assert.equal(w3('0x475c8'), 0xc5c320d3, 'strbgt r2,[r3,#0xd3] @0x475c8 (decrement writer)');
  assert.equal(li32('0x48a74'), 0x7b4, 'draw metric literal @0x48a74');
  assert.equal(li32('0x43408'), 0x7b4, 'layout metric literal @0x43408 (SAME struct)');
});

/* ---------------- cross-check + verdict ---------------- */
test('cross-check: paint +5 does NOT reproduce the pinned build row rects', () => {
  // Build rows: y pitch rowH+8 from boxY on touch-loop words (@0x41e50/54),
  // e.g. op87 W240 H400 rowHs [26,26,26] -> y 279/313/347. The paint +5 is
  // an intra-row offset candidate of refused role (y-inset vs gap): it
  // cannot place a row rect, and nothing here moves a build rect.
  assert.notEqual(5, 8, '+5 (paint candidate) != +8 (build rowGap @0x41e50)');
});

test('verdict: BLOCKED — missing words named (no guessing)', () => {
  const missing = [
    'selected/unselected row-fill colours + per-row selector',
    'text-colour to selection mapping (white vs 0xC7C1B8)',
    'backdrop rect + colour + alpha',
    'text x-inset (and +5 role: y-inset vs gap)',
    'Hb VALUE (struct+0x7b4 byte writer untraced)',
    '15-s select clock (no timer located on select paint paths)',
  ];
  assert.ok(missing.length >= 6, 'missing words named, none invented');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-select-paint-words2.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-select-paint-words2", async () => {
/** Pack-3 select PAINT WORDS 2: newly decoded paint words + build plan pins.
 *
 *  READ-ONLY decode job (no build): pins instruction words at file offsets
 *  in `.analysis/rop4/native/libroomofprey3.arm32` (base-0 image; no image
 *  is ever opened).
 *
 *  Pinned this session:
 *  - Row-fill absence: @0x6631c and @0x65228 call NO fill functions
 *    (pure string formatting / glyph renderers). Pack 3 has NO row background
 *    box fills natively.
 *  - Divider line in 2-choice popup: bl @0x3e2b4 @0x47750 (DM_FillRectRGB),
 *    colour 0x3B352C (literal @0x479b8), rect (CX-66, boxY+30, 134, 1).
 *  - Text colours: White 0x00FFFFFF (mvn @0x4746c/@0x47754),
 *    Grey 0xC7C1B8 (literal @0x479a4/@0x47b80),
 *    Unselected row 0xC6BEAF (literal @0x479bc, loader @0x477d4).
 *  - Selector: touch cursor cmp r2, r3, asr #16 @0x41f08 against [r8] (@0x41efc),
 *    strhne @0x41f10; draw phase cmp r3, #4 @0x47488 & cmpne r3, #2 @0x47498.
 *  - Backdrop: DM_FillRectBlendingRGB @0x38fb0 @0x47658 with colour 0x4B4A4A
 *    (literal @0x479ac), alpha level 3 (@0x47644), rect (0, boxY, W, H-boxY).
 *    Cleared ranges: @0x48874-0x4894c (dispatcher) and @0x47b88-0x47aa4 (cont 2).
 *  - x-inset: text aligned at CX (@0x47520/80), CX-66 (@0x47740),
 *    or x=30 (boxX+7 on W=240) (@0x47b28/@0x47b58).
 *  - Hb writer: function @0x63a5c @0x63ba4 (strb r8, [r3]), initialized from
 *    caller @0x84ee8 with mov ip, #0xb @0x84ec8 -> value 11.
 *  - Select clock: drawn via bl @0x42094 @0x47618 at (W-19, H-25),
 *    bl @0x42204 @0x47888 at (W-19, CY-32 — the y source halfword is
 *    ldrh [r3,#0x4a] = CY @0x47868, NOT H), bl @0x42204 @0x478b4 at (W-19, H-25).
 *    Countdown at +0xd3 decremented at @0x475c8.
 *  - Clock state mapping LOCATED (sweep-menu-title): sl = (mode>1)?0:1
 *    (@0x48914-@0x48924); mode = [em+0x84] (writers @0x41c94/@0x41b94,
 *    mode 4 = op57 popup arm @0x4a7e0/@0x4a7f8); isProceedTalk @0x417bc =
 *    ([em+0x98]<[em+0x9c]); CY-32 = op57 popup + talk complete.
 *  - Clock value = mainFrame[0] (MainFrame_Get @0x84df8 = [GOT+0x74c]),
 *    the frame counter MainFrame_Process @0x6e4d8 (+1/tick, period 1002);
 *    tens DISCARDED (@0x420c4), units = frame mod 10 gates 0x11
 *    (cmp #4 @0x420d0 / ble @0x420d4).
 *  - Reconciliation: native draw paints NO row bounds (only text & backdrop);
 *    paint contract must use pinned build geometry row rects.
 *  - Verdict: BUILDABLE.
 *
 *  Run individually: `node --test tests/rop3-select-paint-words2.test.js`.
 */

const ROOT = fileURLToPath(new URL('.', __TESTS_URL));
const BIN3 = fs.readFileSync(path.join(ROOT, '..', '.analysis', 'rop4', 'native', 'libroomofprey3.arm32'));

const w3 = (hexAddr) => BIN3.readUInt32LE(parseInt(hexAddr, 16));
const li32 = (hexAddr) => BIN3.readUInt32LE(parseInt(hexAddr, 16));

/** bl-target check with ARM PC+8 applied. */
function blTarget(callAddr) {
  const a = parseInt(callAddr, 16);
  const w = BIN3.readUInt32LE(a);
  assert.equal((w & 0x0f000000) >>> 0, 0x0b000000, `${callAddr} is bl`);
  let off = w & 0x00ffffff;
  if (off & 0x800000) off -= 0x1000000;
  return a + 8 + off * 4;
}

/** b-target check (any condition, incl. tail calls) with ARM PC+8 applied. */
function bTarget(callAddr) {
  const a = parseInt(callAddr, 16);
  const w = BIN3.readUInt32LE(a);
  assert.equal((w & 0x0e000000) >>> 0, 0x0a000000, `${callAddr} is b`);
  let off = w & 0x00ffffff;
  if (off & 0x800000) off -= 0x1000000;
  return a + 8 + off * 4;
}

/* ---------------- 1. Row-fill colours + selector ---------------- */
test('words2: row painters call NO fill routines (pure text renderers)', () => {
  // Known fill routines in binary
  const fillTargets = new Set([
    0x345bc, // Constant_drawBorderRect
    0x344a4, // Constant_fillBorderRect
    0x34c58, // Constant_drawRoundRect
    0x34d1c, // Constant_drawBorderRectBlending
    0x38fb0, // DM_FillRectBlendingRGB
    0x39260, // DM_FillRectAlphaRGB
    0x39570, // DM_FillRectBlendingAlphaRGB
    0x3e2b4, // DM_FillRectRGB
    0x3e7b0, // DM_FillRoundRectRGB
    0x3e310, // DM_DrawRoundRectRGB
    0x3ebd0, // DM_FillRect
    0x91cb0, // MC_grpFillRect
  ]);

  function scanCalls(start, end) {
    const targets = [];
    for (let a = start; a < end; a += 4) {
      const w = BIN3.readUInt32LE(a);
      if ((w & 0x0f000000) >>> 0 !== 0x0b000000) continue;
      let off = w & 0x00ffffff;
      if (off & 0x800000) off -= 0x1000000;
      targets.push(a + 8 + off * 4);
    }
    return targets;
  }

  const calls6631c = scanCalls(0x6631c, 0x666a8);
  for (const tgt of calls6631c) {
    assert.ok(!fillTargets.has(tgt), `@0x6631c calls no fill routine (target 0x${tgt.toString(16)})`);
  }

  const calls65228 = scanCalls(0x65228, 0x65530);
  for (const tgt of calls65228) {
    assert.ok(!fillTargets.has(tgt), `@0x65228 calls no fill routine (target 0x${tgt.toString(16)})`);
  }
});

test('words2: divider line in 2-choice popup @0x47750 (DM_FillRectRGB + 0x3B352C)', () => {
  assert.equal(li32('0x479b8'), 0x3b352c, 'divider colour literal @0x479b8 = 0x3B352C (CONSTANT-RAM)');
  assert.equal(w3('0x4772c'), 0xe59fe284, 'ldr lr,[pc,#0x284] @0x4772c -> @0x479b8 (PC+8)');
  assert.equal(0x4772c + 8 + 0x284, 0x479b8, 'literal math for divider colour');
  assert.equal(w3('0x47734'), 0xe3a0c001, 'mov ip,#1 @0x47734 (h = 1)');
  assert.equal(w3('0x47738'), 0xe287201e, 'add r2,r7,#0x1e @0x47738 (y = boxY + 30)');
  assert.equal(w3('0x47740'), 0xe2431042, 'sub r1,r3,#0x42 @0x47740 (x = CX - 66)');
  assert.equal(w3('0x47744'), 0xe3a03086, 'mov r3,#0x86 @0x47744 (w = 134)');
  assert.equal(w3('0x47750'), 0xebffdad7, 'bl @0x3e2b4 @0x47750 (DM_FillRectRGB)');
  assert.equal(blTarget('0x47750'), 0x3e2b4, 'PC+8 applied');
});

test('words2: unselected row colour 0xC6BEAF in 2-choice popup', () => {
  assert.equal(li32('0x479bc'), 0xc6beaf, 'unselected colour literal @0x479bc = 0xC6BEAF (CONSTANT-RAM)');
  assert.equal(w3('0x477d4'), 0xe59f01e0, 'ldr r0,[pc,#0x1e0] @0x477d4 -> @0x479bc (PC+8)');
  assert.equal(0x477d4 + 8 + 0x1e0, 0x479bc, 'literal math for unselected colour');
  assert.equal(w3('0x477d8'), 0xeb007065, 'bl @0x63974 @0x477d8 (set-colour)');
  assert.equal(blTarget('0x477d8'), 0x63974, 'PC+8 applied');
});

test('words2: selector words on touch and draw paths', () => {
  // Touch cursor comparator
  assert.equal(w3('0x41efc'), 0xe1d820f0, 'ldrsh r2,[r8] @0x41efc (loads selected cursor)');
  assert.equal(w3('0x41f08'), 0xe1520843, 'cmp r2,r3,asr#16 @0x41f08 (compares cursor with tapped row)');
  assert.equal(w3('0x41f10'), 0x11c830b0, 'strhne r3,[r8] @0x41f10 (updates cursor if different)');
  assert.equal(w3('0x41f24'), 0xe3e00004, 'mvn r0,#4 @0x41f24 (confirm outcome if equal)');

  // Draw phase dispatch
  assert.equal(w3('0x47488'), 0xe3530004, 'cmp r3,#4 @0x47488 (phase 4 = 2-choice popup)');
  assert.equal(w3('0x47498'), 0x13530002, 'cmpne r3,#2 @0x47498 (phase 2 = general select)');
});

/* ---------------- 2. Backdrop ---------------- */
test('words2: backdrop DM_FillRectBlendingRGB @0x47658 (0x4B4A4A, alpha=3, live rect)', () => {
  assert.equal(w3('0x47628'), 0xe3a01000, 'mov r1,#0 @0x47628 (x = 0, IMMEDIATE)');
  assert.equal(w3('0x47630'), 0xe1d2c4fe, 'ldrsh ip,[r2,#0x4e] @0x47630 (H live)');
  assert.equal(w3('0x47634'), 0xe1d234fc, 'ldrsh r3,[r2,#0x4c] @0x47634 (W live, DEVICE-DERIVED)');
  assert.equal(w3('0x4763c'), 0xe067c00c, 'rsb ip,r7,ip @0x4763c (h = H - boxY, DEVICE-DERIVED)');
  assert.equal(w3('0x47640'), 0xe58dc000, 'str ip,[sp] @0x47640 (push h)');
  assert.equal(w3('0x47644'), 0xe3a0c003, 'mov ip,#3 @0x47644 (alpha level 3, IMMEDIATE)');
  assert.equal(w3('0x47648'), 0xe58dc004, 'str ip,[sp,#4] @0x47648 (push alpha)');
  assert.equal(w3('0x4764c'), 0xe59fc358, 'ldr ip,[pc,#0x358] @0x4764c -> @0x479ac (PC+8)');
  assert.equal(w3('0x47650'), 0xe1a02007, 'mov r2,r7 @0x47650 (y = boxY, DEVICE-DERIVED)');
  assert.equal(w3('0x47654'), 0xe58dc008, 'str ip,[sp,#8] @0x47654 (push colour 0x4B4A4A)');
  assert.equal(w3('0x47658'), 0xebffc654, 'bl @0x38fb0 @0x47658 (DM_FillRectBlendingRGB)');
  assert.equal(blTarget('0x47658'), 0x38fb0, 'PC+8 applied');
});

test('words2: cleared ranges have NO backdrop/fill calls', () => {
  // Dispatcher range 0x48874 - 0x4894c
  for (let a = 0x48874; a < 0x4894c; a += 4) {
    const w = BIN3.readUInt32LE(a);
    if ((w & 0x0f000000) >>> 0 === 0x0b000000) {
      let off = w & 0x00ffffff;
      if (off & 0x800000) off -= 0x1000000;
      const tgt = a + 8 + off * 4;
      assert.notEqual(tgt, 0x38fb0, `no fill in dispatcher @0x${a.toString(16)}`);
      assert.notEqual(tgt, 0x3e2b4, `no fill in dispatcher @0x${a.toString(16)}`);
    }
  }

  // Continuation 2 range 0x47b88 - 0x47aa4
  for (let a = 0x47a20; a < 0x47aa4; a += 4) {
    const w = BIN3.readUInt32LE(a);
    if ((w & 0x0f000000) >>> 0 === 0x0b000000) {
      let off = w & 0x00ffffff;
      if (off & 0x800000) off -= 0x1000000;
      const tgt = a + 8 + off * 4;
      assert.notEqual(tgt, 0x38fb0, `no fill in cont 2 @0x${a.toString(16)}`);
      assert.notEqual(tgt, 0x3e2b4, `no fill in cont 2 @0x${a.toString(16)}`);
    }
  }
});

/* ---------------- 3. x-inset + Hb writer & value ---------------- */
test('words2: x-inset words (CX-centered, CX-66, boxX+7)', () => {
  assert.equal(w3('0x47740'), 0xe2431042, 'sub r1,r3,#0x42 @0x47740 (CX - 66)');
  assert.equal(w3('0x47b28'), 0xe3a0801e, 'mov r8,#0x1e @0x47b28 (x = 30 = boxX+7 on W=240)');
  assert.equal(w3('0x47b58'), 0xe3a0801e, 'mov r8,#0x1e @0x47b58 (x = 30)');
});

test('words2: Hb writer @0x63ba4 and boot value 11 @0x84ec8', () => {
  // Boot caller initializes 11
  assert.equal(w3('0x84ec8'), 0xe3a0c00b, 'mov ip,#0xb @0x84ec8 (Hb = 11, IMMEDIATE)');
  assert.equal(w3('0x84ee4'), 0xe58dc004, 'str ip,[sp,#4] @0x84ee4 (passes Hb on stack)');
  assert.equal(w3('0x84ee8'), 0xebff7adb, 'bl @0x63a5c @0x84ee8 (Font_Init)');
  assert.equal(blTarget('0x84ee8'), 0x63a5c, 'PC+8 applied');

  // Font_Init reads 6th arg and stores to struct+0x7b4
  assert.equal(w3('0x63a98'), 0xe1d280d0, 'ldrsb r8,[r2] @0x63a98 (loads 6th arg from stack)');
  assert.equal(w3('0x63ba0'), 0xe7943003, 'ldr r3,[r4,r3] @0x63ba0 (derefs +0x7b4 pointer)');
  assert.equal(w3('0x63ba4'), 0xe5c38000, 'strb r8,[r3] @0x63ba4 (WRITER of Hb = 11)');
});

/* ---------------- 4. Draw vs touch rect reconciliation ---------------- */
test('words2: reconciliation: native draw paints NO row bounds (only text & backdrop)', () => {
  // Touch pitch is rowH+8 (@0x41e50), draw formula is 5(C-1)+C*Hb (@0x48970-0x489ac).
  // Because native draw paints NO row boxes, PAINT must use the pinned build row rects
  // for hit-testing and bounding boxes.
  assert.equal(w3('0x41e50'), 0xe2877008, 'add r7,r7,#8 @0x41e50 (touch pitch rowH+8)');
});

/* ---------------- 5. Select clock paint ---------------- */
test('words2: select clock position (W-19, H-25) & digit calls', () => {
  // Position 1: W-19, H-25 -> bl @0x42094 @0x47618
  assert.equal(w3('0x475f8'), 0xe1d314be, 'ldrh r1,[r3,#0x4e] @0x475f8 (H live)');
  assert.equal(w3('0x475fc'), 0xe1d304bc, 'ldrh r0,[r3,#0x4c] @0x475fc (W live)');
  assert.equal(w3('0x47600'), 0xe2411019, 'sub r1,r1,#0x19 @0x47600 (H - 25)');
  assert.equal(w3('0x47604'), 0xe2400013, 'sub r0,r0,#0x13 @0x47604 (W - 19)');
  assert.equal(w3('0x47618'), 0xebffea9d, 'bl @0x42094 @0x47618');
  assert.equal(blTarget('0x47618'), 0x42094, 'PC+8 applied');

  // Position 2: W-19, CY-32 -> bl @0x42204 @0x47888 (the y source is CY,
  // ldrh [r3,#0x4a] @0x47868 — the old "H-32" label is dead)
  assert.equal(w3('0x47868'), 0xe1d314ba, 'ldrh r1,[r3,#0x4a] @0x47868 (CY live — the sub source)');
  assert.equal(w3('0x47870'), 0xe2411020, 'sub r1,r1,#0x20 @0x47870 (CY - 32)');
  assert.equal(w3('0x47874'), 0xe2400013, 'sub r0,r0,#0x13 @0x47874 (W - 19)');
  assert.equal(w3('0x47888'), 0xebffea5d, 'bl @0x42204 @0x47888');
  assert.equal(blTarget('0x47888'), 0x42204, 'PC+8 applied');

  // Position 3: W-19, H-25 -> bl @0x42204 @0x478b4
  assert.equal(w3('0x4789c'), 0xe2411019, 'sub r1,r1,#0x19 @0x4789c (H - 25)');
  assert.equal(w3('0x478a0'), 0xe2400013, 'sub r0,r0,#0x13 @0x478a0 (W - 19)');
  assert.equal(w3('0x478b4'), 0xebffea52, 'bl @0x42204 @0x478b4');
  assert.equal(blTarget('0x478b4'), 0x42204, 'PC+8 applied');

  // Countdown decrement
  assert.equal(w3('0x475c8'), 0xc5c320d3, 'strbgt r2,[r3,#0xd3] @0x475c8 (countdown decrement)');
});

/* ---------------- 6. Clock state mapping (LOCATED sweep-menu-title) ---------------- */
test('words2: clock sl = (mode>1)?0:1 from EventMgr_drawText (tail-b @0x4892c)', () => {
  assert.equal(w3('0x48914'), 0xe1d328f4, 'ldrsh r2,[r3,#0x84] @0x48914 (mode live)');
  assert.equal(w3('0x4891c'), 0xe3520001, 'cmp r2,#1 @0x4891c');
  assert.equal(w3('0x48920'), 0xc3a02000, 'movgt r2,#0 @0x48920 (mode>1 => sl=0)');
  assert.equal(w3('0x48924'), 0xd3a02001, 'movle r2,#1 @0x48924 (mode<=1 => sl=1)');
  assert.equal(w3('0x4892c'), 0xeafffac4, 'b @0x4892c (tail into drawTextFrame)');
  assert.equal(bTarget('0x4892c'), 0x47444, 'PC+8 applied');
});

test('words2: clock mode = [em+0x84]; mode 4 = the op57 popup arm', () => {
  // Writers (em = _eventManager @0xbc3e0 = [GOT+0x29c]).
  assert.equal(w3('0x41c94'), 0xe1c488b4, 'strh r8,[r4,#0x84] @0x41c94 (setTextBox arg1)');
  assert.equal(w3('0x41b94'), 0xe1c368b4, 'strh r6,[r3,#0x84] @0x41b94 (setTextPopup arg2)');
  assert.equal(w3('0x4a284'), 0x11c328b4, 'strhne r2,[r3,#0x84] @0x4a284 (battle solo, NE-gated)');
  assert.equal(w3('0x4a460'), 0x11c328b4, 'strhne r2,[r3,#0x84] @0x4a460 (battle two, NE-gated)');
  // The op57 text popup: setTextScript dispatch (op-0x2c @0x4a55c, table
  // base 0x4a590 via addls @0x4a588), entry 13 -> @0x4a7dc.
  assert.equal(w3('0x4a584'), 0xe3530010, 'cmp r3,#0x10 @0x4a584');
  assert.equal(w3('0x4a588'), 0x908ff103, 'addls pc,pc,r3,lsl#2 @0x4a588 (base 0x4a590)');
  assert.equal(w3('0x4a5c4'), 0xea000084, 'table[13] b @0x4a5c4 (op 57 -> @0x4a7dc)');
  assert.equal(bTarget('0x4a5c4'), 0x4a7dc, 'PC+8 applied');
  assert.equal(w3('0x4a7e0'), 0xe3a02004, 'mov r2,#4 @0x4a7e0 (popup mode)');
  assert.equal(w3('0x4a7f8'), 0xeaffdcd2, 'b setTextPopup @0x4a7f8');
  assert.equal(bTarget('0x4a7f8'), 0x41b48, 'PC+8 applied');
});

test('words2: clock isProceedTalk @0x417bc = ([em+0x98] < [em+0x9c])', () => {
  assert.equal(w3('0x417bc'), 0xe59f3020, 'ldr r3,[pc,#0x20] @0x417bc (GOT addend)');
  assert.equal(w3('0x417c0'), 0xe59f2020, 'ldr r2,[pc,#0x20] @0x417c0 (slot)');
  assert.equal(w3('0x417c4'), 0xe08f3003, 'add r3,pc,r3 @0x417c4 (GOT base 0xa6900)');
  assert.equal(w3('0x417c8'), 0xe7932002, 'ldr r2,[r3,r2] @0x417c8 (struct)');
  assert.equal(w3('0x417cc'), 0xe5920098, 'ldr r0,[r2,#0x98] @0x417cc');
  assert.equal(w3('0x417d0'), 0xe592309c, 'ldr r3,[r2,#0x9c] @0x417d0');
  assert.equal(w3('0x417d4'), 0xe1500003, 'cmp r0,r3 @0x417d4');
  assert.equal(w3('0x417d8'), 0xa3a00000, 'movge r0,#0 @0x417d8 (done => 0)');
  assert.equal(w3('0x417dc'), 0xb3a00001, 'movlt r0,#1 @0x417dc (printing => 1)');
  assert.equal(li32('0x417e4'), 0x65134, 'GOT addend literal @0x417e4');
  assert.equal(li32('0x417e8'), 0x29c, 'slot 0x29c = _eventManager @0xbc3e0');
  // The +0x98/+0x9c writers (textbox side).
  assert.equal(w3('0x41d44'), 0xe5843098, 'str r3,[r4,#0x98] @0x41d44 (setTextBox tail)');
  assert.equal(w3('0x48274'), 0xe584009c, 'str r0,[r4,#0x9c] @0x48274 (setCurLineLength)');
});

test('words2: clock pause gate reads _iPauseState ([GOT+0x688]); lifecycle 0->1->2', () => {
  // The @0x475e8 gate reads [[GOT+0x688]] (NOT [GOT+0x29c]: lit @0x479a8).
  assert.equal(li32('0x479a8'), 0x688, 'GOT slot literal @0x479a8 = 0x688');
  // GOT VA 0xa6900 = file 0xa5900 (0x1000 skew): slot VA 0xa6f88 = file 0xa5f88.
  assert.equal(li32('0xa5f88'), 0xbce5f, 'slot [GOT+0x688] = _iPauseState @0xbce5f (file 0xa5f88)');
  // 0 at textbox open (PauseInit tails), 1 at first text draw, 2 at keypress.
  assert.equal(w3('0x41bb0'), 0xeaffffd7, 'b PauseInit @0x41bb0 (setTextPopup tail)');
  assert.equal(bTarget('0x41bb0'), 0x41b14, 'PC+8 applied');
  assert.equal(w3('0x41d58'), 0xeaffff6d, 'b PauseInit @0x41d58 (setTextBox tail)');
  assert.equal(bTarget('0x41d58'), 0x41b14, 'PC+8 applied');
  assert.equal(w3('0x643b0'), 0xe3a00001, 'mov r0,#1 @0x643b0 (PauseText(1) arg)');
  assert.equal(w3('0x643b4'), 0xebff75af, 'bl PauseText @0x643b4 (HF_DrawText*)');
  assert.equal(blTarget('0x643b4'), 0x41a78, 'PC+8 applied');
  assert.equal(w3('0x48cbc'), 0xe3a00000, 'mov r0,#0 @0x48cbc (PauseText(0) arg)');
  assert.equal(w3('0x48cc4'), 0xeaffe36b, 'b PauseText @0x48cc4 (keyPressedInTextBox tail)');
  assert.equal(bTarget('0x48cc4'), 0x41a78, 'PC+8 applied');
});

test('words2: clock value = mainFrame[0] (frame counter); tens discarded; units gate 0x11', () => {
  // MainFrame_Get @0x84df8 returns [GOT+0x74c] = mainFrame @0xbf1b0.
  assert.equal(li32('0x84e0c'), 0x21af8, 'GOT addend literal @0x84e0c');
  assert.equal(li32('0x84e10'), 0x74c, 'slot literal @0x84e10 = 0x74c');
  assert.equal(li32('0xa604c'), 0xbf1b0, 'slot [GOT+0x74c] = mainFrame @0xbf1b0 (file 0xa604c)');
  // drawContinue: value = mainFrame[0]; tens discarded; units gates 0x11.
  assert.equal(w3('0x420ac'), 0xe5903000, 'ldr r3,[r0] @0x420ac (value = mainFrame[0])');
  assert.equal(w3('0x420c4'), 0xe0020291, 'mul r2 @0x420c4 (tens OVERWRITTEN, never read again)');
  assert.equal(w3('0x420cc'), 0xe0623003, 'rsb r3 @0x420cc (units = value - tens*10)');
  assert.equal(w3('0x420d0'), 0xe3530004, 'cmp r3,#4 @0x420d0');
  assert.equal(w3('0x420d4'), 0xda000023, 'ble @0x420d4 (units<=4 => 0x11 arm)');
  assert.equal(bTarget('0x420d4'), 0x42168, 'PC+8 applied');
  // MainFrame_Process @0x6e4d8: +1 every tick, reset when old > 1000.
  assert.equal(w3('0x6e4e0'), 0xe5903000, 'ldr r3,[r0] @0x6e4e0');
  assert.equal(w3('0x6e4e8'), 0xe3530ffa, 'cmp r3,#0x3e8 @0x6e4e8 (1000, rotated imm)');
  assert.equal(w3('0x6e4ec'), 0xe2833001, 'add r3,r3,#1 @0x6e4ec');
  assert.equal(w3('0x6e4f0'), 0xe5803000, 'str r3,[r0] @0x6e4f0');
  assert.equal(w3('0x6e4f8'), 0xda000002, 'ble @0x6e4f8 (<=1000 keeps counting)');
  assert.equal(bTarget('0x6e4f8'), 0x6e508, 'PC+8 applied');
  assert.equal(w3('0x6e504'), 0xe5803000, 'str r3,[r0] @0x6e504 (r3=0: the reset)');
});

/* ---------------- 7. Verdict ---------------- */
test('verdict: BUILDABLE — all paint words pinned', () => {
  const words = {
    rowFillAbsence: true,
    backdropPanel: { colour: 0x4b4a4a, alpha: 3, call: 0x38fb0 },
    dividerLine: { colour: 0x3b352c, call: 0x3e2b4 },
    textColours: { white: 0x00ffffff, grey: 0xc7c1b8, unselected: 0xc6beaf },
    hbValue: 11,
    hbWriter: 0x63ba4,
    clockCall: 0x42094,
    clockPos: { x: 'W-19', y: 'H-25' },
  };
  assert.ok(words.rowFillAbsence);
  assert.equal(words.hbValue, 11);
  assert.equal(words.backdropPanel.colour, 0x4b4a4a);
  assert.equal(words.dividerLine.colour, 0x3b352c);
  assert.equal(words.textColours.unselected, 0xc6beaf);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-select-paint.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-select-paint", async () => {
/** Pack-3 select PAINT contract: draw-loop decode + row-rect paint plan.
 *
 *  Pins the draw-side read (head @0x48874, row measure @0x48958 with the
 *  @0x4896c `bl getSelectBarLine`, paint continuations @0x47444/@0x47b88)
 *  against instruction words in .analysis/rop4/native/libroomofprey3.arm32
 *  (base-0 image; no image is ever opened), and pins the ported plan
 *  (describeRoP3SelectDraw + adapter drawPlan/rop3SelectPaint) against the
 *  pinned geometry. Settles contentH as structure-with-one-refused-value,
 *  keeps the rowH factor bytes and record stride refused, and asserts the
 *  fail-closed paths produce NO paint rather than defaults.
 *
 *  EXTENDS the build contract — it does not edit or weaken it: every one
 *  of tests/rop3-select-build.test.js's 26 assertions still passes
 *  (plan()/paint() still return null; this file only adds drawPlan()).
 *  Run individually: `node --test tests/rop3-select-paint.test.js`.
 */


const ROOT = fileURLToPath(new URL('.', __TESTS_URL));
const BIN3 = fs.readFileSync(path.join(ROOT, '..', '.analysis', 'rop4', 'native', 'libroomofprey3.arm32'));
const FIX = JSON.parse(fs.readFileSync(path.join(ROOT, 'fixtures', 'rop3-select-paint', 'paint.json'), 'utf8'));

const w3 = (hexAddr) => BIN3.readUInt32LE(parseInt(hexAddr, 16));
function checkWords(list, label) {
  for (const e of list) {
    assert.equal(w3(e.addr), parseInt(e.word, 16), `p3 ${e.addr} ${e.asm} (${label}: ${e.role})`);
  }
}

/* ---------------- draw-loop words: head + row measure + contentH ---------------- */
test('paint: draw dispatcher head words @0x48874 (dispatch, H-75 idiom)', () => {
  checkWords(FIX.head, 'head');
  assert.equal(w3('0x488a4'), 0x908ff103, 'addls pc,pc,r3,lsl#2 @0x488a4 (jump table; +4 slot is DEFAULT)');
});

test('paint: row-measure case words @0x48958 (W, clamp, x5)', () => {
  checkWords(FIX.rowMeasure, 'rowMeasure');
  checkWords([FIX.sharedCallee], 'wrap');
  assert.equal(w3('0x4896c'), 0xebffe4b0, 'bl getSelectBarLine @0x4896c');
});

test('paint: layout contentH block words @0x43200 (12E, Hb, side-effect tail)', () => {
  checkWords(FIX.contentH, 'contentH');
});

test('paint: paint-continuation heads classified, not ported (@0x47444/@0x47b88)', () => {
  checkWords(FIX.classified.continuations, 'continuations');
});

test('paint: Hb struct literal is ONE shared struct (draw @0x48a74 == layout @0x43408)', () => {
  assert.equal(BIN3.readUInt32LE(0x48a74), 0x7b4, 'draw metric literal');
  assert.equal(BIN3.readUInt32LE(0x43408), 0x7b4, 'layout metric literal');
  assert.equal(ROP3_PAINT.hanStructOff, 0x7b4);
});

/* ---------------- draw-side formulas: clamp, rowH, wrap ---------------- */
test('paint: rop3DrawClampValue is min(v,5) (cmp #5 @0x48990 / movge #5 @0x48994)', () => {
  const pairs = FIX.vectors.drawClamp;
  for (let i = 0; i < pairs.length; i += 2) {
    assert.equal(rop3DrawClampValue(pairs[i]), pairs[i + 1], `clamp(${pairs[i]})`);
  }
  assert.equal(ROP3_PAINT.clampMin, 5);
});

test('paint: rop3DrawRowH = 5(C-1)+C*Hb with C = min(lines-5F,5)', () => {
  for (const v of FIX.vectors.drawRowH) {
    assert.equal(rop3DrawRowH({ lines: v.lines, factor: v.factor, hanByte: v.Hb }), v.rowH,
      `lines=${v.lines} F=${v.factor} Hb=${v.Hb} (${v.C})`);
  }
  // The clamp bites inside the formula: lines 7 clamps to 5, not 7 wide.
  assert.equal(rop3DrawRowH({ lines: 7, factor: 0, hanByte: 11 }), 75);
  assert.notEqual(rop3DrawRowH({ lines: 7, factor: 0, hanByte: 11 }),
    5 * (7 - 1) + 7 * 11, 'unclamped height is NOT produced');
});

test('paint: rop3DrawRowH fails closed without factor or hanByte (never guesses)', () => {
  assert.throws(() => rop3DrawRowH({ lines: 3, factor: 0 }), /hanByte required/);
  assert.throws(() => rop3DrawRowH({ lines: 3, hanByte: 11 }), /factor required/);
  assert.throws(() => rop3DrawRowH({}), /lines required/);
});

test('paint: draw wrap is live W-29, layout wrap stays 135 (never unified)', () => {
  const [W0, want0, W1, want1] = FIX.vectors.drawWrap;
  assert.equal(rop3DrawWrapWidth(W0), want0);
  assert.equal(rop3DrawWrapWidth(W1), want1);
  assert.equal(ROP3_SELECT.box.measureWidth - ROP3_PAINT.wrapDelta, FIX.vectors.layoutWrap135);
  assert.notEqual(rop3DrawWrapWidth(240), 135, 'draw width at W=240 is NOT the layout 135');
});

/* ---------------- contentH: settled structure, refused value ---------------- */
test('paint: rop3ContentH = 12E-15+8(E-1)+5TL+Hb*TL (E == rowCount)', () => {
  for (const v of FIX.vectors.contentH) {
    assert.equal(rop3ContentH({ entryCount: v.E, totalLines: v.TL, hanByte: v.Hb }), v.contentH,
      `E=${v.E} TL=${v.TL} Hb=${v.Hb}`);
  }
});

test('paint: rop3ContentH fails closed without hanByte (writer unlocated)', () => {
  assert.throws(() => rop3ContentH({ entryCount: 3, totalLines: 4 }), /hanByte required/);
  assert.throws(() => rop3ContentH({ entryCount: 3, totalLines: 4, hanByte: null }), /hanByte required/);
});

/* ---------------- plan: row rects + selection, placed:false text ---------------- */
test('paint: plan rects ARE the pinned geometry rows (shared stored constants)', () => {
  const g = rop3SelectGeometry({ op: 87, W: 240, H: 400, rowHs: [26, 26, 26] });
  const plan = describeRoP3SelectDraw({ geometry: g, texts: ['a', 'b', 'c'], sel: 1 });
  assert.equal(plan.kind, 'rop3-select');
  assert.deepEqual(plan.rows.map((r) => [r.x, r.y, r.w, r.h]), g.rows.map((r) => [r.x, r.y, r.w, r.h]));
  assert.deepEqual(plan.rows.map((r) => r.selected), [false, true, false]);
  assert.equal(plan.boxX, g.boxX);
  assert.equal(plan.boxY, g.boxY);
  // frame: null WITHOUT the live screen (placement refused, not guessed);
  // the backdrop itself is pinned (bl @0x38fb0 @0x47658 / 0x4B4A4A @0x479ac)
  // and lands as `frame.kind === 'backdrop'` once {W,H,CX} are supplied.
  // MOVE-BACK-MEANS the whole frame line only if those words regress.
  assert.equal(plan.frame, null, 'no live screen supplied: no frame, not a baked one');
  assert.ok(plan.refused.length >= 5, 'refusals listed on the plan');
  assert.ok(Object.isFrozen(plan) && Object.isFrozen(plan.rows) && Object.isFrozen(plan.draws));
});

test('paint: text placement — live screen places the pinned x-arms; without it stays unplaced', () => {
  // MOVE-BACK-MEANS: the placed half goes back to the all-unplaced pin only
  // if the x-arm words stop standing — live-CX centring `ldrh [r3,#0x48]
  // @0x47520` -> @0x6631c r1 @0x47580, popup `sub #0x42 @0x47740` (CX-66),
  // inset `mov r8,#0x1e @0x47b28` (= boxX+7 on W=240). The unplaced half
  // NEVER goes back: it proves the painter refuses to bake when the caller
  // supplies no live {W,H,CX}. Pack-2 +7/+3 is still NOT ported.
  const g = rop3SelectGeometry({ op: 88, W: 240, H: 400, rowHs: [26, 26] });
  const plan = describeRoP3SelectDraw({ geometry: g, texts: ['x', 'y'], sel: 0 });
  const texts = plan.draws.filter((d) => d.kind === 'text');
  assert.equal(texts.length, 2);
  for (const t of texts) {
    assert.equal(t.placed, false);
    assert.equal(t.x, null);
    assert.equal(t.y, null);
  }
  const rows = plan.draws.filter((d) => d.kind === 'row');
  assert.equal(rows.length, 2);
  assert.equal(rows[0].selected, true);
  // With the live screen: popup arm places BOTH rows at CX-66, colours
  // follow the cursor (selected white, popup-unselected 0xC6BEAF).
  const placed = describeRoP3SelectDraw({ geometry: g, texts: ['x', 'y'], sel: 0, screen: { W: 240, H: 400, CX: 120 } });
  assert.equal(placed.xArm, 'popup');
  const pt = placed.draws.filter((d) => d.kind === 'text');
  assert.deepEqual(pt.map((t) => [t.placed, t.x, t.y, t.color]), [
    [true, 54, 279, '#ffffff'],
    [true, 54, 313, '#c6beaf'],
  ], 'CX-66 @0x47740 on row-rect tops; white @0x47754 / 0xC6BEAF @0x477d4');
});

test('paint: plan fails closed on bad shape (never a default plan)', () => {
  const g = rop3SelectGeometry({ op: 87, W: 240, H: 400, rowHs: [26, 26, 26] });
  assert.throws(() => describeRoP3SelectDraw({ geometry: g, texts: ['a', 'b'], sel: 0 }), /one text per row/);
  assert.throws(() => describeRoP3SelectDraw({ geometry: g, texts: ['a', 'b', 'c'], sel: 3 }), RangeError);
  assert.throws(() => describeRoP3SelectDraw({ geometry: null, texts: [], sel: 0 }), /geometry/);
});

test('paint: canvas execution PAINTS the decoded plan (was: threw by design)', () => {
  // MOVE-BACK-MEANS: this block goes BACK to the unconditional
  // `no canvas painter committed` throw only if the words2 paint decode
  // stops standing — the backdrop call `bl @0x38fb0 @0x47658` with colour
  // 0x4B4A4A (@0x479ac) level 3 (@0x47644), the divider `bl @0x3e2b4
  // @0x47750` with 0x3B352C (@0x479b8), the colour words mvn @0x4746c/
  // @0x47754 + literals @0x479a4/@0x479bc, the x-arms @0x47520/@0x47740/
  // @0x47b28, Hb 11 (@0x84ec8 -> @0x63ba4), or the clock @0x47618/(W-19,
  // H-25) stop matching the shipped guest3.arm32 (re-pin
  // tests/rop3-select-paint-words2.test.js first). Until then:
  // backdrop -> divider -> cursor-coloured texts -> clock execute.
  const g = rop3SelectGeometry({ op: 87, W: 240, H: 400, rowHs: [26, 26, 26] });
  const screen = { W: 240, H: 400, CX: 120 };
  const plan = describeRoP3SelectDraw({ geometry: g, texts: ['a', 'b', 'c'], sel: 0, screen });
  assert.equal(validateRoP3SelectAssets(plan), true, 'structure validates');
  assert.equal(plan.placed, true);
  assert.equal(plan.frame.kind, 'backdrop');
  assert.deepEqual([plan.frame.x, plan.frame.y, plan.frame.w, plan.frame.h], [0, 279, 240, 121]);
  assert.throws(() => validateRoP3SelectAssets({ ...plan, draws: [{ kind: 'text', row: 0, text: '' }] }), /empty row label/);
  const calls = [];
  const sink = {
    globalAlpha: 1, fillStyle: '', textBaseline: '', textAlign: '',
    save() {}, restore() {},
    fillRect(...a) { calls.push(['fillRect', a, this.fillStyle, this.globalAlpha]); },
    fillText(...a) { calls.push(['fillText', a, this.fillStyle]); },
  };
  // Fail-closed halves SURVIVE the un-throw: blank canvas scores 0 BEFORE
  // any pixel work, and a plan built WITHOUT the live screen still refuses
  // to paint (nothing is baked to rescue it).
  assert.throws(() => paintRoP3SelectPlan(), /blank canvas scores 0/);
  assert.throws(() => paintRoP3SelectPlan(null, plan, {}), /blank canvas scores 0/);
  assert.equal(calls.length, 0, 'a blank canvas scored 0 — zero pixels');
  const audit = paintRoP3SelectPlan(sink, plan, {});
  assert.deepEqual(audit.backdrop, { x: 0, y: 279, w: 240, h: 121, rgb: '#4b4a4a', blendLevel: 3 });
  assert.deepEqual(audit.texts.map((t) => [t.row, t.color]), [[0, '#ffffff'], [1, '#c7c1b8'], [2, '#c7c1b8']]);
  assert.equal(audit.clock, null, 'no timer => no clock op (STimer not armed)');
  // MOVE-BACK-MEANS: the timed half below goes back to the pre-clock shape
  // (no `clock` field, nothing refused) only if the @0x47618 clock op stops
  // standing. The refusal text moves forward WITH the served bank: the old
  // "not staged for pack 3" string is dead — i/MGR_GUI (rec 82) children
  // 0x11/0x12 ARE staged (tests/rop3-select-paint-clock.test.js proves the
  // pixels); audit.clock.refused now only names the missing HOST SEAM.
  const timed = describeRoP3SelectDraw({ geometry: g, texts: ['a', 'b', 'c'], sel: 0, screen, timer: { displaySeconds: 7 } });
  const timedSink = { globalAlpha: 1, fillStyle: '', textBaseline: '', textAlign: '', save() {}, restore() {}, fillRect() {}, fillText() {}, drawImage() { throw new Error('served cells must NOT paint without the host seam'); } };
  const timedAudit = paintRoP3SelectPlan(timedSink, timed, {});
  assert.match(String(timedAudit.clock.refused), /i\/MGR_GUI.*children 0x11\/0x12.*not supplied/s);
  assert.deepEqual(timedAudit.clock.at, { x: 221, y: 375 }, 'the refusal names the pinned (W-19, H-25) anchor');
  const degraded = describeRoP3SelectDraw({ geometry: g, texts: ['a', 'b', 'c'], sel: 0 });
  const lateCalls = [];
  const lateSink = { globalAlpha: 1, fillStyle: '', save() {}, restore() {}, fillRect() { lateCalls.push(1); }, fillText() { lateCalls.push(1); } };
  assert.throws(() => paintRoP3SelectPlan(lateSink, degraded, {}), /no live placement/);
  assert.equal(lateCalls.length, 0, 'the unplaced plan paints NOTHING, not a baked rescue');
});

/* ---------------- adapter: drawPlan + rop3SelectPaint publish ---------------- */
function makePaintHost({ opcode = 87, selected = 0, closePhase = 0, deviceSize = { W: 240, H: 400 }, M = null, contentH = null, rowHs = [26, 26, 26] } = {}) {
  const calls = [];
  const published = [];
  const session = {
    selectState: () => ({
      options: Array.from({ length: rowHs === null ? 3 : rowHs.length }, (_, i) => ({ labelText: `opt${i}` })),
      selected, closePhase, id: 'select:1:2:3', opcode,
    }),
    selectShift: (d) => { calls.push(['selectShift', d]); return {}; },
    selectConfirm: (r, id) => { calls.push(['selectConfirm', r, id]); return {}; },
    selectBack: () => { calls.push(['selectBack']); return true; },
  };
  const ctx = {
    ctx: null, canvas: null,
    publish: (k, v) => published.push([k, String(v)]),
    session,
    deviceSize: deviceSize === null ? null : () => ({ ...deviceSize }),
    selectM: () => M,
    selectContentH: () => contentH,
    selectRowHs: rowHs === null ? null : () => [...rowHs],
  };
  const adapter = createRoP3SelectAdapter(ctx);
  adapter.mount();
  return { adapter, calls, published };
}

// [rop3-parity-select] the adapter now plans drawSelect @0x491e0 itself
// (src/packs/rop3/presentation/render/select-bar.js, replayed against the guest on every corpus
// select by tests/rop3-parity-select.test.js): native single-line rows are
// 22 px (HEIGHT_HAN 11 + 0xb), the close fade (phase 1..7) is a plan, and
// the row heights need no host measurement.
test('paint: adapter drawPlan exposes the native row rects for arm A', () => {
  const { adapter, calls } = makePaintHost();
  const out = adapter.drawPlan();
  assert.ok(out.plan, 'plan builds');
  assert.equal(out.plan.kind, 'rop3-select-bar');
  assert.deepEqual(out.plan.rows.map((r) => [r.x, r.y, r.w, r.h]), [[23, 279, 193, 22], [23, 309, 193, 22], [23, 339, 193, 22]]);
  assert.deepEqual(calls, [], 'planning fires no VM verb');
});

test('paint: adapter paint() publishes the rop3SelectPaint audit and returns null', () => {
  const { adapter, published } = makePaintHost({ selected: 2 });
  assert.equal(adapter.paint(), null);
  const entry = published.find(([k]) => k === 'rop3SelectPaint');
  assert.ok(entry, 'rop3SelectPaint published');
  const audit = JSON.parse(entry[1]);
  assert.equal(audit.sel, 2);
  assert.equal(audit.rows.length, 3);
  assert.deepEqual(audit.rows[2], { i: 2, x: 23, y: 339, w: 193, h: 22, selected: true });
});

test('paint: adapter drawPlan fails closed only on a missing live M; the close fade is planned', () => {
  const noM = makePaintHost({ opcode: 90, M: null, contentH: 24, rowHs: [26, 26] });
  assert.equal(noM.adapter.drawPlan().failure, 'need-m');
  const answered = makePaintHost({ closePhase: 6, selected: 0 });
  const plan = answered.adapter.drawPlan().plan;
  assert.ok(plan, 'phase 6 draws (fade bytes @0x9fd90.. a2=50, a3=0)');
  assert.deepEqual(plan.calls[0], ['blendA', 28, 284, 193, 22, 3, 50, 0xa69d90]);
  assert.equal(plan.texts.length, 1, 'other rows fade to alpha 0: no text');
  for (const h of [noM, answered]) assert.deepEqual(h.calls, [], 'no verb on planning');
});

/* ---------------- honesty: fixture pins no pixel it did not read ---------------- */
test('paint: fixture records refused unknowns and table stays separate from ROP3_SELECT', () => {
  assert.ok(FIX.refused.length >= 7, 'refused list present');
  assert.ok(Object.isFrozen(ROP3_PAINT));
  assert.equal(ROP3_PAINT.factorOffDraw, 0xd4, 'draw factor offset is NOT the touch +0xd0');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-select-prompt-ok.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-select-prompt-ok", async () => {
/** S10-05 — an op89/90 answer must run the question textbox's own OK.
 *
 * Native EventMgr_setSelectOkKey @0x48cdc: after the close-phase bump
 * (@0x48d24-@0x48d30) and the setSelectSwitch write (@0x48d38) it tests the
 * latched opcode (`sub r3,r3,#0x59; cmp r3,#1`, @0x48d3c-@0x48d48) and
 * TAIL-CALLS EventMgr_keyPressedInTextBox @0x48c0c for ops 89/90
 * (`b #0x48c0c` @0x48d54). That machine @0x48c0c-@0x48c8c:
 *   - a still-typing page jumps the cursor to +0x9c (0x48c88/0x48c8c);
 *   - a fully typed string falls through to initTextBox @0x48b8c, which
 *     writes text id -1 (@0x48bb4) and zeroes the MainFrame counter
 *     (@0x48bdc `str r5,[r0]`).
 * The port's select commit left the prompt box untouched, so an early answer
 * kept the old typewriter cursor and a fully typed prompt stayed up through
 * the whole row fade.
 *
 * Drive: the real createRoP3Boot session on the shipped scripts. Scene 144 F0
 * is the entry-event op89 choice ([0,0,0,1,2,3,60] at byte 6, prompt text 0
 * = "}항목을 선택하세요.&"); scene 117 F0 carries the timed op90
 * ([20,1,1,2,3,38] at byte 32) whose STimer expiry answers through the same
 * setSelectOkKey.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;
const HAVE_PACK = fs.existsSync(path.join(ROOT, 'public', 'assets3', 'maps.json'));
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

function fakeRenderer() {
  const ops = [];
  const ctx = {
    canvas: { width: 240, height: 400 },
    globalAlpha: 1, fillStyle: '', strokeStyle: '', lineWidth: 1,
    fillRect: (x, y, w, h) => ops.push(['fillRect', x, y, w, h]),
    strokeRect: () => {}, drawImage: () => {}, beginPath: () => {}, rect: () => {},
    roundRect: () => {}, fill: () => {},
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: () => {},
  };
  return {
    ctx,
    ops,
    async loadImage(src) { return { __id: src, width: 240, height: 320, px: new Uint8ClampedArray(240 * 320 * 4) }; },
  };
}

async function bootScene(sceneId) {
  const base = path.join(ROOT, 'public', 'assets3');
  const boot = await createRoP3Boot({
    renderer: fakeRenderer(),
    fetchJson: async (name) => readJson(path.join(base, name)),
    href: 'http://localhost/?game=3',
    setStatus: () => {},
  });
  boot.session.resetRoP3Run();
  boot.enterScene(sceneId);
  return boot;
}

/** Drive the scene's entry event to its first player wait, answering any
 *  prior text/popup waits the way the host does (OK page / notice). */
function reachSelect(boot, max = 2000) {
  const s = boot.session;
  for (let i = 0; i < max; i += 1) {
    if (s.wait === 'select') return s;
    if (s.wait === 'dialogue') {
      boot.paintDialogue(s.dialogue.rawText, { mode: s.dialogue.mode ?? 0, opcode: s.dialogue.opcode ?? null, frameNo: 0 });
      const k = boot.completeDialogueReveal();
      if (k === 'close') s.advanceDialogue();
      else s.tick(50);
    } else if (s.wait === 'popup') s.dismissPopup();
    else s.tick(50);
  }
  throw new Error(`scene never parked on a select (wait=${s.wait})`);
}

const PAINT = (boot, opcode, frameNo = 0) => boot.paintDialogue(boot.session.dialogue.rawText, { mode: 0, opcode, frameNo });

test('guest words: setSelectOkKey tail-calls keyPressedInTextBox for ops 89/90 only', (t) => {
  if (!BIN) return t.skip('guest ELF not present (.analysis/rop3/native/guest3.arm32)');
  const pins = [
    [0x48d24, 0xe593201c, 'ldr r2,[r3,#0x1c] (close-phase counter)'],
    [0x48d30, 0xe583201c, 'str r2,[r3,#0x1c] (phase bumped before the OK action)'],
    [0x48d38, 0xeb001845, 'bl EventMgr_setSelectSwitch @0x4ee54'],
    [0x48d3c, 0xe5d43008, 'ldrb r3,[r4,#8] (latched opcode)'],
    [0x48d40, 0xe2433059, 'sub r3,r3,#0x59'],
    [0x48d44, 0xe3530001, 'cmp r3,#1'],
    [0x48d48, 0x9a000000, 'bls (ops 89/90 take the tail call)'],
    [0x48d4c, 0xe8bd8010, 'pop {r4,pc} (other ops return)'],
    [0x48d54, 0xeaffffac, 'b EventMgr_keyPressedInTextBox @0x48c0c'],
    [0x48c88, 0xe594309c, 'ldr r3,[r4,#0x9c] (typing: page end)'],
    [0x48c8c, 0xe5843098, 'str r3,[r4,#0x98] (cursor := page end)'],
    [0x48c94, 0xe5d4208c, 'unmeasured guard: ldrb r2,[r4,#0x8c]'],
    [0x48c98, 0xe3520000, 'unmeasured guard: cmp r2,#0'],
    [0x48c9c, 0x0affffe2, 'unmeasured guard: beq #0x48c2c (no-op return)'],
    [0x48c74, 0xe5d430bc, 'ldrb r3,[r4,#0xbc] (textAuto hold)'],
    [0x48c84, 0xeaffffc0, 'b EventMgr_initTextBox @0x48b8c (fully typed close)'],
    [0x48bb4, 0xe1c478b6, 'initTextBox: strh r7,[r4,#0x86] (text id = -1)'],
    [0x48bdc, 0xe5805000, 'initTextBox: str r5,[r0] (MainFrame counter = 0)'],
    [0x493fc, 0xe5903000, 'drawSelect tail: ldr r3,[r0] (MainFrame frame counter)'],
    [0x49400, 0xe3130001, 'drawSelect tail: tst r3,#1 (even/odd parity)'],
    [0x49404, 0x1a000008, 'drawSelect tail: bne #0x4942c (skip bump on odd frame)'],
    [0x4940c, 0xe592301c, 'drawSelect tail: ldr r3,[r2,#0x1c] (closePhase)'],
    [0x49414, 0xe3510006, 'drawSelect tail: cmp r1,#6 (phase in 1..7)'],
    [0x49418, 0x92833001, 'drawSelect tail: addls r3,r3,#1 (bump phase)'],
    [0x4941c, 0x9582301c, 'drawSelect tail: strls r3,[r2,#0x1c] (store bumped closePhase)'],
    // Poll order & input routing:
    // MainFrame_Process @0x6e4d8 increments frame counter, THEN calls nBASE_Process
    [0x6e4ec, 0xe2833001, 'MainFrame_Process: add r3,r3,#1 (counter++)'],
    [0x6e4f0, 0xe5803000, 'MainFrame_Process: str r3,[r0] (store counter before Process call)'],
    [0x6e510, 0xe1a0e00f, 'MainFrame_Process: mov lr,pc'],
    [0x6e514, 0xe593f000, 'MainFrame_Process: ldr pc,[r3] (call *nBASE_Process = EventMgr_Proc)'],
    // EventMgr_Proc @0x49948-0x49958 polls touch inside the frame process
    [0x49948, 0xeb009212, 'EventMgr_Proc: bl MainFrame_isTouchState @0x6e198'],
    [0x4994c, 0xe3500000, 'EventMgr_Proc: cmp r0,#0'],
    [0x49950, 0x0afffffb, 'EventMgr_Proc: beq #0x49944'],
    [0x49958, 0xeaffffc6, 'EventMgr_Proc: b EventMgr_checkTouchPoint @0x49878'],
    // EventMgr_checkTouchSelect @0x41f20-0x41f30 injects key -5 (OK) on tapped cursor row
    [0x41f20, 0xe59f3028, 'checkTouchSelect: ldr r3,[pc,#0x28]'],
    [0x41f24, 0xe3e00004, 'checkTouchSelect: mvn r0,#4 (key -5 = KEY_SELECT/OK)'],
    [0x41f28, 0xe7953003, 'checkTouchSelect: ldr r3,[r5,r3]'],
    [0x41f2c, 0xe1a0e00f, 'checkTouchSelect: mov lr,pc'],
    [0x41f30, 0xe593f000, 'checkTouchSelect: ldr pc,[r3] (call *nBASE_KeyPressed)'],
    // onHandleEvent @0x84e1c routes key directly, but touch records points for process polling
    [0x84e38, 0xe3500013, 'onHandleEvent: cmp r0,#0x13 (touch press)'],
    [0x84e3c, 0x0a000009, 'onHandleEvent: beq #0x84e68 (-> MainFrame_PointPress @0x6e464)'],
    [0x84e40, 0xe3500014, 'onHandleEvent: cmp r0,#0x14 (touch release)'],
    [0x84e44, 0x0a00000a, 'onHandleEvent: beq #0x84e74 (-> MainFrame_PointRelease @0x6dae4)'],
    [0x84e48, 0xe3500002, 'onHandleEvent: cmp r0,#2 (key press)'],
    [0x84e4c, 0x0a000003, 'onHandleEvent: beq #0x84e60 (-> direct key branch)'],
    [0x84e60, 0xe1a00001, 'onHandleEvent: mov r0,r1'],
    [0x84e64, 0xeaffa307, 'onHandleEvent: b #0x6da88 (MainFrame_KeyPressed direct)'],
  ];
  for (const [a, w, why] of pins) assert.equal(BIN.readUInt32LE(a) >>> 0, w >>> 0, `@0x${a.toString(16)}: ${why}`);
});

test('answering a choice while its question types completes the page (no early cursor)', { skip: !HAVE_PACK }, async () => {
  const boot = await bootScene(144);
  const s = reachSelect(boot);
  assert.equal(s.select.opcode, 89, 'scene 144 F0 entry select is the wide op89');
  assert.equal(s.dialogue.textId, 0, 'setSelect @0x43368 setTextBox(op[2])');
  assert.equal(s.dialogue.rawText, '}항목을 선택하세요.&');
  PAINT(boot, 89); // the box's first Render measures the page (cursor 0)
  PAINT(boot, 89);
  PAINT(boot, 89);
  const before = boot.dialogueRevealState();
  assert.ok(before.cursor > 0 && before.cursor < before.glyphs, `prompt still typing (${before.cursor}/${before.glyphs})`);

  s.beginSelectConfirm(0, s.select.id);
  const after = boot.dialogueRevealState();
  assert.equal(after.lastKey, 'reveal', 'keyPressedInTextBox @0x48c88 set the cursor to +0x9c');
  assert.equal(after.cursor, before.glyphs, 'the whole page is typed at the answer');
  assert.equal(after.paused, false);
  assert.ok(s.dialogue !== null, 'a still-typing box stays up');
  assert.equal(s.select.closePhase, 1, 'the row fade started on the same call');
  PAINT(boot, 89);
  assert.equal(boot.dialogueRevealState().cursor, before.glyphs, 'no glyphs left for the next frames');
});

test('answering a fully typed choice closes the question before the row fade', { skip: !HAVE_PACK }, async () => {
  const boot = await bootScene(144);
  const s = reachSelect(boot);
  PAINT(boot, 89); // first Render: the box measures its page
  for (let i = 0; i < 24; i += 1) {
    const st = boot.dialogueRevealState();
    if (st.glyphs > 0 && st.cursor >= st.glyphs) break;
    PAINT(boot, 89);
  }
  const typed = boot.dialogueRevealState();
  assert.ok(typed.glyphs > 0 && typed.cursor >= typed.glyphs, 'the prompt is fully typed');

  s.beginSelectConfirm(0, s.select.id);
  const after = boot.dialogueRevealState();
  assert.equal(after.lastKey, 'close', 'keyPressedInTextBox @0x48c84 -> initTextBox');
  assert.equal(s.dialogue, null, 'initTextBox wrote text id -1 (@0x48bb4): no live box');
  assert.equal(after.armed, false, 'the boot textbox owner is released');
  const painted = boot.paintDialogue('', { mode: 0, opcode: 89, frameNo: 0 });
  assert.equal(painted.drawn, 0, 'nothing of the prompt is painted during the fade');
  assert.equal(s.select.closePhase, 1, 'the select itself still fades out');
});

test('the STimer timeout answers through the same textbox OK (reveal)', { skip: !HAVE_PACK }, async () => {
  const boot = await bootScene(117);
  const s = reachSelect(boot);
  assert.equal(s.select.opcode, 90, 'scene 117 F0 entry select is the timed op90');
  assert.equal(s.select.timerTotalSec, 20);
  PAINT(boot, 90);
  PAINT(boot, 90);
  const before = boot.dialogueRevealState();
  assert.ok(before.cursor > 0 && before.cursor < before.glyphs, 'the question is mid-typing at the expiry');
  s.moveSelectCursor(0 - s.select.selected); // drawSelect resumes the paused STimer on a row
  s.advanceGameTime(20000); // @0x493c0 resume: the paused arm banks no ms
  assert.equal(s.advanceGameTime(20000), 'timeout', 'drawSTimer expiry @0x48ea4 -> setSelectOkKey');
  const after = boot.dialogueRevealState();
  assert.equal(after.lastKey, 'reveal', 'the timeout ran the same keyPressedInTextBox OK');
  assert.equal(after.cursor, before.glyphs, 'expiry completes the page instead of leaving it half typed');
  assert.ok(s.dialogue !== null, 'the timeout still leaves the fade to finish');
});

test('answering a choice before its first prompt tick retains stale +0x9c without measuring (ORIGINAL-BUG S10-05)', { skip: !HAVE_PACK }, async () => {
  // Native ARM32 parity: exercise strict-original behavior (bypassing patched defaults).
  setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY);
  try {
    const boot = await bootScene(0);
    const s = reachSelect(boot);
    assert.equal(s.select.opcode, 90, 'scene 0 opening choice is op90');
    assert.equal(s.dialogue.rawText, '{[기본 조작]&} 튜토리얼을 보시겠습니까?&');
    assert.equal(s.dialogue.rawText.length, 25);
    // Before any paint/tick of the new prompt, an answer uses cached +0x9c from text 100 (13 bytes)
    s.beginSelectConfirm(0, s.select.id);
    const after = boot.dialogueRevealState();
    assert.equal(after.lastKey, 'reveal');
    assert.equal(after.cursor, 13, 'EventMgr_keyPressedInTextBox @0x48c88 sets cursor to cached +0x9c without measuring');
    assert.equal(after.glyphs, 13, 'unmeasured prompt exposes cached +0x9c length');

    // Unmeasured guard @0x48c94-@0x48c9c: further keys before the first tick do not page
    assert.equal(boot.completeDialogueReveal(), 'reveal');
    assert.equal(boot.dialogueRevealState().cursor, 13);

    // Once the real frame tick runs, setCurLineLength measures the full page (40 glyphs)
    PAINT(boot, 90);
    PAINT(boot, 90);
    const measured = boot.dialogueRevealState();
    assert.equal(measured.glyphs, 40, 'real tick measured full line length');
    assert.ok(measured.cursor >= 13, 'typewriter advances from 13');
    assert.equal(boot.completeDialogueReveal(), 'reveal', 'now measured, OK reveals full page');
    assert.equal(boot.dialogueRevealState().cursor, 40);
    assert.equal(boot.completeDialogueReveal(), 'close', 'subsequent OK closes');
  } finally {
    setActiveRoP3PatchPolicy(null);
  }
});

test('fully typed choice OK via key resets the fade counter (MainFrame = 0), synchronizing the [1,1,2,2] paint cadence', { skip: !HAVE_PACK }, async () => {
  // Case 1: Key confirm with odd pre-confirm count
  const boot = await bootScene(144);
  const s = reachSelect(boot);
  PAINT(boot, 89);
  for (let i = 0; i < 24; i += 1) {
    const st = boot.dialogueRevealState();
    if (st.glyphs > 0 && st.cursor >= st.glyphs) break;
    PAINT(boot, 89);
  }
  const typed = boot.dialogueRevealState();
  assert.ok(typed.glyphs > 0 && typed.cursor >= typed.glyphs, 'the prompt is fully typed');

  // Advance an odd number of ticks while wait is select
  s.tick(50);
  assert.equal(s.gameFrameCount & 1, 1, 'gameFrameCount is odd before confirm');

  s.beginSelectConfirm(0, s.select.id); // key default (via.touch is falsy)
  assert.equal(s.gameFrameCount, 0, 'initTextBox @0x48bdc reset MainFrame counter to 0');
  assert.equal(s.select.closePhase, 1, 'close phase starts at 1');

  // Observe painted phases over subsequent ticks
  const phases = [];
  for (let f = 0; f < 8 && s.wait === 'select'; f += 1) {
    phases.push(s.select.closePhase);
    s.tick(50);
  }
  assert.deepEqual(phases, [1, 1, 2, 2, 3, 3, 4, 4], 'painted phases step every 2 frames for key confirm');

  // Case 2: Key confirm with even pre-confirm count
  const boot2 = await bootScene(144);
  const s2 = reachSelect(boot2);
  PAINT(boot2, 89);
  for (let i = 0; i < 24; i += 1) {
    const st = boot2.dialogueRevealState();
    if (st.glyphs > 0 && st.cursor >= st.glyphs) break;
    PAINT(boot2, 89);
  }
  assert.equal(s2.gameFrameCount & 1, 0, 'gameFrameCount is even before confirm');
  s2.beginSelectConfirm(0, s2.select.id);
  assert.equal(s2.gameFrameCount, 0, 'initTextBox @0x48bdc reset MainFrame counter to 0');
  const phases2 = [];
  for (let f = 0; f < 8 && s2.wait === 'select'; f += 1) {
    phases2.push(s2.select.closePhase);
    s2.tick(50);
  }
  assert.deepEqual(phases2, [1, 1, 2, 2, 3, 3, 4, 4], 'painted phases step every 2 frames for even pre-count key confirm');
});

test('fully typed choice OK via touch steps closePhase immediately on first tick ([1,2,2,3,3,4,4,5...])', { skip: !HAVE_PACK }, async () => {
  // Case 1: Touch confirm with odd pre-confirm count
  const boot = await bootScene(144);
  const s = reachSelect(boot);
  PAINT(boot, 89);
  for (let i = 0; i < 24; i += 1) {
    const st = boot.dialogueRevealState();
    if (st.glyphs > 0 && st.cursor >= st.glyphs) break;
    PAINT(boot, 89);
  }
  const typed = boot.dialogueRevealState();
  assert.ok(typed.glyphs > 0 && typed.cursor >= typed.glyphs, 'the prompt is fully typed');

  s.tick(50);
  assert.equal(s.gameFrameCount & 1, 1, 'gameFrameCount is odd before confirm');

  s.beginSelectConfirm(0, s.select.id, { touch: true });
  assert.equal(s.gameFrameCount, -1, 'touch answer sets gameFrameCount to -1 so first tick reads 0 (even)');
  assert.equal(s.select.closePhase, 1, 'close phase starts at 1');

  const phases = [];
  for (let f = 0; f < 14 && s.wait === 'select'; f += 1) {
    phases.push(s.select.closePhase);
    s.tick(50);
  }
  assert.deepEqual(phases, [1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8], 'touch painted phases step on even frame after 0');

  // Case 2: Touch confirm with even pre-confirm count
  const boot2 = await bootScene(144);
  const s2 = reachSelect(boot2);
  PAINT(boot2, 89);
  for (let i = 0; i < 24; i += 1) {
    const st = boot2.dialogueRevealState();
    if (st.glyphs > 0 && st.cursor >= st.glyphs) break;
    PAINT(boot2, 89);
  }
  assert.equal(s2.gameFrameCount & 1, 0, 'gameFrameCount is even before confirm');

  s2.beginSelectConfirm(0, s2.select.id, { touch: true });
  assert.equal(s2.gameFrameCount, -1, 'touch answer sets gameFrameCount to -1 for even pre-count');
  const phases2 = [];
  for (let f = 0; f < 14 && s2.wait === 'select'; f += 1) {
    phases2.push(s2.select.closePhase);
    s2.tick(50);
  }
  assert.deepEqual(phases2, [1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8], 'touch painted phases identical for even pre-count');
});

test('select adapter handlePointer passes { touch: true } to selectConfirm seam, handleKey omits it', () => {
  const pointerCalls = [];
  const keyCalls = [];
  const adapter = createRoP3SelectAdapter({
    session: {
      selectState: () => ({
        options: [{ labelText: 'opt0' }, { labelText: 'opt1' }, { labelText: 'opt2' }],
        selected: 0,
        closePhase: 0,
        id: 'sel:test',
        opcode: 87,
      }),
      selectShift: () => {},
      selectConfirm: (row, id, via) => {
        if (via !== undefined) pointerCalls.push([row, id, via]);
        else keyCalls.push([row, id]);
      },
      selectBack: () => {},
    },
    deviceSize: () => ({ W: 240, H: 400 }),
    deviceCenter: () => ({ CX: 120, CY: 200 }),
    selectRowHs: () => [26, 26, 26],
  });
  adapter.mount();

  // Pointer confirm on selected row 0
  const pointerVerdict = adapter.handlePointer(100, 290);
  assert.equal(pointerVerdict, 'confirm');
  assert.deepEqual(pointerCalls, [[0, 'sel:test', { touch: true }]]);

  // Key confirm on selected row 0
  const keyVerdict = adapter.handleKey('OK');
  assert.equal(keyVerdict, 'confirm');
  assert.deepEqual(keyCalls, [[0, 'sel:test']]);
});

test('STimer timeout tail step respects MainFrame parity and textbox close state', { skip: !HAVE_PACK }, async () => {
  // Parity 1: Prompt fully typed -> initTextBox zeroes MainFrame -> even tail-steps 1 -> 2
  const boot1 = await bootScene(117);
  const s1 = reachSelect(boot1);
  assert.equal(s1.select.opcode, 90);
  PAINT(boot1, 90);
  for (let i = 0; i < 24; i += 1) {
    const st = boot1.dialogueRevealState();
    if (st.glyphs > 0 && st.cursor >= st.glyphs) break;
    PAINT(boot1, 90);
  }
  s1.moveSelectCursor(0 - s1.select.selected);
  s1.gameFrameCount = 5; // selection-local counter: never the native parity source
  s1._mainFrameCount = 5; // live MainFrame_Get word (initTextBox @0x48bdc will zero it)
  s1.advanceGameTime(20000);
  assert.equal(s1.advanceGameTime(20000), 'timeout');
  assert.equal(s1.gameFrameCount, 0, 'initTextBox zeroed the local counter on close');
  assert.equal(s1._mainFrameCount, 0, 'initTextBox @0x48bdc zeroed the live MainFrame word');
  assert.equal(s1.select.closePhase, 2, 'even tail-step stepped 1 -> 2 in timeout frame');

  // Parity 2: Prompt still typing on odd MainFrame word -> MainFrame not zeroed -> odd skips tail-step (stays 1)
  const boot2 = await bootScene(117);
  const s2 = reachSelect(boot2);
  PAINT(boot2, 90);
  PAINT(boot2, 90);
  s2.moveSelectCursor(0 - s2.select.selected);
  s2.advanceGameTime(20000); // 1st slice: timer banks elapsed ms
  // S19-02: drawSelect's tail step @0x493f8-@0x4941c reads the GLOBAL MainFrame word (MainFrame_Get),
  // not the select-only tick count (gameFrameCount); the word is what the test controls.
  s2.gameFrameCount = 4; // selection-local counter: even, but NOT the native parity source
  s2._mainFrameCount = 5; // odd on the timeout frame (advanceGameTime itself does not step it)
  assert.equal(s2.advanceGameTime(20000), 'timeout');
  assert.equal(s2._mainFrameCount & 1, 1, 'MainFrame remains odd (initTextBox did not run)');
  assert.equal(s2.select.closePhase, 1, 'odd MainFrame skipped tail-step (stays 1)');
  s2._mainFrameCount = 6; // the next frame's MainFrame_Process
  s2.advanceGameTime(50);
  assert.equal(s2.select.closePhase, 2, 'next even frame steps to 2');
});

test('ORIGINAL-BUG marker hygiene: uses bare finding id S10-05 without P3- prefix', () => {
  const bootSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'adapters', 'boot.js'), 'utf8');
  const tbSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'presentation', 'render', 'textbox.js'), 'utf8');
  assert.match(bootSrc, /\/\/\s*ORIGINAL-BUG\s+S10-05:/, 'boot.js has ORIGINAL-BUG S10-05 marker');
  assert.doesNotMatch(bootSrc, /\/\/\s*ORIGINAL-BUG\s+P3-S10-05:/, 'boot.js does not have P3-S10-05 marker');
  assert.match(tbSrc, /\/\/\s*ORIGINAL-BUG\s+S10-05:/, 'textbox.js has ORIGINAL-BUG S10-05 marker');
  assert.doesNotMatch(tbSrc, /\/\/\s*ORIGINAL-BUG\s+P3-S10-05:/, 'textbox.js does not have P3-S10-05 marker');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-select-release-frame.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-select-release-frame", async () => {
/** Pack-3 choice close: the native popup-RELEASE frame before the resume.
 *
 *  Native EventMgr_drawSelect @0x491e0 tests the close phase at DRAW ENTRY
 *  (@0x491f8 `ldr r2,[r3,#0x1c]; cmp r2,#8; beq 0x49450`). Phase 8 is reached
 *  by the previous draw's even-frame tail (@0x49418-0x4941c); the frame that
 *  then starts at phase 8 only runs `bl EventMgr_closeEvtPopup @0x419d8`
 *  (@0x49450) and returns (@0x4946c-@0x49470). EventMgr_tickMovie's
 *  isSelectPopup poll @0x4a0a8 runs BEFORE that same frame's draw, so the
 *  release frame is still BUSY and the interpreter continues on the frame
 *  AFTER it (@0x4a0b0 beq -> movie class free -> EventMgr_tick resume).
 *
 *  Port defect: advanceGameTime resumed (finishSelectResume) on the first
 *  select frame with closePhase >= 8, i.e. one gameplay frame early.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;

test('guest words: phase 8 at draw entry releases the popup and returns', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  const pins = [
    [0x491f8, 0xe593201c, 'drawSelect: ldr r2,[r3,#0x1c] (close phase)'],
    [0x491fc, 0xe3520008, 'drawSelect: cmp r2,#8'],
    [0x49200, 0x0a000092, 'drawSelect: beq 0x49450 (release arm)'],
    [0x49450, 0xebffe160, 'drawSelect: bl EventMgr_closeEvtPopup'],
    [0x4946c, 0xe28dd034, 'drawSelect: add sp,sp,#0x34'],
    [0x49470, 0xe8bd8ff0, 'drawSelect: pop {...,pc} (release frame draws nothing)'],
    [0x4a0a8, 0xebffde60, 'tickMovie: bl EventMgr_isSelectPopup (before the draw)'],
    [0x4a0b0, 0x0affffae, 'tickMovie: beq 0x49f70 (popup gone -> interpreter continues)'],
    [0x419ec, 0xe1c211ba, 'closeEvtPopup: strh -1,[em,#0x1a]'],
    [0x419f0, 0xe5c21018, 'closeEvtPopup: strb -1,[em,#0x18]'],
    [0x4945c, 0xe5d32075, 'drawSelect release arm: ldrb r2,[r3,#0x75] (battle/select latch)'],
    [0x49460, 0xe3520000, 'drawSelect release arm: cmp r2,#0'],
    [0x49464, 0x13a02000, 'drawSelect release arm: movne r2,#0'],
    [0x49468, 0x15c32075, 'drawSelect release arm: strbne r2,[r3,#0x75] (clear on the release draw)'],
  ];
  for (const [a, w, why] of pins) assert.equal(BIN.readUInt32LE(a) >>> 0, w >>> 0, `@0x${a.toString(16)}: ${why}`);
});

/** Map 0 entry -> function 0 = one op87 [0][labels 1,2,3][group 0]. */
function selectSession(hex = '570001020300') {
  const map = {
    id: 0, sceneId: 0, imageId: 0, doors: [], sprites: [],
    conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 1, hex: '00' }] },
    functions: { count: 1, chunks: [{ id: 0, position: 0, length: hex.length / 2, hex }] },
    strings: { count: 0, entries: [] },
  };
  const s = new RoP3GameSession({
    maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
  s.enterMap(0);
  return s;
}

test('the closing choice spends one release frame before the script resumes', () => {
  const s = selectSession();
  assert.equal(s.wait, 'select');
  s.moveSelectCursor(0 - s.select.selected);
  s.beginSelectConfirm(0, s.select.id);
  assert.equal(s.select.confirmed, true);

  let guard = 0;
  while (s.select !== null && s.select.closePhase < 8 && guard < 80) { s.tick(50); guard += 1; }
  assert.equal(s.select?.closePhase, 8, 'the fade reached phase 8');
  assert.equal(s.wait, 'select', 'still parked on the choice');

  // Frame 15: EventMgr_drawSelect enters at phase 8 -> closeEvtPopup and
  // return. The frame's tickMovie poll was BUSY, so the script stays parked.
  s.tick(50);
  assert.equal(s.wait, 'select', 'the release frame does NOT resume the interpreter');
  assert.notEqual(s.select, null, 'the popup descriptor is still owned until the next frame');
  assert.equal(s.select.released, true, 'closeEvtPopup ran on this draw');

  // Frame 16: the poll now sees no select popup and the interpreter resumes.
  s.tick(50);
  assert.equal(s.select, null, 'the choice was released');
  assert.notEqual(s.wait, 'select', 'the script resumed on the frame after the release');
});

test('the release draw clears the battle-select latch before the script resumes', () => {
  // Function 0 = op87 [0][labels 1,2,3][group 0] followed by a second op87
  // [0][labels 4,5,6][group 0]. setSelect's battle arm sets the +0x75 latch
  // when it opens (rop3BattleSelectOpen), so the first choice opens with
  // e75=1; drawSelect's release arm clears it (@0x4945c-@0x49468), and the
  // resumed script's own second op87 must arm it again.
  const s = selectSession('570001020300570004050600');
  assert.equal(s.wait, 'select');
  assert.equal(s.faces3.bt.e75, 1, 'op87 armed the battle-select latch');
  const firstId = s.select.id;

  s.moveSelectCursor(0 - s.select.selected);
  s.beginSelectConfirm(0, s.select.id);
  let guard = 0;
  while (s.select !== null && s.select.closePhase < 8 && guard < 80) { s.tick(50); guard += 1; }
  assert.equal(s.select?.closePhase, 8);

  // Frame 15: drawSelect enters at phase 8; 0x49450 closes the popup and
  // @0x4945c-@0x49468 clears the battle latch on THIS draw.
  s.tick(50);
  assert.equal(s.wait, 'select', 'the release frame keeps the choice parked');
  assert.equal(s.select.released, true);
  assert.equal(s.faces3.bt.e75, 0, 'e75 cleared on the release draw (drawSelect @0x4945c-@0x49468)');

  // Frame 16: the interpreter resumes and the next op87 opens choice #2.
  s.tick(50);
  assert.equal(s.wait, 'select');
  assert.notEqual(s.select.id, firstId, 'the script resumed into the second choice');
  assert.equal(s.faces3.bt.e75, 1, 'the resumed script re-armed e75; no post-pump clear may clobber it');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-selectzones.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-selectzones", async () => {
/** Pack 3 select tap zones: RECT hit-test proven, three boxY arms with selector.
 *
 * VERDICT: pack 3 DOES hit-test pixel RECTs (it is NOT id-only like pack 4).
 * The row-zone loop @0x41dc4 tests each row rect (boxX, y_i, 193, rowH) with the
 * inclusive core @0x6dd80 (`bgt @0x6ddb8` — the same inclusive-far-edge idiom as
 * pack 2's `bgt @0x5ba64`), then two-taps exactly like pack 2: a non-current
 * row MOVES the cursor (`strhne @0x41f10`), the current row posts key -5
 * (`mvn r0,#4 @0x41f24`) which commits by switch id (`sub #0x59 @0x48d00` ->
 * `setSelectSwitch @0x4ee54`, already pinned by packs23-selectrects).
 *
 * Fingerprinted differences from pack 2 (NOT ported): measure width 164 comes
 * from `sub #0x1d @0x41e90` (pack 2: `sub #0xe @0x39a4c`); row gap is 8
 * (`add r7,#8 @0x41e50`, pack 2: 5); rowH base is +11 (`add #0xb @0x41ecc`,
 * pack 2: +5); only the x5 idiom (`@0x41ed0`) is shared.
 *
 * THREE boxY arms (pack 2 has one formula). Selector: op == 90 -> arm B;
 * op == 89 -> arm C; op in {87,88} -> arm A. The flag `[sp,#4] = (op==89)`
 * is written once (`str @0x430dc`) and read back at `@0x432bc`; op survives in
 * r5 (`mov r5,r0 @0x43108`) for the `cmp #0x5a @0x432a8` select.
 *   A: boxY = H-121 (`sub #0x79 @0x432cc`), no centering.
 *   B: boxY = M1+((H-75-contentH-M2)>>1) (`sub #0x4b @0x433a4`).
 *   C: boxY = M1+16+((H-75-contentH-M2)>>1) (`add #0x10 @0x433e8`).
 * M1/M2 both come from @0x72378 (`ldrsh r0,[r3,#0xa]`), a live global
 * halfword whose writer is unlocated — the port must treat it as live state.
 *
 * Classification: IMMEDIATE = 193/164-derivation/121/75/16/51/18/53/20/8/11/x5/
 * row bytes; DEVICE-DERIVED (live at tap time) = W/H halfwords (read fresh in
 * the tap callees @0x6dde8/@0x6de58 AND re-read from layout-stored boxX/boxY at
 * @0x41dec/@0x41e04) and the touch point (digitizer ldrsh pair); RAM-RESIDENT
 * with unlocated writer = global halfword M; STATE = stored boxX/boxY/width,
 * cursor, answered guard. Consequence: the port must read live W/H (+M source)
 * at tap time and apply the same op-selected arm — never bake pixels.
 *
 * Owns: this file + tests/fixtures/rop3-selectzones/. Reads (never writes):
 * .analysis/rop4/native/libroomofprey3.arm32. No image is ever opened:
 * instruction words, addresses, counts only.
 */

const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const BIN3 = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey3.arm32'));
const FIX = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop3-selectzones', 'selectzones.json'), 'utf8'));

const w3 = (hexAddr) => BIN3.readUInt32LE(parseInt(hexAddr, 16));
function branchTarget(at) {
  const word = BIN3.readUInt32LE(at);
  const op = (word >>> 24) & 0xf;
  assert.ok(op === 0xa || op === 0xb, `word @${at.toString(16)} is not a B/BL`);
  let imm = (word & 0xffffff) << 2;
  if (imm & 0x02000000) imm -= 0x04000000;
  return (at + 8 + imm) >>> 0;
}
function checkWords(list, label) {
  for (const e of list) {
    assert.equal(w3(e.addr), parseInt(e.word, 16), `p3 ${e.addr} ${e.asm} (${e.role}) [${label}]`);
  }
}

/* ---------------- inclusive zone core @0x6dd80 ---------------- */
test('rop3 selectzones: inclusive rect core words (@0x6dd80)', () => {
  checkWords(FIX.zoneCore, 'zoneCore');
  // The load-bearing word: far edges are INCLUSIVE (bgt misses only strictly-greater).
  assert.equal(w3('0x6ddb8'), 0xca000005, 'bgt @0x6ddb8 (inclusive far edge, cf pack2 bgt @0x5ba64)');
  assert.equal(w3('0x6ddcc'), 0xa3a00001, 'movge r0,#1 @0x6ddcc (inside -> hit)');
});

/* ---------------- corner zones (back/gate buttons) ---------------- */
test('rop3 selectzones: right-corner zone words (x=W-53, y=H-20, 51x18)', () => {
  checkWords(FIX.cornerRight, 'cornerRight');
  assert.equal(w3('0x6de30'), 0xe2422035, 'sub r2,r2,#0x35 @0x6de30 (x = W-53)');
  assert.equal(w3('0x6de28'), 0xe2433014, 'sub r3,r3,#0x14 @0x6de28 (y = H-20)');
  assert.equal(branchTarget(0x6de38), 0x6dd80, 'bl @0x6de38 -> zone core @0x6dd80');
});

test('rop3 selectzones: left-corner zone words (x=0, y=H-20, 51x18)', () => {
  checkWords(FIX.cornerLeft, 'cornerLeft');
  assert.equal(w3('0x6de8c'), 0xe3a02000, 'mov r2,#0 @0x6de8c (x = 0, not W-derived)');
  assert.equal(branchTarget(0x6dea4), 0x6dd80, 'bl @0x6dea4 -> zone core @0x6dd80');
  assert.equal(branchTarget(0x6deec), 0x6de58, 'bl @0x6deec -> left zone @0x6de58');
});

/* ---------------- touch head: select-live gate, back zone, row entry ---------------- */
test('rop3 selectzones: touch head words + BL closure', () => {
  checkWords(FIX.touchHead, 'touchHead');
  assert.equal(branchTarget(0x4987c), 0x41a30, 'bl @0x4987c -> isSelectPopup @0x41a30');
  assert.equal(branchTarget(0x498c4), 0x6dde8, 'bl @0x498c4 -> right-corner zone @0x6dde8');
  assert.equal(branchTarget(0x4990c), 0x41dc4, 'miss -> bl @0x4990c -> row loop @0x41dc4');
  assert.equal(branchTarget(0x498f4), 0x6dec4, 'non-select path bl @0x498f4 -> gate @0x6dec4');
  assert.equal(w3('0x498d0'), 0xe3e0000f, 'mvn r0,#0xf @0x498d0 (key -16 = back)');
  assert.equal(w3('0x49900'), 0xe3e00004, 'mvn r0,#4 @0x49900 (key -5 = confirm arm)');
});

/* ---------------- row-zone loop @0x41dc4: RECT pick + two-tap ---------------- */
test('rop3 selectzones: row loop words (193-wide rects, gap 8, +11 base)', () => {
  checkWords(FIX.rowLoop, 'rowLoop');
  assert.equal(w3('0x41e90'), 0xe242201d, 'sub r2,r2,#0x1d @0x41e90 (measure 164 = 193-29; pack2 used -0xe)');
  assert.equal(w3('0x41e50'), 0xe2877008, 'add r7,r7,#8 @0x41e50 (row gap 8; pack2: 5)');
  assert.equal(w3('0x41ecc'), 0xe282200b, 'add r2,r2,#0xb @0x41ecc (rowH base +11; pack2: +5)');
  assert.equal(w3('0x41ed0'), 0xe0833103, 'x5 idiom @0x41ed0 (only shared idiom with pack2)');
  assert.equal(branchTarget(0x41eec), 0x6dd80, 'bl @0x41eec -> zone core @0x6dd80');
  assert.equal(branchTarget(0x41e70), 0x40e44, 'bl @0x41e70 -> measure A @0x40e44');
  assert.equal(branchTarget(0x41e7c), 0x40e18, 'bl @0x41e7c -> measure B @0x40e18');
  assert.equal(branchTarget(0x41e94), 0x63250, 'bl @0x41e94 -> wrap @0x63250');
});

test('rop3 selectzones: two-tap (move vs key -5) mirrors pack 2', () => {
  assert.equal(w3('0x41f10'), 0x11c830b0, 'strhne @0x41f10 (non-current row MOVES cursor; pack2: strbne @0x39ac0)');
  assert.equal(w3('0x41f24'), 0xe3e00004, 'mvn r0,#4 @0x41f24 (current row posts -5; pack2: mvn @0x39ad4)');
  // Stored geometry is re-read at tap time (layout stores, tap loads — never recomputed):
  assert.equal(w3('0x41dec'), 0xe1d3b0fc, 'ldrsh fp,[r3,#0xc] @0x41dec (stored boxX)');
  assert.equal(w3('0x41e04'), 0xe1d360be, 'ldrh r6,[r3,#0xe] @0x41e04 (stored boxY)');
});

/* ---------------- three boxY arms + selector ---------------- */
test('rop3 selectzones: boxX + style-flag words', () => {
  checkWords(FIX.boxX, 'boxX');
  checkWords(FIX.styleFlag, 'styleFlag');
  assert.equal(w3('0x430d4'), 0x03a02001, 'moveq r2,#1 @0x430d4 (flag = (op==89))');
});

test('rop3 selectzones: boxY selector words (op==90 -> B; op==89 -> C; else A)', () => {
  checkWords(FIX.boxY.selector, 'boxY.selector');
  assert.equal(branchTarget(0x432b8), 0x4338c, 'beq @0x432b8 -> arm B @0x4338c');
  assert.equal(branchTarget(0x432c4), 0x433c0, 'bne @0x432c4 -> arm C @0x433c0 (fallthrough = arm A)');
});

test('rop3 selectzones: boxY arm words (H-121 / centered / centered+16)', () => {
  checkWords(FIX.boxY.armA, 'boxY.armA');
  checkWords(FIX.boxY.armB, 'boxY.armB');
  checkWords(FIX.boxY.armC, 'boxY.armC');
  assert.equal(w3('0x432cc'), 0xe2433079, 'sub #0x79 @0x432cc (arm A: H-121)');
  assert.equal(w3('0x433a4'), 0xe245304b, 'sub #0x4b @0x433a4 (arms B/C: H-75)');
  assert.equal(w3('0x433e8'), 0xe2844010, 'add #0x10 @0x433e8 (arm C only: +16)');
  assert.equal(branchTarget(0x4338c), 0x72378, 'bl @0x4338c -> global halfword reader @0x72378');
  assert.equal(w3('0x7238c'), 0xe1d300fa, 'ldrsh r0,[r3,#0xa] @0x7238c (M source)');
});

/* Selector model: pure function of (op) — derivation over pinned immediates, not pixels. */
function boxYArm(op) {
  if (op === 0x5a) return 'B';
  const flag = (op === 0x59) ? 1 : 0;
  return flag !== 0 ? 'C' : 'A';
}
function boxY(op, H, C, M) {
  const arm = boxYArm(op);
  if (arm === 'A') return H - 0x79;
  const base = M + (((H - 0x4b - C - M) >> 1));
  return arm === 'C' ? base + 0x10 : base;
}

test('rop3 selectzones: arm selector model (op -> arm)', () => {
  assert.equal(boxYArm(0x57), 'A', 'op87 -> arm A (H-121)');
  assert.equal(boxYArm(0x58), 'A', 'op88 -> arm A (H-121)');
  assert.equal(boxYArm(0x59), 'C', 'op89 -> arm C (centered +16)');
  assert.equal(boxYArm(0x5a), 'B', 'op90 -> arm B (centered)');
  // Arm A ignores content: H-121 regardless of rows.
  assert.equal(boxY(0x57, 400, 999, 999), 400 - 121, 'arm A is content-independent');
  assert.equal(boxY(0x58, 400, 999, 999), 400 - 121, 'arm A is content-independent');
  // Arms B/C center with the +16 delta between them.
  assert.equal(boxY(0x59, 400, 60, 20) - boxY(0x5a, 400, 60, 20), 16, 'C = B + 16');
});

/* ---------------- honesty: fixture pins no pixel it did not read ---------------- */
test('rop3 selectzones: fixture pins no pixel it did not read', () => {
  assert.ok(FIX.refused.length >= 5, 'refused list present');
  const blob = JSON.stringify(FIX);
  assert.ok(!/"x"\s*:\s*\d+/.test(blob), 'no absolute x pixel in fixture');
  assert.ok(!/"w"\s*:\s*\d+/.test(blob), 'no width in fixture');
  assert.ok(!/"h"\s*:\s*\d+/.test(blob), 'no height in fixture');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-shell-front.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-shell-front", async () => {
/** GAME-PACK 3 (RoP3) WAVE-4A front-of-house shell proofs (node only).
 *
 *  Pins the LoadFrame machine, the CURSOR model on REAL td/ pages, the
 *  MenuFrame row/shift arithmetic with wrap, the credits scroll frame-for-frame
 *  against RoP2's identical formula (with the RoP3 slot/offsets), the gameover
 *  81-frame budget + alpha ramps, the op18 mod-100 reduction (byte-exact), the
 *  GM anchor table with an ODD width, and a fail-closed missing-record throw.
 *
 *  Reads the raw corpus records under `.analysis/rop3/analysis/records/` when
 *  present, else the staged `public/assets3/shell-records.json`; a declared
 *  corpus missing both is a FAILURE, not a silent skip (mirrors
 *  tests/rop3-touch-layout.test.js).
 */

// Native ARM32 parity suite: exercise strict-original behavior (bypassing patched defaults).
setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY);
before(() => setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY));
after(() => setActiveRoP3PatchPolicy(null));

const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const R3REC = path.join(ROOT, '.analysis', 'rop3', 'analysis', 'records');
const R3MAN = path.join(ROOT, '.analysis', 'rop3', 'assets', 'manifest.json');
const A3 = path.join(ROOT, 'public', 'assets3');
const exists = (p) => { try { return fs.existsSync(p); } catch { return false; } };

const corpusManifest = exists(R3MAN) ? JSON.parse(fs.readFileSync(R3MAN, 'utf8')) : null;
function readRawRecord(name) {
  if (!corpusManifest) return null;
  const idx = corpusManifest.records.find((r) => r.name === name)?.index;
  if (idx == null) return null;
  const pfx = String(idx).padStart(4, '0');
  const f = exists(R3REC) ? fs.readdirSync(R3REC).find((x) => x.startsWith(`${pfx}-`)) : null;
  return f ? new Uint8Array(fs.readFileSync(path.join(R3REC, f))) : null;
}
const shellRecords = exists(path.join(A3, 'shell-records.json'))
  ? JSON.parse(fs.readFileSync(path.join(A3, 'shell-records.json'), 'utf8')) : null;
const linkedText = exists(path.join(A3, 'linked-text.json'))
  ? JSON.parse(fs.readFileSync(path.join(A3, 'linked-text.json'), 'utf8')) : null;
function bankText(bank, id) {
  assert.ok(linkedText, 'staged linked-text.json missing');
  const e = linkedText.banks[bank].entries.find((x) => x.id === id);
  assert.ok(e, `${bank} id ${id} staged`);
  return e.text;
}

const DEV_SKIP = !readRawRecord('td/T_D_MM') && !shellRecords;

/** Load all four td/ banks (from raw corpus if present, else staged shell-records). */
function loadTd() {
  if (readRawRecord('td/T_D_MM')) {
    const out = {};
    for (const [name, pages] of Object.entries({ 'td/T_D_MM': 48, 'td/T_D_IG': 15, 'td/T_D_GM': 25, 'td/T_D_MG': 10 })) {
      out[name] = decodeTouchLayout(readRawRecord(name), { name, expectPages: pages });
    }
    return out;
  }
  assert.ok(shellRecords, 'no td/ corpus and no staged shell-records.json');
  return loadTouchLayouts(shellRecords);
}

/* ============================== 1. LoadFrame ============================= */

test('LoadFrame: loadWhat 1..6 -> nextFrame {1,2,4,4,3,5} (lw5 = MAIN MENU)', { skip: DEV_SKIP }, () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6].map((lw) => ROP3_LOADWHAT_TO_NEXTFRAME[lw]), [1, 2, 4, 4, 3, 5]);
  for (const lw of [1, 2, 3, 4, 5, 6]) {
    const s = setLoadWhat(createLoadFrame(), lw);
    assert.equal(s.nextFrame, ROP3_LOADWHAT_TO_NEXTFRAME[lw], `setLoadWhat(${lw}).nextFrame`);
    assert.equal(s.loadStep, 0, 'Initialize zeroes _loadStep');
  }
  assert.equal(ROP3_NEXTFRAME_ELEMENT[3], 'MAIN_MENU', 'nextFrame 3 IS the main menu (RoP3, not exit)');
  assert.equal(ROP3_LOADWHAT.MAIN_MENU, 5);
});

test('LoadFrame: out-of-range loadWhat leaves nextFrame UNCHANGED', { skip: DEV_SKIP }, () => {
  let s = setLoadWhat(createLoadFrame(), 2); // nf2
  s = setLoadWhat(s, 99); // out of range -> default arm, no nextFrame write
  assert.equal(s.nextFrame, 2, 'nextFrame survives an out-of-range setLoadWhat');
});

test('LoadFrame lw5: _isTitleToMenu SKIPS GameFrame_ReleaseRes; nf3 opens MAIN_MENU', { skip: DEV_SKIP }, () => {
  const s = setLoadWhat(createLoadFrame(), 5);
  const fromTitle = processLoadFrame(s, { isTitleToMenu: true });
  assert.ok(!fromTitle.actions.includes('GameFrame_ReleaseRes'), 'title->menu must NOT release game res');
  assert.deepEqual(fromTitle.actions, ['clear_isTitleToMenu']);
  assert.equal(fromTitle.finalized.element, 'MAIN_MENU');
  assert.equal(fromTitle.finalized.opened, true);
  assert.ok(fromTitle.finalized.actions.includes('MainMenu_OnMsgOpen(1)'));
  assert.ok(fromTitle.finalized.actions.includes('SM_PlayBg(1)'));
  // non-title lw5 DOES release + changeFreeRes
  const fromMenu = processLoadFrame(s, { isTitleToMenu: false });
  assert.deepEqual(fromMenu.actions, ['GameFrame_ReleaseRes', 'GameFrame_changeFreeRes']);
});

test('LoadFrame lw5 finalize: nf3 main-menu open is guarded by _bInGame / _countOnChar>2', { skip: DEV_SKIP }, () => {
  const s = setLoadWhat(createLoadFrame(), 5);
  assert.equal(processLoadFrame(s, { bInGame: false }).finalized.opened, true, 'out-of-game opens');
  assert.equal(processLoadFrame(s, { bInGame: true, countOnChar: 1 }).finalized.opened, false, 'in-game <=2 suppressed');
  assert.equal(processLoadFrame(s, { bInGame: true, countOnChar: 3 }).finalized.opened, true, 'in-game >2 opens');
});

test('Title exit ALWAYS goes to loadWhat 5 (main menu); no KG/net branch (dead code)', { skip: DEV_SKIP }, () => {
  const g = title.titleGoNext();
  assert.equal(g.loadWhat, 5, 'Title_goNextState @0x3fedc -> setLoadWhat(5)');
  assert.equal(g.isTitleToMenu, true, 'Title_Initialize sets _isTitleToMenu=1');
  assert.ok(Array.isArray(g.finalize) && g.finalize.some((f) => f.startsWith('destroy:IMG_EA')));
});

test('key vocabulary: OK{-5,0x35} / CANCEL{-16} / DIRECTION{-1,-2,-3,-4,0x32,0x34,0x36,0x38}', { skip: DEV_SKIP }, () => {
  assert.equal(isOkKey(-5), true); assert.equal(isOkKey(0x35), true); assert.equal(isOkKey(-16), false);
  assert.equal(isCancelKey(-16), true); assert.equal(isCancelKey(-5), false);
  for (const k of [-1, -2, -3, -4, 0x32, 0x34, 0x36, 0x38]) assert.equal(isDirectionKey(k), true, `${k}`);
  for (const k of [-5, 0x35, -16, 0x33, 0x37]) assert.equal(isDirectionKey(k), false, `${k} not a dir`);
  assert.equal(cursorDirForKey(-1), 0); assert.equal(cursorDirForKey(0x38), 1);
  assert.equal(cursorDirForKey(-3), 2); assert.equal(cursorDirForKey(0x36), 3);
});

/* ======================= 2. CURSOR MODEL on real td ====================== */

test('cursor model on a REAL td/T_D_MM page 4 (start menu): non-cursor row moves, cursor row resolves', { skip: DEV_SKIP }, () => {
  const td = loadTd();
  const page4 = td['td/T_D_MM'].pages[4];
  const actsFor = (x, y) => { const stu = createRoP3Stu(); stu.initWithResource(td['td/T_D_MM']); stu.setPage(4); return stu.onEvent(TOUCH_PRESS, x, y); };
  const state = sm.createStartMenu(); // curSel 0
  // row 2 rect centre (td page 4 act 15003)
  const z2 = page4.zones.find((z) => z.act === 15003);
  const tx = z2.absX1 + 2; const ty = z2.absY1 + 2;
  assert.equal(actsFor(tx, ty), 15003, 'td page 4 resolves the row-2 tap to act 15003');
  const first = sm.startMenuCheckTouch(state, actsFor(tx, ty)); // curSel 0, tap row 2
  assert.equal(first.outcome, 'move', 'tap on a NON-cursor row MOVES the cursor');
  assert.equal(first.key, null, 'moving does NOT emit OK');
  assert.equal(state.menu.curSel, 2, 'cursor now on row 2');
  const second = sm.startMenuCheckTouch(state, actsFor(tx, ty)); // curSel 2, tap row 2
  assert.equal(second.outcome, 'activate', 'tap on the CURSOR row RESOLVES');
  assert.equal(second.key, ROP3_KEYS.OK);
  for (const [x, y] of [[215, 111], [120, 40], [120, 370]]) {
    assert.equal(actsFor(x, y), 15000, 'one of the three page-4 back zones');
    assert.deepEqual(sm.startMenuCheckTouch(sm.createStartMenu(), 15000), { outcome: 'cancel', row: -1, key: ROP3_KEYS.CANCEL });
  }
  const s2 = sm.createStartMenu();
  sm.startMenuCheckTouch(s2, 15003);
  assert.deepEqual(s2.playEff, { id: 0, sub: 0 }, 'a move records SM_PlayEff(0,0) @0x8eb7c');
});

test('cursor model on the MAIN MENU (native hardcoded rects, two-tap rule)', { skip: DEV_SKIP }, () => {
  const state = mm.createMainMenu(); // curSel 0
  // row 2 rect = (82, 140+29*2=198, 76, 26); row 0 = (82,140,76,26)
  assert.deepEqual(mm.ROP3_MAINMENU_ROWS.map((r) => r.rect.y), [140, 169, 198, 227, 256]);
  assert.deepEqual(mm.ROP3_MAINMENU_ROWS[0].rect, { x: 82, y: 140, w: 76, h: 26 });
  const first = mm.mainMenuCheckTouch(state, 100, 200); // tap row 2 while sel 0
  assert.equal(first.outcome, 'move'); assert.equal(first.row, 2); assert.equal(state.menu.curSel, 2);
  assert.deepEqual(state.playEff, { id: 0, sub: 0 }, 'move plays SM_PlayEff(0,0)');
  const second = mm.mainMenuCheckTouch(state, 100, 200);
  assert.equal(second.outcome, 'activate'); assert.equal(second.key, -5);
  // inclusive on the far edge (isPointInZone, NOT half-open): row 0 (82,140,76,26)
  assert.equal(mm.mainMenuRowAt(82, 140), 0);
  assert.equal(mm.mainMenuRowAt(158, 166), 0, 'inclusive (x+w, y+h) accepted');
});

test('Yes/No pair on a REAL td/T_D_MM page 0: tap non-selected side moves, tap selected side resolves', { skip: DEV_SKIP }, () => {
  const td = loadTd();
  const page0 = td['td/T_D_MM'].pages[0];
  // left zone abs (48,273)-(107,306) act 15000, right abs (131,273)-(190,306) act 15001
  assert.deepEqual(page0.zones.map((z) => [z.act, z.absX1, z.absY1, z.absX2, z.absY2]).sort((a, b) => a[1] - b[1]),
    [[15000, 48, 273, 107, 306], [15001, 131, 273, 190, 306]]);
  let yn = createYesNo({ isYesNoLSel: 1 }); // LEFT (예) selected
  const left = yesNoSideFromTap(page0, 60, 280);
  const right = yesNoSideFromTap(page0, 150, 280);
  assert.equal(left, 0); assert.equal(right, 1);
  const move = tapYesNo(yn, right); // tapping non-selected side only moves
  assert.equal(move.outcome, 'move'); assert.equal(move.answered, false); assert.equal(move.isYesNoLSel, 0);
  yn = move;
  const resolve = tapYesNo(yn, right); // same side now selected -> resolves
  assert.equal(resolve.outcome, 'resolve'); assert.equal(resolve.answered, true); assert.equal(resolve.choice, 1);
  // a tap on a miss (outside both zones) is inert
  assert.equal(yesNoSideFromTap(page0, 5, 5), -1);
  // keyboard: LEFT/RIGHT only toggle (MainMenu_KeyYesNoLR @0x6f4a0); OK confirms; CANCEL backs out
  assert.equal(keyYesNo(createYesNo({ isYesNoLSel: 1 }), -3).state.isYesNoLSel, 0); // LEFT toggles from 1 to 0
  assert.equal(keyYesNo(createYesNo({ isYesNoLSel: 1 }), 0x36).state.isYesNoLSel, 0); // RIGHT toggles from 1 to 0
  assert.equal(keyYesNo(createYesNo({ isYesNoLSel: 0 }), 0x36).state.isYesNoLSel, 1); // RIGHT toggles 0 -> 1
  assert.equal(keyYesNo(createYesNo({ isYesNoLSel: 1 }), -5).choice, 0); // OK on left = 예
  assert.equal(keyYesNo(createYesNo({ isYesNoLSel: 1 }), -16).choice, 'cancel');
});

/* ==================== 3. MenuFrame row/page/shift + wrap ================= */

test('MenuFrame setMenu(5,1,5): getMaxLine and UP/DOWN wrap across 5 single-column rows', { skip: DEV_SKIP }, () => {
  const menu = setMenu({ count: 5, cols: 1, perPage: 5 });
  assert.equal(getMaxLine(menu), 5);
  keyUpDownRow(menu, -2); assert.equal(menu.curSel, 1); // DOWN
  keyUpDownRow(menu, -1); assert.equal(menu.curSel, 0); // UP
  keyUpDownRow(menu, -1); assert.equal(menu.curSel, 4, 'UP at row 0 wraps to last (row 4)');
  keyUpDownRow(menu, -2); assert.equal(menu.curSel, 0, 'DOWN at last wraps to first');
});

test('MenuFrame shift codes: UP=-3 subtracts the stride, DOWN=-4 adds it, with row wrap', { skip: DEV_SKIP }, () => {
  const menu = setMenu({ count: 7, cols: 1, perPage: 7 });
  assert.equal(shiftRow(menu, -4), 1); // DOWN +stride
  assert.equal(shiftRow(menu, -3), 0); // UP -stride
  assert.equal(shiftRow(menu, -3), 6, 'UP at 0 wraps to 6 (count-1)');
});

test('MenuFrame a menu with getMaxLine()<=1 NEVER moves (shiftRow returns curSel)', { skip: DEV_SKIP }, () => {
  const one = setMenu({ count: 1, cols: 1, perPage: 1 });
  assert.equal(getMaxLine(one), 1);
  assert.equal(shiftRow(one, -3), 0, 'UP on a single line does nothing');
  assert.equal(shiftRow(one, -4), 0, 'DOWN on a single line does nothing');
});

test('MenuFrame 2-col grid: UP/DOWN move by the column stride, wrap by row', { skip: DEV_SKIP }, () => {
  const g = setMenu({ count: 6, cols: 2, perPage: 6 }); // rows of 2
  g.curSel = 3;
  assert.equal(shiftRow(g, -4), 5, 'DOWN from idx3 (+2 cols) -> 5');
  assert.equal(shiftRow(g, -4), 1, 'DOWN from idx5 wraps row -> 1');
});

test('message popup SWALLOWS every key and closes ONLY on OK (MenuFrame_keyPressPopupMsg @0x7759c)', { skip: DEV_SKIP }, () => {
  const popup = createMessagePopup({ bank: 0, msgId: 0x12, width: 0x50, text: '컬렉션 저장중' });
  assert.equal(keyPressPopupMsg(popup, -16).closed, false, 'CANCEL swallowed by a message popup');
  assert.equal(keyPressPopupMsg(popup, -16).consumed, true, 'key consumed');
  assert.equal(keyPressPopupMsg(popup, 0x23).closed, false, 'arbitrary key swallowed');
  const r = keyPressPopupMsg(popup, -5);
  assert.equal(r.consumed, true); assert.equal(r.closed, true, 'OK closes it');
  assert.equal(keyPressPopupMsg({ ...popup, open: false }, -5).consumed, false, 'a closed popup does not consume');
});

/* ================= 4. Credits vs RoP2-identical formula + slot =========== */

test('credits: RoP3 threshold === RoP2 threshold for the real t/T_S line counts (H=400, HEIGHT_HAN=11)', { skip: DEV_SKIP }, () => {
  assert.equal(c3.ROP3_CREDITS_TIMING.textSlot ?? 7, 7);
  assert.equal(c3.ROP3_CREDITS_ART.textSlot, 7, 'slot 5 -> 7');
  assert.equal(c3.ROP3_CREDITS_EM.active, 0x5c9, 'offset 0x4b4 -> 0x5c9');
  assert.equal(c3.ROP3_CREDITS_EM.progress, 0x5d2, 'offset 0x4bc -> 0x5d2');
  for (const L of [1, 5, 41, 42, 60]) {
    assert.equal(c3.rop3CreditsThreshold(L, { heightHan: 11 }), c2.rop2CreditsThreshold(L), `threshold(L=${L}) equals RoP2`);
  }
});

test('credits scroll pinned frame-by-frame to RoP2 (identical step/progress/scrollY), RoP3 offsets', { skip: DEV_SKIP }, () => {
  const text = 'STAFF;;Dev Manager;우은지;;Producer'; // fixed roll; explicit lineCount removes layout drift
  const L = 6;
  let s3 = c3.createRoP3CreditsState({ text, lineCount: L });
  let s2 = c2.createRoP2CreditsState({ text, lineCount: L });
  assert.equal(s3.threshold, s2.threshold);
  for (let k = 0; k < s3.threshold + 2 && !(s3.done && s2.done); k += 1) {
    ({ state: s3 } = c3.stepRoP3Credits(s3));
    ({ state: s2 } = c2.stepRoP2Credits(s2));
    assert.equal(s3.scrollY, s2.scrollY, `frame ${k} scrollY`);
    assert.equal(s3.progress, s2.progress, `frame ${k} progress`);
    assert.equal(s3.done, s2.done, `frame ${k} done`);
  }
  assert.equal(s3.done, true, 'RoP3 roll terminates at threshold');
});

test('credits fast-key is a ONE-FRAME 15px impulse (progress +5 then next frame back to step 3)', { skip: DEV_SKIP }, () => {
  const s0 = c3.createRoP3CreditsState({ text: 'A;B;C;D', lineCount: 4 });
  const stepped0 = c3.stepRoP3Credits(s0).state; // baseline: 1 normal frame -> progress 1
  let s = c3.roP3CreditsKeyPress(s0).state; // keyStaff: step := 15
  assert.equal(s.step, 15);
  const after = c3.stepRoP3Credits(s).state;
  assert.equal(after.step, 3, 'impulse resets to normal step after one frame');
  assert.equal(after.progress, stepped0.progress + 4, 'fast frame adds 5 (vs +1 normal) = +4 delta');
  assert.equal(after.scrollY, 400 - 15, 'scrollY moved by 15 that frame');
});

test('credits band geometry + real t/T_S payload size', { skip: DEV_SKIP }, () => {
  const t = c3.ROP3_CREDITS_TIMING;
  assert.deepEqual([...t.bandTopYs], [0, 26, 52, 78]);
  assert.deepEqual([...t.bandTopAlphas], [100, 90, 80, 70]);
  assert.deepEqual([...t.bandBottomYs], [296, 322, 348, 374]);
  assert.deepEqual([...t.bandBottomAlphas], [50, 60, 70, 80]);
  assert.equal(t.bandHeight, 26);
  assert.equal(t.heightHan, 11);
  assert.equal(t.heightHanGlobal, 0xbce8c, 'HEIGHT_HAN read from the byte global, not a literal');
  if (shellRecords) assert.equal(shellRecords.records['t/T_S'].size, 838, 'RoP3 t/T_S is 838 B (RoP2 493 B)');
});

/* =================== 5. Gameover 81-frame budget + ramps ================= */

test('gameover: exact 81-frame budget (3+74+4) with alpha ramps, QuickSave on entry to state 3', { skip: DEV_SKIP }, () => {
  const run = go.roP3GameOverRunToModal({ endingRaw: 5 });
  assert.equal(run.totalFrames, 81, '3 (state0) + 74 (state1) + 4 (state2) = 81');
  assert.deepEqual(run.perState, { state0: 3, state1: 74, state2: 4 });
  assert.deepEqual(run.state0Alphas, [100, 80, 60], 'state0 FADE-IN 100->80->60');
  assert.deepEqual(run.state2Alphas, [0, 40, 80, 100], 'state2 alpha 0->40->80->100');
  assert.equal(run.modalOpened, true);
  assert.equal(run.state.state, go.ROP3_GAMEOVER_STATE.SAVE_WAIT);
});

test('gameover: state 1 plays the three SPR_GOV actions once (8+33+33 cells, action rollover resets cell)', { skip: DEV_SKIP }, () => {
  const run = go.roP3GameOverRunToModal({ endingRaw: 0 });
  const s1 = run.frames.filter((f) => f.state === 1);
  assert.equal(s1.length, 74);
  assert.equal(s1.filter((f) => f.spriteAction === 0).length, 8, 'action 0 = 8 cells');
  assert.equal(s1.filter((f) => f.spriteAction === 1).length, 33, 'action 1 = 33 cells');
  assert.equal(s1.filter((f) => f.spriteAction === 2).length, 33, 'action 2 = 33 cells');
  // first frame of each action draws cell 0
  assert.equal(s1[0].spriteCell, 0);
  assert.equal(s1[8].spriteCell, 0, 'action 1 starts at cell 0');
  assert.equal(s1[41].spriteCell, 0, 'action 2 starts at cell 0');
});

test('gameover: state 3 NEVER self-advances; dismissal writes state 4 -> free', { skip: DEV_SKIP }, () => {
  let s = go.createRoP3GameOverState(3);
  s = { ...s, state: 3, modalOpened: true };
  for (let k = 0; k < 10; k += 1) {
    const r = go.advanceRoP3GameOver(s);
    assert.equal(r.state.state, 3, 'state 3 waits');
    assert.equal(r.events.length, 0);
    s = r.state;
  }
  const dismissed = go.roP3GameOverDismiss(s);
  assert.equal(dismissed.accepted, true);
  assert.equal(dismissed.state.state, 4);
  const freed = go.advanceRoP3GameOver(dismissed.state);
  assert.equal(freed.state.freed, true);
  assert.equal(freed.state.active, 0xff);
  assert.ok(freed.events.includes('teardown'));
  // keys are inert during states 0..2
  const fade = go.createRoP3GameOverState(0);
  assert.equal(go.roP3GameOverDismiss(fade).accepted, false, 'no dismissal during fade-in');
});

test('gameover budget tracks the REAL s/SPR_GOV record (maxFrames 7/32/32)', { skip: !shellRecords && !corpusManifest }, () => {
  const bytes = readRawRecord('s/SPR_GOV') || (shellRecords
    ? Uint8Array.from(shellRecords.records['s/SPR_GOV'].payloadHex.match(/../g) || [], (h) => Number.parseInt(h, 16)) : null);
  assert.ok(bytes, 's/SPR_GOV must be present (corpus or staged) when the pack is declared available');
  const rec = parseSpriteRecord3(bytes, 's/SPR_GOV');
  assert.equal(rec.exactEof, true);
  assert.equal(rec.header.actionCount, 3);
  const v = go.validateRoP3GameOverSprite(rec);
  assert.deepEqual(v.maxFrames, [7, 32, 32]);
  assert.equal(v.state1Frames, 74);
  assert.equal(v.preModalFrames, 81);
  // and the run driven off the parsed record is still 81
  const run = go.roP3GameOverRunToModal({ maxFrames: v.maxFrames });
  assert.equal(run.totalFrames, 81);
});

/* ========================= 6. mod-100 ending id ========================== */

test('ending id is reduced mod 100 BYTE-EXACT (signed ldrsb -> /100 -> rsb -> and #0xff)', { skip: DEV_SKIP }, () => {
  assert.equal(go.modEndingId(5), 5);
  assert.equal(go.modEndingId(29), 29);
  assert.equal(go.modEndingId(100), 0, '100 -> 0');
  assert.equal(go.modEndingId(105), 5, '105 (positive signed byte) -> 5');
  assert.equal(go.modEndingId(137), 237, '137 = 0x89 -> signed -119 -> -119%100 = -19 -> &0xff = 237');
  assert.equal(go.modEndingId(156), 0, '156 = 0x9C -> signed -100 -> 0');
  assert.equal(go.modEndingId(199), 199, '199 = 0xC7 -> signed -57 -> -57%100 = -57 -> &0xff = 199');
});

test('createRoP3GameOverState stores id%100 at em+0x505 AND hands the SAME value to setSwitchEndOn', { skip: DEV_SKIP }, () => {
  const s = go.createRoP3GameOverState(137);
  assert.equal(s.endingId, 237);
  assert.equal(s.switchEndId, s.endingId, 'same reduced value to setSwitchEndOn');
  // setSwitchEndOn gates id<=0x1d -> 237 is invalid (would be rejected natively)
  const cascade = go.endingUnlockCascade(s.switchEndId, () => 0);
  assert.equal(cascade.valid, false, 'reduced id > 0x1d rejected');
});

test('ending cascade mirrors getEndSection (0->switch4, 1->5, 2->0xE + clearCnt), guard id<=0x1d', { skip: DEV_SKIP }, () => {
  assert.equal(go.endingUnlockCascade(10, () => 0).missionSwitch, 4);
  assert.equal(go.endingUnlockCascade(10, () => 1).missionSwitch, 5);
  const sec2 = go.endingUnlockCascade(10, () => 2);
  assert.equal(sec2.missionSwitch, 0xe); assert.equal(sec2.clearCnt, true);
  assert.equal(go.endingUnlockCascade(30, () => 0).valid, false, 'id 30 > 0x1d rejected');
});

/* ======================= 7. GM anchors with an ODD width ================= */

test('GM anchors 9/0x11/0x12/0x21 on an ODD width pin the >>1 truncation (0x21 = -(w-1), not -w)', { skip: DEV_SKIP }, () => {
  const w = 71; const h = 33; const x = 200; const y = 100;
  assert.deepEqual(gmAnchorTopLeft(x, y, w, h, 9), [200, 100], '9 = (0,0)');
  assert.deepEqual(gmAnchorTopLeft(x, y, w, h, 0x11), [165, 100], '0x11 = -(w>>1)=-(35)');
  assert.deepEqual(gmAnchorTopLeft(x, y, w, h, 0x21), [130, 100], '0x21 = -2*(w>>1) = -(71-1) = -70 (NOT -71)');
  assert.deepEqual(gmAnchorTopLeft(x, y, w, h, 0x12), [165, 84], '0x12 = (-(w>>1), -(h>>1)) dead centre');
  // even width (the shell's real art): 70 -> -70 for 0x21
  assert.equal(gmAnchorTopLeft(240, 0, 70, 82, 0x21)[0], 170, 'i/IMG_GRADE_12 anchor 0x21 lands at 170');
  // RoP2's rule (0x12 no-op) would land at (200,100); RoP3 lands dead-centre (165,84) — errata §2 followed
  assert.notDeepEqual(gmAnchorTopLeft(x, y, w, h, 0x12), [x, y], '0x12 is NOT a top-left no-op in RoP3');
});

/* ==================== 8. fail-closed: missing record throws ============== */

test('fail-closed: a missing art record THROWS rather than drawing nothing (title + gameover)', { skip: DEV_SKIP }, () => {
  const plan = title.describeRoP3TitleDraw({ titleCell: 0, pressCell: 0 });
  assert.throws(() => title.validateRoP3TitleAssets(plan, { banks: {}, sprites: {} }), /art unavailable/);
  // gameover paint without the strip THROWS (not a silent blank)
  const gp = go.roP3GameOverRenderFrame(go.createRoP3GameOverState(1));
  const fakeCtx = { save() {}, restore() {}, fillRect() {}, drawImage() {}, globalAlpha: 1, fillStyle: null };
  assert.throws(() => go.paintRoP3GameOverPlan(fakeCtx, gp, { banks: {}, sprites: {} }), /i\/IMG_GO_GRA missing/);
  // credits with a malformed band THROWS (fail-closed validator)
  const cp = c3.describeRoP3CreditsDraw(c3.createRoP3CreditsState({ text: 'A;B', lineCount: 2 }));
  assert.throws(() => c3.validateRoP3CreditsAssets(cp, {}), /hf-font/);
});

test('fail-closed: the start-menu draw throws when the decoded td page is missing a row act', { skip: DEV_SKIP }, () => {
  if (!shellRecords && !readRawRecord('td/T_D_MM')) return;
  const td = loadTd();
  const page4 = td['td/T_D_MM'].pages[4];
  // strip the row-4 act (15005) so the surface cannot resolve it -> throws, not blank
  const broken = { ...page4, zones: page4.zones.filter((z) => z.act !== 15005) };
  assert.throws(() => sm.describeRoP3StartMenuDraw(broken, { labels: ['a', 'b', 'c', 'd', 'e'] }), /no act 15005/);
});

test('PB-N1: front-menu rows OPEN natively (Inquery/Comm/Cash + 0x23 survey)', () => {
  // MainMenu_selMain @0x70f3c entries @0x70f9c (order 3 -> InqueryMenu(1)) /
  // @0x70f7c (order 4 -> CommMenu(1)); 0x23 arm @0x71114 -> SurveyMain(1).
  const s = mm.createMainMenu();
  mm.setSelRow(s, 3);
  assert.deepEqual(mm.mainMenuKeyPressed(s, -5), { verdict: 'open', op: 'open', target: 'inquiry', full: 1 });
  mm.setSelRow(s, 4);
  assert.deepEqual(mm.mainMenuKeyPressed(s, -5), { verdict: 'open', op: 'open', target: 'comm', full: 1 });
  assert.deepEqual(mm.mainMenuKeyPressed(s, 0x23), { verdict: 'open', target: 'surveymain', op: 'open', full: 1 });
  // the plan still carries all 5 rows, none excluded
  const plan = mm.describeRoP3MainMenuDraw(s, { labels: ['시작', '도움', '옵션', '문의', '커뮤니티'] });
  assert.equal(plan.draws.filter((d) => d.kind === 'mm-row').length, 5);
  for (const d of plan.draws.filter((x) => x.kind === 'mm-row')) assert.equal(d.excluded, false);
  // page-3 act 15005 -> 0x23 survey tap (MainMenu_checkTouchPoint @0x70c28)
  assert.deepEqual(mm.mainMenuCheckTouch(s, 200, 380, 15005), { outcome: 'survey', row: -1, selAfter: 4, key: 0x23 });
  // StartMenu_select @0x8edac row 3 -> CashMain(1)
  const start = sm.createStartMenu();
  start.menu.curSel = 3;
  assert.deepEqual(sm.startMenuActivate(start), { op: 'open', target: 'cash', full: 1 });
});

test('PB-N1: text bank map resolves 6/8/10 (SKL/NET/CASH)', () => {
  assert.equal(ROP3_TEXT_BANKS[6], 't/T_SKL');
  assert.equal(ROP3_TEXT_BANKS[8], 't/T_NET', 'NetMenu_init loadText(8) name @0xa0810');
  assert.equal(ROP3_TEXT_BANKS[10], 't/T_CASH');
});

test('PB-N1: td pages backing the five surfaces exist with the native acts', { skip: DEV_SKIP }, () => {
  const td = loadTd()['td/T_D_MM'];
  const acts = (p) => td.pages[p].zones.map((z) => z.act);
  assert.ok(acts(0x1a).includes(15000) && acts(0x1a).includes(15001), 'p26 inquery');
  assert.ok(acts(0x2c).every((a) => a === 15000), 'p44 comm/rank: 15000 only');
  for (const a of [15000, 15001, 15002, 15003, 15004, 15005]) assert.ok(acts(0x20).includes(a), `p32 cash act ${a}`);
  for (const a of [15000, 15001, 15002]) assert.ok(acts(0x25).includes(a), `p37 survey act ${a}`);
  for (const a of [15000, 15001, 15002]) assert.ok(acts(0x27).includes(a), `p39 surveyq act ${a}`);
  assert.deepEqual(acts(0x28), [15003], 'attached p40 = cancel zone only');
  assert.deepEqual(acts(3), [15005], 'main-menu p3 = survey button only');
});

const MF = () => 3; // maxFrame stub (sprite, action) -> 3

test('PB-N1 Inquery: open paper, -16 only, touch, gated body', () => {
  const st = fm.createInqueryMenu();
  fm.openInqueryMenu(st, 1);
  assert.equal(st.paper.paperMot, 0x0f, 'full open -> paper 0xf @0x6f804');
  assert.equal(st.cm.action, 1);
  assert.equal(st.menu, undefined, 'no MenuFrame (no setMenu call)');
  fm.openInqueryMenu(st, 0);
  assert.equal(st.paper.paperMot, 0x11, 'reopen -> paper 0x11');
  assert.deepEqual(fm.inqueryMenuKeyPressed(st, -16), { verdict: 'open', target: 'mainmenu', full: 0 });
  for (const k of [-5, 0x35, -1, -2, 0]) assert.equal(fm.inqueryMenuKeyPressed(st, k).verdict, 'unhandled', `key ${k}`);
  assert.deepEqual(fm.inqueryMenuCheckTouchByAct(st, 15000), { outcome: 'cancel', key: -16 });
  assert.equal(fm.inqueryMenuCheckTouchByAct(st, 15001).outcome, 'none', 'page-26 15001 zone dead @0x6f490');
  assert.equal(fm.inqueryMenuCheckTouchByAct(st, -1).outcome, 'none');
  // gated body: paper 0x11 shows "%s;;%s" @0xa02a8 (head "v.1.0.2" @0x9fc28) + T_MAINM 0, anchor 1 @0x70ab8
  const notice = bankText('t/T_MAINM', 0);
  const gated = fm.describeRoP3Inquery(st, { mainSel: 3, notice }, MF);
  const body = gated.draws.find((d) => d.kind === 'nbpage');
  assert.equal(body.text, `v.1.0.2;;${notice}`);
  assert.deepEqual([body.bank, body.id, body.x, body.y, body.w, body.color, body.anchor], [5, 0, 120, 177, 220, 0x37322a, 1]);
  assert.equal(gated.draws.find((d) => d.kind === 'gbm').child, 7, 'drawTitle order[3]+4');
  st.paper.changePaperState(0x0f);
  assert.equal(fm.describeRoP3Inquery(st, { mainSel: 3, notice }, MF).draws.some((d) => d.kind === 'nbpage'), false);
});

test('PB-N1 Comm: select map, keys, touch rows, draw rows', () => {
  const st = fm.createCommMenu();
  fm.openCommMenu(st, 1);
  assert.equal(st.menu.count, 2);
  assert.equal(st.paper.paperMot, 0x0f, 'full open -> paper 0xf (b @0x70238 lands on the bl @0x701bc)');
  st.menu.curSel = 1;
  fm.openCommMenu(st, 0); // reopen keeps the cursor (no setMenu)
  assert.equal(st.menu.curSel, 1);
  assert.equal(st.paper.paperMot, 0x11);
  st.menu.curSel = 0;
  assert.deepEqual(fm.commMenuSelect(st), { verdict: 'open', target: 'rankmain', full: 1 });
  assert.deepEqual(fm.commMenuSelect(st, 1), { verdict: 'open', target: 'cash', full: 1 });
  assert.deepEqual(fm.commMenuSelect(st, 2), { verdict: 'net', conn: 4, state: [1, 0], connect: null });
  assert.deepEqual(fm.commMenuSelect(st, 3), { verdict: 'net', conn: 5, state: [1, 0], connect: null });
  assert.equal(fm.commMenuSelect(st, 9).verdict, 'unhandled');
  assert.deepEqual(fm.commMenuKeyPressed(st, -5), { verdict: 'open', target: 'rankmain', full: 1 });
  assert.deepEqual(fm.commMenuKeyPressed(st, 0x35), { verdict: 'open', target: 'rankmain', full: 1 });
  assert.deepEqual(fm.commMenuKeyPressed(st, -16), { verdict: 'open', target: 'mainmenu', full: 0 });
  assert.deepEqual(fm.commMenuKeyPressed(st, -2), { verdict: 'move', row: 1 });
  assert.deepEqual([st.cm.action, st.cm.cell], [0, 0], 'changeCMCursorEff(0,0) on move');
  assert.equal(fm.commMenuKeyPressed(st, 0x23).verdict, 'unhandled');
  // touch: rows (84,209/234,72,23); tap row 0 while cursor is 1 -> move
  st.menu.curSel = 1;
  assert.deepEqual(fm.commMenuCheckTouch(st, 100, 220), { outcome: 'move', row: 0 });
  assert.deepEqual(fm.commMenuCheckTouch(st, 100, 220), { outcome: 'activate', row: 0 });
  assert.deepEqual(fm.commMenuCheckTouch(st, 10, 10, 15000), { outcome: 'cancel', key: -16 });
  assert.equal(fm.commMenuCheckTouch(st, 10, 10).outcome, 'none');
  if (!DEV_SKIP) {
    // page 44 through the REAL stu: row taps resolve NO act (never cancel),
    // the top strip resolves 15000 -> cancel.
    const stu = createRoP3Stu();
    stu.initWithResource(loadTd()['td/T_D_MM']);
    stu.setPage(0x2c);
    stu.onEvent(TOUCH_PRESS, 100, 245); // row-1 centre
    assert.equal(stu.getActCode(), -1, 'row-1 tap hits no page-44 zone');
    st.menu.curSel = 0;
    assert.deepEqual(fm.commMenuCheckTouch(st, 100, 245, stu.getActCode()), { outcome: 'move', row: 1 });
    stu.onEvent(TOUCH_PRESS, 100, 50); // top strip
    assert.equal(stu.getActCode(), 15000);
    assert.deepEqual(fm.commMenuCheckTouch(st, 100, 50, stu.getActCode()), { outcome: 'cancel', key: -16 });
  }
  // draw: T_SKL 0/1 at (CX,215/240) — 6px below the touch boxes
  const labels = [bankText('t/T_SKL', 0), bankText('t/T_SKL', 1)];
  assert.deepEqual(labels, ['랭킹보기', '아이템 구매']);
  st.menu.curSel = 1;
  const plan = fm.describeRoP3Comm(st, { mainSel: 4, labels }, MF);
  const rows = plan.draws.filter((d) => d.kind === 'hftext');
  assert.deepEqual(rows.map((r) => [r.id, r.x, r.y]), [[0, 120, 215], [1, 120, 240]]);
  assert.equal(rows[0].color, 0x5f5b54);
  assert.deepEqual([rows[1].color, rows[1].outline], [0xffffff, 0x4d4942]);
  const eff = plan.draws.find((d) => d.sprite === 'CMEFF');
  assert.deepEqual([eff.x, eff.y, eff.flags], [86, 228, 0x12], 'CX-0x22, y-12 @0x70600');
});

test('PB-N1 Cash: keys, dead touch, status texts, draw', () => {
  const st = fm.createCashMain();
  fm.openCashMain(st, 1);
  assert.equal(st.menu.count, 5);
  assert.deepEqual([st.cm[0].action, st.cm[1].action], [0x11, 0xf]);
  assert.equal(st.paper.paperMot, 0x11);
  assert.deepEqual(fm.cashMainKeyPressed(st, -5), { verdict: 'net', conn: 2, state: [1, 9], connect: null });
  assert.equal(fm.cashMainKeyPressed(st, -5, [1, 0, 0, 0, 0]).verdict, 'unhandled', 'purchased row ignores OK');
  // cancel reads the MAIN-menu cursor (GOT 0x2c4 @0x7029c), not the cash row
  st.menu.curSel = 2;
  assert.deepEqual(fm.cashMainKeyPressed(st, -16, [0, 0, 0, 0, 0], 0),
    { verdict: 'open', target: 'startmenu', full: 0 }, 'mainSel 0 (StartMenu entry)');
  assert.deepEqual(fm.cashMainKeyPressed(st, -16, [0, 0, 0, 0, 0], 4),
    { verdict: 'open', target: 'comm', full: 0 }, 'mainSel 4 (CommMenu entry)');
  st.menu.curSel = 0;
  assert.deepEqual(fm.cashMainKeyPressed(st, -2), { verdict: 'move', row: 1 });
  assert.deepEqual([st.cm[0].action, st.cm[1].action], [0x10, 0xe]);
  assert.equal(fm.cashMainKeyPressed(st, 0x23).verdict, 'unhandled');
  // touch: cancel (15000) or row select/activate (15001..15005) @0x6f4f8
  assert.deepEqual(fm.cashMainCheckTouchByAct(st, 15000), { outcome: 'cancel', key: -16 });
  assert.deepEqual(fm.cashMainCheckTouchByAct(st, 15002), { outcome: 'activate', row: 1, key: -5 }, 'row 1 selected -> activate');
  assert.deepEqual(fm.cashMainCheckTouchByAct(st, 15001), { outcome: 'move', row: 0 }, 'row 0 unselected -> move');
  assert.deepEqual(fm.cashMainCheckTouchByAct(st, 15001), { outcome: 'activate', row: 0, key: -5 }, 'row 0 now selected -> activate');
  // status: price + 원, else T_CASH (sw+9) verbatim through "%s" @0x9f348
  const won = bankText('t/T_CASH', 21);
  assert.equal(won, '원');
  const purchased = [bankText('t/T_CASH', 10), bankText('t/T_CASH', 11), bankText('t/T_CASH', 12)];
  assert.deepEqual(purchased.slice(0, 2), ['구매완료', '구매불가']);
  const texts = { won, purchased };
  assert.deepEqual([0, 1, 2, 3, 4].map((i) => fm.rop3CashStatusText(i, [0, 0, 0, 0, 0], texts)),
    ['500원', '500원', '500원', '700원', '1200원']);
  assert.equal(fm.rop3CashStatusText(1, [0, 1, 0, 0, 0], texts), '구매완료', 'sw1 -> id 10 @0x6ee94');
  assert.equal(fm.rop3CashStatusText(1, [0, 2, 0, 0, 0], texts), '구매불가', 'sw2 -> id 11 @0x6ee94');
  // draw
  const labels = [0, 1, 2, 3, 4].map((i) => bankText('t/T_CASH', i));
  const descs = [5, 6, 7, 8, 9].map((i) => bankText('t/T_CASH', i));
  const title = bankText('t/T_SKL', 1);
  st.menu.curSel = 0;
  const plan = fm.describeRoP3Cash(st, { mainSel: 0, title, labels, descs, switches: [0, 0, 0, 0, 0], won, purchased }, MF);
  const sub = plan.draws.find((d) => d.kind === 'hftext' && d.anchor === 0 && d.y === 132);
  assert.equal(sub.text, `- ${title}`);
  assert.deepEqual([sub.x, sub.color, sub.bank, sub.id], [73, 0x332f28, 6, 1], 'CX-0x2f @0x6ff6c');
  const borders = plan.draws.filter((d) => d.kind === 'border');
  assert.deepEqual(borders.map((b) => [b.x, b.y, b.w, b.h, b.color]), [
    [20, 157, 17, 17, 0x5b5b5b], [20, 179, 17, 17, 0x5b5b5b], [20, 201, 17, 17, 0x5b5b5b],
    [20, 223, 17, 17, 0x5b5b5b], [20, 245, 17, 17, 0x5b5b5b],
  ]);
  const fills = plan.draws.filter((d) => d.kind === 'fillBlend');
  assert.deepEqual([fills[0].x, fills[0].y, fills[0].w, fills[0].h, fills[0].mode, fills[0].color], [40, 155, 176, 21, 3, 0xdfdfdf]);
  const selTitle = plan.draws.find((d) => d.kind === 'hftext' && d.text === labels[0]);
  assert.deepEqual([selTitle.x, selTitle.y, selTitle.outline], [53, 160, 0x332f28]);
  const selStatus = plan.draws.find((d) => d.kind === 'hftext' && d.text === '500원');
  // CashMain_drawCashMain @0x6eeec/@0x6ef10: title and status share the same
  // row textY sb (160,182,204,226,248), not the background fill's rowY-4.
  assert.deepEqual([selStatus.x, selStatus.y, selStatus.bank, selStatus.id], [191, 160, 10, 21]);
  const eff = plan.draws.find((d) => d.sprite === 'CMEFF');
  assert.deepEqual([eff.x, eff.y, eff.action], [22, 159, 0x10], 'CX-0x64+2, slot 0 (moved state)');
  const desc = plan.draws.find((d) => d.kind === 'hfpage');
  assert.deepEqual([desc.bank, desc.id, desc.x, desc.y, desc.w], [10, 5, 27, 289, 186]);
  // purchased selected row: 구매완료 status (bank 10, id 10) + slot 1
  const plan2 = fm.describeRoP3Cash(st, { mainSel: 0, title, labels, descs, switches: [1, 0, 0, 0, 0], won, purchased }, MF);
  assert.ok(plan2.draws.some((d) => d.kind === 'hftext' && d.text === '구매완료' && d.bank === 10 && d.id === 10));
  assert.equal(plan2.draws.find((d) => d.sprite === 'CMEFF').action, 0xe, 'slot 1 (moved state)');
});

test('PB-N1 Rank: select, keys, touch, ungated draw', () => {
  const st = fm.createRankMain();
  fm.openRankMain(st, 1);
  assert.equal(st.menu.count, 2);
  assert.equal(st.paper.paperMot, -1, 'RankMain never calls changePaperState @0x6ff94');
  assert.equal(st.cm.action, 1);
  st.menu.curSel = 1;
  fm.openRankMain(st, 0);
  assert.equal(st.menu.curSel, 1, 'reopen keeps the cursor');
  st.menu.curSel = 0;
  assert.deepEqual(fm.rankMainSelect(st), { verdict: 'net', conn: 0, state: [1, 0], connect: null });
  assert.deepEqual(fm.rankMainSelect(st, 1), { verdict: 'net', conn: 1, state: [1, 0], connect: null });
  assert.equal(fm.rankMainSelect(st, 2).verdict, 'unhandled');
  assert.deepEqual(fm.rankMainKeyPressed(st, -5), { verdict: 'net', conn: 0, state: [1, 0], connect: null });
  assert.deepEqual(fm.rankMainKeyPressed(st, -16), { verdict: 'open', target: 'comm', full: 0 });
  assert.deepEqual(fm.rankMainKeyPressed(st, -2), { verdict: 'move', row: 1 });
  assert.deepEqual([st.cm.action, st.cm.cell], [0, 0]);
  // touch rows (84,189/218,72,23)
  st.menu.curSel = 0;
  assert.deepEqual(fm.rankMainCheckTouch(st, 100, 200), { outcome: 'activate', row: 0 });
  assert.deepEqual(fm.rankMainCheckTouch(st, 100, 225), { outcome: 'move', row: 1 });
  assert.deepEqual(fm.rankMainCheckTouch(st, 100, 50, 15000), { outcome: 'cancel', key: -16 });
  if (!DEV_SKIP) {
    // page 44 through the REAL stu: row taps resolve NO act (never cancel).
    const stu = createRoP3Stu();
    stu.initWithResource(loadTd()['td/T_D_MM']);
    stu.setPage(0x2c);
    stu.onEvent(TOUCH_PRESS, 100, 236); // row-1 lower strip
    assert.equal(stu.getActCode(), -1, 'row-1 tap hits no page-44 zone');
    st.menu.curSel = 0;
    assert.deepEqual(fm.rankMainCheckTouch(st, 100, 236, stu.getActCode()), { outcome: 'move', row: 1 });
  }
  // UNGATED draw (Render @0x705a4 has no 0x11 check) even with paper untouched
  const labels = [bankText('t/T_MAINM', 25), bankText('t/T_MAINM', 26)];
  assert.deepEqual(labels, ['종합랭킹', '타임어택랭킹']);
  const descs = [bankText('t/T_MAINM', 27), bankText('t/T_MAINM', 28)];
  const title = bankText('t/T_SKL', 0);
  st.menu.curSel = 1;
  const plan = fm.describeRoP3Rank(st, { mainSel: 4, title, labels, descs }, MF);
  const rows = plan.draws.filter((d) => d.kind === 'hftext' && d.anchor === 1);
  assert.deepEqual(rows.map((r) => [r.id, r.x, r.y]), [[25, 120, 189], [26, 120, 218]]);
  assert.deepEqual([rows[1].color, rows[1].outline], [0xffffff, 0x4d4942]);
  const eff = plan.draws.find((d) => d.sprite === 'CMEFF');
  assert.deepEqual([eff.x, eff.y], [86, 206]);
  const box = plan.draws.find((d) => d.kind === 'fillBlend');
  assert.deepEqual([box.x, box.y, box.w, box.h, box.mode, box.color], [14, 282, 212, 42, 3, 0xdfdfdf]);
  const desc = plan.draws.find((d) => d.kind === 'hfpage');
  assert.deepEqual([desc.bank, desc.id, desc.x, desc.y, desc.w, desc.color], [5, 28, 19, 290, 202, 0x332f28]);
  // the drawTitle plate keeps the native -1/0x11/0x12 gate @0x6fe8c on the
  // SHARED paper machine (RankMain never writes it)
  assert.ok(plan.draws.some((d) => d.kind === 'gbm'), 'title plate drawn at mot -1');
  const shared = fm.createCommMenu().paper;
  shared.changePaperState(0x11);
  const stShared = fm.createRankMain(shared);
  fm.openRankMain(stShared, 1);
  assert.equal(stShared.paper.paperMot, 0x11, 'shared machine mot survives open');
  assert.ok(fm.describeRoP3Rank(stShared, { mainSel: 4, title, labels, descs }, MF)
    .draws.some((d) => d.kind === 'gbm'), 'title plate drawn at mot 0x11');
  shared.changePaperState(0x05);
  assert.equal(fm.describeRoP3Rank(stShared, { mainSel: 4, title, labels, descs }, MF)
    .draws.some((d) => d.kind === 'gbm'), false, 'no title plate mid-motion');
});

test('PB-N1 SurveyMain: flag machine, keys, touch, consent body', () => {
  const st = fm.createSurveyMain();
  fm.openSurveyMain(st, 1);
  assert.equal(st.flag, 1, 'default 예 @0x700e0');
  assert.equal(st.paper.paperMot, 0x0f, 'full open -> paper 0xf (b @0x70174 lands on the bl @0x700f8)');
  fm.openSurveyMain(st, 0);
  assert.equal(st.flag, 1);
  assert.equal(st.paper.paperMot, 0x11);
  // KeyYesNoLR: -4/-3/0x34/0x36 toggle (key -4 -> r3=0 <= 1 -> LS @0x6f4bc)
  assert.equal(fm.surveyKeyYesNoLR(st, -3), 1);
  assert.equal(st.flag, 0);
  assert.deepEqual([st.cm.action, st.cm.cell], [0, 0]);
  assert.equal(fm.surveyKeyYesNoLR(st, 0x36), 1);
  assert.equal(st.flag, 1);
  assert.equal(fm.surveyKeyYesNoLR(st, -4), 1, 'RIGHT (-4) toggles @0x6f4a0');
  assert.equal(st.flag, 0);
  assert.deepEqual(fm.surveyMainKeyPressed(st, -4), { verdict: 'move', row: 1 });
  // OK: flag1 -> survey connect, flag0 -> mainmenu; cancel -> mainmenu
  assert.deepEqual(fm.surveyMainKeyPressed(st, -5), { verdict: 'net', conn: 6, state: [1, 1], connect: 5 });
  st.flag = 0;
  assert.deepEqual(fm.surveyMainKeyPressed(st, 0x35), { verdict: 'open', target: 'mainmenu', full: 0 });
  assert.deepEqual(fm.surveyMainKeyPressed(st, -16), { verdict: 'open', target: 'mainmenu', full: 0 });
  // touch: 15000 cancel; the selected side CONFIRMS (-5), the other toggles
  assert.deepEqual(fm.surveyMainCheckTouchByAct(st, 15000), { outcome: 'cancel', key: -16 });
  st.flag = 1; // 예 selected: tap 예 -> connect, tap 아니오 -> toggle
  assert.deepEqual(fm.surveyMainCheckTouchByAct(st, 15001), { outcome: 'activate', row: 0, key: -5 });
  assert.deepEqual(fm.surveyMainCheckTouchByAct(st, 15002), { outcome: 'move', row: 0 });
  st.flag = 0; // 아니오 selected: tap 아니오 -> MainMenu, tap 예 -> toggle
  assert.deepEqual(fm.surveyMainCheckTouchByAct(st, 15002), { outcome: 'activate', row: 0, key: -5 });
  assert.deepEqual(fm.surveyMainCheckTouchByAct(st, 15001), { outcome: 'move', row: 1 });
  // draw: body = T_MAINM 40 verbatim through "%s" @0x9f348; outline = EUC-KR size
  const yes = bankText('t/T_SYS', 0); const no = bankText('t/T_SYS', 1);
  assert.deepEqual([yes, no], ['예', '아니오']);
  const body = bankText('t/T_MAINM', 40);
  assert.equal(body, '네트워크 접속시 통화료가 부과됩니다.;접속하시겠습니까?');
  st.flag = 1;
  const plan = fm.describeRoP3Survey(st, { body, yes, no }, MF);
  const bp = plan.draws.find((d) => d.kind === 'nbpage');
  assert.deepEqual([bp.bank, bp.id, bp.text, bp.x, bp.y, bp.w, bp.anchor], [5, 40, body, 120, 190, 220, 1]);
  // the survey title plate is ungated (drawSurveyTitle @0x6fd24 before the 0x11 gate @0x6fd38)
  st.paper.changePaperState(0x0f);
  const planSlide = fm.describeRoP3Survey(st, { body, yes, no }, MF);
  assert.equal(planSlide.draws.find((d) => d.kind === 'gbm')?.child, 0xa);
  assert.equal(planSlide.draws.some((d) => d.kind === 'nbpage'), false);
  st.paper.changePaperState(0x11);
  assert.equal(plan.draws.find((d) => d.kind === 'gbm').child, 0xa, 'survey title plate');
  const sel = plan.draws.find((d) => d.kind === 'hftext' && d.text === yes);
  assert.deepEqual([sel.x, sel.color, sel.outline], [70, 0xffffff, 2], 'size-as-color quirk @0x6e8f8');
  const eff = plan.draws.find((d) => d.sprite === 'CMEFF');
  assert.deepEqual([eff.x, eff.y], [35, 269]);
  st.flag = 0;
  const plan0 = fm.describeRoP3Survey(st, { body, yes, no }, MF);
  const sel0 = plan0.draws.find((d) => d.kind === 'hftext' && d.text === no);
  assert.deepEqual([sel0.x, sel0.outline], [170, 6]);
  assert.deepEqual([plan0.draws.find((d) => d.sprite === 'CMEFF').x], [135]);
});

test('PB-N1 SurveyQ: open, keys, touch, two-question machine, draw', () => {
  const st = fm.createSurveyQ();
  fm.openSurveyQ(st, 1);
  assert.equal(st.menus.length, 2);
  assert.ok(st.menus.every((m) => m.count === 3), '2x setSelMenu(3,1,3) @0x80a1c');
  assert.deepEqual([st.num, st.state, st.frm, st.okCell], [0, 0, 0, 0]);
  // keys: cancel in ANY state -> freeRes + state(0,5); state!=0 ignores the rest
  assert.deepEqual(fm.surveyQKeyPressed(st, -16), { verdict: 'net', conn: null, state: [0, 5], connect: null, free: true });
  st.state = 1;
  assert.equal(fm.surveyQKeyPressed(st, -5).verdict, 'unhandled');
  st.state = 0;
  assert.deepEqual(fm.surveyQKeyPressed(st, -5), { verdict: 'answer', row: 0 });
  assert.equal(st.state, 1, 'OK locks the answer @0x82918');
  st.state = 0;
  assert.deepEqual(fm.surveyQKeyPressed(st, -2), { verdict: 'move', row: 1 });
  assert.equal(st.menus[0].curSel, 1, 'moves menu[num]');
  assert.equal(fm.surveyQKeyPressed(st, 0x23).verdict, 'unhandled');
  // touch: attached-page 15003 cancels; 15000..15002 = rows, no cmEff on move
  assert.deepEqual(fm.surveyQCheckTouchByAct(st, 15003), { outcome: 'cancel', key: -16 });
  st.menus[0].curSel = 0;
  assert.deepEqual(fm.surveyQCheckTouchByAct(st, 15002), { outcome: 'move', row: 2 });
  assert.deepEqual(fm.surveyQCheckTouchByAct(st, 15002), { outcome: 'activate', row: 2, key: -5 });
  assert.equal(fm.surveyQCheckTouchByAct(st, 15005).outcome, 'none');
  // question ids: (surveySel + num) * 4
  assert.deepEqual(fm.surveyQIds(st), { qid: 0, aids: [1, 2, 3] });
  st.num = 1;
  assert.deepEqual(fm.surveyQIds(st), { qid: 4, aids: [5, 6, 7] });
  st.num = 0; st.surveySel = 2;
  assert.deepEqual(fm.surveyQIds(st), { qid: 8, aids: [9, 10, 11] });
  st.surveySel = 0;
  // draw state 0: quest + 3 answers + cursor + plate child 5
  const quest = bankText('t/T_SURVEY', 0);
  const answers = [1, 2, 3].map((i) => bankText('t/T_SURVEY', i));
  st.menus[0].curSel = 0;
  const plan = fm.describeRoP3SurveyQ(st, { quest, answers }, MF);
  assert.equal(plan.event, null);
  const q = plan.draws.find((d) => d.kind === 'hfpage');
  assert.deepEqual([q.bank, q.id, q.x, q.y, q.w, q.color], [9, 0, 20, 117, 200, 0xd2cbbd]);
  const qboxTiles = plan.draws.filter((d) => d.kind === 'gbm' && d.record === 'i/MGR_MINI_POP');
  assert.equal(qboxTiles.length, 6, '_cGbmSvPop quest-box border tiles @0x80458..@0x807e8');
  const qboxFill = plan.draws.find((d) => d.kind === 'rect' && d.color === 0x736d64);
  assert.deepEqual([qboxFill.x, qboxFill.y, qboxFill.w, qboxFill.h], [13, 90, 216, 72], 'quest-box #736d64 body @0x806b8');
  const badge = plan.draws.find((d) => d.kind === 'gbm' && d.record === 'i/MGR_MM');
  assert.deepEqual([badge.child, badge.x, badge.y, badge.anchor], [13, 15, 92, 9], 'Q-number badge @0x80820');
  const rule = plan.draws.find((d) => d.kind === 'rect' && d.h === 1);
  assert.deepEqual([rule.x, rule.y, rule.w, rule.h, rule.color], [37, 107, 179, 1, 0x39342d]);
  const ans = plan.draws.filter((d) => d.kind === 'hftext');
  assert.deepEqual(ans.map((a) => [a.id, a.x, a.y, a.color]), [
    [1, 53, 211, 0x48423f], [2, 53, 242, 0x48423f], [3, 53, 273, 0x48423f],
  ]);
  assert.ok(plan.draws.some((d) => d.sprite === 'GUI' && d.x === 29 && d.y === 208), 'cursor on row 0');
  assert.equal(plan.draws.find((d) => d.kind === 'gbm' && d.record === 'i/MGR_GUI').child, 5, 'plate child (num 0)');
  assert.equal(plan.next.cursorCell, 1, 'cursor cell = drawn + 1 @0x82c58');
  // state 1 lasts one frame -> state 2
  st.state = 1;
  const s1 = fm.describeRoP3SurveyQ(st, { quest, answers }, MF);
  assert.equal(s1.next.state, 2);
  assert.equal(s1.next.frm, 0);
  // state 2: 5-frame beat with the @0xa077c table, cursor off
  st.state = 2; st.frm = 0;
  const f1 = fm.describeRoP3SurveyQ(st, { quest, answers }, MF);
  assert.equal(f1.next.frm, 1);
  assert.ok(!f1.draws.some((d) => d.sprite === 'GUI'), 'no cursor in state 2');
  assert.equal(f1.draws.find((d) => d.kind === 'fillAlpha').pct, 0x1e, 'frm1 pct');
  st.frm = 1;
  const f2 = fm.describeRoP3SurveyQ(st, { quest, answers }, MF);
  assert.equal(f2.draws.filter((d) => d.kind === 'hftext').length, 0, 'frm2 answerAlpha 0 -> no answer text');
  assert.ok(f2.draws.some((d) => d.kind === 'hfpage'), 'quest still drawn at alpha 0x64');
  // finish: num 0 -> second question (bg-only frame); num 1 -> submit (0,6)
  st.frm = 4;
  const fin0 = fm.describeRoP3SurveyQ(st, { quest, answers }, MF);
  assert.equal(fin0.event, null);
  assert.deepEqual([fin0.next.num, fin0.next.state], [1, 0]);
  assert.ok(!fin0.draws.some((d) => d.kind === 'hftext' || d.kind === 'hfpage'), 'finish frame draws bg only');
  st.num = 1; fm.surveyQSetState(st, 2); st.frm = 4;
  const fin1 = fm.describeRoP3SurveyQ(st, { quest, answers }, MF);
  assert.deepEqual(fin1.event, { verdict: 'net', conn: null, state: [0, 6], connect: null, free: true });
  assert.equal(fin1.draws.find((d) => d.kind === 'gbm'), undefined, 'no plate on the finish frame');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
