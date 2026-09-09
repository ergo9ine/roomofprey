/**
 * RoP1: 홀 (map 7) -> 계단 (map 13) must end with the stairs VISIBLE.
 *
 * Live report 2026-09-20 ("4층에서 계단으로 이동하나 화면 블랙으로만 나옴") after
 * 11730cd kept a black hold (_screenAlpha 0) across enterMap. The real scripts
 * (public/assets/maps.json, decoded with decodeFunctionChunk):
 *   map 7  chunk 16: 47(1,5) 25(13)   - exit fade to black, then the map change
 *   map 13 chunk 7 : 45(5,0) 28       - cover-in wipe; never steps _screenAlpha
 * so nothing after the map change clears the screen alpha: the map change itself
 * must (the certified behaviour). This pins that with the real chunk bytes.
 *
 * HARD RULE: never opens images; judges by snapshot state and overlay luminance.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { GameSession } from '../src/game/vm.js';
import { decodeFunctionChunk } from '../src/game/script.js';
import { overlayForSnapshot } from '../src/render/scene.js';

const HALL_EXIT_HEX = '2f0105190d'; // 47(1,5) 25(13)
const STAIRS_ENTRY_HEX = '2d05001c'; // 45(5,0) 28

function synthMap({ id, conds = ['01'], funcs = [''], imageId = 0 }) {
  return {
    id, imageId, doors: [],
    conditions: { chunks: conds.map((h, i) => ({ id: i, hex: h })) },
    functions: { chunks: funcs.map((h, i) => ({ id: i, hex: h })) },
    strings: { entries: [] },
  };
}

function opcodesOf(hex) {
  return decodeFunctionChunk(Uint8Array.from(Buffer.from(hex, 'hex')), { mapId: 0, chunkId: 0 })
    .map((x) => `${x.opcode}(${Array.from(x.operands ?? []).join(',')})`).join(' ');
}

/** Mean luminance of a grey-180 scene under the snapshot's screen overlay. */
function meanLuminance(snap) {
  const ov = overlayForSnapshot(snap);
  if (!ov || !(ov.opacity > 0)) return 180;
  const a = Math.min(1, Math.max(0, ov.opacity));
  return Math.round(180 * (1 - a));
}

test('the real hall/stairs chunks say what they say', () => {
  const maps = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', import.meta.url), 'utf8')).maps;
  const hall = maps.find((m) => m.id === 7);
  const stairs = maps.find((m) => m.id === 13);
  assert.equal(hall.name, '홀');
  assert.equal(stairs.name, '계단');
  assert.equal(hall.functions.chunks[16].hex, HALL_EXIT_HEX);
  assert.equal(stairs.functions.chunks[7].hex, STAIRS_ENTRY_HEX);
  assert.equal(opcodesOf(HALL_EXIT_HEX), '47(1,5) 25(13)');
  assert.equal(opcodesOf(STAIRS_ENTRY_HEX), '45(5,0) 28()');
});

test('홀 -> 계단: exit fade reaches black, the map change clears the overlay, the cover-in reveals the stairs', () => {
  const session = new GameSession({
    mapsJson: { maps: [synthMap({ id: 7, funcs: ['', HALL_EXIT_HEX] }), synthMap({ id: 13, funcs: ['', STAIRS_ENTRY_HEX] })] },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 275, h: 206 } },
  });

  session.loadMap(7);
  assert.equal(session.snapshot().wait, 'fade', 'the hall exit starts with the 47(1,5) fade');

  let guard = 0;
  let lastHall = null;
  while (session.snapshot().mapId === 7) {
    lastHall = session.snapshot();
    session.tick();
    if (++guard > 1000) assert.fail('hall exit fade never reached the map change');
  }
  assert.equal(lastHall.alpha, 0, 'the exit fade settles at alpha 0 (black) before 25(13)');
  assert.equal(meanLuminance(lastHall), 0);

  const boundary = session.snapshot();
  assert.equal(boundary.mapId, 13);
  assert.equal(boundary.alpha, -1, 'the map change clears _screenAlpha (no black hold into a map without 47(0)/46(0))');
  assert.equal(boundary.black, false);
  assert.equal(boundary.mapEffect?.kind, 'coverIn', 'the stairs entry is the 45(5,0) cover-in wipe');

  guard = 0;
  while (session.snapshot().wait === 'mapEffect') {
    session.tick();
    if (++guard > 5000) assert.fail('cover-in never finished');
  }
  const settled = session.snapshot();
  assert.equal(settled.mapId, 13);
  assert.equal(settled.mapEffect, null, 'the cover-in completes');
  assert.equal(settled.alpha, -1, 'no screen overlay remains after the cover-in');
  assert.equal(overlayForSnapshot(settled), null, 'the renderer paints no black fill over the stairs');
  assert.equal(meanLuminance(settled), 180, 'the stairs room is visible at full brightness');
});
