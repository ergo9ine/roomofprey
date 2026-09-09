/** Pack-3 idle frames keep the global MainFrame counter running.
 *
 *  Native MainFrame_Process @0x6e4d8 runs every frame: 0x6e4dc calls
 *  MainFrame_Get, 0x6e4e8 compares the first word with 1000, 0x6e4ec adds 1
 *  and 0x6e4f0 stores it. Only EventMgr_initTextBox @0x48bd4-@0x48bdc resets
 *  that word, from its seven event/textbox boundaries — an already-idle room
 *  frame runs no initTemp/initTextBox at all. Map_drawBgi @0x72fdc-@0x72fe8
 *  reads the same word and skips the scroll walk on odd counts, so the
 *  background ribbon advances on every even frame while the room is idle.
 *
 *  Port defect: Pack 3's endEventToIdle override reset the counter on every
 *  idle drain (postDrain(idleDrain=true) -> endEventToIdle), pinning the
 *  counter at 1 and freezing the BGI scroll. The shipped scene 21 entry chunk
 *  starts with cond 13 setBgiType(idx 2, mode 4, tint) (bytes
 *  f1 02 04 eb e7 d3 00), so the scroll is observable from the first room.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { RoP3GameSession } from '../src/game/rop3/vm-rop3.js';
import { ROP3_PACK } from '../src/game/registry.js';
import { MAP } from '../src/game/rop3/world3.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;

test('guest words: MainFrame_Process counts every frame; drawBgi walks even counts', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  const pins = [
    [0x6e4dc, 0xeb005a45, 'MainFrame_Process: bl MainFrame_Get'],
    [0x6e4e8, 0xe3530ffa, 'MainFrame_Process: cmp r3,#0x3e8'],
    [0x6e4ec, 0xe2833001, 'MainFrame_Process: add r3,r3,#1 (every Process frame)'],
    [0x6e4f0, 0xe5803000, 'MainFrame_Process: str r3,[r0]'],
    [0x72fe0, 0xe5903000, 'Map_drawBgi: ldr r3,[r0] (same counter)'],
    [0x72fe4, 0xe2133001, 'Map_drawBgi: ands r3,r3,#1'],
    [0x72fe8, 0x1a000008, 'Map_drawBgi: bne 0x73010 (odd count -> no scroll step)'],
    [0x73008, 0xe2822001, 'Map_drawBgi: add r2,r2,#1 (even count -> scroll+1)'],
    [0x7300c, 0xe1c529b2, 'Map_drawBgi: strh r2,[r5,#0x92] (BGI scroll word)'],
    [0x48bd4, 0xeb00f087, 'EventMgr_initTextBox: bl MainFrame_Get (the ONLY reset seam)'],
    [0x48bdc, 0xe5805000, 'EventMgr_initTextBox: str r5(=0),[r0]'],
  ];
  for (const [a, w, why] of pins) assert.equal(BIN.readUInt32LE(a) >>> 0, w >>> 0, `@0x${a.toString(16)}: ${why}`);
});

/** Shipped scene 21 condition chunk 0, bytes 0..6: cond 13
 *  setBgiType(idx 2, scroll mode 4, tint 0x00d3e7eb). */
const SCENE21_ENTRY_BGI = 'f10204ebe7d300';

function idleBgiSession() {
  const map = {
    id: 21, sceneId: 21, roomId: 18, imageId: 0, doors: [], sprites: [],
    header: { room: 18, b5: 37, b6: 15 },
    conditions: { count: 1, chunks: [{ id: 0, position: 0, length: SCENE21_ENTRY_BGI.length / 2, hex: SCENE21_ENTRY_BGI }] },
    functions: { count: 0, chunks: [] },
    strings: { count: 0, entries: [] },
  };
  const s = new RoP3GameSession({
    maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
  // Map_loadBgi loads "bgi/IMG_BGI_02"; the host knows its staged size.
  s.world3Hooks = { loadImage: (name) => (name === 'bgi/IMG_BGI_02' ? { w: 240, h: 400 } : null) };
  s.enterMap(21);
  return s;
}

const bgiOffset = (s) => s.world3.map[MAP.BGI_OFF] | (s.world3.map[MAP.BGI_OFF + 1] << 8);

test('an idle room keeps MainFrame_Process counting and the BGI scroll stepping', () => {
  const s = idleBgiSession();
  assert.equal(s.wait, null, 'the entry chunk is a side effect; the room is idle');
  assert.equal(s._mainFrameCount, 0, 'Map_loadMap -> initValue -> initTextBox reset @0x4a990');
  assert.equal(bgiOffset(s), 0, 'Map_loadBgi type 4 seeds the scroll word to 0');

  s.tick(50); // count 1 (odd): no scroll
  assert.equal(s._mainFrameCount, 1);
  assert.equal(bgiOffset(s), 0);
  s.tick(50); // count 2 (even): +1
  assert.equal(s._mainFrameCount, 2, 'an idle frame still ran MainFrame_Process @0x6e4ec');
  assert.equal(bgiOffset(s), 1, 'even count -> Map_drawBgi scroll step @0x73008');

  for (let i = 0; i < 6; i += 1) s.tick(50);
  assert.equal(s._mainFrameCount, 8, 'eight idle Process frames after the load');
  assert.equal(bgiOffset(s), 4, 'odd counts skip; the four even counts each stepped once');

  for (let i = 0; i < 8; i += 1) s.tick(50);
  assert.equal(s._mainFrameCount, 16, 'the counter is not re-zeroed by an idle drain');
  assert.equal(bgiOffset(s), 8, 'the scroll continues across idle frames');
});
