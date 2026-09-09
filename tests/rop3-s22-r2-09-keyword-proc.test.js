/**
 * S22-09 — KeywordMenu non-direction keys wait for the native KeyProc phase.
 *
 * KeywordMenu_KeyPressed @0x6b958 latches the key only while _iKeyCode is
 * -9999 (@0x6b984..@0x6b9a8); a direction runs pressUDLRKey(key, 0) at DOWN
 * (@0x6b9b8..@0x6baac, tail @0x6bb20). CLR/OK/tab dispatch only in
 * KeywordMenu_KeyProc @0x6cdfc: cancel @0x6cff0, OK @0x6cf6c, tab @0x6d028,
 * and each clears the latch at @0x6cf88. KeywordMenu_KeyReleased @0x6b7ec
 * clears it early, so a short press never reaches Proc.
 * TimeLine_KeyPressed @0x54180 stores the raw key and only moves for
 * -1/-2/0x32/0x38 (@0x541e8); TimeLine_KeyProc @0x59f6c runs left/right/tab/
 * CLR, so two RIGHT DOWNs before one Proc move the character column once.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';

import * as NB from '../src/render/rop3/notebook.js';
import { hostContext, fnSource } from './helpers/host-input-source.js';

function setupKeyword() {
  const kw = NB.nbKeywordOpen({ inGame: true, getSwitchKeyword: () => 1, categoryOf: () => 0 });
  const leaf = { kind: 'keyword', nb: { view: 'keyword', kw } };
  const state = { closed: 0, view: 'keyword', tabbed: 0 };
  const context = hostContext(3, {
    performance,
    canvas: { dataset: {} },
    rop3Shell: { leaf, menu: { paper: { paperMot: 0x0d } } },
    rop3NbHold: null,
    isMovingPaperMot: () => false,
    nbKeywordKey: NB.nbKeywordKey,
    nbKeywordLatchAfterPress: NB.nbKeywordLatchAfterPress,
    nbKeywordHoldFrame: NB.nbKeywordHoldFrame,
    rop3NbPublish: () => {},
    rop3CloseLeaf: () => { state.closed += 1; },
    rop3LeafLeftRight: () => { state.tabbed += 1; },
    rop3NbSetView: (_leaf, view) => { state.view = view; },
  });
  vm.runInContext(fnSource('rop3NbKey'), context);
  vm.runInContext(fnSource('rop3NbHoldStep'), context);
  vm.runInContext(fnSource('rop3NbKeyRelease'), context);
  return { kw, state, context };
}

function setupCollectionKeyword() {
  const kw = NB.nbKeywordOpen({ inGame: false, getSwitchKeyword: () => 1, categoryOf: () => 0 });
  const cs = { view: 'KeywordMenu', kw };
  const views = [];
  const context = hostContext(3, {
    performance,
    canvas: { dataset: {} },
    rop3Shell: { collection: cs },
    rop3CollHold: null,
    rop3: { startPaperMot: () => 0x11 },
    isMovingPaperMot: () => false,
    nbKeywordKey: NB.nbKeywordKey,
    nbKeywordLatchAfterPress: NB.nbKeywordLatchAfterPress,
    nbKeywordHoldFrame: NB.nbKeywordHoldFrame,
    rop3CollPublish: () => {},
    rop3CollSetView: (view) => { views.push(view); cs.view = view; },
  });
  vm.runInContext(fnSource('rop3CollKey'), context);
  vm.runInContext(fnSource('rop3CollHoldStep'), context);
  vm.runInContext(fnSource('rop3CollKeyRelease'), context);
  return { kw, cs, views, context };
}

test('S22-09 two CLR DOWNs before Proc close the keyword sheet once, at KeyProc', () => {
  const { state, context } = setupKeyword();
  assert.equal(context.rop3NbKey(-16, 'key:clr'), 'queued', 'KeyPressed latches CLR, KeyProc owns the close');
  assert.equal(state.closed, 0, 'no close at DOWN (@0x6b958)');
  assert.equal(context.rop3NbKey(-16, 'key:clr'), 'latched', 'the first pending raw key rejects the second');
  assert.equal(state.closed, 0, 'the second DOWN is not dispatched');
  context.rop3NbHoldStep(1000);
  assert.equal(state.closed, 1, 'KeywordMenu_KeyProc @0x6cff0 closes once');
  assert.equal(context.rop3NbHold, null, 'the latch clears after Proc (@0x6cf88)');
});

test('S22-09 a CLR released before Proc never reaches KeywordMenu_KeyProc', () => {
  const { state, context } = setupKeyword();
  context.rop3NbKey(-16, 'key:clr');
  context.rop3NbKeyRelease(); // KeywordMenu_KeyReleased @0x6b7ec
  context.rop3NbHoldStep(1000);
  assert.equal(state.closed, 0, 'KeyReleased clears _iKeyCode before Proc');
});

test('S22-09 OK opens the keyword detail only at Proc, and a short press is discarded', () => {
  const { state, context } = setupKeyword();
  assert.equal(context.rop3NbKey(-5, 'key:ok'), 'queued', 'KeyProc @0x6cf6c owns the detail open');
  assert.equal(state.view, 'keyword', 'no detail at DOWN');
  context.rop3NbKeyRelease();
  context.rop3NbHoldStep(1000);
  assert.equal(state.view, 'keyword', 'released before Proc: no detail');
  context.rop3NbKey(-5, 'key:ok');
  context.rop3NbHoldStep(1100);
  assert.equal(state.view, 'keyworddsc', 'sustained OK opens the detail in Proc');
});

test('S22-09 keyword directions still move at DOWN; a second DOWN is latched', () => {
  const { kw, context } = setupKeyword();
  assert.equal(context.rop3NbKey(-4, 'key:right'), 'move', 'pressUDLRKey @0x6b834 moves at DOWN');
  assert.equal(kw.mm.cur, 1);
  assert.equal(context.rop3NbKey(-4, 'key:right'), 'latched', 'KeyPressed @0x6b988 refuses a second key');
  assert.equal(kw.mm.cur, 1, 'no second move before KeyProc');
  context.rop3NbHold.t0 = 1000;
  context.rop3NbHoldStep(1400);
  assert.equal(kw.mm.cur, 1, 'no repeat before 500 ms');
  context.rop3NbHoldStep(1501);
  assert.equal(kw.mm.cur, 2, 'KeyProc @0x6cfb0 repeats after 500 ms');
});

test('S22-09 two Timeline RIGHT DOWNs before Proc move one character column', () => {
  const tl = NB.nbTimeLineOpen({ quick: false, charCurIdx: 0, timeCurIdx: 3 });
  const leaf = { kind: 'timeline', nb: { view: 'timeline', tl } };
  const context = hostContext(3, {
    performance,
    canvas: { dataset: {} },
    rop3Shell: { leaf, menu: { paper: { paperMot: 0x0d } } },
    rop3NbHold: null,
    isMovingPaperMot: () => false,
    nbTimeLineKey: NB.nbTimeLineKey,
    nbTimeLineLatchAfterPress: NB.nbTimeLineLatchAfterPress,
    nbTimeLineHoldFrame: NB.nbTimeLineHoldFrame,
    rop3NbPublish: () => {},
    rop3CloseLeaf: () => {},
    rop3LeafLeftRight: () => {},
  });
  vm.runInContext(fnSource('rop3NbKey'), context);
  vm.runInContext(fnSource('rop3NbHoldStep'), context);
  assert.equal(context.rop3NbKey(-4, 'key:right'), 'queued', 'TimeLine_KeyPressed only latches RIGHT');
  assert.equal(tl.charMenu.cur, 0, 'no move at DOWN');
  assert.equal(context.rop3NbKey(-4, 'key:right'), 'latched', 'the pending raw key rejects the second DOWN');
  assert.equal(tl.charMenu.cur, 0);
  context.rop3NbHoldStep(1000);
  assert.equal(tl.charMenu.cur, 1, 'TimeLine_KeyProc @0x59f6c moves once');
});

test('S22-09 collection KeywordMenu CLR waits for Proc and a short press is cancelled', () => {
  const { views, context } = setupCollectionKeyword();
  assert.equal(context.rop3CollKey(-16, 'key:clr'), 'queued');
  assert.deepEqual(views, [], 'no view change at DOWN');
  assert.equal(context.rop3CollKey(-16, 'key:clr'), 'latched');
  context.rop3CollHoldStep(1000);
  assert.deepEqual(views, ['main'], 'the collection KeywordMenu KeyProc closes once');

  const second = setupCollectionKeyword();
  second.context.rop3CollKey(-16, 'key:clr');
  second.context.rop3CollKeyRelease();
  second.context.rop3CollHoldStep(1000);
  assert.deepEqual(second.views, [], 'KeywordMenu_KeyReleased @0x6b7ec cancels the short press');
});
