/**
 * Tests for Surface S22 findings:
 * - S22-05: Notebook touch arrows latch direction repeat; collection directions use native latch.
 *   Native: MainFrame_PointRelease @0x6dae4, MainFrame_ElementPointReleaseXY @0x6e2dc,
 *           KeywordMenu_KeyPressed @0x6b958, KeywordMenu_KeyProc @0x6cdfc, KeywordMenu_KeyReleased @0x6b7ec.
 * - S22-06: Unmapped browser key releases do not cancel active notebook or room directions.
 *   Native: MainActivity.toWipiKey (DEX 0x3d634), MainActivity.dispatchKeyEvent (DEX 0x3d574),
 *           MainFrame_KeyReleased @0x6dab0, GameFrame_KeyReleased @0x511fc, KeywordMenu_KeyReleased @0x6b7ec.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { hostContext, fnSource, listenerSource, invoke } from './helpers/host-input-source.js';
import { RoP3GameSession } from '../src/game/rop3/vm-rop3.js';
import * as NB from '../src/render/rop3/notebook.js';

test('S22-05: notebook touch arrow down latches direction repeat, ignores double DOWN, repeats past 500ms, releases on pointerup', () => {
  // KeywordMenu_KeyPressed @0x6b958 only accepts when _iKeyCode == -9999, stamps _lMouseCTime
  // KeywordMenu_KeyProc @0x6cdfc repeats after 500 ms; MainFrame_PointRelease @0x6dae4 calls KeywordMenu_KeyReleased @0x6b7ec
  const kw = NB.nbKeywordOpen({ inGame: true, getSwitchKeyword: () => 1, categoryOf: () => 0 });
  const leaf = { kind: 'keyword', nb: { view: 'keyword', kw } };
  const context = hostContext(3, {
    performance,
    rop3Shell: { leaf },
    rop3NbHold: null,
    rop3CollHold: null,
    rop3Mini: null,
    isMovingPaperMot: () => false,
    nbKeywordKey: NB.nbKeywordKey,
    nbKeywordLatchAfterPress: NB.nbKeywordLatchAfterPress,
    nbKeywordHoldFrame: NB.nbKeywordHoldFrame,
    rop3NbPublish: () => {},
  });
  vm.runInContext(fnSource('rop3NbKey'), context);
  vm.runInContext(fnSource('rop3NbHoldStep'), context);
  vm.runInContext(fnSource('rop3NbKeyRelease'), context);
  vm.runInContext(fnSource('rop3DeliverTouchUp'), context);

  // Initial touch arrow tap (via: 'tap:15009')
  const out1 = context.rop3NbKey(-2, 'tap:15009');
  assert.equal(out1, 'move');
  assert.notEqual(context.rop3NbHold, null, 'S22-05: touch arrow down must create rop3NbHold latch');
  assert.equal(context.rop3NbHold.key, -2);
  assert.equal(context.rop3NbHold.view, 'keyword');
  assert.equal(kw.mm.cur, 7, 'first press moves cursor by 7');

  // Second press while latched is rejected as 'latched'
  const out2 = context.rop3NbKey(-2, 'tap:15009');
  assert.equal(out2, 'latched', 'KeywordMenu_KeyPressed @0x6b988 ignores DOWN while latched');
  assert.equal(kw.mm.cur, 7, 'cursor did not move on rejected press');

  // Hold step before 500 ms does not repeat
  context.rop3NbHold.t0 = 1000;
  context.rop3NbHoldStep(1400);
  assert.equal(kw.mm.cur, 7, 'no repeat before 500 ms (0x1f4)');

  // Hold step after 500 ms repeats every frame
  context.rop3NbHoldStep(1501);
  assert.equal(kw.mm.cur, 14, 'KeywordMenu_KeyProc @0x6cfb0 repeats at >500 ms');
  context.rop3NbHoldStep(1550);
  assert.equal(kw.mm.cur, 21, 'KeywordMenu_KeyProc repeats on subsequent frame');

  // Tracked touch release clears hold
  const delivered = context.rop3DeliverTouchUp({ id: 1 });
  assert.equal(delivered, true);
  assert.equal(context.rop3NbHold, null, 'MainFrame_PointRelease clears hold');

  // Subsequent frame does not repeat
  context.rop3NbHoldStep(1600);
  assert.equal(kw.mm.cur, 21, 'cursor remains at 21 after lift');
});

test('S22-05: collection KeywordMenu direction latches, repeats past 500ms, and releases on pointerup or keyup', () => {
  // Collection KeywordMenu uses same KeywordMenu.c native handlers as in-game
  const kw = NB.nbKeywordOpen({ inGame: false, getSwitchKeyword: () => 1, categoryOf: () => 0 });
  const cs = { view: 'KeywordMenu', kw };
  const context = hostContext(3, {
    performance,
    rop3Shell: { collection: cs },
    rop3CollHold: null,
    rop3NbHold: null,
    rop3Mini: null,
    rop3: { startPaperMot: () => 0x11 },
    isMovingPaperMot: () => false,
    nbKeywordKey: NB.nbKeywordKey,
    nbKeywordLatchAfterPress: NB.nbKeywordLatchAfterPress,
    nbKeywordHoldFrame: NB.nbKeywordHoldFrame,
    rop3CollPublish: () => {},
  });
  vm.runInContext(fnSource('rop3CollKey'), context);
  vm.runInContext(fnSource('rop3CollHoldStep'), context);
  vm.runInContext(fnSource('rop3CollKeyRelease'), context);
  vm.runInContext(fnSource('rop3NbKeyRelease'), context);
  vm.runInContext(fnSource('rop3DeliverTouchUp'), context);

  // Initial tap on down arrow (act 15005)
  const out1 = context.rop3CollKey(-2, 'tap:15005');
  assert.equal(out1, 'move');
  assert.notEqual(context.rop3CollHold, null, 'S22-05: collection KeywordMenu must create hold latch');
  assert.equal(context.rop3CollHold.key, -2);
  assert.equal(kw.mm.cur, 7);

  // Second press while latched is rejected
  const out2 = context.rop3CollKey(-2, 'tap:15005');
  assert.equal(out2, 'latched');
  assert.equal(kw.mm.cur, 7);

  // Repeat past 500 ms
  context.rop3CollHold.t0 = 1000;
  context.rop3CollHoldStep(1501);
  assert.equal(kw.mm.cur, 14, 'collection KeywordMenu repeats past 500 ms');

  // Pointerup releases hold
  const delivered = context.rop3DeliverTouchUp({ id: 1 });
  assert.equal(delivered, true);
  assert.equal(context.rop3CollHold, null, 'pointerup clears collection hold');

  // Keyboard press also latches
  const out3 = context.rop3CollKey(-2, 'key:down');
  assert.equal(out3, 'move');
  assert.notEqual(context.rop3CollHold, null);
  assert.equal(kw.mm.cur, 21);

  // Keyup releases collection hold
  context.rop3CollKeyRelease();
  assert.equal(context.rop3CollHold, null, 'keyup clears collection hold');
});

test('S22-05: mixed pointer and keyboard: horizontal hold survives pointerup, vertical hold releases, active owner respected', () => {
  // MainFrame_PointRelease @0x6db38-0x6db70 checks _iKeyCode for only -1, -2, 0x32, 0x38;
  // horizontal key codes (-3, -4, 0x34, 0x36) survive touch release.
  // KeywordMenu_KeyProc @0x6cdfc repeats after 500 ms; MainFrame_KeyReleased @0x6dab0 releases unconditionally on mapped keyup.
  const kw = NB.nbKeywordOpen({ inGame: false, getSwitchKeyword: () => 1, categoryOf: () => 0 });
  const cs = { view: 'KeywordMenu', kw };
  const context = hostContext(3, {
    performance,
    rop3Shell: { collection: cs },
    rop3CollHold: null,
    rop3NbHold: null,
    rop3Mini: null,
    rop3: { startPaperMot: () => 0x11 },
    isMovingPaperMot: () => false,
    nbKeywordKey: NB.nbKeywordKey,
    nbKeywordLatchAfterPress: NB.nbKeywordLatchAfterPress,
    nbKeywordHoldFrame: NB.nbKeywordHoldFrame,
    nbKeywordPressUDLR: NB.nbKeywordPressUDLR,
    rop3CollPublish: () => {},
  });
  vm.runInContext(fnSource('rop3CollKey'), context);
  vm.runInContext(fnSource('rop3CollHoldStep'), context);
  vm.runInContext(fnSource('rop3CollKeyRelease'), context);
  vm.runInContext(fnSource('rop3NbKeyRelease'), context);
  vm.runInContext(fnSource('rop3DeliverTouchUp'), context);

  // Press ArrowRight (-4) via keyboard: moves cursor 0 -> 1
  const out1 = context.rop3CollKey(-4, 'key:right');
  assert.equal(out1, 'move');
  assert.notEqual(context.rop3CollHold, null);
  assert.equal(context.rop3CollHold.key, -4);
  assert.equal(kw.mm.cur, 1, 'cursor at 1 after initial ArrowRight press');

  // Tracked pointer UP (e.g. tap blank (5, 90))
  context.rop3CollHold.t0 = 1000;
  const deliveredH = context.rop3DeliverTouchUp({ id: 1 });
  assert.equal(deliveredH, false, 'pointerup does not release horizontal hold');
  assert.notEqual(context.rop3CollHold, null, 'S22-05: horizontal hold -4 must survive tracked pointerup');
  assert.equal(context.rop3CollHold.key, -4);

  // At 1501 ms (> 500 ms), KeywordMenu_KeyProc @0x6cdfc repeats horizontal hold
  context.rop3CollHoldStep(1501);
  assert.equal(kw.mm.cur, 2, 'cursor moves 1->2 at 1501 ms because hold survived');

  // Physical keyup releases horizontal hold unconditionally
  context.rop3CollKeyRelease();
  assert.equal(context.rop3CollHold, null, 'physical keyup releases hold');
  context.rop3CollHoldStep(1550);
  assert.equal(kw.mm.cur, 2, 'cursor remains at 2 after physical keyup');

  // Vertical direction key (-2) IS released by pointerup
  const out2 = context.rop3CollKey(-2, 'tap:15005');
  assert.equal(out2, 'move');
  assert.notEqual(context.rop3CollHold, null);
  assert.equal(context.rop3CollHold.key, -2);
  const deliveredV = context.rop3DeliverTouchUp({ id: 1 });
  assert.equal(deliveredV, true, 'pointerup releases vertical hold');
  assert.equal(context.rop3CollHold, null, 'vertical hold -2 cleared by pointerup');

  // Active owner routing: active collection must not release notebook hold
  context.rop3NbHold = { key: -2, view: 'keyword', t0: 1000 };
  const deliveredActive = context.rop3DeliverTouchUp({ id: 1 });
  assert.equal(deliveredActive, false);
  assert.notEqual(context.rop3NbHold, null, 'active collection does not release notebook hold');

  // Active owner routing: active notebook must not release collection hold
  context.rop3Shell = { leaf: { nb: { view: 'keyword' } } };
  context.rop3CollHold = { key: -2, view: 'KeywordMenu', t0: 1000 };
  const deliveredActiveNb = context.rop3DeliverTouchUp({ id: 1 });
  assert.equal(deliveredActiveNb, true, 'active notebook releases its own vertical hold');
  assert.notEqual(context.rop3CollHold, null, 'active notebook does not release collection hold');
  assert.equal(context.rop3NbHold, null);
});

test('S22-06: unmapped keyup (Shift/Ctrl/Alt) does not release room idle direction; mapped UP releases it', () => {
  // MainActivity.toWipiKey DEX 0x3d634 returns 0 for Shift/Ctrl/Alt, skipping queueKey @0x3d5b6
  // GameFrame_KeyReleased @0x511fc is only invoked on delivered mapped guest UP
  const session = new RoP3GameSession({ maps: [], sprites: [], gamePack: { id: 3 }, clearCount: 0 });
  session.world3KeyDown(-2, 1000);
  assert.equal(session._world3Key, -2);
  assert.equal(session.world3.mouseCTime, 1000);

  const context = hostContext(3, {
    rop3AppHidden: false,
    rop3Mini: null,
    rop3Shell: null,
    rop3GameStarted: true,
    rop3NbKeyRelease: () => {},
    rop3: { session },
  });
  const src = listenerSource('keyup', 'rop3MiniKeyForEvent');

  // Releasing Shift (unmapped) must not release room direction
  invoke(context, src, { key: 'Shift', target: {} });
  assert.equal(session._world3Key, -2, 'S22-06: Shift keyup must not clear _world3Key');
  assert.equal(session.world3.mouseCTime, 1000, 'S22-06: Shift keyup must not zero mouseCTime');

  // Releasing Control (unmapped) must not release room direction
  invoke(context, src, { key: 'Control', target: {} });
  assert.equal(session._world3Key, -2, 'S22-06: Control keyup must not clear _world3Key');

  // Releasing ArrowDown (mapped) releases room direction
  invoke(context, src, { key: 'ArrowDown', target: {} });
  assert.equal(session._world3Key, null, 'mapped ArrowDown keyup must call GameFrame_KeyReleased');
  assert.equal(session.world3.mouseCTime, 0, 'mapped ArrowDown keyup zeroes mouseCTime');
});

test('S22-06: unmapped keyup does not release notebook hold; mapped UP releases notebook hold', () => {
  let nbHoldReleased = false;
  let roomReleased = false;
  const context = hostContext(3, {
    rop3AppHidden: false,
    rop3Mini: null,
    rop3Shell: { leaf: { nb: { view: 'keyword' } } },
    rop3NbHold: { key: -2, view: 'keyword', t0: 1000 },
    rop3NbKeyRelease: () => { nbHoldReleased = true; context.rop3NbHold = null; },
    rop3: { session: { world3KeyUp: () => { roomReleased = true; } } },
  });
  const src = listenerSource('keyup', 'rop3MiniKeyForEvent');

  // Releasing Shift (unmapped) must not release notebook hold
  invoke(context, src, { key: 'Shift', target: {} });
  assert.equal(nbHoldReleased, false, 'S22-06: Shift keyup must not call rop3NbKeyRelease');
  assert.notEqual(context.rop3NbHold, null, 'rop3NbHold survives Shift keyup');
  assert.equal(roomReleased, false, 'Shift keyup must not call world3KeyUp');

  // Releasing ArrowDown (mapped) releases active notebook hold, not room
  invoke(context, src, { key: 'ArrowDown', target: {} });
  assert.equal(nbHoldReleased, true, 'mapped ArrowDown keyup releases notebook hold');
  assert.equal(context.rop3NbHold, null);
  assert.equal(roomReleased, false, 'active notebook owner does not call world3KeyUp');
});

test('S22-06: menu open, mapped keyup under menu, pointer close resets room latch to NOKEY while preserving stamp; next direction accepted', () => {
  // GameMenu_Close @0x56740 tail-calls GameFrame_SetElementFunc @0x503a8.
  // GameFrame_SetElementFunc @0x503d8..0x503e8 sets _iKeyCode = -9999 unconditionally,
  // preserving _lMouseCTime (stamp 1000) and accepting the subsequent DOWN key at 2000.
  // In the EventMgr select-return path (@0x56728-0x56748), GameFrame_SetElementFunc is bypassed.
  const session = new RoP3GameSession({ maps: [], sprites: [], gamePack: { id: 3 }, clearCount: 0 });
  session.world3KeyDown(-4, 1000);
  assert.equal(session._world3Key, -4);
  assert.equal(session.world3.mouseCTime, 1000);

  const context = hostContext(3, {
    rop3AppHidden: false,
    rop3Mini: null,
    rop3Shell: { menu: { closing: false } },
    rop3GameStarted: true,
    rop3ItemEventOccur: false,
    rop3NbKeyRelease: () => {},
    rop3CollKeyRelease: () => {},
    rop3SetElementFrameRate: () => {},
    rop3RenderRoomWithBand: async () => {},
    rop3: { session },
  });
  const keyupSrc = listenerSource('keyup', 'rop3MiniKeyForEvent');
  vm.runInContext(fnSource('rop3SelectPopupLive'), context);
  vm.runInContext(fnSource('rop3GameFrameSetElement'), context);
  vm.runInContext(fnSource('rop3CloseGameMenu'), context);

  // ArrowRight keyup released while menu is open: active-owner routing suppresses room key release
  invoke(context, keyupSrc, { key: 'ArrowRight', target: {} });
  assert.equal(session._world3Key, -4, 'keyup under menu preserves room key in VM');
  assert.equal(session.world3.mouseCTime, 1000, 'mouseCTime preserved');

  // Menu closed by pointer: rop3CloseGameMenu runs rop3GameFrameSetElement / situReenter
  context.rop3CloseGameMenu('pointer');

  // Native rule (0x503d8..0x503e8): _iKeyCode reset to NOKEY (null in port), timestamp preserved
  assert.equal(session._world3Key, null, 'S22-06: returning to GameFrame resets _world3Key to null');
  assert.equal(session.world3.mouseCTime, 1000, 'S22-06: returning to GameFrame preserves mouseCTime');

  // Next direction DOWN at 2000 ms is accepted
  const accepted = session.world3KeyDown(-2, 2000);
  assert.equal(accepted, true, 'S22-06: next direction DOWN must be accepted');
  assert.equal(session._world3Key, -2);
  assert.equal(session.world3.mouseCTime, 2000);

  // EventMgr select-return path: when session has an active wait (e.g. select popup),
  // returning through rop3GameFrameSetElement preserves the room latch (SetElementFunc bypassed)
  session._world3Key = -4;
  session.wait = 'select';
  context.rop3GameFrameSetElement();
  assert.equal(session._world3Key, -4, 'EventMgr select-return path preserves _world3Key');
});

test('S22-06: rop3CloseLeaf stays a host-contract helper when the optional rop3Host binding is absent', () => {
  // DetailMenu_Close @0x59224 / every leaf exit runs GameFrame_SetElementFunc
  // @0x503a8, whose @0x503d8..0x503e8 stores -9999 in the key global. The
  // deferred-notice park is an optional host courtesy: an extracted host that
  // supplies no rop3Host must still perform the native close (no ReferenceError).
  const session = new RoP3GameSession({ maps: [], sprites: [], gamePack: { id: 3 }, clearCount: 0 });
  session.world3KeyDown(-4, 1000);
  assert.equal(session._world3Key, -4);
  const shell = { leaf: { kind: 'mission', nb: {} }, menu: null };
  const context = hostContext(3, {
    rop3AppHidden: false,
    rop3Mini: null,
    rop3Shell: shell,
    rop3GameStarted: true,
    rop3: { session },
    ROP3W: { cursorSetShow() {}, CUR: { SHOW: 0 } },
    rop3GameFrameSetElement: () => {},
    rop3RenderRoomWithBand: async () => {},
  });
  vm.runInContext(fnSource('rop3CloseLeaf'), context);
  assert.equal(context.rop3CloseLeaf('key:-16'), 'closed-leaf');
  assert.equal(shell.leaf, null, 'the leaf still closes without rop3Host');
  assert.equal(context.canvas.dataset.rop3Leaf, 'closed');
});

test('S12-06: KeywordMenu commands (OK, CLR) and TimeLine horizontal keys queue for KeyProc; release before Proc cancels them (KeywordMenu_KeyPressed @0x6b958, TimeLine_KeyPressed @0x54180)', () => {
  // KeywordMenu: OK queues for KeyProc, release before Proc cancels
  const kw = NB.nbKeywordOpen({ inGame: true, getSwitchKeyword: () => 1, categoryOf: () => 0 });
  const leaf = { kind: 'keyword', nb: { view: 'keyword', kw } };
  let viewSet = null;
  let leafClosed = null;
  const context = hostContext(3, {
    performance,
    rop3Shell: { leaf, menu: { paper: { paperMot: 13 } } },
    rop3NbHold: null,
    isMovingPaperMot: () => false,
    nbKeywordKey: NB.nbKeywordKey,
    nbKeywordLatchAfterPress: NB.nbKeywordLatchAfterPress,
    nbKeywordHoldFrame: NB.nbKeywordHoldFrame,
    nbTimeLineKey: NB.nbTimeLineKey,
    nbTimeLineLatchAfterPress: NB.nbTimeLineLatchAfterPress,
    nbTimeLineHoldFrame: NB.nbTimeLineHoldFrame,
    rop3NbSetView: (l, v) => { viewSet = v; },
    rop3CloseLeaf: (via) => { leafClosed = via; },
    rop3LeafLeftRight: () => {},
    rop3NbPublish: () => {},
  });
  vm.runInContext(fnSource('rop3NbKey'), context);
  vm.runInContext(fnSource('rop3NbHoldStep'), context);
  vm.runInContext(fnSource('rop3NbKeyRelease'), context);

  // Press OK (-5): queued into latch, does not immediately open keyworddsc
  const out1 = context.rop3NbKey(-5, 'key');
  assert.equal(out1, 'queued');
  assert.equal(viewSet, null, 'OK does not open description immediately on KeyPressed');
  assert.notEqual(context.rop3NbHold, null);
  assert.equal(context.rop3NbHold.key, -5);

  // Competing key while OK is pending is rejected as latched
  const outReject = context.rop3NbKey(-16, 'key');
  assert.equal(outReject, 'latched');

  // KeyReleased before KeyProc clears the latch and cancels OK
  context.rop3NbKeyRelease();
  assert.equal(context.rop3NbHold, null);
  context.rop3NbHoldStep(1050);
  assert.equal(viewSet, null, 'KeyProc does not open description after release');

  // Press OK again and let KeyProc run: description opens
  context.rop3NbKey(-5, 'key');
  context.rop3NbHoldStep(1100);
  assert.equal(viewSet, 'keyworddsc', 'KeyProc @0x6cf84 opens keyworddsc on unreleased OK');
  assert.equal(leafClosed, null);

  // Empty keyword list: held direction retains latch, rejecting subsequent CLR
  const emptyKw = NB.nbKeywordOpen({ inGame: true, getSwitchKeyword: () => 0, categoryOf: () => 0 });
  leaf.nb.kw = emptyKw;
  assert.equal(emptyKw.mm.count, 0);
  context.rop3NbHold = null;
  context.rop3NbKey(-4, 'key');
  assert.notEqual(context.rop3NbHold, null, 'held RIGHT retains latch even when count <= 0');
  const outEmptyClr = context.rop3NbKey(-16, 'key');
  assert.equal(outEmptyClr, 'latched', 'CLR is rejected while RIGHT is latched on empty list');

  // TimeLine: RIGHT (-4) queues for KeyProc, does not move immediately
  const tl = NB.nbTimeLineOpen({ quick: false, charCurIdx: 0, timeCurIdx: 3 });
  leaf.kind = 'timeline';
  leaf.nb = { view: 'timeline', tl };
  context.rop3NbHold = null;
  assert.equal(tl.charMenu.cur, 0);
  const outTlRight = context.rop3NbKey(-4, 'key');
  assert.equal(outTlRight, 'queued');
  assert.equal(tl.charMenu.cur, 0, 'column remains 0 before KeyProc');

  // Release before KeyProc cancels horizontal move
  context.rop3NbKeyRelease();
  context.rop3NbHoldStep(1200);
  assert.equal(tl.charMenu.cur, 0, 'column remains 0 after cancelled RIGHT');

  // Unreleased RIGHT moves on KeyProc
  context.rop3NbKey(-4, 'key');
  context.rop3NbHoldStep(1250);
  assert.equal(tl.charMenu.cur, 1, 'KeyProc @0x5a140 moves character column to 1');
  assert.equal(context.rop3NbHold, null, 'horizontal key latch cleared after single move');
});

test('S12-08: closing notebook over a choice bypasses GameFrame_SetElementFunc and retains 20 fps / 50 ms cadence (GameMenu_Close @0x5671c, EventMgr_OnMsgEvent @0x41f54)', () => {
  // GameMenu_Close @0x56724 calls isSelectPopup @0x41a30:
  // True branches directly to EventMgr_OnMsgEvent @0x41f54 (@0x56748),
  // which resets the check sprite to motion 9 without calling GameFrame_SetElementFunc
  // or MyTimer_setFrameRateDefault.
  let frameRateCalls = 0;
  let selectCmEffVal = null;
  const session = new RoP3GameSession({ maps: [], sprites: [], gamePack: { id: 3 }, clearCount: 0 });
  session.wait = 'select';

  const context = hostContext(3, {
    rop3Shell: { menu: { closing: false }, leaf: null },
    rop3GameStarted: true,
    rop3SelectPopupLive: () => true,
    rop3GameFrameSetElement: () => { frameRateCalls++; },
    rop3RenderRoomWithBand: async () => {},
    rop3: {
      session,
      selectCmEff: (val) => { selectCmEffVal = val; },
    },
  });
  vm.runInContext(fnSource('rop3CloseGameMenu'), context);

  // Close over live select popup: branches to EventMgr_OnMsgEvent, resets CM eff to 9,
  // and NEVER calls rop3GameFrameSetElement / rop3SetElementFrameRate
  context.rop3CloseGameMenu('key:CLR');
  assert.equal(selectCmEffVal, 9, 'select CM eff reset to 9 on EventMgr_OnMsgEvent branch');
  assert.equal(frameRateCalls, 0, 'S12-08: rop3GameFrameSetElement must NOT be called when closing over select popup');

  // Close outside select popup: calls rop3GameFrameSetElement
  context.rop3Shell.menu = { closing: false };
  context.rop3SelectPopupLive = () => false;
  context.rop3CloseGameMenu('key:CLR');
  assert.equal(frameRateCalls, 1, 'rop3GameFrameSetElement called when closing outside select popup');
});

test('S12-09: changing notebook tabs retains horizontal key APK preserves across input owners (KeywordMenu_freeRes @0x6aacc, CharMenu_OnMsgOpen @0x34064, KeywordMenu_KeyPressed @0x6b958)', () => {
  // Hold RIGHT on keyword list, touch character tab, release RIGHT there, and touch back to keywords.
  // In native APK:
  // - KeywordMenu_freeRes @0x6aacc clears _isInKeyReleasedMenu, not _iKeyCode.
  // - CharMenu_OnMsgOpen @0x34064 installs MainFrame_NullKey @0x6dadc as key-release callback,
  //   so releasing RIGHT under CharMenu does not clear _iKeyCode.
  // - Returning to KeywordMenu_OnMsgOpen @0x6c94c does not reset _iKeyCode.
  // - KeywordMenu_KeyPressed @0x6b958 checks _iKeyCode == NOKEY; since _iKeyCode is still -4,
  //   subsequent CLR is rejected.
  const kw = NB.nbKeywordOpen({ inGame: true, getSwitchKeyword: () => 1, categoryOf: () => 0 });
  const leaf = { kind: 'keyword', nb: { view: 'keyword', kw } };
  let leafClosed = false;

  const context = hostContext(3, {
    performance,
    canvas: { dataset: {} },
    rop3Shell: { leaf },
    rop3Mini: null,
    rop3GameStarted: true,
    rop3NbHold: null,
    rop3NbPublish: () => {},
    rop3NbSetView: (l, v) => { l.nb.view = v; },
    rop3CloseLeaf: () => { leafClosed = true; },
    isMovingPaperMot: () => false,
    nbKeywordKey: NB.nbKeywordKey,
    nbKeywordLatchAfterPress: NB.nbKeywordLatchAfterPress,
    nbKeywordHoldFrame: NB.nbKeywordHoldFrame,
    nbKeywordPressUDLR: NB.nbKeywordPressUDLR,
    nbCharKey: NB.nbCharKey,
  });
  vm.runInContext(fnSource('rop3NbKey'), context);
  vm.runInContext(fnSource('rop3NbHoldStep'), context);
  vm.runInContext(fnSource('rop3NbKeyRelease'), context);

  // 1. Press RIGHT on keyword list: latches horizontal key hold
  const out1 = context.rop3NbKey(-4, 'key');
  assert.equal(out1, 'move');
  assert.notEqual(context.rop3NbHold, null);
  assert.equal(context.rop3NbHold.key, -4);

  // 2. Touch character tab: view switches to 'char'
  leaf.kind = 'char';
  leaf.nb.view = 'char';
  leaf.nb.char = NB.nbCharOpen({ ids: [0, 1, 2], inGame: true });

  // Hold step under char: hold must NOT be cleared
  context.rop3NbHoldStep(1050);
  assert.notEqual(context.rop3NbHold, null, 'S12-09: hold must survive view switch to char');

  // 3. Physical keyup under char: CharMenu installs MainFrame_NullKey, so keyup does NOT release hold
  const keyupSrc = listenerSource('keyup', 'rop3MiniKeyForEvent');
  invoke(context, keyupSrc, { key: 'ArrowRight', target: {} });
  assert.notEqual(context.rop3NbHold, null, 'S12-09: keyup under CharMenu must NOT release notebook hold');

  // 4. Touch back to keywords: view switches back to 'keyword'
  leaf.kind = 'keyword';
  leaf.nb.view = 'keyword';

  // 5. Subsequent CLR press on keyword list: rejected because stale RIGHT survives in _iKeyCode
  const outClr = context.rop3NbKey(-16, 'key');
  assert.equal(outClr, 'latched', 'S12-09: CLR must be rejected with latched while stale RIGHT survives');
  assert.equal(leafClosed, false, 'S12-09: notebook must NOT close on rejected CLR');

  // 6. Physical release under KeywordMenu releases the hold
  invoke(context, keyupSrc, { key: 'ArrowRight', target: {} });
  assert.equal(context.rop3NbHold, null, 'keyup under KeywordMenu releases the hold');

  // 7. Now CLR closes the notebook
  const outClr2 = context.rop3NbKey(-16, 'key');
  assert.equal(outClr2, 'queued');
  context.rop3NbHoldStep(1100);
  assert.equal(leafClosed, true, 'CLR processed after hold released');
});

test('S12-06: TimeLine_KeyPressed latches every admitted key and KeyProc clears unused codes (0x54180, 0x59f6c)', () => {
  // TimeLine_KeyPressed @0x5419c refuses a press while _iKeyCode != -9999,
  // then 0x541c8 stores EVERY admitted code (digit 0 = 0x30 included). The
  // default TimeLine_KeyProc arm 0x5a0e0 clears a key it does not handle.
  const tl = NB.nbTimeLineOpen({ quick: false, charCurIdx: 0, timeCurIdx: 3 });
  const leaf = { kind: 'timeline', nb: { view: 'timeline', tl } };
  const context = hostContext(3, {
    performance,
    canvas: { dataset: {} },
    rop3Shell: { leaf, menu: { paper: { paperMot: 13 } } },
    rop3GameStarted: true,
    rop3NbHold: null,
    rop3NbPublish: () => {},
    rop3NbSetView: () => {},
    rop3CloseLeaf: () => {},
    rop3LeafLeftRight: () => {},
    isMovingPaperMot: () => false,
    nbTimeLineKey: NB.nbTimeLineKey,
    nbTimeLineLatchAfterPress: NB.nbTimeLineLatchAfterPress,
    nbTimeLineHoldFrame: NB.nbTimeLineHoldFrame,
    nbKeywordHoldFrame: NB.nbKeywordHoldFrame,
  });
  vm.runInContext(fnSource('rop3NbKey'), context);
  vm.runInContext(fnSource('rop3NbHoldStep'), context);
  vm.runInContext(fnSource('rop3NbKeyRelease'), context);

  // Digit 0 is admitted and occupies the one native slot.
  const zero = context.rop3NbKey(0x30, 'key:0');
  assert.equal(zero, 'queued', 'TimeLine_KeyPressed @0x541c8 stores 0x30');
  assert.notEqual(context.rop3NbHold, null);
  assert.equal(context.rop3NbHold.key, 0x30);

  // A competing RIGHT is refused while 0x30 is latched.
  const right = context.rop3NbKey(-4, 'key:RIGHT');
  assert.equal(right, 'latched', 'TimeLine_KeyPressed @0x5419c refuses the competitor');
  assert.equal(tl.charMenu.cur, 0, 'no horizontal move on the refused press');

  // KeyProc clears the unused 0x30 at 0x5a0e0 without moving the cursor.
  context.rop3NbHoldStep(1050);
  assert.equal(tl.charMenu.cur, 0, 'the default KeyProc arm consumes 0x30 at 0x5a0e0');
  assert.equal(context.rop3NbHold, null, 'the shared key is back to NOKEY');
});

test('S12-06: out-of-game timeline commands wait for KeyProc and a release cancels them (0x54180, 0x5a0bc, 0x5a168)', () => {
  // Out of game the timeline runs with _isTimeQuick == 0:
  // TimeLine_KeyProc 1/3 -> GameMenu_LeftRight @0x5a0bc-0x5a0dc;
  // -16 -> DetailMenu_Close @0x5a168/0x5a188. Both are Proc outcomes, so a
  // KeyReleased before the Proc cancels them and a latched key refuses them.
  const tl = NB.nbTimeLineOpen({ quick: false, charCurIdx: 0, timeCurIdx: 3 });
  const leaf = { kind: 'timeline', paper: { paperMot: 0xd }, nb: { view: 'timeline', tl } };
  const context = hostContext(3, {
    performance,
    canvas: { dataset: {} },
    rop3Shell: { leaf, menu: null },
    rop3GameStarted: false,
    rop3NbHold: null,
    rop3WallNow: () => 1000,
    rop3NbPublish: () => {},
    rop3NbSetView: () => {},
    rop3CloseLeaf: () => 'closed-leaf',
    rop3LeafLeftRight: () => 'none',
    rop3GameMenuTabSelect: (goRight, via) => { context.tab = { goRight, via }; return 'tab'; },
    rop3DetailMenuClose: (via) => { context.closed = via; return 'menu:open'; },
    ROP3_NB_NATIVE_KEY: {
      up: -1, down: -2, left: -3, right: -4, OK: -5, CLR: -16,
      0: 0x30, 1: 0x31, 2: 0x32, 3: 0x33, 4: 0x34, 5: 0x35, 6: 0x36, 7: 0x37, 8: 0x38, 9: 0x39,
    },
    isMovingPaperMot: () => false,
    nbTimeLineKey: NB.nbTimeLineKey,
    nbTimeLineLatchAfterPress: NB.nbTimeLineLatchAfterPress,
    nbTimeLineHoldFrame: NB.nbTimeLineHoldFrame,
    nbKeywordHoldFrame: NB.nbKeywordHoldFrame,
  });
  vm.runInContext(fnSource('rop3NbKey'), context);
  vm.runInContext(fnSource('rop3NbHoldStep'), context);
  vm.runInContext(fnSource('rop3NbKeyRelease'), context);
  vm.runInContext(fnSource('rop3PreGameTimeLineKey'), context);

  // RIGHT is latched: the native KeyPressed refuses the 3 tab command.
  const right = context.rop3PreGameTimeLineKey('right');
  assert.equal(right, 'leaf:queued');
  const refused = context.rop3PreGameTimeLineKey('3');
  assert.equal(refused, 'leaf:latched', 'a competing tab key is refused while RIGHT is latched');
  assert.equal(context.tab, undefined, 'no GameMenu_LeftRight on the refused press');

  // Release cancels the pending RIGHT; a fresh 3 press is keydown only.
  context.rop3NbKeyRelease();
  assert.equal(context.rop3PreGameTimeLineKey('3'), 'leaf:queued');
  assert.equal(context.tab, undefined, 'TimeLine_KeyPressed only latches; no keydown transition');
  context.rop3NbKeyRelease();
  context.rop3NbHoldStep(1100);
  assert.equal(context.tab, undefined, 'KeyReleased before Proc cancels the tab command');

  // Unreleased 3 executes GameMenu_LeftRight in the next Proc.
  context.rop3PreGameTimeLineKey('3');
  context.rop3NbHoldStep(1200);
  assert.deepEqual(context.tab, { goRight: true, via: 'timeline:key:3' }, 'KeyProc dispatches the tab at 0x5a0bc');

  // CLR behaves the same: release cancels, held CLR reaches DetailMenu_Close.
  context.rop3PreGameTimeLineKey('CLR');
  assert.equal(context.closed, undefined, 'CLR does not close on keydown');
  context.rop3NbKeyRelease();
  context.rop3NbHoldStep(1300);
  assert.equal(context.closed, undefined, 'released CLR invokes no transition');

  context.rop3PreGameTimeLineKey('CLR');
  context.rop3NbHoldStep(1400);
  assert.equal(context.closed, 'leaf:timeline:close', 'unreleased CLR reaches DetailMenu_Close at 0x5a188');
});

test('S12-09: the shared notebook key is consumed by the current owner (keyword -> timeline, timeline -> keyword)', () => {
  // KeywordMenu_freeRes @0x6aacc does not clear _iKeyCode; TimeLine_KeyProc
  // @0x59f80 reads that same shared slot, moves with RIGHT at 0x5a140 and
  // clears at 0x5a0e0-0x5a0ec. The latch therefore belongs to the owner that
  // currently runs Proc, not to the view that admitted the press.
  const kw = NB.nbKeywordOpen({ inGame: true, getSwitchKeyword: () => 1, categoryOf: () => 0 });
  const leaf = { kind: 'keyword', nb: { view: 'keyword', kw } };
  const context = hostContext(3, {
    performance,
    canvas: { dataset: {} },
    rop3Shell: { leaf, menu: { paper: { paperMot: 13 } } },
    rop3GameStarted: true,
    rop3NbHold: null,
    rop3WallNow: () => 1000,
    rop3NbPublish: () => {},
    rop3NbSetView: () => {},
    rop3CloseLeaf: () => {},
    rop3LeafLeftRight: () => {},
    isMovingPaperMot: () => false,
    nbKeywordKey: NB.nbKeywordKey,
    nbKeywordLatchAfterPress: NB.nbKeywordLatchAfterPress,
    nbKeywordHoldFrame: NB.nbKeywordHoldFrame,
    nbTimeLineKey: NB.nbTimeLineKey,
    nbTimeLineLatchAfterPress: NB.nbTimeLineLatchAfterPress,
    nbTimeLineHoldFrame: NB.nbTimeLineHoldFrame,
  });
  vm.runInContext(fnSource('rop3NbKey'), context);
  vm.runInContext(fnSource('rop3NbHoldStep'), context);
  vm.runInContext(fnSource('rop3NbKeyRelease'), context);

  // KeywordMenu_KeyPressed -4 latches the shared key.
  assert.equal(context.rop3NbKey(-4, 'key:RIGHT'), 'move');
  assert.notEqual(context.rop3NbHold, null);
  assert.equal(kw.mm.cur, 1);

  // KeywordMenu_checkTouchPoint -> GameMenu_select(TimeLine) keeps _iKeyCode;
  // the timeline Proc consumes RIGHT as one horizontal move and clears it.
  const tl = NB.nbTimeLineOpen({ quick: false, charCurIdx: 0, timeCurIdx: 3 });
  leaf.kind = 'timeline';
  leaf.nb = { view: 'timeline', tl };
  context.rop3NbHoldStep(1050);
  assert.equal(tl.charMenu.cur, 1, 'TimeLine_KeyProc moves the character column at 0x5a140');
  assert.equal(context.rop3NbHold, null, 'TimeLine_KeyProc clears the shared key at 0x5a0e0');

  // Reverse owner change: a timeline RIGHT that has not run Proc yet is then
  // consumed by KeywordMenu_KeyProc. It waits for the shared 500 ms stamp and
  // repeats, keeping the key latched (KeywordMenu_KeyProc @0x6cfb0).
  const tl2 = NB.nbTimeLineOpen({ quick: false, charCurIdx: 0, timeCurIdx: 3 });
  leaf.kind = 'timeline';
  leaf.nb = { view: 'timeline', tl: tl2 };
  const kw2 = NB.nbKeywordOpen({ inGame: true, getSwitchKeyword: () => 1, categoryOf: () => 0 });
  assert.equal(context.rop3NbKey(-4, 'key:RIGHT'), 'queued');
  assert.equal(context.rop3NbHold.key, -4);

  leaf.kind = 'keyword';
  leaf.nb = { view: 'keyword', kw: kw2 };
  context.rop3NbHoldStep(1200);
  assert.equal(kw2.mm.cur, 0, 'a fresh shared stamp does not repeat before 500 ms');
  assert.notEqual(context.rop3NbHold, null, 'KeywordMenu_KeyProc keeps the held key');
  context.rop3NbHoldStep(1600);
  assert.equal(kw2.mm.cur, 1, 'KeywordMenu_KeyProc repeats RIGHT past 500 ms');
  assert.notEqual(context.rop3NbHold, null, 'a repeated direction keeps _iKeyCode set');
});

