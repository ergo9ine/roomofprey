/** Pack-4 native-parity pins - Timeline (frame 14): scripted sessions of the SHIPPED frame under Unicorn
 *  (tools/rop-audit/rop4-notebook-b-cpu.py `tl_*` -> tests/fixtures/rop4-parity-notebook-b/frames-tl_*.json) replayed frame by frame against
 *  src/ui/rop4/frames/timeline.js: draw list, requests (ChangeFrame / PlaySound) and UI component state.
 *
 *  P4-C23 (NBMM-001 / F-T1): the first block replays the native frames with the standalone gd seed; the second block runs op120 for real
 *  on a pack-4 VM, binds collect4's live seam into the same oracle host, and asserts the frame reads the cell SetTimeLineData @0x90fa4
 *  wrote. The latch op120 stores is raw DGame order [gd+0x187c, gd+0x187d] (SetTimeLineSelect @0x90f8c); UI_OnSpriteEndFrame reads
 *  [gd+0x187d] as ROW @0xcb478 and [gd+0x187c] as COLUMN @0xcb47c. */
import test from 'node:test';
import assert from 'node:assert/strict';

import { fixturesB, replayB, reportBad } from './helpers/rop4-notebook-b-host.js';
import { RoP4GameSession } from '../src/game/rop4/vm-rop4.js';
import { decodeRoP4Function } from '../src/game/rop4/scenario.js';
import { createCollectGame } from '../src/game/rop4/collect4.js';

const docs = fixturesB('tl_');
assert.ok(docs.length > 0, 'no frames-tl_*.json fixtures: run tools/rop-audit/rop4-notebook-b-cpu.py "tl_*"');

for (const doc of docs) {
  test(`${doc.scenario}: native frames replayed frame by frame`, () => {
    assert.deepEqual(reportBad(replayB(doc)), []);
  });
}

const DIMS = new Map([[0, { w: 275, h: 206 }]]);
const synth = () => ({ id: 920, imageId: 0, doors: [], functions: { count: 1, chunks: [{ id: 0, hex: '11' }] },
  conditions: { count: 2, chunks: [{ id: 0, hex: '' }, { id: 1, hex: '00' }] }, strings: { count: 0, entries: [] } });

for (const doc of docs) {
  const [col, row] = doc.meta.gd['0x187c'];          // the oracle's raw bytes gd+0x187c, gd+0x187d
  const cell = 5 * row + col;
  if (cell >= 165) continue;                          // tl_open_sel_oob: op120 cannot write cell 204 (the VM halts fail-closed)
  test(`${doc.scenario}: op120 (SetTimeLineData @0x90fa4 -> SetTimeLineSelect @0x90f8c) -> live VM -> the same native sheet`, () => {
    const b = doc.meta.gd['0x16b8'];
    const words = Array.from({ length: 165 }, (_, i) => (((b[2 * i] | (b[2 * i + 1] << 8)) << 16) >> 16));
    const s = new RoP4GameSession({ maps: [synth()], sprites: [], imageDimensions: DIMS, gamePack: { id: 4 }, clearCount: 0 });
    s.loadMap(920);
    s.dispatchEvent(255, 1);
    s.game.passChar4 = words.slice();
    s.game.timeSwitches4 = [...doc.meta.gd['0x58']];
    const v = words[cell];                             // rewrite the oracle's own word: the VM image stays equal to the oracle's gd
    const ins = decodeRoP4Function(`78${[col, row, v & 0xff, (v >> 8) & 0xff].map((x) => x.toString(16).padStart(2, '0')).join('')}`, { mapId: 920, chunkId: 0 });
    const e = { id: 0, pc: 0, instructions: ins };
    s.funcQueue.push(e);
    s.execute(e, ins[0]);
    assert.deepEqual(s.game.timelineSel4, [col, row]);
    assert.deepEqual(s.game.passChar4, words);
    const live = createCollectGame({ vm: () => s.game });
    const game = { getTimeLineSelect: live.getTimeLineSelect, getTimeLineWord: live.getTimeLineWord, getSwitchTimeCharOn: live.getSwitchTimeCharOn };
    assert.deepEqual(reportBad(replayB(doc, { game })), []);
  });
}
