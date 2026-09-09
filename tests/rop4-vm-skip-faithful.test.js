// Skip fast-forward timing and StopSkip ops, pinned to the native EventMgr (real Process+TickEvent under unicorn):
// one MovieSkip/TickMovie release per frame (doScript exits at @0xa0184 after an op returned 0), op20 slot @0x87a38
// and op26 @0x8b200 call StopSkip (@0x7e72c) before parking.
import test from 'node:test';
import assert from 'node:assert/strict';

import { RoP4GameSession } from '../src/game/rop4/vm-rop4.js';

const DIMS = new Map([[0, { w: 275, h: 206 }]]);

function run(funcHex, skipAt, frames = 40) {
  const map = {
    id: 920, imageId: 0, doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex: funcHex }] },
    conditions: { count: 2, chunks: [{ id: 0, hex: '' }, { id: 1, hex: '00' }] },
    strings: { count: 0, entries: [] },
  };
  const s = new RoP4GameSession({ maps: [map], sprites: [], imageDimensions: DIMS, gamePack: { id: 4 }, clearCount: 0 });
  s.loadMap(920);
  const ops = [];
  let frame = 0;
  const orig = s.execute.bind(s);
  s.execute = (e, ins) => { ops.push([frame, ins.opcode]); return orig(e, ins); };
  if (skipAt === 'pre') s.setSkipEvent(true);
  s.dispatchEvent(255, 1);
  if (skipAt === 0) s.setSkipEvent(true);
  for (let f = 1; f <= frames; f += 1) {
    if (s.wait === null && s.funcQueue.length === 0) break;
    frame = f;
    s.tick();
    if (skipAt === f) s.setSkipEvent(true);
  }
  return ops;
}

test('skip: a yield op created while draining is not released in the same frame (native [0,33],[1,33],[2,17],[2,17])', () => {
  assert.deepEqual(run('2101211111' + '11', 'pre'), [[0, 33], [1, 33], [2, 17], [2, 17]]);
});

test('skip: op17 after op16(10)+op33 runs one frame after op33, whenever the skip byte lands', () => {
  const frameOfFirst17 = (at) => run('100a21011111' + '11', at).find((o) => o[1] === 17)[0];
  const frameOf33 = (at) => run('100a21011111' + '11', at).find((o) => o[1] === 33)[0];
  for (const at of [0, 1, 2, 3]) assert.equal(frameOfFirst17(at) - frameOf33(at), 1, `skip after frame ${at}`);
  assert.deepEqual([0, 1, 2, 3].map((at) => frameOfFirst17(at)), [2, 3, 4, 5]);
});

test('op20 StopSkips: the following 5-frame wait is honoured under an entry skip flag (native [0,20],[1,16],[6,17],[6,17])', () => {
  assert.deepEqual(run('140701000410051111', 'pre'), [[0, 20], [1, 16], [6, 17], [6, 17]]);
});

test('op26 StopSkips: the skip flag is cleared when the gameover wait parks', () => {
  const map = {
    id: 920, imageId: 0, doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex: '1a' }] },
    conditions: { count: 2, chunks: [{ id: 0, hex: '' }, { id: 1, hex: '00' }] },
    strings: { count: 0, entries: [] },
  };
  const s = new RoP4GameSession({ maps: [map], sprites: [], imageDimensions: DIMS, gamePack: { id: 4 }, clearCount: 0 });
  s.loadMap(920);
  s.setSkipEvent(true);
  s.dispatchEvent(255, 1);
  assert.equal(s.wait, 'gameover');
  assert.equal(s.skipping, false);
});

test('a queued EMPTY function chunk runs the whole function bank (Interpreter::doEvent @0x9fc94, getToken @0x9fa74 returns NULL for start == end)', () => {
  const map = {
    id: 921, imageId: 0, doors: [],
    functions: { count: 2, chunks: [{ id: 0, hex: '' }, { id: 1, hex: '2101' + '11' }] },
    conditions: { count: 2, chunks: [{ id: 0, hex: '' }, { id: 1, hex: '00' }] },
    strings: { count: 0, entries: [] },
  };
  const s = new RoP4GameSession({ maps: [map], sprites: [], imageDimensions: DIMS, gamePack: { id: 4 }, clearCount: 0 });
  s.loadMap(921);
  const ops = [];
  const orig = s.execute.bind(s);
  s.execute = (e, ins) => { ops.push(ins.opcode); return orig(e, ins); };
  s.dispatchEvent(255, 1); // cond chunk 1 queues function 0 = the empty chunk
  for (let f = 0; f < 6 && (s.wait !== null || s.funcQueue.length > 0); f += 1) s.tick();
  assert.deepEqual(ops, [33, 17]);
});
