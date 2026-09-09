/**
 * Approved ROP1-B144 (S01-V01, round 17): Map 12 (침대방5) function chunk 19
 * (`00 55 42 25 ff 16`, the sole opcode-0 site across all 1017 shipped pack-1
 * function chunks) encodes an invalid focus target (kind 85, index 66), so
 * native Map_setFocusObject (0x4f3cc) falls into its default arm and focuses
 * world (0, 0). GameSession.loadFunctionChunk patches chunk 19's op-0 operands
 * to (kind 6, index 8) — the event-12 zone at (63, 47), 42x18 — while keeping
 * opcode 0 itself, its camera wait (effOn = 1), every frame and dialogue timing
 * of f19 on the non-scrolling 176x206 room, every other map/chunk, and packs
 * 2-6 unchanged.
 *
 * Native APK evidence in libroomofprey1.arm32 and assets/data.vfs.mp3:
 * - EventMgr_onFunctions 0x388a0 (opcode 0 arm at 0x389d0..0x389f8):
 *     0x389d8: mov r2, #2             (reads 2 operand bytes via Token_get 0x5e338)
 *     0x389ec: ldrb r1, [r6, #1]      (index)
 *     0x389f0: ldrb r0, [r6]          (kind)
 *     0x389f4: bl 0x4f3cc             (Map_setFocusObject)
 * - Map_setFocusObject 0x4f3cc:
 *     0x4f3d4: sub r0, r0, #1
 *     0x4f3e0: cmp r0, #5
 *     0x4f3e4: addls pc, pc, r0, lsl #2
 *     0x4f3e8: b 0x4f470              (default arm: r0=0, r6=0 -> world (0, 0))
 *     0x4f3ec -> 0x4f47c (kind=1): _cTObj (0x9076c, stride 0x1c)
 *     0x4f3f0 -> 0x4f49c (kind=2): _cBObj (0x9030c, stride 0x1c)
 *     0x4f3f4 -> 0x4f4bc (kind=3): _cDObj (0x9053c, stride 0x1c)
 *     0x4f3f8 -> 0x4f4dc (kind=4): _cEvtObj (0x8f9ac, stride 0x28)
 *     0x4f3fc -> 0x4f4fc (kind=5): _cAniObj via getEvtObjX 0x3a114 / getEvtObjY 0x3a038 (0x9099c)
 *     0x4f400 -> 0x4f404 (kind=6): _cEvtZone (0x8fe5c, stride 0x28, ldrsh x @+0, ldrsh y @+2)
 *     0x4f444..0x4f450: target = (max(x - showW/2, 0), max(y - showH/2, 0))
 *     0x4f458..0x4f468 (_bSkipEvent == 0): setSmoothCamera (0x4eab0) + camera[+0x4b] = 1
 *     0x4f518..0x4f53c (_bSkipEvent != 0): moveCameraX (0x4ead4), moveCameraY (0x4eb28), Cursor_moveCenter(1) (0x30cfc)
 * - EventMgr_setEventZone 0x38c50 -> EvtObject_makeZoneObj 0x3a3dc:
 *     Appends to _cEvtZone[map->zoneCount++] with kind tag 6 (0x3a43c..0x3a440).
 *     Map 12 condition chunk 0 (VFS 0x40e63) defines 9 zones (indices 0..8);
 *     index 8 at chunk+96 (VFS 0x40ec3: fb 3f 00 2f 00 2a 12 0c) is eventId 12
 *     at (63, 47), 42x18 (also hidden as 33(6, 8, 0) in Map 12 chunks 3 and 4).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import { GameSession } from '../src/game/vm.js';
import { decodeFunctionChunk } from '../src/game/script.js';
import { getSwitchEvent, setSwitchEvent } from '../src/game/state.js';
import { inspectAt, resolveSceneLayout } from '../src/game/player-actions.js';
import { loadSprites } from '../src/resources/sprites.js';
import { ROP2_PACK, ROP3_PACK, ROP4_PACK, ROP5_PACK, ROP6_PACK } from '../src/game/registry.js';

const root = new URL('..', import.meta.url);
const mapsJson = JSON.parse(readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));
const manifest = JSON.parse(readFileSync(new URL('public/assets/manifest.json', root), 'utf8'));
const spriteDefs = loadSprites(spritesJson);

const byId = {};
for (const im of manifest.images) byId[im.id] = im;
const imageDimensions = {};
for (const r of manifest.records) {
  const m = /^mt\/_IMG_M_(\d+)$/.exec(r.name || '');
  if (!m) continue;
  const first = (r.imageIds || [])[0];
  if (first && byId[first]) {
    imageDimensions[parseInt(m[1], 10)] = { w: byId[first].width, h: byId[first].height };
  }
}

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

function createElfReader(elf) {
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
  const word = (va) => {
    for (const seg of segments) {
      if (va >= seg.vaddr && va + 4 <= seg.vaddr + seg.filesz) {
        return elf.readUInt32LE(seg.offset + (va - seg.vaddr));
      }
    }
    throw new Error(`Unmapped VA 0x${va.toString(16)}`);
  };
  return { word };
}

function branchTarget(va, insnWord) {
  return va + 8 + ((insnWord << 8) >> 8) * 4;
}

function drainToRoomIdle(session, limit = 1000) {
  for (let n = 0; n < limit; n++) {
    const v = session.snapshot();
    if (v.status !== 'waiting') return;
    if (v.wait === 'dialogue') session.advanceDialogue();
    else if (v.wait === 'popup') session.dismissPopup();
    else if (v.wait === 'select') session.respondSelect(0);
    else if (v.wait === 'animation' || v.wait === 'title') session.didRender();
    session.tick();
  }
  throw new Error('drainToRoomIdle exceeded limit');
}

function frameRecord(session) {
  const s = session.snapshot();
  return {
    status: s.status,
    wait: s.wait,
    camera: s.camera,
    cameraEffOn: s.cameraEffOn,
    cursor: s.cursor,
    focus: s.focus,
    dialogue: s.dialogue ? {
      profileId: s.dialogue.profileId,
      mode: s.dialogue.mode,
      side: s.dialogue.side,
      textId: s.dialogue.textId,
      rawText: s.dialogue.rawText,
    } : null,
    queue: s.queue.map((q) => ({ id: q.id, pc: q.pc })),
  };
}

function traceActiveEvent(session, limit = 100) {
  const frames = [frameRecord(session)];
  for (let n = 0; n < limit; n++) {
    const s = session.snapshot();
    if (s.status !== 'waiting') return frames;
    if (s.wait === 'dialogue') session.advanceDialogue();
    else if (s.wait === 'popup') session.dismissPopup();
    else if (s.wait === 'select') session.respondSelect(0);
    else if (s.wait === 'animation' || s.wait === 'title') session.didRender();
    session.tick();
    frames.push(frameRecord(session));
  }
  throw new Error('traceActiveEvent exceeded limit');
}

test('Approved ROP1-B144 (S01-V01): ELF and VFS pin Map_setFocusObject kind table, EvtObject_makeZoneObj, and sole opcode-0 site', () => {
  const apk = readFileSync(new URL('../roomofprey1_64bit_v6.apk', import.meta.url));
  const guest = readZipEntry(apk, 'assets/guest/libroomofprey1.arm32');
  const vfs = readZipEntry(apk, 'assets/data.vfs.mp3');
  const { word } = createElfReader(guest);

  // EventMgr_onFunctions 0x389d0..0x389f8: opcode 0 reads 2 bytes -> Map_setFocusObject(b0, b1).
  assert.equal(word(0x389d8), 0xe3a02002, '0x389d8: mov r2, #2');
  assert.equal(branchTarget(0x389e8, word(0x389e8)), 0x5e338, '0x389e8: bl Token_get');
  assert.equal(word(0x389ec), 0xe5d61001, '0x389ec: ldrb r1, [r6, #1] (index)');
  assert.equal(word(0x389f0), 0xe5d60000, '0x389f0: ldrb r0, [r6] (kind)');
  assert.equal(branchTarget(0x389f4, word(0x389f4)), 0x4f3cc, '0x389f4: bl Map_setFocusObject');

  // Map_setFocusObject 0x4f3cc: kinds 1..6 dispatch, default arm (0, 0), smooth camera + effOn = 1.
  const gotBase = 0x4f3dc + 8 + word(0x4f540);
  assert.equal(gotBase, 0x766b0);
  assert.equal(word(0x4f3d4), 0xe2400001, '0x4f3d4: sub r0, r0, #1');
  assert.equal(word(0x4f3e0), 0xe3500005, '0x4f3e0: cmp r0, #5');
  assert.equal(word(0x4f3e4), 0x908ff100, '0x4f3e4: addls pc, pc, r0, lsl #2');
  assert.equal(branchTarget(0x4f3e8, word(0x4f3e8)), 0x4f470, 'default arm -> 0x4f470 (x=0, y=0)');
  assert.equal(branchTarget(0x4f3ec, word(0x4f3ec)), 0x4f47c, 'kind=1 -> 0x4f47c (_cTObj)');
  assert.equal(branchTarget(0x4f3f0, word(0x4f3f0)), 0x4f49c, 'kind=2 -> 0x4f49c (_cBObj)');
  assert.equal(branchTarget(0x4f3f4, word(0x4f3f4)), 0x4f4bc, 'kind=3 -> 0x4f4bc (_cDObj)');
  assert.equal(branchTarget(0x4f3f8, word(0x4f3f8)), 0x4f4dc, 'kind=4 -> 0x4f4dc (_cEvtObj)');
  assert.equal(branchTarget(0x4f3fc, word(0x4f3fc)), 0x4f4fc, 'kind=5 -> 0x4f4fc (_cAniObj)');
  assert.equal(branchTarget(0x4f400, word(0x4f400)), 0x4f404, 'kind=6 -> 0x4f404 (_cEvtZone)');

  assert.equal(word(gotBase + word(0x4f550)), 0x9076c, 'kind=1 GOT -> _cTObj 0x9076c');
  assert.equal(word(gotBase + word(0x4f554)), 0x9030c, 'kind=2 GOT -> _cBObj 0x9030c');
  assert.equal(word(gotBase + word(0x4f558)), 0x9053c, 'kind=3 GOT -> _cDObj 0x9053c');
  assert.equal(word(gotBase + word(0x4f55c)), 0x8f9ac, 'kind=4 GOT -> _cEvtObj 0x8f9ac');
  assert.equal(branchTarget(0x4f500, word(0x4f500)), 0x3a114, 'kind=5 calls getEvtObjX');
  assert.equal(branchTarget(0x4f510, word(0x4f510)), 0x3a038, 'kind=5 calls getEvtObjY');
  assert.equal(word(0x4f404), 0xe3a03028, 'kind=6 stride 0x28 (40)');
  assert.equal(word(gotBase + word(0x4f544)), 0x8fe5c, 'kind=6 GOT -> _cEvtZone 0x8fe5c');
  assert.equal(word(0x4f418), 0xe19360f5, 'kind=6 ldrsh r6, [r3, r5] (zone.x)');
  assert.equal(word(0x4f41c), 0xe1d200f2, 'kind=6 ldrsh r0, [r2, #2] (zone.y)');

  assert.equal(branchTarget(0x4f45c, word(0x4f45c)), 0x4eab0, 'non-skip bl setSmoothCamera');
  assert.equal(word(0x4f468), 0xe5c3204b, 'non-skip strb #1, [camera, #0x4b] (effOn=1)');
  assert.equal(branchTarget(0x4f520, word(0x4f520)), 0x4ead4, 'skip bl moveCameraX');
  assert.equal(branchTarget(0x4f530, word(0x4f530)), 0x4eb28, 'skip bl moveCameraY');
  assert.equal(branchTarget(0x4f53c, word(0x4f53c)), 0x30cfc, 'skip tail b Cursor_moveCenter');

  // EvtObject_makeZoneObj 0x3a3dc writes kind=6 (+8), x (+0), y (+2), eventId (+0x1c), w (+0x20), h (+0x24).
  assert.equal(word(0x3a43c), 0xe3a03006, 'EvtObject_makeZoneObj 0x3a43c: mov r3, #6');
  assert.equal(word(0x3a428), 0xe18e00b7, 'EvtObject_makeZoneObj 0x3a428: strh x at +0');
  assert.equal(word(0x3a42c), 0xe1cc10b2, 'EvtObject_makeZoneObj 0x3a42c: strh y at +2');

  // Raw VFS bytes for Map 12 condition chunk 0 zone 8 and function chunk 19.
  assert.deepEqual(
    Array.from(vfs.subarray(0x40ec3, 0x40ec3 + 8)),
    [0xfb, 0x3f, 0x00, 0x2f, 0x00, 0x2a, 0x12, 0x0c],
    'Map 12 cond 0 +96: zone 8 = (63, 47), 42x18, eventId 12',
  );
  assert.deepEqual(
    Array.from(vfs.subarray(0x41072, 0x41072 + 6)),
    [0x00, 0x55, 0x42, 0x25, 0xff, 0x16],
    'Map 12 func 19 raw VFS bytes: 00 55 42 25 ff 16',
  );

  // Corpus scan: Map 12 chunk 19 is the sole opcode-0 site across all 1017 shipped chunks.
  const op0Sites = [];
  let chunkCount = 0;
  for (const map of mapsJson.maps) {
    for (const chunk of map.functions.chunks) {
      chunkCount += 1;
      for (const ins of decodeFunctionChunk(Buffer.from(chunk.hex, 'hex'), { mapId: map.id, chunkId: chunk.id })) {
        if (ins.opcode === 0) {
          op0Sites.push({ mapId: map.id, chunkId: chunk.id, offset: ins.offset, operands: Array.from(ins.operands) });
        }
      }
    }
  }
  assert.equal(chunkCount, 1017);
  assert.deepEqual(op0Sites, [{ mapId: 12, chunkId: 19, offset: 0, operands: [85, 66] }]);
});

test('Approved ROP1-B144 (S01-V01): GameSession.loadFunctionChunk patches Map 12 chunk 19 op 0 to (6, 8) and resolves zone (63, 47)', () => {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  session.loadMap(12);
  drainToRoomIdle(session);

  const map12 = mapsJson.maps.find((m) => m.id === 12);
  assert.equal(session.game.zones.length, 9, 'Map 12 condition chunk 0 creates 9 zones (0..8)');
  assert.deepEqual(session.game.zones[8], {
    x: 63, y: 47, w: 42, h: 18, eventId: 12, enabled: true,
  });
  assert.equal(resolveSceneLayout(map12, session.snapshot()).zones[8].enabled, false, 'default c0 -> f4 hides zone 8 via 33(6,8,0)');

  const decoded = session.decodeFunction(map12, 19);
  assert.equal(decoded.length, 2, 'op 0 is retained alongside op 37');
  assert.equal(decoded[0].opcode, 0);
  assert.equal(decoded[0].offset, 0);
  assert.deepEqual(Array.from(decoded[0].operands), [6, 8], 'op 0 operands patched from [85, 66] to [6, 8]');
  assert.equal(decoded[1].opcode, 37);
  assert.equal(decoded[1].offset, 3);
  assert.deepEqual(Array.from(decoded[1].operands), [255, 22]);

  // Resolve the decoded op-0 operands against the loaded Map 12 zones: (6, 8) -> (63, 47), not default (0, 0).
  assert.deepEqual(session.resolveSharedObject(decoded[0].operands[0], decoded[0].operands[1]), { x: 63, y: 47 });
  assert.deepEqual(session.resolveSharedObject(85, 66), { x: 0, y: 0 }, 'native invalid-kind fallback remains (0, 0)');

  // On a scrolling viewport (e.g. 80x60), the patched f19 op 0 scrolls to (63-40, 47-30) = (23, 17).
  const wideDims = { ...imageDimensions };
  const scrollingSession = new GameSession({ mapsJson, spritesJson, imageDimensions: wideDims });
  scrollingSession.loadMap(12);
  drainToRoomIdle(scrollingSession);
  scrollingSession.viewport = {
    dims: { w: 176, h: 206 },
    displayed: { w: 80, h: 60 },
    origin: { x: 0, y: 0 },
    maxscroll: { x: 96, y: 146 },
  };
  scrollingSession.funcQueue.push({ id: 19, pc: 0, instructions: scrollingSession.decodeFunction(map12, 19) });
  scrollingSession.pump();
  assert.deepEqual(scrollingSession.cameraTarget, { x: 23, y: 17 });
});

test('Approved ROP1-B144 (S01-V01): player repeat-examine on 침대방5 event-12 zone resolves (63, 47) while keeping every f19 frame and timing identical to base', () => {
  const map12 = mapsJson.maps.find((m) => m.id === 12);

  function setupRepeatExamineSession(cursor = { x: 80, y: 50 }) {
    const s = new GameSession({ mapsJson, spritesJson, imageDimensions });
    // Event bit 54 active on entering 침대방5 runs c0 -> f1, hiding zone 7 (33[6,7,0]) and leaving zone 8 enabled.
    setSwitchEvent(s.game, 54, 1);
    s.loadMap(12);
    drainToRoomIdle(s);
    const layout = resolveSceneLayout(map12, s.snapshot());
    assert.equal(layout.zones[7].enabled, false);
    assert.equal(layout.zones[8].enabled, true);

    // First player examination of zone 8 (63,47 42x18) runs f22 and sets event bit 55.
    const first = inspectAt(s, { x: 80, y: 50 }, s.snapshot(), map12, spriteDefs);
    assert.equal(first.dispatched, true);
    assert.deepEqual(first.hit, { kind: 'zone', index: 8, eventId: 12 });
    drainToRoomIdle(s);
    assert.equal(getSwitchEvent(s.game, 55), 1, 'first examination sets event bit 55');

    s.game.cursor = { ...cursor };
    s.effects.length = 0;
    return s;
  }

  // Build an unpatched base-behaviour reference session (chunk 19 kept as raw 00 55 42 25 ff 16)
  // driven through the exact same inspectAt / inspect production entry path.
  function runUnpatchedBaseReference(cursor = { x: 80, y: 50 }, skip = false) {
    const s = setupRepeatExamineSession(cursor);
    s.loadFunctionChunk = (chunk, mId, fId) => decodeFunctionChunk(
      Buffer.from(chunk.hex, 'hex'),
      { mapId: mId, chunkId: fId },
      s.scriptGeometry,
    );
    if (skip) {
      s.skipping = true;
      s.inspect(12);
    } else {
      const refRepeat = inspectAt(s, { x: 80, y: 50 }, s.snapshot(), map12, spriteDefs);
      assert.equal(refRepeat.dispatched, true);
    }
    const baseFocus = s.effects.find((e) => e.type === 'focus');
    assert.deepEqual(baseFocus, { type: 'focus', mapId: 12, kind: 85, index: 66, x: 0, y: 0 });
    return traceActiveEvent(s);
  }

  // 1. Normal repeat examination via production inspectAt() path (off-center cursor included).
  const session = setupRepeatExamineSession({ x: 12, y: 15 });
  const repeat = inspectAt(session, { x: 80, y: 50 }, session.snapshot(), map12, spriteDefs);
  assert.equal(repeat.dispatched, true);
  assert.deepEqual(repeat.hit, { kind: 'zone', index: 8, eventId: 12 });

  const focusEffect = session.effects.find((e) => e.type === 'focus');
  assert.deepEqual(focusEffect, {
    type: 'focus',
    mapId: 12,
    kind: 6,
    index: 8,
    x: 63,
    y: 47,
  });

  const improvedFrames = traceActiveEvent(session);
  const baseFrames = runUnpatchedBaseReference({ x: 12, y: 15 }, false);

  // Camera wait (2 frames in wait === 'camera') + dialogue frame + idle completion frame match base identically.
  assert.equal(improvedFrames[0].wait, 'camera');
  assert.equal(improvedFrames[0].cameraEffOn, true);
  assert.equal(improvedFrames[1].wait, 'camera');
  assert.equal(improvedFrames[1].cameraEffOn, false);
  assert.equal(improvedFrames[2].wait, 'dialogue');
  assert.equal(improvedFrames[2].dialogue?.textId, 22);
  assert.equal(improvedFrames[2].dialogue?.rawText, '}지애씨의 몸에서 알콜 냄새가 진동하고 있다.&');
  assert.equal(improvedFrames[3].status, 'done');
  assert.deepEqual(improvedFrames, baseFrames, 'every f19 frame, camera wait, recenter, and dialogue timing equals base');

  // 2. Skip-mode f19 execution also matches base frame-for-frame.
  const skipSession = setupRepeatExamineSession({ x: 12, y: 15 });
  skipSession.skipping = true;
  skipSession.inspect(12);
  const skipFocus = skipSession.effects.find((e) => e.type === 'focus');
  assert.deepEqual(skipFocus, { type: 'focus', mapId: 12, kind: 6, index: 8, x: 63, y: 47 });
  const improvedSkipFrames = traceActiveEvent(skipSession);
  const baseSkipFrames = runUnpatchedBaseReference({ x: 12, y: 15 }, true);
  assert.deepEqual(improvedSkipFrames, baseSkipFrames, 'skip-mode f19 frames equal base');
});

test('Approved ROP1-B144 (S01-V01): packs 2-6, other maps/chunks, deserialize, and marker hygiene', () => {
  const map12 = mapsJson.maps.find((m) => m.id === 12);
  const chunk19 = map12.functions.chunks.find((c) => c.id === 19);

  // Packs 2-6 keep raw [85, 66] untouched.
  for (const pack of [ROP2_PACK, ROP3_PACK, ROP4_PACK, ROP5_PACK, ROP6_PACK]) {
    const otherSession = new GameSession({ mapsJson, spritesJson, imageDimensions, gamePack: pack });
    const w0 = pack.opcodes?.functionWidths?.[0] ?? 2;
    const synthChunk = { id: 19, hex: `005542${'00'.repeat(Math.max(0, w0 - 2))}` };
    const ins = otherSession.loadFunctionChunk(synthChunk, 12, 19);
    assert.deepEqual(
      Array.from(ins[0].operands.subarray(0, 2)),
      [85, 66],
      `pack ${pack.id} must not patch Map 12 chunk 19`,
    );
  }

  // Pack 1 leaves other mapIds and other funcIds untouched.
  const p1 = new GameSession({ mapsJson, spritesJson, imageDimensions });
  assert.deepEqual(Array.from(p1.loadFunctionChunk(chunk19, 12, 1)[0].operands), [85, 66]);
  assert.deepEqual(Array.from(p1.loadFunctionChunk(chunk19, 11, 19)[0].operands), [85, 66]);

  // Serialize / deserialize while f19 is active preserves patched [6, 8] operands via decodeFunctionOrThrow.
  p1.loadMap(12);
  drainToRoomIdle(p1);
  setSwitchEvent(p1.game, 55, 1);
  p1.inspect(12);
  assert.equal(p1.snapshot().wait, 'camera');
  const saved = p1.serialize();
  const restored = GameSession.deserialize(saved, { mapsJson, spritesJson, imageDimensions });
  assert.equal(restored.funcQueue.length, 1);
  assert.equal(restored.funcQueue[0].id, 19);
  assert.deepEqual(Array.from(restored.funcQueue[0].instructions[0].operands), [6, 8]);

  // Marker hygiene in src/game/vm.js.
  const vmSrc = readFileSync(new URL('../src/game/vm.js', import.meta.url), 'utf8');
  assert.match(vmSrc, /\/\/ Approved ROP1-B144 \(S01-V01\):/);
  assert.doesNotMatch(vmSrc, /ORIGINAL-BUG\s+S01-V01/);
});
