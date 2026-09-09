/** Pack-2 (검은방 2) title/start-menu parity against the ORIGINAL words of
 *  .analysis/rop2/native/assets/guest/libroomofprey2.arm32 (VA == file offset
 *  for .text). Each block pins the guest instructions first, then drives the
 *  host adapter (src/ui/rop2/host/title.js) through the same state machine.
 *
 *  1. No save: StartMenu rows 0/1/2 all start a NEW game directly —
 *     NewGame_OnMsgOpen @0x74fc4, Continue_OnMsgOpen @0x74ed8 and
 *     Restart_OnMsgOpen @0x74de0 branch to `strb 0 -> _iNewMenuState` +
 *     LoadFrame_setLoadWhat(3) with no popup.
 *  2. New game over a save: 예 removes "at" (MX_sdRemove @0x75400) and raises
 *     the '삭제되었습니다.' notice (setPopupMsg(4,9) @0x7543c); the notice
 *     answers -5/'5' only (@0x754a8) and its OK starts the run (@0x755e4).
 *  3. Restart 예 opens ResReQ (@0x75468) — a second question T_MAINM[7] and
 *     a '저장했습니다.' OK frame (T_MAINM[36]) before the run starts.
 *  4. MenuFrame_selectClear @0x61c28 posts -16 (@0x61cb4) through the frame's
 *     own KeyPressed: the cancel zones are the CLR key on start/confirm/help/
 *     net/cash/quit/resreq (never a silent sink).
 *  5. StartMenu_checkTouchPoint scans SIX zones (@0x73ebc): phantom rows 4/5.
 *  6. The app start runs GameInfo (rating notice, 71 frames) and EAFrame
 *     (publisher logo, 42 frames) before Title_Render — both input-dead.
 *  7. The load popups print the stored run's floor/room and team/playtime
 *     (NewGame_Render @0x756c0-0x75838) — the port drew an empty info frame.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createRoP2TitleAdapter } from '../src/ui/rop2/host/title.js';
import {
  ROP2_MAIN_MENU_ROWS, ROP2_START_MENU, ROP2_CONFIRM_POPUP, ROP2_RESREQ,
  startMenuRowAt, startMenuShiftRow, resReqZoneAt, describeRoP2ResReqDraw, rop2ResReqGeom, rop2TitleLcd,
  ROP2_BOOT_SPLASH, describeRoP2BootSplashDraw, paintRoP2TitlePlan,
  ROP2_MINIMAP_FLOOR_BOUNDS, rop2MiniMapFloor, rop2TimeToChar, rop2ConfirmInfoLines,
} from '../src/render/rop2/title.js';
import { parseSpriteRecord } from '../src/render/rop2/sprite.js';
import { createBitmapFont } from '../src/render/font.js';
import { layoutRoP2Text, drawRoP2Page } from '../src/render/rop2/text.js';
import { loadRoP2Content } from '../src/resources/rop2/catalogs2.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32'));
const u32 = (va) => BIN.readUInt32LE(va);
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};

const A2 = (f) => path.join(ROOT, 'public', 'assets2', f);
const content = loadRoP2Content(JSON.parse(fs.readFileSync(A2('content.json'), 'utf8')));
const manifest = JSON.parse(fs.readFileSync(A2('manifest.json'), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(A2('sprites.json'), 'utf8'));
const glyphsJson = JSON.parse(fs.readFileSync(A2('font-glyphs.json'), 'utf8'));
const TMAINM = content.textBanks['t/T_MAINM'].entries;
const TSYS = content.textBanks['t/T_SYS'].entries;

function payloadRec(name) {
  const e = spritesJson.sprites.find((x) => x.name === name);
  return parseSpriteRecord(Uint8Array.from(e.payloadHex.match(/../g), (hh) => Number.parseInt(hh, 16)), name);
}
function bankStubs(name) {
  const rec = manifest.records.find((r) => r.name === name);
  return rec.imageIds.map((id) => {
    const img = manifest.images.find((x) => x.id === id);
    return { width: img.width, height: img.height, px: new Uint8ClampedArray(img.width * img.height * 4) };
  });
}
const hostAssets = {
  banks: {
    CMENU: bankStubs('i/IMG_CMENU'), PRESS: bankStubs('i/IMG_PRESS'),
    GRADE: bankStubs('i/IMG_GRADE_12'), I: bankStubs('i/IMG_I'),
  },
  sprites: { M_SUB: payloadRec('s/SPR_M_SUB'), TITLE: payloadRec('s/SPR_TITLE'), MAIN: payloadRec('s/SPR_MAIN') },
  spriteImages: { M_SUB: bankStubs('i/IMG_M_SUB'), TITLE: bankStubs('i/IMG_TITLE'), MAIN: bankStubs('i/IMG_MAIN') },
  font: { font: createBitmapFont(glyphsJson), layout: layoutRoP2Text, drawPage: drawRoP2Page },
};
function makeCtxDraw() {
  return {
    canvas: { width: 240, height: 400 },
    save() {}, restore() {}, translate() {}, scale() {}, setTransform() {},
    beginPath() {}, rect() {}, fill() {},
    getImageData(x, y, w, h) { return { width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4) }; },
    putImageData() {}, fillRect() {}, drawImage() {}, fillText() {},
    measureText() { return { width: 0 }; },
  };
}

function harness({ hasSave = true, draw = false } = {}) {
  const calls = [];
  const phases = [];
  const published = {};
  const adapter = createRoP2TitleAdapter({
    ...(draw ? { ctx: makeCtxDraw(), assets: () => hostAssets } : {}),
    publish: (k, v) => { published[k] = String(v); },
    gameTickMs: 50,
    content: () => content,
    session: {
      titleActivate: (t, r) => calls.push([t, r]),
      titleHasSave: () => hasSave,
      titleOnPhase: (p) => phases.push(p),
    },
  });
  adapter.mount();
  for (let i = 0; i < 6 && adapter.status().phase !== 'menu'; i += 1) adapter.handlePointer(120, 200);
  if (adapter.status().phase !== 'menu') adapter.tick(50);
  assert.equal(adapter.status().phase, 'menu');
  const r0 = ROP2_MAIN_MENU_ROWS[0].origin;
  assert.equal(adapter.handlePointer(r0.x, r0.y), 'activate-start-menu');
  assert.equal(adapter.status().phase, 'start');
  return { adapter, calls, phases, published };
}
const ROW_Y = (i) => ROP2_START_MENU.y0 + ROP2_START_MENU.step * i + 8;
function openRow(adapter, i) {
  if (adapter.status().startSel !== i) {
    assert.equal(adapter.handlePointer(120, ROW_Y(i)), 'move');
    adapter.tick(50);
  }
  return adapter.handlePointer(120, ROW_Y(i));
}
const ZC = (z) => ({ x: z.x + (z.w >> 1), y: z.y + (z.h >> 1) });
const CANCEL_BAND = { x: 120, y: 395 }; // (0, H-9, W, 9) @0x61c64
const CANCEL_CORNER = { x: 215, y: 385 }; // (W-50, H-30, 50, 30) @0x61c94

/* ------------------------------------------------------ 1. no-save rows -- */

test('guest words: every load row branches straight to setLoadWhat(3) when no save file exists', () => {
  // NewGame_OnMsgOpen: ldrb _isFileExist; cmp #0; beq @0x75030 -> mov r0,#3; b setLoadWhat.
  assert.equal(u32(0x74fc4), 0x0a000019, 'NewGame beq @0x74fc4');
  assert.equal(branchTarget(0x74fc4), 0x75030);
  assert.equal(u32(0x75030), 0xe3a00003);
  assert.equal(branchTarget(0x7503c), 0x5b598, 'b LoadFrame_setLoadWhat');
  // Continue_OnMsgOpen: beq @0x74ed8 -> @0x74f34: strb 0 (_iNewMenuState) + setLoadWhat(3).
  assert.equal(u32(0x74ed8), 0x0a000015);
  assert.equal(branchTarget(0x74ed8), 0x74f34);
  assert.equal(u32(0x74f3c), 0xe5c23000, 'strb r3(=0) -> _iNewMenuState');
  assert.equal(u32(0x74f38), 0xe3a00003);
  assert.equal(branchTarget(0x74f48), 0x5b598);
  // Restart_OnMsgOpen: beq @0x74de0 -> @0x74e48: strb 0 + setLoadWhat(3).
  assert.equal(u32(0x74de0), 0x0a000018);
  assert.equal(branchTarget(0x74de0), 0x74e48);
  assert.equal(u32(0x74e50), 0xe5c23000);
  assert.equal(u32(0x74e4c), 0xe3a00003);
  assert.equal(branchTarget(0x74e5c), 0x5b598);
});

test('no save: continue and restart rows start a new game directly — no popup is fabricated', () => {
  for (const row of [1, 2]) {
    const { adapter, calls } = harness({ hasSave: false });
    assert.equal(adapter.status().startSel, 0, 'no file -> setMenu cursor 0 (@0x75184)');
    assert.equal(openRow(adapter, row), 'activate:new-game');
    assert.equal(adapter.status().phase, 'start', 'no confirm popup');
    assert.deepEqual(calls, [['confirm:newGame:yes', 0]], 'the plain new-game load (_iNewMenuState 0)');
  }
});

/* --------------------------------------------- 2. new game over a save --- */

test('guest words: new-game 예 removes "at" and raises the T_MAINM[9] notice; the notice keys are -5/5 only', () => {
  assert.equal(branchTarget(0x75400), 0x2ba38, 'bl MX_sdRemove @0x75400');
  assert.equal(u32(0x7540c), 0xe3a01009, 'setPopupMsg id 9 (삭제되었습니다.)');
  assert.equal(branchTarget(0x7543c), 0x61424, 'b MenuFrame_setPopupMsg');
  assert.equal(TMAINM[9], '삭제되었습니다.');
  assert.equal(u32(0x754a8), 0xe3700005, 'cmn r0,#5 (the notice gate)');
  assert.equal(u32(0x754ac), 0x13500035, "cmpne r0,#0x35 ('5')");
  assert.equal(u32(0x755e8), 0xe3a00003, 'notice -5 -> setLoadWhat(3)');
});

test('new game over a save: 예 deletes first, the notice eats CLR + cancel zones, its OK starts', () => {
  const { adapter, calls, published } = harness({ hasSave: true, draw: true });
  assert.equal(openRow(adapter, 0), 'confirm:new-game');
  assert.equal(adapter.handleKey('left'), 'move'); // cursor 1 -> 0 (예)
  assert.equal(adapter.handleKey('OK'), 'delete-notice');
  assert.deepEqual(calls, [['confirm:newGame:delete', 0]], 'the delete step is answered BEFORE the notice (no run start yet)');
  assert.equal(adapter.status().deleteNotice, true);
  const plan = adapter.plan();
  assert.ok(plan.draws.some((d) => d.kind === 'text' && d.text === TMAINM[9]), 'notice body T_MAINM[9]');
  const painted = adapter.paint();
  assert.equal(painted.cancel, null, 'NewGame_Render notice arm skips GameMenu_drawCancel (@0x759f0)');
  assert.equal(adapter.handleKey('CLR'), 'none');
  assert.equal(adapter.handlePointer(CANCEL_BAND.x, CANCEL_BAND.y), 'swallow');
  adapter.tick(50);
  assert.equal(adapter.handlePointer(CANCEL_CORNER.x, CANCEL_CORNER.y), 'swallow');
  assert.equal(adapter.status().phase, 'confirm');
  adapter.tick(50);
  const ok = ROP2_CONFIRM_POPUP.rows.deleteNotice;
  assert.equal(adapter.handlePointer(ok.x + 33, ok.y + 8), 'confirm-yes');
  assert.deepEqual(calls.at(-1), ['confirm:newGame:yes', 0]);
  assert.equal(published.rop2TitleError, '');
});

/* -------------------------------------------------- 3. ResReQ ------------- */

test('guest words: restart 예 tails ResReQ_OnMsgOpen; ResReQ geometry and key arms', () => {
  assert.equal(branchTarget(0x75468), 0x73000, 'b ResReQ_OnMsgOpen @0x75468');
  // Render state 0: frame (0, CY-0x23, W, 0x5a), body y CY-0xa, rects CX∓0x2d @ CY+0x59, labels CY+0x5c.
  assert.equal(u32(0x74aa0), 0xe2411023, 'sub r1,r1,#0x23');
  assert.equal(u32(0x74abc), 0xe3a0305a, 'mov r3,#0x5a');
  assert.equal(u32(0x74a80), 0xe242200a, 'sub r2,r2,#0xa');
  assert.equal(u32(0x74a64), 0xe3a01007, 'Text_getText(4,7)');
  assert.equal(u32(0x74b38), 0xe240002d, 'sub r0,r0,#0x2d');
  assert.equal(u32(0x74b70), 0xe280002d, 'add r0,r0,#0x2d');
  assert.equal(u32(0x74b3c), 0xe2811059, 'add r1,r1,#0x59');
  assert.equal(u32(0x74bd8), 0xe28bb05c, 'add fp,fp,#0x5c');
  assert.equal(u32(0x74d94), 0x004c4c4c, 'unselected label colour literal');
  // Render state 1: T_MAINM[0x24] at CY+5, OK = Text(0,16), no drawCancel.
  assert.equal(u32(0x74c60), 0xe3a01024);
  assert.equal(u32(0x74cc4), 0xe2888005);
  assert.equal(u32(0x74d34), 0xe3a01010);
  assert.equal(branchTarget(0x74c3c), 0x4738c, 'drawCancel only on the state-0 arm');
  // Touch: state 1 any tap -> -5; state 0 zones CX-0x4e / CX+0xc.
  assert.equal(u32(0x72bb8), 0xe3e00004);
  assert.equal(u32(0x72bf0), 0xe242204e);
  assert.equal(u32(0x72c58), 0xe282200c);
  // KeyPressed: -5 with _isRestart -> LoadGame(0) + state 1; state 1 -5 -> setLoadWhat(3).
  assert.equal(branchTarget(0x75374), 0x42298, 'bl GameData_LoadGame');
  assert.equal(u32(0x75344), 0xe3a00003);
  assert.equal(branchTarget(0x75358), 0x5b598);
  assert.equal(TMAINM[7], '다시하기로 게임을 시작하면;첫 맵이 자동 저장됩니다.;이대로 재시작하시겠습니까?');
  assert.equal(TMAINM[36], '저장했습니다.');
});

test('ResReQ plan: frame (0,165,240,90), T_MAINM[7] from y 190, rects 75/165 @289, labels @292 (+ live lcd)', () => {
  const plan = describeRoP2ResReqDraw({ resState: 0, isRestart: 0, bodyText: TMAINM[7], labels: [TSYS[0], TSYS[1]] });
  const frame = plan.draws.find((d) => d.kind === 'popup-frame');
  assert.deepEqual([frame.x, frame.y, frame.w, frame.h, frame.alphaPct], [0, 165, 240, 90, 0x50]);
  const texts = plan.draws.filter((d) => d.kind === 'text');
  assert.deepEqual(texts.slice(0, 3).map((t) => [t.text, t.x, t.y, t.color]), TMAINM[7].split(';').map((t, i) => [t, 120, 190 + 16 * i, '#ffffff']));
  const rects = plan.draws.filter((d) => d.kind === 'sel-rect');
  assert.deepEqual(rects.map((r) => [r.x, r.y, r.w, r.h, r.anchor, r.selected]), [[75, 289, 66, 16, 0x11, false], [165, 289, 66, 16, 0x11, true]]);
  assert.deepEqual(texts.slice(3).map((t) => [t.text, t.x, t.y, t.color]), [[TSYS[0], 75, 292, '#4c4c4c'], [TSYS[1], 165, 292, '#ffffff']]);
  assert.ok(plan.draws.some((d) => d.kind === 'sprite' && d.sprite === 'M_SUB' && d.action === 4), 'subtitle 4 stays');
  const done = describeRoP2ResReqDraw({ resState: 1, bodyText: TMAINM[36], labels: [TSYS[16]] });
  const doneTexts = done.draws.filter((d) => d.kind === 'text');
  assert.deepEqual(doneTexts.map((t) => [t.text, t.x, t.y]), [[TMAINM[36], 120, 205], [TSYS[16], 120, 292]]);
  assert.deepEqual(done.draws.filter((d) => d.kind === 'sel-rect').map((r) => [r.x, r.y, r.selected]), [[120, 289, true]]);
  const live = rop2ResReqGeom(rop2TitleLcd(320, 480));
  assert.deepEqual([live.band.y, live.band.w, live.rows.x0, live.rows.x1, live.zones.yes.x, live.zones.no.x], [240 - 0x23, 320, 160 - 0x2d, 160 + 0x2d, 160 - 0x4e, 160 + 0x0c]);
  assert.equal(resReqZoneAt(42, 289), 'yes');
  assert.equal(resReqZoneAt(41, 289), -1);
  assert.equal(resReqZoneAt(132 + 66, 289 + 16), 'no', 'inclusive far corner');
});

test('restart 예 -> ResReQ: two-tap on _isRestart, 아니오/CLR/cancel return to start, state 1 any tap starts', () => {
  const { adapter, calls, phases } = harness({ hasSave: true, draw: true });
  const yes = ZC(ROP2_RESREQ.zones.yes);
  const no = ZC(ROP2_RESREQ.zones.no);
  const toResReq = () => {
    assert.equal(openRow(adapter, 2), 'confirm:restart');
    assert.equal(adapter.handleKey('left'), 'move');
    assert.equal(adapter.handleKey('OK'), 'resreq-open');
    assert.equal(adapter.status().phase, 'resreq');
    // S08-11: ResReQ_Render tracks the completion frame + the inherited pen
    // (frame 0 of state 0; the restart installs the white pen).
    assert.deepEqual(adapter.status().resreq, { resState: 0, isRestart: 0, frame: 0, penColor: '#ffffff' });
  };
  toResReq();
  assert.equal(calls.length, 0, 'nothing loads or saves before the second 예');
  assert.equal(phases.at(-1), 'resreq');
  assert.equal(adapter.handlePointer(no.x, no.y), 'resreq-no'); // cursor already on 아니오
  assert.equal(adapter.status().phase, 'start');
  assert.equal(adapter.status().startSel, 2, 'StartMenu_OnMsgOpen(0) keeps the cursor');
  adapter.tick(50);
  toResReq();
  assert.equal(adapter.handleKey('CLR'), 'dismiss');
  assert.equal(adapter.status().phase, 'start');
  adapter.tick(50);
  toResReq();
  assert.equal(adapter.handlePointer(CANCEL_CORNER.x, CANCEL_CORNER.y), 'dismiss');
  assert.equal(adapter.status().phase, 'start');
  adapter.tick(50);
  toResReq();
  assert.equal(adapter.handlePointer(yes.x, yes.y), 'move');
  assert.deepEqual(adapter.status().resreq, { resState: 0, isRestart: 1, frame: 0, penColor: '#ffffff' }); // S08-11: frame/pen tracker
  adapter.tick(50);
  assert.equal(adapter.handlePointer(yes.x, yes.y), 'resreq-saved');
  // Round 2: the second 예 IS the save — `mov r0,r2(0); bl GameData_LoadGame`
  // @0x75370-0x75374 before `_iResReQState = 1` @0x7537c (the old pin of
  // "nothing saved until the final OK" was the port's, not the guest's).
  assert.deepEqual(calls, [['confirm:restart:save', 0]], 'GameData_LoadGame(0) on the second 예');
  assert.deepEqual(adapter.status().resreq, { resState: 1, isRestart: 1, frame: 0, penColor: '#ffffff' }); // S08-11: frame/pen tracker
  assert.equal(adapter.paint().cancel, null, 'state 1 skips GameMenu_drawCancel');
  assert.ok(adapter.plan().draws.some((d) => d.kind === 'text' && d.text === TMAINM[36]));
  assert.equal(adapter.handleKey('CLR'), 'none', 'state 1 answers -5/5 only');
  assert.equal(adapter.handleKey('left'), 'none');
  assert.equal(calls.length, 1, 'no further seam before the final OK');
  adapter.tick(50);
  assert.equal(adapter.handlePointer(5, 5), 'confirm-yes', 'state 1: ANY tap is -5 (@0x72bb8)');
  assert.deepEqual(calls, [['confirm:restart:save', 0], ['confirm:restart:yes', 0]]);
});

/* ------------------------------------------- 4. cancel zones are CLR ---- */

test('guest words: selectClear posts -16 through MainFrame_KeyPressed and runs first in every title frame', () => {
  assert.equal(u32(0x61cb4), 0xe3e0000f, 'mvn r0,#0xf (-16)');
  assert.equal(branchTarget(0x61cb8), 0x5b834, 'bl MainFrame_KeyPressed');
  for (const [site, label] of [[0x73e5c, 'StartMenu'], [0x73cf0, 'NewGame'], [0x72b98, 'ResReQ'], [0x45fcc, 'HelpMenu'], [0x63140, 'QuitApp'], [0x6a740, 'NetMenu 0/1'], [0x6a778, 'NetMenu 30']]) {
    assert.equal(branchTarget(site), 0x61c28, `${label} calls selectClear @0x${site.toString(16)}`);
  }
  assert.equal(u32(0x7510c), 0xe3a00000, 'StartMenu -16 -> MenuFrame_OnMsgOpen(0)');
  assert.equal(branchTarget(0x75110), 0x63bb0);
});

test('cancel zones close start -> menu and confirm -> start (both zones)', () => {
  const { adapter } = harness({ hasSave: true });
  assert.equal(adapter.handlePointer(CANCEL_BAND.x, CANCEL_BAND.y), 'dismiss');
  assert.equal(adapter.status().phase, 'menu');
  const r0 = ROP2_MAIN_MENU_ROWS[0].origin;
  adapter.handlePointer(r0.x, r0.y);
  assert.equal(openRow(adapter, 1), 'confirm:continue');
  assert.equal(adapter.handlePointer(CANCEL_CORNER.x, CANCEL_CORNER.y), 'dismiss');
  assert.equal(adapter.status().phase, 'start');
  adapter.tick(50);
  assert.equal(adapter.handlePointer(CANCEL_CORNER.x, CANCEL_CORNER.y), 'dismiss');
  assert.equal(adapter.status().phase, 'menu');
});

/* ------------------------------------------- 5. phantom start rows ------ */

test('guest words: StartMenu_checkTouchPoint loops six rows', () => {
  assert.equal(u32(0x73ebc), 0xe3560406, 'cmp r6,#0x6000000 @0x73ebc');
  assert.equal(u32(0x73f40), 0xe3560406, 'cmp r6,#0x6000000 @0x73f40');
  assert.equal(u32(0x73ec4), 0xe285501c, 'add r5,r5,#0x1c');
  assert.equal(u32(0x75070), 0xe3500003, 'selectStartMenu cmp r0,#3 (rows 4/5 -> default)');
  assert.equal(u32(0x750ac), 0xe12fff1e, 'default arm bx lr');
});

test('phantom rows 4/5: a tap parks the cursor off the list, a re-tap does nothing, keys follow shiftRow', () => {
  assert.equal(startMenuRowAt(120, 262, 0), 4);
  assert.equal(startMenuRowAt(120, 290, 0), 5);
  assert.equal(startMenuRowAt(53, 262, 0), -1, 'unselected phantom zone starts at CX-0x42');
  assert.equal(startMenuRowAt(48, 262, 4), 4, 'selected phantom zone starts at CX-0x48');
  const { adapter, calls } = harness({ hasSave: false });
  assert.equal(adapter.handlePointer(120, 262), 'move');
  assert.equal(adapter.status().startSel, 4);
  adapter.tick(50);
  assert.equal(adapter.plan().draws.filter((d) => d.kind === 'sel-rect' && d.selected).length, 0, 'no row highlighted');
  assert.equal(adapter.handlePointer(120, 262), 'none', 'selectStartMenu(4) default arm');
  adapter.tick(50);
  assert.equal(adapter.handleKey('OK'), 'none');
  assert.deepEqual(calls, []);
  assert.equal(adapter.handleKey('down'), 'move');
  assert.equal(adapter.status().startSel, 1, 'DOWN from 4 wraps to 1 (1-maxLine+cur)');
  assert.equal(adapter.handlePointer(120, 290), 'move');
  assert.equal(adapter.handleKey('up'), 'move');
  assert.equal(adapter.status().startSel, 4, 'UP from 5 lands on phantom 4 (no clamp)');
  assert.deepEqual([0, 1, 2, 3, 4, 5].map((s) => startMenuShiftRow(s, 'up')), [3, 0, 1, 2, 3, 4]);
  assert.deepEqual([0, 1, 2, 3, 4, 5].map((s) => startMenuShiftRow(s, 'down')), [1, 2, 3, 0, 1, 2]);
});

/* ------------------------------------------- 6. boot splash (pre-title) -- */

test('guest words: onStartApp -> GameInfo (71 frames) -> EAFrame (42 frames) -> Title, all input nulled', () => {
  assert.equal(branchTarget(0x2e6f4), 0x38110, 'onStartApp bl GameInfo_Initialize');
  assert.equal(u32(0x38120), 0xe5803000, 'GameInfo_Initialize zeroes the MainFrame counter');
  assert.equal(u32(0x3822c), 0xe3e0c4ff, 'GameInfo_Render white clear (mvn #0xff000000)');
  assert.equal(u32(0x3823c), 0xe35100b0, 'cmp W,#0xb0 (wide/narrow layouts)');
  assert.equal(u32(0x382a8), 0xe2411092, 'wide: grade12 at W-0x92');
  assert.equal(u32(0x38308), 0xe241104a, 'wide: grade00 at W-0x4a');
  assert.equal(u32(0x38368), 0xe2411002, 'wide: grade01 at W-2');
  assert.equal(u32(0x382ac), 0xe3a02002, 'y 2');
  assert.equal(u32(0x384b8), 0xe3a02056, 'narrow: grade01 at y 0x56');
  assert.equal(u32(0x38260), 0xe3a0b021, 'anchor 0x21');
  assert.equal(u32(0x38380), 0xe3530046, 'counter > 0x46 -> Finalize');
  assert.equal(u32(0x380b0), 0xe3a00001, 'GameInfo_Finalize -> setLoadWhat(1)');
  assert.equal(branchTarget(0x380b8), 0x5b598);
  assert.equal(u32(0x5b4c4), 0xe3a02001, 'lw1 -> nextFrame 1 (EAFrame)');
  assert.equal(u32(0x381c0), 0xe3a03000, 'EAFrame_SetElementFunc zeroes the counter (@0x381c4 str)');
  assert.equal(u32(0x38d00), 0xe3e0c4ff, 'EAFrame_Render white clear');
  assert.equal(u32(0x38d2c), 0xe3a01004, 'IMG_LOGO child 4');
  assert.equal(u32(0x38d48), 0xe1610381, 'smulbb h*3');
  assert.equal(u32(0x38d5c), 0xe0433141, 'y = CY - (3h >> 2)');
  assert.equal(u32(0x38d64), 0xe3a0c011, 'anchor 0x11');
  assert.equal(u32(0x38d7c), 0xe3530028, 'counter > 0x28 -> Finalize');
  assert.equal(u32(0x38c90), 0xea000007, 'EAFrame_Finalize ignores the certification (unconditional b)');
  assert.equal(u32(0x38cb4), 0xe3a00002, '-> setLoadWhat(2) (Title)');
  // Key + point handlers are MainFrame_NullKey / MainFrame_Null for both.
  assert.equal(u32(0x380cc), 0xe79c2003, 'GameInfo: ldr r2 <- GOT[0x370] (MainFrame_NullKey)');
  assert.equal(u32(0x380c0), 0xe59f303c);
  assert.equal(u32(0x38100 + 4), 0x00000370, 'literal 0x370 = MainFrame_NullKey slot');
  assert.equal(u32(0x381ec), 0x00000370, 'EAFrame literal 0x370 = MainFrame_NullKey slot');
});

test('boot splash plans: grades right-aligned at (94,2)(166,2)(238,2); narrow layout; EA logo child 4 at (120,142)', () => {
  const g = describeRoP2BootSplashDraw({ phase: 'gameinfo' });
  assert.deepEqual(g.draws[0], { kind: 'clear', x: 0, y: 0, w: 240, h: 400, color: '#ffffff' });
  assert.deepEqual(g.draws.slice(1).map((d) => [d.bank, d.x, d.y, d.anchor]), [['GRADE', 94, 2, 0x21], ['GRADE00', 166, 2, 0x21], ['GRADE01', 238, 2, 0x21]]);
  const narrow = describeRoP2BootSplashDraw({ phase: 'gameinfo', lcdW: 176, lcdH: 220 });
  assert.deepEqual(narrow.draws.slice(1).map((d) => [d.x, d.y]), [[176 - 0x4a, 2], [174, 2], [174, 0x56]]);
  const logo = describeRoP2BootSplashDraw({ phase: 'logo', logoH: 78 });
  assert.deepEqual(logo.draws.slice(1).map((d) => [d.bank, d.child, d.x, d.y, d.anchor]), [['LOGO', 4, 120, 142, 0x11]]);
  const logoRec = manifest.records.find((r) => r.name === ROP2_BOOT_SPLASH.logo.record);
  const child4 = manifest.images.find((i) => i.id === logoRec.imageIds[4]);
  assert.deepEqual([child4.width, child4.height], [69, 78], 'the shipped logo child the plan measures');
  for (const gr of ROP2_BOOT_SPLASH.grades) {
    const rec = manifest.records.find((r) => r.name === gr.record);
    const img = manifest.images.find((i) => i.id === rec.imageIds[0]);
    assert.deepEqual([img.width, img.height], [70, 82], `${gr.record} is a 70x82 rating plate`);
  }
  const ops = [];
  const ctx2d = { save() {}, restore() {}, fillRect: (...a) => ops.push(['fillRect', ...a]), drawImage: (img, x, y) => ops.push(['drawImage', img.id, x, y]), globalAlpha: 1, fillStyle: '' };
  const assets = { banks: { GRADE: [{ id: 'g12', width: 70, height: 82 }], GRADE00: [{ id: 'g00', width: 70, height: 82 }], GRADE01: [{ id: 'g01', width: 70, height: 82 }] } };
  paintRoP2TitlePlan(ctx2d, g, assets);
  assert.deepEqual(ops.filter((o) => o[0] === 'drawImage'), [['drawImage', 'g12', 24, 2], ['drawImage', 'g00', 96, 2], ['drawImage', 'g01', 168, 2]]);
});

test('splash mount: GameInfo 71 frames, EA logo 42 frames, then the title (BGM hook on entry); taps and keys are eaten', () => {
  const phases = [];
  const calls = [];
  const adapter = createRoP2TitleAdapter({
    publish: () => {}, gameTickMs: 50,
    session: { titleActivate: (t) => calls.push(t), titleHasSave: () => false, titleOnPhase: (p) => phases.push(p) },
  });
  adapter.mount({ splash: true });
  assert.equal(adapter.status().phase, 'gameinfo');
  assert.equal(adapter.plan().kind, 'rop2-boot-splash');
  assert.equal(adapter.handlePointer(120, 200), 'swallow');
  assert.equal(adapter.handleKey('OK'), 'none');
  assert.equal(adapter.handleKey('CLR'), 'none');
  assert.equal(adapter.dismiss(), false);
  adapter.tick(50 * 71);
  assert.equal(adapter.status().phase, 'gameinfo', 'counter 71 is still a GameInfo frame');
  adapter.tick(50);
  assert.equal(adapter.status().phase, 'logo');
  assert.equal(adapter.plan().phase, 'logo');
  adapter.tick(50 * 41);
  assert.equal(adapter.status().phase, 'logo', 'EA counter 0..41');
  adapter.tick(50);
  assert.equal(adapter.status().phase, 'title');
  assert.deepEqual(phases, ['gameinfo', 'logo', 'title']);
  assert.deepEqual([adapter.status().mot, adapter.status().cell], ['intro', 0], 'first title frame: counter 1, no advance');
  adapter.tick(50);
  assert.equal(adapter.status().cell, 1, 'counter 2 (even) advances the cell');
  assert.deepEqual(calls, []);
  // A plain (re)mount is a title/menu re-entry: no splash.
  const again = createRoP2TitleAdapter({ publish: () => {}, gameTickMs: 50, session: {} });
  again.mount();
  assert.equal(again.status().phase, 'title');
});

test('splash clock waits for its art: no frame is burned while the host art is pending', () => {
  let art = null;
  const adapter = createRoP2TitleAdapter({ publish: () => {}, gameTickMs: 50, assets: () => art, session: {} });
  adapter.mount({ splash: true });
  adapter.tick(50 * 200);
  assert.deepEqual([adapter.status().phase, adapter.status().splashFrame], ['gameinfo', 0]);
  art = hostAssets;
  adapter.tick(50 * 71);
  assert.deepEqual([adapter.status().phase, adapter.status().splashFrame], ['gameinfo', 71]);
});

/* ------------------------------------- 7. confirm popup save-info lines -- */

test('guest words: NewGame_Render info lines — floor bounds, "%d%s" + room title, team + TimeToChar', () => {
  const data = (va) => BIN.readInt8(va - 0x1000); // .data file offset = VA - 0x1000
  assert.deepEqual([0, 1, 2, 3, 4].map((i) => data(0x8d474 + i)), [...ROP2_MINIMAP_FLOOR_BOUNDS], '_iMapIdx bounds');
  assert.equal(branchTarget(0x756e8), 0x459cc, 'bl MiniMap_getFloor(_iMiniMapIdx)');
  assert.equal(u32(0x756ec), 0xe3a01008, 'Text_getText(4,8) = 층');
  assert.equal(u32(0x75708), 0xe0822006, 'floor + 1');
  assert.equal(branchTarget(0x75734), 0x56998, 'bl ItemData_getRoomTitle(_iMapTitleIdx)');
  assert.equal(u32(0x7573c), 0xe0803006, 'title pointer + 1 (skip the CSV length byte)');
  assert.equal(u32(0x757a0), 0xe281100a, 'Text_getText(4, 10 + _iCurTeamIdx)');
  assert.equal(u32(0x757b8), 0xe3a02ffa, '_lPlayTime / 1000');
  assert.equal(branchTarget(0x757d8), 0x73a80, 'bl StartMenu_TimeToChar');
  const fmt = BIN.subarray(0x86688, 0x86688 + 14).toString('latin1');
  assert.equal(fmt, '%d%d:%d%d:%d%d');
  assert.equal(u32(0x756c4), 0xe2400066, 'colour 0xfe0000 - 0x66 = 0xfdff9a');
  assert.equal(TMAINM[8], '층');
  assert.deepEqual([TMAINM[10], TMAINM[11], TMAINM[12]], ['양수연', '류태현', '통합']);
});

test('info-line model: MiniMap_getFloor, TimeToChar and the two strings', () => {
  assert.deepEqual([0, 6, 7, 13, 14, 20, 21, 29, 30, 36, 37, 60].map(rop2MiniMapFloor), [0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5]);
  assert.equal(rop2TimeToChar(0), '00:00:00');
  assert.equal(rop2TimeToChar(3723), '01:02:03');
  assert.equal(rop2TimeToChar(360000), '100:00:00', 'h/10 and h%10 print as two %d');
  const run = { miniMapIdx: 7, mapTitleIdx: 3, teamIdx: 1, playTimeMs: 3723999 };
  assert.deepEqual(rop2ConfirmInfoLines(run, content), [`2층 ${content.roomTitleByMap.get(3).name}`, '류태현 01:02:03']);
  assert.equal(content.roomTitleByMap.get(3).name, '통로');
  assert.equal(rop2ConfirmInfoLines(null, content), null);

  // S07-08: NewGame_Render @0x75774 truncates trailing ASCII character from floor/room line
  const runWithDigit = { miniMapIdx: 0, mapTitleIdx: 2, teamIdx: 0, playTimeMs: 1000 };
  assert.equal(content.roomTitleByMap.get(2).name, '파이프의 방2');
  assert.deepEqual(rop2ConfirmInfoLines(runWithDigit, content), ['1층 파이프의 방', '양수연 00:00:01']);
});

test('the continue popup prints the stored run (floor/room, team/time) in #fdff9a at y 147/161', () => {
  const run = { miniMapIdx: 0, mapTitleIdx: 0, teamIdx: 0, playTimeMs: 65000 };
  const adapter = createRoP2TitleAdapter({
    publish: () => {}, gameTickMs: 50, content: () => content,
    session: { titleActivate: () => {}, titleHasSave: () => true, titleSaveInfo: () => run },
  });
  adapter.mount();
  for (let i = 0; i < 6 && adapter.status().phase !== 'menu'; i += 1) adapter.handlePointer(120, 200);
  if (adapter.status().phase !== 'menu') adapter.tick(50);
  const r0 = ROP2_MAIN_MENU_ROWS[0].origin;
  adapter.handlePointer(r0.x, r0.y);
  assert.equal(adapter.handlePointer(120, ROW_Y(1)), 'confirm:continue');
  const plan = adapter.plan();
  const info = plan.draws.filter((d) => d.kind === 'text' && d.color === '#fdff9a');
  assert.deepEqual(info.map((t) => [t.text, t.x, t.y]), [[`1층 ${content.roomTitleByMap.get(0).name}`, 120, 147], ['양수연 00:01:05', 120, 161]]);
  assert.deepEqual(plan.notes, [], 'no save-info-unavailable note once the record is read');
});

test('Title_KeyPressed ignores the key code: arrows advance the title like OK', () => {
  // Title_SetElementFunc: r2 (the key handler) = GOT[0x1ec] @0x38548; the
  // R_ARM_RELATIVE slot (VA 0x8bf44, file VA-0x1000) holds Title_KeyPressed.
  assert.equal(u32(0x38548), 0xe7942003, 'ldr r2,[r4,r3] @0x38548');
  assert.equal(u32(0x3857c), 0x1ec, 'GOT offset literal');
  assert.equal(BIN.readUInt32LE(0x8bf44 - 0x1000), 0x385e4, 'GOT slot = Title_KeyPressed');
  assert.equal(u32(0x385f8), 0xe5d23000, 'Title_KeyPressed reads only _iTitleMot (r0 = key unused)');
  for (const key of ['up', 'down', 'left', 'right']) {
    const adapter = createRoP2TitleAdapter({ publish: () => {}, gameTickMs: 50, session: {} });
    adapter.mount();
    assert.equal(adapter.status().mot, 'intro');
    adapter.handleKey(key);
    assert.equal(adapter.status().mot, 'idle', `${key} skips the intro`);
    adapter.handleKey(key);
    assert.equal(adapter.status().mot, 'exit', `${key} leaves idle`);
    assert.equal(adapter.handleKey(key), 'title-to-menu', `${key} stages LoadFrame(5) from exit motion`);
    assert.equal(adapter.status().phase, 'title', `${key} holds title until LoadFrame_Process`);
    adapter.tick(50);
    assert.equal(adapter.status().phase, 'menu', `${key} opens menu on LoadFrame(5) callback`);
  }
});
