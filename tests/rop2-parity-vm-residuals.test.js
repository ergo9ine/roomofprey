/** RoP2 VM residuals — round-2 native-parity audit (9 items).
 *
 *  Every rule is pinned to `libroomofprey2.arm32` (.text VA == file offset,
 *  .dynsym parsed below) and then driven through the real RoP2GameSession /
 *  host adapters:
 *   1. GameData_setSwitchEndOn @0x40c80 carries `cmp r0,#0x19; beq
 *      setClearCnt(1)` (@0x40ca4/@0x40cc4): op15 GAMEOVER id 25 raises
 *      _iClearCnt exactly like op70.
 *   2. op70 (@0x3eb9c → setSwitch, `mov r0,#0` @0x3eba4) always yields after
 *      its stopSkip (@0x3a964): under a skip drain the tail runs NEXT frame.
 *   3. _switchNPC is keyed by the ROOM (Map_getMapBackImgIdx = s8 [map+4] =
 *      Map_eventSceneInfo @0x60fe8), not the scene; the raw 251-byte bank is
 *      the live store (op33 writer @0x3afa4-0x3afc8, loader replay
 *      GameData_setNpcObjectIdx @0x41d30, time-reset wipe @0x435ec).
 *   4. Map_drawMap paints blind-in/cover-out with [+0x29] and only THEN
 *      increments it (@0x5fe00/@0x601cc); procCamera's 5/7 arm never touches
 *      it. Map_setFadeInOUt under skip only sets the delete flag (@0x5ccf8).
 *   5. `_iCameraState @0xa2d18` is a global Map_initVar never writes: the
 *      camera state survives map loads (Unicorn vectors replayed).
 *   6. unbounded switch getters (conds 0/3/5/7/8) read the neighbouring .bss;
 *      cond 13 stores at 0x36c+s8 slot; ops 15/16/27/47 read s8 operands.
 *   7. saves: ResReQ's 예 runs LoadGame(0) @0x75374; MX_sdRemove("at")
 *      @0x75400 precedes the delete notice; the play clock runs through the
 *      gameover presentation (@0x3fcd0 / @0x45b48); unset lock digits land
 *      as -1; OptMenu_ReadFile memcpy @0x46938 REPLACES the ending bank.
 *   8. the bag holds the u8 type (Item_insertItem `and r4,#0xff` @0x56ee0).
*   9. every map load runs EventMgr_initValue: [ev+0x458] := 0 (@0x3e710)
*      turns the freeAllSpr tail into a no-op (@0x3e694), so the slot
*      records and handles survive while the next op13/14 reuses slot 0.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { RoP2GameSession, GAMEDATA_BSS, rop2GameDataByte } from '../src/game/rop2/vm-rop2.js';
import { loadRoP2Scenario, decodeRoP2FunctionBytes } from '../src/game/rop2/scenario.js';
import { hexToBytes } from '../src/game/opening.js';
import {
  createRoP2CameraFx, getSwitchNpcRow, setSwitchNpcRow, nativeGetSwitch2,
} from '../src/game/rop2/state2.js';
import { createCursorBlock } from '../src/game/rop2/camera2.js';
import { rop2MapViewRect } from '../src/game/rop2/cursor2.js';
import { getSwitchEvent } from '../src/game/state.js';
import { applyLoad, encodeRunSave, encodeItemSave, decodeItemSave } from '../src/game/rop2/saves.js';
import { createRoP2SavesAdapter } from '../src/ui/rop2/host/saves.js';
import { createRoP2GameOverAdapter } from '../src/ui/rop2/host/gameover.js';
import { ROP2_PACK } from '../src/game/registry.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN = path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
const ELF = fs.existsSync(BIN) ? fs.readFileSync(BIN) : null;
const VECTORS = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop2-parity-vm-residuals', 'native-vectors.json'), 'utf8'));

const word = (va) => ELF.readUInt32LE(va);
const B = (from, to) => (0xea000000 | (((to - from - 8) >> 2) & 0xffffff)) >>> 0;
const BL = (from, to) => (0xeb000000 | (((to - from - 8) >> 2) & 0xffffff)) >>> 0;
const hex = (v) => `0x${(v >>> 0).toString(16)}`;
const s8 = (v) => ((v & 0xff) << 24) >> 24;

function dynsym(buf) {
  const shoff = buf.readUInt32LE(0x20); const shentsize = buf.readUInt16LE(0x2e); const shnum = buf.readUInt16LE(0x30);
  const sh = (i) => {
    const o = shoff + i * shentsize;
    return { type: buf.readUInt32LE(o + 4), offset: buf.readUInt32LE(o + 16), size: buf.readUInt32LE(o + 20), link: buf.readUInt32LE(o + 24) };
  };
  const out = new Map();
  for (let i = 0; i < shnum; i += 1) {
    const s = sh(i);
    if (s.type !== 11) continue; // SHT_DYNSYM
    const str = sh(s.link);
    for (let o = s.offset; o < s.offset + s.size; o += 16) {
      const start = str.offset + buf.readUInt32LE(o);
      let end = start; while (buf[end] !== 0) end += 1;
      out.set(buf.toString('latin1', start, end), { value: buf.readUInt32LE(o + 4), size: buf.readUInt32LE(o + 8) });
    }
  }
  return out;
}

const unit = () => new RoP2GameSession({ maps: [], sprites: [], imageDimensions: new Map(), gamePack: ROP2_PACK, clearCount: 0 });
const ins = (opcode, operands = []) => ({ opcode, operands: Uint8Array.from(operands), offset: 0 });
const run = (s, opcode, operands) => { const i = ins(opcode, operands); return s.execute({ id: 0, pc: 0, instructions: [i] }, i); };
const cond = (s, code, operands) => s.evaluateCondition({ kind: 'cond', code, operands: Uint8Array.from(operands), offset: 0 }, 0);

// ---- corpus (optional) ----
const mapsFile = ['public/assets2/maps.json', '.analysis/rop2/assets/maps.json'].map((p) => path.join(ROOT, p)).find((p) => fs.existsSync(p));
function imageDims() {
  const dims = new Map();
  for (const p of ['public/assets2/manifest.json', '.analysis/rop2/assets/manifest.json'].map((q) => path.join(ROOT, q))) {
    if (!fs.existsSync(p)) continue;
    const manifest = JSON.parse(fs.readFileSync(p, 'utf8'));
    const byId = new Map(manifest.images.map((im) => [im.id, im]));
    for (const r of manifest.records) {
      const m = /^mt\/IMG_M_(\d+)$/.exec(r.name || '');
      const first = m ? (r.imageIds || [])[0] : null;
      if (first && byId.has(first)) dims.set(Number(m[1]), { w: byId.get(first).width, h: byId.get(first).height });
    }
    break;
  }
  return dims;
}
function corpusSession() {
  const sc = loadRoP2Scenario(JSON.parse(fs.readFileSync(mapsFile, 'utf8')));
  const maps = [...sc.byScene.values()].map((s) => ({ ...s, id: s.sceneId }));
  return new RoP2GameSession({ maps, sprites: [], imageDimensions: imageDims(), gamePack: ROP2_PACK, clearCount: 0 });
}
function settle(s, limit = 9000) {
  for (let n = 0; ; n += 1) {
    if (n > limit) throw new Error(`settle stall (wait=${s.wait})`);
    if (s.error) throw new Error(`VM halt: ${s.error.message}`);
    if (s.wait === 'dialogue') { s.advanceDialogue(); continue; }
    if (s.wait === 'popup') { s.dismissPopup(); continue; }
    if (s.wait === 'select') { s.respondSelect(0); continue; }
    if (s.wait === 'gameover' || s.wait === 'minigame') return;
    if (s.wait === null && s.funcQueue.length === 0) return;
    s.tick();
  }
}

/* ============================== item 1 ============================== */

test('item 1 words: setSwitchEndOn tails setClearCnt(1) for id 25; op15 and op70 both call it', (t) => {
  if (!ELF) return t.skip('libroomofprey2.arm32 not staged');
  assert.equal(word(0x40ca4), 0xe3500019, '@0x40ca4 cmp r0,#0x19');
  assert.equal(word(0x40cb0), 0x0a000001, '@0x40cb0 beq 0x40cbc');
  assert.equal(word(0x40cbc), 0xe1a0000c, '@0x40cbc mov r0,ip (=1)');
  assert.equal(word(0x40cc4), B(0x40cc4, 0x40c44), '@0x40cc4 b GameData_setClearCnt');
  assert.equal(word(0x3ede8), BL(0x3ede8, 0x40c80), 'op15 @0x3ede8 bl setSwitchEndOn');
  assert.equal(word(0x3a970), BL(0x3a970, 0x40c80), 'op70 @0x3a970 bl setSwitchEndOn');
});

test('item 1: op15 GAMEOVER id 25 raises clearCount (was only op70)', () => {
  const s = unit();
  assert.equal(run(s, 15, [25]), 0);
  assert.equal(s.wait, 'gameover');
  assert.equal(s.game.clearCount, 1, 'setClearCnt(1) via the setSwitchEndOn tail');
  assert.equal(s.hasEnding(25), true);
  const other = unit();
  run(other, 15, [24]);
  assert.equal(other.game.clearCount, 0, 'only id 25 takes the tail');
  const unlock = unit();
  run(unlock, 70, [25]);
  assert.equal(unlock.game.clearCount, 1, 'op70 unchanged');
});

/* ============================== item 2 ============================== */

test('item 2 words: op70 = stopSkip + setSwitchEndOn, then the arm returns 0 unconditionally', (t) => {
  if (!ELF) return t.skip('libroomofprey2.arm32 not staged');
  const FN_TABLE = 0x3e9f0;
  assert.equal(word(FN_TABLE + 4 * 70), B(FN_TABLE + 4 * 70, 0x3eb9c), 'op70 → @0x3eb9c');
  assert.equal(word(0x3eba0), BL(0x3eba0, 0x3a840), 'bl EventMgr_setSwitch');
  assert.equal(word(0x3eba4), 0xe3a00000, '@0x3eba4 mov r0,#0 (never the skip-byte epilogue)');
  assert.equal(word(0x3eba8), B(0x3eba8, 0x3eb5c), 'b to the return (not 0x3eb4c)');
  assert.equal(word(0x3a964), BL(0x3a964, 0x3960c), 'op70 leaf @0x3a964 bl EventMgr_stopSkip');
});

test('item 2: under a skip drain op70 parks one frame before its tail runs', () => {
  for (const first of [ins(10, [5]), ins(69, [0, 1])]) {
    const s = unit();
    s.funcQueue = [{ id: 0, pc: 0, instructions: [first, ins(70, [3]), ins(71, [7, 0, 1])] }];
    s.pump();
    s.skipping = true;
    s.tick();
    assert.equal(s.skipping, false, 'op70 stopped the skip');
    assert.equal(s.wait, 'yield', 'parked on op70');
    assert.equal(getSwitchEvent(s.game, 7), 0, 'the tail did NOT run in the same frame');
    s.tick();
    assert.equal(getSwitchEvent(s.game, 7), 1, 'the next frame resumes the tail');
  }
  // Non-skip control: the same one-frame park.
  const c = unit();
  c.funcQueue = [{ id: 0, pc: 0, instructions: [ins(70, [3]), ins(71, [7, 0, 1])] }];
  c.pump();
  assert.equal(getSwitchEvent(c.game, 7), 0);
  c.tick();
  assert.equal(getSwitchEvent(c.game, 7), 1);
});

/* ============================== item 3 ============================== */

test('item 3 words: _switchNPC rows are keyed by s8 [map+4] = the room id; loader replay + time wipe', (t) => {
  if (!ELF) return t.skip('libroomofprey2.arm32 not staged');
  assert.equal(word(0x60fe4), BL(0x60fe4, 0x5de70), 'Map_loadMap bl Map_eventSceneInfo');
  assert.equal(word(0x60fe8), 0xe5c90004, '@0x60fe8 strb r0,[sb,#4] (room id → [map+4])');
  assert.equal(word(0x61034), 0xe1d300d4, '@0x61034 ldrsb [map+4] → Map_loadMapImage (IMG_M_room)');
  assert.equal(word(0x5d2b4), 0xe1d300d4, 'Map_getMapBackImgIdx @0x5d2b4 ldrsb [map+4]');
  assert.equal(word(0x3afa8), 0xe5d4400f, 'op33 writer @0x3afa8 ldrb index [+0xf]');
  assert.equal(word(0x3afac), BL(0x3afac, 0x5d2a0), 'op33 writer bl Map_getMapBackImgIdx');
  assert.equal(word(0x3afc8), B(0x3afc8, 0x4046c), 'op33 writer b GameData_setSwitchNpc');
  assert.equal(word(0x40448), 0xe3500031, 'getMapSwitchNpc cmp r0,#0x31');
  assert.equal(word(0x40454), 0xe3a03014, 'getMapSwitchNpc mov r3,#0x14 (20 rows per room)');
  assert.equal(word(0x61050), BL(0x61050, 0x41d30), 'Map_loadMap bl GameData_setNpcObjectIdx');
  assert.equal(word(0x41d48), 0xe3500032, 'setNpcObjectIdx guard cmp r0,#0x32');
  assert.equal(word(0x435f0), 0xe3a06007, 'initTimeGameOver m from 7');
  assert.equal(word(0x43614), BL(0x43614, 0x4046c), 'initTimeGameOver bl setSwitchNpc');
  assert.equal(word(0x43634), 0xe3550601, 'initTimeGameOver m < 16');
});

test('item 3: an NPC motion written in one scene replays in every scene on the same room', (t) => {
  if (!mapsFile) return t.skip('RoP2 maps.json not staged');
  const control = corpusSession();
  control.loadMap(9); settle(control);
  control.loadMap(1); settle(control);
  assert.equal(control.game.spriteMotions[2], undefined, 'control: scene 1 has no motion on sprite 2');
  const s = corpusSession();
  assert.equal(s.mapsById.get(9).header.scene, 1, 'corpus: scene 9 is drawn on room 1');
  assert.equal(s.mapsById.get(1).header.scene, 1);
  s.loadMap(9); settle(s);
  run(s, 33, [3, 2, 1, 0]); // kind 3, npc 2, motion 1
  assert.equal(getSwitchNpcRow(s.game, 1 * 20 + 2), 1, 'row = room 1 × 20 + 2');
  s.loadMap(1); settle(s);
  assert.equal(s.game.spriteMotions[2], 1, 'setNpcObjectIdx replays the shared room row into scene 1');
});

test('item 3: the view and bank key use the ROOM id, not FILE_M byte 1 (room 39 = scene 94)', (t) => {
  if (!mapsFile) return t.skip('RoP2 maps.json not staged');
  const s = corpusSession();
  const scene = s.mapsById.get(94);
  assert.equal(scene.header.scene, 39, 'corpus: scene 94 is room 39');
  assert.equal(scene.imageId, 0, 'corpus: its FILE_M byte 1 reads 0 (never read by RoP2)');
  const dims = s.imageDims.get(39);
  if (!dims) return t.skip('IMG_M_39 dimensions not staged');
  s.loadMap(94);
  assert.equal(s.camFx.view.mapW, dims.w, 'Map_loadMapImage(IMG_M_39) sizes the view');
  assert.equal(s.camFx.view.mapH, dims.h);
});

test('item 3: checkpoint envelopes carry the raw 251-byte bank verbatim', () => {
  const s = unit();
  setSwitchNpcRow(s.game, 7 * 20 + 3, 2);
  setSwitchNpcRow(s.game, 1003, 3); // last row of the 0xfb-byte bank
  const out = s._exportRunState();
  assert.equal(out.npcBytes.length, 0xfb);
  const t2 = unit();
  const state = t2._importRunState(JSON.parse(JSON.stringify(out)));
  assert.equal(getSwitchNpcRow(state, 7 * 20 + 3), 2);
  assert.equal(getSwitchNpcRow(state, 1003), 3);
});

/* ============================== item 4 ============================== */

test('item 4 words: drawMap increments [+0x29] AFTER painting states 7/5; procCamera 5/7 never does', (t) => {
  if (!ELF) return t.skip('libroomofprey2.arm32 not staged');
  assert.equal(word(0x5fdf8), 0xe3520407, '@0x5fdf8 cmp state,#7');
  assert.deepEqual([word(0x5fe00), word(0x5fe08), word(0x5fe0c)].map(hex), ['0xe5d02029', '0xe2822001', '0xe5c02029'].map((v) => v), 'state 7: ldrb/add/strb [+0x29]');
  assert.equal(word(0x601bc), 0xe3530005, '@0x601bc cmp state,#5');
  assert.deepEqual([word(0x601cc), word(0x601d0), word(0x601d4)].map(hex), ['0xe5d21029', '0xe2811001', '0xe5c21029'], 'state 5: ldrb/add/strb [+0x29]');
  // procCamera table (addls pc @0x606c8 → PC+8 = 0x606d0, index state-1).
  for (const st of [5, 7]) assert.equal(word(0x606d0 + 4 * (st - 1)), B(0x606d0 + 4 * (st - 1), 0x60b3c), `state ${st} → @0x60b3c`);
  const isStrb29 = (w) => ((w & 0x0ff00fff) >>> 0) === 0x05c00029;
  for (const [lo, hi] of [[0x60b3c, 0x60b98], [0x60d20, 0x60d44]]) {
    for (let va = lo; va < hi; va += 4) assert.ok(!isStrb29(word(va)), `no strb [+0x29] @${hex(va)}`);
  }
});

test('item 4: blind-in/cover-out paint progress k on ramp frame k, the RAM cell reads k+1 after', () => {
  const s = unit();
  for (const arm of [() => s.setBlind(1, 5), () => s.setCover(1, 2, 5)]) {
    s.camFx = createRoP2CameraFx(rop2MapViewRect(320, 220));
    s.cursorBlock = createCursorBlock(s.camFx);
    arm();
    const painted = []; const ram = [];
    for (let i = 0; i < 6; i += 1) {
      const before = s.camFx.progress;
      s.stepCameraFx();
      assert.equal(s.camFx.progress, before, 'procCamera leaves [+0x29] alone');
      s._drawMapPostPass();
      painted.push(s.snapshot().camFx.progress);
      ram.push(s.camFx.progress);
    }
    assert.deepEqual(painted.slice(0, 5), [0, 1, 2, 3, 4], 'the renderer paints the pre-increment value');
    assert.deepEqual(ram, [1, 2, 3, 4, 5, 5], 'post-paint increment; none once the ramp ended');
    assert.equal(s.camFx.covered, 1);
  }
});

test('item 4 words + behaviour: Map_setFadeInOUt under skip only sets [+0x3b] (no colour, no ramp)', (t) => {
  if (ELF) {
    assert.equal(word(0x5cce4), 0xe5d33017, '@0x5cce4 ldrb skip byte');
    assert.equal(word(0x5ccf4), 0x0a000004, '@0x5ccf4 beq non-skip path @0x5cd0c');
    assert.deepEqual([word(0x5ccfc), word(0x5cd00), word(0x5cd04), word(0x5cd08)].map(hex),
      ['0x13a03001', '0x15c0303b', '0x5c0503b', '0xe8bd87f0'], 'skip arm: [+0x3b] := on!=0; pop');
  } else t.diagnostic('ELF absent: behaviour half only');
  const s = unit();
  s.mapDelete.color = 0x123456;
  s.skipping = true;
  s.setMapFadeInOut(1, 0, 10);
  assert.deepEqual({ ...s.mapDelete }, { on: 1, color: 0x123456 }, 'delete flag set, colour untouched');
  assert.equal(s.camFx.state, 0);
  assert.equal(s.mapFadeWait, false);
  assert.equal(s.mapFade.busy, false);
  s.setMapFadeInOut(0, 1, 10);
  assert.deepEqual({ ...s.mapDelete }, { on: 0, color: 0x123456 });
});

/* ============================== item 5 ============================== */

test('item 5 words: _iCameraState is a separate global Map_initVar never writes', (t) => {
  if (!ELF) return t.skip('libroomofprey2.arm32 not staged');
  const S = dynsym(ELF);
  assert.equal(S.get('_iCameraState').value, 0xa2d18);
  assert.equal(S.get('_iIDCamera').value, 0xa2d10);
  assert.equal(word(0x5c4b8), 0xe5c20000, 'Map_setCameraState @0x5c4b8 strb r0,[_iCameraState]');
  // Map_initVar @0x5c334-0x5c440 loads GOT slot 0x1c0 (_iIDCamera) and 0x858
  // (_iIDMap), never 0x7d4 (_iCameraState).
  for (let va = 0x5c334; va < 0x5c49c; va += 4) assert.notEqual(word(va), 0x000007d4, `no _iCameraState GOT literal @${hex(va)}`);
});

test('item 5: map loads keep the camera state; Unicorn vectors of a carried state replay exactly', () => {
  const tuple = (s) => {
    const c = s.camFx; const k = s.cursorBlock; const t2 = c.tone;
    return [s8(c.state), c.camX, c.camY, c.nextX, c.nextY, c.zoomX, c.zoomY, c.count & 0xff, c.phase & 0xff, c.effOn & 0xff,
      c.zoomHold & 0xff, c.flashLight & 0xff, c.smoothSpeed & 0xff, c.zoomSpeed & 0xff, c.zoomOutTarget & 0xff,
      c.zoomRadius, c.flashRadius, s8(c.flashStep), k.x, k.y, k.targetX, k.targetY, k.moving & 0xff, s8(k.step),
      c.flashMode & 0xff, c.step & 0xff, c.progress & 0xff, c.circleRadius & 0xff, c.coverSpeed & 0xff,
      c.covered & 0xff, c.reverse & 0xff, s.mapDelete.on & 0xff, t2.on & 0xff, t2.alpha & 0xff, s8(t2.step), t2.color >>> 0,
      t2.target & 0xff, s.mapDelete.color >>> 0, s.mapFade.level & 0xff, s8(s.mapFade.step), t2.tail & 0xff,
      c.reveal & 0xff, s8(c.shakeMoveAxis), s8(c.shakeX), s8(c.shakeY), 0];
  };
  assert.equal(VECTORS.fields.length, 46);
  let replayed = 0;
  for (const c of VECTORS.cases) {
    // State 9 is armed only by Map_setFocusSmoothMove, which has no BL/B
    // caller in the binary: unreachable, and not modelled by the port.
    if (c.state === 9) continue;
    const s = new RoP2GameSession({ maps: [], sprites: [], imageDimensions: new Map(), gamePack: ROP2_PACK, clearCount: 0, rng: (lo) => lo });
    s.camFx = createRoP2CameraFx(rop2MapViewRect(c.map[0], c.map[1])); // the fresh calloc'd block
    s.cursorBlock = createCursorBlock(s.camFx);
    s.camFx.state = c.state; // what the previous map left in _iCameraState
    const frames = [tuple(s)];
    let zero = 0;
    for (let i = 0; i < VECTORS.source.cap; i += 1) {
      s.stepCameraFx();
      frames.push(tuple(s));
      if (s8(s.camFx.state) === 0 && ++zero >= 2) break;
    }
    assert.deepEqual(frames, c.frames, `map ${c.map} carried state ${c.state}`);
    replayed += 1;
  }
  assert.equal(replayed, 63);
});

/* ============================== item 6 ============================== */

test('item 6 words: the switch getters take unbounded ids; cond 13 stores at 0x36c + s8 slot', (t) => {
  if (!ELF) return t.skip('libroomofprey2.arm32 not staged');
  assert.equal(word(0x3f270), 0xe1d500d9, 'cond 0 ldrsb row');
  assert.equal(word(0x3f274), BL(0x3f274, 0x3ff28), 'cond 0 bl getSwitchChar');
  assert.equal(word(0x3fedc), 0xe7d00141, 'getSwitch ldrb [base, id asr #2] — no bound');
  assert.equal(word(0x3f2e4), 0xe5d50009, 'cond 3 ldrb id');
  assert.equal(word(0x4021c), 0xe7d101a0, 'getSwitchEnd ldrb [_switchEnd, id lsr #3] — no bound');
  assert.equal(word(0x3f338), 0xe1d500d9, 'cond 5 ldrsb id');
  assert.equal(word(0x406e0), 0xe7d101a0, 'getSwitchSelect ldrb [bank, id lsr #3] — no bound');
  assert.equal(word(0x3f49c), 0xe1d520d9, 'cond 13 ldrsb slot');
  assert.equal(word(0x3f4a8), 0xe0855002, 'cond 13 add r5,r5,slot');
  assert.equal(word(0x3f4ac), 0xe5c5336c, 'cond 13 strb [r5,#0x36c]');
  for (const [va, why] of [[0x3edbc, 'op15'], [0x3ed68, 'op16'], [0x3ef58, 'op27']]) {
    assert.equal((word(va) & 0xfff00fff) >>> 0, 0xe1d000de, `${why} @${hex(va)} ldrsb rX,[rY,#0xe]`);
  }
  assert.equal(word(0x3eddc), 0xe20330ff, 'op15 and #0xff');
  assert.equal(word(0x3f06c), 0xe1d400de, 'op47 ldrsb [+0xe]');
});

test('item 6 symbols: the port .bss view matches .dynsym exactly (addresses, sizes, no hidden symbol)', (t) => {
  if (!ELF) return t.skip('libroomofprey2.arm32 not staged');
  const S = dynsym(ELF);
  for (const r of GAMEDATA_BSS) {
    assert.deepEqual(S.get(r.name), { value: r.addr, size: r.size }, r.name);
  }
  const lo = GAMEDATA_BSS[0].addr; const last = GAMEDATA_BSS[GAMEDATA_BSS.length - 1];
  const names = new Set(GAMEDATA_BSS.map((r) => r.name));
  for (const [name, v] of S) {
    if (v.value >= lo && v.value < last.addr + last.size) assert.ok(names.has(name), `${name} @${hex(v.value)} is modelled`);
  }
});

test('item 6: out-of-bank condition ids read the neighbouring globals', () => {
  const s = unit();
  const g = s.game;
  // cond 0 row 16 → _switchChar+4 = _switchColl (bits 7:6).
  g.collSwitch = 0xc0;
  assert.equal(cond(s, 0, [16, 3]), true);
  // cond 0 row -8 → _switchChar-2 = _curMapNum low byte.
  s.mapId = 0xc0;
  assert.equal(nativeGetSwitch2((b) => rop2GameDataByte(s, 0xa1620 + b), -8), 3);
  assert.equal(cond(s, 0, [0xf8, 3]), true);
  // cond 3 ids 30/31 = the bank's top bits; id 40 = alignment padding.
  s.profile.endings[3] |= 1 << 6;
  assert.equal(cond(s, 3, [30]), true);
  assert.equal(cond(s, 3, [40]), false);
  // cond 5 id -8 → _switchKeyword-2 = _switchProfile[22]; id -4 → the
  // alignment byte 0xa15db (0).
  g.profileSwitchBytes = Array(23).fill(0); g.profileSwitchBytes[22] = 0xc0;
  assert.equal(cond(s, 5, [0xf8, 3]), true);
  assert.equal(cond(s, 5, [0xfc, 0]), true);
  // cond 7 id 96 → _switchSelect+12 = _switchNPC[0] bit 0 (row 3's low bit).
  setSwitchNpcRow(g, 3, 1);
  assert.equal(cond(s, 7, [96]), true);
  assert.equal(cond(s, 7, [88]), false, 'padding before _switchNPC');
  // cond 8 id 64 → _switchSitu+8 = _switchShowHero low byte.
  g.showHero = 1;
  assert.equal(cond(s, 8, [64]), true);
});

test('item 6: cond 13 slots outside 0..3 write the event struct; ops 15/16/27/47 read s8 operands', () => {
  const s = unit();
  assert.equal(cond(s, 13, [69, 1]), true);
  assert.equal(s.game.mapDrawEffect.on, true, 'slot 69 = [+0x3b1] (the op18 latch)');
  assert.equal(cond(s, 13, [5, 7]), true);
  assert.equal(s.effects.at(-1).unmodelled, 0x36c + 5, 'other bytes journalled by address');
  run(s, 16, [200]);
  assert.equal(s.game.heroChar, 200, 'u8(s8(200) % 100) = 200');
  run(s, 27, [200]);
  assert.equal(s.game.teamIdx, 200);
  run(s, 47, [200]);
  assert.equal(s.game.bgImageId, -56);
  assert.equal(s.effects.at(-1).resource, 'mt/IMG_M_-56', 'sprintf("%02d", -56)');
  run(s, 15, [200]);
  assert.equal(s.pendingRequest.id, 200);
});

/* ============================== item 7 ============================== */

function fakeStorage() {
  const map = new Map();
  return { map, getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k) };
}
function liveRun() {
  return {
    digitKey0: [-1, -1, -1], analogKey0: [3, -1, 2, -1], mapId: 40, mapTitleIdx: 3, miniMapIdx: 1, heroChar: 2, teamIdx: 0,
    clearCount: 0, compPercent: 12, charBytes: [], keywordBytes: [], profileSwitchBytes: [], selectBytes: [], eventBytes: [],
    npcBytes: [], doorBytes: [], passCharBytes: [], situBytes: [], eachMapSituBytes: [], keywordAccessStatus: [0, 0, 0, 2],
    listUpCharBytes: [], showHero: 0, timerRemainingMs: 0, playTimeMs: 1000, rankTimeMs: 0, timerTickTime: -1, timerTickEvtNum: -1,
    itemSlots: [130, 5], collSwitch: 1,
  };
}

test('item 7 words: ResReQ 예 = LoadGame(0); MX_sdRemove("at") before the notice; playtime pause/resume; sob memcpy', (t) => {
  if (!ELF) return t.skip('libroomofprey2.arm32 not staged');
  assert.equal(word(0x75370), 0xe1a00002, 'ResReQ @0x75370 mov r0,r2 (state 0 → 0)');
  assert.equal(word(0x75374), BL(0x75374, 0x42298), 'ResReQ @0x75374 bl GameData_LoadGame');
  assert.equal(word(0x75400), BL(0x75400, 0x2ba38), 'NewGame_selectNewGame @0x75400 bl MX_sdRemove');
  assert.equal(word(0x3fccc), 0xe3a00000, 'EventMgr_Render mov r0,#0');
  assert.equal(word(0x3fcd0), BL(0x3fcd0, 0x42f98), 'EventMgr_Render bl PlaytimePause(0) — resumes each frame');
  assert.equal(word(0x45b44), 0xe3a00001, 'QuikSave_OnMsgOpen mov r0,#1');
  assert.equal(word(0x45b48), BL(0x45b48, 0x42f98), 'QuikSave_OnMsgOpen bl PlaytimePause(1)');
  assert.deepEqual([word(0x4692c), word(0x46930)].map(hex), ['0xe3a02004', '0xe2841007'], 'memcpy(_switchEnd, sob+7, 4)');
  assert.equal(word(0x46938), BL(0x46938, 0x1d56c), 'OptMenu_ReadFile bl memcpy');
});

test('item 7: restart save without handoff; removeRunRecord keeps "ia"; Continue lands unset digits as -1', () => {
  const storage = fakeStorage();
  const live = liveRun();
  const installs = [];
  const adapter = createRoP2SavesAdapter({
    storage, publish: () => {},
    session: { saveGameState: () => live, saveItemState: () => ({ itemSlots: live.itemSlots, collSwitch: live.collSwitch }), installRunSave: (...a) => installs.push(a) },
  });
  adapter.mount();
  assert.equal(adapter.saveRun(), true);
  const before = storage.map.get('roomofprey2.save.at');
  assert.ok(adapter.loadRun({ full: false, handoff: false }), 'LoadGame(0) body');
  assert.equal(installs.length, 0, 'no map handoff on ResReQ 예');
  assert.notEqual(storage.map.get('roomofprey2.save.at'), before, 'the restart auto-save landed');
  assert.equal(adapter.removeRunRecord(), true);
  assert.equal(adapter.hasRunSave(), false, '"at" is gone before any notice');
  assert.equal(typeof JSON.parse(storage.map.get('roomofprey2.save.at')).ia, 'string', '"ia" stays on disk');
  const restored = applyLoad({}, encodeRunSave(liveRun()), { full: true });
  assert.deepEqual(restored.analogKey0, [3, -1, 2, -1]);
  assert.deepEqual(restored.digitKey0, [-1, -1, -1]);
});

test('item 7: the gameover presentation accrues play time every frame except the resume edge', () => {
  const log = [];
  const adapter = createRoP2GameOverAdapter({
    publish: () => {},
    session: {
      gameoverFlushEndings: () => log.push('flush'),
      gameoverPlayFrame: (ms) => log.push(ms),
      gameoverResolve: () => null,
      gameoverFinish: () => null,
    },
  });
  assert.equal(adapter.mount({ endingId: 3 }), true);
  let openAt = -1;
  for (let f = 1; f <= 80; f += 1) {
    const before = log.length;
    // The host pump drives ONE GameFrame_drawGameOver per admitted slice
    // through stepFrame (app.js rop2GameSlice); tick() is the display-rate
    // catch-up path and would charge several native frames per host tick.
    adapter.stepFrame(1000 / 15);
    if (openAt < 0 && adapter.status().lastEvents.includes('modal-open')) openAt = f;
    if (openAt > 0 && f === openAt + 1) assert.equal(log.slice(before).filter((x) => typeof x === 'number').length, 0, 'resume edge skipped');
  }
  assert.ok(openAt > 0, 'the modal opened');
  const played = log.filter((x) => typeof x === 'number').length;
  // [S01-06] Playtime accrues once per outer host frame (dtMs) independently of animation subframes.
  // In 80 host frames, every frame but the resume edge accrues playtime (80 - 1 = 79).
  assert.equal(played, 80 - 1, 'every frame but one');
  assert.ok(log.includes('flush'), 'the ending-bank flush ran');
});

test('item 7: importRoP2Profile replaces the ending bank (memcpy), never merges', () => {
  const s = unit();
  run(s, 70, [5]);
  const r = s.importRoP2Profile({ options: [1, 1, 1, 4, 0, 1, 0], endings: [1, 0, 0, 0] });
  assert.equal(s.hasEnding(5), false);
  assert.equal(s.hasEnding(0), true);
  assert.deepEqual(r.endingsRemoved, [5]);
  assert.deepEqual(r.endingsAdded, [0]);
});

/* ============================== item 8 ============================== */

test('item 8 words: Item_insertItem stores the u8 type; removeItemIndex masks to u8', (t) => {
  if (!ELF) return t.skip('libroomofprey2.arm32 not staged');
  assert.equal(word(0x56ee0), 0xe20440ff, '@0x56ee0 and r4,r4,#0xff');
  assert.equal(word(0x56eec), 0xe18340b2, '@0x56eec strh r4');
  assert.equal(word(0x3f040), 0xe1d400de, 'op32 ldrsb operand');
  assert.equal(word(0x3f04c), BL(0x3f04c, 0x56eb4), 'op32 bl Item_insertItem');
  assert.equal(word(0x57118), 0xe20668ff, '@0x57118 and r6,r6,#0xff0000');
});

test('item 8: the bag holds 128..199 as u8; reads/removes also accept a legacy s8 bag', () => {
  const s = unit();
  run(s, 32, [130]);
  run(s, 31, [199]);
  assert.deepEqual(s.game.itemSlots, [130, 199]);
  assert.equal(cond(s, 4, [130]), true);
  assert.deepEqual(decodeItemSave(encodeItemSave({ itemSlots: s.game.itemSlots, collSwitch: 0 })).itemSlots, [130, 199]);
  const legacy = unit();
  legacy.game.itemSlots = [-126];
  assert.equal(cond(legacy, 4, [130]), true, '& 0xff folds the legacy value');
  run(legacy, 30, [130]);
  assert.deepEqual(legacy.game.itemSlots, []);
  const imported = unit()._importRunState({ clearCount: 0, eventBytes: [], itemSlots: [5, -126] });
  assert.deepEqual(imported.itemSlots, [5, 130], 'pre-round-2 envelopes normalise to u8');
});

/* ============================== item 9 ============================== */

test('item 9 words: every map load runs initValue — occupancy := 0 BEFORE the freeAllSpr no-op; loads take slots 0..1', (t) => {
  if (!ELF) return t.skip('libroomofprey2.arm32 not staged');
  assert.equal(word(0x6104c), BL(0x6104c, 0x3fe6c), 'Map_loadMap @0x6104c bl EventMgr_setEventData');
  assert.equal(word(0x3fe88), BL(0x3fe88, 0x3e6bc), 'setEventData @0x3fe88 bl EventMgr_initValue');
  assert.equal(word(0x3e710), 0xe5c20458, 'initValue @0x3e710 strb r0,[r2,#0x458]: occupancy := 0');
  assert.equal(word(0x3e720), BL(0x3e720, 0x3e678), 'initValue @0x3e720 bl freeAllSpr');
  assert.equal(word(0x3e68c), 0xe5d43458, 'freeAllSpr @0x3e68c ldrb r3,[r4,#0x458]');
  assert.equal(word(0x3e694), 0x0a000005, 'freeAllSpr @0x3e694 beq: zero occupancy returns — handles stay live');
  assert.equal(word(0x3e6ac), 0xe5c43458, 'freeAllSpr @0x3e6ac strb: the freeing arm re-zeroes (op11 path)');
  assert.equal(word(0x3e7e8), 0xe3560001, 'loadEvtSpr @0x3e7e8 cmp r6,#1');
  assert.equal(word(0x3e7ec), 0xda000001, 'loadEvtSpr @0x3e7ec ble: counts 0/1 load, 2+ refused');
});

test('item 9: enterMap resets EvtSpr occupancy to 0 but keeps the slot records; the next op13 reuses slot 0', (t) => {
  if (!mapsFile) return t.skip('RoP2 maps.json not staged');
  const s = corpusSession();
  s.evtSprResolver = { loadable: () => true, maxFrame: () => 3 };
  // Scene 0 chunk 24 loads EvtSpr ids 23/24; scene 1 chunk 31/32 dispatches
  // op13(id 29) after the map change.
  s.loadEvtSpr(23, 0, 1, 4);
  s.loadEvtSpr(24, 0, 0, 4);
  assert.equal(s.evtSprCount, 2);
  s.enterMap(1);
  assert.equal(s.error, null);
  assert.equal(s.evtSprCount, 0, 'initValue @0x3e710 zeroes [ev+0x458] on the load frame');
  assert.deepEqual(s.evtSpr.map((slot) => slot && slot.id), [23, 24],
    'slot records survive (the freeAllSpr tail is a no-op @0x3e694)');
  assert.deepEqual(s.evtSpr.map((slot) => slot && slot.loaded), [true, true], 'handles stay live');
  const chunk31 = s.mapsById.get(1).functions.chunks.find((c) => c.id === 31);
  const op13 = decodeRoP2FunctionBytes(hexToBytes(chunk31.hex), { mapId: 1, chunkId: 31 })
    .find((f) => f.opcode === 13);
  assert.deepEqual(Array.from(op13.operands), [29, 2, 0, 4], 'corpus: scene-1 chunk-31 op13');
  s.execute({ id: 31, pc: 0, instructions: [op13] }, op13);
  assert.equal(s.evtSprCount, 1);
  assert.equal(s.evtSpr[0].id, 29, 'the freed occupancy reuses slot 0 (count*0x48 @0x3e844)');
  assert.equal(s.evtSpr[1].id, 24, 'slot 1 keeps its live handle until a second load');
  assert.equal(s.evtSprFlag, 1, 'op13 mode-0 sets [ev+0x459] @0x3e974');
});
