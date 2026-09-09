/** S01-07 — opcode 106 also moves the Timeline selection.
 *
 *  Native rule (guest3.arm32):
 *    EventMgr_setSwitch @0x44ee0 case 106 (0x44fd8-0x44fec) reads the two
 *      signed bytes and the unsigned data byte, then tail-calls
 *      TimeLine_setTimeLineData @0x522d8.
 *    TimeLine_setTimeLineData @0x522e8-0x522f4 stores data at
 *      _iTimeLData[char*33 + event], then @0x522fc tail-calls
 *      TimeLine_setTimeLine @0x522a8 with the same two operands.
 *    TimeLine_setTimeLine @0x522bc/0x522c4 stores them as the current
 *      character/event menu selections (globals 0xbcbe0/0xbcbe1), which
 *      TimeLine_Init @0x54e00 reads back when the menu opens.
 *  The shipped sites used here are SCR_M_05 F0 byte 219 [1,0,37] and byte
 *  223 [1,1,38].
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { RoP3GameSession } from '../src/game/rop3/vm-rop3.js';
import { ROP3_PACK } from '../src/game/registry.js';
import { decodeRoP3FunctionChunk, ROP3_GEOMETRY } from '../src/game/rop3/opcode.js';
import { nbTimeLineOpen } from '../src/render/rop3/notebook.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MAPS = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets3', 'maps.json'), 'utf8'));

const mkMap = (id) => ({
  id, imageId: 0,
  doors: [0, 0, 0, 0, 0].map(() => ({ x: 0, y: 0, eventId: null, imageIndex: -1, w: 0, h: 0, state: 0, unconfigured: false })),
  conditions: { count: 0, chunks: [] },
  functions: { count: 0, chunks: [] },
  strings: { count: 0, entries: [] },
  objects: { top: [], bottom: [], default: [] },
  sprites: [], imageResources: [],
});
const session = () => new RoP3GameSession({
  maps: [mkMap(0)], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
  gamePack: ROP3_PACK, clearCount: 0, endSections: null,
});
const execOne = (g, op, operands) => g.execute({ id: 0, pc: 0, instructions: [] }, { opcode: op, operands, offset: 0 });

test('S01-07: opcode 106 stores the TimeLine selection (shipped SCR_M_05 F0 sites)', () => {
  const scene = MAPS.scenes.find((s) => s.id === 5);
  const chunk = scene.functions.chunks.find((c) => c.id === 0);
  assert.ok(chunk, 'SCR_M_05 F0 is shipped');
  const ins = Object.values(decodeRoP3FunctionChunk(
    Uint8Array.from(Buffer.from(chunk.hex, 'hex')), { mapId: 5, chunkId: 0 }, ROP3_GEOMETRY,
  )).filter((i) => i.opcode === 106);
  assert.deepEqual(ins.map((i) => [i.byteOffset, Array.from(i.operands)]), [
    [219, [1, 0, 37]], [223, [1, 1, 38]],
  ], 'the two normal-route opcode-106 sites');

  const g = session();
  g.enterMap(0);
  g.game.timeCharCurIdx = 0;
  g.game.timeTimeCurIdx = 0;
  execOne(g, ins[0].opcode, Array.from(ins[0].operands));
  assert.deepEqual([g.game.timeCharCurIdx, g.game.timeTimeCurIdx], [1, 0], 'byte 219 selects character 1, event 0');
  execOne(g, ins[1].opcode, Array.from(ins[1].operands));
  assert.deepEqual([g.game.timeCharCurIdx, g.game.timeTimeCurIdx], [1, 1], 'byte 223 selects character 1, event 1');
  assert.deepEqual([g.game.timelineBytes[1 * 33 + 0], g.game.timelineBytes[1 * 33 + 1]], [37, 38],
    'the same opcode writes the _iTimeLData cells');
});

test('S01-07: opening the Timeline highlights the latest scripted event', () => {
  const g = session();
  g.enterMap(0);
  execOne(g, 106, [1, 0, 37]);
  execOne(g, 106, [1, 1, 38]);
  const tl = nbTimeLineOpen({ quick: false, charCurIdx: g.game.timeCharCurIdx, timeCurIdx: g.game.timeTimeCurIdx });
  assert.deepEqual([tl.charMenu.cur, tl.timeMenu.cur], [1, 1], 'TimeLine_Init @0x54e00 reads the two stored bytes');
});
