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
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import { GameSession } from '../src/game/vm.js';
import { ROP2_PACK, ROP3_PACK, ROP4_PACK } from '../src/game/registry.js';
import {
  getSwitchEvent,
  getSwitchQuest,
  insertItem,
  setSwitchEvent,
} from '../src/game/state.js';

const root = new URL('..', import.meta.url);
const apkUrl = new URL('../roomofprey1_64bit_v6.apk', import.meta.url);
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
