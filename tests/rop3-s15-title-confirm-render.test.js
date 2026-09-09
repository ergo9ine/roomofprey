/** S15-03 — the title confirmation cards are the NATIVE frame.
 *
 *  Native (libroomofprey3.arm32, ARM):
 *   - StartMenu_RenderCommon @0x8e9e0: GameMenu_drawDefaultBg @0x56a3c
 *     (GameMenu_drawBg @0x55adc: black, s/SPR_TITLE action 6, Title_drawUDGra,
 *     cell+1 on even MainFrame frames; then GameMenu_drawPaper(1) @0x55118);
 *     the settled-paper gate @0x8ea00; MainMenu_drawTitle @0x6fe70
 *     (_cMMImage[_iMainMenuOrder[cur]+4] at (CX-0x6e,CY-0x50), anchor 9);
 *     RestartMenu_drawReadData @0x8e680 (mode-3 preview at (CX-0x60,CY-0x2a)
 *     0xc0x0x32, DM_DrawRectRGB frame, DM_FillRectRGB bar);
 *     MainMenu_drawYesNoPop @0x8f1bc -> drawYesNo @0x6e79c (selected label in
 *     HF_DrawTextOutline, CMEff cursor at selX-0x23, y-0xb).
 *   - RestartQ_Render @0x8e590 / RestartSaved_Render @0x8e42c /
 *     InitComp_Render @0x8e384: same backdrop/title, drawYesNoPop or drawOkPop.
 *  The generic shell painter replaced that with a black 240x400 fill, dropped
 *  the title/cursor markers, painted the selected label without its outline and
 *  painted the preview as opaque #dfdfdf. These tests drive the production
 *  renderer (describeRoP3StartConfirmNative + boot.paintStartConfirm) and the
 *  title adapter's native paint route.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import * as startconfirm from '../src/render/rop3/startconfirm.js';
import { createPaperMachine } from '../src/render/rop3/menu.js';
import { createRoP3Boot } from '../src/game/rop3/boot.js';
import { createRoP3TitleAdapter } from '../src/ui/rop3/index.js';
import { loadTouchLayouts } from '../src/resources/rop3/touch-layout.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const A3 = path.join(ROOT, 'public', 'assets3');
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const LCD = { W: 240, H: 400, CX: 120, CY: 200 };
const CONTENT = readJson(path.join(A3, 'content.json'));
const TEXTS = (bank, id) => CONTENT.textBanks[bank === 5 ? 't/T_MAINM' : 't/T_SYS'].entries[id] ?? null;
const LAYOUTS = loadTouchLayouts(readJson(path.join(A3, 'shell-records.json')));

function paperReady() {
  const p = createPaperMachine({ inGame: () => false });
  p.changePaperState(0x11);
  return p;
}
const maxFrame = () => 0;

function nativePlan(kind, extra = {}) {
  assert.equal(typeof startconfirm.describeRoP3StartConfirmNative, 'function', 'native confirmation renderer exists');
  return startconfirm.describeRoP3StartConfirmNative({
    kind, mainSel: 0, yesNoSel: kind === 'continue' ? 1 : 0, bgCell: 0, frame: 0,
    paper: paperReady(), cm: { action: 1, cell: 0 }, texts: TEXTS, ...extra,
  }, maxFrame, LCD);
}

test('S15-03 confirm plan keeps the native backdrop, title art and CMEff cursor', () => {
  const plan = nativePlan('continue', { readData: { hasKg: true, floor: 3, roomTitle: 'Hall', charName: 'Kim', timeText: '00:10:05' } });
  const kinds = plan.draws.map((d) => d.kind);
  assert.deepEqual(kinds.slice(0, 4), ['clear', 'sprite', 'udgra', 'sprite'], 'GameMenu_drawDefaultBg backdrop + paper, not a black menu-bg op');
  const title = plan.draws.find((d) => d.kind === 'sprite' && d.sprite === 'TITLE');
  assert.deepEqual([title.action, title.x, title.y, title.flags], [6, 120, 200, 0x12], 'GameMenu_drawBg @0x55adc');
  const titleArt = plan.draws.find((d) => d.kind === 'gbm');
  assert.deepEqual([titleArt.record, titleArt.child, titleArt.x, titleArt.y, titleArt.anchor], ['i/MGR_MM', 4, 10, 120, 9], 'MainMenu_drawTitle @0x6fe70');
  const cursor = plan.draws.find((d) => d.kind === 'sprite' && d.sprite === 'CMEFF');
  assert.deepEqual([cursor.x, cursor.y, cursor.action, cursor.cell, cursor.flags], [80 - 0x23, 283 - 0xb, 1, 0, 0x12], 'MenuFrame_drawCMEff @0x8e8c0');
  assert.ok(!plan.draws.some((d) => d.kind === 'marker'), 'no discarded marker ops');
  assert.ok(!plan.draws.some((d) => d.kind === 'menu-bg'), 'no generic black menu-bg');
});

test('S15-03 read-data preview is the native mode-3 blend at (24,158) 192x50', () => {
  const plan = nativePlan('continue', { readData: { hasKg: true, floor: 3, roomTitle: 'Hall', charName: 'Kim', timeText: '00:10:05' } });
  const blend = plan.draws.find((d) => d.kind === 'fillBlend');
  assert.deepEqual(blend, { kind: 'fillBlend', x: 24, y: 158, w: 192, h: 50, mode: 3, color: 0xdfdfdf, cite: 'DM_FillRectBlendingRGB @0x8e6c8 (w 0xc0 h 0x32 mode 3 0xdfdfdf)' });
  const frame = plan.draws.find((d) => d.kind === 'rectOutline');
  assert.deepEqual([frame.x, frame.y, frame.w, frame.h, frame.color], [26, 160, 188, 46, 0x969087], 'DM_DrawRectRGB @0x8e6f4');
  const bar = plan.draws.find((d) => d.kind === 'rect' && d.color === 0x615a50);
  assert.deepEqual([bar.x, bar.y, bar.w, bar.h], [120, 188, 2, 14], 'DM_FillRectRGB @0x8e71c');
  const texts = plan.draws.filter((d) => d.kind === 'hftext');
  assert.ok(texts.some((d) => d.x === 123 && d.y === 168 && d.text === '3F Hall'), 'floor/room line @0x8e7b4');
  assert.ok(texts.some((d) => d.x === 93 && d.y === 188 && d.text === 'Kim'), 'char name @0x8e838');
  assert.ok(texts.some((d) => d.x === 155 && d.y === 188 && d.text === '00:10:05'), 'time @0x8e878');
});

test('S15-03 selected labels use HF_DrawTextOutline and the body wraps like HF_DrawTextAnchorH2', () => {
  const plan = nativePlan('continue');
  const body = plan.draws.find((d) => d.kind === 'hfwrap');
  assert.deepEqual([body.x, body.y, body.w, body.anchor, body.color], [120, 222, 220, 1, 0x37322a], 'HF_DrawTextAnchorH2 @0x6f25c, wrap W-0x14');
  const yes = plan.draws.find((d) => d.kind === 'hftext' && d.y === 283 && d.x === 80);
  const no = plan.draws.find((d) => d.kind === 'hftext' && d.y === 283 && d.x === 160);
  assert.equal(yes.color, 0xffffff); // _isYesNoLSel = 1 -> 예 selected
  assert.equal(yes.outline, 2, 'HF_DrawTextOutline 5th arg = Text_getTextSize("예") = 2 @0x6e8f8');
  assert.equal(no.color, 0x5f5b54);
  assert.equal(no.outline, undefined);
  // Restart (initial _isYesNoLSel = 0) outlines 아니오 instead.
  const restart = nativePlan('restart');
  const rYes = restart.draws.find((d) => d.kind === 'hftext' && d.y === 283 && d.x === 80);
  const rNo = restart.draws.find((d) => d.kind === 'hftext' && d.y === 283 && d.x === 160);
  assert.equal(rYes.outline, undefined);
  assert.equal(rYes.color, 0x5f5b54);
  assert.equal(rNo.outline, 6, 'Text_getTextSize("아니오") = 6');
  assert.equal(rNo.color, 0xffffff);
});

test('S15-03 RestartQ / RestartSaved / InitComp keep their native geometry', () => {
  const rq = nativePlan('restartQ');
  assert.equal(rq.draws.find((d) => d.kind === 'gbm').child, 4);
  const rqBody = rq.draws.find((d) => d.kind === 'hfwrap');
  assert.deepEqual([rqBody.x, rqBody.y], [120, 195], 'drawYesNoPop(CY-5, ...) @0x8e590');
  const rqLabels = rq.draws.filter((d) => d.kind === 'hftext' && d.y === 265);
  assert.deepEqual(rqLabels.map((d) => d.x), [70, 170], 'dx = 0x32 at CY+0x41');
  const rs = nativePlan('restartSaved');
  assert.ok(rs.draws.some((d) => d.kind === 'hfwrap' && d.y === 193), 'drawOkPop(CY-7, ...) @0x8e42c');
  assert.ok(rs.draws.some((d) => d.kind === 'hftext' && d.x === 120 && d.y === 265), 'OK label at CY+0x41');
  assert.equal(rs.draws.find((d) => d.kind === 'sprite' && d.sprite === 'CMEFF').x, 120 - 0x23);
  const ic = nativePlan('initComp');
  assert.ok(ic.draws.some((d) => d.kind === 'hfwrap' && d.y === 185), 'drawOkPop(CY-0xf, ...) @0x8e384');
});

/* ----------------------- boot.paintStartConfirm ------------------------- */

function bootHarness() {
  const dims = new Map(readJson(path.join(A3, 'manifest.json')).images.map((i) => [i.src, { width: i.width, height: i.height }]));
  const W = 240; const H = 400;
  const ops = [];
  const ctx = {
    canvas: { width: W, height: H }, globalAlpha: 1, fillStyle: '', textBaseline: '', globalCompositeOperation: 'source-over',
    save() {}, restore() {}, translate() {}, scale() {},
    fillRect: (x, y, w, h) => ops.push({ op: 'fillRect', x, y, w, h }),
    drawImage: (img, x, y) => ops.push({ op: 'drawImage', id: img?.__id ?? null, x, y }),
    fillText: (t, x, y) => ops.push({ op: 'fillText', t, x, y }),
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: (data, x, y) => ops.push({ op: 'putImageData', x, y, w: data.width, h: data.height }),
  };
  const renderer = {
    ctx, ops,
    loadImage: async (src) => {
      const d = dims.get(src) ?? { width: 0, height: 0 };
      return { __id: src, width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) };
    },
  };
  return { renderer, ops };
}

test('S15-03 boot.paintStartConfirm paints the native frame over the start backdrop', async () => {
  const { renderer, ops } = bootHarness();
  const boot = await createRoP3Boot({ renderer, fetchJson: async (n) => readJson(path.join(A3, n)), href: 'http://localhost/?game=3', setStatus: () => {} });
  assert.equal(typeof boot.paintStartConfirm, 'function', 'boot owns the native confirmation frame');
  boot.openStartMenu(false);
  boot.openStartConfirm('continue');
  const audit = await boot.paintStartConfirm({
    kind: 'continue', yesNoSel: 1, mainSel: 0, texts: TEXTS,
    readData: { hasKg: true, floor: 3, roomTitle: 'Hall', charName: 'Kim', timeText: '00:10:05' },
  });
  const kinds = audit.audit.map((a) => a.kind);
  assert.deepEqual(kinds.slice(0, 6), ['clear', 'sprite', 'udgra', 'sprite', 'clear', 'clear']);
  assert.equal(audit.audit.find((a) => a.kind === 'gbm').child, 4);
  assert.ok(audit.audit.some((a) => a.kind === 'sprite' && a.sprite === 'CMEFF'));
  assert.ok(audit.audit.some((a) => a.kind === 'hftext' && a.outline === 2), 'selected 예 keeps the native outline');
  assert.ok(audit.audit.some((a) => a.kind === 'hfwrap'), 'body uses the wrapped centred painter');
  // The preview's 565 blend commits exactly its native rect.
  assert.ok(ops.some((o) => o.op === 'putImageData' && o.x === 24 && o.y === 158 && o.w === 192 && o.h === 50),
    'DM_FillRectBlendingRGB @0x8e6c8 blended (24,158) 192x50');
  // No generic shell painter: the backdrop carries the native TITLE/paper art
  // (audit sprite entries above) instead of the old black-only menu-bg plan.
  assert.ok(audit.audit.filter((a) => a.kind === 'sprite').length >= 3, 'TITLE + paper + CMEFF sprites');
  assert.ok(!audit.audit.some((a) => a.kind === 'marker'), 'no discarded marker ops');
});

test('S15-03 the title adapter routes confirm/message paint through the native owner', async () => {
  const calls = [];
  const adapter = createRoP3TitleAdapter({
    ctx: { canvas: { width: 240, height: 400 } },
    touch: () => LAYOUTS,
    content: () => CONTENT,
    assets: () => ({}),
    publish: () => {},
    titleNative: {
      paint: async () => 'title', key: () => 'menu', paintMenu: async () => ({}), resetMenu: () => {},
      paintStart: async () => ({}), openStart: () => {}, startMoved: () => {}, startReady: () => true,
      openConfirm: () => {},
      // The native boot painter awaits art loads even with warm caches; the
      // double keeps one internal await so the tick contract is observable.
      paintConfirm: async (options) => { await new Promise((r) => setTimeout(r, 0)); calls.push(options); return { kind: `rop3-start-${options.kind}-native`, audit: [] }; },
    },
    session: {
      titleHasSave: () => true, titleActivate: () => {}, titleReadData: () => ({ hasKg: false }),
      titleOnPhase: () => {}, titleTouchSfx: () => {},
    },
  });
  adapter.mount();
  adapter.handleKey('OK'); adapter.handleKey('OK'); adapter.handleKey('OK');
  assert.equal(adapter.status().confirmKind, 'continue');
  assert.equal(adapter.paint().kind, 'rop3-start-confirm-native');
  // MainFrame_Render @0x6e654: the owner Render (@0x6e66c) completes before
  // the MissionData_drawPop tail (@0x6e674), so the tick returns the
  // in-flight owner paint and resolves only after it completes.
  const painted = adapter.tick(50);
  assert.equal(typeof painted?.then, 'function', 'confirm tick returns the paintConfirm promise');
  assert.equal(await painted, 1);
  assert.equal(calls.length, 1, 'the confirm frame is painted by titleNative.paintConfirm before the tick resolves');
  assert.equal(calls[0].kind, 'continue');
  assert.equal(calls[0].yesNoSel, 1);
  assert.equal(calls[0].mainSel, 0);
  assert.equal(typeof calls[0].texts, 'function');
});

test('S15-03 keyboard confirmation movement calls startMoved and boot paints cursor action 0', async () => {
  const { renderer } = bootHarness();
  const boot = await createRoP3Boot({
    renderer,
    fetchJson: async (n) => readJson(path.join(A3, n)),
    href: 'http://localhost/?game=3',
    setStatus: () => {},
  });
  let startMovedCalls = 0;
  const adapter = createRoP3TitleAdapter({
    ctx: { canvas: { width: 240, height: 400 } },
    touch: () => LAYOUTS,
    content: () => CONTENT,
    assets: () => ({}),
    publish: () => {},
    titleNative: {
      paint: async () => 'title',
      key: () => 'menu',
      paintMenu: async () => ({}),
      resetMenu: () => {},
      paintStart: async () => ({}),
      openStart: () => {},
      startMoved: () => {
        startMovedCalls += 1;
        boot.startMenuMoved();
      },
      startReady: () => true,
      openConfirm: (kind) => boot.openStartConfirm(kind),
      paintConfirm: async (options) => boot.paintStartConfirm(options),
    },
    session: {
      titleHasSave: () => true,
      titleActivate: () => {},
      titleReadData: () => ({ hasKg: false }),
      titleOnPhase: () => {},
      titleTouchSfx: () => {},
    },
  });
  adapter.mount();
  adapter.handleKey('OK'); adapter.handleKey('OK'); adapter.handleKey('OK');
  assert.equal(adapter.status().phase, 'confirm');
  const initialPaint = await boot.paintStartConfirm();
  const initialCursor = initialPaint.audit.find((a) => a.kind === 'sprite' && a.sprite === 'CMEFF');
  assert.equal(initialCursor.action, 1, 'initial cursor action is 1 (MenuFrame_changeCMCursorEff(0, 1) @0x77258)');
  assert.equal(startMovedCalls, 0);

  // Key 'right': MainMenu_KeyYesNoLR @0x6f4ec calls MenuFrame_changeCMCursorEff(0, 0)
  const keyResult = adapter.handleKey('right');
  assert.equal(keyResult, 'move');
  assert.equal(startMovedCalls, 1, 'MainMenu_KeyYesNoLR @0x6f4ec calls titleNative.startMoved');

  const afterPaint = await boot.paintStartConfirm();
  const afterCursor = afterPaint.audit.find((a) => a.kind === 'sprite' && a.sprite === 'CMEFF');
  assert.deepEqual([afterCursor.action, afterCursor.cell], [0, 0], 'MenuFrame_changeCMCursorEff(0, 0) draws action 0 cell 0');
});
