/**
 * S13-03: a hit during a running Break chip burst moves only its anchor,
 * keeping the frame counter; every burst lasts exactly three Renders.
 * Native: MiniGame_KeyProc 0x549c0..0x549d8 sets Break[0]=1 only when
 * Break[0]==0 (and 0x54ce0..0x54d04 only when motion<=3); no KeyProc
 * instruction writes the burst frame field Break+0x18. MiniGame_Render
 * 0x55730..0x557dc draws frames 0,1,2 and clears Break[0]=0, Break+0x18=0
 * at frame>=3. A hit that fully breaks the wall (motion 4) starts no
 * burst and does not move a running one.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { loadSprites } from '../src/resources/sprites.js';
import {
  buildWallDrawList,
  createWallVisual,
  wallVisualAdvanceAfterPaint,
  wallVisualOnHit,
} from '../src/minigames/wall.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const sprites = loadSprites(JSON.parse(readFileSync(join(ROOT, 'public', 'assets', 'sprites.json'), 'utf8')));
const wallEntry = sprites.get('s/_SPR_M_0_00');
const hammerEntry = sprites.get('s/_SPR_M_0_01');

function draw(visual, selected = 0) {
  return buildWallDrawList({
    counters: [1, 1, 0, 0, 0, 0], selected, visual, wallEntry, hammerEntry,
  });
}

test('S13-03: hit during a running burst moves anchor, keeps frame (3 frames total)', () => {
  let v = createWallVisual();
  // OK on wall 0: burst starts at frame 0.
  v = wallVisualOnHit(v, { newMotion: 1, cell: 0 });
  let dl = draw(v, 0);
  assert.equal(dl.debris?.frame, 0, 'first render draws frame 0');
  // BUILD: debris origin must be on cell 0.
  v = wallVisualAdvanceAfterPaint(v);
  assert.equal(v.debrisFrame, 1);
  assert.equal(v.debrisCell, 0);
  // Second render, no hit: frame 1 on wall 0.
  dl = draw(v, 0);
  assert.equal(dl.debris?.frame, 1, 'second render draws frame 1');
  v = wallVisualAdvanceAfterPaint(v);
  assert.equal(v.debrisFrame, 2);
  // OK on wall 1 (no hammer advance needed for debris count): frame 2 on wall 1.
  v = wallVisualOnHit(v, { newMotion: 1, cell: 1 });
  assert.equal(v.debrisFrame, 2, 'second hit must keep frame 2, not restart to 0');
  assert.equal(v.debrisCell, 1, 'burst moves to the struck wall');
  assert.equal(v.debrisActive, true);
  dl = draw(v, 1);
  assert.equal(dl.debris?.frame, 2, 'third render draws frame 2 on wall 1');
  v = wallVisualAdvanceAfterPaint(v);
  assert.equal(v.debrisActive, false, 'burst ends after frame 2');
  dl = draw(v, 1);
  assert.equal(dl.debris, null, 'no chips after the third frame');
});

test('S13-03: a breaking hit (motion 4) does not move a running burst', () => {
  let v = createWallVisual();
  v = wallVisualOnHit(v, { newMotion: 1, cell: 0 });
  v = wallVisualAdvanceAfterPaint(v);
  assert.equal(v.debrisCell, 0);
  v = wallVisualOnHit(v, { newMotion: 4, cell: 1 });
  assert.equal(v.debrisCell, 0, 'motion-4 hit keeps the burst on wall 0');
  assert.equal(v.debrisFrame, 1, 'motion-4 hit keeps the frame');
  assert.equal(v.debrisActive, true);
});
