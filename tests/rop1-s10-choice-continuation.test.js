import test from 'node:test';
import assert from 'node:assert/strict';
import { makeS05Host } from './helpers/s05-input-host.js';
import { loadFunctions } from './helpers/host-input-source.js';
import { createNativeChoice, pointInRowInclusive } from '../src/ui/native-choice.js';
import { buildNativeChoicePlan, validateNativeChoiceAssets } from '../src/render/native-choice.js';
import { choiceRequestFor, createChoicePaintTracker, isChoiceSoftkeyPoint, isSameChoiceReceipt, isSameOwnerSession } from '../src/game/native-choice-host.js';

function frames(opcode = 51, pack = 1, suffix = [20, 2]) {
  const command = opcode === 50 ? [50, 7, 8, 9, 10, 3, 4, 5] : [51, 7, 8, 9, 3, 4];
  const h = makeS05Host({ pack, script: Buffer.from([...command, ...suffix]).toString('hex'), strings: [
    { id: 7, text: 'Choose' }, { id: 8, text: 'First' }, { id: 9, text: 'Second' }, { id: 10, text: 'Third' },
  ] });
  const { c, session } = h;
  session.nativeCursorInput = null; // The controlled event owns the frame, without a room cursor.
  const map = session.mapsById.get(900);
  map.conditions.chunks.push({ id: 2, hex: '02' });
  map.functions.chunks.push({ id: 2, hex: '25ff07' });
  const owner = { session, id: session.select.id, controller: createNativeChoice(choiceRequestFor(session.snapshot())) };
  const paints = [], effects = [], tasks = [];
  const noop = () => {};
  let busy = false;
  Object.assign(c, {
    choiceOwner: owner, choicePaintTracker: createChoicePaintTracker(),
    buildNativeChoicePlan, validateNativeChoiceAssets, isSameChoiceReceipt, isSameOwnerSession,
    isChoiceSoftkeyPoint, pointInRowInclusive,
    quickSaveState: null, menuRepaintWanted: null, pagesCache: {}, INSPECT: false,
    tickDialogueReveal: () => false, nativeTitleReturnOwnsInput: () => false,
    syncChoiceOwner: () => session.wait === 'select' ? owner : null,
    probeChoiceDrawable: noop, paintSessionAcquisitionOverlay: noop,
    resolveChoiceArt: async () => ({ rmgm: [null, { width: 1, height: 1 }], font: { drawLine: noop } }),
    // Art/raster are separate seams: execute the COMPLETE production
    // Process/render/receipt path with deterministic successful frames.
    buildSceneState: snap => ({ face: null, placedAdvances: [], wait: snap.wait, dialogue: snap.dialogue }),
    paintNativeChoice: (_target, plan) => { paints.at(-1).choicePhase = plan.phase; },
    renderer: {
      prepareScene: async scene => ({ status: 'ready', scene }),
      commitPreparedScene: (prepared, overlays) => {
        paints.push({ ...prepared.scene }); overlays.choice?.({}); return { status: 'painted' };
      },
      render: async scene => { paints.push({ ...scene }); return { status: 'painted' }; },
      present: noop,
    },
    paintOwner: { busy: () => busy, begin: () => { if (busy) return false; busy = true; return true; },
      isOwner: () => busy, finish: () => { busy = false; } },
    processEffects: rows => effects.push(...rows),
    afterResume: () => { c.lastSnap = session.snapshot(); effects.push(...session.drainEffects()); },
  });
  loadFunctions(c, ['renderGame', 'choiceResumeDue', 'choiceReceiptCurrent',
    'queueNativeChoicePoint', 'consumeNativeChoicePoint', 'choiceOwnerLive', 'choiceTapRow', 'choiceConfirmRow']);
  const render = c.renderGame;
  c.renderGame = (...args) => { const task = render(...args); tasks.push(task); return task; };
  owner.controller.handleKey('Enter');
  session.beginSelectConfirm(0, owner.id);
  session.drainEffects();
  return { ...h, owner, paints, effects, async frame() { h.step(); await Promise.all(tasks.splice(0)); } };
}

// EventMgr_Render 0x396a8 calls tickEvent BEFORE drawSelect at 0x39720.
// tickMovie 0x37d44..0x37d60 still waits during phase1; drawSelect stores
// phase0 at 0x35bf4. The following Render first runs the continuation;
// an opcode20 handoff is serviced one further Render later (0x3959c).
for (const opcode of [50, 51]) {
  test(`S10-01 op${opcode}: eight confirmation frames, continuation on frame9, handoff on frame10`, async () => {
    const h = frames(opcode), id = h.owner.id;
    const body = h.session.dialogue;
    h.c.gameFrame = 100;
    for (let frame = 1; frame <= 8; frame++) {
      await h.frame();
      assert.equal(h.owner.controller.snapshot().phase, 8 - frame);
      assert.equal(h.session.wait, 'select', `frame${frame} retains the selection opcode`);
      assert.equal(h.session.select.id, id);
      assert.equal(h.effects.some(row => row.type === 'selectResume'), false);
      assert.equal(h.paints.at(-1).choicePhase, 9 - frame);
    }
    const count = h.paints.length;
    await h.frame();
    assert.equal(h.session.wait, 'yieldTo');
    assert.equal(h.session.yieldTo.op, 20);
    assert.equal(h.session.select, null);
    assert.equal(h.c.gameFrame, 109, 'choice opcode retirement does not initialize the textbox');
    assert.equal(h.effects.filter(row => row.type === 'selectResume').length, 1);
    assert.equal(h.paints.length, count + 1);
    assert.equal(h.paints.at(-1).wait, 'yieldTo', 'continuation runs before the ninth frame is painted');
    assert.equal(h.paints.at(-1).dialogue?.textId, body.textId, 'opcode20 leaves the last textbox until event replacement');
    assert.equal(h.paints.at(-1).choicePhase, undefined, 'no ninth choice-bar paint');
    await h.frame();
    assert.equal(h.session.wait, 'dialogue');
    assert.equal(h.session.dialogue.textId, 7);
    assert.notEqual(h.session.dialogue, body);
    assert.equal(h.paints.length, count + 1, 'opcode20 handoff holds the previous framebuffer');
    assert.equal(h.c.gameFrame, 0);
    assert.equal(h.effects.filter(row => row.type === 'eventReplace' && !row.pending).length, 1);
  });
}

// EventMgr_checkTouchPoint 0x3579c -> 0x357bc treats phase0 as non-select;
// MainFrame_checkPointSoftKey 0x4dc70..0x4dc80 sends '#', and
// EventMgr_KeyPressed 0x379ac..0x379c0 sets skip BEFORE tickEvent 0x396a8.
// The continuation runs, but EventMgr_Render 0x396b4..0x396c8 holds the
// eighth complete framebuffer. A menu-only assertion misses that difference.
for (const opcode of [50, 51]) {
  for (const next of [20, 14]) {
    test(`S10-01 op${opcode} phase0 softkey: opcode${next} resumes on frame9 without painting`, async () => {
      // onFunctions opcode14 at 0x38b50..0x38b7c stores its operand,
      // then 0x389bc..0x389cc returns skip: a skipped delay continues
      // immediately. A following opcode20 bounds that same event tick.
      const suffix = next === 14 ? [14, 2, 20, 2] : [20, 2];
      const h = frames(opcode, 1, suffix), id = h.owner.id;
      for (let frame = 1; frame <= 8; frame++) await h.frame();
      assert.equal(h.paints.length, 8);
      assert.equal(h.owner.controller.snapshot().phase, 0);
      const retainedFrame = h.paints.at(-1), body = h.session.dialogue;
      h.c.queueNativeChoicePoint(210, 390);
      h.c.queueNativeChoicePoint(120, 150); // Native first-positive-X latch wins.
      assert.equal(h.owner.pendingPoint.x, 210);
      assert.equal(h.session.skipping, false, 'PointPressed only latches until Render');
      await h.frame();
      assert.equal(h.owner.pendingPoint, null);
      assert.equal(h.session.wait, 'yieldTo', 'skip passes opcode14 and reaches the opcode20 boundary');
      assert.equal(h.session.yieldTo.op, 20);
      assert.equal(h.session.dialogue, body, 'opcode20 still retains its old textbox');
      if (next === 14) assert.ok(h.effects.some(row => row.type === 'delay' && row.via === 'skip'));
      assert.equal(h.session.select, null);
      assert.equal(h.effects.filter(row => row.type === 'selectResume' && row.selectId === id).length, 1);
      assert.equal(h.menu.isOpen(), false, 'phase0 softkey is SKIP');
      assert.equal(h.session.skipping, true, 'the touch must arm skip before choice retirement');
      assert.equal(h.paints.length, 8, 'frame9 must hold the eighth confirmation frame');
      assert.equal(h.paints.at(-1), retainedFrame);
      assert.equal(retainedFrame.choicePhase, 1);
    });
  }
}

// MainFrame_setTouchPoint 0x4df1c..0x4df34 keeps the first positive-X
// point even when it misses. EventMgr_checkTouchPoint 0x357ac..0x357b8
// consumes phases8..1 without dispatching the softkey or deferring it.
test('S10-01 locked phase8..1 touches cannot leak into phase0 skip', async () => {
  const h = frames();
  for (let phase = 8; phase >= 1; phase--) {
    h.c.queueNativeChoicePoint(210, 390);
    await h.frame();
    assert.equal(h.owner.pendingPoint, null);
    assert.equal(h.session.skipping, false, `phase${phase} stays locked`);
    assert.equal(h.menu.isOpen(), false);
  }
  await h.frame();
  assert.equal(h.session.wait, 'yieldTo');
  assert.equal(h.session.skipping, false, 'a consumed phase1 touch cannot become a phase0 touch');
  assert.equal(h.paints.length, 9);
});

test('S10-01 phase0 first-point miss blocks the later softkey and preserves the ordinary ninth paint', async () => {
  for (const [x, y] of [[120, 150], [20, 390]]) {
    const h = frames();
    for (let frame = 1; frame <= 8; frame++) await h.frame();
    h.c.queueNativeChoicePoint(x, y);
    h.c.queueNativeChoicePoint(210, 390);
    assert.equal(h.owner.pendingPoint.x, x);
    await h.frame();
    assert.equal(h.owner.pendingPoint, null);
    assert.equal(h.session.wait, 'yieldTo');
    assert.equal(h.session.skipping, false);
    assert.equal(h.menu.isOpen(), false);
    assert.equal(h.paints.length, 9);
  }
});

test('S10-01 incidental phase0 repaint cannot release or execute the continuation', async () => {
  const h = frames();
  for (let i = 0; i < 8; i++) h.owner.controller.onPaintSuccess();
  await h.c.renderGame(h.c.request);
  assert.equal(h.session.wait, 'select');
  assert.equal(h.session.select.id, h.owner.id);
  assert.equal(h.effects.some(row => row.type === 'selectResume'), false);
  await h.frame();
  assert.equal(h.session.wait, 'yieldTo', 'the scheduled event tick still releases the choice');
});

// EventMgr_Render 0x3fb08 calls EventMgr_tickEvent 0x3fb5c BEFORE
// EventMgr_drawSelect 0x3fc04. drawSelect reads +0x1c at 0x3d918, compares
// 8 at 0x3d91c and tail-calls EventMgr_closeEvtPopup 0x39780 from 0x3dc68;
// that close lands after this frame's tickEvent, so the following script
// opcode runs on the NEXT Render. Pack 2 keeps the choice wait/queue until
// the render-tail close (src/game/vm.js finishSelectResume skips pump for
// pack 2): the close frame exposes wait null and the next frame resumes.
test('S10-01 pack2 phase0 close retires in the render tail and resumes next frame', async () => {
  const h = frames(51, 2);
  for (let i = 0; i < 8; i++) await h.frame();
  assert.equal(h.session.wait, 'select');
  assert.equal(h.owner.controller.snapshot().phase, 0);
  const count = h.paints.length;
  await h.frame();
  assert.equal(h.session.wait, null, 'drawSelect closes after this frame tickEvent');
  assert.equal(h.session.select, null);
  assert.equal(h.paints.length, count + 1, 'the closing render still paints');
  assert.equal(h.effects.filter(row => row.type === 'selectResume').length, 1);
  await h.frame();
  assert.equal(h.session.wait, 'yieldTo', 'the next EventMgr_tickEvent resumes the script');
  assert.equal(h.session.yieldTo.op, 20);
  assert.equal(h.effects.filter(row => row.type === 'selectResume').length, 1, 'resume fires once');
});

test('S10-01 other shared packs retain their phase0 post-paint release', async () => {
  for (const pack of [3, 4, 5, 6]) {
    const h = frames(51, pack);
    for (let i = 0; i < 8; i++) await h.frame();
    assert.equal(h.session.wait, 'select', `pack${pack}`);
    await h.frame();
    assert.equal(h.session.wait, 'yieldTo', `pack${pack}`);
    assert.equal(h.effects.filter(row => row.type === 'selectResume').length, 1);
  }
});
