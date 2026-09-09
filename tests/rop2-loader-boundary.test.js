import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { ROP2_PACK } from '../src/game/registry.js';

// [S01-07] Native EventMgr_tickEvent @0x3fa04:
// When an event script ends with _mapToLoad >= 0 (set by op46 @0x3f084) or
// [em+0x45a] != 0 (set by op24 @0x3efc8), tickEvent @0x3faa8-0x3fad0 requests
// LoadFrame kind 4 or 5 via LoadFrame_setLoadWhat @0x5b598 and returns 0.
// EventMgr_Render exits without painting the destination.
// Frame 1: wait is 'loader', destination map is not loaded yet (prior display retained).
// Frame 2: LoadFrame_Process @0x5b6f8 loads the destination map (changeLoadRes @0x44c2c)
// or opens the main menu (MenuFrame_OnMsgOpen).

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

test('S01-07: native EventMgr_tickEvent sets LoadFrame 4 or 5 on event completion', () => {
  const binPath = path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
  if (fs.existsSync(binPath)) {
    const buf = fs.readFileSync(binPath);
    // 0x3fab4: mov r0, #4 (kind 4: map load)
    assert.equal(buf.readUInt32LE(0x3fab4), 0xe3a00004, 'mov r0, #4');
    // 0x3fab8: bl LoadFrame_setLoadWhat
    assert.equal(buf.readUInt32LE(0x3fab8) >>> 24, 0xeb, 'bl LoadFrame_setLoadWhat (4)');
    // 0x3facc: mov r0, #5 (kind 5: main menu)
    assert.equal(buf.readUInt32LE(0x3facc), 0xe3a00005, 'mov r0, #5');
    // 0x3fad0: bl LoadFrame_setLoadWhat
    assert.equal(buf.readUInt32LE(0x3fad0) >>> 24, 0xeb, 'bl LoadFrame_setLoadWhat (5)');
  }
});

function createSession() {
  const maps = [
    {
      id: 0,
      imageId: 0,
      functions: {
        count: 2,
        chunks: [
          { id: 0, instructions: [] },
          { id: 1, instructions: [{ opcode: 46, operands: Uint8Array.from([1]), offset: 0 }] },
        ],
      },
      conditions: { count: 1, chunks: [{ id: 0, hex: '' }] },
      sprites: [],
    },
    {
      id: 1,
      imageId: 1,
      functions: {
        count: 1,
        chunks: [{ id: 0, instructions: [{ opcode: 39, operands: Uint8Array.from([10]), offset: 0 }] }],
      },
      conditions: { count: 1, chunks: [{ id: 0, hex: '' }] },
      sprites: [],
    },
    {
      id: 5,
      imageId: 5,
      functions: {
        count: 2,
        chunks: [
          { id: 0, instructions: [] },
          { id: 1, instructions: [{ opcode: 24, operands: Uint8Array.from([]), offset: 0 }] },
        ],
      },
      conditions: { count: 1, chunks: [{ id: 0, hex: '' }] },
      sprites: [],
    },
  ];
  const dims = new Map([[0, { w: 275, h: 206 }], [1, { w: 275, h: 206 }], [5, { w: 275, h: 206 }]]);
  return new RoP2GameSession({ maps, sprites: [], imageDimensions: dims, gamePack: ROP2_PACK, clearCount: 0 });
}

test('S01-07: op46 scene transition installs loader frame on frame 1, enters destination on frame 2', () => {
  const session = createSession();
  session.loadMap(0);
  assert.equal(session.mapId, 0);

  // Queue function 1 containing op46[1]
  session.funcQueue = [{ id: 1, pc: 0, instructions: [{ opcode: 46, operands: Uint8Array.from([1]), offset: 0 }] }];
  session.pump();

  // Frame 0: op46 yields, target map 1 is pending
  assert.equal(session.wait, 'yield');
  assert.equal(session.pendingMapId, 1);
  assert.equal(session.mapId, 0, 'scene 0 is still current at frame 0');

  // Frame 1: tick completes the old event script and installs LoadFrame 4
  session.effects = [];
  session.tick(50);
  assert.equal(session.wait, 'loader', 'frame 1 parks on wait: "loader"');
  assert.equal(session.pendingLoader?.kind, 4, 'pending loader kind is 4 (map load)');
  assert.equal(session.pendingLoader?.targetMapId, 1, 'target map is 1');
  assert.equal(session.mapId, 0, 'scene 0 display is retained on frame 1');
  assert.ok(
    session.effects.some((e) => e.type === 'frameBoundary' && e.owner === 'loader' && e.phase === 'retired'),
    'frame 1 emits loader frameBoundary retired'
  );
  assert.ok(!session.effects.some((e) => e.type === 'mapLoad'), 'mapLoad effect is NOT emitted on frame 1');

  // Frame 2: tick executes LoadFrame_Process -> loads scene 1 and runs its entry event
  session.effects = [];
  session.tick(50);
  assert.equal(session.mapId, 1, 'scene 1 is loaded on frame 2');
  assert.ok(
    session.effects.some((e) => e.type === 'mapLoad' && e.targetMapId === 1 && e.loadWhat === 4),
    'frame 2 emits mapLoad with targetMapId: 1 and loadWhat: 4'
  );
  assert.ok(
    session.effects.some((e) => e.type === 'mapEnter' && e.mapId === 1),
    'frame 2 emits mapEnter for scene 1'
  );
});

test('S01-07: op24 menu return installs loader frame on frame 1, emits main menu handoff on frame 2', () => {
  const session = createSession();
  session.loadMap(5);
  assert.equal(session.mapId, 5);

  // Queue function 1 containing op24
  session.funcQueue = [{ id: 1, pc: 0, instructions: [{ opcode: 24, operands: Uint8Array.from([]), offset: 0 }] }];
  session.pump();

  // Frame 0: op24 yields, ev45a is 1
  assert.equal(session.wait, 'yield');
  assert.equal(session.ev45a, 1);

  // Frame 1: tick completes the old event script and installs LoadFrame 5
  session.effects = [];
  session.tick(50);
  assert.equal(session.wait, 'loader', 'frame 1 parks on wait: "loader"');
  assert.equal(session.pendingLoader?.kind, 5, 'pending loader kind is 5 (main menu)');
  assert.ok(
    session.effects.some((e) => e.type === 'frameBoundary' && e.owner === 'loader' && e.phase === 'retired'),
    'frame 1 emits loader frameBoundary retired'
  );
  assert.ok(!session.effects.some((e) => e.type === 'mapLoad' && e.loadWhat === 5), 'menu handoff NOT emitted on frame 1');

  // Frame 2: tick executes LoadFrame_Process -> emits main menu loadWhat 5 handoff
  session.effects = [];
  session.tick(50);
  assert.equal(session.wait, null, 'wait is cleared on frame 2');
  assert.ok(
    session.effects.some((e) => e.type === 'mapLoad' && e.targetMapId === null && e.loadWhat === 5),
    'frame 2 emits mapLoad with loadWhat: 5'
  );
});
