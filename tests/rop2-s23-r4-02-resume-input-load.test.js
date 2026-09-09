/** S23-R4-02: resumed-input hold discards keys received during a successful first-frame asset load.
 *
 *  Native:
 *   - MainActivity$GameSurface.resumeGuestOnGlThreadIfNeeded (classes.dex 0x3d254):
 *     reads guestPaused at 0x3d286, clears it at 0x3d296, then calls NativeBridge.resume
 *     at 0x3d29a. onDrawFrame invokes this routine at 0x3cfac and NativeBridge.frame at
 *     0x3cfb2 in the same GL runnable.
 *   - MainActivity$GameSurface.lambda$queueKey$2 (classes.dex 0x3cea8):
 *     queueKey posts a runnable to the GLThread via queueEvent at 0x3d1ee. The runnable
 *     checks guestPaused only when it executes (0x3cec8..0x3cecc), then activityPauseRequested,
 *     and invokes NativeBridge.key at 0x3ceda. A key arriving while the resumed GL frame is
 *     running waits behind that frame and is delivered afterward, because guestPaused was
 *     already cleared by resumeGuestOnGlThreadIfNeeded.
 *   - MainFrame_KeyPressed @0x5b834 (0x5b844..0x5b84c) dispatches the active element key callback.
 *     NetMenu_KeyPressed state 4 OK runs NetMenu_select @0x6ca30 (0x6ca88..0x6caac):
 *     GameData_isExistKGData @0x40cd0 returns 0 (absent), branching to state 6 @0x6cbf4.
 *
 *  The test exercises the production host functions from src/app.js:
 *   - rop2OnAppShow (enters pre-resume hold)
 *   - rop2FrameOwnerOnce (admitted resumed frame awaiting ensureRoP2MenuArt)
 *   - rop2InputLive (gate consulted by ingress keydown listener)
 *   - openRoP2TitleOptions (options overlay in netmanage state 4)
 *   - rop2TitleOptionsKey (dispatches OK to NetMenu_select)
 *   - production keydown listener (extracted from src/app.js)
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';

import { fnSource, exprSource, listenerSource } from './helpers/host-input-source.js';
import { createRoP2NetManage, netManageKey } from '../src/ui/rop2/netmanage.js';
import { createRoP2Options, synchOptions } from '../src/game/rop2/options.js';

function createHostContext(menuArtPromise) {
  const docListeners = new Map();
  const documentObj = {
    hidden: false,
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, []);
      docListeners.get(type).push(fn);
    },
    dispatchEvent(evt) {
      for (const fn of docListeners.get(evt.type) ?? []) fn(evt);
    },
  };

  let clock = 1000;
  class MockDate extends Date {
    // Each kernel read is its own sample. The resumed frame's timerLoop read
    // (@0x80a6c) is after MC_knlSetTimer @0x79bb4, so the gate is arm+1.
    static now() { const sample = clock; clock += 1; return sample; }
  }

  const ctx = vm.createContext({
    gate: { isCurrent: () => true },
    token: 1,
    document: documentObj,
    Date: MockDate,
    Promise,
    rop2AppHidden: true,
    rop2ResumeInputHeld: false,
    rop2ResumeFrameActive: false,
    rop2DeferredInputs: [],
    rop2InDeferredReplay: false,
    rop2DeferredRedeferred: false,
    rop2FrameDue: 0,
    rop2FrameLastSample: 0,
    rop2FrameBusy: false,
    rop2MiniHiddenAt: null,
    rop2EventHiddenAt: null,
    rop2GameStarted: false,
    rop2WorldSaveStep: 0,
    rop2CollSaveStep: 0,
    rop2WorldSaveModalInput: () => false,
    rop2Mini: null,
    rop2Qm: { open: false },
    rop2Menu: { isOpen: () => false },
    rop2MenuKeyConsumed: false,
    rop2MenuTapQueue: [],
    rop2SoftkeyStarted: true,
    rop2KeyLatch: { code: 0 },
    rop2CollectionHub: { status: () => ({ mounted: false }) },
    rop2TakeTouchPoint: () => {},
    rop2GetSmsCount: () => 0,
    isEditableKeyTarget: () => false,
    createRoP2NetManage,
    netManageKey,
    createRoP2Options,
    synchOptions,
    rop2NativeKeyForBrowserKey: (k) => (k === 'Enter' ? -5 : null),
    rop2KeyIntent: (nk) => (nk === -5 ? 'OK' : null),
    rop2OptOverlay: null,
    ensureRoP2MenuArt: () => menuArtPromise,
    rop2: {
      session: { getRoP2Options: () => [0, 0, 0, 0, 0, 0, 0, 0], snapshot: () => ({}) },
      menuLoading: null,
      lastClockSampleAt: 0,
      selectClockSampleAt: 0,
      chapterClockSampleAt: 0,
      gameplayResumeAt: 0,
      playtimePaused: false,
    },
    rop2Host: {
      title: { showNotify: () => {}, flushHostFrameTail: () => {}, unmount: () => {} },
      audio: { resume: () => {}, handle: () => {}, noteGesture: () => {} },
    },
    setRoP2FrameSliceMs: () => {},
    getRoP2FrameSliceMs: () => 50,
    hostCtx: {},
    canvas: { dataset: {} },
    renderer: { present: () => {} },
    rop2AccrueInheritedMenuPlaytime: () => {},
    rop2MenuInheritsPlaytime: () => false,
    rop2VmFn: () => ({ call: () => {} }),
    rop2GameSlice: () => true,
    rop2PaintFrame: () => {},
    rop2RepaintChain: Promise.resolve(),
    rop2MenuTailPending: Promise.resolve(),
  });

  const fns = [
    'hostKeyDeliveryAllowed',
    'rop2OnAppShow',
    'rop2ResumeInputFrameDone',
    'openRoP2TitleOptions',
    'applyRoP2TitleNetManage',
    'rop2TitleOptionsKey',
    'rop2FrameOwnerOnce',
    'rop2DeferInput',
    'rop2PendingLoadGate',
    'rop2FlushDeferredInputs',
  ];
  for (const name of fns) {
    vm.runInContext(fnSource(name), ctx);
  }
  vm.runInContext(`rop2InputLive = (${exprSource('rop2InputLive')});`, ctx);

  const keydownSrc = listenerSource('keydown', 'rop2GameFrameKeyPressed');
  vm.runInContext(`__keydown = (${keydownSrc}); document.addEventListener('keydown', __keydown);`, ctx);

  return { ctx, documentObj };
}

test('S23-R4-02: keys arriving during first resumed frame asset load are delivered to the owner', async () => {
  let menuArtResolve = null;
  const menuArtPromise = new Promise((resolve) => { menuArtResolve = resolve; });
  const { ctx, documentObj } = createHostContext(menuArtPromise);

  // 1. Open Options in NetMenu state 4
  ctx.openRoP2TitleOptions(4);
  assert.equal(ctx.rop2OptOverlay.netmanage.netState, 4, 'starts in NetMenu state 4');
  assert.equal(ctx.rop2OptOverlay.ready, false, 'overlay not ready yet');

  // 2. App hidden then shown
  ctx.rop2OnAppShow();
  assert.equal(ctx.rop2AppHidden, false, 'app is not hidden');
  assert.equal(ctx.rop2InputLive(), false, 'pre-resume hold active: input not live before frame');

  // 3. Pre-resume key must be dropped (guestPaused is true before resumeGuestOnGlThreadIfNeeded)
  const enterEvt = { key: 'Enter', type: 'keydown', target: null, preventDefault() {}, stopPropagation() {} };
  documentObj.dispatchEvent(enterEvt);
  assert.equal(ctx.rop2DeferredInputs.length, 0, 'pre-resume key is dropped, not deferred');
  assert.equal(ctx.rop2OptOverlay.netmanage.netState, 4, 'netState remains 4 after dropped pre-resume key');

  // 4. First resumed frame arms MyTimer, then a later timerLoop sample admits it
  // and awaits ensureRoP2MenuArt. The argument is the pre-show pump sample.
  const framePromise = ctx.rop2FrameOwnerOnce(999);

  // 5. Key arrives DURING the first resumed frame's asynchronous asset load
  documentObj.dispatchEvent(enterEvt);
  assert.equal(ctx.rop2OptOverlay.netmanage.netState, 4, 'netState remains 4 while load is in flight (FIFO)');

  // 6. Asset load completes, allowing resumed frame to render and run its bridge tail
  menuArtResolve({ banks: {}, sprites: {} });
  const admitted = await framePromise;
  assert.equal(admitted, true, 'resumed frame was admitted');

  // 7. After frame completes, the queued OK key must be delivered to NetMenu, opening state 6
  assert.equal(ctx.rop2OptOverlay.netmanage.netState, 6, 'queued OK key reached NetMenu: transitioned state 4 -> 6');
  assert.equal(ctx.rop2InputLive(), true, 'input gate is live after resumed frame completes');
});
