/** Pack-3 ROOM PLAY LOGIC faithfulness — world tap, stepped cursor, zone cond
 *  eval per tap, door/edge crossing/banners, map ops and deferred load, scene-enter
 *  tails, busy/re-entry guards, and the hotspot consume path.
 *
 *  READ-ONLY job: pins native words (with addresses) from `libroomofprey3.arm32`
 *  (= `guest3.arm32`), compares with port (`cursor3.js`, `cond.js`, `vm-rop3.js`,
 *  `app.js` world-tap region). DEFECT pins are GREEN by design with "fix means"
 *  lines.
 *
 *  Native binary: `.analysis/rop3/native/guest3.arm32` (VA == file offset).
 *  Fixture: `tests/fixtures/rop3-room-play-faithful/native-words.json`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { RoP3GameSession } from '../src/game/rop3/vm-rop3.js';
import { rop3MiniMapIdxS8 } from '../src/game/rop3/state3.js';
import { ROP3_PACK } from '../src/game/registry.js';
import { loadWorld, newSession } from './fixtures/rop3-routes/lib.mjs';
import {
  ROP3_DP,
  ROP3_CURSOR_COLLISION,
  ROP3_EDGE_BAND,
  ROP3_DIR,
  ROP3_EDGE_PRIORITY,
  ROP3_EVENT_NONE,
  ROP3_EDGE_NONE,
  ROP3_EVENT_NON_INTERACTIVE,
  ROP3_TRIGGER_OK,
  ROP3_TRIGGER_ENTRY,
  ROP3_CURSOR_TYPE,
  ROP3_CURSOR_LIMITS,
  ROP3_CURSOR_CLAMP,
  rop3MapViewRect,
  cursorStartPointRoP3,
  cursorInitRoP3,
  cursorCollisionRectRoP3,
  rectsOverlapInclusiveRoP3,
  edgeGateOpenRoP3,
  checkMapEdgeRoP3,
  hitTestRoP3,
  screenToWorldRoP3,
  worldToScreenRoP3,
  cursorMoveToRoP3,
  cursorRefreshRoP3,
  worldInputEnabledRoP3,
  cursorUseItemId,
  cursorSetItemRoP3,
  useItemIdEqRoP3,
  itemUseRefusalRoP3,
  resolveWorldTapRoP3,
  resolveRoP3WorldInput,
  rop3CameraState,
} from '../src/game/rop3/cursor3.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, '..');
const FIXTURE = JSON.parse(fs.readFileSync(
  path.join(HERE, 'fixtures', 'rop3-room-play-faithful', 'native-words.json'), 'utf8'));
const NATIVE_LIB = path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32');
const BIN = fs.readFileSync(NATIVE_LIB);
const u32 = (va) => BIN.readUInt32LE(va);
const hx = (n) => `0x${(n >>> 0).toString(16).padStart(8, '0')}`;
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};
const gotWord = (va) => BIN.readUInt32LE(va - 0x1000); // RW PT_LOAD: file = VA - 0x1000

function freshRoP3() {
  return new RoP3GameSession({
    maps: [], sprites: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
}

function navMaps() {
  const mk = (id) => ({
    id, sceneId: id, imageId: 0, doors: [], sprites: [],
    conditions: { count: 1, chunks: [{ id: 0, hex: '' }] },
    functions: { count: 0, chunks: [] },
    strings: { entries: [] },
  });
  return [mk(92), mk(93), mk(95)];
}

function freshNavRoP3() {
  const s = new RoP3GameSession({
    maps: navMaps(), sprites: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
  s.enterMap(92);
  return s;
}

/* ================= 1. native spot words (fixture vs binary) ================= */

test('fixture spot words match the shipped guest3 binary', () => {
  for (const [vaHex, words] of Object.entries(FIXTURE.words)) {
    const va = parseInt(vaHex, 16);
    words.forEach((want, i) => {
      assert.equal(hx(u32(va + 4 * i)), want, `native ${vaHex}+${4 * i} (fixture pin)`);
    });
  }
});

/* ================= 2. PC+8 jump tables ================= */

test('PC+8 applied: onFunctions dispatch @0x4ac80 -> base 0x4ac88, DEFAULT at +4', () => {
  assert.equal(hx(u32(0x4ac7c)), '0xe350006a', 'cmp r0, #0x6a (106 opcodes)');
  assert.equal(hx(u32(0x4ac80)), '0x908ff100', 'addls pc, pc, r0, lsl #2');
  assert.equal(hx(u32(0x4ac84)), '0xea00006e', 'DEFAULT b @0x4ae44');
  assert.equal(branchTarget(0x4ac80 + 8 + 39 * 4), 0x4b00c, 'op39 -> 0x4b00c (setObjScript)');
});

test('PC+8 applied: setObjScript dispatch @0x45738 -> base 0x45740, DEFAULT at +4', () => {
  assert.equal(hx(u32(0x45728)), '0xe2402027', 'sub r2, r0, #0x27 (sub 39)');
  assert.equal(hx(u32(0x45734)), '0xe3520004', 'cmp r2, #4');
  assert.equal(hx(u32(0x45738)), '0x908ff102', 'addls pc, pc, r2, lsl #2');
  assert.equal(hx(u32(0x4573c)), '0xea000018', 'DEFAULT b @0x457a4');
  assert.equal(branchTarget(0x45738 + 8 + 0 * 4), 0x457a8, 'case 0 (op39) -> 0x457a8 (Objects_setMotion)');
  assert.equal(branchTarget(0x45738 + 8 + 1 * 4), 0x45810, 'case 1 (op40) -> 0x45810 (Objects_setDoorState)');
  assert.equal(branchTarget(0x45738 + 8 + 2 * 4), 0x458a4, 'case 2 (op41) -> 0x458a4 (Objects_setDoorExist)');
  assert.equal(branchTarget(0x45738 + 8 + 4 * 4), 0x45754, 'case 4 (op43) -> 0x45754 (Objects_setShow)');
});

test('PC+8 applied: tickMovie dispatch @0x49d74 -> base 0x49d7c, DEFAULT at +4', () => {
  assert.equal(hx(u32(0x49d70)), '0xe3530066', 'cmp r3, #0x66');
  assert.equal(hx(u32(0x49d74)), '0x908ff103', 'addls pc, pc, r3, lsl #2');
  assert.equal(hx(u32(0x49d78)), '0xea00007c', 'DEFAULT b @0x49f70');
});

test('PC+8 applied: KeyProc dispatch @0x50f3c -> base 0x50f44, DEFAULT at +4', () => {
  assert.equal(hx(u32(0x50f34)), '0xe2803010', 'add r3, r0, #0x10');
  assert.equal(hx(u32(0x50f38)), '0xe3530049', 'cmp r3, #0x49');
  assert.equal(hx(u32(0x50f3c)), '0x908ff103', 'addls pc, pc, r3, lsl #2');
  assert.equal(hx(u32(0x50f40)), '0xea000054', 'DEFAULT b @0x51098');
});

test('PC+8 applied: GameFrame_checkTouchPoint actCode dispatch @0x4f84c -> base 0x4f854', () => {
  assert.equal(hx(u32(0x4f840)), '0xe2400dea', 'sub r0, r0, #0x3a80');
  assert.equal(hx(u32(0x4f844)), '0xe2400018', 'sub r0, r0, #0x18 (total -15000)');
  assert.equal(hx(u32(0x4f848)), '0xe3500006', 'cmp r0, #6');
  assert.equal(hx(u32(0x4f84c)), '0x908ff100', 'addls pc, pc, r0, lsl #2');
  assert.equal(hx(u32(0x4f850)), '0xea000008', 'DEFAULT b @0x4f878');
});

test('PC+8 applied: Cursor_moveAndCheck dir dispatch @0x36c84 -> base 0x36c8c', () => {
  assert.equal(hx(u32(0x36c80)), '0xe3500003', 'cmp r0, #3');
  assert.equal(hx(u32(0x36c84)), '0x908ff100', 'addls pc, pc, r0, lsl #2');
  assert.equal(hx(u32(0x36c88)), '0xea000013', 'DEFAULT b @0x36cdc');
  assert.equal(branchTarget(0x36c84 + 8 + 0 * 4), 0x36d24, 'dir 0 (UP) -> 0x36d24');
  assert.equal(branchTarget(0x36c84 + 8 + 1 * 4), 0x36c9c, 'dir 1 (DOWN) -> 0x36c9c');
  assert.equal(branchTarget(0x36c84 + 8 + 2 * 4), 0x36d68, 'dir 2 (LEFT) -> 0x36d68');
  assert.equal(branchTarget(0x36c84 + 8 + 3 * 4), 0x36ce0, 'dir 3 (RIGHT) -> 0x36ce0');
});

/* ================= 3. The 19 States of RoP3 Room Play ================= */

test('State 1: idle tap -> move cursor (geometry exact from Map_initVar @0x71600)', () => {
  const view = rop3MapViewRect(240, 400);
  assert.deepEqual(ROP3_DP, { x: 0, y: 45, w: 240, h: 280 });
  const pt = screenToWorldRoP3(120, 200, view);
  assert.deepEqual(pt, { x: 120, y: 215 }); // y = 200 - 45 + camY(60) = 215
  const cur = cursorInitRoP3(view, -1);
  const moved = cursorMoveToRoP3(cur, { x: 0, y: 0 }, view, pt.x, pt.y, {});
  assert.equal(moved.cursor.x, 120);
  assert.equal(moved.cursor.y, 215);
});

test('State 2: tap hotspot (sprite) -> trigger 2 dispatch (Cursor_doingOkKey @0x35d5c)', () => {
  const view = rop3MapViewRect(240, 400);
  const cur = cursorInitRoP3(view, -1);
  const world = {
    objects: [{ x: 120, y: 200, eventId: 5, enabled: true, rect: { x: -8, y: -7, w: 18, h: 16 } }],
  };
  const verdict = resolveWorldTapRoP3({
    g: { titleBannerStep: -1 }, logicalX: 120, logicalY: 200,
    cursor: cur, camera: { x: 0, y: 0 }, view, world, cameraState: 0,
  });
  assert.equal(verdict.type, 'hotspot');
  assert.equal(verdict.trigger, ROP3_TRIGGER_OK); // trigger 2
  assert.equal(verdict.eventId, 5);
});

test('State 3: tap zone whose cond is false -> silent (checkEvent @0x4bc80 returns 0)', () => {
  const s = freshRoP3();
  // dispatchEvent with non-existent / empty chunk returns false without error
  const res = s.dispatchEvent(2, 999);
  assert.equal(res, false);
  assert.equal(s.effects.length, 0);
  assert.equal(s.wait, null);
});

test('State 4: edge band open -> moveEdge(255, dir) (gate-first LEFT->RIGHT->UP->DOWN)', () => {
  const view = rop3MapViewRect(240, 400);
  assert.deepEqual(ROP3_EDGE_PRIORITY, [2, 3, 0, 1]); // LEFT, RIGHT, UP, DOWN
  const cur = cursorInitRoP3(view, -1);
  const world = {
    edgeMap: [1, 2, 3, 4], // all open
  };
  // Tap near left edge (x <= 15)
  const verdict = resolveWorldTapRoP3({
    g: { titleBannerStep: -1 }, logicalX: 10, logicalY: 200,
    cursor: cur, camera: { x: 0, y: 0 }, view, world, cameraState: 0,
  });
  assert.equal(verdict.type, 'edge');
  assert.equal(verdict.dir, ROP3_DIR.LEFT);
  assert.equal(verdict.trigger, ROP3_TRIGGER_ENTRY); // 255
  assert.equal(verdict.eventId, 3);
});

test('State 5: edge band closed -> fall through to door/zone beneath', () => {
  const view = rop3MapViewRect(240, 400);
  const cur = cursorInitRoP3(view, -1);
  const world = {
    edgeMap: [0, 0, 0, 0], // all closed (s8 <= 0)
    doors: [{ x: 5, y: 195, w: 20, h: 20, eventId: 10, imageIndex: -1, state: 1 }],
  };
  const verdict = resolveWorldTapRoP3({
    g: { titleBannerStep: -1 }, logicalX: 10, logicalY: 200,
    cursor: cur, camera: { x: 0, y: 0 }, view, world, cameraState: 0,
  });
  assert.equal(verdict.type, 'hotspot');
  assert.equal(verdict.kind, 'door');
  assert.equal(verdict.eventId, 10);
});

test('State 6: tap while banner animates -> consume-gated (gate _eventManager[0x41c] & 0x80)', () => {
  const view = rop3MapViewRect(240, 400);
  const cur = cursorInitRoP3(view, 0); // bannerStep 0 = bit 7 NOT set
  const verdict = resolveWorldTapRoP3({
    g: { titleBannerStep: 0 }, logicalX: 120, logicalY: 200,
    cursor: cur, camera: { x: 0, y: 0 }, view, world: {}, cameraState: 0,
  });
  assert.equal(verdict.type, 'consume-gated');
  assert.equal(verdict.reason, 'banner');
});

test('State 7: tap while camera pans -> consume-gated (Map_getCameraState @0x7254c != 0)', () => {
  const view = rop3MapViewRect(240, 400);
  const cur = cursorInitRoP3(view, -1);
  const verdict = resolveWorldTapRoP3({
    g: { titleBannerStep: -1 }, logicalX: 120, logicalY: 200,
    cursor: cur, camera: { x: 0, y: 0 }, view, world: {}, cameraState: 1,
  });
  assert.equal(verdict.type, 'consume-gated');
  assert.equal(verdict.reason, 'camera');
});

test('State 8: tap outside show rect -> consume-outside-map (Y-first abort @0x36520)', () => {
  const view = rop3MapViewRect(240, 400);
  const cur = cursorInitRoP3(view, -1);
  // Y < 45 is outside show rect [45, 325]
  const verdict = resolveWorldTapRoP3({
    g: { titleBannerStep: -1 }, logicalX: 120, logicalY: 20,
    cursor: cur, camera: { x: 0, y: 0 }, view, world: {}, cameraState: 0,
  });
  assert.equal(verdict.type, 'consume-outside-map');
});

test('State 9: tap during dialogue/select/popup -> VM re-entry throws event busy', () => {
  const s = freshRoP3();
  s.wait = 'dialogue';
  assert.throws(() => s.dispatchEvent(2, 1), /event busy/);
  s.wait = 'select';
  assert.throws(() => s.dispatchEvent(2, 1), /event busy/);
  s.wait = 'popup';
  assert.throws(() => s.dispatchEvent(2, 1), /event busy/);
});

test('State 10: tap during fade/effect wait -> native BUSY byte locks out input', () => {
  // Native tickMovie @0x4a01c returns 1 (BUSY) on the finishing frame
  assert.equal(hx(u32(0x4a01c)), '0xe3a00001', 'mov r0, #1 (BUSY return on procEvt finish)');
  assert.equal(hx(u32(0x4a020)), '0xe8bd8070', 'pop {r4, r5, r6, pc}');
});

test('State 11: door transition via op61 + deferred load -> setLoadWhat(4) + changeLoadRes @0x50d48', () => {
  const s = freshNavRoP3();
  s.execute({ id: 0, pc: 0 }, { opcode: 61, operands: [93], offset: 0 });
  assert.equal(s.pendingMapId, 93);
  assert.equal(s.wait, 'yield');
  s.tick(); // tickEvent end: LoadFrame_setLoadWhat(4) @0x4bfa0 requests the loader
  assert.equal(s.mapId, 92, 'the request frame does not load');
  assert.equal(s.wait, 'loader');
  s.tick(); // LoadFrame_Process/Finalize: changeLoadRes @0x50d48 + onMsgMapLoaded
  assert.equal(s.mapId, 93);
});

test('State 12: scene-enter cursor reset -> Cursor_initValue @0x37200 centers cursor using DPX/DPY', () => {
  const view = rop3MapViewRect(240, 400);
  const start = cursorStartPointRoP3(view);
  assert.equal(start.x, 0 + 0 + (240 >> 1)); // 120
  assert.equal(start.y, 60 + 45 + (280 >> 1)); // 245 (camY=60, DPY=45, ShowH=280)
});

test('State 13: scene-enter _useData re-home -> GameData_initUseData @0x4f678', () => {
  // Native initUseData disarms item cursor, zeroes tuple to -1, re-homes actor
  assert.equal(hx(u32(0x4f698)), '0xe3e00000', 'mvn r0, #0 (-1)');
  assert.equal(hx(u32(0x4f69c)), '0xe1a01000', 'mov r1, r0 (-1)');
  assert.equal(branchTarget(0x4f6a0), 0x35a68, 'bl Cursor_setItemCursor(-1, -1)');
  assert.equal(hx(u32(0x4f6b4)), '0xe5c32002', 'strb r2, [r3, #2] (_useData[2] = -1)');
  assert.equal(hx(u32(0x4f6b8)), '0xe1c320b0', 'strh r2, [r3] (_useData[0] = -1)');
  assert.equal(hx(u32(0x4f6c0)), '0xe5c32003', 'strb r2, [r3, #3] (_useData[3] = curPlayerIdx)');
});

test('State 14: stepped cursor (key) vs touch -> 5px/press, clamps [8, mapW-10]/[7, mapH-9]', () => {
  assert.equal(ROP3_CURSOR_CLAMP.xLo, 8);
  assert.equal(ROP3_CURSOR_CLAMP.xHi, -10);
  assert.equal(ROP3_CURSOR_CLAMP.yLo, 7);
  assert.equal(ROP3_CURSOR_CLAMP.yHi, -9);
  // Cursor_initValue step byte = 5 @0x37220
  assert.equal(hx(u32(0x37218)), '0xe3a03005', 'mov r3, #5');
  assert.equal(hx(u32(0x3721c)), '0xe5956000', 'ldr r6, [r5]');
  assert.equal(hx(u32(0x37220)), '0xe5c63000', 'strb r3, [r6] (step 5)');
});

test('State 15: edge/tap math at 240x400 -> DP {0, 45, 240, 280} derived live from lcdH-310>>1', () => {
  assert.equal(hx(u32(0x71638)), '0xe3a0cf46', 'mov ip, #0x118 (280)');
  assert.equal(hx(u32(0x7164c)), '0xc24ccf4d', 'subgt ip, ip, #0x134');
  assert.equal(hx(u32(0x71650)), '0xc24cc002', 'subgt ip, ip, #2 (total -310)');
  assert.equal(hx(u32(0x71654)), '0xc1a0c78c', 'lslgt ip, ip, #0xf');
  assert.equal(hx(u32(0x7165c)), '0xc1a0482c', 'lsrgt r4, ip, #0x10 ((400-310)/2 = 45)');
});

test('State 16: softkey band never steals room taps -> stuGetActCode @0x8fdb8', () => {
  assert.equal(branchTarget(0x4f82c), 0x8fdb8, 'bl stuGetActCode');
  assert.equal(hx(u32(0x4f838)), '0xe3700001', 'cmn r0, #1 (actCode == -1)');
  assert.equal(branchTarget(0x4f83c), 0x4f8bc, 'beq 0x4f8bc (world tap branch)');
});

test('State 17: double tap -> no gesture timer; each press scans at current cursor', () => {
  // KeyPressed checks _iKeyCode == -9999 @0x50584, KeyReleased clears it @0x51260
  assert.equal(hx(u32(0x50574)), '0xe3e03c27', 'mvn r3, #0x2700');
  assert.equal(hx(u32(0x5057c)), '0xe243300e', 'sub r3, r3, #0xe (-9999)');
  assert.equal(hx(u32(0x50584)), '0xe1520003', 'cmp r2, r3');
});

test('State 18: door-state replay @0x4eae0 -> Objects_setDoorState @0x84c4c', () => {
  assert.equal(branchTarget(0x4585c), 0x84c4c, 'bl Objects_setDoorState');
  assert.equal(branchTarget(0x458a0), 0x4d3b4, 'b GameData_setSwitchDoor');
});

test('State 19: hotspot consume path -> op39 kind 3 writes [record, #0x17], Objects_getEvtObjCol reads it', () => {
  // Writer: Objects_setMotion @0x83694 kind 3 writes action @0x836ec
  assert.equal(hx(u32(0x836a8)), '0xe3500003', 'cmp r0, #3 (kind 3)');
  assert.equal(hx(u32(0x836ec)), '0xe5c12017', 'strb r2, [r1, #0x17] (action byte write)');
  // Reader: Objects_getEvtObjCol @0x83800 kind 3 reads action @0x839c0, 0x839f8, 0x83a38, 0x83a80
  assert.equal(hx(u32(0x839c0)), '0xe1d711d7', 'ldrsb r1, [r7, #0x17] (action byte read for ColH)');
  assert.equal(hx(u32(0x839f8)), '0xe1d711d7', 'ldrsb r1, [r7, #0x17] (action byte read for ColW)');
  assert.equal(hx(u32(0x83a38)), '0xe1d711d7', 'ldrsb r1, [r7, #0x17] (action byte read for ColY)');
  assert.equal(hx(u32(0x83a80)), '0xe1d711d7', 'ldrsb r1, [r7, #0x17] (action byte read for ColX)');
});

/* ================= 4. DEFECT PINS (GREEN with "fix means") ================= */

test('DEFECT D1 FIXED: VM op39 kind-3 sprite motion write lands; hotspot dies with the pickup', () => {
  const s = new RoP3GameSession({
    maps: navMaps(), sprites: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
  // Execute op39 with kind=3, index=1, action=1, hold=0
  s.execute({ id: 0, pc: 0 }, { opcode: 39, operands: [3, 1, 1, 0], offset: 0 });
  // vm-rop3.js case 39 now records g.spriteMotions[index] = action for kind 3
  // (Objects_setMotion @0x836ec `strb r2,[record+0x17]`), the byte
  // Objects_getEvtObjCol @0x83800 kind 3 reads back as the collision action.
  assert.equal(s.game.spriteMotions[1], 1, 'op39 kind 3 must land the action byte');
  assert.equal(s.spriteMotion(1), 1, 'session reader exposes the live action');
  // Move-back-means: the pre-D1 port only handled u8(operands[0]) === 1
  // (topObjMot), so this assertion was `s.game.spriteMotions[1] === undefined`
  // and the host pinned `rec?.collision?.[0]` in src/app.js:17729, leaving a
  // picked-up hotspot clickable across taps. Reverting the kind-3 arm turns
  // this test red again.
  s.enterMap(92);
  assert.equal(s.game.spriteMotions[1], undefined, 'enterMap re-inits objects (loader action 0), as Objects_loadObject does');
  assert.equal(s.spriteMotion(1), 0, 'reader defaults a cleared row to action 0');
});

test('DEFECT D2 FIXED: resolveRoP3WorldInput consumes a tap while the VM is in wait/delay', () => {
  const s = freshRoP3();
  s.wait = 'delay';
  const view = rop3MapViewRect(240, 400);
  const cur = cursorInitRoP3(view, -1);
  const verdict = resolveRoP3WorldInput({
    session: s, logicalX: 120, logicalY: 200, view,
    objects: [], camera: { x: 0, y: 0 }, cursor: cur, cameraState: 0,
  });
  // The EventMgr busy byte owns the frame: the tap is an inert consume, never
  // a dispatch or a cursor move (src/app.js:17786 DIFF drops the same tap
  // before the world resolver in the native shape).
  assert.equal(verdict.type, 'consume-gated');
  assert.equal(verdict.reason, 'busy');
  assert.equal(verdict.verb, null);
  // Move-back-means: pre-D2 the port admitted the tap (verdict.type === 'move'
  // here) and either fired prematurely or threw `event busy` from the
  // dispatched chunk. Removing the `session.wait !== null` gate in
  // cursor3.js resolveRoP3WorldInput turns this red again.
});

test('DEFECT D3 PIN (green): census map-change-transition was UNCOMPARED; now verified at 0x50d48', () => {
  // Verified GameFrame_changeLoadRes @0x50d48
  assert.equal(branchTarget(0x50d60), 0x770c0, '1. Map_loadMap');
  assert.equal(branchTarget(0x50d64), 0x37200, '2. Cursor_initValue');
  assert.equal(branchTarget(0x50d68), 0x50670, '3. GameFrame_InitValue');
  assert.equal(branchTarget(0x50d70), 0x4f678, '4. GameData_initUseData');
});

/* ================= 5. Phone-case blindness pins ================= */

test('phone-case blindness: rop3-world-tap-object-event cannot see hotspot consume (second tap)', () => {
  const caseFile = fs.readFileSync(path.join(ROOT, 'tests', 'headless', 'rop3-cases.mjs'), 'utf8');
  // Case only taps once and asserts lit > 200 + dispatched
  assert.ok(caseFile.includes('rop3-world-tap-object-event'));
  assert.ok(!caseFile.includes('rop3WorldTapObjectSecondTap') && !caseFile.includes('acquire-once'));
});

test('phone-case blindness: rop3-world-tap-door-transition cannot see native changeLoadRes driver words', () => {
  const caseFile = fs.readFileSync(path.join(ROOT, 'tests', 'headless', 'rop3-cases.mjs'), 'utf8');
  assert.ok(!caseFile.includes('0x50d48') && !caseFile.includes('changeLoadRes'));
  assert.ok(!caseFile.includes('0x4f678') && !caseFile.includes('initUseData'));
});

test('phone-case blindness: rop3-world-tap-banner-gate cannot see camera or fade swallow', () => {
  const caseFile = fs.readFileSync(path.join(ROOT, 'tests', 'headless', 'rop3-cases.mjs'), 'utf8');
  const bannerIdx = caseFile.indexOf('rop3WorldTapBannerGate');
  const doorIdx = caseFile.indexOf('rop3WorldTapDoorTransition');
  const bannerCase = caseFile.slice(bannerIdx, doorIdx);
  assert.ok(!bannerCase.includes('cameraState') && !bannerCase.includes('tickMovie'));
});

test('phone-case blindness: rop3-world-tap-edge-cross cannot see closed edge fall-through', () => {
  const caseFile = fs.readFileSync(path.join(ROOT, 'tests', 'headless', 'rop3-cases.mjs'), 'utf8');
  assert.ok(caseFile.includes('rop3-world-tap-edge-cross'));
  assert.ok(!caseFile.includes('edgeGateClosed') && !caseFile.includes('fallthrough'));
});

/* ================= 6. [P3-C31] _iMiniMapIdx stamp & readers ================= */

test('[P3-C31] Map_eventSceneInfo @0x722c0 stores SCR[5] into _iMiniMapIdx on every Map_loadMap, before setEventData', () => {
  assert.equal(u32(0x722fc), 0xe59f1028, 'ldr r1,[pc,#0x28] -> literal @0x7232c');
  assert.equal(u32(0x7232c), 0x834, 'GOT slot +0x834');
  assert.equal(gotWord(0xa6900 + 0x834), 0xbe365, '_iMiniMapIdx');
  assert.equal(gotWord(0xa6900 + 0x188), 0xbe424, '_iCurMiniIdx: a DIFFERENT byte');
  assert.equal(gotWord(0xa6900 + 0x714), 0xbe430, '_iBackImgIdx');
  assert.equal(u32(0x72300), 0xe7933001, 'ldr r3,[r3,r1]');
  assert.equal(u32(0x72304), 0xe5d01005, 'ldrb r1,[r0,#5]: SCR byte 5, unsigned');
  assert.equal(u32(0x72308), 0xe5c31000, 'strb r1,[r3]: the raw byte');
  assert.equal(branchTarget(0x77140), 0x722c0, 'Map_loadMap -> Map_eventSceneInfo');
  assert.equal(branchTarget(0x771a8), 0x4c484, '... then EventMgr_setEventData');
  assert.equal(branchTarget(0x771c0), 0x4f43c, '... then GameData_checkSituSwOn');
  assert.equal(u32(0x7d0a8), 0xe5c25000, 'LoadMiniGame strb slot -> _iCurMiniIdx');
  assert.equal(u32(0x7d0b0), 0xe5c36000, 'LoadMiniGame strb back -> _iBackImgIdx');
});

test('[P3-C31] _iMiniMapIdx: 17 GOT+0x834 users, four strb writers, every reader ldrsb except the raw save', () => {
  const sites = [];
  for (let va = 0; va + 4 <= 0xa57f0; va += 4) {
    const w = u32(va);
    if ((w & 0x0f7f0000) !== 0x051f0000) continue; // ldr rX,[pc,#±imm]
    const imm = w & 0xfff;
    const lit = (va + 8 + (((w >>> 23) & 1) ? imm : -imm)) >>> 0;
    if (lit + 4 <= 0xa57f0 && u32(lit) === 0x834) sites.push(va);
  }
  assert.deepEqual(sites, [0x4d8e4, 0x4df8c, 0x4e44c, 0x4fc3c, 0x6bb90, 0x6c3a4, 0x715ac, 0x722fc, 0x74b3c,
    0x8662c, 0x869b4, 0x86bf8, 0x86cd0, 0x86e8c, 0x86ee8, 0x8e77c, 0x8ef60]);
  assert.equal(u32(0x4d8fc), 0xe5ca5000, 'initDGameData: strb r5(0),[sl]');
  assert.equal(u32(0x4dfac), 0xe5cce000, 'loadDGameData: strb lr(record+0x19),[ip]');
  assert.equal(u32(0x715d0), 0xe5c12000, 'Map_initGlobal: strb r2(0),[r1]');
  assert.equal(u32(0x72308), 0xe5c31000, 'Map_eventSceneInfo: strb r1(SCR[5]),[r3]');
  for (const va of [0x4fc44, 0x6bba8, 0x6c3b8, 0x74b54, 0x86634, 0x869c0, 0x86c00, 0x86ce4, 0x86e94, 0x86eb4, 0x86ef0, 0x86f58, 0x8e78c, 0x8ef68]) {
    assert.equal((u32(va) & 0xfff00fff) >>> 0, 0xe1d000d0, `ldrsb @${hx(va)}`);
  }
  assert.equal(u32(0x4e464), 0xe5dcb000, 'saveDGameData: ldrb (raw)');
  assert.equal(u32(0x4e4b8), 0xe5cdb025, '... strb [sp,#0x25] = dg_u+0x19');
});

test('[P3-C31] every shipped scene stamps its own SCR[5] (raw) before its entry script; 255 reads -1 in exactly ten scenes', () => {
  const world = loadWorld();
  const census = new Map();
  const sentinel = [];
  for (const [id, scene] of world.scenario.byScene) {
    const s = newSession(world);
    s.game.miniMapIdx = 0x5a; // no scene carries 90: proves the load overwrote it
    const seen = [];
    const evalQ = s.evaluateAndQueue.bind(s);
    s.evaluateAndQueue = (...a) => { seen.push(s.game.miniMapIdx); return evalQ(...a); };
    s.loadMap(id);
    assert.equal(s.mapId, id);
    assert.equal(s.game.miniMapIdx, scene.header.b5, `scene ${id}`);
    if (seen.length > 0) assert.equal(seen[0], scene.header.b5, `scene ${id}: stamped before checkEvent(-1,0)`);
    census.set(scene.header.b5, (census.get(scene.header.b5) ?? 0) + 1);
    if (rop3MiniMapIdxS8(s.game) === -1) sentinel.push(id);
  }
  assert.deepEqual(sentinel, [120, 132, 205, 208, 209, 210, 211, 212, 215, 216]);
  assert.deepEqual([...census.keys()].sort((a, b) => a - b), [...Array.from({ length: 43 }, (_, i) => i), 44, 255]);
  assert.equal(census.get(0), 23);
  assert.equal(census.get(255), 10);
  const at = (id) => world.scenario.byScene.get(id).header.b5;
  assert.deepEqual([0, 1, 2, 27, 41, 63, 165].map(at), [0, 0, 1, 14, 10, 7, 44]);
});

test('[P3-C31] the stamp precedes the entry chunk; an empty scene stamps; a header-less map leaves the cell; the ldrsb view', () => {
  const mk = (id, b5, entry) => ({
    id, sceneId: id, imageId: 0, doors: [], sprites: [],
    ...(b5 === undefined ? {} : { header: { room: 0, b5 } }),
    conditions: entry ? { count: 1, chunks: [{ id: 0, position: 0, length: 1, hex: '00' }] } : { count: 0, chunks: [] },
    functions: entry ? { count: 1, chunks: [{ id: 0, position: 0, length: 2, hex: '1601' }] } : { count: 0, chunks: [] },
    strings: { count: 0, entries: [] },
  });
  const s = new RoP3GameSession({
    maps: [mk(1, 0x0d, true), mk(2, 0xff, false), mk(3, undefined, true)], sprites: [],
    imageDimensions: new Map([[0, { w: 240, h: 400 }]]), gamePack: ROP3_PACK, clearCount: 0,
  });
  assert.equal(s.game.miniMapIdx, 0, 'Map_initGlobal @0x715d0: 0');
  const seen = [];
  const evalQ = s.evaluateAndQueue.bind(s);
  s.evaluateAndQueue = (...a) => { seen.push(s.game.miniMapIdx); return evalQ(...a); };
  s.enterMap(1);
  assert.equal(seen[0], 13, 'stamped before the entry chunk runs');
  s.enterMap(2);
  assert.equal(s.game.miniMapIdx, 0xff, 'the zero-count scene path stamps too (raw 255)');
  assert.equal(rop3MiniMapIdxS8(s.game), -1);
  s.enterMap(3);
  assert.equal(s.game.miniMapIdx, 0xff, 'no SCR header: nothing to stamp, nothing invented');
  assert.deepEqual([rop3MiniMapIdxS8({ miniMapIdx: 44 }), rop3MiniMapIdxS8({ miniMapIdx: 0x80 }), rop3MiniMapIdxS8({})], [44, -128, 0]);
});

test('[P3-C09] the kind-3 hit boxes of rooms 100/101 come from the +230 records (Unicorn Objects_getEvtObjCol)', async () => {
  const { createRoP3Boot } = await import('../src/game/rop3/boot.js');
  const A3 = path.join(ROOT, 'public', 'assets3');
  const fetchJson = async (n) => JSON.parse(fs.readFileSync(path.join(A3, n), 'utf8'));
  const renderer = { ctx: { canvas: { width: 240, height: 400 } }, loadImage: async () => ({ width: 1, height: 1, px: new Uint8ClampedArray(4) }) };
  // Unicorn: the real Objects_loadObject + SP_loadSprite + Objects_getEvtObjCol(c, 3, i) with map+4 = the scene's
  // room byte and [desc+0x17] = the entry script's motion; world [x, y, w, h] (w/h 0: no box).
  const NATIVE = {
    42: { motions: [0, 0, 0, 0, 1, 0, 1, 0, 0], hit: { 0: [56, 121, 16, 10], 2: [167, 115, 33, 85], 4: [277, 106, 21, 67], 8: [29, 171, 34, 32] } },
    41: { motions: [0, 0, 0, 0, 0, 1], hit: { 1: [254, 117, 12, 12], 3: [133, 169, 18, 23], 5: [149, 68, 18, 23] } },
  };
  for (const [sceneId, nat] of Object.entries(NATIVE)) {
    const boot = await createRoP3Boot({ renderer, fetchJson, href: 'http://localhost/?game=3', setStatus: () => {} });
    boot.enterScene(Number(sceneId)); // a fresh boot per scene: the entry leaves a screenFx wait
    const { col } = boot.session.world3Hooks.drawLists();
    nat.motions.forEach((m, i) => {
      assert.equal(boot.session.spriteMotion(i), m, `scene ${sceneId} sprite ${i}: entry motion`);
      const box = col(3, i);
      if (nat.hit[i]) assert.deepEqual(box, nat.hit[i], `scene ${sceneId} sprite ${i}`);
      else assert.deepEqual([box[2], box[3]], [0, 0], `scene ${sceneId} sprite ${i}: no box`);
    });
  }
});

test('[P3-C09] app rop3WorldObjects hit-tests second-set placements through rop3RoomSpritePair', async () => {
  const { runInNewContext } = await import('node:vm');
  const src = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  const a = src.indexOf('    function rop3WorldObjects() {');
  const b = src.indexOf('    /** Publish the +0x41c banner/camera gate state', a);
  assert.ok(a > 0 && b > a, 'rop3WorldObjects is present');
  const { loadRoP3Scenario } = await import('../src/game/rop3/scenario.js');
  const { parseSpriteRecord3 } = await import('../src/render/rop3/sprite.js');
  const { rop3RoomSpritePair } = await import('../src/resources/rop3/sprites.js');
  const { spriteCollisionRectRoP3 } = await import('../src/game/rop3/cursor3.js');
  const A3 = path.join(ROOT, 'public', 'assets3');
  const scenario = loadRoP3Scenario(JSON.parse(fs.readFileSync(path.join(A3, 'maps.json'), 'utf8')));
  const spritesJson = JSON.parse(fs.readFileSync(path.join(A3, 'sprites.json'), 'utf8'));
  const hits = (mapId, motions) => {
    const list = [...runInNewContext(`${src.slice(a, b)}\nrop3WorldObjects();`, {
      Uint8Array, // the host realm's: parseSpriteRecord3 rejects a foreign typed array
      rop3: { pack3: { scenario, spritesJson }, session: { mapId, game: { spriteMotions: {} }, spriteMotion: (i) => motions[i] } },
      rop3WorldObjCache: null, rop3SpriteDefCache: new Map(), parseSpriteRecord3, spriteCollisionRectRoP3, rop3RoomSpritePair,
    })];
    return list.map((o, i) => [i, o.rect.w > 0 ? [o.x + o.rect.x, o.y + o.rect.y, o.rect.w, o.rect.h] : null]).filter(([, r]) => r);
  };
  assert.deepEqual(hits(42, [0, 0, 0, 0, 1, 0, 1, 0, 0]), [[0, [56, 121, 16, 10]], [2, [167, 115, 33, 85]], [4, [277, 106, 21, 67]], [8, [29, 171, 34, 32]]]);
  assert.deepEqual(hits(41, [0, 0, 0, 0, 0, 1]), [[1, [254, 117, 12, 12]], [3, [133, 169, 18, 23]], [5, [149, 68, 18, 23]]]);
  assert.deepEqual(hits(1, [0, 0, 0, 0]), [[1, [105, 154, 12, 12]], [2, [190, 10, 36, 40]], [3, [69, 105, 15, 15]]], 'first set unchanged');
});

