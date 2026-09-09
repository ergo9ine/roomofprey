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
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { loadTouchLayouts, createRoP3Stu, TOUCH_PRESS, decodeTouchLayout } from '../src/resources/rop3/touch-layout.js';
import { parseSpriteRecord3 } from '../src/resources/rop3/sprites.js';
import {
  ROP3_LOADWHAT, ROP3_LOADWHAT_TO_NEXTFRAME, ROP3_NEXTFRAME_ELEMENT, ROP3_KEYS,
  isOkKey, isCancelKey, isDirectionKey, cursorDirForKey, setLoadWhat, createLoadFrame,
  processLoadFrame, gmAnchorTopLeft,
} from '../src/ui/rop3/frames.js';
import { setMenu, keyUpDownRow, shiftRow, getMaxLine } from '../src/ui/rop3/menu.js';
import { createYesNo, tapYesNo, yesNoSideFromTap, keyYesNo, keyPressPopupMsg, createMessagePopup } from '../src/ui/rop3/popup.js';
import * as mm from '../src/render/rop3/mainmenu.js';
import * as sm from '../src/render/rop3/startmenu.js';
import * as fm from '../src/render/rop3/frontmenu.js';
import { ROP3_TEXT_BANKS } from '../src/resources/rop3/catalogs3.js';
import * as title from '../src/render/rop3/title.js';
import * as c3 from '../src/render/rop3/credits.js';
import * as c2 from '../src/render/rop2/credits.js';
import * as go from '../src/render/rop3/gameover.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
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
  const badge = plan.draws.find((d) => d.kind === 'gbm' && d.record === 'i/MGR_MM');
  assert.deepEqual([badge.child, badge.x, badge.y, badge.anchor], [13, 15, 92, 9], 'Q-number badge @0x80820');
  const rule = plan.draws.find((d) => d.kind === 'rect');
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
