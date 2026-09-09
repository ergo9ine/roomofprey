/** JOB P2-F5 proof — the pack-2 host follow-up: the hunks the four audit
 *  fix batches could not apply because they did not own the files.
 *  Proves each landed hunk by STATE, PIXELS (software canvas / recorded ops)
 *  or SOURCE PIN of the app.js seam (the pack-2 host cannot execute under
 *  node, so its wiring is pinned to the freshly re-read text — the F1 lane's
 *  own convention — and every runnable half is proven for real).
 *
 *  ids (finding → hunk):
 *   F3 HUNK A    paintRoP2MiniFrame live-word + roomTimer feed; i/IMG_SPACE art
 *   F2 deferred  rop2AdvanceDialogueTap OK-to-complete (EventMgr_keyPressedInTextBox @0x3d230)
 *   F1 deferred1 QuickMenu_OnMsgOpen @0x7090c — the idle '3' quick item-bag surface
 *   F1 deferred2 world-quicksave setPopupMsg RASTER popup (@0x45b40)
 *   F4 hunk      boot.js renderRoom camera-effect wiring (covered / reverse / shake / op18 / overlays)
 *   F4 carveouts op10 @0x3ee08 and op54 @0x3ebdc YIELD, nav re-frozen, stamps regenerated
 *   P2HL-1       cold map loads hold the VM + input until the room paints
 *   P2HL-2       the minigame mount slice counts its MainFrame tick
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parse } from 'acorn';

import { createMiniGame, stepMiniGame, KEY } from '../src/game/rop2/minigames/index.js';
import { describeRoP2MinigameDraw } from '../src/render/rop2/minigame.js';
import { planTimerHud, roP2TimerReadout } from '../src/render/rop2/room.js';
import {
  ROP2_QUICKMENU_TOTAL, ROP2_QM_STATE,
  createRoP2QuickMenu, openRoP2QuickMenu, rop2QuickMenuKey, rop2QuickMenuTap, rop2QuickMenuFrame,
} from '../src/ui/rop2/quickmenu.js';
import { paintRoP2QuickMenu } from '../src/render/rop2/quickmenu.js';
import {
  rop2WorldSavePopupGeom, describeRoP2WorldSavePopupDraw, paintRoP2WorldSavePopup, ROP2_WORLD_SAVE_POPUP,
} from '../src/render/rop2/worldsave.js';
import { cameraFxHidesRoom, planCameraFxOverlays, paintCameraFxOverlay, paintMapDrawEffect } from '../src/render/rop2/effects.js';
import { rop2DpRect } from '../src/game/rop2/cursor2.js';
import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { createRoP2Boot } from '../src/game/rop2/boot.js';
import { loadRoP2Scenario } from '../src/game/rop2/scenario.js';
import { ROP2_PACK } from '../src/game/registry.js';
import { createRoP2CameraFx } from '../src/game/rop2/state2.js';
import { makeSoftwareCanvas, pixelAt, LCD_W, LCD_H } from './rop2-pixel-oracle.mjs';

const ROOT = new URL('../', import.meta.url);
const appSrc = fs.readFileSync(new URL('src/app.js', ROOT), 'utf8');
const bootSrc = fs.readFileSync(new URL('src/game/rop2/boot.js', ROOT), 'utf8');
const vmSrc = fs.readFileSync(new URL('src/game/rop2/vm-rop2.js', ROOT), 'utf8');
const mapsFile = ['public/assets2/maps.json', '.analysis/rop2/assets/maps.json']
  .map((p) => new URL(p, ROOT))
  .map((u) => fs.existsSync(u) ? fs.realpathSync(u) : null)
  .find(Boolean);

const startPlay = (slot, ctx) => stepMiniGame(createMiniGame(slot, ctx), KEY.OK).state;

/* ============================================================ F3 HUNK A === */
test('F5 hunk F3-A — the mini plan rides the LIVE display words and the guarded roomTimer feed', () => {
  const st = startPlay(2, { answer: [1, 2, 3] }); // Digi, straight to PLAY
  assert.equal(st.popup, 'play', 'play tail');
  const fed = describeRoP2MinigameDraw(st, {
    backImgIdx: -1, mapBackImgIdx: -1,
    lcdW: 300, lcdH: 500,
    roomTimer: { remainMs: 65_000, showY: 50 },
  });
  const fill = fed.draws.find((d) => d.op === 'blackFill');
  assert.deepEqual([fill.w, fill.h], [300, 500], 'fills size off the LIVE words, never the baked 240x400');
  const rt = fed.draws.find((d) => d.op === 'roomTimer');
  assert.ok(rt && rt.cells.length > 0, 'the play tail carries the drawTimer(1) cells once the host feeds env.roomTimer');
  assert.deepEqual(rt.cells, planTimerHud({ readout: roP2TimerReadout(65_000), showY: 50, lcdW: 300 }), 'cells = planTimerHud on the fed device');
  const starved = describeRoP2MinigameDraw(st, { backImgIdx: -1, mapBackImgIdx: -1 });
  assert.deepEqual(starved.draws.find((d) => d.op === 'roomTimer').cells, [], 'no env feed → cells [] (painter degrades, never fails)');
  assert.deepEqual([starved.draws.find((d) => d.op === 'blackFill').w, starved.draws.find((d) => d.op === 'blackFill').h], [240, 400], 'no live words → documented reference fallback');
  // app.js seam pins: the F3 guard set is the paintRoP2RoomTimerHud one.
  assert.match(appSrc, /let miniRoomTimer = null;/, 'HUNK A applied in paintRoP2MiniFrame');
  assert.match(appSrc, /t\.loaded === true && t\.limitMs > 0 && Number\.isFinite\(showY\)/, 'the @0x45124/@0x45140/@0x4514c guard trio');
  assert.match(appSrc, /lcdW: canvas\.width,\s*\n\s*lcdH: canvas\.height,\s*\n\s*roomTimer: miniRoomTimer,/, 'live words + feed into describeRoP2MinigameDraw');
  assert.match(appSrc, /recordNames\.add\('i\/IMG_SPACE'\);/, 'the drawUI softkey pair art rides ensureRoP2MiniArt');
  assert.match(appSrc, /recordNames\.add\('i\/IMG_TIMER'\);/, 'the roomTimer countdown strip rides ensureRoP2MiniArt (S13-04 @0x45140)');
});

/* ========================================================= F2 OK-to-complete === */
test('F5 hunk F2 — OK-to-complete: the tap returns reveal BEFORE paging, the caller maps it', () => {
  const fn = appSrc.slice(appSrc.indexOf('function rop2AdvanceDialogueTap'));
  const body = fn.slice(0, fn.indexOf('\n    }'));
  const skippingAt = body.indexOf("return 'skipping'");
  const revealAt = body.indexOf("rop2.completeDialogueReveal() === 'reveal'");
  const pageAt = body.indexOf('syncRoP2DialoguePaging(live)');
  assert.ok(skippingAt >= 0 && revealAt > skippingAt && pageAt > revealAt,
    'order: skipping guard → OK-to-complete swallow (@0x3d230/@0x3d270) → page/close rule');
  assert.match(body, /canvas\.dataset\.rop2DialogueReveal = 'completed';\s*\n\s*return 'reveal';/, 'reveal verdict published');
  assert.match(appSrc, /tap === 'page' \? 'advance-page' : tap === 'reveal' \? 'advance-reveal' : 'advance'/, 'the single caller maps the verdict');
  // boot owns the cursor jump arm and exports it (record claim verified):
  assert.match(bootSrc, /function completeDialogueReveal\(\)/, 'boot-side arm');
  assert.match(bootSrc, /\n\s+completeDialogueReveal,\r?\n/, 'boot.js exports completeDialogueReveal');
  // The 50 ms pump still repaints the per-glyph reveal (advanceRoomTick returns
  // revealMoved — the pump's `advanced &&` chain repaints on a landed glyph).
  // S04-V01 (round 2) joined the same final return with the op18 latch flag
  // (the second Map_EffdrawMap pass paints on every render frame):
  assert.match(bootSrc, /return advanceObserved\(plans\) \|\| effectOn \|\| revealMoved;/,
    'the glyph tick feeds the repaint rule');
});

/* ==================================================== F1 deferred-1 QuickMenu === */
// Round-2 parity rewrite: these pins now follow the native element (the full
// Unicorn replay lives in tests/rop2-parity-items-menus.test.js). The old
// pins asserted port inventions — a cursor seeded from the armed slot (native
// keeps the stale _quick[1] @0x7097c), command sel 0 (setSelMenu [sp]=1
// @0x709c8), commands firing on the key (native: [7]=1 @0x708e8, run by the
// next Render @0x70e74) and a tapped cell jumping the cursor (native: it sets
// _iQuickLoopCnt @0x6eac0, Quick_checkLoop @0x6e8f4 steps once per frame).
const qmContent = { items: [{ id: 7, mix: [-1, -1, -1], disAsm: 0 }, { id: 11, mix: [-1, -1, -1], disAsm: -1 }, { id: 25, mix: [-1, -1, -1], disAsm: -1 }], recipes: [], disassembly: [{ id: 0, slots: [11, -1, -1] }] };
const qmWorld = (over = {}) => ({
  bag: [7, 11, 25, -1, -1, -1, -1, -1, -1, -1, -1, -1], roster: [3], content: qmContent,
  cursor: { type: 0, mot: 0, itemType: -1, slot: -1, shown: 1 }, useData: [-1, -1, 0], hero: 0, ...over,
});
const qmOpen = (over) => { const st = createRoP2QuickMenu(); assert.equal(openRoP2QuickMenu(st, qmWorld(over), 1), true); return st; };

test('F5 hunk F1-1 — Open: OnMsgOpen(1) @0x7090c enters the bag, command sel 1, total 2|3', () => {
  const st = qmOpen();
  assert.equal(st.q[5], ROP2_QM_STATE.inven, 'QuickMenu_setState(1,1) @0x709e0: bag first');
  assert.equal(st.q[1], 0, 'no armed item (-1 @0x7097c) → setItemCursor(bag[0], 0) + [1]=0 @0x70a50');
  assert.deepEqual(st.menu, { sel: 1, total: 3 }, 'enableChars>0 → 3 commands, sel 1 (@0x709b8/@0x709c8)');
  const st2 = createRoP2QuickMenu();
  st2.q[1] = 5;
  openRoP2QuickMenu(st2, qmWorld({ roster: [], cursor: { type: 1, mot: 0, itemType: 25, slot: 2, shown: 1 } }));
  assert.equal(st2.menu.total, 2, 'no passable char → 2 commands (@0x709b4)');
  assert.equal(st2.q[1], 5, 'an armed cursor keeps the stale _quick[1] (@0x7097c skips the reset)');
  assert.equal(openRoP2QuickMenu(createRoP2QuickMenu(), qmWorld({ cursor: { type: 2, mot: 0, itemType: -1, slot: -1, shown: 1 } })), false, 'the foot cursor refuses (@0x7093c)');
});

test('F5 hunk F1-1 — InvenKey @0x6fb94: L/R over 12, UP→MAIN only from a filled slot, OK/CLR arm+close', () => {
  const st = qmOpen();
  rop2QuickMenuKey(st, -4);
  assert.equal(st.q[1], 1, 'RIGHT +1');
  rop2QuickMenuKey(st, -3); rop2QuickMenuKey(st, -3);
  assert.equal(st.q[1], ROP2_QUICKMENU_TOTAL - 1, 'LEFT wraps 0 → 11 (shiftCurSel3)');
  rop2QuickMenuKey(st, -1);
  assert.equal(st.q[5], ROP2_QM_STATE.inven, 'UP from an EMPTY slot is eaten @0x6fce8');
  st.q[1] = 0;
  const out = rop2QuickMenuKey(st, -5);
  assert.equal(out.left, true, 'OK = changeItem + Close (@0x6fd24 → @0x6f958)');
  assert.deepEqual([st.cursor.type, st.cursor.itemType, st.useData[0]], [1, 7, 7], 'the world cursor arms bag[0]');
  const st3 = qmOpen();
  rop2QuickMenuKey(st3, -1);
  assert.equal(st3.q[5], ROP2_QM_STATE.main, 'UP from a filled slot → setState(0,0) @0x6fd60');
});

test('F5 hunk F1-1 — MainKey @0x70778: OK only latches [7]; the next Render runs the command', () => {
  const st = qmOpen();
  rop2QuickMenuKey(st, -1);
  rop2QuickMenuKey(st, -5);
  assert.deepEqual([st.q[5], st.q[7]], [ROP2_QM_STATE.main, 1], 'OK: initFrame + [7]=1 @0x708e0');
  rop2QuickMenuFrame(st);
  assert.equal(st.q[5], ROP2_QM_STATE.merge, 'sel 1 (조합) → setState(2,0) inside Render @0x71090');
  rop2QuickMenuKey(st, -2);
  assert.equal(st.q[5], ROP2_QM_STATE.main, 'MergeKey DOWN → setState(0,0) @0x6f9f0');
  rop2QuickMenuKey(st, -3);
  assert.equal(st.menu.sel, 0, 'keyLeftRight over the command total');
  rop2QuickMenuKey(st, -5); rop2QuickMenuFrame(st);
  assert.deepEqual(st.bag.slice(0, 3), [11, 25, 11], '분해: processItemDisAsm(mode 1) removes the slot and inserts the outputs');
  assert.equal(st.notifyItem, 11, 'the notify shows output 0 (@0x57ee0)');
  assert.equal(rop2QuickMenuKey(st, -5).left, true, 'OK on the finished notify closes (@0x70bec)');
});

test('F5 hunk F1-1 — PassKey @0x6f750: -3 steps the item FORWARD (only 4 steps back), OK gives to the char', () => {
  const st = qmOpen({ roster: [3, 6] });
  rop2QuickMenuKey(st, -1); rop2QuickMenuKey(st, -4); rop2QuickMenuKey(st, -5); rop2QuickMenuFrame(st);
  assert.equal(st.q[5], ROP2_QM_STATE.pass, 'sel 2 (전달) → setState(3,0) @0x71080');
  rop2QuickMenuKey(st, -2);
  assert.equal(st.q[0], 1, 'DOWN walks the char row');
  rop2QuickMenuKey(st, -3);
  assert.equal(st.q[1], 1, '@0x6f8cc cmp r0,#0x34: the -3 arrow maps to -4 (+1)');
  const out = rop2QuickMenuKey(st, -5);
  assert.equal(out.left, true);
  assert.deepEqual([st.useData[0], st.useData[2]], [11, 6], 'changeItem(bag[1]) + GameData_setUseChar(_enAbledCharIdx[1])');
});

test('F5 hunk F1-1 — touch @0x6e96c: the tap waits for the Render; side cells scroll one slot per frame', () => {
  const st = qmOpen();
  assert.equal(rop2QuickMenuTap(st, 26 + 21 * 2 + 10, 202), true, 'MainFrame_setTouchPoint parks the point');
  assert.equal(st.q[1], 0, 'nothing moves before the Render');
  rop2QuickMenuFrame(st);
  assert.deepEqual([st.loop, st.q[1]], [-2, 0], 'cell k=3 → _iQuickLoopCnt = k-5 @0x6eac0');
  rop2QuickMenuFrame(st); rop2QuickMenuFrame(st);
  assert.deepEqual([st.loop, st.q[1]], [0, 10], 'two Quick_checkLoop steps (-3 each)');
  rop2QuickMenuTap(st, 26 + 21 * 4 + 10, 202); rop2QuickMenuFrame(st);
  assert.equal(st.open, false, 'the centre cell posts OK (@0x6ed2c) → select + Close');
});

test('F5 hunk F1-1 — the QuickMenu leaves derive from _lcdG and the painter rasterises them', () => {
  const st = qmOpen({ lcd: { cx: 160, cy: 240, w: 320, h: 480 } });
  const { draws } = rop2QuickMenuFrame(st);
  const firstCell = draws.find((d) => d[0] === 'rrect');
  assert.deepEqual(firstCell.slice(1, 3), [160 - 0x5e, 240 - 0x10 + 6 + 2], 'x0 = CX−0x5e, row y = CY−0x10+6+2 (@0x70d7c)');
  const canvasSw = makeSoftwareCanvas(LCD_W, LCD_H);
  const st2 = qmOpen();
  const audit = paintRoP2QuickMenu(canvasSw.ctx ?? canvasSw.getContext('2d'), rop2QuickMenuFrame(st2).draws, {});
  assert.ok(audit.fills > 20 && audit.cancel, 'fills + the drawCancel band land without art');
});

function recordingCtx() {
  const log = [];
  const state = { fillStyle: '#000', globalAlpha: 1, strokeStyle: '', lineWidth: 1 };
  const ctx = {
    save: () => log.push(['save']), restore: () => log.push(['restore']),
    beginPath: () => {}, fill: () => {}, stroke: () => {}, roundRect: () => {}, rect: () => {},
    fillRect: (x, y, w, h) => log.push(['fillRect', x, y, w, h, state.fillStyle, state.globalAlpha]),
    strokeRect: (x, y, w, h) => log.push(['strokeRect', x, y, w, h, state.strokeStyle]),
    drawImage: (img, x, y) => log.push(['drawImage', img?.__child ?? 'surface', x, y]),
    fillText: (t, x, y) => log.push(['fillText', t, x, y]),
  };
  Object.defineProperty(ctx, 'fillStyle', { get: () => state.fillStyle, set: (v) => { state.fillStyle = v; } });
  Object.defineProperty(ctx, 'strokeStyle', { get: () => state.strokeStyle, set: (v) => { state.strokeStyle = v; } });
  Object.defineProperty(ctx, 'globalAlpha', { get: () => state.globalAlpha, set: (v) => { state.globalAlpha = v; } });
  Object.defineProperty(ctx, 'lineWidth', { get: () => state.lineWidth, set: (v) => { state.lineWidth = v; } });
  Object.defineProperty(ctx, 'textBaseline', { get: () => '', set: () => {} });
  return { ctx, log };
}

test('F5 hunk F1-1 — the app.js seams: key, cell, modal ownership, pump gate and paint (source pins)', () => {
  assert.match(appSrc, /if \(key === '3'\) return rop2OpenQuickMenu\(\);/, "the idle '3' opens the bag (no more consume-key:3)");
  assert.doesNotMatch(appSrc, /return 'consume-key:3'/, 'no consume-into-nothing left for 3');
  assert.match(appSrc, /if \(code === 0x33\) return rop2OpenQuickMenu\(\);/, 'the quick-row cell 3 opens it via KeyProc');
  assert.match(appSrc, /if \(rop2Qm\.open\) \{[\s\S]*?rop2QmNativeKeyForEvent/, 'the keydown hands the frame to QuickMenu_KeyPressed');
  assert.match(appSrc, /const parked = rop2QuickMenuTap\(rop2Qm, lx, ly\);/, 'the tap parks for checkTouchPoint');
  assert.match(appSrc, /\} else if \(rop2Qm\.open\) \{[\s\S]*?rop2\.advanceRoomTick\(\)/, 'pump: no GameSlice under the element, the drawMap cell walk stays');
  assert.match(appSrc, /if \(!rop2Qm\.open\) paintRoP2RoomTimerHud\(\);/, 'drawTimer never runs under the replacing element');
  assert.match(appSrc, /paintRoP2QuickMenuPanel\(\);/, 'the panel paints every frame while open');
});

/* ============================================== F1 deferred-2 world save === */
test('F5 hunk F1-2 — the setPopupMsg raster: @0x613ac frame on LIVE words, fail closed, 7-band frame + centred text', () => {
  const f = rop2WorldSavePopupGeom(240, 400);
  assert.deepEqual({ x: f.x, y: f.y, w: f.w, h: f.h }, { x: 80, y: 190, w: 0x50, h: 19 }, '(lcdW−0x50)>>1, (lcdH−19)>>1 — @0x61404/@0x6140c, 15·rows+4 @0x613dc');
  const f2 = rop2WorldSavePopupGeom(320, 480);
  assert.deepEqual([f2.x, f2.y], [120, 230], 'derives, never bakes');
  assert.throws(() => rop2WorldSavePopupGeom(2.5, 400), /live lcd words/);
  assert.throws(() => describeRoP2WorldSavePopupDraw({ text: '', lcdW: 240, lcdH: 400 }), /text required/);
  const { ctx, log } = recordingCtx();
  const painted = paintRoP2WorldSavePopup(ctx, { text: '저장중', id: ROP2_WORLD_SAVE_POPUP.busyId }, {}, 240, 400);
  assert.equal(painted.geom.w, 240, 'QuikSave_Render 0x46618-0x46648 draws full-width banner w=lcdW (240)');
  assert.equal(painted.geom.h, 40, 'QuikSave_Render 0x4661c draws 40px banner (h=40)');
  assert.equal(painted.geom.x, 0, 'QuikSave_Render 0x46624 draws banner at x=0');
  assert.equal(painted.geom.y, 177, 'QuikSave_Render 0x46634 draws banner at CY-23 (177)');
  const bands = log.filter((e) => e[0] === 'fillRect');
  assert.equal(bands.length, 7, 'the popup frame is the 7-row band (drawFrame @0x62784)');
  assert.ok(log.some((e) => e[0] === 'fillText' && e[1] === '저장중'), 'T_SYS[14] centered text at y+4');
  assert.match(appSrc, /function paintRoP2WorldSavePopupHud\(\)[\s\S]*?dataset\.rop2WorldSave[\s\S]*?paintRoP2WorldSavePopup\(renderer\.ctx/, 'the raster hangs off dataset.rop2WorldSave while the modal stands');
  assert.match(appSrc, /paintRoP2WorldSavePopupHud\(\);\n\s*\/\/ \[p2-F5\] F1 deferred-1|paintRoP2WorldSavePopupHud\(\);/, 'wired into rop2PaintFrame');
});

test('S06-19: QuikSave_Render @0x465e4 draws full-width 40px banner at (0, 177, 240, 40) rather than internal 80x19 message element', () => {
  // QuikSave_Render @0x465e4:
  // 0x4661c: mov r3, #0x28 (h = 40)
  // 0x46624: mov r0, #0 (x = 0)
  // 0x46634: sub r1, r1, #0x17 (y = CY - 23 = 177)
  // 0x4663c: mov ip, #0x50 (alpha = 80%)
  // 0x46648: bl #0x62520 MenuFrame_drawPopupFrame_XYWH
  // 0x46650: bl #0x62f58 MenuFrame_drawPopupOnlyMsg (text at 120, 194)
  const plan = describeRoP2WorldSavePopupDraw({ text: '저장중', lcdW: 240, lcdH: 400 });
  assert.deepEqual(plan.frame, { x: 0, y: 177, w: 240, h: 40, style: 1, alphaPct: 80 });
  const frameOp = plan.draws.find((d) => d.kind === 'popup-frame');
  assert.deepEqual(frameOp, { kind: 'popup-frame', x: 0, y: 177, w: 240, h: 40, style: 1, alphaPct: 80 });
  const textOp = plan.draws.find((d) => d.kind === 'text');
  assert.deepEqual(textOp, { kind: 'text', x: 120, y: 194, color: '#ffffff', mode: 'center', strWidth: 1000, text: '저장중' });
});

/* ================================================== F4 renderRoom wiring === */
test('F5 hunk F4-wiring — covered hides the room: the WHOLE LCD is black (native clear @0x5f188 + early return @0x5f144)', () => {
  const camFx = createRoP2CameraFx();
  camFx.covered = 1;
  assert.equal(cameraFxHidesRoom(camFx), true, 'Map_drawMap @0x5f13c early-return mirror');
  const ops = planCameraFxOverlays(camFx, { lcdW: LCD_W, lcdH: LCD_H, showBox: [0, 90, LCD_W, 220] });
  // [parity-room-camera] Map_drawMap clears the FULL LCD black
  // (DM_FillRectRGB(0,0,_lcdG+0x4c,_lcdG+0x4e,0) @0x5f15c-0x5f188) and then
  // returns under [camera+0x2d] (@0x5f13c-0x5f144): no show-box/DP-box fill.
  assert.deepEqual(ops.map((o) => [o.kind, o.box]), [['covered', [0, 0, LCD_W, LCD_H]]], 'covered = the full live LCD, nothing else');
  const lcd = makeSoftwareCanvas(LCD_W, LCD_H);
  lcd.ctx.fillStyle = '#ffffff'; lcd.ctx.fillRect(0, 0, LCD_W, LCD_H);
  for (const op of ops) paintCameraFxOverlay(lcd.ctx, op);
  assert.deepEqual(pixelAt(lcd.px, LCD_W, 5, 60), [0, 0, 0, 255], 'inside the map band: black');
  assert.deepEqual(pixelAt(lcd.px, LCD_W, 5, 10), [0, 0, 0, 255], 'above showY: black too (the full-LCD clear)');
  // Cover-in (state 6) mid-ramp @0x5fe18: ONE black region from the edge the
  // [camera+0x2b] byte names (0 = top @0x600e8), extent = [+0x27] * step,
  // step = idiv(showH, arm count) @0x5ca10 (dir <= 1).
  const mid = createRoP2CameraFx();
  mid.state = 6; mid.count = 3; mid.progress = 0; mid.coverSpeed = 0; mid.coverArmCount = 10;
  const midOps = planCameraFxOverlays(mid, { lcdW: LCD_W, lcdH: LCD_H, showBox: [0, 90, LCD_W, 220] });
  assert.equal(midOps.length, 1);
  assert.deepEqual([midOps[0].kind, midOps[0].exact, midOps[0].box], ['cover', true, [0, 90, LCD_W, 66]], 'extent 3 * (220/10 = 22) from the top of the show rect');
  const lcd2 = makeSoftwareCanvas(LCD_W, LCD_H);
  lcd2.ctx.fillStyle = '#ffffff'; lcd2.ctx.fillRect(0, 0, LCD_W, LCD_H);
  for (const op of midOps) paintCameraFxOverlay(lcd2.ctx, op);
  assert.deepEqual(pixelAt(lcd2.px, LCD_W, 120, 100), [0, 0, 0, 255], 'inside the covered band: solid black (DM_FillRectRGB)');
  assert.deepEqual(pixelAt(lcd2.px, LCD_W, 120, 200), [255, 255, 255, 255], 'below the band: untouched');
});

test('F5 hunk F4-wiring — flash parity, tone over the live box, op18 invert flips map pixels', () => {
  const flash = createRoP2CameraFx();
  flash.state = 3; flash.count = 4; flash.flashMode = 1; // even frame @0x5ff34 tst #1
  const ops = planCameraFxOverlays(flash, { lcdW: LCD_W, lcdH: LCD_H, showBox: rop2DpRect(LCD_W, LCD_H) });
  const lcd = makeSoftwareCanvas(LCD_W, LCD_H);
  for (const op of ops) paintCameraFxOverlay(lcd.ctx, op);
  assert.deepEqual(pixelAt(lcd.px, LCD_W, 3, 51), [255, 255, 255, 255], 'white flash, even count');
  flash.count = 5;
  assert.equal(planCameraFxOverlays(flash, { lcdW: LCD_W, lcdH: LCD_H }).length, 0, 'odd frames paint NOTHING (the exact tst #1 parity)');
  const tone = createRoP2CameraFx();
  tone.state = 18; tone.tone = { on: 1, alpha: 0x80, color: 0x00102040 };
  const toneOps = planCameraFxOverlays(tone, { lcdW: LCD_W, lcdH: LCD_H });
  assert.equal(toneOps[0].kind, 'tone');
  assert.equal(toneOps[0].exact, true, 'tone @0x6045c: DM_FillRectAlphaRGB with the PERCENT [camera+0x3e] (byte-decoded)');
  assert.equal(toneOps[0].alphaPct, 0x80, 'the percent slot carries [camera+0x3e] verbatim');
  const lcd3 = makeSoftwareCanvas(8, 8);
  lcd3.ctx.fillStyle = '#ffffff'; lcd3.ctx.fillRect(0, 0, 8, 8);
  paintCameraFxOverlay(lcd3.ctx, toneOps[0]);
  const [r2, g2, b2] = pixelAt(lcd3.px, 8, 2, 2);
  assert.ok(r2 < 255 && g2 < 255, `tint dims (got ${r2},${g2},${b2})`);
  const lcd4 = makeSoftwareCanvas(4, 4);
  for (let i = 0; i < 16; i += 1) lcd4.ctx.fillStyle = '#123456', lcd4.ctx.fillRect(i % 4, (i / 4) | 0, 1, 1);
  const audit = paintMapDrawEffect(lcd4.ctx, { on: true, kind: 17, param: 0x00ff }, 4, 4);
  assert.equal(audit.overlay, 'mapDrawEffect-invert');
  assert.deepEqual(pixelAt(lcd4.px, 4, 0, 0), [0xed, 0xcb, 0xa9, 255], 'opaque 565-domain invert of the map (armed param 0x00ff)');
});

test('F5 hunk F4-wiring — boot.js renderRoom calls the wiring in Map_drawMap order', () => {
  assert.match(bootSrc, /const camFx = session\.camFx;/, 'the session-side camera block is read directly (like mapDelete/mapFade)');
  assert.match(bootSrc, /const roomHidden = mapDeleted \|\| cameraFxHidesRoom\(camFx\);/, '(a) covered hides the room body like mapDeleted');
  assert.match(bootSrc, /reverse: camFx\?\.reverse \?\? 0,\s*\n\s*shakeX: camFx\?\.shakeX \?\? 0,\s*\n\s*shakeY: camFx\?\.shakeY \?\? 0,/, '(b) planRoomSprites takes the camera transform');
  // [parity-room-camera] op18 Map_EffdrawMap re-blits the map image (blend =
  // kind, alpha = param, show-rect clipped @0x5e7dc) and redraws the objects
  // with that effect (@0x5e8e4) — AFTER Map_drawMap (EventMgr_Render
  // @0x3fbb8 → @0x3fbbc), behind its own covered/deleted guards.
  assert.match(bootSrc, /if \(!roomHidden && mapDrawEffect\?\.on && bgCanvas\) \{/, '(c) op18 behind the native guards');
  assert.match(bootSrc, /effect: \{ blend: kind, alpha255 \},/, '(c) op18 redraws the objects with effect = kind');
  // The overlays run INSIDE Map_drawMap on the MAP SHOW RECT [camera+8..0xe]
  // (flash @0x5ff5c-0x5ff70), skipped by the @0x5f144 early return.
  assert.match(bootSrc, /if \(!roomHidden\) \{\s*\n\s*const overlayOps = planCameraFxOverlays\(camFx, \{\s*\n\s*lcdW, lcdH, showBox, camera: cameraWords,/, '(d) overlays on the live show rect + camera words');
  const overlayAt = bootSrc.indexOf('planCameraFxOverlays(camFx');
  const fadeAt = bootSrc.indexOf('mapFade: { level: session.mapFade.level');
  const op18At = bootSrc.indexOf('mapDrawEffect?.on && bgCanvas');
  const evtAt = bootSrc.indexOf('const fxPlans = planEffectSlots');
  assert.ok(overlayAt < fadeAt && fadeAt < op18At && op18At < evtAt, 'order: Map_drawMap overlays (incl. the state-16 fade @0x5fc0c) → op18 → EvtSpr');
  assert.match(bootSrc, /if \(cameraFxHidesRoom\(session\.camFx\)\) return revealMoved;/, 'advanceRoomTick: covered early-returns before the object walk too (@0x5f13c precedes @0x5fc0c, reveal ledger independent)');
});

/* ================================================ F4 carve-outs removed === */
function quickSession() {
  const scenario = loadRoP2Scenario(JSON.parse(fs.readFileSync(mapsFile, 'utf8')));
  const maps = [...scenario.byScene.values()].map((scene) => ({ ...scene, id: scene.sceneId }));
  const imageDimensions = new Map();
  for (const scene of maps) if (!imageDimensions.has(scene.imageId)) imageDimensions.set(scene.imageId, { w: 275, h: 206 });
  const s = new RoP2GameSession({ maps, sprites: [], imageDimensions, gamePack: ROP2_PACK, clearCount: 0, rng: () => () => 0 });
  s.loadMap(0);
  let guard = 0;
  while (!s.error && guard++ < 800) {
    if (s.wait === 'yield' || s.wait === 'screenFx' || s.wait === 'delay') s.tick(); // [vm-parity] op10 = native delay
    else if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'select') s.respondSelect(0);
    else if (s.wait === 'popup') s.dismissPopup();
    else break;
  }
  return s;
}
const runOp = (session, opcode, operands) => {
  const ins = { opcode, operands: Uint8Array.from(operands), offset: 0 };
  return session.execute({ id: 0, pc: 0, instructions: [ins] }, ins);
};

test('F5 hunk F4-carve — op10 yields one frame and op54 blocks on its native ramp even under skip', (t) => {
  if (!mapsFile) return t.skip('RoP2 corpus not staged');
  const s = quickSession();
  s.skipping = false;
  assert.equal(runOp(s, 10, [5]), 0, 'op10 @0x3ee24 → @0x3eb4c → return 0');
  // [vm-parity] The park is the tickMovie case-10 DELAY (@0x3df9c-0x3dfb4:
  // [ev+4]-- per event frame, busy while > 0): op10[5] resumes on frame 5.
  assert.equal(s.wait, 'delay', 'the park is the [ev+4] delay counter');
  assert.equal(s.game.pendingMap, 5, 'the storeInterp4 latch still lands');
  for (let f = 1; f <= 4; f += 1) {
    s.tick();
    assert.equal(s.wait, 'delay', `frame ${f}: [ev+4] = ${5 - f} > 0 keeps the script parked`);
  }
  s.tick();
  assert.notEqual(s.wait, 'delay', 'frame 5: [ev+4] reaches 0 → not busy → the script resumes (no hang)');
  s.skipping = true;
  assert.equal(runOp(s, 54, [1, 0, 5]), 0, 'op54 clears [em+0x17] (@0x3ebe8) BEFORE the epilogue → 0 even while skipping');
  assert.equal(s.skipping, false, 'op54 cancels the skip flag');
  assert.equal(s.wait, 'screenFx', 'tickMovie case 54 parks on Map_isEffOn');
  assert.deepEqual(s.mapFade, { level: 100, step: 236, busy: true, dir: 1, param: 5 });
  let fadeFrames = 0;
  while (s.mapFadeWait) {
    assert.ok(fadeFrames++ < 10, 'op54[1,0,5] ramp terminates');
    s.tick();
  }
  // [vm-parity] 80,60,40,20,0,-20→finish = six procCamera steps, and the
  // step that clears [camera+0x2c] still returns busy (tickMovie @0x3dff0
  // `bl Map_procCamera; mov r0,#1`): the script resumes on frame SEVEN.
  assert.equal(fadeFrames, 7, 'six native ramp frames + the Map_isEffOn==0 resume frame');
  // The carve-out comments must be GONE (the documented move-back arms restored):
  assert.doesNotMatch(vmSrc, /DELIBERATE CARVE-OUT from p2a-effect-ops-return-1/);
  // The frozen door-walk contract re-froze around the yield (drain before op46):
  const navSrc = fs.readFileSync(new URL('tests/rop2-nav.test.js', ROOT), 'utf8');
  assert.match(navSrc, /assert\.equal\(s\.inspect\(4\), true\);\s*\n\s*drain\(s, \{ picks: \[\] \}\);\s*\n\s*const transition/, 'rop2-nav G1: drain the op54 frame, THEN assert op46');
});

/* ============================================ P2-HOST-LIFECYCLE (P2HL-1/2) === */
// P2HL-1: a cold map load must not advance the VM (or take input) before
// the room paints. Natively the handoff is one synchronous loader frame
// (LoadFrame_Process @0x5b7dc → GameFrame_changeLoadRes @0x44c2c →
// Map_loadMap @0x60f60 → Map_loadMapImage @0x5dcf4 → GM_LoadImage @0x4c18c,
// all inside the counted MainFrame frame @0x5bf9c) and the entry wait first
// resumes on a later GameFrame frame — which also renders.
// P2HL-2: the minigame mount slice counts its MainFrame tick. The frame
// after the opcode-0x14 tick is the loadWhat-6 loader frame
// (LoadFrame_Process @0x5b760 → MiniGame_LoadRes @0x68810), counted at the
// MainFrame head (@0x5bfa4-0x5bfb4) like every frame.
const p2hlAssets = new URL('public/assets2/', ROOT);
const p2hlHaveBoot = ['manifest.json', 'maps.json', 'sprites.json', 'font.json']
  .every((name) => fs.existsSync(new URL(name, p2hlAssets)));

/** Boot renderer with a COLD room-image cache: every mt/IMG_M_* loadImage
 *  stays pending until release() (the browser cache miss / throttle), while
 *  UI banks resolve at once. The 2D stub is the apk-regression one. */
function makeP2hlColdRenderer() {
  const manifest = JSON.parse(fs.readFileSync(new URL('manifest.json', p2hlAssets), 'utf8'));
  const dims = new Map(manifest.images.map((image) => [image.src, { width: image.width, height: image.height }]));
  const roomSrcs = new Set();
  for (const record of manifest.records) {
    if (typeof record.name === 'string' && record.name.startsWith('mt/IMG_M_')) {
      for (const id of (record.imageIds ?? [])) {
        const image = manifest.images.find((entry) => entry.id === id);
        if (image) roomSrcs.add(image.src);
      }
    }
  }
  const ops = [];
  const ctx = {
    canvas: { width: 240, height: 400 },
    globalAlpha: 1, fillStyle: '', textBaseline: '',
    save() {}, restore() {}, translate() {}, scale() {}, setTransform() {},
    beginPath() {}, rect() {}, fill() {},
    fillRect(x, y, w, h) { ops.push(['fillRect', x, y, w, h, this.fillStyle, this.globalAlpha]); },
    drawImage(image, x, y) { ops.push(['drawImage', image?.__id ?? '', x, y]); },
    fillText(text, x, y) { ops.push(['fillText', text, x, y]); },
    getImageData(x, y, w, h) {
      return { width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4) };
    },
    putImageData(image, x, y) { ops.push(['putImageData', x, y, image.width, image.height]); },
  };
  let released = false;
  const waiters = [];
  const renderer = {
    ctx,
    loadImage(src) {
      const dim = dims.get(src) ?? { width: 1, height: 1 };
      const img = {
        __id: src, width: dim.width, height: dim.height,
        px: new Uint8ClampedArray(dim.width * dim.height * 4),
      };
      if (released || !roomSrcs.has(src)) return Promise.resolve(img);
      return new Promise((resolve) => waiters.push(() => resolve(img)));
    },
  };
  const release = () => { released = true; for (const wake of waiters.splice(0)) wake(); };
  const fetchJson = async (name) => JSON.parse(fs.readFileSync(new URL(name, p2hlAssets), 'utf8'));
  return { renderer, fetchJson, release, ops };
}

test('P2HL-1 — a cold map load holds the VM and input until the room paints', async (t) => {
  if (!p2hlHaveBoot) return t.skip('RoP2 boot assets not staged');
  const { renderer, fetchJson, release } = makeP2hlColdRenderer();
  const boot = await createRoP2Boot({ renderer, fetchJson, href: 'http://localhost/?game=2', setStatus: () => {} });
  // Title → New Game: the loader handoff parks the entry synchronously...
  boot.enterScene(boot.pack2.scenario.firstSceneId);
  assert.equal(boot.session.mapId, 0);
  assert.equal(boot.session.wait, 'yield');
  // ...and the paint gate starts CLOSED (the room cannot paint yet).
  assert.equal(boot.isScenePaintPending(), true, 'enterScene holds ticks until the first paint');
  // Scene 0 paints through the map-delete arm (no room image awaited): the
  // completed paint opens the gate — the next 50 ms frame may tick.
  await boot.renderRoom();
  assert.equal(boot.isScenePaintPending(), false, 'the settled room ticks');
  // The op46 arm: the session moved in-engine (boot not yet synced).
  boot.session.enterMap(1);
  assert.equal(boot.session.mapId, 1);
  assert.equal(boot.isScenePaintPending(), true, 'an in-engine map change holds ticks before its paint');
  // The cold paint pends on mt/IMG_M_01: the entry wait must not advance
  // while it is unresolved (natively the loader frame owns this window).
  const held = { wait: boot.session.wait, frames: boot.session.gameFrameCount, play: boot.session.game.playTimeMs };
  let settled = false;
  const paint = boot.renderRoom().then((room) => { settled = true; return room; }, (error) => { settled = true; throw error; });
  await new Promise((resolve) => { setTimeout(resolve, 30); });
  assert.equal(settled, false, 'the room paint is still blocked on the cold image');
  assert.equal(boot.isScenePaintPending(), true, 'the gate stays closed while the image is unresolved');
  assert.deepEqual(
    { wait: boot.session.wait, frames: boot.session.gameFrameCount, play: boot.session.game.playTimeMs },
    held,
    'no VM frame ran during the load window',
  );
  release();
  await paint;
  assert.equal(boot.session.mapId, 1);
  assert.equal(boot.isScenePaintPending(), false, 'the painted room resumes on the next frame');
  // The host honors the gate: the pump's GameFrame branch holds ticks while
  // pending (and queues the one guarded paint); taps consume inertly.
  const sliceFn = appSrc.slice(appSrc.indexOf('function rop2GameSlice'));
  const sliceBody = sliceFn.slice(0, sliceFn.indexOf('function syncRoP2SurfaceTransitions'));
  const pendAt = sliceBody.indexOf('isScenePaintPending');
  const tickAt = sliceBody.indexOf("rop2VmFn('tick').call(rop2.session, sliceMs,");
  assert.ok(pendAt >= 0 && pendAt < tickAt, 'rop2GameSlice: the paint gate guards the VM tick');
  assert.match(sliceBody, /rop2ScenePaintInFlight/, 'one guarded repaint queued while loading');
  const routeFn = appSrc.slice(appSrc.indexOf('async function routeRoP2LogicalTap'));
  const routeBody = routeFn.slice(0, routeFn.indexOf('function runRoP2SoftkeyTap'));
  const loadAt = routeBody.indexOf('defer-loading');
  assert.ok(loadAt >= 0, 'taps wait for the room paint instead of executing under the loader');
  assert.ok(routeBody.indexOf("snap.wait === 'minigame'") < loadAt && loadAt < routeBody.indexOf('rop2EventOwnsTouch(snap)'),
    'the loading gate sits after the terminal owners, before event/world routing');
  assert.match(bootSrc, /function isScenePaintPending\(\)/, 'boot owns the predicate');
  assert.match(bootSrc, /\n    isScenePaintPending,\r?\n/, 'boot.js exports isScenePaintPending');
});

test('P2HL-2 — the minigame mount slice counts its MainFrame tick', (t) => {
  if (!mapsFile) return t.skip('RoP2 corpus not staged');
  const scenario = loadRoP2Scenario(JSON.parse(fs.readFileSync(mapsFile, 'utf8')));
  const vmMaps = [...scenario.byScene.values()].map((s) => ({ ...s, id: s.sceneId, conditions: s.conditions, functions: s.functions, strings: s.strings }));
  const imgDim = new Map(); for (let i = 0; i < 47; i++) imgDim.set(i, { w: 300, h: 400 });
  const session = new RoP2GameSession({ maps: vmMaps, sprites: [], imageDimensions: imgDim, gamePack: ROP2_PACK, clearCount: 0 });
  // The corrected trigger (scene 43 never launches): scene 92 (좌측복도)
  // entry runs op20(8,-1) Timing slot 8.
  session.loadMap(92);
  let guard = 0;
  let before = -1; let after = -1;
  while (guard < 600 && session.busy && session.wait !== 'minigame') {
    guard += 1;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'select') session.respondSelect(0);
    else if (session.wait === 'popup') session.dismissPopup();
    else { before = session.gameFrameCount; session.tick(); after = session.gameFrameCount; }
  }
  assert.equal(session.wait, 'minigame', 'scene 92 entry parked on the minigame wait');
  assert.equal(session.pendingRequest.slot, 8, 'the launched slot is 8');
  assert.ok(before > 0, 'MainFrame[0] accumulated frames before the opcode-0x14 tick');
  assert.equal(after, 0, 'the opcode-0x14 tick zeroes MainFrame[0] via EventMgr_initTemp @0x3fa78 -> EventMgr_initTextBox @0x3a410');
  // The host counts the FOLLOWING handoff slice once (the loadWhat-6 loader
  // frame @0x5b760): the slice-head guard skips it (rop2Mini still null) so
  // the mount branch steps the counter itself, before mounting.
  const sliceFn = appSrc.slice(appSrc.indexOf('function rop2GameSlice'));
  const sliceBody = sliceFn.slice(0, sliceFn.indexOf('function syncRoP2SurfaceTransitions'));
  const mountBranch = sliceBody.slice(sliceBody.indexOf("snap.wait === 'minigame'"));
  const countAt = mountBranch.indexOf("rop2VmFn('stepMainFrame').call(rop2.session)");
  const mountAt = mountBranch.indexOf('mountRoP2Minigame()');
  assert.ok(countAt >= 0 && countAt < mountAt, 'the mount branch counts its MainFrame frame before mounting');
  assert.match(sliceBody, /if \(!rop2GameStarted \|\| rop2Menu\.isOpen\(\) \|\| rop2Qm\.open \|\| rop2WorldSaveStep !== 0\s*\|\| \(rop2Mini && !rop2Mini\.loaderCounted\)\s*\|\| snap\.wait === 'gameover' \|\| snap\.wait === 'credits'\) \{/,
    'the slice-head guard still owns mounted-minigame slices (except the one frame the loader callback already counted, S14-03) and the terminal owners');
});

/* ================================================= shape guards (all files) */
test('F5 edited sources parse clean and carry no U+FFFD', () => {
  parse(appSrc, { ecmaVersion: 'latest', sourceType: 'module' });
  for (const p of ['src/game/rop2/boot.js', 'src/game/rop2/vm-rop2.js', 'src/render/rop2/worldsave.js', 'src/render/rop2/quickmenu.js', 'src/ui/rop2/quickmenu.js', 'tests/rop2-nav.test.js', 'tests/rop2-audit-F4-vm.test.js', 'tests/rop2-opening-cinematic.test.js']) {
    const src = fs.readFileSync(new URL(p, ROOT), 'utf8');
    assert.ok(!src.includes('\uFFFD'), `no U+FFFD in ${p}`);
    parse(src, { ecmaVersion: 'latest', sourceType: p.endsWith('app.js') ? 'module' : 'module' });
  }
});
