/** S06 — MissionData_drawPop @0x349e0 (mission-complete toast). */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

import {
  createRoP3MissionPop, pushRoP3MissionPop, stepRoP3MissionPop,
} from '../src/game/rop3/saves3.js';
import { describeRoP3MissionPopDraw, paintRoP3MissionPop } from '../src/render/rop3/missionpop.js';
import { layoutRoP3Text } from '../src/render/rop3/text.js';
import { makeCanvas } from './helpers/rop3-s06-assets.js';

function runUntil(q, pred, max = 200) {
  for (let i = 0; i < max; i += 1) {
    const f = stepRoP3MissionPop(q, 240);
    if (pred(f, q)) return f;
  }
  throw new Error('mission pop frame not reached');
}

test('S06-04: the state-2 swap frame still paints the OLD mission id', () => {
  const q = createRoP3MissionPop();
  pushRoP3MissionPop(q, 1);
  pushRoP3MissionPop(q, 2);
  const swap = runUntil(q, (f) => f && f.state === 2 && f.id !== null);
  assert.equal(swap.id, 1, 'MissionData_drawBase @0x34b94 runs before MissionData_popData @0x34bac on the swap frame');
  assert.equal(swap.alpha2, 0x32, 'the swap frame keeps alpha2 50');
  const next = runUntil(q, (f) => f && f.state === 1);
  assert.equal(next.id, 2, 'the following held frame paints the popped id at full text alpha');
  assert.equal(next.alpha2, 0x64);
});

function textPaint(frame, { background = 0x000000, text = (op) => (op.role === 'title' ? '인벤토러' : '달성') } = {}) {
  // One 16x11 glyph pixel at the pen origin for both lines.
  const bytes = new Uint8Array(22);
  bytes[0] = 0x80;
  const glyph = { kind: 'korean', index: 0, unicode: '가', bytes, advance: 11 };
  const font = {
    font: { glyphForChar: () => glyph },
    layout: (rawText, opts) => {
      const len = [...rawText].length;
      const items = [...rawText].map((ch, i) => ({
        kind: 'glyph', char: ch, x: i * 11, drawX: i * 11, advance: 11, color: opts.defaultColor,
      }));
      return {
        pages: [{ lines: [{ width: len * 11, lineIndex: 0, items }] }],
      };
    },
    drawPage: () => { throw new Error('mission text must use the 565 pixel path'); },
  };
  const canvas = makeCanvas(240, 400);
  if (background) {
    canvas.fillStyle = `#${background.toString(16).padStart(6, '0')}`;
    canvas.fillRect(0, 0, 240, 400);
  }
  const ops = describeRoP3MissionPopDraw(frame).filter((o) => o.kind === 'text');
  paintRoP3MissionPop(canvas, ops, { font, text });
  const wordAt = (x, y) => {
    const d = (y * 240 + x) * 4;
    return ((canvas.px[d] >> 3) << 11) | ((canvas.px[d + 1] >> 2) << 5) | (canvas.px[d + 2] >> 3);
  };
  return { ops, wordAt };
}

test('S06-01: MissionData_drawBase @0x34694 right-aligned text starts at X-(1+advances)', () => {
  // Native MissionData_drawBase @0x34844-0x34854: ItemData_DrawTextAnchor at (x-30, y+13), anchor 2.
  // HF_GetWidth2 @0x62e64 starts width at 1, adding advance for each glyph.
  // For '인벤토러' (4 glyphs x 11 = 44 + 1 = 45), at X=210 text starts at 165 (native) not 166.
  // For '달성' (2 glyphs x 11 = 22 + 1 = 23), at X=240 label starts at 217 (native) not 218.
  const hold = textPaint({ x: 240, y: 8, alpha: 0x64, alpha2: 0x64, id: 7 });
  assert.equal(hold.wordAt(165, 21), 0xA512, '인벤토러 begins at x=165');
  assert.equal(hold.wordAt(217, 21), 0xACAD, '달성 begins at x=217');
});

test('S06-V01: mission-toast text is the HF_DrawPixel 565 blend (100 = opaque sentinel, 50 raw-byte fade)', () => {
  const exit = textPaint({ x: 240, y: 8, alpha: 0x32, alpha2: 0x32, id: 1 }, { text: () => '가' });
  assert.equal(exit.ops.length, 2);
  assert.equal(exit.ops[0].alphaByte, 0x32, '@0x34804-@0x34810 passes alpha2 unchanged');
  // title (x-0x1e => right-anchored left 198 via HF_GetWidth2 11+1) and label (x => left 228) atop (…, y+0xd = 21).
  // S12-04: native HF width includes initial 1 (HF_GetWidth2 @0x62e64), so 210 - 12 = 198, 240 - 12 = 228.
  assert.equal(exit.wordAt(198, 21), 0x20E3, 'raw #a7a090 * 50 over black truncated to 565');
  assert.equal(exit.wordAt(228, 21), 0x20E2, 'raw #ac9669 * 50 over black truncated to 565');
  const hold = textPaint({ x: 240, y: 8, alpha: 0x64, alpha2: 0x64, id: 1 }, { text: () => '가' });
  assert.equal(hold.wordAt(198, 21), 0xA512, 'alpha2 == 100 leaves the opaque pen (packed #a7a090)');
  assert.equal(hold.wordAt(228, 21), 0xACAD, 'packed #ac9669');
});

test('S06-V02: mission-toast glyph colours reach the pen through HF_SetColor 565', () => {
  const { ops, wordAt } = textPaint({ x: 240, y: 8, alpha: 0x64, alpha2: 0x64, id: 1 }, { text: () => '가' });
  assert.deepEqual(ops.map((o) => o.color), ['#a7a090', '#ac9669'], 'the resource literals stay in the descriptor');
  assert.equal(wordAt(198, 21), 0xA512, '#a7a090 -> 565 0xa512 (expanded #a5a294)');
  assert.equal(wordAt(228, 21), 0xACAD, '#ac9669 -> 565 0xacad (expanded #ad966b)');
});

test('S12-04: Mission achievement toast title and label right alignment uses native 1-based HF width (MissionData_drawBase @0x34694, HF_GetWidth2 @0x62e64)', () => {
  // MissionData_drawBase @0x34694:
  // - 0x34854: ItemData_DrawTextAnchor at x-30, anchor 2 for mission title
  // - 0x34894: HF_DrawTextAnchorH at x, anchor 2 for T_SYS[23] (달성)
  // At popup x=240, popup y=8:
  // Title anchor is 210, y is 21 (8 + 0xd)
  // Label anchor is 240, y is 21 (8 + 0xd)
  const bytes = new Uint8Array(22);
  bytes[0] = 0x80; // pixel at (0, 0) of the glyph
  const glyph = { kind: 'korean', index: 0, unicode: '가', bytes, advance: 11 };
  const font = {
    font: { glyphForChar: () => glyph },
    layout: (text, opts) => layoutRoP3Text(text, opts),
  };
  const canvas = makeCanvas(240, 400);
  const ops = describeRoP3MissionPopDraw({ x: 240, y: 8, alpha: 100, alpha2: 100, id: 0 }).filter((o) => o.kind === 'text');
  paintRoP3MissionPop(canvas, ops, {
    font,
    text: (op) => (op.role === 'title' ? '조합의 기본' : '달성'),
  });

  // Find minimum x coordinate of non-black pixels in title and label regions
  let titleMinX = 240;
  let labelMinX = 240;
  for (let y = 21; y < 21 + 16; y += 1) {
    for (let x = 130; x < 240; x += 1) {
      const idx = (y * 240 + x) * 4;
      const isInk = (canvas.px[idx] | canvas.px[idx + 1] | canvas.px[idx + 2]) !== 0;
      if (isInk) {
        if (x < 210) titleMinX = Math.min(titleMinX, x);
        else labelMinX = Math.min(labelMinX, x);
      }
    }
  }

  assert.equal(titleMinX, 150, '조합의 기본 ink starts at x=150 (native 210 - 60), not 151');
  assert.equal(labelMinX, 217, '달성 ink starts at x=217 (native 240 - 23), not 218');
});

test('S12-V04: taps during mission notebook opening animation are retained and consumed when paper settles (MissionMenu_Render @0x8784c, MissionMenu_checkTouchPoint @0x866d4)', async () => {
  const events = [];
  const source = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  const slice = (startText, endText) => {
    const start = source.indexOf(startText);
    const end = source.indexOf(endText, start);
    assert.ok(start >= 0 && end > start, `${startText} slice`);
    return source.slice(start, end);
  };
  const flush = () => new Promise((resolve) => setImmediate(resolve));

  const nb = {
    mm: { cur: 0, count: 20, perPage: 5, pages: 4 },
    tdPage: 10,
    paperOpen: 15,
  };
  const paper = {
    paperMot: 15,
    changePaperState(m) { this.paperMot = m; },
    isMoving() { return this.paperMot !== 17; },
  };
  const leaf = { kind: 'mission', cursor: 0, nb, paper, touchGen: 0 };
  const shell = { leaf, menu: null };

  const context = vm.createContext({
    canvas: { dataset: {} },
    rop3Shell: shell,
    rop3GameStarted: true,
    rop3Mini: null,
    rop3FramePeriodMs: 50,
    rop3NotebookBusy: false,
    rop3ShellPendingTap: null,
    rop3CatNs: { ROP3_TEXT_BANKS: [] },
    rop3Catalogs: null,
    rop3NotebookTextOf: () => '',
    rop3ShellText: () => '',
    ROP3_MINIMAP_RES_HOLDERS: null,
    rop3SafeSwitch: (fn) => fn(),
    getSwitchMissionRop3: () => 0,
    describeRoP3MissionNative: () => [],
    describeRoP3MiniMapNative: () => [],
    rop3BankAct: (_bank, page, lx, ly) => (page === 10 && lx === 75 && ly === 193 ? 15004 : -1),
    nbMissionTap: (st, act) => {
      events.push(`act:${act}@paper=${paper.paperMot}`);
      if (act === 15004) {
        st.mm.cur = 1;
        return { kind: 'cursor', idx: 1 };
      }
      return { kind: 'none' };
    },
    rop3NotebookKeyNative: () => 'none',
    rop3: {
      session: { game: {} },
      async paintNotebookHud() {
        events.push(`paint:cursor=${leaf.cursor}:paper=${paper.paperMot}`);
        return { calls: [] };
      },
    },
  });

  const syncCode = slice('    function rop3MissionSync(leaf) {', '    /** MissionMenu_KeyPressed');
  const sliceCode = slice('    let rop3NotebookBusy = false;', '    // ---- in-game notebook leaves');
  const tapCode = slice('    function rop3LeafTap(lx, ly, storedAct = undefined) {', '    /* ---------------- out-of-game collection');

  const api = vm.runInContext(`
${syncCode}
${sliceCode}
${tapCode}
({ slice: rop3NotebookSlice, tap: rop3LeafTap });
`, context);

  // 1. While paper is opening (motion 15), tap cell 1 at (75, 193)
  const res = api.tap(75, 193);
  assert.equal(res, 'paper-moving', 'tap during motion 15 returns paper-moving');
  assert.equal(leaf.cursor, 0, 'cursor is untouched during opening');
  assert.deepEqual(events, [], 'no act executed at tap instant');

  // 2. Frame 1: paper is still opening (motion 15)
  api.slice();
  await flush();
  assert.equal(leaf.cursor, 0, 'cursor stays 0 during moving render tail');
  assert.deepEqual(events, ['paint:cursor=0:paper=15'], 'first frame paints old state, act is not consumed');

  // 3. Frame 2: paper settles to 17
  paper.paperMot = 17;
  api.slice();
  await flush();
  // Settled render paints cursor 0, then render tail consumes queued act (15004) -> cursor moves to 1
  assert.equal(leaf.cursor, 1, 'render tail consumes act 15004, updating cursor to 1');
  assert.deepEqual(events, [
    'paint:cursor=0:paper=15',
    'paint:cursor=0:paper=17',
    'act:15004@paper=17',
  ]);

  // 4. Frame 3: next frame paints with cursor 1
  api.slice();
  await flush();
  assert.deepEqual(events, [
    'paint:cursor=0:paper=15',
    'paint:cursor=0:paper=17',
    'act:15004@paper=17',
    'paint:cursor=1:paper=17',
  ], 'subsequent frame paints with cursor 1');
});

test('S12-V04: a miss during opening animation overwrites and clears pending tap (stuOnEvent @0x8fd74)', async () => {
  const events = [];
  const source = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  const slice = (startText, endText) => {
    const start = source.indexOf(startText);
    const end = source.indexOf(endText, start);
    assert.ok(start >= 0 && end > start, `${startText} slice`);
    return source.slice(start, end);
  };
  const flush = () => new Promise((resolve) => setImmediate(resolve));

  const nb = {
    mm: { cur: 0, count: 20, perPage: 5, pages: 4 },
    tdPage: 10,
    paperOpen: 15,
  };
  const paper = {
    paperMot: 15,
    changePaperState(m) { this.paperMot = m; },
    isMoving() { return this.paperMot !== 17; },
  };
  const leaf = { kind: 'mission', cursor: 0, nb, paper, touchGen: 0 };
  const shell = { leaf, menu: null };

  const context = vm.createContext({
    canvas: { dataset: {} },
    rop3Shell: shell,
    rop3GameStarted: true,
    rop3Mini: null,
    rop3FramePeriodMs: 50,
    rop3NotebookBusy: false,
    rop3ShellPendingTap: null,
    rop3CatNs: { ROP3_TEXT_BANKS: [] },
    rop3Catalogs: null,
    rop3NotebookTextOf: () => '',
    rop3ShellText: () => '',
    ROP3_MINIMAP_RES_HOLDERS: null,
    rop3SafeSwitch: (fn) => fn(),
    getSwitchMissionRop3: () => 0,
    describeRoP3MissionNative: () => [],
    describeRoP3MiniMapNative: () => [],
    rop3BankAct: (_bank, page, lx, ly) => (page === 10 && lx === 75 && ly === 193 ? 15004 : -1),
    nbMissionTap: (st, act) => {
      events.push(`act:${act}`);
      if (act === 15004) st.mm.cur = 1;
      return { kind: 'cursor', idx: 1 };
    },
    rop3NotebookKeyNative: () => 'none',
    rop3: {
      session: { game: {} },
      async paintNotebookHud() {
        events.push(`paint:cursor=${leaf.cursor}:paper=${paper.paperMot}`);
        return { calls: [] };
      },
    },
  });

  const syncCode = slice('    function rop3MissionSync(leaf) {', '    /** MissionMenu_KeyPressed');
  const sliceCode = slice('    let rop3NotebookBusy = false;', '    // ---- in-game notebook leaves');
  const tapCode = slice('    function rop3LeafTap(lx, ly, storedAct = undefined) {', '    /* ---------------- out-of-game collection');

  const api = vm.runInContext(`
${syncCode}
${sliceCode}
${tapCode}
({ slice: rop3NotebookSlice, tap: rop3LeafTap });
`, context);

  // 1. Tap cell 1 during opening (queues tap)
  assert.equal(api.tap(75, 193), 'paper-moving');
  // 2. Miss during opening (clears queued tap)
  assert.equal(api.tap(0, 0), 'miss');

  // 3. Paper settles to 17
  paper.paperMot = 17;
  api.slice();
  await flush();

  // The queued tap was cancelled by the miss, so cursor stays 0
  assert.equal(leaf.cursor, 0, 'cursor remains 0 because miss cancelled pending tap');
  assert.deepEqual(events, ['paint:cursor=0:paper=17']);
});

