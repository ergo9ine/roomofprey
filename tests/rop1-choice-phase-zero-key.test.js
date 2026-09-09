import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { makeS05TouchHost } from './helpers/s05-touch-host.js';
import { makeS05Host } from './helpers/s05-input-host.js';
import { loadFunctions, listenerSource } from './helpers/host-input-source.js';
import { isOrdinaryPopupAckEvent } from '../src/ui/native-acquisition.js';
import { decodeFunctionChunk } from '../src/game/script.js';
import { createNativeChoice } from '../src/ui/native-choice.js';
import { choiceRequestFor } from '../src/game/native-choice-host.js';

const maps = JSON.parse(readFileSync(new URL('../public/assets/maps.json', import.meta.url), 'utf8')).maps;

function closingChoice(phase, pack = 1, sourceMapId = null) {
  const h = makeS05TouchHost({ choice: true, pack });
  const c = h.c;
  if (sourceMapId !== null) {
    // Use the shipped choice and its opcode20 suffix in a bounded entry
    // fixture; reaching phase0 below is an explicit component receipt.
    const source = maps.find(map => map.id === sourceMapId);
    const chunk = source.functions.chunks.find(chunk => decodeFunctionChunk(Buffer.from(chunk.hex, 'hex'))
      .some(instruction => instruction.opcode === (sourceMapId === 0 ? 51 : 50)));
    const choice = decodeFunctionChunk(Buffer.from(chunk.hex, 'hex'))
      .find(instruction => instruction.opcode === (sourceMapId === 0 ? 51 : 50));
    const map = h.session.mapsById.get(900);
    map.functions.chunks.find(chunk => chunk.id === 1).hex = chunk.hex.slice(choice.byteOffset * 2);
    map.strings = source.strings;
    h.session.enterMap(900);
    c.choiceOwner = { session: h.session, id: h.session.select.id,
      controller: createNativeChoice(choiceRequestFor(h.session.snapshot())), pendingPoint: null };
    c.lastSnap = h.session.snapshot();
    h.session.drainEffects();
  }
  Object.assign(c, {
    ackFocusedItemNoticeEnter: () => false, ackFocusedCombineInstructionEnter: () => false,
    menuAcquireQueue: [], isOrdinaryPopupAckEvent, isEditableKeyTarget: () => false,
    isNativeActivatableTarget: () => false, tickDialogueReveal: () => false,
  });
  loadFunctions(c, ['keyActionFor', 'keyContextAllows', 'skipEntryAllows', 'handleChoiceKey']);
  const keydown = vm.runInContext(`(${listenerSource('keydown', 'ackFocusedItemNoticeEnter')})`, c);
  if (phase < 9) c.choiceConfirmRow(0, c.choiceOwner.id);
  while (c.choiceOwner.controller.snapshot().phase > phase) c.choiceOwner.controller.onPaintSuccess();
  return { ...h, hash(extra = {}) {
    const event = { key: '#', code: 'Digit3', shiftKey: true, repeat: false,
      target: { tagName: 'BODY' }, preventDefault() { this.defaultPrevented = true; }, ...extra };
    keydown(event);
    return event;
  }, press(extra = {}) {
    const event = { key: 'Enter', code: 'Enter', repeat: false,
      target: { tagName: 'BODY' }, preventDefault() { this.defaultPrevented = true; }, ...extra };
    keydown(event);
    return event;
  } };
}

// EventMgr_drawSelect 0x35bec..0x35bf4 leaves phase0 for one frame;
// EventMgr_isSelectPopup 0x35554..0x35560 tests signed phase>0.
// EventMgr_KeyPressed 0x37994..0x379c0 therefore accepts # at phase0.
for (const phase of [9, 8, 1, 0]) {
  test(`S05-V05 actual keydown at choice phase${phase} ${phase === 0 ? 'accepts' : 'ignores'} #`, () => {
    const h = closingChoice(phase), before = h.c.choiceOwner.controller.snapshot();
    h.hash();
    assert.equal(h.session.skipping, phase === 0);
    assert.equal(h.c.choiceOwner.controller.snapshot().phase, phase, 'keydown never advances the closing paint');
    assert.equal(h.c.choiceOwner.controller.snapshot().closed, before.closed);
    assert.equal(h.session.wait, 'select', 'the existing paint owns final handoff');
  });
}

test('S05-V05 a stale/detached phase0 controller never authorizes skip', () => {
  const h = closingChoice(0), snap = h.session.snapshot(), ctrl = h.c.choiceOwner.controller.snapshot();
  assert.equal(h.c.skipEntryAllows(snap, ctrl), true);
  for (const bad of [{ ...ctrl, id: 'stale' }, { ...ctrl, detached: true },
    { ...ctrl, closed: true }, { ...ctrl, phase: 1 }, null]) {
    assert.equal(h.c.skipEntryAllows(snap, bad), false);
  }
});

test('S05-V05 repeated hash enters skip while modified hash keys retain host delivery guards', () => {
  // S05-V01: onHandleEvent 0x56974..0x56990 delivers every # DOWN including repeats to EventMgr
  const hRepeat = closingChoice(0); hRepeat.hash({ repeat: true }); assert.equal(hRepeat.session.skipping, true);
  for (const extra of [{ ctrlKey: true }, { isComposing: true }]) {
    const h = closingChoice(0); h.hash(extra); assert.equal(h.session.skipping, false);
  }
  // S05-02: an AltGr (Ctrl+Alt) or Option (Alt) '#' is the phone # key
  // (dispatchKeyEvent 0x3d574 / toWipiKey 0x3d634) and enters skip.
  for (const extra of [{ altKey: true }, { ctrlKey: true, altKey: true }]) {
    const h = closingChoice(0); h.hash(extra); assert.equal(h.session.skipping, true);
  }
});

test('other packs retain their closing-choice hash handling', () => {
  for (const pack of [2, 3, 4, 5, 6]) {
    const h = closingChoice(0, pack); h.hash(); assert.equal(h.session.skipping, false);
  }
});

// EventMgr_isSelectPopup 0x35554..0x35560 is false at phase0.
// With skip armed, EventMgr_tickMovie 0x37d80..0x37d88 falls through to
// the op50/51 arm at 0x37d44: retire it at 0x37d50..0x37d60, then
// EventMgr_tickEvent 0x39584 -> 0x3960c runs the opcode20 continuation.
// EventMgr_Render 0x396a8..0x396c8 does this BEFORE its skip paint gate.
for (const sourceMapId of [0, 9]) {
  test(`S05-V05 shipped map${sourceMapId} choice resumes on the next scheduled tick while rendering is skipped`, async () => {
    const h = closingChoice(0, 1, sourceMapId), c = h.c;
    // Execute the complete production renderGame, including its early skip
    // return. A render-call spy would hide the original deadlock.
    loadFunctions(c, ['renderGame']);
    const pending = [], render = c.renderGame;
    c.renderGame = (...args) => { const task = render(...args); pending.push(task); return task; };
    const owner = c.choiceOwner, id = owner.id, quest = h.session.select.questId;
    const effects = [];
    c.processEffects = rows => effects.push(...rows);
    c.pagesCache = { key: null, pages: [] };
    c.gameFrame = 100;
    h.session.drainEffects();
    h.hash();
    assert.equal(h.session.skipping, true);
    assert.equal(h.session.select.id, id, 'input must not resume inline');
    assert.equal(c.gameFrame, 100, 'input must not run MainFrame_Process');
    await c.renderGame(c.request);
    assert.equal(h.session.select.id, id, 'incidental render must not resume');
    assert.equal(c.gameFrame, 100, 'incidental render must not advance the counter');
    h.step();
    await Promise.all(pending);
    assert.equal(h.session.error, null);
    assert.equal(h.session.wait, 'yieldTo', 'the next event tick executes the shipped opcode20');
    assert.equal(h.session.yieldTo.op, 20);
    assert.equal(h.session.yieldTo.eventId, sourceMapId === 0 ? 14 : 9);
    assert.equal(h.session.select, null);
    assert.equal(h.session.skipping, true, 'resuming a choice must not clear skip');
    assert.deepEqual(effects.filter(row => row.type === 'selectResume').map(row => row.selectId), [id]);
    assert.equal(effects.some(row => row.type === 'selectResult'), false, 'quest must not be committed twice');
    assert.equal(effects.find(row => row.type === 'selectResume').questId, quest);
    assert.equal(owner.controller.snapshot().phase, 0, 'no fabricated successful paint');
    assert.equal(pending.length, 2, 'incidental and scheduled production renders both reach the skip gate');
    // MainFrame_Process 0x4e408..0x4e410: 100 -> 101. The phase-zero
    // tickMovie arm (0x37d44..0x37d60) does not call initTextBox; opcode20
    // is only pending here. Its FOLLOWING tick calls endEvent 0x395b8 ->
    // initTemp 0x38014 -> initTextBox 0x37f70, which resets at 0x360b4.
    assert.equal(c.gameFrame, 101, 'choice retirement must preserve this Process increment');
    const map = h.session.mapsById.get(900), target = h.session.yieldTo.eventId;
    // A bounded replacement event stays alive so eventReplace, not the
    // separate end-to-idle path, must account for the following reset.
    map.conditions.chunks.push({ id: target, hex: '02' });
    map.functions.chunks.push({ id: 2, hex: '0e02' });
    c.renderGame = () => {};
    h.step();
    // Approved ROP1-B252 (S09-02): the phase-0 '#' is kept across the
    // opcode-20 replacement, so the bounded delay replacement is drained
    // instead of waiting (the APK's endEvent(0) cleared the skip here).
    assert.equal(h.session.wait, null);
    assert.equal(h.session.skipping, false);
    assert.equal(c.gameFrame, 0, 'actual opcode20 replacement resets on the next event tick');
    assert.equal(effects.filter(row => row.type === 'selectResume').length, 1);
    assert.equal(effects.filter(row => row.type === 'selectResult').length, 0);
    assert.equal(effects.some(row => row.type === 'eventReplace' && row.pending !== true), true);
  });
}

test('S05-V05 the choice receipt leaves ordinary textbox retirement unchanged in every shared pack', () => {
  // Pack1 tickTextBox calls initTextBox at 0x3746c; initTextBox resets
  // MainFrame at 0x360b4. Other packs are preservation canaries only.
  for (const pack of [1, 2, 3, 4, 5, 6]) {
    const h = makeS05Host({ pack, script: '25ff070e02', strings: [{ id: 7, text: 'Body' }] });
    h.c.gameFrame = 100;
    if (pack === 1) h.session.requestDialogueAdvance(() => true);
    // Legacy packs advance immediately. Invoke their real API at the VM
    // seam so gameStep can observe the same existing retirement predicate.
    else h.session.tick = () => h.session.advanceDialogue();
    h.step();
    assert.equal(h.session.wait, 'delay', `pack${pack} proceeds to the suffix`);
    assert.equal(h.c.gameFrame, 0, `pack${pack} still resets a retired textbox`);
  }
});

test('S05-V05 a matching skip resume cannot suppress loader or event-replacement resets', () => {
  // Boundary effects are injected at the VM/host seam to isolate reset
  // precedence. This is not a claim that these events share a shipped route.
  // EventMgr_endEvent 0x38014 -> initTemp 0x37f70 -> initTextBox 0x360b4.
  for (const effect of [
    { type: 'frameBoundary', owner: 'loader', phase: 'initialized', destinationRenderOwner: 'event' },
    { type: 'eventReplace', pending: false },
  ]) {
    const h = closingChoice(0, 1, 0), finish = h.session.finishSelectResume.bind(h.session);
    h.session.finishSelectResume = id => {
      const result = finish(id);
      h.session.effects.push(effect);
      return result;
    };
    h.c.pagesCache = { key: null, pages: [] };
    h.c.gameFrame = 100;
    h.hash();
    h.step();
    assert.equal(h.session.wait, 'yieldTo');
    assert.equal(h.c.gameFrame, 0, effect.type);
  }
});

test('S05-V05 the scheduled skip resume rejects mismatched and unfinished owners', () => {
  for (const invalid of ['session', 'owner-id', 'controller-id', 'detached', 'closed', 'phase', 'unconfirmed']) {
    const h = closingChoice(0), owner = h.c.choiceOwner;
    if (invalid === 'session') owner.session = {};
    else if (invalid === 'owner-id') owner.id = 'stale';
    else if (invalid === 'controller-id') {
      const snapshot = owner.controller.snapshot();
      owner.controller = { snapshot: () => ({ ...snapshot, id: 'stale' }) };
    } else if (invalid === 'detached') owner.controller.teardown();
    else if (invalid === 'closed') owner.controller.onPaintSuccess();
    else if (invalid === 'phase') {
      const snapshot = owner.controller.snapshot();
      owner.controller = { snapshot: () => ({ ...snapshot, phase: 1 }) };
    } else h.session.select.confirmed = false;
    h.session.setSkipEvent(true);
    const before = h.session.select.id;
    h.step();
    assert.equal(h.session.wait, 'select', invalid);
    assert.equal(h.session.select.id, before, invalid);
    assert.equal(h.session.skipping, true, invalid);
    assert.equal(h.session.drainEffects().some(row => row.type === 'selectResume'), false, invalid);
  }
});

// S10-01: EventMgr_isSelectPopup 0x35534 (type==3 AND signed phase>0) returns 0
// at choice phase 0, so EventMgr_KeyPressed 0x37924 returns via 0x3792c beq
// 0x37994 and OK (isOkKey 0x51628: -5 / 0x35) reaches 0x379d0..0x379f8: with
// no live text box (B235), no Nt popup and no script delay it returns
// silently at 0x37920. EventMgr_drawSelect 0x35bec..0x35bf4 leaves phase 0
// after the last confirm paint, so the frame below is the real one-frame
// hand-over window. The port must stay silent on all four confirm keys here;
// '#' / NumpadSubtract keep arming skip (B252), phases 8..1 and the open
// choice are unchanged.
for (const sourceMapId of [0, 9]) {
  for (const extra of [
    { key: 'Enter', code: 'Enter' },
    { key: ' ', code: 'Space' },
    { key: '5', code: 'Digit5' },
    { key: '5', code: 'Numpad5' },
  ]) {
    test(`S10-01 shipped map${sourceMapId} ${extra.code} at phase0 is silent and the script resumes`, () => {
      const h = closingChoice(0, 1, sourceMapId);
      const notifications = [];
      h.c.notify = message => notifications.push(message);
      const id = h.session.select.id;
      h.press(extra);
      assert.deepEqual(notifications, [], 'no status-line notice at phase 0');
      assert.equal(h.session.skipping, false, 'input must not arm skip');
      assert.equal(h.session.wait, 'select', 'input must not advance inline');
      assert.equal(h.session.select.id, id, 'input must not resume inline');
      assert.equal(h.c.choiceOwner.controller.snapshot().phase, 0, 'keydown never paints the phase');
      h.step();
      assert.equal(h.session.select, null, 'the scheduled tick retires the choice as before');
      assert.equal(h.session.wait, 'yieldTo', 'the shipped opcode20 continuation runs');
      assert.equal(h.session.yieldTo.op, 20);
      assert.equal(h.session.yieldTo.eventId, sourceMapId === 0 ? 14 : 9);
    });
  }
}

for (const phase of [8, 5, 1]) {
  test(`S10-01 confirm at phase${phase} stays silent (unchanged)`, () => {
    const h = closingChoice(phase);
    const notifications = [];
    h.c.notify = message => notifications.push(message);
    const id = h.session.select.id;
    h.press({ key: 'Enter', code: 'Enter' });
    assert.deepEqual(notifications, []);
    assert.equal(h.session.skipping, false);
    assert.equal(h.session.wait, 'select', 'the existing paint owns final handoff');
    assert.equal(h.session.select.id, id);
    assert.equal(h.c.choiceOwner.controller.snapshot().phase, phase, 'keydown never advances the closing paint');
  });
}

test('S10-01 confirm at the open phase-9 choice still confirms (unchanged)', () => {
  const h = closingChoice(9);
  const notifications = [];
  h.c.notify = message => notifications.push(message);
  h.press({ key: 'Enter', code: 'Enter' });
  assert.deepEqual(notifications, []);
  assert.equal(h.session.select.confirmed, true, 'the open choice is still answered by OK');
  assert.equal(h.c.choiceOwner.controller.snapshot().phase, 8, 'confirm arms the countdown');
});

test('S10-01 NumpadSubtract still arms skip at phase0 (B252)', () => {
  const h = closingChoice(0);
  const notifications = [];
  h.c.notify = message => notifications.push(message);
  h.press({ key: '-', code: 'NumpadSubtract' });
  assert.deepEqual(notifications, []);
  assert.equal(h.session.skipping, true);
  assert.equal(h.c.choiceOwner.controller.snapshot().phase, 0, 'keydown never advances the closing paint');
});
