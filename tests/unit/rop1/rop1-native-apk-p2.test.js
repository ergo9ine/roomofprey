// Consolidated unit suite (8 source files): tests/unit/rop1/rop1-native-apk-p2.test.js
import { describe as __suiteDescribe } from 'node:test';
import { resolve as __suiteResolve } from 'node:path';
import { createPack1NativeRandom } from '../../../src/game/native-random.js';
import { combineItems, disassembleItem, eligibleRoomEdge, hitTest, inspectAt, isRoomIdle, resolveSceneLayout, transferItemTo, tryRoomEdge, useItemOn, useTransferredItemOn } from '../../../src/game/player-actions.js';
import { ROP1_PACK, ROP2_PACK, ROP3_PACK, ROP4_PACK, ROP5_PACK, ROP6_PACK } from '../../../src/game/registry.js';
import { decodeFunctionChunk } from '../../../src/game/script.js';
import { getSwitchEvent, getSwitchQuest, insertItem, setSwitchEvent } from '../../../src/game/state.js';
import { GameSession } from '../../../src/game/vm.js';
import { invertCountForSnapshot } from '../../../src/render/background.js';
import { describeCursor } from '../../../src/render/native-cursor.js';
import { hitTestHudBottom, planHudForSnapshot, ROP1_HUD_DESCRIPTOR } from '../../../src/render/native-hud.js';
import * as render from '../../../src/render/native-secondary-menu.js';
import { flashlightRadiusFor, Renderer } from '../../../src/render/renderer.js';
import { dialogueLayout, effectImagePlacement, overlayForSnapshot, portraitPlacement, STANDARD_BORDER, STANDARD_FILL_ALPHA } from '../../../src/render/scene.js';
import { viewportGeometry } from '../../../src/render/viewport.js';
import { applyPngColorkey, bgmAudio, groupChildren, loadManifest, restorePackedOpaqueBlack, rgb565Of, singleImage, stripPngTrns } from '../../../src/resources/assets.js';
import { loadCatalogs } from '../../../src/resources/catalogs.js';
import * as cat from '../../../src/resources/catalogs.js';
import { INITIAL_BG_RESOLUTION, loadMaps, resolveInitialBg } from '../../../src/resources/maps.js';
import { directionParts, loadSprites, safeDirectionParts } from '../../../src/resources/sprites.js';
import { createBusyFrame, installBusyFrameInput } from '../../../src/ui/busy-frame.js';
import * as ui from '../../../src/ui/native-secondary-menu.js';
import { createNativeTitleMenu } from '../../../src/ui/native-title-menu.js';
import { extractHostFunctions } from '../../../tools/rop-audit/rop1-audio-fast-audit.mjs';
import { FIRST_CHAPTER_ROUTE } from '../../headless/first-chapter-data.mjs';
import { installHostInputState, loadFunctions } from '../../helpers/host-input-source.js';
import assert from 'node:assert/strict';
import fs, { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import zlib, { inflateRawSync } from 'node:zlib';
const __TESTS_DIR = __suiteResolve(import.meta.dirname, '../..');
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

// --- tests/rop1-s01-01-skip-op6.test.js ---
await __suiteDescribe("rop1-s01-01-skip-op6", async () => {
/**
 * S01-01 (and S04-01): Pack 1 opcode 6 (direct cursor move) returns
 * (_bSkipEvent != 0) in skip mode instead of yielding an extra frame.
 *
 * Native ground truth (libroomofprey1.arm32):
 * - EventMgr_onFunctions @ 0x388a0: jump table @ 0x388c4 + op*4 sends ops
 *   1, 2, 6, 7 (0x388c8, 0x388cc, 0x388dc, 0x388e0) to 0x389b4:
 *     0x389b4: bl EventMgr_setMovePos (0x3802c)
 *     0x389b8..0x389cc: ldrb r0, [_bSkipEvent @ 0x8bbd8]; subs r0, r0, #0;
 *                       movne r0, #1; pop {r4, r5, r6, pc}
 *   returning 1 (continue in EventMgr_doInterpreteScrit @ 0x39024 /
 *   EventMgr_tick @ 0x39380) when _bSkipEvent != 0, and 0 (one-frame yield,
 *   cleared next frame by EventMgr_tickMovie @ 0x37c28 -> 0x37e8c..0x37d50)
 *   when _bSkipEvent == 0.
 * - EventMgr_setMovePos @ 0x3802c: (op - 1) == 5 slot @ 0x380a0 -> 0x380bc
 *   calls Cursor_moveDirectX (0x31b14) then tail-calls Cursor_moveDirectY
 *   (0x31074) without arming Cursor_isCursorMoving (0x301e4).
 * - Fades already running when '#' sets _bSkipEvent (op 47 @ 0x37e60,
 *   op 44 @ 0x37e44; EventMgr_movieSkip @ 0x37a5c returns 0 at 0x37b8c for
 *   both) finish inside EventMgr_tickMovie -> 0x37d50 (returns 0), so
 *   EventMgr_tickEvent @ 0x39510 -> 0x3960c calls EventMgr_tick in the SAME
 *   frame and op 6 continues in that pump without an extra cursor frame.
 */

const root = new URL('..', __TESTS_URL);
const apkUrl = new URL('../roomofprey1_64bit_v6.apk', __TESTS_URL);
const mapsJson = JSON.parse(readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));
const manifest = JSON.parse(readFileSync(new URL('public/assets/manifest.json', root), 'utf8'));

function buildImageDimensions() {
  const byId = Object.fromEntries(manifest.images.map((im) => [im.id, im]));
  const dims = {};
  for (const r of manifest.records) {
    const m = /^mt\/_IMG_M_(\d+)$/.exec(r.name || '');
    const first = r.imageIds?.[0];
    if (m && first && byId[first]) {
      dims[Number(m[1])] = { w: byId[first].width, h: byId[first].height };
    }
  }
  return dims;
}
const imageDimensions = buildImageDimensions();

function readZipEntry(zipBytes, entryName) {
  let eocd = -1;
  for (let i = zipBytes.length - 22; i >= Math.max(0, zipBytes.length - 65557); i -= 1) {
    if (zipBytes.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  assert.ok(eocd >= 0, 'ZIP EOCD present');
  const cdCount = zipBytes.readUInt16LE(eocd + 10);
  let pos = zipBytes.readUInt32LE(eocd + 16);
  for (let i = 0; i < cdCount; i += 1) {
    assert.equal(zipBytes.readUInt32LE(pos), 0x02014b50);
    const method = zipBytes.readUInt16LE(pos + 10);
    const compSize = zipBytes.readUInt32LE(pos + 20);
    const nameLen = zipBytes.readUInt16LE(pos + 28);
    const extraLen = zipBytes.readUInt16LE(pos + 30);
    const commentLen = zipBytes.readUInt16LE(pos + 32);
    const localOff = zipBytes.readUInt32LE(pos + 42);
    const name = zipBytes.subarray(pos + 46, pos + 46 + nameLen).toString('utf8');
    if (name === entryName) {
      assert.equal(zipBytes.readUInt32LE(localOff), 0x04034b50);
      const lNameLen = zipBytes.readUInt16LE(localOff + 26);
      const lExtraLen = zipBytes.readUInt16LE(localOff + 28);
      const dataStart = localOff + 30 + lNameLen + lExtraLen;
      const raw = zipBytes.subarray(dataStart, dataStart + compSize);
      return method === 0 ? Buffer.from(raw) : inflateRawSync(raw);
    }
    pos += 46 + nameLen + extraLen + commentLen;
  }
  throw new Error(`Missing ZIP entry ${entryName}`);
}

function readElfVaddrU32(elf, vaddr) {
  const phoff = elf.readUInt32LE(28);
  const phentsize = elf.readUInt16LE(42);
  const phnum = elf.readUInt16LE(44);
  for (let i = 0; i < phnum; i += 1) {
    const off = phoff + i * phentsize;
    if (elf.readUInt32LE(off) !== 1) continue; // PT_LOAD
    const pOffset = elf.readUInt32LE(off + 4);
    const pVaddr = elf.readUInt32LE(off + 8);
    const pFilesz = elf.readUInt32LE(off + 16);
    if (vaddr >= pVaddr && vaddr + 4 <= pVaddr + pFilesz) {
      return elf.readUInt32LE(pOffset + (vaddr - pVaddr));
    }
  }
  throw new RangeError(`Unmapped vaddr 0x${vaddr.toString(16)}`);
}

function armBranchTarget(addr, insn) {
  assert.equal((insn >>> 25) & 0x7f, 0b1110101, `expected ARM B/BL at 0x${addr.toString(16)}`);
  const imm24 = insn & 0x00ffffff;
  const signed = (imm24 & 0x00800000) ? (imm24 | ~0x00ffffff) : imm24;
  return (addr + 8 + (signed << 2)) >>> 0;
}

function stepUntil(s, predicate, maxSteps = 200) {
  let steps = 0;
  while (!predicate() && steps < maxSteps) {
    if (s.wait === 'dialogue' && !s.skipping) s.advanceDialogue();
    else if (s.wait === 'popup' && !s.skipping) s.dismissPopup();
    else {
      s.tick();
      s.didRender();
    }
    steps += 1;
  }
  assert.ok(predicate(), `stepUntil timed out after ${steps} steps (wait=${s.wait})`);
  return steps;
}

const byteHex = (v) => (v & 0xff).toString(16).padStart(2, '0');
const wordHex = (v) => byteHex(v) + byteHex(v >> 8);

function synthSession(funcHex, dims = { 0: { w: 275, h: 206 } }, strings = [[1, 'line1'], [2, 'line2']]) {
  const map = {
    id: 900,
    imageId: 0,
    doors: [],
    sprites: [],
    zones: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: funcHex }] },
    strings: { entries: strings.map(([id, text]) => ({ id, text })) },
  };
  return new GameSession({
    mapsJson: { maps: [map] },
    spritesJson: { sprites: [] },
    imageDimensions: dims,
  });
}

test(
  'S01-01 native ARM proof: EventMgr_onFunctions dispatches op 6 with ops 1,2,7 to 0x389b4 and returns (_bSkipEvent != 0)',
  { skip: !existsSync(apkUrl) && 'roomofprey1_64bit_v6.apk unavailable' },
  () => {
    const elf = readZipEntry(readFileSync(apkUrl), 'assets/guest/libroomofprey1.arm32');
    // Jump table at 0x388c4 + op*4: ops 1, 2, 6, 7 all branch to 0x389b4.
    for (const op of [1, 2, 6, 7]) {
      const slot = 0x388c4 + op * 4;
      assert.equal(armBranchTarget(slot, readElfVaddrU32(elf, slot)), 0x389b4, `op ${op} -> 0x389b4`);
    }
    // 0x389b4: bl EventMgr_setMovePos (0x3802c), then _bSkipEvent != 0 epilogue.
    assert.equal(armBranchTarget(0x389b4, readElfVaddrU32(elf, 0x389b4)), 0x3802c);
    assert.equal(readElfVaddrU32(elf, 0x389c0), 0xe5d30000); // ldrb r0, [r3]
    assert.equal(readElfVaddrU32(elf, 0x389c4), 0xe2500000); // subs r0, r0, #0
    assert.equal(readElfVaddrU32(elf, 0x389c8), 0x13a00001); // movne r0, #1
    assert.equal(readElfVaddrU32(elf, 0x389cc), 0xe8bd8070); // pop {r4, r5, r6, pc}

    // EventMgr_setMovePos @ 0x3802c: (6 - 1) == 5 slot @ 0x380a0 -> 0x380bc ->
    // Cursor_moveDirectX (0x31b14) + tail Cursor_moveDirectY (0x31074).
    assert.equal(armBranchTarget(0x380a0, readElfVaddrU32(elf, 0x380a0)), 0x380bc);
    assert.equal(armBranchTarget(0x380c0, readElfVaddrU32(elf, 0x380c0)), 0x31b14);
    assert.equal(armBranchTarget(0x380cc, readElfVaddrU32(elf, 0x380cc)), 0x31074);
  },
);

test('S01-01 fade-completion route (op 47 & op 44): op 6 continues in the completing fade tick just like op 7', () => {
  const coords = wordHex(120) + wordHex(90);
  // op 46(1), op 47(0,3), op 6/7(120,90), op 14(5), op 58(1,1)
  for (const [fadeLabel, fadePrefix] of [
    ['op47 fade', '2e012f0003'],
    ['op44 screenAlpha', '2e012c0100000000'],
  ]) {
    const runChunk = (cursorOpHex) => {
      const s = synthSession(`${fadePrefix}${cursorOpHex}${coords}0e053a0101`);
      s.loadMap(900);
      assert.ok(s.wait === 'fade' || s.wait === 'fade44');
      s.setSkipEvent(true);
      let ticks = 0;
      const trace = [];
      while (s.wait !== null && ticks < 40) {
        s.tick();
        ticks += 1;
        trace.push({ tick: ticks, wait: s.wait, quest1: getSwitchQuest(s.game, 1) });
      }
      return { s, ticks, trace };
    };

    const withOp6 = runChunk('06');
    const withOp7 = runChunk('07');
    assert.equal(
      withOp6.ticks,
      withOp7.ticks,
      `${fadeLabel}: op 6 must finish in the same fade-completion tick as op 7 (${JSON.stringify(withOp6.trace)} vs ${JSON.stringify(withOp7.trace)})`,
    );
    assert.equal(withOp6.trace.some((row) => row.wait === 'cursor'), false, `${fadeLabel}: op 6 must not park wait='cursor' while skipping`);
    assert.deepEqual(withOp6.s.game.cursor, { x: 120, y: 90 });
    assert.equal(getSwitchQuest(withOp6.s.game, 1), 1);
    assert.equal(withOp6.s.skipping, false);
  }
});

test('S01-01 shipped fade-completion routes: Map 25 chunk 4, Map 108 chunk 3, and Map 109 chunk 2', () => {
  // 1) Map 25 chunk 4 via entry condition chunk 0 (event switch 109 = 1):
  //    op46(1), op5(1), op47(0,5), op32x2, op33x2, op6(205,112), op14(5),
  //    op52(8), op30(1,3), op49(3), op14(5), op55(115,1), op55(134,0) -> idle.
  {
    const s = new GameSession({ mapsJson, spritesJson, imageDimensions });
    setSwitchEvent(s.game, 109, 1);
    s.loadMap(25);
    assert.equal(s.wait, 'fade');
    s.setSkipEvent(true);
    // Approved ROP1-B162 (S04-02): the running op 47 finishes on the skip tick
    // (base kept tickAlpha pace and left the fade at tick 8). Op 6 still runs
    // in that same completion pump.
    const fadeTicks = stepUntil(s, () => s.wait !== 'fade');
    assert.equal(fadeTicks, 1);
    assert.equal(s.wait, null, 'Map 25 chunk 4 reaches room idle on the fade-completion tick without an extra cursor tick');
    assert.equal(s.skipping, false);
    assert.deepEqual(s.game.cursor, { x: 205, y: 112 });
    assert.equal(getSwitchEvent(s.game, 115), 1);
    assert.equal(getSwitchEvent(s.game, 134), 0);
  }

  // 2) Map 108 chunk 3 via loadMap(108):
  //    Entry op6(249,56) yields 1 frame (not skipping yet), next tick enters
  //    op47(0,10); '#' held during op47 drains THREE chained op6+op14 pairs
  //    ((206,136) -> (155,130) -> (96,156)) into op15(0,0) animation in the
  //    single fade-completion tick.
  {
    const s = new GameSession({ mapsJson, spritesJson, imageDimensions });
    s.loadMap(108);
    assert.equal(s.wait, 'cursor');
    assert.deepEqual(s.game.cursor, { x: 249, y: 56 });
    s.tick();
    assert.equal(s.wait, 'fade');
    s.setSkipEvent(true);
    stepUntil(s, () => s.wait !== 'fade');
    assert.equal(s.wait, 'animation', 'Map 108 chunk 3 reaches op15 animation on the fade-completion tick');
    assert.deepEqual(s.game.cursor, { x: 96, y: 156 }, 'all three skipped op 6 placements ran in the same pump');
    assert.equal(s.skipping, true);
  }

  // 3) Map 109 chunk 2 via loadMap(109): covers BOTH op47 -> op6(100,75) -> op44
  //    and op44(0,0,0,0,0) -> op6(107,140) -> op47(0,10).
  {
    const s = new GameSession({ mapsJson, spritesJson, imageDimensions });
    s.loadMap(109);
    assert.equal(s.wait, 'cursor');
    s.tick();
    assert.equal(s.wait, 'fade');
    s.setSkipEvent(true);
    stepUntil(s, () => s.wait !== 'fade');
    assert.equal(s.wait, 'fade44', 'op47 completion pumps past op6(100,75) directly into op44 at offset 60');
    assert.equal(s.skipping, false);
    assert.deepEqual(s.game.cursor, { x: 100, y: 75 });

    // Advance past 1st op44 (offset 60) + op14(5) into 2nd op44 (offset 68).
    stepUntil(s, () => !(s.wait === 'fade44' && s.funcQueue[0].pc === 22));
    stepUntil(s, () => s.wait === 'fade44');
    assert.equal(s.funcQueue[0].pc, 24, 'now parked on 2nd op44 at offset 68');
    s.setSkipEvent(true);
    stepUntil(s, () => s.wait !== 'fade44');
    assert.equal(s.wait, 'fade', '2nd op44 completion pumps past op6(107,140) directly into op47 at offset 119');
    assert.equal(s.skipping, false);
    assert.deepEqual(s.game.cursor, { x: 107, y: 140 });
  }
});

test('S01-01 / S04-01 dialogue-skip route: # during dialogue drains op 6 in the same tick without glideSkip reentry (synthetic + Map 24 chunk 24)', () => {
  // Synthetic dialogue -> op6 -> op14 -> quest switch -> idle.
  {
    const s = synthSession(`220106${wordHex(140)}${wordHex(85)}0e053a0201`);
    s.loadMap(900);
    assert.equal(s.wait, 'dialogue');
    s.drainEffects();
    s.setSkipEvent(true);
    s.tick();
    assert.equal(s.wait, null);
    assert.equal(s.skipping, false);
    assert.deepEqual(s.game.cursor, { x: 140, y: 85 });
    assert.equal(getSwitchQuest(s.game, 2), 1);
    const cursorFx = s.drainEffects().filter((e) => e.type === 'cursorMove');
    assert.deepEqual(cursorFx, [{ type: 'cursorMove', mapId: 900, kind: 'direct', x: 140, y: 85 }]);
  }

  // Real shipped Map 24 chunk 24 via public inspect(9) with item 44 selected:
  // op7(118,125) -> op14(5) -> op30(5,1) -> op14(5) -> op37(255,63) ->
  // '#' -> op6(110,45) -> op14/op37/op52/op30/op36 -> op23(45) popup.
  {
    const s = new GameSession({ mapsJson, spritesJson, imageDimensions });
    setSwitchEvent(s.game, 118, 1);
    setSwitchEvent(s.game, 116, 1);
    s.loadMap(24);
    stepUntil(s, () => s.wait === null);
    assert.equal(s.mapId, 24);
    insertItem(s.game, 44);
    s.selectUseSlot(0);
    s.setUseCursorIndex(44);
    assert.equal(s.inspect(9), true);
    assert.equal(s.funcQueue[0]?.id, 24);
    stepUntil(s, () => s.wait === 'dialogue');
    s.drainEffects();
    s.setSkipEvent(true);
    s.tick();
    assert.equal(s.wait, 'popup', 'single skip tick drains dialogue and op 6 into op 23 item acquisition popup');
    assert.equal(s.popup?.itemId, 45);
    assert.equal(s.skipping, false);
    assert.deepEqual(s.game.cursor, { x: 110, y: 45 });
    const cursorFx = s.drainEffects().filter((e) => e.type === 'cursorMove');
    assert.deepEqual(cursorFx, [{ type: 'cursorMove', mapId: 24, kind: 'direct', x: 110, y: 45 }]);
  }
});

test('S01-01 non-skip op 6 retains its one-frame cursor yield, post-yield # skip, and non-pack1 base contract', () => {
  // Non-skip op 6 yields 1 frame, reserves option-1 camera, and resumes next tick.
  {
    const s = synthSession(`06${wordHex(323)}${wordHex(100)}3a0301`, { 0: { w: 350, h: 206 } });
    s.loadMap(900);
    assert.equal(s.wait, 'cursor');
    assert.deepEqual(s.game.cursor, { x: 323, y: 100 });
    assert.equal(s.camera.x, 55);
    assert.deepEqual(s.cursorCameraTarget, { x: 110, y: 0 });
    assert.equal(getSwitchQuest(s.game, 3), 0, 'following op has not run before the one-frame yield completes');
    s.tick();
    assert.equal(s.wait, null);
    assert.equal(getSwitchQuest(s.game, 3), 1);
  }

  // '#' pressed AFTER non-skip op 6 has already parked wait='cursor' drains on the next tick.
  {
    const s = synthSession(`06${wordHex(90)}${wordHex(70)}0e0522013a0401`);
    s.loadMap(900);
    assert.equal(s.wait, 'cursor');
    s.setSkipEvent(true);
    s.tick();
    assert.equal(s.wait, null);
    assert.equal(s.skipping, false);
    assert.equal(getSwitchQuest(s.game, 4), 1);
  }

  // Non-pack1 shared GameSession base remains untouched.
  for (const pack of [ROP2_PACK, ROP3_PACK, ROP4_PACK]) {
    const s = synthSession(`2e012f000306${wordHex(120)}${wordHex(90)}3a0101`);
    s.gamePack = pack;
    s.loadMap(900);
    s.setSkipEvent(true);
    stepUntil(s, () => s.wait !== 'fade');
    assert.equal(s.wait, 'cursor', `Pack ${pack.id} shared-base GameSession unchanged`);
  }
});
});

// --- tests/rop1-s03-01-map4-sprite6-reposition.test.js ---
await __suiteDescribe("rop1-s03-01-map4-sprite6-reposition", async () => {
/**
 * Approved ROP1-B115 (S03-01, round 10): five shipped Map 4 opcode-31
 * reposition commands address animated object 6 instead of unused door 6.
 *
 * Native evidence in libroomofprey1.arm32 and assets/data.vfs.mp3:
 * - EventMgr_setObjScript 0x384ac (opcode 31 at 0x3855c..0x385b0):
 *     0x38560: mov r2, #6 (reads 6 operand bytes: kind, index, x_lo, x_hi, y_lo, y_hi)
 *     0x3859c: ldrb r1, [r4, #1] (index)
 *     0x385a0: ldrb r0, [r4]     (kind)
 *     0x385a4: asr r2, r2, #16   (sign-extended x)
 *     0x385a8: asr r3, r3, #16   (sign-extended y)
 *     0x385b0: b 0x5a6b0         (tail branch to Objects_moveXY)
 * - Objects_moveXY 0x5a6b0:
 *     0x5a6d4 -> 0x5a760..0x5a77c (kind=4): stride 0x28 (40), GOT+0x1ec -> _cEvtObj
 *       (0x8f9ac), writing door 6 at 0x8fa9c.
 *     0x5a6d8 -> 0x5a780..0x5a79c (kind=5): stride 0x2c (44), GOT+0xa48 -> _cAniObj
 *       (0x9099c), writing animated object 6 at 0x90aa4.
 * - loadEvtObj 0x3a470 on mf/_FILE_M_04 (VFS 0x2973f):
 *     1 door (door 0 at (182, 92), event 3) and 7 placed sprites; sprite 6
 *     (VFS 0x29782: 12 78 80 93 00 09) is resource 18 (os/_SPR_ANI_18) at
 *     (120, 147), event 9.
 * - Five raw opcode-31 byte sequences in mf/_FILE_M_04:
 *     0x29b3d (F23+21, record+0x3fe): 1f 04 06 75 00 8e 00 -> (4, 6, 117, 142)
 *     0x29b96 (F24+17, record+0x457): 1f 04 06 75 00 8e 00 -> (4, 6, 117, 142)
 *     0x29c06 (F31+0,  record+0x4c7): 1f 04 06 75 00 95 00 -> (4, 6, 117, 149)
 *     0x29c2e (F31+40, record+0x4ef): 1f 04 06 75 00 8e 00 -> (4, 6, 117, 142)
 *     0x29c50 (F31+74, record+0x511): 1f 04 06 75 00 95 00 -> (4, 6, 117, 149)
 *
 * Approved ROP1-B115 remaps only those five Pack-1 Map-4 instructions from
 * kind=4 to kind=5, leaving every other instruction, map, and Packs 2-6 native.
 */

function readZipEntry(zipBytes, entryName) {
  let eocd = -1;
  for (let i = zipBytes.length - 22; i >= Math.max(0, zipBytes.length - 65558); i--) {
    if (zipBytes.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  assert.ok(eocd >= 0, 'ZIP EOCD present');
  const cdCount = zipBytes.readUInt16LE(eocd + 10);
  let ptr = zipBytes.readUInt32LE(eocd + 16);
  for (let i = 0; i < cdCount; i++) {
    assert.equal(zipBytes.readUInt32LE(ptr), 0x02014b50);
    const method = zipBytes.readUInt16LE(ptr + 10);
    const compSize = zipBytes.readUInt32LE(ptr + 20);
    const nameLen = zipBytes.readUInt16LE(ptr + 28);
    const extraLen = zipBytes.readUInt16LE(ptr + 30);
    const commentLen = zipBytes.readUInt16LE(ptr + 32);
    const localOffset = zipBytes.readUInt32LE(ptr + 42);
    const name = zipBytes.subarray(ptr + 46, ptr + 46 + nameLen).toString('utf8');
    if (name === entryName) {
      assert.equal(zipBytes.readUInt32LE(localOffset), 0x04034b50);
      const localNameLen = zipBytes.readUInt16LE(localOffset + 26);
      const localExtraLen = zipBytes.readUInt16LE(localOffset + 28);
      const dataStart = localOffset + 30 + localNameLen + localExtraLen;
      const raw = zipBytes.subarray(dataStart, dataStart + compSize);
      if (method === 0) return Buffer.from(raw);
      if (method === 8) return inflateRawSync(raw);
      throw new Error(`Unsupported ZIP method ${method}`);
    }
    ptr += 46 + nameLen + extraLen + commentLen;
  }
  throw new Error(`Missing ZIP entry ${entryName}`);
}

function createElfWordReader(elf) {
  assert.equal(elf.readUInt32LE(0), 0x464c457f, 'ELF magic');
  const phoff = elf.readUInt32LE(28);
  const phentsize = elf.readUInt16LE(42);
  const phnum = elf.readUInt16LE(44);
  const segments = [];
  for (let i = 0; i < phnum; i++) {
    const base = phoff + i * phentsize;
    if (elf.readUInt32LE(base) === 1) {
      segments.push({
        offset: elf.readUInt32LE(base + 4),
        vaddr: elf.readUInt32LE(base + 8),
        filesz: elf.readUInt32LE(base + 16),
      });
    }
  }
  return (va) => {
    for (const seg of segments) {
      if (va >= seg.vaddr && va + 4 <= seg.vaddr + seg.filesz) {
        return elf.readUInt32LE(seg.offset + (va - seg.vaddr));
      }
    }
    throw new Error(`Unmapped VA 0x${va.toString(16)}`);
  };
}

function createSoftwareFramebuffer(width = 240, height = 400) {
  const pixels = new Uint8ClampedArray(width * height * 4);
  const parseRgb = (style) => {
    if (style === '#000' || style === '#000000') return [0, 0, 0];
    if (style === '#fff' || style === '#ffffff') return [255, 255, 255];
    const m = /^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/.exec(String(style));
    return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : [0, 0, 0];
  };
  let clip = { x0: 0, y0: 0, x1: width, y1: height };
  let pendingRect = null;
  const stack = [];
  const ctx = {
    canvas: null,
    fillStyle: '#000',
    strokeStyle: '#fff',
    lineWidth: 1,
    globalAlpha: 1,
    imageSmoothingEnabled: false,
    save() {
      stack.push({ clip: { ...clip }, fillStyle: this.fillStyle, globalAlpha: this.globalAlpha });
    },
    restore() {
      const prev = stack.pop();
      if (prev) {
        clip = prev.clip;
        this.fillStyle = prev.fillStyle;
        this.globalAlpha = prev.globalAlpha;
      }
    },
    beginPath() { pendingRect = null; },
    rect(x, y, w, h) { pendingRect = { x0: x, y0: y, x1: x + w, y1: y + h }; },
    clip() {
      if (!pendingRect) return;
      clip = {
        x0: Math.max(clip.x0, pendingRect.x0),
        y0: Math.max(clip.y0, pendingRect.y0),
        x1: Math.min(clip.x1, pendingRect.x1),
        y1: Math.min(clip.y1, pendingRect.y1),
      };
    },
    fillRect(x, y, w, h) {
      const [r, g, b] = parseRgb(this.fillStyle);
      const x0 = Math.max(clip.x0, Math.round(x));
      const y0 = Math.max(clip.y0, Math.round(y));
      const x1 = Math.min(clip.x1, Math.round(x + w));
      const y1 = Math.min(clip.y1, Math.round(y + h));
      for (let py = y0; py < y1; py++) {
        for (let px = x0; px < x1; px++) {
          const at = (py * width + px) * 4;
          pixels[at] = r;
          pixels[at + 1] = g;
          pixels[at + 2] = b;
          pixels[at + 3] = 255;
        }
      }
    },
    strokeRect() {},
    drawImage(...args) {
      const img = args[0];
      if (!img?.rgba) return;
      let sx0 = 0;
      let sy0 = 0;
      let sw = img.width;
      let sh = img.height;
      let dstX = args[1];
      let dstY = args[2];
      let dstW = args[3] ?? img.width;
      let dstH = args[4] ?? img.height;
      if (args.length === 9) {
        sx0 = Math.round(args[1]);
        sy0 = Math.round(args[2]);
        sw = Math.round(args[3]);
        sh = Math.round(args[4]);
        dstX = args[5];
        dstY = args[6];
        dstW = args[7];
        dstH = args[8];
      }
      const ox = Math.round(dstX);
      const oy = Math.round(dstY);
      const wClip = Math.min(Math.round(dstW), sw);
      const hClip = Math.min(Math.round(dstH), sh);
      const x0 = Math.max(clip.x0, ox);
      const y0 = Math.max(clip.y0, oy);
      const x1 = Math.min(clip.x1, ox + wClip);
      const y1 = Math.min(clip.y1, oy + hClip);
      for (let py = y0; py < y1; py++) {
        const sy = sy0 + (py - oy);
        if (sy < 0 || sy >= img.height) continue;
        for (let px = x0; px < x1; px++) {
          const sx = sx0 + (px - ox);
          if (sx < 0 || sx >= img.width) continue;
          const si = (sy * img.width + sx) * 4;
          if (img.rgba[si + 3] === 0) continue;
          const di = (py * width + px) * 4;
          pixels[di] = img.rgba[si];
          pixels[di + 1] = img.rgba[si + 1];
          pixels[di + 2] = img.rgba[si + 2];
          pixels[di + 3] = 255;
        }
      }
    },
    getImageData(x, y, w, h) {
      const data = new Uint8ClampedArray(w * h * 4);
      for (let row = 0; row < h; row++) {
        const srcRow = (y + row) * width * 4 + x * 4;
        data.set(pixels.subarray(srcRow, srcRow + w * 4), row * w * 4);
      }
      return { width: w, height: h, data };
    },
    putImageData(image, x, y) {
      for (let row = 0; row < image.height; row++) {
        const dstRow = (y + row) * width * 4 + x * 4;
        pixels.set(
          image.data.subarray(row * image.width * 4, (row + 1) * image.width * 4),
          dstRow,
        );
      }
    },
  };
  const canvas = { width, height, getContext: () => ctx };
  ctx.canvas = canvas;
  return {
    canvas,
    ctx,
    pixels,
    findMarkedBounds(r, g, b) {
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      let count = 0;
      for (let py = 0; py < height; py++) {
        for (let px = 0; px < width; px++) {
          const at = (py * width + px) * 4;
          if (pixels[at] === r && pixels[at + 1] === g && pixels[at + 2] === b && pixels[at + 3] === 255) {
            if (px < minX) minX = px;
            if (py < minY) minY = py;
            if (px > maxX) maxX = px;
            if (py > maxY) maxY = py;
            count++;
          }
        }
      }
      return count > 0 ? { minX, minY, maxX, maxY, count } : null;
    },
  };
}

const mapsJson = JSON.parse(readFileSync(new URL('../public/assets/maps.json', __TESTS_URL), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8'));
const manifestJson = JSON.parse(readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'));
const catalogsJson = JSON.parse(readFileSync(new URL('../public/assets/catalogs.json', __TESTS_URL), 'utf8'));
const linkedTextJson = JSON.parse(readFileSync(new URL('../public/assets/linked-text.json', __TESTS_URL), 'utf8'));

function makeProductionRoomHost(gamePack = ROP1_PACK) {
  const manifest = loadManifest(manifestJson);
  const maps = loadMaps(mapsJson);
  const sprites = loadSprites(spritesJson);
  const catalogs = loadCatalogs(catalogsJson);

  const imageDimensions = {};
  for (const record of manifestJson.records) {
    const name = record.name;
    if (!name || !name.startsWith('mt/_IMG_M_')) continue;
    const id = Number(name.slice('mt/_IMG_M_'.length));
    if (!Number.isInteger(id)) continue;
    const first = manifest.imageById.get(record.imageIds[0]);
    if (first) imageDimensions[id] = { w: first.width, h: first.height };
  }
  for (const [initialId, rule] of Object.entries(INITIAL_BG_RESOLUTION)) {
    if (imageDimensions[initialId] === undefined && imageDimensions[rule.raw] !== undefined) {
      imageDimensions[initialId] = { ...imageDimensions[rule.raw] };
    }
  }

  const rng = createPack1NativeRandom();
  const session = new GameSession({
    mapsJson,
    spritesJson,
    catalogsJson,
    linkedTextJson,
    imageDimensions,
    gamePack,
    nativeRandom: rng,
  });

  const c = vm.createContext({
    GAME_PACK: gamePack,
    INSPECT: false,
    ROP1_HUD_DESCRIPTOR,
    STANDARD_BORDER,
    STANDARD_FILL_ALPHA,
    session,
    maps,
    sprites,
    manifest,
    catalogs,
    imageDimensions,
    iconItems: [],
    gameFrame: 0,
    pageIndex: 0,
    revealShown: 0,
    choiceOwner: null,
    mg: null,
    pagesCache: { textbox: null, nativeTextboxRetired: false, nativeRawOffset: 0, nativePagePending: false },
    nativeMenu: { isOpen: () => false },
    minimapController: { isOpen: () => false },
    timerRun: { running: false, remainingMs: 0, expiredWhilePaused: false },
    resolveInitialBg,
    resolveSceneLayout,
    viewportGeometry,
    dialogueLayout,
    planHudForSnapshot,
    groupChildren,
    singleImage,
    directionParts,
    safeDirectionParts,
    effectImagePlacement,
    portraitPlacement,
    describeCursor,
    flashlightRadiusFor,
    isRoomIdle,
    invertCountForSnapshot,
    overlayForSnapshot,
    syncChoiceOwner: () => null,
    acquireModelForPopup: () => null,
    popupForSnapshot: () => null,
    timerRemainingMs: () => 0,
    getProfileName: () => null,
    roomFloorForMap: () => null,
    mapTitleText: () => '',
  });
  loadFunctions(c, [
    'normalizePlacedFrame',
    'createPlacedSpriteTracker',
    'childItems',
    'bgRecordName',
    'mapSpriteDraws',
    'cursorForSnapshot',
    'placedDrawsForScene',
    'buildSceneState',
  ]);
  c.placedSprites = c.createPlacedSpriteTracker();

  const fb = createSoftwareFramebuffer(240, 400);
  const renderer = new Renderer(fb.canvas);
  const dimsByUrl = new Map(
    manifestJson.images.map((img) => [
      manifest.imageById.get(img.id).src,
      { w: img.width, h: img.height },
    ]),
  );
  const sprite18AtlasUrls = new Set(
    (manifest.recordByName.get('o/_IMG_ANI_18')?.imageIds ?? []).map((id) => manifest.imageById.get(id).src),
  );
  const bgUrlMap4 = manifest.imageById.get(manifest.recordByName.get('mt/_IMG_M_04').imageIds[0]).src;
  const cachedImages = new Map();
  renderer.loadImage = async (url) => {
    if (cachedImages.has(url)) return cachedImages.get(url);
    const dims = dimsByUrl.get(url);
    assert.ok(dims, `known manifest asset ${url}`);
    const rgba = new Uint8ClampedArray(dims.w * dims.h * 4);
    const fill = sprite18AtlasUrls.has(url)
      ? [220, 40, 180, 255]
      : url === bgUrlMap4
        ? [20, 20, 20, 255]
        : [0, 0, 0, 0];
    for (let i = 0; i < rgba.length; i += 4) rgba.set(fill, i);
    const img = {
      width: dims.w,
      height: dims.h,
      rgba,
      getContext: () => ({ getImageData: () => ({ width: dims.w, height: dims.h, data: rgba }) }),
    };
    cachedImages.set(url, img);
    return img;
  };

  return { session, maps, sprites, catalogs, c, renderer, fb };
}

function advanceOneWait(session) {
  const snap = session.snapshot();
  if (snap.status !== 'waiting' || snap.wait === 'select') return false;
  if (snap.wait === 'dialogue') session.advanceDialogue();
  else if (snap.wait === 'popup') session.dismissPopup();
  else if (snap.wait === 'title') {
    for (let i = 0; i < 24; i++) session.didRender();
    session.tick();
  } else if (snap.wait === 'animation') {
    const sp = snap.effectSprite;
    if (sp !== null && sp.counter >= sp.frameCount) session.tick();
    else session.didRender();
  } else {
    session.tick();
    session.didRender();
  }
  return true;
}

function driveUntilIdleOrSelect(session, limit = 50000) {
  for (let steps = 0; steps < limit; steps++) {
    const snap = session.snapshot();
    if (snap.status !== 'waiting' || snap.wait === 'select') return snap;
    advanceOneWait(session);
  }
  throw new Error('driveUntilIdleOrSelect exceeded step limit');
}

function playEarnedPrefixToMap4Ready(host, route = 0) {
  const { session, maps, sprites, catalogs } = host;
  session.startNewGame({ route });
  driveUntilIdleOrSelect(session);

  // Play the real earned route steps 1..32 (Rooms 0 -> 1 -> 2 -> 3 -> 4 up to
  // disassembling box 14 into rod 15 + emptybox 16 and inspecting zone 16).
  for (const step of FIRST_CHAPTER_ROUTE.slice(0, 32)) {
    const snap = session.snapshot();
    assert.equal(snap.mapId, step.mapId);
    const mapRecord = maps.get(snap.mapId);
    const act = step.action;
    if (act.combine) {
      const slotA = snap.inventory.indexOf(act.combine[0]);
      const slotB = snap.inventory.indexOf(act.combine[1]);
      combineItems(session, catalogs, slotA, slotB);
    } else if (act.disassemble !== undefined) {
      const slot = snap.inventory.indexOf(act.disassemble);
      const dis = disassembleItem(session, catalogs, slot);
      if (act.disassemble === 14) {
        assert.deepEqual(dis.outputs.map((o) => o.type), [15, 16]);
      }
    } else if (act.transfer) {
      const slot = snap.inventory.indexOf(act.transfer.item);
      transferItemTo(session, snap, catalogs, slot, act.transfer.row);
    } else if (act.use !== undefined && act.transferred) {
      const hit = hitTest(step.world, snap, mapRecord, sprites);
      assert.equal(hit?.eventId, step.eventId);
      useTransferredItemOn(session, hit.eventId);
    } else if (act.use !== undefined) {
      const slot = snap.inventory.indexOf(act.use);
      const hit = hitTest(step.world, snap, mapRecord, sprites);
      assert.equal(hit?.eventId, step.eventId);
      useItemOn(session, slot, hit.eventId);
    } else if (act.inspect !== undefined) {
      const res = inspectAt(session, step.world, snap, mapRecord, sprites);
      assert.equal(res.hit?.eventId, step.eventId);
    } else {
      throw new Error(`Unexpected step ${step.n}`);
    }
    const paused = driveUntilIdleOrSelect(session);
    if (route === 1 && paused.wait === 'select') {
      session.respondSelect(step.n === 3 ? 1 : 0);
      driveUntilIdleOrSelect(session);
    }
  }
}

test('ROP1-B115 (S03-01): ELF and raw data.vfs.mp3 pin opcode-31 door-vs-sprite tables and the five Map-4 instructions', () => {
  const apk = readFileSync(new URL('../roomofprey1_64bit_v6.apk', __TESTS_URL));
  const guest = readZipEntry(apk, 'assets/guest/libroomofprey1.arm32');
  const vfs = readZipEntry(apk, 'assets/data.vfs.mp3');
  const word = createElfWordReader(guest);

  // EventMgr_setObjScript 0x384ac -> opcode 31 at 0x3855c..0x385b0.
  assert.equal(word(0x38560), 0xe3a02006, '0x38560: mov r2, #6 (6 operand bytes)');
  assert.equal(word(0x3859c), 0xe5d41001, '0x3859c: ldrb r1, [r4, #1] (index)');
  assert.equal(word(0x385a0), 0xe5d40000, '0x385a0: ldrb r0, [r4] (kind)');
  assert.equal(word(0x385a4), 0xe1a02842, '0x385a4: asr r2, r2, #16 (signed x)');
  assert.equal(word(0x385a8), 0xe1a03843, '0x385a8: asr r3, r3, #16 (signed y)');
  assert.equal(0x385b0 + 8 + ((word(0x385b0) << 8) >> 8) * 4, 0x5a6b0, '0x385b0: tail branch to Objects_moveXY');

  // Objects_moveXY 0x5a6b0: kind=4 -> _cEvtObj (stride 40, 0x8f9ac); kind=5 -> _cAniObj (stride 44, 0x9099c).
  const gotBase = 0x5a6b8 + 8 + word(0x5a7a0);
  assert.equal(gotBase, 0x766b0);
  assert.equal(0x5a6d4 + 8 + ((word(0x5a6d4) << 8) >> 8) * 4, 0x5a760, 'kind=4 jump target');
  assert.equal(0x5a6d8 + 8 + ((word(0x5a6d8) << 8) >> 8) * 4, 0x5a780, 'kind=5 jump target');
  assert.equal(word(0x5a760), 0xe3a00028, 'kind=4 stride 40');
  assert.equal(word(gotBase + word(0x5a7b4)), 0x8f9ac, 'GOT+0x1ec -> _cEvtObj 0x8f9ac');
  assert.equal(word(0x5a780), 0xe3a0002c, 'kind=5 stride 44');
  assert.equal(word(gotBase + word(0x5a7b8)), 0x9099c, 'GOT+0xa48 -> _cAniObj 0x9099c');

  // Raw mf/_FILE_M_04 record (VFS 0x2973f): 1 door, 7 placed sprites; sprite 6 = resource 18 at (120, 147), event 9.
  const map4RecordOffset = 0x2973f;
  assert.equal(vfs[map4RecordOffset + 0x10], 1, 'mf/_FILE_M_04 door count = 1');
  assert.equal(vfs[map4RecordOffset + 0x1f], 7, 'mf/_FILE_M_04 placed sprite count = 7');
  assert.equal(
    vfs.subarray(0x29782, 0x29788).toString('hex'),
    '127880930009',
    'placed sprite 6: resource 18, visible x=120 (0x8078), y=147 (0x0093), event 9',
  );

  // Raw VFS bytes at the five shipped Map 4 opcode-31 sites.
  const expectedRawSites = [
    [0x29b3d, 0x3fe, '1f040675008e00'],
    [0x29b96, 0x457, '1f040675008e00'],
    [0x29c06, 0x4c7, '1f040675009500'],
    [0x29c2e, 0x4ef, '1f040675008e00'],
    [0x29c50, 0x511, '1f040675009500'],
  ];
  for (const [vfsOff, recRel, hex] of expectedRawSites) {
    assert.equal(vfsOff - map4RecordOffset, recRel);
    assert.equal(vfs.subarray(vfsOff, vfsOff + 7).toString('hex'), hex);
  }

  // Across all 71 shipped maps, those five Map-4 sites are the only opcode-31 instructions.
  const corpusOp31 = [];
  for (const map of mapsJson.maps) {
    for (const ch of map.functions.chunks) {
      for (const ins of decodeFunctionChunk(Buffer.from(ch.hex, 'hex'))) {
        if (ins.opcode === 31) {
          corpusOp31.push([map.id, ch.id, ins.offset, ...ins.operands]);
        }
      }
    }
  }
  assert.deepEqual(corpusOp31, [
    [4, 23, 21, 4, 6, 117, 0, 142, 0],
    [4, 24, 17, 4, 6, 117, 0, 142, 0],
    [4, 31, 0, 4, 6, 117, 0, 149, 0],
    [4, 31, 40, 4, 6, 117, 0, 142, 0],
    [4, 31, 74, 4, 6, 117, 0, 149, 0],
  ]);
});

test('ROP1-B115 (S03-01): shipped Map 4 first-play F31 and F24 move animated object 6 through host layout, hitTest, and Renderer', async () => {
  const host = makeProductionRoomHost();
  const { session, maps, sprites, catalogs, c, renderer, fb } = host;
  const map4 = maps.get(4);
  assert.equal(map4.doors.length, 1);
  assert.equal(map4.sprites.length, 7);

  playEarnedPrefixToMap4Ready(host, 0);

  // Before F31: sprite 6 is at (120, 147) with motion 0 (empty collision), so zone 16 wins.
  const preSnap = session.snapshot();
  const preLayout = resolveSceneLayout(map4, preSnap);
  assert.equal(preLayout.sprites[6].x, 120);
  assert.equal(preLayout.sprites[6].y, 147);
  assert.equal(preLayout.sprites[6].seq, 0);
  const initialDrawOrder = preLayout.spriteDrawOrder.map((s) => s.index);
  assert.equal(initialDrawOrder[0], 6, 'sprite 6 (initial y=147) leads initial-Y draw order');
  assert.deepEqual(hitTest({ x: 122.8, y: 150.3 }, preSnap, map4, sprites), {
    kind: 'zone',
    index: 7,
    eventId: 16,
  });

  // Render an unimproved reference at (120, 147) for motion 1 and motion 2 so we
  // can prove the exact pixel shift (-3, +2) and (-3, -5) on the framebuffer.
  await renderer.render(c.buildSceneState({
    ...preSnap,
    spriteMotions: { ...preSnap.spriteMotions, '6': 1 },
    objPos: {},
  }));
  const refMotion1Bounds = fb.findMarkedBounds(220, 40, 180);
  assert.ok(refMotion1Bounds, 'os/_SPR_ANI_18 motion 1 renders visible pixels');

  await renderer.render(c.buildSceneState({
    ...preSnap,
    spriteMotions: { ...preSnap.spriteMotions, '6': 2 },
    objPos: {},
  }));
  const refMotion2Bounds = fb.findMarkedBounds(220, 40, 180);
  assert.ok(refMotion2Bounds, 'os/_SPR_ANI_18 motion 2 renders visible pixels');

  // Step 33 + 34: transfer rod 15 via row 20 (profile 7 허강민) and trigger C16 -> F31.
  const slot15 = preSnap.inventory.indexOf(15);
  const tx15 = transferItemTo(session, preSnap, catalogs, slot15, 20);
  assert.equal(tx15.profile, 7);
  session.effects = [];
  useTransferredItemOn(session, 16);

  const observedPositions = [];
  const renderedBoundsByPos = new Map();
  for (let guard = 0; guard < 5000; guard++) {
    const snap = session.snapshot();
    const pos56 = snap.objPos['5:6'];
    if (pos56) {
      const key = `${pos56.x},${pos56.y}`;
      if (observedPositions.at(-1) !== key) observedPositions.push(key);
      const motion6 = snap.spriteMotions['6'] ?? 0;
      if (!renderedBoundsByPos.has(key) && (motion6 === 1 || motion6 === 2)) {
        const layout = resolveSceneLayout(map4, snap);
        assert.deepEqual(
          layout.spriteDrawOrder.map((s) => s.index),
          initialDrawOrder,
          'Objects_moveXY does not re-sort loadEvtObj initial-Y draw order',
        );
        const scene = c.buildSceneState(snap);
        await renderer.render(scene);
        renderedBoundsByPos.set(key, fb.findMarkedBounds(220, 40, 180));
      }
    }
    assert.equal(snap.objPos['4:6'], undefined, 'unused door 6 is never written by Map-4 F31');
    if (snap.status !== 'waiting') break;
    advanceOneWait(session);
  }

  // F31+0 -> (117, 149), F31+40 -> (117, 142), F31+74 -> (117, 149).
  assert.deepEqual(observedPositions, ['117,149', '117,142', '117,149']);
  const bounds149 = renderedBoundsByPos.get('117,149');
  const bounds142 = renderedBoundsByPos.get('117,142');
  assert.ok(bounds149 && bounds142, 'both F31 target coordinates rendered during cutscene');
  assert.equal(bounds149.minX - refMotion1Bounds.minX, -3);
  assert.equal(bounds149.minY - refMotion1Bounds.minY, 2);
  assert.equal(bounds142.minX - refMotion2Bounds.minX, -3);
  assert.equal(bounds142.minY - refMotion2Bounds.minY, -5);

  const objectMoveEffectsF31 = session.effects.filter((e) => e.type === 'objectMove');
  assert.equal(objectMoveEffectsF31.length, 3);
  assert.ok(objectMoveEffectsF31.every((e) => e.kind === 5 && e.index === 6));

  // After F31: event bit 25 is set, sprite 6 sits at (117, 149) in motion 1, and cursor
  // inspection at the puzzle hotspot now hits animated sprite 6 (event 9).
  const postF31 = session.snapshot();
  assert.equal(((postF31.switches.events[25 >> 3] ?? 0) >>> (25 & 7)) & 1, 1);
  assert.deepEqual(postF31.objPos['5:6'], { x: 117, y: 149 });
  assert.equal(postF31.objPos['4:6'], undefined);
  for (const pt of [{ x: 122.8, y: 150.3 }, { x: 123, y: 151 }, { x: 105, y: 143.5 }]) {
    assert.deepEqual(hitTest(pt, postF31, map4, sprites), {
      kind: 'sprite',
      index: 6,
      eventId: 9,
    });
  }

  // Step 35: transfer emptybox 16 via row 20 (profile 7) and use it on hit-tested sprite 6 (event 9 -> C9 -> F24).
  // Approved ROP1-B342 (S05-03): the shared route point is (118.8,146.3) for the icon rect (14x13); hitTest uses it directly from the shared route data with no shift.
  const slot16 = postF31.inventory.indexOf(16);
  transferItemTo(session, postF31, catalogs, slot16, 20);
  const step35 = FIRST_CHAPTER_ROUTE.find(s => s.n === 35);
  const targetHit = hitTest(step35.world, session.snapshot(), map4, sprites);
  assert.equal(targetHit.eventId, 9);
  useTransferredItemOn(session, targetHit.eventId);
  const postF24 = driveUntilIdleOrSelect(session);

  assert.deepEqual(postF24.objPos['5:6'], { x: 117, y: 142 }, 'F24+17 moves sprite 6 to (117, 142)');
  assert.equal(postF24.objPos['4:6'], undefined);
  assert.equal(postF24.spriteMotions['6'], 2, 'F24 sets sprite 6 motion 2');

  await renderer.render(c.buildSceneState(postF24));
  const postF24Bounds = fb.findMarkedBounds(220, 40, 180);
  assert.equal(postF24Bounds.minX - refMotion2Bounds.minX, -3);
  assert.equal(postF24Bounds.minY - refMotion2Bounds.minY, -5);
});

test('ROP1-B115 (S03-01): shipped Map 4 replay branch (clearCount >= 1, F23+21) moves animated object 6 to (117, 142)', () => {
  const host = makeProductionRoomHost();
  const { session, maps, sprites, catalogs } = host;
  const map4 = maps.get(4);

  playEarnedPrefixToMap4Ready(host, 1);

  const preSnap = session.snapshot();
  assert.equal(preSnap.clearCount, 1);
  transferItemTo(session, preSnap, catalogs, preSnap.inventory.indexOf(15), 20);
  useTransferredItemOn(session, 16);
  driveUntilIdleOrSelect(session);
  assert.deepEqual(session.snapshot().objPos['5:6'], { x: 117, y: 149 });

  const midSnap = session.snapshot();
  transferItemTo(session, midSnap, catalogs, midSnap.inventory.indexOf(16), 20);
  const hit = hitTest({ x: 105, y: 143.5 }, session.snapshot(), map4, sprites);
  assert.deepEqual(hit, { kind: 'sprite', index: 6, eventId: 9 });
  useTransferredItemOn(session, hit.eventId);

  // Replay branch dispatches F23, executing F23+21 31(4, 6, 117, 142) before waiting at choice pc 28.
  const atSelect = driveUntilIdleOrSelect(session);
  assert.equal(atSelect.wait, 'select');
  assert.deepEqual(atSelect.objPos['5:6'], { x: 117, y: 142 });
  assert.equal(atSelect.objPos['4:6'], undefined);
  assert.equal(resolveSceneLayout(map4, atSelect).sprites[6].y, 142);
});

test('ROP1-B115 (S03-01): non-matching Map/chunk/operand instructions and Packs 2-6 keep native kind=4 door moves', () => {
  // 1. Pack 1 non-matching instructions (door 0 on Map 4, non-matching chunk/coords on Map 4, and Map 5).
  const makeEntryMapSession = (mapId, funcId, funcHex) => {
    const customMap = {
      id: mapId,
      imageId: mapId,
      doors: [{ x: 182, y: 92, w: 20, h: 40, eventId: 3, imageIndex: 0, state: 0 }],
      sprites: [],
      zones: [],
      conditions: { chunks: [{ id: 0, hex: Buffer.from([funcId]).toString('hex') }] },
      functions: {
        chunks: Array.from({ length: funcId + 1 }, (_, i) => ({
          id: i,
          hex: i === funcId ? funcHex : '',
        })),
      },
      strings: { entries: [] },
    };
    const s = new GameSession({
      mapsJson: { maps: [customMap] },
      spritesJson: { sprites: [] },
      imageDimensions: { [mapId]: { w: 240, h: 206 } },
      gamePack: ROP1_PACK,
    });
    s.loadMap(mapId);
    driveUntilIdleOrSelect(s);
    return s;
  };

  // F1+0: 31(4, 0, 100, 110) then F1+7: 31(4, 6, 117, 142) (wrong function id on Map 4)
  const sMap4F1 = makeEntryMapSession(4, 1, '1f040064006e001f040675008e00');
  assert.deepEqual(sMap4F1.snapshot().objPos['4:0'], { x: 100, y: 110 }, 'Map 4 door 0 move stays kind=4');
  assert.deepEqual(sMap4F1.snapshot().objPos['4:6'], { x: 117, y: 142 }, 'Map 4 F1+7 stays kind=4');
  assert.equal(sMap4F1.snapshot().objPos['5:6'], undefined);

  // F24+17: 31(4, 6, 118, 142) (5x 2-byte delay(1) + 7-byte op31 = offset 17, non-shipped x=118)
  const sMap4F24OtherX = makeEntryMapSession(4, 24, '0e010e010e010e010e011f0100000000001f040676008e00');
  assert.deepEqual(sMap4F24OtherX.snapshot().objPos['4:6'], { x: 118, y: 142 }, 'Map 4 F24+17 with non-shipped x=118 stays kind=4');
  assert.equal(sMap4F24OtherX.snapshot().objPos['5:6'], undefined);

  // Map 5 F31+0: 31(4, 6, 117, 149) (exact F31+0 bytes on another map)
  const sMap5F31 = makeEntryMapSession(5, 31, '1f040675009500');
  assert.deepEqual(sMap5F31.snapshot().objPos['4:6'], { x: 117, y: 149 }, 'Map 5 F31+0 stays kind=4');
  assert.equal(sMap5F31.snapshot().objPos['5:6'], undefined);

  // 2. Packs 2..6 executing the exact shipped Map 4 F31, F24, and F23 chunks keep native kind=4.
  for (const id of [2, 3, 4, 5, 6]) {
    const otherHost = makeProductionRoomHost({ ...ROP1_PACK, id });
    playEarnedPrefixToMap4Ready(otherHost, 0);
    const snap = otherHost.session.snapshot();
    transferItemTo(otherHost.session, snap, otherHost.catalogs, snap.inventory.indexOf(15), 20);
    useTransferredItemOn(otherHost.session, 16);
    driveUntilIdleOrSelect(otherHost.session);
    const post = otherHost.session.snapshot();
    assert.deepEqual(post.objPos['4:6'], { x: 117, y: 149 }, `Pack ${id} keeps native objPos['4:6']`);
    assert.equal(post.objPos['5:6'], undefined, `Pack ${id} never remaps to objPos['5:6']`);
  }
});
});

// --- tests/rop1-s03-v01-out-effect-draw-counter.test.js ---
await __suiteDescribe("rop1-s03-v01-out-effect-draw-counter", async () => {
/**
 * S03-V01 (round 17): Pack-1 out-direction map effects (blind mode 1 / camera
 * state 7 and cover-out / camera state 5) read the drawMap paint counter
 * cam[0x49], not total - cam[0x47].
 *
 * Native evidence in assets/guest/libroomofprey1.arm32:
 * - Map_setBlind 0x4e748:
 *     0x4e78c: e3a03000 mov  r3, #0
 *     0x4e790: e5c43049 strb r3, [r4, #0x49]  ; cam[0x49] = 0
 *     0x4e794: e5c41047 strb r1, [r4, #0x47]  ; cam[0x47] = type
 * - Map_SetEffCoverOut 0x4e8d4:
 *     0x4e938: e5c46049 strb r6, [r4, #0x49]  ; cam[0x49] = 0
 *     0x4e93c: e5c45047 strb r5, [r4, #0x47]  ; cam[0x47] = type
 * - drawMap 0x4f71c:
 *   - Blind (0x4fd24):
 *       0x4fd24: e3520007 cmp    r2, #7
 *       0x4fd3c: 05d38049 ldrbeq r8, [r3, #0x49] ; state 7 (OUT) reads cam[0x49]
 *       0x4fd44: 15d3b047 ldrbne fp, [r3, #0x47] ; state 8 (IN) reads cam[0x47]
 *       0x4fde8..0x4fdf8: if state == 7, cam[0x49] = (cam[0x49] + 1) & 0xff
 *   - Cover (0x4fe00):
 *       0x4fe00: e3520005 cmp    r2, #5
 *       0x4fe18: 05d21049 ldrbeq r1, [r2, #0x49] ; state 5 (OUT) reads cam[0x49]
 *       0x4fe1c: 15d21047 ldrbne r1, [r2, #0x47] ; state 6 (IN) reads cam[0x47]
 *       0x4ffdc..0x4fff4: if state == 5, cam[0x49] = (cam[0x49] + 1) & 0xff
 * - EventMgr_tickMovie 0x37c28 (0x37e74..0x37e84) -> procCamera 0x50cd4
 *   decrements only cam[0x47], setting cam[0x4c] = 1 when cam[0x47] expires
 *   one frame after the last effect draw.
 */

const ROOT = path.resolve(__TESTS_DIR, '..');
const manifestJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets/manifest.json'), 'utf8'));
const mapsJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets/maps.json'), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets/sprites.json'), 'utf8'));
const catalogsJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets/catalogs.json'), 'utf8'));
const linkedTextJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets/linked-text.json'), 'utf8'));

function readZipEntry(zipBytes, entryName) {
  let eocd = -1;
  for (let i = zipBytes.length - 22; i >= Math.max(0, zipBytes.length - 65558); i -= 1) {
    if (zipBytes.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  assert.ok(eocd >= 0, 'ZIP EOCD present');
  const cdCount = zipBytes.readUInt16LE(eocd + 10);
  let ptr = zipBytes.readUInt32LE(eocd + 16);
  for (let i = 0; i < cdCount; i += 1) {
    assert.equal(zipBytes.readUInt32LE(ptr), 0x02014b50);
    const method = zipBytes.readUInt16LE(ptr + 10);
    const compSize = zipBytes.readUInt32LE(ptr + 20);
    const nameLen = zipBytes.readUInt16LE(ptr + 28);
    const extraLen = zipBytes.readUInt16LE(ptr + 30);
    const commentLen = zipBytes.readUInt16LE(ptr + 32);
    const localOffset = zipBytes.readUInt32LE(ptr + 42);
    const name = zipBytes.subarray(ptr + 46, ptr + 46 + nameLen).toString('utf8');
    if (name === entryName) {
      assert.equal(zipBytes.readUInt32LE(localOffset), 0x04034b50);
      const localNameLen = zipBytes.readUInt16LE(localOffset + 26);
      const localExtraLen = zipBytes.readUInt16LE(localOffset + 28);
      const dataStart = localOffset + 30 + localNameLen + localExtraLen;
      const raw = zipBytes.subarray(dataStart, dataStart + compSize);
      if (method === 0) return Buffer.from(raw);
      if (method === 8) return zlib.inflateRawSync(raw);
      throw new Error(`Unsupported ZIP method ${method}`);
    }
    ptr += 46 + nameLen + extraLen + commentLen;
  }
  throw new Error(`Missing ZIP entry ${entryName}`);
}

function createElfWordReader(elf) {
  assert.equal(elf.readUInt32LE(0), 0x464c457f, 'ELF magic');
  const phoff = elf.readUInt32LE(28);
  const phentsize = elf.readUInt16LE(42);
  const phnum = elf.readUInt16LE(44);
  const segments = [];
  for (let i = 0; i < phnum; i += 1) {
    const base = phoff + i * phentsize;
    if (elf.readUInt32LE(base) === 1) {
      segments.push({
        offset: elf.readUInt32LE(base + 4),
        vaddr: elf.readUInt32LE(base + 8),
        filesz: elf.readUInt32LE(base + 16),
      });
    }
  }
  return (va) => {
    for (const seg of segments) {
      if (va >= seg.vaddr && va + 4 <= seg.vaddr + seg.filesz) {
        return elf.readUInt32LE(seg.offset + (va - seg.vaddr));
      }
    }
    throw new Error(`Unmapped VA 0x${va.toString(16)}`);
  };
}

function paeth(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  return pb <= pc ? b : c;
}

function decodePngBytes(bytes) {
  let off = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let plte = null;
  let trns = null;
  const idats = [];
  while (off < bytes.length) {
    const view = new DataView(bytes.buffer, bytes.byteOffset + off, bytes.byteLength - off);
    const len = view.getUint32(0, false);
    const kind = Buffer.from(bytes.subarray(off + 4, off + 8)).toString('ascii');
    const chunk = bytes.subarray(off + 8, off + 8 + len);
    if (kind === 'IHDR') {
      const ih = new DataView(chunk.buffer, chunk.byteOffset, chunk.byteLength);
      width = ih.getUint32(0, false);
      height = ih.getUint32(4, false);
      bitDepth = chunk[8];
      colorType = chunk[9];
    } else if (kind === 'PLTE') plte = chunk;
    else if (kind === 'tRNS') trns = chunk;
    else if (kind === 'IDAT') idats.push(chunk);
    else if (kind === 'IEND') break;
    off += 12 + len;
  }
  const raw = zlib.inflateSync(Buffer.concat(idats));
  if (colorType === 3 && bitDepth < 8) {
    const ppb = 8 / bitDepth;
    const mask = (1 << bitDepth) - 1;
    const stride = Math.ceil(width / ppb);
    const rgba = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y += 1) {
      const rowOff = y * (1 + stride) + 1;
      for (let x = 0; x < width; x += 1) {
        const b = raw[rowOff + Math.floor(x / ppb)];
        const shift = 8 - bitDepth * ((x % ppb) + 1);
        const idx = (b >> shift) & mask;
        const j = (y * width + x) * 4;
        rgba[j] = plte[idx * 3];
        rgba[j + 1] = plte[idx * 3 + 1];
        rgba[j + 2] = plte[idx * 3 + 2];
        rgba[j + 3] = trns && idx < trns.length ? trns[idx] : 255;
      }
    }
    return { width, height, rgba };
  }
  const bpp = colorType === 6 ? 4 : colorType === 2 ? 3 : colorType === 3 ? 1 : 0;
  if (!bpp || bitDepth !== 8) throw new Error(`Unsupported PNG ct=${colorType} bd=${bitDepth}`);
  const stride = width * bpp;
  const scan = new Uint8Array(height * stride);
  for (let y = 0; y < height; y += 1) {
    const f = raw[y * (1 + stride)];
    for (let x = 0; x < stride; x += 1) {
      const v = raw[y * (1 + stride) + 1 + x];
      const a = x >= bpp ? scan[y * stride + x - bpp] : 0;
      const b = y > 0 ? scan[(y - 1) * stride + x] : 0;
      const c = (x >= bpp && y > 0) ? scan[(y - 1) * stride + x - bpp] : 0;
      const pred = f === 0 ? 0 : f === 1 ? a : f === 2 ? b : f === 3 ? ((a + b) >> 1) : paeth(a, b, c);
      scan[y * stride + x] = (v + pred) & 255;
    }
  }
  const rgba = new Uint8ClampedArray(width * height * 4);
  if (colorType === 6) {
    rgba.set(scan);
  } else if (colorType === 2) {
    for (let i = 0, j = 0; i < scan.length; i += 3, j += 4) {
      rgba[j] = scan[i];
      rgba[j + 1] = scan[i + 1];
      rgba[j + 2] = scan[i + 2];
      rgba[j + 3] = 255;
    }
  } else if (colorType === 3) {
    for (let i = 0, j = 0; i < scan.length; i += 1, j += 4) {
      const idx = scan[i];
      rgba[j] = plte[idx * 3];
      rgba[j + 1] = plte[idx * 3 + 1];
      rgba[j + 2] = plte[idx * 3 + 2];
      rgba[j + 3] = trns && idx < trns.length ? trns[idx] : 255;
    }
  }
  return { width, height, rgba };
}

function createSoftwareCanvas(width = 240, height = 400) {
  const buf = new Uint8ClampedArray(width * height * 4);
  const stack = [];
  let clip = { x0: 0, y0: 0, x1: width, y1: height };
  let pendingClip = null;
  let tx = 0;
  let ty = 0;
  let sx = 1;
  let sy = 1;
  const parseStyle = (s) => {
    if (s === '#000' || s === '#000000') return [0, 0, 0, 255];
    if (s === '#fff' || s === '#ffffff') return [255, 255, 255, 255];
    const m = /^rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)$/.exec(String(s));
    if (m) return [Number(m[1]), Number(m[2]), Number(m[3]), m[4] !== undefined ? Math.round(Number(m[4]) * 255) : 255];
    return [0, 0, 0, 255];
  };
  const ctx = {
    canvas: null,
    imageSmoothingEnabled: false,
    fillStyle: '#000',
    strokeStyle: '#fff',
    lineWidth: 1,
    globalAlpha: 1,
    save() {
      stack.push({ clip: { ...clip }, fillStyle: ctx.fillStyle, globalAlpha: ctx.globalAlpha, tx, ty, sx, sy });
    },
    restore() {
      const s = stack.pop();
      if (s) ({ clip, fillStyle: ctx.fillStyle, globalAlpha: ctx.globalAlpha, tx, ty, sx, sy } = s);
    },
    beginPath() { pendingClip = null; },
    rect(x, y, w, h) {
      pendingClip = { x0: Math.round(x), y0: Math.round(y), x1: Math.round(x + w), y1: Math.round(y + h) };
    },
    clip() {
      if (!pendingClip) return;
      clip = {
        x0: Math.max(clip.x0, pendingClip.x0),
        y0: Math.max(clip.y0, pendingClip.y0),
        x1: Math.min(clip.x1, pendingClip.x1),
        y1: Math.min(clip.y1, pendingClip.y1),
      };
    },
    translate(dx, dy) { tx += sx * dx; ty += sy * dy; },
    scale(kx, ky) { sx *= kx; sy *= ky; },
    strokeRect() {},
    clearRect(x, y, w, h) {
      const x0 = Math.max(clip.x0, Math.round(x));
      const y0 = Math.max(clip.y0, Math.round(y));
      const x1 = Math.min(clip.x1, Math.round(x + w));
      const y1 = Math.min(clip.y1, Math.round(y + h));
      for (let py = y0; py < y1; py += 1) {
        for (let px = x0; px < x1; px += 1) {
          const i = (py * width + px) * 4;
          buf[i] = 0;
          buf[i + 1] = 0;
          buf[i + 2] = 0;
          buf[i + 3] = 0;
        }
      }
    },
    fillRect(x, y, w, h) {
      const [cr, cg, cb, ca] = parseStyle(ctx.fillStyle);
      const a = (ca / 255) * ctx.globalAlpha;
      const rx0 = tx + sx * x;
      const ry0 = ty + sy * y;
      const rx1 = tx + sx * (x + w);
      const ry1 = ty + sy * (y + h);
      const x0 = Math.max(clip.x0, Math.round(Math.min(rx0, rx1)));
      const y0 = Math.max(clip.y0, Math.round(Math.min(ry0, ry1)));
      const x1 = Math.min(clip.x1, Math.round(Math.max(rx0, rx1)));
      const y1 = Math.min(clip.y1, Math.round(Math.max(ry0, ry1)));
      for (let py = y0; py < y1; py += 1) {
        for (let px = x0; px < x1; px += 1) {
          const i = (py * width + px) * 4;
          if (a >= 1) {
            buf[i] = cr;
            buf[i + 1] = cg;
            buf[i + 2] = cb;
            buf[i + 3] = 255;
          } else if (a > 0) {
            buf[i] = Math.round(buf[i] * (1 - a) + cr * a);
            buf[i + 1] = Math.round(buf[i + 1] * (1 - a) + cg * a);
            buf[i + 2] = Math.round(buf[i + 2] * (1 - a) + cb * a);
            buf[i + 3] = 255;
          }
        }
      }
    },
    drawImage(img, ...args) {
      let sx0 = 0;
      let sy0 = 0;
      let sw = img.width;
      let sh = img.height;
      let dx = 0;
      let dy = 0;
      let dw = img.width;
      let dh = img.height;
      if (args.length === 2) [dx, dy] = args;
      else if (args.length === 4) [dx, dy, dw, dh] = args;
      else if (args.length === 8) [sx0, sy0, sw, sh, dx, dy, dw, dh] = args;
      const src = img.rgba;
      for (let row = 0; row < dh; row += 1) {
        const py = Math.round(ty + sy * (dy + (sy < 0 ? row + 1 : row)));
        if (py < clip.y0 || py >= clip.y1) continue;
        const sRow = sy0 + Math.floor((row * sh) / dh);
        if (sRow < 0 || sRow >= img.height) continue;
        for (let col = 0; col < dw; col += 1) {
          const px = Math.round(tx + sx * (dx + (sx < 0 ? col + 1 : col)));
          if (px < clip.x0 || px >= clip.x1) continue;
          const sCol = sx0 + Math.floor((col * sw) / dw);
          if (sCol < 0 || sCol >= img.width) continue;
          const si = (sRow * img.width + sCol) * 4;
          const sa = (src[si + 3] / 255) * ctx.globalAlpha;
          if (sa <= 0) continue;
          const di = (py * width + px) * 4;
          if (sa >= 1) {
            buf[di] = src[si];
            buf[di + 1] = src[si + 1];
            buf[di + 2] = src[si + 2];
            buf[di + 3] = 255;
          } else {
            buf[di] = Math.round(buf[di] * (1 - sa) + src[si] * sa);
            buf[di + 1] = Math.round(buf[di + 1] * (1 - sa) + src[si + 1] * sa);
            buf[di + 2] = Math.round(buf[di + 2] * (1 - sa) + src[si + 2] * sa);
            buf[di + 3] = 255;
          }
        }
      }
    },
    getImageData(x, y, w, h) {
      const data = new Uint8ClampedArray(w * h * 4);
      for (let r = 0; r < h; r += 1) {
        const py = y + r;
        if (py < 0 || py >= height) continue;
        for (let c = 0; c < w; c += 1) {
          const px = x + c;
          if (px < 0 || px >= width) continue;
          const si = (py * width + px) * 4;
          const di = (r * w + c) * 4;
          data[di] = buf[si];
          data[di + 1] = buf[si + 1];
          data[di + 2] = buf[si + 2];
          data[di + 3] = buf[si + 3];
        }
      }
      return { width: w, height: h, data };
    },
    putImageData(image, x, y) {
      for (let r = 0; r < image.height; r += 1) {
        const py = y + r;
        if (py < 0 || py >= height) continue;
        for (let c = 0; c < image.width; c += 1) {
          const px = x + c;
          if (px < 0 || px >= width) continue;
          const si = (r * image.width + c) * 4;
          const di = (py * width + px) * 4;
          buf[di] = image.data[si];
          buf[di + 1] = image.data[si + 1];
          buf[di + 2] = image.data[si + 2];
          buf[di + 3] = image.data[si + 3];
        }
      }
    },
  };
  const canvas = { width, height, getContext: () => ctx };
  ctx.canvas = canvas;
  return { canvas, ctx, buf };
}

function buildImageDimensions(manifest) {
  const imageDimensions = {};
  for (const record of manifestJson.records) {
    const name = record.name;
    if (!name || !name.startsWith('mt/_IMG_M_')) continue;
    const id = Number(name.slice('mt/_IMG_M_'.length));
    if (!Number.isInteger(id)) continue;
    const first = manifest.imageById.get(record.imageIds[0]);
    if (first) imageDimensions[id] = { w: first.width, h: first.height };
  }
  for (const [initialId, rule] of Object.entries(INITIAL_BG_RESOLUTION)) {
    if (imageDimensions[initialId] === undefined && imageDimensions[rule.raw] !== undefined) {
      imageDimensions[initialId] = { ...imageDimensions[rule.raw] };
    }
  }
  return imageDimensions;
}

const sharedManifest = loadManifest(manifestJson);
const sharedSprites = loadSprites(spritesJson);
const sharedCatalogs = loadCatalogs(catalogsJson, linkedTextJson);
const sharedImageDimensions = buildImageDimensions(sharedManifest);
const decodedAssetCache = new Map();

function loadDecodedAsset(url, format, { discardGamma = false, nativeRgb565 = false } = {}) {
  const key = `${url}|${format}|${discardGamma}|${nativeRgb565}`;
  if (decodedAssetCache.has(key)) return decodedAssetCache.get(key);
  const rel = url.replace(/^\.?\/?/, '');
  const filePath = path.join(ROOT, 'public', rel);
  let raw = new Uint8Array(fs.readFileSync(filePath));
  if (format === 'png') {
    raw = stripPngTrns(raw, { discardGamma, keepTrns: true }).bytes;
    const decoded = decodePngBytes(raw);
    applyPngColorkey(decoded.rgba, { nativeRgb565, preserveAlpha: true });
    const img = {
      ...decoded,
      getContext: () => ({ getImageData: () => ({ width: decoded.width, height: decoded.height, data: decoded.rgba }) }),
    };
    decodedAssetCache.set(key, img);
    return img;
  }
  if (format === 'rgb565-indexed') {
    raw = restorePackedOpaqueBlack(raw).bytes;
  }
  const decoded = decodePngBytes(raw);
  const img = {
    ...decoded,
    getContext: () => ({ getImageData: () => ({ width: decoded.width, height: decoded.height, data: decoded.rgba }) }),
  };
  decodedAssetCache.set(key, img);
  return img;
}

function countRoomBlack565(buf, { x0 = 0, y0 = 97, w = 240, h = 206 } = {}) {
  let black = 0;
  for (let y = y0; y < y0 + h; y += 1) {
    for (let x = x0; x < x0 + w; x += 1) {
      const i = (y * 240 + x) * 4;
      if (rgb565Of(buf[i], buf[i + 1], buf[i + 2]) === 0) black += 1;
    }
  }
  return black;
}

function makeRoomRenderHarness(customMapsJson = mapsJson) {
  const maps = loadMaps(customMapsJson);
  const session = new GameSession({
    mapsJson: customMapsJson,
    spritesJson,
    catalogsJson,
    linkedTextJson,
    imageDimensions: sharedImageDimensions,
    gamePack: ROP1_PACK,
    nativeRandom: createPack1NativeRandom(),
  });
  let menuOpen = false;
  let minimapOpen = false;
  const fb = createSoftwareCanvas(240, 400);
  const renderer = new Renderer(fb.canvas);
  renderer.loadImage = async (url, format, opts) => loadDecodedAsset(url, format, opts);
  renderer.renderMinimapOverlay = async () => 'painted';
  const c = vm.createContext({
    GAME_PACK: ROP1_PACK,
    INSPECT: false,
    ROP1_HUD_DESCRIPTOR,
    STANDARD_BORDER,
    STANDARD_FILL_ALPHA,
    session,
    maps,
    sprites: sharedSprites,
    manifest: sharedManifest,
    catalogs: sharedCatalogs,
    imageDimensions: sharedImageDimensions,
    iconItems: [],
    renderer,
    canvas: fb.canvas,
    request: 1,
    gameFrame: 0,
    pageIndex: 0,
    revealShown: 0,
    choiceOwner: null,
    acquireOwner: null,
    mg: null,
    paused: false,
    halt: null,
    armedUseSlot: null,
    useCursorArmed: false,
    lastDialogueKey: null,
    lastSnap: null,
    lastGeometry: null,
    lastPanelSig: null,
    menuReturnPaint: null,
    menuRepaintWanted: null,
    quickSaveState: null,
    quickSavePaint: { gen: 0, seq: 0, phase: 0 },
    quickSaveGen: 0,
    QUICKSAVE_PHASE_DONE: 2,
    QUICKSAVE_NOTICE_WIDTH: 140,
    QUICKSAVE_DONE_TEXT_ID: 28,
    QUICKSAVE_SAVING_TEXT_ID: 27,
    nativeCursorOwner: null,
    pendingActions: [],
    pendingNativeMenuOpen: null,
    pendingNativeQuickSave: null,
    pendingNativeTitleReturn: null,
    pendingNativeQuitSave: null,
    pagesCache: { textbox: null, nativeTextboxRetired: false, nativeRawOffset: 0, nativePagePending: false },
    nativeMenu: {
      isOpen: () => menuOpen,
      snapshot: () => ({ open: menuOpen, epoch: 1, rev: 0 }),
    },
    minimapController: {
      isOpen: () => minimapOpen,
      forceClose: () => { minimapOpen = false; },
    },
    gate: { isCurrent: (token) => token === c.request },
    portraits: { step: () => {} },
    timerRun: { running: false, minutes: 0, remainingMs: 0, expiredWhilePaused: false },
    resolveInitialBg,
    resolveSceneLayout,
    viewportGeometry,
    dialogueLayout,
    planHudForSnapshot,
    hitTestHudBottom,
    groupChildren,
    singleImage,
    directionParts,
    safeDirectionParts,
    effectImagePlacement,
    portraitPlacement,
    describeCursor,
    flashlightRadiusFor,
    eligibleRoomEdge,
    hitTest,
    inspectAt,
    isRoomIdle,
    tryRoomEdge,
    useTransferredItemOn,
    invertCountForSnapshot,
    overlayForSnapshot,
    syncChoiceOwner: () => null,
    acquireModelForPopup: () => null,
    popupForSnapshot: () => null,
    timerRemainingMs: () => 0,
    getProfileName: () => null,
    roomFloorForMap: () => null,
    mapTitleText: () => '',
    quickSaveOwnsInput: () => Boolean(c.quickSaveState),
    terminalOwnsCanvas: () => false,
    hasTypedTerminalPending: () => false,
    frameErrorOwnsGameplay: () => false,
    tapUsesItem: () => false,
    consumeEntryEffects: () => {},
    dialogueKeyOf: () => null,
    syncPlacedBank: () => {},
    ensureTrack: () => {},
    trackKeyFor: () => null,
    nativeMenuArtAvailable: () => true,
    nativeTitleReturnOwnsInput: () => false,
    processNativeQuitSaveRender: () => true,
    beginOverviewMenuRender: () => true,
    preflightMenuComposition: async () => ({ status: 'ready', prepared: {} }),
    commitMenuComposition: () => true,
    composeMenuFrame: async ({ renderRoom }) => ((await renderRoom({})) ? 'painted' : 'stale'),
    closeNativeMenuSilent: () => { menuOpen = false; },
    syncChrome: () => {},
    notify: () => {},
    pauseWithBoundary: (err) => { throw err; },
    wrapHalt: (err) => new Error(err?.message ?? String(err)),
    takeOwnedAction: (a) => a,
    shouldPauseTimerOnConfirm: () => false,
    pauseTimer: () => {},
    runAction: (_name, fn) => fn(c.request),
  });
  loadFunctions(c, [
    'createPaintOwner',
    'createPlacedSpriteTracker',
    'normalizePlacedFrame',
    'childItems',
    'bgRecordName',
    'mapSpriteDraws',
    'cursorForSnapshot',
    'placedDrawsForScene',
    'buildSceneState',
    'currentNativeCursorOwner',
    'queueNativeWorldPoint',
    'consumeNativeWorldPoint',
    'processNativeCursorInput',
    'syncNativeCursorMovementMode',
    'nativeCursorPaintReceipt',
    'finishNativeCursorPaint',
    'confirmAt',
    'paintNativeMinimap',
    'renderGame',
  ]);
  c.paintOwner = c.createPaintOwner();
  c.placedSprites = c.createPlacedSpriteTracker();
  return {
    session,
    c,
    renderer,
    fb,
    setMenuOpen: (v) => { menuOpen = v; },
    setMinimapOpen: (v) => { minimapOpen = v; },
  };
}

function drainRoomEntryToIdle(session) {
  let guard = 0;
  while (session.snapshot().status === 'waiting') {
    guard += 1;
    assert.ok(guard < 500, `entry event did not settle on map ${session.mapId}`);
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'title') {
      for (let i = 0; i < 24; i += 1) session.didRender();
      session.tick();
    } else if (session.wait === 'animation') {
      const sp = session.snapshot().effectSprite;
      if (sp && sp.counter >= sp.frameCount) session.tick();
      else session.didRender();
    } else {
      session.tick();
    }
  }
}

test('S03-V01 native binary proof: OUT camera states 7 and 5 read/increment cam[0x49] while IN states 8 and 6 read cam[0x47]', () => {
  const apk = fs.readFileSync(path.join(ROOT, 'roomofprey1_64bit_v6.apk'));
  const elf = readZipEntry(apk, 'assets/guest/libroomofprey1.arm32');
  const word = createElfWordReader(elf);

  // Map_setBlind 0x4e748: cam[0x49] = 0, cam[0x47] = type
  assert.equal(word(0x4e78c), 0xe3a03000, '0x4e78c: mov r3, #0');
  assert.equal(word(0x4e790), 0xe5c43049, '0x4e790: strb r3, [r4, #0x49]');
  assert.equal(word(0x4e794), 0xe5c41047, '0x4e794: strb r1, [r4, #0x47]');

  // Map_SetEffCoverOut 0x4e8d4: cam[0x49] = 0, cam[0x47] = type
  assert.equal(word(0x4e938), 0xe5c46049, '0x4e938: strb r6, [r4, #0x49]');
  assert.equal(word(0x4e93c), 0xe5c45047, '0x4e93c: strb r5, [r4, #0x47]');

  // drawMap blind states 7/8 (0x4fd24): state 7 reads cam[0x49] and post-increments it
  assert.equal(word(0x4fd24), 0xe3520007, '0x4fd24: cmp r2, #7');
  assert.equal(word(0x4fd3c), 0x05d38049, '0x4fd3c: ldrbeq r8, [r3, #0x49]');
  assert.equal(word(0x4fd44), 0x15d3b047, '0x4fd44: ldrbne fp, [r3, #0x47]');
  assert.equal(word(0x4fde8), 0xe3520007, '0x4fde8: cmp r2, #7');
  assert.equal(word(0x4fdf0), 0xe5d63049, '0x4fdf0: ldrb r3, [r6, #0x49]');
  assert.equal(word(0x4fdf4), 0xe2833001, '0x4fdf4: add r3, r3, #1');
  assert.equal(word(0x4fdf8), 0xe5c63049, '0x4fdf8: strb r3, [r6, #0x49]');

  // drawMap cover states 5/6 (0x4fe00): state 5 reads cam[0x49] and post-increments it
  assert.equal(word(0x4fe00), 0xe3520005, '0x4fe00: cmp r2, #5');
  assert.equal(word(0x4fe18), 0x05d21049, '0x4fe18: ldrbeq r1, [r2, #0x49]');
  assert.equal(word(0x4fe1c), 0x15d21047, '0x4fe1c: ldrbne r1, [r2, #0x47]');
  assert.equal(word(0x4ffdc), 0xe3530005, '0x4ffdc: cmp r3, #5');
  assert.equal(word(0x4ffec), 0xe5d63049, '0x4ffec: ldrb r3, [r6, #0x49]');
  assert.equal(word(0x4fff0), 0xe2833001, '0x4fff0: add r3, r3, #1');
  assert.equal(word(0x4fff4), 0xe5c63049, '0x4fff4: strb r3, [r6, #0x49]');
});

test('S03-V01 Map 4 per-frame room black-pixel counts match APK cam[0x49] sequences for 41(105) and 45(106,0)', async () => {
  const runMap4Script = async (scriptHex) => {
    const cloned = structuredClone(mapsJson);
    const m4 = cloned.maps.find((m) => m.id === 4);
    m4.conditions.chunks = [{ id: 0, hex: 'fe0102' }, { id: 2, hex: '06' }];
    m4.functions.chunks.find((f) => f.id === 6).hex = scriptHex;
    const h = makeRoomRenderHarness(cloned);
    h.session.enterMap(4);
    assert.equal(h.session.moveEdge(2), true);

    const full206 = [];
    const tenStripesThenCovered = [];
    const remainderB13 = [];
    for (let k = 0; k < 10; k += 1) {
      h.session.tick();
      h.c.lastSnap = h.session.snapshot();
      await h.c.renderGame(h.c.request, null, true);
      const totalBlack = countRoomBlack565(h.fb.buf, { x0: 0, y0: 97, w: 240, h: 206 });
      const stripeBlack = countRoomBlack565(h.fb.buf, { x0: 0, y0: 97, w: 240, h: 200 });
      const remBlack = countRoomBlack565(h.fb.buf, { x0: 0, y0: 297, w: 240, h: 6 });
      full206.push(totalBlack);
      tenStripesThenCovered.push(h.c.lastSnap.covered ? totalBlack : stripeBlack);
      remainderB13.push(remBlack);
      if (h.c.lastSnap.covered) break;
    }
    return { full206, tenStripesThenCovered, remainderB13 };
  };

  // 41(105) -> 29 69: APK sequence on the 10 native stripes is 2149 11251 20485 29671 38820 then 49440;
  // Approved ROP1-B13 adds min(h, 6) * 240 = 0, 960, 1440, 1440, 1440 across y=297..302 on frames 0..4.
  const blindOut = await runMap4Script('2969');
  assert.deepEqual(blindOut.tenStripesThenCovered, [2149, 11251, 20485, 29671, 38820, 49440]);
  assert.deepEqual(blindOut.remainderB13, [0, 960, 1440, 1440, 1440, 1440]);
  assert.deepEqual(blindOut.full206, [2149, 12211, 21925, 31111, 40260, 49440]);

  // 45(106,0) -> 2d 6a 00: APK sequence is 4040 12366 18656 25988 33993 42361 then 49440.
  // Approved ROP1-B156 (S04-V02): the pack-1 body is floor(span*k/total), so the
  // count-6 wipe on the 206-row room grows 34/68/103/137/171 and the final
  // effect frame covers the whole room (native step 34*5 = 170).
  const coverOut = await runMap4Script('2d6a00');
  assert.deepEqual(coverOut.full206, [4040, 12366, 18656, 26201, 34239, 42561, 49440]);
});

test('S03-V01 real shipped room-exit chunks match APK frame-by-frame through moveEdge + renderGame', async () => {
  const cases = [
    // Map 1 chunk 6: 45(105,0), 25(0) via bottom edge 2
    { mapId: 1, edge: 2, expected: [4680, 15004, 24423, 33351, 40942, 49440] },
    // Map 4 chunk 6: 45(105,0), 25(3) via bottom edge 2
    { mapId: 4, edge: 2, expected: [4040, 14401, 21561, 30784, 41369, 49440] },
    // Map 2 chunk 6: 45(105,3), 25(1) right-to-left wipe via left edge 3
    // (174-wide room): Approved ROP1-B156 spreads the body over floor(174*k/5).
    { mapId: 2, edge: 3, expected: [39910, 40612, 43093, 47279, 49434, 49440] },
    // Map 7 chunk 9: 41(105), 25(2) blind-out via bottom edge 2
    { mapId: 7, edge: 2, expected: [4508, 14088, 23151, 31959, 40699, 49440] },
  ];

  for (const { mapId, edge, expected } of cases) {
    const h = makeRoomRenderHarness();
    h.session.enterMap(mapId);
    drainRoomEntryToIdle(h.session);
    assert.equal(h.session.moveEdge(edge), true, `Map ${mapId} edge ${edge} dispatches exit event`);

    const counts = [];
    for (let frame = 0; frame < 10; frame += 1) {
      h.session.tick();
      h.c.lastSnap = h.session.snapshot();
      await h.c.renderGame(h.c.request, null, true);
      counts.push(countRoomBlack565(h.fb.buf));
      if (h.c.lastSnap.covered) break;
    }
    assert.deepEqual(counts, expected, `Map ${mapId} exit black-pixel sequence`);
  }
});

test('S03-V01 renderGame host paths: mid-event, cursor-dispatched suffix, stale/menu/minimap drawMap paints', async () => {
  // 1. Mid-event out-effect (after dialogue retirement inside EventMgr_tick):
  //    tick 0 sets counter = 5, drawCount = 0 AFTER tickMovie, so frame 0 paints
  //    drawCount = 0 (counter = 5) and frames 1..5 paint drawCount = 1..5 (counter = 4..0)
  //    before frame 6 sets covered = true.
  {
    const cloned = structuredClone(mapsJson);
    const m4 = cloned.maps.find((m) => m.id === 4);
    m4.conditions.chunks = [{ id: 0, hex: 'fe0102' }, { id: 2, hex: '06' }];
    // 39(0) caption dialogue -> 41(105) blind-out
    m4.functions.chunks.find((f) => f.id === 6).hex = '27002969';
    const h = makeRoomRenderHarness(cloned);
    h.session.enterMap(4);
    assert.equal(h.session.moveEdge(2), true);
    assert.equal(h.session.snapshot().wait, 'dialogue');

    // Retire dialogue inside tick path (simulating EventMgr_tick advancing past text into 41(105))
    h.session.dialogue = null;
    h.session.wait = null;
    h.session.pump();
    assert.equal(h.session.snapshot().mapEffect.counter, 5);
    assert.equal(h.session.snapshot().mapEffect.drawCount, 0);

    const drawCountsSeen = [];
    const blackCounts = [];
    // Frame 0: render before next tickMovie (counter = 5, drawCount = 0 -> 1)
    h.c.lastSnap = h.session.snapshot();
    drawCountsSeen.push(h.c.lastSnap.mapEffect.drawCount);
    await h.c.renderGame(h.c.request, null, true);
    blackCounts.push(countRoomBlack565(h.fb.buf));

    // Subsequent EventMgr_Render frames (counter = 4..0 -> covered)
    for (let k = 0; k < 6; k += 1) {
      h.session.tick();
      h.c.lastSnap = h.session.snapshot();
      drawCountsSeen.push(h.c.lastSnap.mapEffect?.drawCount ?? 'covered');
      await h.c.renderGame(h.c.request, null, true);
      blackCounts.push(countRoomBlack565(h.fb.buf));
      if (h.c.lastSnap.covered) break;
    }
    assert.deepEqual(drawCountsSeen, [0, 1, 2, 3, 4, 5, 'covered']);
    // Frame 0: h=0 (2149); Frames 1..4: h=4,8,12,16; Frame 5: h=20 (49440); Frame 6: covered (49440)
    assert.deepEqual(blackCounts, [2149, 12211, 21925, 31111, 40260, 49440, 49440]);
  }

  // 2. Cursor-dispatched out-effect inside drawMap (Cursor_doingOkKey via nativeCursorPaint):
  //    suffix paints drawCount = 0 in that same drawMap, commitMapEffectDraw advances
  //    drawCount to 1 even though !cursorDispatchedInMap skips didRender(), and next
  //    EventMgr_Render paints drawCount = 1.
  {
    const cloned = structuredClone(mapsJson);
    const m4 = cloned.maps.find((m) => m.id === 4);
    m4.conditions.chunks = [
      { id: 0, hex: 'fb50006400141406' },
      { id: 6, hex: '06' },
    ];
    m4.zones = [{ x: 80, y: 100, w: 20, h: 20, eventId: 6 }];
    m4.functions.chunks.find((f) => f.id === 6).hex = '2969';
    const h = makeRoomRenderHarness(cloned);
    h.session.enterMap(4);
    h.session.touchMoveTo(89, 110);
    h.c.lastSnap = h.session.snapshot();
    h.c.confirmAt(h.c.lastSnap.cursor);
    h.c.processNativeCursorInput(h.c.request);

    // Advance cursor confirmation frames 0..3; frame 4 dispatches inside drawMap
    for (let i = 0; i < 4; i += 1) {
      h.c.lastSnap = h.session.snapshot();
      await h.c.renderGame(h.c.request, null, true);
    }
    assert.equal(h.session.wait, 'mapEffect', '4th confirmation frame dispatched 41(105) inside drawMap');
    assert.equal(h.session.snapshot().mapEffect.counter, 5, 'EventMgr_tickEvent has not decremented counter yet');
    assert.equal(h.session.snapshot().mapEffect.drawCount, 1, 'suffix drawMap paint incremented cam[0x49] from 0 to 1');
    // 2149 background black + 47 black outline pixels on the confirmation cursor sprite = 2196 (0 blind stripes).
    assert.equal(countRoomBlack565(h.fb.buf), 2196, 'dispatch frame painted drawCount=0 (no blind stripes)');

    // Next scheduled EventMgr_Render: tick decrements counter 5->4, paints drawCount=1 (h=4 -> 12211)
    h.session.tick();
    h.c.lastSnap = h.session.snapshot();
    await h.c.renderGame(h.c.request, null, true);
    assert.equal(countRoomBlack565(h.fb.buf), 12211);
    assert.equal(h.session.snapshot().mapEffect.drawCount, 2);
  }

  // 3. Stale render does NOT advance drawCount; notebook GMenuFrame_drawMap and
  //    MiniMap drawMap DO advance drawCount once per owned room paint.
  {
    const cloned = structuredClone(mapsJson);
    const m4 = cloned.maps.find((m) => m.id === 4);
    m4.conditions.chunks = [{ id: 0, hex: 'fe0102' }, { id: 2, hex: '06' }];
    m4.functions.chunks.find((f) => f.id === 6).hex = '2969';
    const h = makeRoomRenderHarness(cloned);
    h.session.enterMap(4);
    assert.equal(h.session.moveEdge(2), true);
    h.session.tick();
    h.c.lastSnap = h.session.snapshot();
    assert.equal(h.session.snapshot().mapEffect.drawCount, 0);

    // Stale render returns non-painted -> drawCount stays 0
    const realRender = h.renderer.render.bind(h.renderer);
    h.renderer.render = async () => ({ status: 'stale' });
    await h.c.renderGame(h.c.request, null, true);
    assert.equal(h.session.snapshot().mapEffect.drawCount, 0, 'stale render must not advance cam[0x49]');
    h.renderer.render = realRender;

    // Notebook GMenuFrame_drawMap paint -> drawCount 0 -> 1
    h.setMenuOpen(true);
    await h.c.renderGame(h.c.request, null, true);
    assert.equal(h.session.snapshot().mapEffect.drawCount, 1, 'GMenuFrame_drawMap advances cam[0x49] once');
    h.setMenuOpen(false);

    // MiniMap drawMap paint -> drawCount 1 -> 2
    h.setMinimapOpen(true);
    const mmStatus = await h.c.paintNativeMinimap({ rooms: [] }, {});
    assert.equal(mmStatus, 'painted');
    assert.equal(h.session.snapshot().mapEffect.drawCount, 2, 'MiniMap drawMap advances cam[0x49] once');
    h.setMinimapOpen(false);
  }
});

test('S03-V01 preservation: IN states, flash, shake, Approved ROP1-B138, serialize/deserialize, and Packs 2-6 stay unchanged', async () => {
  // 1. IN states (41(5) blind mode 0 / state 8 and 45(6,0) coverIn / state 6), flash (48(5)), and shake (49(3))
  {
    const cloned = structuredClone(mapsJson);
    const m4 = cloned.maps.find((m) => m.id === 4);
    m4.conditions.chunks = [{ id: 0, hex: 'fe0102' }, { id: 2, hex: '06' }];
    m4.functions.chunks.find((f) => f.id === 6).hex = '2905';
    const h = makeRoomRenderHarness(cloned);
    h.session.enterMap(4);
    assert.equal(h.session.moveEdge(2), true);
    assert.equal(h.session.snapshot().mapEffect.drawCount, undefined, 'IN blind does not attach drawCount');
    h.session.tick(); // counter 5 -> 4, h = 4 * 4 = 16
    h.c.lastSnap = h.session.snapshot();
    await h.c.renderGame(h.c.request, null, true);
    assert.equal(countRoomBlack565(h.fb.buf), 40260, 'IN blind frame 0 paints counter(4)*step(4)=16px');
  }
  {
    const cloned = structuredClone(mapsJson);
    const m4 = cloned.maps.find((m) => m.id === 4);
    m4.conditions.chunks = [{ id: 0, hex: 'fe0102' }, { id: 2, hex: '06' }];
    m4.functions.chunks.find((f) => f.id === 6).hex = '2d0600';
    const h = makeRoomRenderHarness(cloned);
    h.session.enterMap(4);
    assert.equal(h.session.moveEdge(2), true);
    assert.equal(h.session.snapshot().mapEffect.drawCount, undefined, 'coverIn does not attach drawCount');
    h.session.tick(); // counter 6 -> 5, L = floor(206*5/6) = 171 (Approved ROP1-B156)
    h.c.lastSnap = h.session.snapshot();
    await h.c.renderGame(h.c.request, null, true);
    assert.equal(countRoomBlack565(h.fb.buf), 42561, 'coverIn frame 0 paints floor(206*5/6)=171px + 3 soft bands');
  }
  {
    const cloned = structuredClone(mapsJson);
    const m4 = cloned.maps.find((m) => m.id === 4);
    m4.conditions.chunks = [{ id: 0, hex: 'fe0102' }, { id: 2, hex: '06' }];
    // 48(3) flash (30 03) -> 49(2) shake (31 02)
    m4.functions.chunks.find((f) => f.id === 6).hex = '30033102';
    const h = makeRoomRenderHarness(cloned);
    h.session.enterMap(4);
    assert.equal(h.session.moveEdge(2), true);
    assert.equal(h.session.snapshot().mapEffect.kind, 'flash');
    assert.equal(h.session.snapshot().mapEffect.drawCount, undefined);
    h.session.tick(); // counter 3 -> 2 (even -> fills black)
    h.c.lastSnap = h.session.snapshot();
    await h.c.renderGame(h.c.request, null, true);
    assert.equal(countRoomBlack565(h.fb.buf), 49440, 'even flash counter fills show box');
    h.session.tick(); // counter 2 -> 1 (odd -> skips flash fill)
    h.c.lastSnap = h.session.snapshot();
    await h.c.renderGame(h.c.request, null, true);
    assert.equal(countRoomBlack565(h.fb.buf), 2149, 'odd flash counter leaves room uncovered');
    h.session.tick(); // counter 1 -> 0
    h.session.tick(); // settle
    h.session.tick(); // advances to 49(2) shake
    assert.equal(h.session.snapshot().wait, 'shake');
    h.session.tick();
    assert.equal(h.session.snapshot().shake.callsLeft, 2);
  }

  // 2. Mid-effect serialize() / deserialize() preserves drawCount
  {
    const opts = {
      mapsJson: {
        maps: [{
          id: 900,
          imageId: 0,
          doors: [],
          sprites: [],
          conditions: { chunks: [{ id: 0, hex: '01' }] },
          functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '2d6900' }] },
          strings: { entries: [] },
        }],
      },
      spritesJson: { sprites: [] },
      imageDimensions: { 0: { w: 240, h: 206 } },
      gamePack: ROP1_PACK,
    };
    const s = new GameSession(opts);
    s.enterMap(900);
    s.tick();
    s.didRender();
    s.tick();
    s.didRender();
    assert.equal(s.snapshot().mapEffect.drawCount, 2);
    const restored = GameSession.deserialize(s.serialize(), opts);
    assert.equal(restored.snapshot().mapEffect.drawCount, 2);
  }

  // 3. Approved ROP1-B138: skipped cover-out / cover-in pair clears covered without painting
  {
    const s = new GameSession({
      mapsJson: {
        maps: [{
          id: 900,
          imageId: 0,
          doors: [],
          sprites: [],
          conditions: { chunks: [{ id: 0, hex: '01' }] },
          functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '2d69002d0500' }] },
          strings: { entries: [] },
        }],
      },
      spritesJson: { sprites: [] },
      imageDimensions: { 0: { w: 240, h: 206 } },
      gamePack: ROP1_PACK,
    });
    s.enterMap(900);
    s.setSkipEvent(true);
    s.tick();
    assert.equal(s.snapshot().covered, false);
    assert.equal(s.snapshot().mapEffect, null);
  }

  // 4. Packs 2-6 keep drawCount undefined and paint progress * step
  for (const pack of [ROP2_PACK, ROP3_PACK, ROP4_PACK, ROP5_PACK, ROP6_PACK]) {
    const s = new GameSession({
      mapsJson: {
        maps: [{
          id: 900,
          imageId: 0,
          doors: [],
          sprites: [],
          conditions: { chunks: [{ id: 0, hex: '' }] },
          functions: { chunks: [{ id: 0, hex: '' }] },
          strings: { entries: [] },
        }],
      },
      spritesJson: { sprites: [] },
      imageDimensions: { 0: { w: 240, h: 206 } },
      gamePack: pack,
    });
    s.enterMap(900);
    s.funcQueue.push({ id: 1, pc: 0, instructions: [{ opcode: 41, operands: [105] }] });
    s.pump(true);
    s.tick(); // counter 5 -> 4 -> progress = 1 -> h = 4
    const fx = s.snapshot().mapEffect;
    assert.equal(fx.drawCount, undefined, `Pack ${pack.id} must not attach Pack-1 drawCount`);
    const fills = [];
    const host = Object.create(Renderer.prototype);
    host.ctx = { fillStyle: '#000', fillRect: (...r) => fills.push(r) };
    host.paintMapEffect(fx);
    assert.equal(fills[0][3], 4, `Pack ${pack.id} retains progress(1)*step(4)=4px on first frame`);
  }
});
});

// --- tests/rop1-s03-v01-symmetric-shake.test.js ---
await __suiteDescribe("rop1-s03-v01-symmetric-shake", async () => {
/**
 * Approved ROP1-B99 (S03-V01, round 9): symmetric Pack-1 screen-shake X jitter.
 *
 * Native evidence in libroomofprey1.arm32:
 * - Map_SetEffShake 0x4f560: sets camera state 4 (0x4f584..0x4f588), calls
 *   SM_Vibrator(500) (0x4f58c..0x4f590), stores count at [camera,#0x47] and 1
 *   at [camera,#0x4b] (0x4f5a4..0x4f5a8); skipped when _bSkipEvent != 0.
 * - procCamera 0x50cd4 state 4 (0x50ee4..0x50f58) & active-skip branch
 *   (0x51078..0x5108c -> 0x50f04):
 *     0x50f04: mov r1, #0; 0x50f08: mvn r0, #4 (-5); 0x50f0c: bl UM_Rand 0x5e4f8
 *     0x50f14: strb r0, [camera,#0x42] (shakeX)
 *     0x50f18: mov r1, #5; 0x50f1c: mvn r0, #4 (-5); 0x50f24: bl UM_Rand 0x5e4f8
 *     0x50f28: strb r0, [camera,#0x43] (shakeY)
 *     0x50f30..0x50f54: decrements [camera,#0x47] and, when pre-decrement value
 *     was 0, clears [camera,#0x42] and [camera,#0x43] before paint.
 * - drawMap 0x4f71c (0x4f7b4..0x4f808, 0x50278, 0x4fe58..0x4fe98, 0x503c8):
 *   already implements symmetric positive-shakeX clipping and left-edge black
 *   bar fill (cmp shakeX,#0; ble 0x5032c; subs cameraX,shakeX; bmi 0x503c8),
 *   confirming [-5,0] at 0x50f04 was an asymmetric typo for [-5,5].
 *
 * Approved ROP1-B99 replaces Pack-1 shakeX's [-5,0] range with [-5,5] in both
 * progressShake and tickSkipping while keeping packs 2-6 unchanged.
 */

function readZipEntry(zipBytes, entryName) {
  let eocd = -1;
  for (let i = zipBytes.length - 22; i >= Math.max(0, zipBytes.length - 65558); i--) {
    if (zipBytes.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  assert.ok(eocd >= 0, 'ZIP EOCD present');
  const cdCount = zipBytes.readUInt16LE(eocd + 10);
  let ptr = zipBytes.readUInt32LE(eocd + 16);
  for (let i = 0; i < cdCount; i++) {
    assert.equal(zipBytes.readUInt32LE(ptr), 0x02014b50);
    const method = zipBytes.readUInt16LE(ptr + 10);
    const compSize = zipBytes.readUInt32LE(ptr + 20);
    const nameLen = zipBytes.readUInt16LE(ptr + 28);
    const extraLen = zipBytes.readUInt16LE(ptr + 30);
    const commentLen = zipBytes.readUInt16LE(ptr + 32);
    const localOffset = zipBytes.readUInt32LE(ptr + 42);
    const name = zipBytes.subarray(ptr + 46, ptr + 46 + nameLen).toString('utf8');
    if (name === entryName) {
      assert.equal(zipBytes.readUInt32LE(localOffset), 0x04034b50);
      const localNameLen = zipBytes.readUInt16LE(localOffset + 26);
      const localExtraLen = zipBytes.readUInt16LE(localOffset + 28);
      const dataStart = localOffset + 30 + localNameLen + localExtraLen;
      const raw = zipBytes.subarray(dataStart, dataStart + compSize);
      if (method === 0) return Buffer.from(raw);
      if (method === 8) return inflateRawSync(raw);
      throw new Error(`Unsupported ZIP method ${method}`);
    }
    ptr += 46 + nameLen + extraLen + commentLen;
  }
  throw new Error(`Missing ZIP entry ${entryName}`);
}

function createElfWordReader(elf) {
  assert.equal(elf.readUInt32LE(0), 0x464c457f, 'ELF magic');
  const phoff = elf.readUInt32LE(28);
  const phentsize = elf.readUInt16LE(42);
  const phnum = elf.readUInt16LE(44);
  const segments = [];
  for (let i = 0; i < phnum; i++) {
    const base = phoff + i * phentsize;
    if (elf.readUInt32LE(base) === 1) {
      segments.push({
        offset: elf.readUInt32LE(base + 4),
        vaddr: elf.readUInt32LE(base + 8),
        filesz: elf.readUInt32LE(base + 16),
      });
    }
  }
  return (va) => {
    for (const seg of segments) {
      if (va >= seg.vaddr && va + 4 <= seg.vaddr + seg.filesz) {
        return elf.readUInt32LE(seg.offset + (va - seg.vaddr));
      }
    }
    throw new Error(`Unmapped VA 0x${va.toString(16)}`);
  };
}

function createSoftwareFramebuffer(width = 240, height = 400) {
  const pixels = new Uint8ClampedArray(width * height * 4);
  const parseRgb = (style) => {
    if (style === '#000' || style === '#000000') return [0, 0, 0];
    if (style === '#fff' || style === '#ffffff') return [255, 255, 255];
    const m = /^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/.exec(String(style));
    return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : [0, 0, 0];
  };
  let clip = { x0: 0, y0: 0, x1: width, y1: height };
  let pendingRect = null;
  const stack = [];
  const ctx = {
    canvas: null,
    fillStyle: '#000',
    strokeStyle: '#fff',
    lineWidth: 1,
    globalAlpha: 1,
    imageSmoothingEnabled: false,
    save() {
      stack.push({ clip: { ...clip }, fillStyle: this.fillStyle, globalAlpha: this.globalAlpha });
    },
    restore() {
      const prev = stack.pop();
      if (prev) {
        clip = prev.clip;
        this.fillStyle = prev.fillStyle;
        this.globalAlpha = prev.globalAlpha;
      }
    },
    beginPath() { pendingRect = null; },
    rect(x, y, w, h) { pendingRect = { x0: x, y0: y, x1: x + w, y1: y + h }; },
    clip() {
      if (!pendingRect) return;
      clip = {
        x0: Math.max(clip.x0, pendingRect.x0),
        y0: Math.max(clip.y0, pendingRect.y0),
        x1: Math.min(clip.x1, pendingRect.x1),
        y1: Math.min(clip.y1, pendingRect.y1),
      };
    },
    fillRect(x, y, w, h) {
      const [r, g, b] = parseRgb(this.fillStyle);
      const x0 = Math.max(clip.x0, Math.round(x));
      const y0 = Math.max(clip.y0, Math.round(y));
      const x1 = Math.min(clip.x1, Math.round(x + w));
      const y1 = Math.min(clip.y1, Math.round(y + h));
      for (let py = y0; py < y1; py++) {
        for (let px = x0; px < x1; px++) {
          const at = (py * width + px) * 4;
          pixels[at] = r;
          pixels[at + 1] = g;
          pixels[at + 2] = b;
          pixels[at + 3] = 255;
        }
      }
    },
    strokeRect() {},
    drawImage(img, dx, dy, dw = img.width, dh = img.height) {
      if (!img?.rgba) return;
      const ox = Math.round(dx);
      const oy = Math.round(dy);
      const x0 = Math.max(clip.x0, ox);
      const y0 = Math.max(clip.y0, oy);
      const x1 = Math.min(clip.x1, ox + Math.min(dw, img.width));
      const y1 = Math.min(clip.y1, oy + Math.min(dh, img.height));
      for (let py = y0; py < y1; py++) {
        const sy = py - oy;
        for (let px = x0; px < x1; px++) {
          const sx = px - ox;
          const si = (sy * img.width + sx) * 4;
          if (img.rgba[si + 3] === 0) continue;
          const di = (py * width + px) * 4;
          pixels[di] = img.rgba[si];
          pixels[di + 1] = img.rgba[si + 1];
          pixels[di + 2] = img.rgba[si + 2];
          pixels[di + 3] = 255;
        }
      }
    },
    getImageData(x, y, w, h) {
      const data = new Uint8ClampedArray(w * h * 4);
      for (let row = 0; row < h; row++) {
        const srcRow = (y + row) * width * 4 + x * 4;
        data.set(pixels.subarray(srcRow, srcRow + w * 4), row * w * 4);
      }
      return { width: w, height: h, data };
    },
    putImageData(image, x, y) {
      for (let row = 0; row < image.height; row++) {
        const dstRow = (y + row) * width * 4 + x * 4;
        pixels.set(
          image.data.subarray(row * image.width * 4, (row + 1) * image.width * 4),
          dstRow,
        );
      }
    },
  };
  const canvas = { width, height, getContext: () => ctx };
  ctx.canvas = canvas;
  return {
    canvas,
    ctx,
    pixel(x, y) {
      const at = (y * width + x) * 4;
      return [pixels[at], pixels[at + 1], pixels[at + 2], pixels[at + 3]];
    },
  };
}

function makeProductionRoomHost() {
  const mapsJson = JSON.parse(readFileSync(new URL('../public/assets/maps.json', __TESTS_URL), 'utf8'));
  const spritesJson = JSON.parse(readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8'));
  const manifestJson = JSON.parse(readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'));
  const catalogsJson = JSON.parse(readFileSync(new URL('../public/assets/catalogs.json', __TESTS_URL), 'utf8'));
  const linkedTextJson = JSON.parse(readFileSync(new URL('../public/assets/linked-text.json', __TESTS_URL), 'utf8'));

  const manifest = loadManifest(manifestJson);
  const maps = loadMaps(mapsJson);
  const sprites = loadSprites(spritesJson);
  const catalogs = loadCatalogs(catalogsJson);

  const imageDimensions = {};
  for (const record of manifestJson.records) {
    const name = record.name;
    if (!name || !name.startsWith('mt/_IMG_M_')) continue;
    const id = Number(name.slice('mt/_IMG_M_'.length));
    if (!Number.isInteger(id)) continue;
    const first = manifest.imageById.get(record.imageIds[0]);
    if (first) imageDimensions[id] = { w: first.width, h: first.height };
  }
  for (const [initialId, rule] of Object.entries(INITIAL_BG_RESOLUTION)) {
    if (imageDimensions[initialId] === undefined && imageDimensions[rule.raw] !== undefined) {
      imageDimensions[initialId] = { ...imageDimensions[rule.raw] };
    }
  }

  const rng = createPack1NativeRandom();
  const session = new GameSession({
    mapsJson,
    spritesJson,
    catalogsJson,
    linkedTextJson,
    imageDimensions,
    gamePack: ROP1_PACK,
    nativeRandom: rng,
  });

  const c = vm.createContext({
    GAME_PACK: ROP1_PACK,
    INSPECT: false,
    ROP1_HUD_DESCRIPTOR,
    STANDARD_BORDER,
    STANDARD_FILL_ALPHA,
    session,
    maps,
    sprites,
    manifest,
    catalogs,
    imageDimensions,
    iconItems: [],
    gameFrame: 0,
    pageIndex: 0,
    revealShown: 0,
    choiceOwner: null,
    mg: null,
    pagesCache: { textbox: null, nativeTextboxRetired: false, nativeRawOffset: 0, nativePagePending: false },
    nativeMenu: { isOpen: () => false },
    minimapController: { isOpen: () => false },
    timerRun: { running: false, remainingMs: 0, expiredWhilePaused: false },
    resolveInitialBg,
    resolveSceneLayout,
    viewportGeometry,
    dialogueLayout,
    planHudForSnapshot,
    groupChildren,
    singleImage,
    directionParts,
    safeDirectionParts,
    effectImagePlacement,
    portraitPlacement,
    describeCursor,
    flashlightRadiusFor,
    isRoomIdle,
    invertCountForSnapshot,
    overlayForSnapshot,
    syncChoiceOwner: () => null,
    acquireModelForPopup: () => null,
    popupForSnapshot: () => null,
    timerRemainingMs: () => 0,
    getProfileName: () => null,
    roomFloorForMap: () => null,
    mapTitleText: () => '',
  });
  loadFunctions(c, [
    'normalizePlacedFrame',
    'createPlacedSpriteTracker',
    'childItems',
    'bgRecordName',
    'mapSpriteDraws',
    'cursorForSnapshot',
    'placedDrawsForScene',
    'buildSceneState',
  ]);
  c.placedSprites = c.createPlacedSpriteTracker();

  const fb = createSoftwareFramebuffer(240, 400);
  const renderer = new Renderer(fb.canvas);
  const dimsByUrl = new Map(
    manifestJson.images.map((img) => [
      manifest.imageById.get(img.id).src,
      { w: img.width, h: img.height },
    ]),
  );
  const bgUrlRoom0 = manifest.imageById.get(manifest.recordByName.get('mt/_IMG_M_00').imageIds[0]).src;
  const cachedImages = new Map();
  renderer.loadImage = async (url) => {
    if (cachedImages.has(url)) return cachedImages.get(url);
    const dims = dimsByUrl.get(url);
    assert.ok(dims, `known manifest asset ${url}`);
    const rgba = new Uint8ClampedArray(dims.w * dims.h * 4);
    // Paint the Room 0 background solid opaque white and sprites/UI transparent
    // so state-4 shake origin shifts and black edge-strip fills are unambiguous.
    const fill = url === bgUrlRoom0 ? [255, 255, 255, 255] : [0, 0, 0, 0];
    for (let i = 0; i < rgba.length; i += 4) rgba.set(fill, i);
    const img = {
      width: dims.w,
      height: dims.h,
      rgba,
      getContext: () => ({ getImageData: () => ({ width: dims.w, height: dims.h, data: rgba }) }),
    };
    cachedImages.set(url, img);
    return img;
  };

  return { session, rng, c, renderer, fb };
}

function driveUntilIdle(session, limit = 50000) {
  let steps = 0;
  for (;;) {
    const snap = session.snapshot();
    if (snap.status !== 'waiting') return snap;
    if (steps++ > limit) {
      throw new Error(`driveUntilIdle stalled at wait=${snap.wait} map=${snap.mapId}`);
    }
    if (snap.wait === 'dialogue') session.advanceDialogue();
    else if (snap.wait === 'popup') session.dismissPopup();
    else if (snap.wait === 'title') {
      for (let i = 0; i < 24; i++) session.didRender();
      session.tick();
    } else if (snap.wait === 'animation') {
      const sp = snap.effectSprite;
      if (sp !== null && sp.counter >= sp.frameCount) session.tick();
      else session.didRender();
    } else {
      session.tick();
    }
  }
}

test('ROP1-B99 (S03-V01): ELF pins original procCamera [-5,0]/[-5,5] typo and drawMap positive-X branch', () => {
  const apk = readFileSync(new URL('../roomofprey1_64bit_v6.apk', __TESTS_URL));
  const guest = readZipEntry(apk, 'assets/guest/libroomofprey1.arm32');
  const word = createElfWordReader(guest);

  // procCamera 0x50f04..0x50f28: UM_Rand(-5, 0) for +0x42, UM_Rand(-5, 5) for +0x43.
  assert.equal(word(0x50f04), 0xe3a01000, '0x50f04: mov r1, #0 (APK upper bound 0)');
  assert.equal(word(0x50f08), 0xe3e00004, '0x50f08: mvn r0, #4 (-5)');
  assert.equal(0x50f0c + 8 + ((word(0x50f0c) << 8) >> 8) * 4, 0x5e4f8, '0x50f0c: bl UM_Rand');
  assert.equal(word(0x50f14), 0xe5c60042, '0x50f14: strb r0, [r6, #0x42]');
  assert.equal(word(0x50f18), 0xe3a01005, '0x50f18: mov r1, #5');
  assert.equal(word(0x50f1c), 0xe3e00004, '0x50f1c: mvn r0, #4 (-5)');
  assert.equal(0x50f24 + 8 + ((word(0x50f24) << 8) >> 8) * 4, 0x5e4f8, '0x50f24: bl UM_Rand');
  assert.equal(word(0x50f28), 0xe5c50043, '0x50f28: strb r0, [r5, #0x43]');

  // Active skip at 0x51078 zeroes counter (+0x47) and branches to 0x50f04.
  assert.equal(word(0x51088), 0xe5c63047, '0x51088: strb r3, [r6, #0x47]');
  assert.equal(0x5108c + 8 + ((word(0x5108c) << 8) >> 8) * 4, 0x50f04, '0x5108c: b 0x50f04');

  // drawMap state 4 (0x4fe74..0x4fe84) checks shakeX > 0 and fills left strip at 0x503c8.
  assert.equal(word(0x4fe74), 0xe3530000, '0x4fe74: cmp r3, #0');
  assert.equal(0x4fe84 + 8 + ((word(0x4fe84) << 8) >> 8) * 4, 0x503c8, '0x4fe84: bmi 0x503c8');
});

test('ROP1-B99 (S03-V01): shipped Room 0 door inspection drives symmetric [-5,5] shake through host and renderer', async () => {
  const { session, rng, c, renderer, fb } = makeProductionRoomHost();
  const witness = createPack1NativeRandom();

  session.startNewGame();
  const idle0 = driveUntilIdle(session);
  assert.equal(idle0.mapId, 0);
  assert.equal(rng.snapshot().draws, 0);

  // Inspect the locked Room 0 door (event 2 -> function 10, containing 49(3) then 49(5)).
  assert.equal(session.inspect(2), true);

  const activeOffsets = [];
  const terminalOffsets = [];
  let positiveSceneChecked = false;

  for (let guard = 0; guard < 500; guard++) {
    const pre = session.snapshot();
    if (pre.status !== 'waiting') break;
    if (pre.wait === 'dialogue') {
      session.advanceDialogue();
    } else if (pre.wait === 'popup') {
      session.dismissPopup();
    } else if (pre.wait === 'shake' && pre.shake.settle) {
      session.tick();
      assert.equal(session.snapshot().shake, null);
      session.didRender();
    } else if (pre.wait === 'shake') {
      const expected = [witness.range(-5, 5), witness.range(-5, 5)];
      session.tick();
      const snap = session.snapshot();
      assert.equal(snap.wait, 'shake');
      if (snap.shake.callsLeft === 0) {
        assert.deepEqual([snap.shake.dx, snap.shake.dy], [0, 0]);
        terminalOffsets.push([snap.shake.dx, snap.shake.dy]);
      } else {
        assert.deepEqual([snap.shake.dx, snap.shake.dy], expected);
        activeOffsets.push([snap.shake.dx, snap.shake.dy]);

        if (snap.shake.dx > 0 && !positiveSceneChecked) {
          const unshaken = c.buildSceneState({ ...snap, shake: { ...snap.shake, dx: 0, dy: 0 } });
          const baseResolved = await renderer.resolveSceneAssets(unshaken);

          const shakenScene = c.buildSceneState(snap);
          // Approved ROP1-B325 (S04-01): the pack-1 builder now carries the uncovered-columns flag.
          assert.deepEqual({ ...shakenScene.map.nativeShake }, { dx: snap.shake.dx, dy: snap.shake.dy, approvedB325: true });
          const rendered = await renderer.render(shakenScene);
          assert.equal(rendered.status, 'painted');
          assert.equal(rendered.geometry.originX, baseResolved.geometry.originX + snap.shake.dx);
          assert.equal(rendered.geometry.originY, baseResolved.geometry.originY + snap.shake.dy);

          // Room 0 (240x206, camera.x = 0): cameraX - dx < 0 fills left strip [0, dx) black (drawMap 0x503c8)
          // while background shifts rightward starting at x = dx.
          const midY = baseResolved.geometry.originY + 100;
          for (let x = 0; x < snap.shake.dx; x++) {
            assert.deepEqual(fb.pixel(x, midY), [0, 0, 0, 255], `left black strip at x=${x}`);
          }
          assert.deepEqual(fb.pixel(snap.shake.dx, midY), [255, 255, 255, 255], 'shifted background starts at x=dx');
          positiveSceneChecked = true;
        }
      }
      session.didRender();
    } else {
      session.tick();
      session.didRender();
    }
  }

  // Function 10 runs 49(3) (3 active + 1 terminal) and 49(5) (5 active + 1 terminal).
  assert.deepEqual(activeOffsets, [
    [-1, 2], [0, 5], [-5, 4],
    [-5, 1], [-3, 3], [-1, -1], [-1, -4], [2, -1],
  ]);
  assert.equal(terminalOffsets.length, 2);
  assert.ok(activeOffsets.some(([dx]) => dx > 0), 'Pack-1 shake produces positive rightward dx');
  assert.ok(activeOffsets.some(([dx]) => dx < 0), 'Pack-1 shake produces negative leftward dx');
  assert.equal(positiveSceneChecked, true, 'host buildSceneState + Renderer.render exercised on dx > 0');
  assert.deepEqual(rng.snapshot(), witness.snapshot());
});

test('ROP1-B99 (S03-V01): Pack-1 active skip draws [-5,5] pairs and Packs 2-6 keep their LCG [-5,0] dx', () => {
  const ranges = [];
  const baseRng = createPack1NativeRandom();
  const recordingRng = Object.freeze({
    next: () => baseRng.next(),
    range(lo, hi) {
      ranges.push([lo, hi]);
      return baseRng.range(lo, hi);
    },
    snapshot: () => baseRng.snapshot(),
    clone: () => baseRng.clone(),
  });

  const makeShakeSession = (gamePack, nativeRandom = recordingRng) => {
    const map = {
      id: 900,
      imageId: 0,
      doors: [],
      sprites: [],
      zones: [],
      conditions: { chunks: [{ id: 0, hex: '01' }] },
      functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '31020e01' }] },
      strings: { entries: [] },
    };
    const s = new GameSession({
      mapsJson: { maps: [map] },
      spritesJson: { sprites: [] },
      imageDimensions: { 0: { w: 240, h: 206 } },
      gamePack,
      nativeRandom,
    });
    s.loadMap(900);
    return s;
  };

  // Pack 1: 1 normal shake tick + active skip -> all four range() calls use [-5, 5].
  const p1 = makeShakeSession(ROP1_PACK);
  p1.tick();
  assert.deepEqual(ranges, [[-5, 5], [-5, 5]]);
  p1.setSkipEvent(true);
  p1.tick();
  assert.equal(p1.snapshot().shake, null);
  assert.deepEqual(ranges, [[-5, 5], [-5, 5], [-5, 5], [-5, 5]]);

  // Packs 2..6: LCG shake.dx stays -5 + (seed % 6) in [-5, 0], nativeRandom untouched.
  const drawsBefore = baseRng.snapshot().draws;
  for (const id of [2, 3, 4, 5, 6]) {
    const other = makeShakeSession({ ...ROP1_PACK, id });
    let seed = ((2 * 2654435761 + 1) >>> 0);
    for (let i = 0; i < 3; i++) {
      seed = ((seed * 1664525 + 1013904223) >>> 0);
      other.tick();
      assert.deepEqual(
        [other.game.shake.dx, other.game.shake.dy],
        [-5 + (seed % 6), -5 + ((seed >>> 3) % 11)],
      );
    }
    assert.equal(baseRng.snapshot().draws, drawsBefore);
  }
});
});

// --- tests/rop1-s07-01-portrait-on-demand.test.js ---
await __suiteDescribe("rop1-s07-01-portrait-on-demand", async () => {
// S07-01: a secondary leaf waits only for the banks its own plan draws.
// Native: MenuFrame_select 0x51f54 (addls pc on row: row 1 -> bl
// OptionMenu_init 0x5b4ac at 0x51f98 and b OptionMenu_OnMsgOpen 0x5a908 at
// 0x51fa4; row 2 -> b HelpMenu_OnMsgOpen 0x49b6c at 0x51fac) calls no loader
// on either path; loadCommon 0x5bf24 (loader state 2 at 0x4d808) never loads
// p/RMPF; the only reader of the "p/RMPF" literal (0x6e360) is
// CharInfoMenu_init 0x2f4ec (bl CharInfo_getImgIdx 0x4a5c4 at 0x2f520,
// add r1,#"p/RMPF" at 0x2f534, b MI_LoadImage 0x522ec at 0x2f540), which
// decodes ONE portrait child synchronously per opened character-detail page.
// The port's resolveSecondaryArt loaded all five groups for every leaf, so
// the first title Options/Help open fetched 8 p/RMPF PNGs it never draws.
// Now p/RMPF resolves only when the leaf plan draws a portrait; every drawn
// bank is unchanged.

const ROOT = path.resolve(__TESTS_DIR, '..');
const manifest = loadManifest(JSON.parse(
  fs.readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'),
), { base: '/' });
const catalogs = cat.loadCatalogs(JSON.parse(
  fs.readFileSync(new URL('../public/assets/catalogs.json', __TESTS_URL), 'utf8'),
));
const source = fs.readFileSync(new URL('../src/app.js', __TESTS_URL), 'utf8');

const rmpfSrcs = new Set(groupChildren(manifest, 'p/RMPF').map((i) => i.src));
assert.equal(groupChildren(manifest, 'p/RMPF').length, 8, 'shipped manifest has 8 p/RMPF children');

function makeRenderer({ hangRmpf = false } = {}) {
  const fetches = [];
  const cache = new Map();
  return {
    fetches, cache,
    font: { drawGlyph() {} },
    loadImage(url, format, options = {}) {
      fetches.push(url);
      if (cache.has(url)) return Promise.resolve(cache.get(url));
      if (hangRmpf && rmpfSrcs.has(url)) return new Promise(() => {}); // never settles
      const canvas = { width: 1, height: 1 };
      cache.set(url, canvas);
      return Promise.resolve(canvas);
    },
  };
}

function contextFor(renderer, plans) {
  const c = vm.createContext({
    GAME_PACK: { id: 1 },
    manifest, renderer,
    MENU_IMAGE_LOAD_CONCURRENCY: 8,
    childItems: (name) => groupChildren(manifest, name).map((image) => ({ url: image.src, format: image.format })),
    secondary: { kind: 'options', phase: 'nogame', owner: { isLive: () => true } },
    buildSecondaryPlan: () => plans.current,
    secondaryRenderPoint: () => null,
    isLiveFor: () => true,
    notifyPreflightFailure: (m) => { c.__failures.push(m); },
  });
  c.__failures = [];
  vm.runInContext(extractHostFunctions(source, [
    'loadMenuImagesBounded', 'resolveSecondaryArt', 'assertSecondaryArtReady', 'prepareSecondaryOverlay',
  ]).source, c);
  return c;
}

const plans = { current: null };
{
  const leaf = ui.createOptionsMenu({ options: [5, 0, 0, 3, 0], endings: [0, 0, 0], phase: 'nogame' });
  plans.options = render.optionsPlan(leaf, new Array(15).fill('x'), null, { packId: 1 });
}
plans.help = render.helpPlan(ui.createHelpMenu({ phase: 'nogame' }));
{
  const charStates = new Array(25).fill(0); charStates[0] = 1;
  const rows = ui.buildCharacterRows(charStates, catalogs);
  const detail = ui.createCharacterDetail({ row: rows[0].row, listIndex: 0, page: 0, catalogs, revision: 1 });
  plans.charDetail = render.characterDetailPlan(detail);
}
const drawsPortrait = (plan) => plan.ops.some((op) => op?.art === 'p/RMPF');
assert.equal(drawsPortrait(plans.options), false, 'options plan never draws p/RMPF');
assert.equal(drawsPortrait(plans.help), false, 'help plan never draws p/RMPF');
assert.equal(drawsPortrait(plans.charDetail), true, 'character-detail plan draws p/RMPF');

const rmpfFetches = (renderer) => renderer.fetches.filter((u) => rmpfSrcs.has(u));

test('S07-01: opening title Options first fetches no p/RMPF and never waits for one', async () => {
  const renderer = makeRenderer({ hangRmpf: true });
  const c = contextFor(renderer, plans);
  plans.current = plans.options;
  const ready = await Promise.race([
    c.prepareSecondaryOverlay(),
    new Promise((resolve, reject) => setTimeout(() => reject(new Error('options prepare waited for p/RMPF')), 2000)),
  ]);
  assert.equal(ready.status, 'ready', 'options leaf must be ready without any p/RMPF response');
  assert.equal(rmpfFetches(renderer).length, 0, 'options open must issue no p/RMPF request');
  assert.equal(Array.isArray(ready.groups['p/RMPF']), true, 'options groups carry an empty portrait bank');
  assert.equal(ready.groups['p/RMPF'].length, 0, 'options portrait bank is empty');
  assert.deepEqual(c.__failures, []);
});

test('S07-01: opening title Help first fetches no p/RMPF', async () => {
  const renderer = makeRenderer();
  const c = contextFor(renderer, plans);
  plans.current = plans.help;
  const ready = await c.prepareSecondaryOverlay();
  assert.equal(ready.status, 'ready');
  assert.equal(rmpfFetches(renderer).length, 0, 'help open must issue no p/RMPF request');
  assert.equal(ready.groups['p/RMPF'].length, 0, 'help portrait bank is empty');
  // preflight over the fresh plan passes with the empty bank (nothing drawn).
  assert.equal(renderer.fetches.length > 0, true, 'leaf still resolves its drawn banks');
});

test('S07-01: the character-detail page still resolves and draws its portrait', async () => {
  const renderer = makeRenderer();
  const c = contextFor(renderer, plans);
  plans.current = plans.charDetail;
  const ready = await c.prepareSecondaryOverlay();
  assert.equal(ready.status, 'ready');
  assert.equal(rmpfFetches(renderer).length, 8, 'character-detail resolves all 8 portrait children');
  const portraitOp = ready.plan.ops.find((op) => op.op === 'image' && op.art === 'p/RMPF');
  assert.ok(portraitOp, 'character-detail plan draws its portrait');
  assert.ok(ready.groups['p/RMPF'][portraitOp.child], `portrait child ${portraitOp.child} must be loaded`);
});

test('S07-01: pack-1 help leaf waits only for its own bank (c/RPT1) and skips other banks', async () => {
  const renderer = makeRenderer();
  const rmSrcs = new Map();
  for (const name of ['p/RMGC', 'p/RMGM', 'p/RMKW', 'p/RMPF', 'c/RPT1']) {
    rmSrcs.set(name, new Set(groupChildren(manifest, name).map((i) => i.src)));
  }
  const c = contextFor(renderer, plans);
  plans.current = plans.help;
  const ready = await c.prepareSecondaryOverlay();
  assert.equal(ready.status, 'ready');
  // Help draws only c/RPT1 (body-lines + cancel glyph via image op); other
  // banks must not be fetched.
  for (const name of ['p/RMGC', 'p/RMGM', 'p/RMKW']) {
    const hits = renderer.fetches.filter((u) => rmSrcs.get(name).has(u));
    assert.equal(hits.length, 0, `help leaf must not fetch ${name}`);
  }
  assert.equal(ready.groups['p/RMGC'].length, 0, 'omitted p/RMGC is empty');
  assert.equal(ready.groups['p/RMGM'].length, 0, 'omitted p/RMGM is empty');
  assert.equal(ready.groups['p/RMKW'].length, 0, 'omitted p/RMKW is empty');
  assert.ok(ready.groups['c/RPT1'].length > 0, 'help leaf loads c/RPT1');
});

test('S07-01: Packs 2-6 keep resolving all five groups for the same options plan', async () => {
  for (const packId of [2, 3, 4, 5, 6]) {
    const renderer = makeRenderer();
    const leaf = ui.createOptionsMenu({ options: [5, 0, 0, 3, 0], endings: [0, 0, 0], phase: 'nogame' });
    const optPlan = render.optionsPlan(leaf, new Array(15).fill('x'), null, { packId });
    const c = vm.createContext({
      GAME_PACK: { id: packId },
      manifest, renderer,
      MENU_IMAGE_LOAD_CONCURRENCY: 8,
      childItems: (name) => groupChildren(manifest, name).map((image) => ({ url: image.src, format: image.format })),
    });
    vm.runInContext(extractHostFunctions(source, ['loadMenuImagesBounded', 'resolveSecondaryArt']).source, c);
    const groups = await c.resolveSecondaryArt(optPlan);
    assert.equal(groups['p/RMGC'].length, groupChildren(manifest, 'p/RMGC').length, `pack ${packId} p/RMGC must be full`);
    assert.equal(groups['p/RMGM'].length, groupChildren(manifest, 'p/RMGM').length, `pack ${packId} p/RMGM must be full`);
    assert.equal(groups['p/RMKW'].length, groupChildren(manifest, 'p/RMKW').length, `pack ${packId} p/RMKW must be full`);
    assert.equal(groups['p/RMPF'].length, 8, `pack ${packId} p/RMPF must be full even for an options plan`);
    assert.equal(groups['c/RPT1'].length, groupChildren(manifest, 'c/RPT1').length, `pack ${packId} c/RPT1 must be full`);
    // No-arg call also keeps all five groups for Packs 2-6.
    const noArg = await c.resolveSecondaryArt();
    assert.equal(noArg['p/RMPF'].length, 8, `pack ${packId} no-arg p/RMPF must be full`);
  }
});

test('S07-01: mid-await char-list -> char-detail loads the portrait without a false preflight failure', async () => {
  const owner = ui.createMenuOwner('char-race');
  const charStates = new Array(25).fill(0); charStates[0] = 1;
  const rows = ui.buildCharacterRows(charStates, catalogs);
  const leaf = ui.withOwner(ui.createCharacterList({ rows }), owner, 0);
  const detail = ui.createCharacterDetail({ row: rows[0].row, listIndex: 0, page: 0, catalogs, portraitCount: 8 });
  let releaseRmgc;
  const rmgcGate = new Promise((r) => { releaseRmgc = r; });
  const rmgcFirst = groupChildren(manifest, 'p/RMGC')[0].src;
  const c = vm.createContext({
    GAME_PACK: { id: 1 },
    manifest,
    MENU_IMAGE_LOAD_CONCURRENCY: 8,
    childItems: (name) => groupChildren(manifest, name).map((image) => ({ url: image.src, format: image.format })),
    renderer: {
      font: { drawGlyph() {} },
      async loadImage(url) {
        if (url === rmgcFirst) await rmgcGate;
        return { width: 1, height: 1 };
      },
    },
    secondary: { kind: 'char', phase: 'ingame', owner, leaf, detail: null, renderPoint: null },
    secondaryRenderPoint: () => null,
    isLiveFor: ui.isLiveFor,
    characterDetailPlan: render.characterDetailPlan,
    characterListPlan: render.characterListPlan,
    session: { nativeCheckColorPrv: false },
    notifyPreflightFailure: (m) => c.__failures.push(m),
    console: { error() {} },
  });
  c.__failures = [];
  vm.runInContext(extractHostFunctions(source, [
    'loadMenuImagesBounded', 'resolveSecondaryArt', 'buildSecondaryPlan', 'assertSecondaryArtReady', 'prepareSecondaryOverlay',
  ]).source, c);
  const pending = c.prepareSecondaryOverlay();
  // While resolveSecondaryArt(char-list) is awaiting p/RMGC, open the detail in place.
  ui.advanceOwner(owner);
  c.secondary.detail = ui.restampState(detail, owner);
  releaseRmgc();
  const result = await pending;
  assert.equal(result.status, 'ready', 'mid-await transition must resolve the portrait bank and be ready');
  assert.deepEqual(c.__failures, [], 'mid-await transition must not raise a false preflight failure');
  assert.ok(result.plan.ops.some((op) => op.art === 'p/RMPF'), 're-checked plan draws p/RMPF');
  assert.ok(result.groups['p/RMPF'].length === 8, 'portrait bank survives the re-resolve');
});

test('S07-01: APK pins the portrait-on-demand rule (0x51f54/0x5b4ac/0x5a908/0x49b6c/0x2f4ec/0x522ec/0x6e360)', (t) => {
  const apkPath = path.join(ROOT, 'roomofprey1_64bit_v6.apk');
  if (!fs.existsSync(apkPath)) { t.skip('roomofprey1_64bit_v6.apk absent'); return; }
  const apkBytes = fs.readFileSync(apkPath);
  let eocd = apkBytes.length - 22;
  while (eocd >= 0 && apkBytes.readUInt32LE(eocd) !== 0x06054b50) eocd -= 1;
  assert.ok(eocd >= 0, 'ZIP EOCD header must exist');
  let elf = null;
  const total = apkBytes.readUInt16LE(eocd + 10);
  let pos = apkBytes.readUInt32LE(eocd + 16);
  for (let i = 0; i < total; i += 1) {
    assert.equal(apkBytes.readUInt32LE(pos), 0x02014b50);
    const compSize = apkBytes.readUInt32LE(pos + 20);
    const nameLen = apkBytes.readUInt16LE(pos + 28);
    const extraLen = apkBytes.readUInt16LE(pos + 30);
    const commentLen = apkBytes.readUInt16LE(pos + 32);
    const localOff = apkBytes.readUInt32LE(pos + 42);
    const name = apkBytes.subarray(pos + 46, pos + 46 + nameLen).toString('utf8');
    if (name === 'assets/guest/libroomofprey1.arm32') {
      const localNameLen = apkBytes.readUInt16LE(localOff + 26);
      const localExtraLen = apkBytes.readUInt16LE(localOff + 28);
      const start = localOff + 30 + localNameLen + localExtraLen;
      elf = apkBytes.subarray(start, start + compSize);
      break;
    }
    pos += 46 + nameLen + extraLen + commentLen;
  }
  assert.ok(elf, 'guest ELF must exist');
  const word = (at) => elf.readUInt32LE(at);
  const bTo = (at, opcode = 0xeb) => {
    const w = word(at);
    assert.equal(w >>> 24, opcode, `branch at ${at.toString(16)}`);
    return at + 8 + ((w << 8) >> 8) * 4;
  };
  // MenuFrame_select 0x51f54: row 1 -> OptionMenu_init + OptionMenu_OnMsgOpen;
  // row 2 -> HelpMenu_OnMsgOpen. Neither path calls a loader.
  assert.equal(bTo(0x51f98), 0x5b4ac, 'row 1 must call OptionMenu_init');
  assert.equal(bTo(0x51fa4, 0xea), 0x5a908, 'row 1 must branch to OptionMenu_OnMsgOpen');
  assert.equal(bTo(0x51fac, 0xea), 0x49b6c, 'row 2 must branch to HelpMenu_OnMsgOpen');
  // CharInfoMenu_init 0x2f4ec is the sole p/RMPF reader: ONE child per page.
  assert.equal(bTo(0x2f520), 0x4a5c4, 'CharInfoMenu_init must call CharInfo_getImgIdx');
  assert.equal(bTo(0x2f540, 0xea), 0x522ec, 'CharInfoMenu_init must tail-call MI_LoadImage');
  const readStr = (at) => {
    let e = at;
    while (e < at + 32 && elf[e] !== 0) e += 1;
    return elf.subarray(at, e).toString('latin1');
  };
  assert.equal(readStr(0x6e360), 'p/RMPF', 'the sole p/RMPF literal');
  assert.equal(groupChildren(manifest, 'p/RMPF').length, 8, 'shipped manifest has 8 p/RMPF children');
});
});

// --- tests/rop1-s07-01-rmi-preload.test.js ---
await __suiteDescribe("rop1-s07-01-rmi-preload", async () => {
// S07-01: item-icon bank p/RMI is resident from the boot loader in the APK.
// Native: LoadFrame_Process 0x4d6d4 state 2 at 0x4d808 calls loadCommon
// 0x5bf24, which at 0x5bfe8 calls MI_LoadImageAll 0x52400 with 'p/RMI'
// at 0x6e8b8 (and _itemIcon 0x90fa8); LoadFrame_Process 0x4d808 +
// loadCommon 0x5bf24/0x5bfe8/0x52400/0x6e8b8 are pinned below from the
// shipped ELF. The port resolves the same bank only when the first
// notebook / item popup is painted (resolveNativeMenuAssets /
// resolveAcquisitionArt), so the first frame waits. The fix preloads
// every p/RMI child at boot with the plain loadImage keys the notebook /
// item-list / acquisition consumers use (no options), so the first
// notebook open issues no p/RMI request. Round 2: the loads run as a
// fire-and-forget batch (preflightStartupRmiIcons) that starts only after
// the title art preflight resolves — never inside preflightStartupCommon's
// Promise.all — so one failed icon cannot reject the boot preflight (whose
// caller would raise the frame error over the title) and the 66 fetches
// never compete with the title art for connections.

const ROOT = path.resolve(__TESTS_DIR, '..');
const manifest = loadManifest(JSON.parse(
  fs.readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'),
), { base: '/' });

function makeRenderer({ presentation = {} } = {}) {
  const cache = new Map();
  const fetches = [];
  const renderer = {
    cache,
    fetches,
    presentation,
    loadImage(url, format, options = {}) {
      const { discardGamma = false, nativeRgb565 = false } = options ?? {};
      const nativePng565 = format === 'png' && nativeRgb565;
      const key = `${url}${discardGamma ? '::native-png-gamma' : ''}${nativePng565 ? '::native-png-565' : ''}`;
      if (cache.has(key)) return Promise.resolve(cache.get(key));
      fetches.push({ url, format, options: { discardGamma, nativeRgb565 }, key });
      const canvas = { width: 1, height: 1, __key: key };
      cache.set(key, canvas);
      return Promise.resolve(canvas);
    },
  };
  return renderer;
}

function makeRejectingRenderer({ rejectRmi = false } = {}) {
  const cache = new Map();
  const fetches = [];
  const rmiSrcs = new Set(groupChildren(manifest, 'p/RMI').map((i) => i.src));
  const renderer = {
    cache,
    fetches,
    presentation: {},
    loadImage(url, format, options = {}) {
      const { discardGamma = false, nativeRgb565 = false } = options ?? {};
      const nativePng565 = format === 'png' && nativeRgb565;
      const key = `${url}${discardGamma ? '::native-png-gamma' : ''}${nativePng565 ? '::native-png-565' : ''}`;
      if (cache.has(key)) return Promise.resolve(cache.get(key));
      fetches.push({ url, format, options: { discardGamma, nativeRgb565 }, key });
      if (rejectRmi && rmiSrcs.has(url)) return Promise.reject(new Error(`fetch failed: ${url}`));
      const canvas = { width: 1, height: 1, __key: key };
      cache.set(key, canvas);
      return Promise.resolve(canvas);
    },
  };
  return renderer;
}

function loadAppFunctions(names, context) {
  const source = fs.readFileSync(new URL('../src/app.js', __TESTS_URL), 'utf8');
  const extracted = extractHostFunctions(source, names).source;
  vm.runInContext(extracted, context);
  return context;
}

function consumerKeysForRecord(name) {
  const record = manifest.recordByName.get(name);
  assert.ok(record, `manifest record ${name} must exist`);
  return (record.imageIds ?? []).map((id) => {
    const img = manifest.imageById.get(id);
    assert.ok(img, `image ${id} for ${name} must exist`);
    return img.src; // consumers use plain loadImage(url, format): no options
  });
}

test('S07-01: pack-1 common preloads touch+RMGC; deferred RMI batch covers every p/RMI child with consumer keys (loadCommon 0x5bf24)', async () => {
  const renderer = makeRenderer({ presentation: {} });
  const context = vm.createContext({
    GAME_PACK: { id: 1 },
    manifest,
    singleImage,
    groupChildren,
    renderer,
    gate: { isCurrent: () => true },
    splashLive: () => true,
  });
  loadAppFunctions(['preflightStartupCommon'], context);
  // Production path: real host preflight at boot. Round 2: common carries
  // only the touch strip + p/RMGC (still inside its Promise.all, as before);
  // p/RMI runs as its own fire-and-forget batch started only after the title
  // art preflight resolves, so common must fetch no p/RMI child at all.
  const value = await context.preflightStartupCommon('boot');
  assert.equal(value, true, 'pack-1 startup common must resolve true when the gate is current');
  const rmiChildren = groupChildren(manifest, 'p/RMI');
  assert.equal(rmiChildren.length, 71, 'p/RMI has 71 children in the shipped manifest');
  const rmiKeys = consumerKeysForRecord('p/RMI');
  assert.equal(rmiKeys.length, 71, 'p/RMI has 71 consumer keys in the shipped manifest');
  const uniqKeys = new Set(rmiKeys);
  assert.equal(uniqKeys.size, 66, 'p/RMI has 66 unique srcs in the shipped manifest');
  // Boot keeps the S07-V01 touch strip and the S19-01 p/RMGC bank.
  const touchRec = singleImage(manifest, 'c/RPT_Touch');
  assert.ok(renderer.cache.has(touchRec.src), 'cache must hold c/RPT_Touch after boot common');
  const rmgcKeys = consumerKeysForRecord('p/RMGC');
  assert.equal(rmgcKeys.length, 8, 'p/RMGC has 8 children in the shipped manifest');
  for (const k of rmgcKeys) {
    assert.ok(renderer.cache.has(k), `cache must hold p/RMGC key ${k} after boot common`);
  }
  // 1 touch + 8 RMGC in that boot order; no p/RMI fetch is issued by common.
  assert.equal(renderer.fetches.length, 9, 'boot common fetches touch strip plus p/RMGC only, never p/RMI');
  assert.equal(renderer.fetches[0].url, touchRec.src);
  const rmiSrcs = new Set(rmiChildren.map((image) => image.src));
  assert.ok(renderer.fetches.every((f) => !rmiSrcs.has(f.url)), 'no p/RMI fetch may start inside preflightStartupCommon');
  for (const k of uniqKeys) {
    assert.equal(renderer.cache.has(k), false, 'p/RMI key must not be cached before the deferred batch');
  }
  // Fire-and-forget batch (production: started from the title .then at boot).
  loadAppFunctions(['preflightStartupRmiIcons'], context);
  const started = context.preflightStartupRmiIcons();
  assert.equal(started, true, 'deferred p/RMI batch must start for pack 1');
  for (const k of uniqKeys) {
    assert.ok(renderer.cache.has(k), `cache must hold p/RMI key ${k} after the deferred batch`);
  }
  // The first notebook / item-list paint (preflightMenuComposition via
  // resolveNativeMenuAssets.loadUrls) must hit the cache for every p/RMI
  // child with no new fetch. Consumer loop is the production consumer
  // (plain loadImage(url, format), no options).
  const before = renderer.fetches.length;
  for (const item of rmiChildren.map((image) => ({ url: image.src, format: image.format }))) {
    await renderer.loadImage(item.url, item.format);
  }
  assert.equal(renderer.fetches.length, before, 'first notebook p/RMI consumer must hit cache with no fetch');
  // The acquisition popup consumer (resolveAcquisitionArt, plain keys)
  // must also hit for sampled item ids.
  for (const id of [0, 5, 70]) {
    const item = rmiChildren[id];
    const beforeAcquire = renderer.fetches.length;
    await renderer.loadImage(item.src, item.format);
    assert.equal(renderer.fetches.length, beforeAcquire, `acquisition p/RMI[${id}] consumer must hit cache with no fetch`);
  }
});

test('S07-01: packs 2-6 stay inert (no p/RMI preload, same barrier is inert)', async () => {
  for (const pack of [2, 3, 4, 5, 6]) {
    const renderer = makeRenderer({ presentation: {} });
    const context = vm.createContext({
      GAME_PACK: { id: pack },
      manifest,
      singleImage,
      groupChildren,
      renderer,
      gate: { isCurrent: () => true },
      splashLive: () => true,
    });
    loadAppFunctions(['preflightStartupCommon', 'preflightStartupRmiIcons'], context);
    const value = await context.preflightStartupCommon('boot');
    assert.equal(value, null, `pack ${pack} startup common must be inert`);
    const started = context.preflightStartupRmiIcons();
    assert.equal(started, null, `pack ${pack} deferred p/RMI batch must be inert`);
    assert.equal(renderer.cache.size, 0, `pack ${pack} must not populate cache`);
    assert.equal(renderer.fetches.length, 0, `pack ${pack} must not fetch`);
  }
  // Missing renderer / manifest guards: inert null, never a throw (the boot
  // call site runs inside the title .then whose catch would raise the frame
  // error over the title).
  const noRenderer = vm.createContext({ GAME_PACK: { id: 1 }, manifest, groupChildren });
  loadAppFunctions(['preflightStartupRmiIcons'], noRenderer);
  assert.equal(noRenderer.preflightStartupRmiIcons(), null, 'missing renderer must be inert (null), not throw');
  const badRenderer = vm.createContext({ GAME_PACK: { id: 1 }, manifest, groupChildren, renderer: {} });
  loadAppFunctions(['preflightStartupRmiIcons'], badRenderer);
  assert.equal(badRenderer.preflightStartupRmiIcons(), null, 'renderer without loadImage must be inert');
  const noManifest = vm.createContext({ GAME_PACK: { id: 1 }, manifest: {}, groupChildren, renderer: makeRenderer({ presentation: {} }) });
  loadAppFunctions(['preflightStartupRmiIcons'], noManifest);
  assert.equal(noManifest.preflightStartupRmiIcons(), null, 'manifest without recordByName must be inert');
});

test('S07-01 round 2: a rejected p/RMI fetch leaves preflightStartupCommon resolved and raises no boot error', async () => {
  // Production path: real host preflight with every p/RMI loadImage rejecting
  // (a failed icon / the pack-1 load timeout). At the base this same renderer
  // rejects preflightStartupCommon (66 p/RMI loads in its Promise.all), and
  // boot's .catch -> reportError puts the frame error over the title. After
  // the fix common never awaits p/RMI, so it resolves and boot stays silent.
  const renderer = makeRejectingRenderer({ rejectRmi: true });
  const context = vm.createContext({
    GAME_PACK: { id: 1 },
    manifest,
    singleImage,
    groupChildren,
    renderer,
    gate: { isCurrent: () => true },
    splashLive: () => true,
  });
  loadAppFunctions(['preflightStartupCommon'], context);
  const pre = context.preflightStartupCommon('boot');
  let reported = null;
  try {
    await pre;
  } catch (error) {
    if (context.gate.isCurrent('boot')) reported = error;
  }
  assert.equal(reported, null, 'boot must raise no frame error for a rejected p/RMI fetch');
  assert.equal(await pre, true, 'preflightStartupCommon must resolve true when only p/RMI rejects');
  // Touch + p/RMGC still load through common.
  const touchRec = singleImage(manifest, 'c/RPT_Touch');
  assert.ok(renderer.cache.has(touchRec.src), 'touch strip must be in cache after common');
  const rmiSrcs = new Set(groupChildren(manifest, 'p/RMI').map((i) => i.src));
  assert.ok(renderer.fetches.every((f) => !rmiSrcs.has(f.url)), 'common must issue no p/RMI request');
  // The deferred batch itself swallows every rejection: it starts, attempts
  // every p/RMI child, and never throws (unhandled rejections would fail
  // this test run).
  loadAppFunctions(['preflightStartupRmiIcons'], context);
  const started = context.preflightStartupRmiIcons();
  assert.equal(started, true, 'deferred p/RMI batch must start even when every icon fetch rejects');
  const rmiAttempts = renderer.fetches.filter((f) => rmiSrcs.has(f.url));
  assert.equal(rmiAttempts.length, 71, 'every p/RMI child is attempted with the consumer key even when all fail');
  await new Promise((resolve) => setTimeout(resolve, 30));
});

test('S07-01 round 2: boot wires the p/RMI batch after the title art preflight, not inside common', () => {
  const source = fs.readFileSync(new URL('../src/app.js', __TESTS_URL), 'utf8');
  // Common must not reference the p/RMI bank literal at all: no fetch for it
  // can start before the title art resolves through that path.
  const defs = [
    'async function preflightStartupCommon',
    'function preflightStartupRmiIcons',
  ];
  const idx = defs.map((d) => source.indexOf(d));
  assert.ok(idx.every((i) => i >= 0), 'both boot preflights must be defined');
  // Slice only common's own text (the deferred batch's doc comment cites the
  // 'p/RMI' literal and sits between the two definitions).
  const commonEnd = source.indexOf('/** S07-01:', idx[0]);
  assert.ok(commonEnd > idx[0], 'deferred batch doc comment must follow common');
  const commonBody = source.slice(idx[0], commonEnd);
  assert.ok(!commonBody.includes("'p/RMI'"), 'preflightStartupCommon must not load p/RMI');
  // Boot chains the batch off the title preflight resolution (the production
  // path that guarantees the 66 fetches start only after the title art).
  const titleThen = source.indexOf('preflightStartupTitleArt(token).then(');
  assert.ok(titleThen >= 0, 'boot must chain the title art preflight');
  const titleCatch = source.indexOf('}).catch(', titleThen);
  assert.ok(titleCatch > titleThen, 'title chain must have a catch');
  const chained = source.slice(titleThen, titleCatch);
  assert.ok(chained.includes('preflightStartupRmiIcons()'), 'p/RMI batch must start inside the title .then');
  // The batch's only call site is that chain (definition + one call).
  const calls = source.split('preflightStartupRmiIcons()').length - 1;
  assert.equal(calls, 2, 'preflightStartupRmiIcons must be defined once and called once (in the title .then)');
});

test('S07-01: APK pins loadCommon at boot with p/RMI via MI_LoadImageAll (0x5bf24/0x5bfe8/0x52400/0x6e8b8)', (t) => {
  const apkPath = path.join(ROOT, 'roomofprey1_64bit_v6.apk');
  if (!fs.existsSync(apkPath)) {
    t.skip('roomofprey1_64bit_v6.apk absent');
    return;
  }
  const apkBytes = fs.readFileSync(apkPath);
  let eocd = apkBytes.length - 22;
  while (eocd >= 0 && apkBytes.readUInt32LE(eocd) !== 0x06054b50) eocd -= 1;
  assert.ok(eocd >= 0, 'ZIP EOCD header must exist');
  const total = apkBytes.readUInt16LE(eocd + 10);
  let pos = apkBytes.readUInt32LE(eocd + 16);
  let elf = null;
  for (let i = 0; i < total; i += 1) {
    assert.equal(apkBytes.readUInt32LE(pos), 0x02014b50);
    const compSize = apkBytes.readUInt32LE(pos + 20);
    const nameLen = apkBytes.readUInt16LE(pos + 28);
    const extraLen = apkBytes.readUInt16LE(pos + 30);
    const commentLen = apkBytes.readUInt16LE(pos + 32);
    const localOff = apkBytes.readUInt32LE(pos + 42);
    const name = apkBytes.subarray(pos + 46, pos + 46 + nameLen).toString('utf8');
    if (name === 'assets/guest/libroomofprey1.arm32') {
      const localNameLen = apkBytes.readUInt16LE(localOff + 26);
      const localExtraLen = apkBytes.readUInt16LE(localOff + 28);
      const start = localOff + 30 + localNameLen + localExtraLen;
      elf = apkBytes.subarray(start, start + compSize);
      break;
    }
    pos += 46 + nameLen + extraLen + commentLen;
  }
  assert.ok(elf, 'guest ELF must exist');
  const blTo = (at) => {
    const w = elf.readUInt32LE(at);
    assert.equal(w >>> 24, 0xeb, `bl at ${at.toString(16)}`);
    return at + 8 + ((w << 8) >> 8) * 4;
  };
  // LoadFrame_Process 0x4d6d4 state 2 at 0x4d808 calls loadCommon 0x5bf24.
  assert.equal(blTo(0x4d808), 0x5bf24, 'loader state 2 must call loadCommon');
  // loadCommon 0x5bf24 at 0x5bfe8 calls MI_LoadImageAll 0x52400 for p/RMI
  // (and at 0x5bffc for p/RMKW).
  assert.equal(blTo(0x5bfe8), 0x52400, 'loadCommon must call MI_LoadImageAll for p/RMI');
  assert.equal(blTo(0x5bffc), 0x52400, 'loadCommon must call MI_LoadImageAll for p/RMKW');
  const readStr = (at) => {
    let e = at;
    while (e < at + 32 && elf[e] !== 0) e += 1;
    return elf.subarray(at, e).toString('latin1');
  };
  assert.equal(readStr(0x6e8b8), 'p/RMI');
  assert.equal(readStr(0x6e8c0), 'p/RMKW');
  assert.equal(readStr(0x6e8b0), 'p/RMGC');
  assert.equal(groupChildren(manifest, 'p/RMI').length, 71, 'shipped manifest has 71 p/RMI children');
});
});

// --- tests/rop1-s07-02-title-bgm-handoff.test.js ---
await __suiteDescribe("rop1-s07-02-title-bgm-handoff", async () => {
// S07-02: the splash -> title handoff must not wait for the title music file.
// Native: HandsOnFrame_Render 0x490cc (cmp r3,#0x32 at 0x4918c, bgt -> tail
// HandsOnFrame_Finalize 0x49098 at 0x491a4); TitleFrame_SetElementFunc
// 0x5dd44 (mov r0,#8 at 0x5dd90, bl SM_loadBgSoundClip 0x5c9d0 at 0x5dd94 ->
// LoadBGMSound 0x5c8f4 registering the local VFS clip snd/_S_BG_08.ogg);
// timerCB 0x56874 (bl CheckPlayBGM 0x5cabc at 0x568c8, bl
// MyTimer_setTimerAfterPaint 0x56778 at 0x568d0) renders TitleFrame on the
// next tick after the last splash frame, with no fetch wait. The port's
// handoff ensureTrack('bgm:8') used to hold the first title frame until the
// 801 KB .ogg had been fetched and play()-prepared: now the clip starts
// buffering during the splash (fire-and-forget preloadBgm) and the banner
// paints at the native cadence even when it is still fetching; the music
// starts when its in-flight preparation settles. Warm-cache behaviour is
// unchanged and blocked autoplay keeps its current handling.

const ROOT = path.resolve(__TESTS_DIR, '..');
const manifest = loadManifest(JSON.parse(
  fs.readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'),
), { base: '/' });
const source = fs.readFileSync(new URL('../src/app.js', __TESTS_URL), 'utf8');

// --- Part A: the banner paints at the native cadence while bgm:8 prepares ---
const world = extractHostFunctions(source, [
  'queueNativeFrameLoad', 'nativeFrameLoadBarrier', 'clearNativeFrameLoad',
  'awaitNativeFrameLoad', 'dropStaleNativeFrameLoad',
  'nativeTitleDismissOwnsInput', 'reserveNativeTitleDismiss', 'processNativeTitleDismiss',
  'nativeTitleContinueOwnsInput', 'reserveNativeTitleContinue', 'processNativeTitleContinue',
  'dispatchTitleKey', 'dispatchTitleTouch', 'handleTitleIntent', 'requestTitlePaint',
  'paintTitleMenuOverlay', 'desiredTrackKey', 'titleTrackKeyForView',
  'syncTitleDestinationMusic', 'frameLoop', 'nextTickAnchor',
]).source;
const settle = async (n = 30) => { for (let i = 0; i < n; i++) await Promise.resolve(); };

function titleFixture(view) {
  const now = { value: 200000 };
  const log = [], errors = [];
  const titleOwner = Object.freeze({ title: true });
  const c = vm.createContext({
    GAME_PACK: { id: 1 }, screen: 'title', request: 9, nativeTitleFrameLoadOwner: titleOwner,
    session: null, lastSnap: null, halt: false, paused: false,
    paintOwner: { busy: () => false }, applicationMenuOpen: false,
    titleMenu: { state: { view, anim: 0 }, paintIdentity: () => ({}), isCurrentPlan: () => true,
      commitPaint: () => null, consumePaintIntent: () => null, endConfirmRender: () => [] },
    pendingNativeTitleDismiss: null, pendingNativeTitleContinue: null,
    gameFrame: 10, titleFrame: 20, titleMount: null, TITLE_FRAME_COUNT: 41,
    TITLE_CADENCE_MS: 50, lastTick: 200000, lastPlaytimeTick: 200000, appHidden: false,
    rankingOverlay: null, exitOverlay: null, secondary: null,
    titlePaintBusy: false, titlePaintWanted: false, lastPanelSig: null,
    playingBgmKey: 'bgm:8', bgmPlayOk: false,
    gate: { isCurrent: (t) => t === 9 },
    gameTouchClock: () => now.value,
    renderer: { generation: 0, invalidate() { this.generation += 1; }, present() {}, font: { drawGlyph() {} } },
    audioOwner: { stopBgm() {}, snapshot: () => ({ bgmKey: 'bgm:8', ok: false, pending: true }) },
    ensureTrack: () => {}, syncChrome() {}, refreshTitleMount() {},
    requestAnimationFrame() {}, notify() {}, reportError: (e) => errors.push(e),
    buildTitleMenuPlan: (state) => ({ owner: state.owner, revision: state.revision, view: state.view, anim: state.anim, ops: [] }),
    resolveTitleArt: () => ({}),
    prepareAndPaintMenu: async () => { log.push(['main-paint', now.value]); return 'painted'; },
    drawTitle: async () => { log.push(['title-paint', now.value]); return 'painted'; },
  });
  installHostInputState(c);
  vm.runInContext(world, c);
  c.nativeFrameLoad = null;
  return { c, log, errors, titleOwner, tick: (v) => { now.value = v; c.frameLoop(v); } };
}

test('S07-02: first title frame paints while the handoff bgm:8 preparation is still fetching', async () => {
  const f = titleFixture('title');
  let releaseBgm;
  const bgmGate = new Promise((resolve) => { releaseBgm = resolve; });
  const task = f.c.queueNativeFrameLoad(f.titleOwner, 9, bgmGate, { media: true });
  assert.ok(task, 'handoff bgm:8 preparation must be queued on the title barrier');
  f.tick(200060);
  await settle();
  assert.equal(f.log.filter((x) => x[0] === 'title-paint').length, 1,
    'banner must paint at the due tick without waiting for the bgm fetch');
  releaseBgm('ok');
  await settle();
  assert.equal(f.log.filter((x) => x[0] === 'title-paint').length, 1, 'settled preparation paints no extra frame');
  assert.deepEqual(f.errors, []);
});

function titleBusyFixture(view) {
  const now = { value: 200000 };
  const log = [], errors = [];
  const titleOwner = Object.freeze({ title: true });
  const frame = createBusyFrame({ ready: () => true });
  const c = vm.createContext({
    GAME_PACK: { id: 1 }, screen: 'title', request: 9, nativeTitleFrameLoadOwner: titleOwner,
    session: null, lastSnap: null, halt: false, paused: false,
    paintOwner: { busy: () => false }, applicationMenuOpen: false,
    titleMenu: { state: { view, anim: 0 }, paintIdentity: () => ({}), isCurrentPlan: () => true,
      commitPaint: () => null, consumePaintIntent: () => null, endConfirmRender: () => [] },
    pendingNativeTitleDismiss: null, pendingNativeTitleContinue: null,
    gameFrame: 10, titleFrame: 20, titleMount: null, TITLE_FRAME_COUNT: 41,
    TITLE_CADENCE_MS: 50, lastTick: 200000, lastPlaytimeTick: 200000, appHidden: false, flashlightPhase: 0,
    rankingOverlay: null, exitOverlay: null, secondary: null,
    titlePaintBusy: false, titlePaintWanted: false, lastPanelSig: null,
    playingBgmKey: 'bgm:8', bgmPlayOk: false,
    gate: { isCurrent: (t) => t === 9 },
    gameTouchClock: () => now.value,
    renderer: { generation: 0, invalidate() { this.generation += 1; }, present() {}, font: { drawGlyph() {} } },
    audioOwner: { stopBgm() {}, snapshot: () => ({ bgmKey: 'bgm:8', ok: false, pending: true }) },
    ensureTrack: () => {}, syncChrome() {}, refreshTitleMount() {},
    requestAnimationFrame() {}, notify() {}, reportError: (e) => errors.push(e),
    buildTitleMenuPlan: (state) => ({ owner: state.owner, revision: state.revision, view: state.view, anim: state.anim, ops: [] }),
    resolveTitleArt: () => ({}),
    prepareAndPaintMenu: async () => { log.push(['main-paint', now.value]); return 'painted'; },
    drawTitle: async () => { log.push(['title-paint', now.value]); return 'painted'; },
    pack1FrameDelivery: frame,
  });
  installHostInputState(c);
  vm.runInContext(world, c);
  c.nativeFrameLoad = null;
  c.frameLoop.nativeTimer = { period: 50, deadline: null, busy: false, epoch: 0 };
  return { c, log, errors, titleOwner, frame, tick: (v) => { now.value = v; c.frameLoop(v); } };
}

test('S07-02: splash counter-51 handoff paints the title banner at the native cadence with bgm:8 still pending (busy frame)', async () => {
  // HandsOnFrame_Render 0x490cc (counter > 50) -> HandsOnFrame_Finalize
  // 0x49098 -> TitleFrame_SetElementFunc 0x5dd44 loads clip 8 locally and
  // timerCB 0x56874 renders TitleFrame_Render 0x5de7c 50 ms later with no
  // network wait. The port buffers snd/_S_BG_08.ogg during the splash but
  // the handoff's ensureTrack('bgm:8') on the counter-51 frameLoop tick
  // queues its prepare onto nativeFrameLoad; the banner must not wait for
  // it. On the busy frame (nativeTimer started) the afterPaint barrier must
  // be skipped for view 'title' and the barrier preserved for later views.
  const f = titleBusyFixture('title');
  let releaseBgm;
  const bgmGate = new Promise((resolve) => { releaseBgm = resolve; });
  f.c.queueNativeFrameLoad(f.titleOwner, 9, bgmGate, { media: true });
  f.tick(200060);
  await settle();
  assert.equal(f.log.filter((x) => x[0] === 'title-paint').length, 1,
    'banner must paint on the due 50 ms tick without waiting for bgm:8');
  assert.equal(f.frame.busy, false, 'busyFrame must be released without waiting');
  assert.equal(f.c.frameLoop.nativeTimer.busy, false, 'timer.busy must be released at the cadence');
  // The preserved barrier still settles and would be awaited by a later main view.
  releaseBgm('ok');
  await settle();
  assert.equal(f.log.filter((x) => x[0] === 'title-paint').length, 1, 'settled preparation paints no extra frame');
  assert.deepEqual(f.errors, []);
});

test('S07-02: main view on a busy frame still waits for the in-flight bgm:8', async () => {
  const f = titleBusyFixture('main');
  let releaseBgm;
  const bgmGate = new Promise((resolve) => { releaseBgm = resolve; });
  f.c.queueNativeFrameLoad(f.titleOwner, 9, bgmGate, { media: true });
  f.tick(200060);
  await settle();
  assert.equal(f.log.some((x) => x[0] === 'main-paint'), false, 'main paint must wait for the bgm preparation');
  assert.equal(f.frame.busy, true, 'busyFrame stays held while main waits');
  releaseBgm('ok');
  await settle();
  assert.equal(f.log.filter((x) => x[0] === 'main-paint').length, 1, 'main paint proceeds once settled');
  assert.equal(f.frame.busy, false, 'busyFrame released after main settles');
  assert.deepEqual(f.errors, []);
});

test('S07-02: main and later title views still wait for the barrier', async () => {
  const f = titleFixture('main');
  let releaseBgm;
  const bgmGate = new Promise((resolve) => { releaseBgm = resolve; });
  f.c.queueNativeFrameLoad(f.titleOwner, 9, bgmGate, { media: true });
  f.tick(200060);
  await settle();
  assert.equal(f.log.some((x) => x[0] === 'main-paint'), false, 'main paint must wait for the bgm preparation');
  releaseBgm('ok');
  await settle();
  assert.equal(f.log.filter((x) => x[0] === 'main-paint').length, 1, 'main paint proceeds once settled');
  assert.deepEqual(f.errors, []);
});

// --- Part B: the 801 KB clip buffers during the splash and is reused ---
// Extracted lazily so this file still loads (and Part A still fails by
// assertion) against a tree without the prefetch seam.
let audioDefs = null;
function loadAudioDefs() {
  if (!audioDefs) audioDefs = extractHostFunctions(source, [
    'createAudioGuard', 'isAutoplayBlockError', 'releaseAudioElement', 'mediaErrorOf',
    'installFirstGestureHooks', 'createAudioOwner', 'preloadNativeTitleBgm',
  ]).source;
  return audioDefs;
}

function audioFixture({ pack = 1, failPlayer = false } = {}) {
  const players = [], plays = [];
  function Audio(src) {
    if (failPlayer) throw new Error('player unavailable');
    const el = {
      src, readyState: 4, currentTime: 0, volume: 1, loop: false, paused: true, loads: 0,
      onended: null, onerror: null, oncanplaythrough: null,
      play() { plays.push(el); return Promise.resolve(); },
      pause() { el.paused = true; },
      load() { el.loads += 1; },
    };
    players.push(el);
    return el;
  }
  const c = vm.createContext({
    GAME_PACK: { id: pack }, manifest, bgmAudio, Audio,
    notify() {}, noticeSeq: 0, muted: false, sfxEnabled: true,
  });
  vm.runInContext(loadAudioDefs(), c);
  const owner = vm.runInContext('createAudioOwner({ createPlayer: (src) => new Audio(src), notify: () => {}, noticeSeqOf: () => 0 })', c);
  c.audioOwner = owner;
  return { c, owner, players, plays };
}

test('S07-02: the title music buffers during the splash and the handoff reuses it', async () => {
  const { c, owner, players, plays } = audioFixture();
  const entry = bgmAudio(manifest, 8, null);
  assert.ok(entry?.src, 'manifest must carry the title music entry');
  assert.equal(manifest.audioByName.has('snd/_S_BG_08.ogg'), true, 'title music entry must be snd/_S_BG_08.ogg');
  c.preloadNativeTitleBgm();
  assert.equal(players.length, 1, 'exactly one loader element must buffer the title music');
  assert.equal(players[0].src, entry.src);
  assert.equal(players[0].preload, 'auto');
  assert.equal(players[0].loads, 1, 'loader element must start loading without playing');
  assert.equal(plays.length, 0, 'prefetch must never play');
  assert.equal(owner.preloadBgm('bgm:8', entry.src), true, 'duplicate preload coalesces');
  assert.equal(players.length, 1, 'duplicate preload creates no second element');
  // Handoff (production startBgm path via ensureTrack) reuses the element.
  const started = owner.startBgm('bgm:8', entry.src);
  assert.equal(started, 'pending', 'handoff starts the title clip from the buffered element');
  assert.equal(players.length, 1, 'handoff must not create a new player for the buffered clip');
  assert.equal(plays[0], players[0], 'handoff plays the buffered element');
  await settle(10);
  assert.equal(owner.snapshot().ok, true, 'buffered clip settles playing');
});

test('S07-02: packs 2-6 stay inert and failures never raise a boot error', () => {
  for (const pack of [2, 3, 4, 5, 6]) {
    const { c, players } = audioFixture({ pack });
    c.preloadNativeTitleBgm();
    assert.equal(players.length, 0, `pack ${pack} must not buffer title music`);
  }
  const noEntry = audioFixture();
  noEntry.c.manifest = { audioByName: new Map() };
  noEntry.c.preloadNativeTitleBgm();
  assert.equal(noEntry.players.length, 0, 'missing bgm:8 entry buffers nothing');
  const failing = audioFixture({ failPlayer: true });
  failing.c.preloadNativeTitleBgm();
  assert.equal(failing.players.length, 0, 'a throwing player still buffers nothing');
  // The boot call site is best-effort (try/catch around the prefetch).
  assert.ok(source.includes('try { preloadNativeTitleBgm(); } catch'), 'boot prefetch must be best-effort');
});

test('S07-02: boot wires the bgm:8 prefetch after applyOptionsLive, guarded on bgmEnabled', () => {
  assert.ok(source.indexOf('function preloadNativeTitleBgm') >= 0, 'title bgm prefetch must be defined');
  const calls = source.split('preloadNativeTitleBgm()').length - 1;
  assert.equal(calls, 2, 'preloadNativeTitleBgm must be defined once and called once (in boot)');
  const applyIdx = source.indexOf('applyOptionsLive(profile?.options)');
  assert.ok(applyIdx >= 0, 'boot must apply stored options');
  const preloadIdx = source.indexOf('preloadNativeTitleBgm();', applyIdx);
  assert.ok(preloadIdx > applyIdx, 'title bgm prefetch must run after applyOptionsLive');
  // LoadBGMSound early-out when _bBgmSound == 0: stored BGM OFF must not start the download.
  const fnIdx = source.indexOf('function preloadNativeTitleBgm');
  const fnBody = source.slice(fnIdx, fnIdx + 800);
  assert.ok(fnBody.includes('bgmEnabled') && fnBody.includes('!== true'), 'preload must bail when bgmEnabled is off');
  const guardSlice = source.slice(preloadIdx - 300, preloadIdx + 100);
  assert.ok(guardSlice.includes('bgmEnabled'), 'boot call site must guard on bgmEnabled');
});

test('S07-02: APK pins the handoff rule (0x490cc/0x49098/0x5dd44/0x5dd90/0x5c9d0/0x56874/0x5cabc/0x56778)', (t) => {
  const apkPath = path.join(ROOT, 'roomofprey1_64bit_v6.apk');
  if (!fs.existsSync(apkPath)) { t.skip('roomofprey1_64bit_v6.apk absent'); return; }
  const apkBytes = fs.readFileSync(apkPath);
  let eocd = apkBytes.length - 22;
  while (eocd >= 0 && apkBytes.readUInt32LE(eocd) !== 0x06054b50) eocd -= 1;
  assert.ok(eocd >= 0, 'ZIP EOCD header must exist');
  let elf = null;
  const total = apkBytes.readUInt16LE(eocd + 10);
  let pos = apkBytes.readUInt32LE(eocd + 16);
  for (let i = 0; i < total; i += 1) {
    assert.equal(apkBytes.readUInt32LE(pos), 0x02014b50);
    const compSize = apkBytes.readUInt32LE(pos + 20);
    const nameLen = apkBytes.readUInt16LE(pos + 28);
    const extraLen = apkBytes.readUInt16LE(pos + 30);
    const commentLen = apkBytes.readUInt16LE(pos + 32);
    const localOff = apkBytes.readUInt32LE(pos + 42);
    const name = apkBytes.subarray(pos + 46, pos + 46 + nameLen).toString('utf8');
    if (name === 'assets/guest/libroomofprey1.arm32') {
      const localNameLen = apkBytes.readUInt16LE(localOff + 26);
      const localExtraLen = apkBytes.readUInt16LE(localOff + 28);
      const start = localOff + 30 + localNameLen + localExtraLen;
      elf = apkBytes.subarray(start, start + compSize);
      break;
    }
    pos += 46 + nameLen + extraLen + commentLen;
  }
  assert.ok(elf, 'guest ELF must exist');
  const word = (at) => elf.readUInt32LE(at);
  const bTo = (at, opcode = 0xeb) => {
    const w = word(at);
    assert.equal(w >>> 24, opcode, `branch at ${at.toString(16)}`);
    return at + 8 + ((w << 8) >> 8) * 4;
  };
  // HandsOnFrame_Render 0x490cc: cmp r3,#0x32 (50) then bgt -> Finalize.
  assert.equal(word(0x4918c), 0xe3530032, 'HandsOnFrame_Render cmp counter,#50');
  assert.equal(bTo(0x491a4, 0xea), 0x49098, 'counter>50 must tail-call HandsOnFrame_Finalize');
  // TitleFrame_SetElementFunc 0x5dd44: mov r0,#8, bl SM_loadBgSoundClip.
  assert.equal(word(0x5dd90), 0xe3a00008, 'TitleFrame_SetElementFunc mov r0,#8');
  assert.equal(bTo(0x5dd94), 0x5c9d0, 'clip 8 must load via SM_loadBgSoundClip');
  // timerCB 0x56874: CheckPlayBGM then MyTimer_setTimerAfterPaint (next tick).
  assert.equal(bTo(0x568c8), 0x5cabc, 'timerCB must run CheckPlayBGM');
  assert.equal(bTo(0x568d0), 0x56778, 'timerCB must rearm via MyTimer_setTimerAfterPaint');
});
});

// --- tests/rop1-s07-v01-title-dismiss-hold.test.js ---
await __suiteDescribe("rop1-s07-v01-title-dismiss-hold", async () => {
// S07-V01: dismissing the title keeps the loader4 input ownership until the
// first main-menu frame is presented.
// Native: TitleFrame_KeyPressed 0x5e1e8 (bgt past 9 at 0x5e1fc, stop sound
// 0x5e208, mov r0,#4 + bl LoadFrame_setLoadWhat 0x4d548 at 0x5e224..0x5e228,
// tail TitleFrame_Finalize 0x5e230); LoadFrame_setLoadWhat 0x4d548 tail-calls
// LoadFrame_SetElementFunc 0x4d4ec installing MainFrame_NullKey/NullPoint;
// LoadFrame_Process 0x4d6d4 case 4 at 0x4d768 calls MenuFrame_Initialize
// 0x521fc (SS_LoadSprite 0x5dacc at 0x52234 decoding s/RMM synchronously
// from the local VFS) and NewGameSub_LoadInit, then LoadFrame_Finalize;
// MenuFrame_Render 0x5208c runs in the same timerCB right after, so no input
// processed before that callback can reach MenuFrame_KeyPressed 0x51fdc
// before the first main-menu frame is flushed. Native input and the timer
// callback share midas_mutex (Java_co_kr_eamobile_CletEntry_nativeLoop
// 0x6533c pthread_mutex_lock 0x65354, Java_co_kr_eamobile_CletEntry_
// nativeKeyHandleEvent 0x653d4 pthread_mutex_lock 0x653f8), so input that
// arrives while the loader4 callback runs waits and then reaches
// MenuFrame_KeyPressed/point after frame 0. The port resolves the 31
// s/RMM PNGs (31 children in the shipped manifest) only on the first
// Title -> Main transition (preflightStartupTitleArt passes
// includeMainSprite: false), so it must hold the dismiss ownership until
// that paint settles and preload the bank fire-and-forget at boot with the
// same cache keys resolveTitleArt uses. The port's busy loader4 frame is
// that callback; its queued input is the mutex-blocked input, released
// before pack1FrameDelivery.finish drains it.

const ROOT = path.resolve(__TESTS_DIR, '..');
const manifest = loadManifest(JSON.parse(
  fs.readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'),
), { base: '/' });
const source = fs.readFileSync(new URL('../src/app.js', __TESTS_URL), 'utf8');

const world = extractHostFunctions(source, [
  'nativeTitleDismissOwnsInput', 'reserveNativeTitleDismiss', 'processNativeTitleDismiss',
  'nativeTitleContinueOwnsInput', 'reserveNativeTitleContinue', 'processNativeTitleContinue',
  'dispatchTitleKey', 'dispatchTitleTouch', 'handleTitleIntent', 'requestTitlePaint',
  'paintTitleMenuOverlay', 'desiredTrackKey', 'titleTrackKeyForView',
  'syncTitleDestinationMusic', 'frameLoop', 'nextTickAnchor',
]).source;
const settle = async () => { for (let i = 0; i < 40; i++) await Promise.resolve(); };

function fixture() {
  let now = 103410, live = true;
  const log = [], errors = [];
  const menu = createNativeTitleMenu({ createdAt: 102805, now: () => now, hasCheckpoint: false, endings: [], deferTitleDismiss: true,
    getProcessFrame: () => c.gameFrame });
  const c = vm.createContext({ GAME_PACK: { id: 1 }, screen: 'title', request: 7, titleMenu: menu,
    pendingNativeTitleDismiss: null, pendingNativeTitleContinue: null,
    gameFrame: 11, titleFrame: 11, titleMount: null, TITLE_FRAME_COUNT: 41, TITLE_CADENCE_MS: 50,
    lastTick: 103410, lastPlaytimeTick: 103410, appHidden: false,
    rankingOverlay: null, exitOverlay: null, secondary: null, titlePaintBusy: false, titlePaintWanted: false,
    lastPanelSig: null, playingBgmKey: 'bgm:8', bgmPlayOk: true,
    gate: { isCurrent: (token) => live && token === c.request }, gameTouchClock: () => now,
    renderer: { generation: 0, invalidate() { this.generation += 1; }, font: { drawGlyph() {} },
      present() {} },
    audioOwner: { stopBgm() {}, snapshot: () => ({ bgmKey: 'bgm:8', ok: true }) },
    ensureTrack: () => {}, syncChrome() {}, refreshTitleMount() {},
    requestAnimationFrame() {}, notify() {}, reportError: (error) => errors.push(error),
    buildTitleMenuPlan: (state) => ({ owner: state.owner, revision: state.revision, view: state.view, anim: state.anim, ops: [] }),
    resolveTitleArt: () => ({}),
    drawTitle: async () => { log.push(['title-paint', now]); },
  });
  installHostInputState(c);
  vm.runInContext(world, c);
  let release = null;
  const gate = new Promise((resolve) => { release = resolve; });
  c.prepareAndPaintMenu = async () => { await gate; log.push(['paint', now, c.titleMenu.state.view]); return 'painted'; };
  return {
    c, menu, log, errors,
    release: () => release(),
    async frame(value) { now = value; c.frameLoop(value); await settle(); assert.deepEqual(errors, []); },
  };
}

test('S07-V01: input after title dismissal is dropped until the first main-menu frame is presented', async () => {
  const f = fixture();
  f.c.dispatchTitleKey('ok');
  await settle();
  assert.equal(f.c.nativeTitleDismissOwnsInput(), true, 'loader4 owns input until Process');
  assert.equal(f.menu.state.view, 'title');
  await f.frame(103465);
  assert.equal(f.menu.state.view, 'main', 'Loader4 Process installed MenuFrame');
  assert.equal(f.menu.state.mainSelected, 0);
  assert.equal(f.c.titlePaintBusy, true, 'main paint is still resolving s/RMM');
  assert.equal(f.log.some((x) => x[0] === 'paint'), false, 'no main frame presented yet');
  // The native NullKey/NullPoint window: second key, arrow and tap are dropped.
  assert.equal(f.c.nativeTitleDismissOwnsInput(), true, 'dismiss ownership held until first present');
  f.c.dispatchTitleKey('down');
  f.c.dispatchTitleTouch(120, 115);
  f.c.dispatchTitleKey('ok');
  f.c.dispatchTitleKey('down');
  f.c.dispatchTitleKey('ok');
  await settle();
  assert.equal(f.menu.state.view, 'main', 'dropped input must not start a game or open Options');
  assert.equal(f.menu.state.mainSelected, 0, 'dropped input must not move the main selection');
  assert.equal(f.log.some((x) => x[0] === 'paint'), false, 'still no main frame presented');
  // First main-menu frame presented: ownership releases and input works.
  f.release();
  await settle();
  assert.deepEqual(f.log.filter((x) => x[0] === 'paint').map((x) => x.slice(1)), [[103465, 'main']]);
  assert.equal(f.c.nativeTitleDismissOwnsInput(), false);
  assert.equal(f.c.pendingNativeTitleDismiss, null);
  f.c.dispatchTitleKey('down');
  assert.equal(f.menu.state.mainSelected, 1, 'post-present input moves the main selection');
  assert.equal(f.menu.state.view, 'main');
});

function fixtureBusy(kind = 'enter') {
  let now = 103410, live = true;
  const log = [], errors = [];
  const menu = createNativeTitleMenu({ createdAt: 102805, now: () => now, hasCheckpoint: false, endings: [], deferTitleDismiss: true,
    getProcessFrame: () => c.gameFrame });
  const frame = createBusyFrame({ ready: () => true });
  const c = vm.createContext({ GAME_PACK: { id: 1 }, screen: 'title', request: 7, titleMenu: menu,
    pendingNativeTitleDismiss: null, pendingNativeTitleContinue: null,
    gameFrame: 11, titleFrame: 11, titleMount: null, TITLE_FRAME_COUNT: 41, TITLE_CADENCE_MS: 50,
    lastTick: 103410, lastPlaytimeTick: 103410, appHidden: false,
    rankingOverlay: null, exitOverlay: null, secondary: null, titlePaintBusy: false, titlePaintWanted: false,
    lastPanelSig: null, playingBgmKey: 'bgm:8', bgmPlayOk: true,
    gate: { isCurrent: (token) => live && token === c.request }, gameTouchClock: () => now,
    renderer: { generation: 0, invalidate() { this.generation += 1; }, font: { drawGlyph() {} },
      present() {} },
    audioOwner: { stopBgm() {}, snapshot: () => ({ bgmKey: 'bgm:8', ok: true }) },
    ensureTrack: () => {}, syncChrome() {}, refreshTitleMount() {},
    // OpenOptions (MenuFrame_select row 1 -> OptionMenu_init 0x51f98) is
    // host-owned (openSecondary in src/app.js); the seam records it so the
    // ArrowDown+Enter drain proves Options opened without the full menu stack.
    openSecondary: (kind) => { c.secondary = { kind }; log.push(['open-secondary', kind]); return true; },
    requestAnimationFrame() {}, notify() {}, reportError: (error) => errors.push(error),
    buildTitleMenuPlan: (state) => ({ owner: state.owner, revision: state.revision, view: state.view, anim: state.anim, ops: [] }),
    resolveTitleArt: () => ({}),
    drawTitle: async () => { log.push(['title-paint', now]); return 'painted'; },
    pack1FrameDelivery: frame,
    pack1Gesture: null,
  });
  installHostInputState(c);
  vm.runInContext(world, c);
  // Wire the production busy frame: frameLoop.nativeTimer makes started true,
  // and pack1FrameDelivery is the delivery the frame drains in finish().
  c.frameLoop.nativeTimer = { period: 50, deadline: null, busy: false, epoch: 0 };
  let release = null;
  const gate = new Promise((resolve) => { release = resolve; });
  c.prepareAndPaintMenu = async () => { await gate; log.push(['paint', now, c.titleMenu.state.view]); return 'painted'; };
  // installBusyFrameInput is the production queuing seam for browser inputs
  // during a busy frame; here we queue via the frame directly to emulate it.
  // The real browser path queues via installBusyFrameInput's capture listener
  // (src/ui/busy-frame.js:253,369) while paintTitleMenuOverlay awaits s/RMM.
  const queueInput = (run) => {
    frame.input('key', run);
  };
  return {
    c, menu, log, errors, frame, queueInput,
    release: () => release(),
    async frameLoop(value) { now = value; c.frameLoop(value); await settle(); assert.deepEqual(errors, []); },
  };
}

for (const kind of ['enter', 'arrow-enter', 'tap']) {
  test(`S07-V01: queued ${kind} during delayed s/RMM reaches MenuFrame after frame 0 (busy frame drain)`, async () => {
    const f = fixtureBusy(kind);
    f.c.dispatchTitleKey('ok');
    await settle();
    assert.equal(f.c.nativeTitleDismissOwnsInput(), true, 'loader4 owns input after dismiss');
    assert.equal(f.menu.state.view, 'title');
    // Input processed before the loader4 frame starts is dropped by
    // MainFrame_NullKey/NullPoint (native: onHandleEvent 0x56964 ->
    // MainFrame_KeyPressed 0x4d924 dispatches through the installed
    // element, which is still the null owner until LoadFrame_Finalize
    // 0x4d5fc installs MenuFrame_Render/MenuFrame_KeyPressed).
    f.c.dispatchTitleKey('down');
    f.c.dispatchTitleTouch(120, 115);
    f.c.dispatchTitleKey('ok');
    await settle();
    assert.equal(f.menu.state.view, 'title', 'pre-frame input must not act');
    assert.equal(f.menu.state.mainSelected, 0);
    assert.equal(f.c.nativeTitleDismissOwnsInput(), true, 'dismiss ownership held until first present');
    await f.frameLoop(103465);
    // Loader4 Process installed MenuFrame synchronously; main paint is gated.
    assert.equal(f.menu.state.view, 'main', 'Loader4 Process installed MenuFrame');
    assert.equal(f.c.titlePaintBusy, true, 'main paint is still resolving s/RMM');
    assert.equal(f.frame.busy, true, 'busyFrame holds the frame while s/RMM is gated');
    assert.equal(f.c.nativeTitleDismissOwnsInput(), true, 'dismiss ownership held until first present');
    assert.equal(f.log.some((x) => x[0] === 'paint'), false, 'no main frame presented yet');
    // Queue the second input while the busy frame is held. This is the
    // native mutex-blocked input: Java_co_kr_eamobile_CletEntry_nativeLoop
    // 0x6533c (pthread_mutex_lock 0x65354) holds midas_mutex across the
    // loader4 timerCB, so the key waits and then reaches
    // MenuFrame_KeyPressed 0x51fdc / MenuFrame_checkTouchPoint 0x51eb0
    // after frame 0 is flushed. The port's titlePaint release runs
    // before pack1FrameDelivery.finish drains this queue.
    if (kind === 'enter') {
      f.queueInput(() => f.c.dispatchTitleKey('ok'));
    } else if (kind === 'arrow-enter') {
      f.queueInput(() => { f.c.dispatchTitleKey('down'); f.c.dispatchTitleKey('ok'); });
    } else {
      f.queueInput(() => f.c.dispatchTitleTouch(120, 115));
    }
    await settle();
    // Still gated: 0 main frames presented, inputs not yet drained.
    assert.equal(f.menu.state.view, 'main');
    assert.equal(f.menu.state.mainSelected, 0);
    assert.equal(f.c.nativeTitleDismissOwnsInput(), true, 'pending still owns input while busy');
    f.release();
    await settle();
    // After the gate opens, frame 0 presents and the dismissal releases
    // before the queued input drains inside finish().
    await settle();
    // Drain is synchronous inside finishFrame; give another settle for
    // the completeAfterPaint tail chain to finish.
    for (let i = 0; i < 40; i++) await Promise.resolve();
    assert.deepEqual(f.log.filter((x) => x[0] === 'paint').map((x) => x.slice(1)), [[103465, 'main']], 'exactly one main frame presented');
    assert.equal(f.c.nativeTitleDismissOwnsInput(), false, 'ownership released after present');
    assert.equal(f.c.pendingNativeTitleDismiss, null);
    assert.equal(f.frame.busy, false);
    if (kind === 'enter') {
      // MenuFrame_select row 0 -> NewGame (MenuFrame_KeyPressed 0x35).
      assert.equal(f.menu.state.view, 'new', 'queued Enter must open New Game after frame 0');
      assert.equal(f.menu.state.mainSelected, 0);
      assert.equal(f.c.secondary, null);
      f.c.dispatchTitleKey('down');
      assert.equal(f.menu.state.newSelected, 1, 'post-present input moves the New Game selection');
      assert.equal(f.menu.state.view, 'new');
    } else if (kind === 'arrow-enter') {
      // MenuFrame_KeyPressed navigation then select row 1 -> OptionMenu_init
      // 0x51f98 (host openSecondary seam records it).
      assert.equal(f.menu.state.view, 'main', 'ArrowDown+Enter keeps the main view');
      assert.equal(f.menu.state.mainSelected, 1, 'queued ArrowDown must move the main selection');
      assert.deepEqual(f.c.secondary, { kind: 'options' }, 'queued Enter must open Options');
      assert.deepEqual(f.log.filter((x) => x[0] === 'open-secondary'), [['open-secondary', 'options']]);
    } else {
      // MenuFrame_checkTouchPoint row 0 tap confirms New Game.
      assert.equal(f.menu.state.view, 'new', 'queued tap on row 0 must open New Game after frame 0');
      assert.equal(f.menu.state.mainSelected, 0);
      assert.equal(f.c.secondary, null);
      f.c.dispatchTitleKey('down');
      assert.equal(f.menu.state.newSelected, 1, 'post-present input moves the New Game selection');
      assert.equal(f.menu.state.view, 'new');
    }
  });
}

function makeRenderer({ rejectRmm = false } = {}) {
  const cache = new Map();
  const fetches = [];
  const rmmSrcs = new Set(groupChildren(manifest, 's/RMM').map((i) => i.src));
  return {
    cache, fetches,
    loadImage(url, format, options = {}) {
      const { discardGamma = false, nativeRgb565 = false } = options ?? {};
      const nativePng565 = format === 'png' && nativeRgb565;
      const key = `${url}${discardGamma ? '::native-png-gamma' : ''}${nativePng565 ? '::native-png-565' : ''}`;
      if (cache.has(key)) return Promise.resolve(cache.get(key));
      fetches.push({ url, format, options: { discardGamma, nativeRgb565 }, key });
      if (rejectRmm && rmmSrcs.has(url)) return Promise.reject(new Error(`fetch failed: ${url}`));
      const canvas = { width: 1, height: 1, __key: key };
      cache.set(key, canvas);
      return Promise.resolve(canvas);
    },
  };
}

test('S07-V01: the deferred s/RMM batch covers every main sprite child with the resolveTitleArt cache keys', async () => {
  const renderer = makeRenderer();
  const context = vm.createContext({ GAME_PACK: { id: 1 }, manifest, groupChildren, renderer });
  const extracted = extractHostFunctions(source, ['preflightStartupMainSprites']).source;
  vm.runInContext(extracted, context);
  const started = context.preflightStartupMainSprites();
  assert.equal(started, true, 's/RMM batch must start for pack 1');
  const children = groupChildren(manifest, 's/RMM');
  assert.equal(children.length, 31, 'shipped manifest has 31 s/RMM children');
  assert.equal(renderer.fetches.length, children.length, 'every s/RMM child is attempted');
  for (const item of children) {
    assert.ok(renderer.fetches.some((f) => f.url === item.src && f.options.discardGamma === true),
      `child ${item.src} must be fetched with the discardGamma key`);
    assert.ok(renderer.cache.has(`${item.src}::native-png-gamma`), `cache must hold the gamma key for ${item.src}`);
  }
  // The first Title -> Main consumer (resolveTitleArt with discardGamma) hits.
  const before = renderer.fetches.length;
  await renderer.loadImage(children[0].src, children[0].format, { discardGamma: true });
  assert.equal(renderer.fetches.length, before, 'first main paint must hit the cache with no fetch');
});

test('S07-V01: packs 2-6 stay inert and a rejected sprite never raises a boot error', async () => {
  for (const pack of [2, 3, 4, 5, 6]) {
    const renderer = makeRenderer();
    const context = vm.createContext({ GAME_PACK: { id: pack }, manifest, groupChildren, renderer });
    vm.runInContext(extractHostFunctions(source, ['preflightStartupMainSprites']).source, context);
    assert.equal(context.preflightStartupMainSprites(), null, `pack ${pack} s/RMM batch must be inert`);
    assert.equal(renderer.fetches.length, 0, `pack ${pack} must not fetch`);
  }
  const noRenderer = vm.createContext({ GAME_PACK: { id: 1 }, manifest, groupChildren });
  vm.runInContext(extractHostFunctions(source, ['preflightStartupMainSprites']).source, noRenderer);
  assert.equal(noRenderer.preflightStartupMainSprites(), null, 'missing renderer must be inert, not throw');
  const renderer = makeRenderer({ rejectRmm: true });
  const context = vm.createContext({ GAME_PACK: { id: 1 }, manifest, groupChildren, renderer });
  vm.runInContext(extractHostFunctions(source, ['preflightStartupMainSprites']).source, context);
  assert.equal(context.preflightStartupMainSprites(), true, 'batch starts even when every sprite fetch rejects');
  assert.equal(renderer.fetches.length, groupChildren(manifest, 's/RMM').length);
  await new Promise((resolve) => setTimeout(resolve, 30));
});

test('S07-V01: boot wires the s/RMM batch after the title art preflight, never in the splash/title fetch', () => {
  assert.ok(source.indexOf('function preflightStartupMainSprites') >= 0, 's/RMM batch must be defined');
  const titleThen = source.indexOf('preflightStartupTitleArt(token).then(');
  assert.ok(titleThen >= 0, 'boot must chain the title art preflight');
  const titleCatch = source.indexOf('}).catch(', titleThen);
  assert.ok(titleCatch > titleThen, 'title chain must have a catch');
  const chained = source.slice(titleThen, titleCatch);
  assert.ok(chained.includes('preflightStartupMainSprites()'), 's/RMM batch must start inside the title .then');
  const calls = source.split('preflightStartupMainSprites()').length - 1;
  assert.equal(calls, 2, 'preflightStartupMainSprites must be defined once and called once (in the title .then)');
});

test('S07-V01: APK pins the loader4 install + same-tick MenuFrame Initialize (0x5e1e8/0x4d548/0x4d4ec/0x4d768/0x521fc/0x52234)', (t) => {
  const apkPath = path.join(ROOT, 'roomofprey1_64bit_v6.apk');
  if (!fs.existsSync(apkPath)) { t.skip('roomofprey1_64bit_v6.apk absent'); return; }
  const apkBytes = fs.readFileSync(apkPath);
  let eocd = apkBytes.length - 22;
  while (eocd >= 0 && apkBytes.readUInt32LE(eocd) !== 0x06054b50) eocd -= 1;
  assert.ok(eocd >= 0, 'ZIP EOCD header must exist');
  let elf = null;
  const total = apkBytes.readUInt16LE(eocd + 10);
  let pos = apkBytes.readUInt32LE(eocd + 16);
  for (let i = 0; i < total; i += 1) {
    assert.equal(apkBytes.readUInt32LE(pos), 0x02014b50);
    const compSize = apkBytes.readUInt32LE(pos + 20);
    const nameLen = apkBytes.readUInt16LE(pos + 28);
    const extraLen = apkBytes.readUInt16LE(pos + 30);
    const commentLen = apkBytes.readUInt16LE(pos + 32);
    const localOff = apkBytes.readUInt32LE(pos + 42);
    const name = apkBytes.subarray(pos + 46, pos + 46 + nameLen).toString('utf8');
    if (name === 'assets/guest/libroomofprey1.arm32') {
      const localNameLen = apkBytes.readUInt16LE(localOff + 26);
      const localExtraLen = apkBytes.readUInt16LE(localOff + 28);
      const start = localOff + 30 + localNameLen + localExtraLen;
      elf = apkBytes.subarray(start, start + compSize);
      break;
    }
    pos += 46 + nameLen + extraLen + commentLen;
  }
  assert.ok(elf, 'guest ELF must exist');
  const word = (at) => elf.readUInt32LE(at);
  const bTo = (at) => {
    const w = word(at);
    assert.equal(w >>> 24, 0xeb, `bl at ${at.toString(16)}`);
    return at + 8 + ((w << 8) >> 8) * 4;
  };
  // TitleFrame_KeyPressed 0x5e1e8: mov r0,#4 then bl LoadFrame_setLoadWhat.
  assert.equal(word(0x5e224), 0xe3a00004, 'TitleFrame_KeyPressed mov r0,#4');
  assert.equal(bTo(0x5e228), 0x4d548, 'TitleFrame_KeyPressed bl LoadFrame_setLoadWhat');
  // LoadFrame_setLoadWhat 0x4d548 tail-branches to LoadFrame_SetElementFunc.
  assert.equal(word(0x4d568), 0xeaffffdf, 'LoadFrame_setLoadWhat b LoadFrame_SetElementFunc(0x4d4ec)');
  // LoadFrame_Process 0x4d6d4 case 4: bl MenuFrame_Initialize, bl NewGameSub_LoadInit.
  assert.equal(bTo(0x4d768), 0x521fc, 'loader4 must call MenuFrame_Initialize');
  assert.equal(bTo(0x4d76c), 0x59e1c, 'loader4 must call NewGameSub_LoadInit');
  // MenuFrame_Initialize 0x521fc decodes s/RMM via SS_LoadSprite 0x5dacc.
  assert.equal(bTo(0x52234), 0x5dacc, 'MenuFrame_Initialize must decode s/RMM synchronously');
  assert.equal(groupChildren(manifest, 's/RMM').length, 31, 'shipped manifest has 31 s/RMM children');
});
});
