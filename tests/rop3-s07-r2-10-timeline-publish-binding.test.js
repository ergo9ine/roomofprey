/**
 * S07-R2-10: opening TimeLine must not require a host-only publisher binding.
 *
 * TimeLine_OnMsgOpen @0x54ef4 (@0x54f08 increments the counter, @0x54fac sets
 * paper 9) does not call the port's rop3NbPublish. C14 in
 * tests/app-rop3-host.test.js extracts rop3OpenLeaf without that binding.
 * The publication seam is optional: production still publishes when the
 * function exists, and the extraction opens the leaf instead of throwing.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { runInNewContext } from 'node:vm';

import { incTimeLCntRoP3 } from '../src/game/rop3/saves3.js';

test('S07-R2-10: extracted rop3OpenLeaf(timeline) does not throw when rop3NbPublish is unbound', () => {
  const source = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  const start = source.indexOf('    function rop3OpenLeaf(');
  const end = source.indexOf('    /** Same-tab key', start);
  assert.ok(start >= 0 && end > start, 'rop3OpenLeaf slice located');
  const game = { itemSlots: [], invenCnt: 29, timeLCnt: 29, swMissionBytes: [0, 0, 0], timeCharCurIdx: 0, timeTimeCurIdx: 0 };
  const shell = { leaf: null };
  const open = runInNewContext(`${source.slice(start, end)}\nrop3OpenLeaf;`, {
    canvas: { dataset: {} },
    rop3: { session: { game, world3: { cur: new Uint8Array(0x26) } } },
    rop3Shell: shell,
    incTimeLCntRoP3,
    rop3TimelineCursorDsc: () => 0,
    getTimeLineDsc() {},
    rop3ShellCatalog: () => null,
    nbTimeLineOpen: () => ({}),
    createPaperMachine: () => ({ changePaperState() {} }),
    rop3OptionCells: () => [],
    ROP3_LEAF_NATIVE: {},
    PAPER_OPEN_MOTIONS: {},
  });
  assert.equal(open('timeline', { fromMenu: true }), 'leaf:timeline');
  assert.equal(game.timeLCnt, 30, 'TimeLine_OnMsgOpen @0x54f08 still increments');
  assert.equal(shell.leaf.nb.view, 'timeline');
});
