/**
 * S07-R2-07: Collection keyword OK and cancel bypass the native pending-key/Process boundary.
 *
 * Native reference:
 * - KeywordMenu_KeyPressed @0x6b958:
 *   Accepts a press only when _iKeyCode == -9999. Stores key and timestamp.
 *   -5 (OK) and -16 (CLR) perform no immediate screen transition.
 * - KeywordMenu_KeyReleased @0x6b7ec:
 *   Writes -9999 to _iKeyCode and clears timestamp to 0.
 * - KeywordMenu_Proc @0x6d0a0 -> KeywordMenu_KeyProc @0x6cdfc:
 *   Runs during Process before Render.
 *   -16 -> KeywordMenu_KeyClear (returns to CollMain);
 *   -5 / ASCII '5' -> if count > 0, KeywordDscMenu_OnMsgOpen;
 *   empty -9999 returns immediately.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { hostContext, fnSource } from './helpers/host-input-source.js';
import * as NB from '../src/render/rop3/notebook.js';

function setupKeywordCollectionContext() {
  const kw = NB.nbKeywordOpen({ inGame: false, getSwitchKeyword: () => 1, categoryOf: () => 0 });
  const coll = NB.nbCollCreate();
  NB.nbCollOpen(coll, true, { char: 0, ending: 0, keyword: 0 });
  const cs = {
    view: 'KeywordMenu',
    kw,
    coll,
    bag: [],
    cashRec: { cash: [0, 0, 0, 0, 0], collItem: [] },
  };

  const viewsVisited = [];
  const context = hostContext(3, {
    performance,
    rop3Shell: { collection: cs },
    rop3CollHold: null,
    rop3NbHold: null,
    rop3Mini: null,
    rop3: { startPaperMot: () => 0x11, session: { game: {} } },
    isMovingPaperMot: () => false,
    nbKeywordKey: NB.nbKeywordKey,
    nbKeywordLatchAfterPress: NB.nbKeywordLatchAfterPress,
    nbKeywordHoldFrame: NB.nbKeywordHoldFrame,
    nbCollKey: NB.nbCollKey,
    nbCollOpen: NB.nbCollOpen,
    rop3CollSetView: (v) => {
      viewsVisited.push(v);
      cs.view = v;
    },
    rop3CollPublish: () => {},
    rop3CloseCollection: () => 'closed',
    rop3WallNow: () => 1000,
  });

  vm.runInContext(fnSource('rop3CollKey'), context);
  vm.runInContext(fnSource('rop3CollHoldStep'), context);
  vm.runInContext(fnSource('rop3CollKeyRelease'), context);

  return { context, cs, viewsVisited };
}

test('S07-R2-07: Quick OK followed by release before Process does NOT open keyword detail', () => {
  const { context, cs, viewsVisited } = setupKeywordCollectionContext();

  // Press OK (-5)
  const res = context.rop3CollKey(-5, 'key:OK');
  assert.equal(res, 'queued', 'Pressing OK must latch queued key without opening screen');
  assert.equal(cs.view, 'KeywordMenu', 'View must remain KeywordMenu immediately after key press');
  assert.equal(viewsVisited.length, 0, 'rop3CollSetView must not be called on key press');

  // Release OK before Process
  context.rop3CollKeyRelease();
  assert.equal(context.rop3CollHold, null, 'rop3CollKeyRelease must clear hold');

  // Process runs (rop3CollHoldStep)
  context.rop3CollHoldStep(1050);
  assert.equal(cs.view, 'KeywordMenu', 'View must remain KeywordMenu when released before Process');
  assert.equal(viewsVisited.length, 0, 'No screen change must occur');
});

test('S07-R2-07: Held OK across Process opens keyword detail (keyworddsc)', () => {
  const { context, cs, viewsVisited } = setupKeywordCollectionContext();

  // Press OK (-5)
  const res = context.rop3CollKey(-5, 'key:OK');
  assert.equal(res, 'queued');
  assert.equal(cs.view, 'KeywordMenu');

  // Process runs while key is still held
  context.rop3CollHoldStep(1050);
  assert.equal(cs.view, 'keyworddsc', 'Held OK must open keyworddsc at Process');
  assert.deepEqual(viewsVisited, ['keyworddsc']);
});

test('S07-R2-07: Quick CLR followed by release before Process does NOT exit to collection main', () => {
  const { context, cs, viewsVisited } = setupKeywordCollectionContext();

  // Press CLR (-16)
  const res = context.rop3CollKey(-16, 'key:CLR');
  assert.equal(res, 'queued', 'Pressing CLR must latch queued key without opening screen');
  assert.equal(cs.view, 'KeywordMenu');
  assert.equal(viewsVisited.length, 0);

  // Release CLR before Process
  context.rop3CollKeyRelease();
  assert.equal(context.rop3CollHold, null);

  // Process runs
  context.rop3CollHoldStep(1050);
  assert.equal(cs.view, 'KeywordMenu', 'View must remain KeywordMenu when released before Process');
  assert.equal(viewsVisited.length, 0);
});

test('S07-R2-07: Held CLR across Process returns to collection main', () => {
  const { context, cs, viewsVisited } = setupKeywordCollectionContext();

  // Press CLR (-16)
  const res = context.rop3CollKey(-16, 'key:CLR');
  assert.equal(res, 'queued');
  assert.equal(cs.view, 'KeywordMenu');

  // Process runs while key is still held
  context.rop3CollHoldStep(1050);
  assert.equal(cs.view, 'main', 'Held CLR must return to main at Process');
  assert.deepEqual(viewsVisited, ['main']);
});

test('S07-R2-07: Second key is rejected while a key is latched', () => {
  const { context, cs } = setupKeywordCollectionContext();

  // Press OK (-5)
  context.rop3CollKey(-5, 'key:OK');
  assert.notEqual(context.rop3CollHold, null);

  // Second key press (e.g. DOWN -2) while OK is latched
  const res2 = context.rop3CollKey(-2, 'key:down');
  assert.equal(res2, 'latched', 'Second key must be rejected while key is latched');
  assert.equal(cs.kw.mm.cur, 0, 'Cursor must not move on rejected key');
});
