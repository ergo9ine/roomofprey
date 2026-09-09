/** Pack-4 native-parity pins - the GameData readers behind host.game the Timeline / MiniMap / ColEnd / Mission frames call
 *  (src/game/rop4/collect4.js): the in-game DGame cells come from the running VM state, the bit banks follow SetBitSwitch / Set2BitSwitch,
 *  and the two all-complete chains (GameData::SetMiniMapSwitch @0x92dfc -> mission 19, SetSwitchEnd @0x92f7c -> mission 22) arm
 *  SetMissionSwitch exactly once the last field is set. The frames themselves are replayed against the shipped ARM code by
 *  tests/rop4-parity-notebook-{minimap,timeline,colend,mission}.test.js. */
import test from 'node:test';
import assert from 'node:assert/strict';

import { createCollectGame } from '../src/game/rop4/collect4.js';
import { RoP4GameSession } from '../src/game/rop4/vm-rop4.js';
import { decodeRoP4Function } from '../src/game/rop4/scenario.js';
import { emptyCommonLanes4, getBit4, get2Bit4, ROP4_MINIMAP_GATING } from '../src/game/rop4/common4.js';

test('the Timeline cells come from the VM state when one is bound (passChar4 words, timeSwitches4, timelineSel4 = raw [gd+0x187c column, gd+0x187d row])', () => {
  const g = { passChar4: new Array(165).fill(-1), timeSwitches4: [1, 0, 1, 0, 1], timelineSel4: [7, 3], saveByte4: 0xfe };
  g.passChar4[12] = 34;
  const game = createCollectGame({ vm: () => g });
  assert.equal(game.getTimeLineWord(12), 34);
  assert.equal(game.getTimeLineWord(13), -1);
  assert.deepEqual([0, 1, 2, 3, 4, 5, 255].map((t) => game.getSwitchTimeCharOn(t)), [1, 0, 1, 0, 1, 0, 0]); // GetSwitchTimeCharOn @0x901fc: tab > 4 reads locked
  assert.deepEqual(game.getTimeLineSelect(), { row: 3, col: 7 }); // [1] = gd+0x187d = row (@0xcb478), [0] = gd+0x187c = column (@0xcb47c)
  assert.equal(game.getSaveByte4(), -2); // ldrsb [gd, #0x187e]
});

// P4-C23 (NBMM-001 / F-T1): op120 stores SetTimeLineData @0x90fa4 at cell 5*token1+token0 and SetTimeLineSelect @0x90f8c
// latches [gd+0x187c] := token0, [gd+0x187d] := token1. Timeline::UI_OnSpriteEndFrame reads [gd+0x187d] as ROW @0xcb478 and
// [gd+0x187c] as COLUMN @0xcb47c (cursor = 5*row + column @0xcb484-0xcb48c). The live reader must agree with that cell.
const DIMS = new Map([[0, { w: 275, h: 206 }]]);
function op120Session() {
  const map = { id: 920, imageId: 0, doors: [], functions: { count: 1, chunks: [{ id: 0, hex: '11' }] },
    conditions: { count: 2, chunks: [{ id: 0, hex: '' }, { id: 1, hex: '00' }] }, strings: { count: 0, entries: [] } };
  const s = new RoP4GameSession({ maps: [map], sprites: [], imageDimensions: DIMS, gamePack: { id: 4 }, clearCount: 0 });
  s.loadMap(920);
  s.dispatchEvent(255, 1);
  return s;
}
function runOp120(s, b) {
  const ins = decodeRoP4Function(`78${b.map((x) => (x & 0xff).toString(16).padStart(2, '0')).join('')}`, { mapId: 920, chunkId: 0 });
  const e = { id: 0, pc: 0, instructions: ins };
  s.funcQueue.push(e);
  s.execute(e, ins[0]);
}

test('op120 -> live reader: the latch names the cell SetTimeLineData wrote', () => {
  const s = op120Session();
  runOp120(s, [0x01, 0x0b, 0x15, 0x00]); // shipped scene 4 fn0 +665: token0 1, token1 11, value 21
  assert.deepEqual(s.game.timelineSel4, [1, 11]); // raw [gd+0x187c, gd+0x187d]
  assert.equal(s.game.passChar4[56], 21); // 5*11 + 1
  const live = createCollectGame({ vm: () => s.game });
  assert.deepEqual(live.getTimeLineSelect(), { row: 11, col: 1 });
  const { row, col } = live.getTimeLineSelect();
  assert.equal(5 * row + col, 56);
  assert.equal(live.getTimeLineWord(56), 21);
  for (const [token0, token1, cursor] of [[1, 20, 101], [1, 23, 116], [0, 4, 20], [4, 32, 164], [3, 3, 18]]) {
    const t = op120Session();
    runOp120(t, [token0, token1, 7, 0]);
    const g = createCollectGame({ vm: () => t.game });
    const sel = g.getTimeLineSelect();
    assert.equal(5 * sel.row + sel.col, cursor, `token0 ${token0} token1 ${token1}`);
    assert.equal(g.getTimeLineWord(cursor), 7);
  }
});

test('without a VM the standalone cells answer (the oracle seeds gd directly)', () => {
  const game = createCollectGame({});
  assert.equal(game.getTimeLineWord(0), -1);
  assert.deepEqual(game.getTimeLineSelect(), { row: 0, col: 0 });
  game.gd.timeLine[5] = 9;
  assert.equal(game.getTimeLineWord(5), 9);
  assert.equal(game.getTimeLineWord(500), 0);
});

test('SetMiniMapSwitch: ids above 0x4a drop, the 33 gating rooms arm mission 19 once', () => {
  const lanes = emptyCommonLanes4();
  const log = [];
  const game = createCollectGame({ lanes, log: (...e) => log.push(e) });
  game.setMiniMapSwitch(0x4b, 1);
  assert.equal(getBit4(lanes.miniMap, 0x4b), 0);
  assert.equal(ROP4_MINIMAP_GATING.length, 33);
  for (const r of ROP4_MINIMAP_GATING.slice(0, -1)) game.setMiniMapSwitch(r, 1);
  assert.equal(log.some((e) => e[0] === 'SetMissionSwitch'), false);
  game.setMiniMapSwitch(ROP4_MINIMAP_GATING.at(-1), 1);
  assert.deepEqual(log.filter((e) => e[0] === 'SetMissionSwitch'), [['SetMissionSwitch', 0x13, 1]]);
  assert.equal(game.getMissionSwitch(0x13), 1);
});

test('SetSwitchEnd: the 2-bit field takes the value, all 40 non-zero arm mission 22', () => {
  const lanes = emptyCommonLanes4();
  const log = [];
  const game = createCollectGame({ lanes, log: (...e) => log.push(e) });
  game.setSwitchEnd(40, 1); // above 39: dropped
  assert.equal(game.getSwitchEnd(0), 0);
  for (let i = 0; i < 39; i += 1) game.setSwitchEnd(i, 1);
  assert.equal(game.getSwitchEnd(5), 1);
  assert.equal(log.some((e) => e[0] === 'SetMissionSwitch'), false);
  game.setSwitchEnd(39, 1);
  assert.deepEqual(log.filter((e) => e[0] === 'SetMissionSwitch'), [['SetMissionSwitch', 22, 1]]);
  game.setSwitchEnd(3, 2); // seen: stays non-zero
  assert.equal(get2Bit4(lanes.endings, 3), 2);
});

test('GetCountEnableMissionLevel lists the ids of a group (0..2) or all 24 ids (level > 2)', () => {
  const game = createCollectGame({});
  const groupOf = (i) => i % 3;
  assert.equal(game.getCountEnableMissionLevel(3, groupOf), 24);
  assert.deepEqual([0, 1, 23].map((k) => game.missionListAt(k)), [0, 1, 23]);
  assert.equal(game.getCountEnableMissionLevel(1, groupOf), 8);
  assert.deepEqual([0, 1, 7].map((k) => game.missionListAt(k)), [1, 4, 22]);
});
