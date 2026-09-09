import test from 'node:test';
import assert from 'node:assert/strict';
import { projectWallHeap, wallRenderCommands, wallRenderPlan } from '../tools/rop-audit/rop1-wall-render-cpu-audit.mjs';

test('original full Break heap projection keeps signed offsets and independent sprite frames', () => {
  const b = Buffer.alloc(68); b[0] = 1; b[1] = 4; b.set([15, 14, 13, 12, 11, 10], 2);
  b[8] = 1; b.writeInt8(-5, 9); b.writeInt8(4, 10); b[11] = 2;
  b.writeInt32LE(2, 24); b.writeInt32LE(1, 52);
  assert.deepEqual(projectWallHeap(b.toString('hex')), { debrisActive: true, selected: 4, counters: [15, 14, 13, 12, 11, 10],
    hammerSeq: 1, shakeX: -5, shakeY: 4, shakeRemaining: 2, debrisFrame: 2, hammerFrame: 1 });
  assert.throws(() => projectWallHeap(b.subarray(0, 12).toString('hex')));
});

test('wall owner probe brackets key and process with read-only allocation-bounded observations', () => {
  const plan = wallRenderPlan(), commands = wallRenderCommands(plan);
  assert.equal(plan.reduce((n, p) => n + p.frames, 1), 25);
  assert.equal(commands.filter(c => c.frame).length, 25);
  assert.equal(commands.filter(c => c.call === 'MainFrame_Render').length, 25);
  assert.equal(commands.filter(c => c.call === 'MainFrame_Process').length, 25);
  assert.equal(commands.some(c => c.write || c.call === 'MiniGame_Process'), false);
  for (const [i, c] of commands.entries()) {
    if (c.call === 'MainFrame_KeyPressed') {
      assert.equal(commands[i - 1].read_heap.size, 68);
      assert.equal(commands[i + 1].read_heap.size, 68);
    }
    if (c.read_heap) assert.deepEqual(c.read_heap, { symbol: '_iIDMiniBreak', allocation_size: 68, size: 68 });
  }
});
