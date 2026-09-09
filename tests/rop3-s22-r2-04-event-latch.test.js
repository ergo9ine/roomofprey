/**
 * S22-04 — EventMgr_Proc @0x49948 consumes one MainFrame point.
 *
 * MainFrame_isTouchState @0x6e198 is true while the stored X is >= 0, and
 * only then does Proc tail-call EventMgr_checkTouchPoint @0x49878.
 * MainFrame_setTouchPoint @0x6e0f4 (cmp/bxgt at 0x6e11c..0x6e120) keeps the
 * first X that is > 0. Two DOWNs before that Proc apply once: a skip zone
 * sends 0x23 through MainFrame_checkEventSkipKey @0x6dec4, a popup or a
 * close-up is the one OK, and a textbox OK does not also arm skip.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { fnSource, loadFunctions } from './helpers/host-input-source.js';
import { LOGICAL_WIDTH, LOGICAL_HEIGHT } from '../src/resources/maps.js';

function host(wait) {
  const calls = [];
  const snap = { error: false, wait, skipping: false, dialogue: { rawText: 'line', dwell: null } };
  const ctx = vm.createContext({
    calls,
    snap,
    rop3EventTouchPending: null,
    rop3DialogueTouchPending: null,
    rop3SelectTouchPending: null,
    rop3SkipTaps: 0,
    rop3DialoguePaging: { key: null, pageIndex: 0 },
    rop3GameStarted: true,
    rop3Shell: { menu: null, leaf: null },
    canvas: { dataset: {} },
    publishRoP3VmState() {},
    LOGICAL_WIDTH,
    LOGICAL_HEIGHT,
    rop3AdvanceDialogueTap() { calls.push('advanceDialogue'); return 'reveal'; },
    rop3RepaintAfterTap: async () => {},
    rop3PaintRoomAndDialogue: async () => {},
    rop3Host: {
      audio: { noteGesture() {} },
      menu: { status: () => ({ popup: false }) },
      saves: {},
      select: { handlePointer() { calls.push('select'); return 'confirm'; } },
    },
    rop3: {
      dialogueTouchPending: null,
      session: {
        snapshot: () => snap,
        setSkipEvent() { calls.push('setSkipEvent'); snap.skipping = true; },
        dismissPopup() { calls.push('dismissPopup'); },
        releaseCloseUp() { calls.push('releaseCloseUp'); },
        popupAckedThisFrame: () => false,
      },
    },
    console,
    Math,
  });
  loadFunctions(ctx, ['rop3SkipZone', 'isRoP3SkipPoint', 'rop3SkipEntryAllows']);
  try {
    loadFunctions(ctx, ['rop3EventPointHeld', 'queueRoP3EventTouch', 'consumeRoP3EventTouch', 'routeRoP3LogicalTap']);
  } catch (error) {
    if (!String(error?.message ?? error).includes('rop3EventPointHeld')) throw error;
    loadFunctions(ctx, ['routeRoP3LogicalTap']);
  }
  return ctx;
}

test('S22-04 two skip DOWNs call setSkipEvent once, at EventMgr_Proc', async () => {
  const ctx = host('dialogue');
  await ctx.routeRoP3LogicalTap(26, 389);
  await ctx.routeRoP3LogicalTap(30, 390);
  assert.deepEqual(ctx.calls, []);
  assert.equal(ctx.canvas.dataset.rop3SoftkeyTap, '30,390:skip:busy');
  assert.equal(ctx.consumeRoP3EventTouch(), 'skip:0x23');
  assert.deepEqual(ctx.calls, ['setSkipEvent']);
  assert.equal(ctx.canvas.dataset.rop3Skip, 'skip:0x23:1');
  assert.equal(ctx.consumeRoP3EventTouch(), null);
  assert.match(fnSource('rop3GameSlice'), /consumeRoP3EventTouch\(\)/);
});

test('S22-04 two popup DOWNs dismiss once at EventMgr_Proc', async () => {
  const ctx = host('popup');
  await ctx.routeRoP3LogicalTap(120, 200);
  await ctx.routeRoP3LogicalTap(130, 210);
  assert.deepEqual(ctx.calls, []);
  assert.equal(ctx.canvas.dataset.rop3SoftkeyTap, '130,210:popup:busy');
  assert.equal(ctx.consumeRoP3EventTouch(), 'popup');
  assert.deepEqual(ctx.calls, ['dismissPopup']);
});

test('S22-04 two close-up DOWNs release once at EventMgr_Proc', async () => {
  const ctx = host('closeUp');
  await ctx.routeRoP3LogicalTap(120, 200);
  await ctx.routeRoP3LogicalTap(121, 201);
  assert.deepEqual(ctx.calls, []);
  assert.equal(ctx.canvas.dataset.rop3SoftkeyTap, '121,201:closeUp:busy');
  assert.equal(ctx.consumeRoP3EventTouch(), 'closeUp');
  assert.deepEqual(ctx.calls, ['releaseCloseUp']);
});

test('S22-04 a textbox DOWN keeps the slot, so a later skip zone does not arm 0x23', async () => {
  const ctx = host('dialogue');
  await ctx.routeRoP3LogicalTap(120, 200);
  await ctx.routeRoP3LogicalTap(26, 389);
  assert.deepEqual(ctx.calls, []);
  assert.equal(ctx.canvas.dataset.rop3SoftkeyTap, '26,389:skip:busy');
  assert.equal(ctx.rop3DialogueTouchPending.lx, 120);
  assert.equal(ctx.consumeRoP3EventTouch(), null);
  assert.deepEqual(ctx.calls, []);
});

// MainFrame_isTouchState @0x6e198 (0x6e1bc..0x6e1c4: ldrsh, mvn, lsr #31)
// returns 1 for signed X >= 0, so EventMgr_Proc @0x49948 consumes X = 0 touches
// for popup, close-up and skip, whereas MainFrame_setTouchPoint @0x6e11c..0x6e120
// (cmp ip, #0; bxgt lr) rejects replacement only when stored X > 0.
test('S22-04 zero-X points are consumed at EventMgr_Proc while replacement rejection stays X > 0', async () => {
  const popupCtx = host('popup');
  await popupCtx.routeRoP3LogicalTap(0, 200);
  assert.equal(popupCtx.canvas.dataset.rop3SoftkeyTap, '0,200:popup:latched');
  assert.deepEqual(popupCtx.calls, []);
  assert.equal(popupCtx.consumeRoP3EventTouch(), 'popup');
  assert.deepEqual(popupCtx.calls, ['dismissPopup']);
  assert.equal(popupCtx.rop3EventTouchPending, null);

  const closeUpCtx = host('closeUp');
  await closeUpCtx.routeRoP3LogicalTap(0, 200);
  assert.equal(closeUpCtx.canvas.dataset.rop3SoftkeyTap, '0,200:closeUp:latched');
  assert.equal(closeUpCtx.consumeRoP3EventTouch(), 'closeUp');
  assert.deepEqual(closeUpCtx.calls, ['releaseCloseUp']);
  assert.equal(closeUpCtx.rop3EventTouchPending, null);

  const skipCtx = host('dialogue');
  await skipCtx.routeRoP3LogicalTap(0, 389);
  assert.equal(skipCtx.canvas.dataset.rop3SoftkeyTap, '0,389:skip:latched');
  assert.equal(skipCtx.consumeRoP3EventTouch(), 'skip:0x23');
  assert.deepEqual(skipCtx.calls, ['setSkipEvent']);
  assert.equal(skipCtx.rop3EventTouchPending, null);

  // Stored X = 0 does not block replacement before Proc (cmp ip, #0; bxgt lr),
  // whereas stored X = 1 (> 0) rejects replacement.
  const replaceCtx = host('popup');
  await replaceCtx.routeRoP3LogicalTap(0, 200);
  await replaceCtx.routeRoP3LogicalTap(1, 205);
  assert.equal(replaceCtx.canvas.dataset.rop3SoftkeyTap, '1,205:popup:latched');
  await replaceCtx.routeRoP3LogicalTap(120, 210);
  assert.equal(replaceCtx.canvas.dataset.rop3SoftkeyTap, '120,210:popup:busy');
  assert.equal(replaceCtx.rop3EventTouchPending.lx, 1);
  assert.equal(replaceCtx.consumeRoP3EventTouch(), 'popup');
  assert.deepEqual(replaceCtx.calls, ['dismissPopup']);
});

