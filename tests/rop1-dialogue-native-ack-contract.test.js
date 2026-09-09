// Native ARM assertions + actual GameSession and extracted app input/tick.
// The host fixture isolates rendering/device boundaries; it is not a new
// original-APK execution or a claim of full-frame/playthrough parity.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';
import { HOST_NAMES, loadDialogueChoiceModules, makeDialogueChoiceHost } from '../tools/rop-audit/rop1-dialogue-choice-fast-audit.mjs';
import { readReviewedNative } from '../tools/rop-audit/rop1-minigame-fast-audit.mjs';

const root = resolve(import.meta.dirname, '..');
const source = readFileSync(resolve(root, 'src/app.js'), 'utf8');
const host = extractHostFunctions(source, HOST_NAMES);
const input = extractHostFunctions(source, ['advanceInput', 'afterResume']);
const modules = await loadDialogueChoiceModules(root);
const textOp = [37, 255, 7];
const empty = () => {};

function make(command = textOp, text = 'ABCD') {
  const h = makeDialogueChoiceHost(host, modules, { opcode: 37, command, text }), c = h.ctx;
  Object.assign(c, {
    request: 1, pendingActions: [], paintBusy: false,
    paintOwner: { busy: () => c.paintBusy }, quickSaveOwnsInput: () => false,
    frameErrorOwnsGameplay: () => false, runAction: (_label, action) => action(c.request),
    consumeEntryEffects: empty, resumeTimer: empty, timerStatusText: () => '',
  });
  vm.runInContext(input.source, c);
  h.paint();
  return h;
}

function completed(h) {
  for (let i = 0; i < 4; i++) h.step();
  assert.equal(h.ctx.revealShown, 4);
  assert.equal(h.session.hasPendingNativeWaitAck(), false);
}

test('original textbox key writes only the proceed byte; its later tick owns retirement', () => {
  const n = readReviewedNative(readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32')));
  assert.equal(createHash('sha256').update(n.read(0x35450, 36)).digest('hex'),
    'c0108a88ea76b23eddd0f986e970a09b63ed240a9d794341eb8522bc93843cb0');
  assert.equal(n.read(0x35460, 4).readUInt32LE(), 0xe3a03001, 'mov r3,#1');
  assert.equal(n.read(0x35464, 4).readUInt32LE(), 0xe5c23000, 'strb r3,[r2]');
  assert.equal(n.read(0x35468, 4).readUInt32LE(), 0xe12fff1e, 'return without pumping');
  const w = n.read(0x3746c, 4).readUInt32LE();
  assert.equal(w >>> 24, 0xeb);
  assert.equal(0x3746c + 8 + ((w << 8) >> 8) * 4, 0x36000, 'tickTextBox -> initTextBox');
  const zero = n.read(0x373bc, 4).readUInt32LE();
  assert.equal(zero >>> 24, 0x0a);
  assert.equal(0x373bc + 8 + ((zero << 8) >> 8) * 4, 0x37458, 'zero-total bypasses proceed clearing');
  const initialize = n.read(0x37458, 4).readUInt32LE();
  assert.equal(0x37458 + 8 + ((initialize << 8) >> 8) * 4, 0x372a8);
  assert.equal(n.read(0x3745c, 4).readUInt32LE(), 0xe3a00001, 'zero-total returns waiting, not retirement');
});

test('final ACK retains actual textbox/frame, duplicates coalesce, one regular tick retires without painting', () => {
  const h = make(), c = h.ctx;
  completed(h); c.gameFrame = 17;
  const textbox = h.session.dialogue, queue = h.session.funcQueue[0], paints = h.paints.length;
  let pumps = 0;
  const pump = h.session.pump.bind(h.session);
  h.session.pump = () => { pumps++; return pump(); };
  c.advanceInput();
  assert.equal(h.session.dialogue, textbox);
  assert.equal(h.session.wait, 'dialogue');
  assert.equal(h.session.funcQueue[0], queue);
  assert.equal(c.gameFrame, 17);
  assert.equal(h.session.hasPendingNativeWaitAck(), true);
  for (let i = 0; i < 5; i++) c.advanceInput();
  assert.equal(h.paints.length, paints); assert.equal(pumps, 0);
  h.step();
  assert.equal(pumps, 1); assert.equal(h.session.wait, null);
  assert.equal(h.session.hasPendingNativeWaitAck(), false);
  assert.equal(c.gameFrame, 0); assert.equal(h.paints.length, paints);
  h.step();
  assert.equal(pumps, 2, 'ordinary idle owns its next tick, not a duplicate ACK');
  assert.equal(c.gameFrame, 1); assert.equal(h.paints.length, paints + 1);
});

test('a new dialogue or delay created by ACK is not additionally serviced in the same tick', () => {
  for (const tail of [textOp, [14, 3]]) {
    const h = make([...textOp, ...tail]); completed(h);
    const old = h.session.dialogue;
    h.ctx.advanceInput(); h.step();
    assert.equal(h.session.hasPendingNativeWaitAck(), false);
    assert.equal(h.ctx.gameFrame, 0);
    if (tail === textOp) {
      assert.notEqual(h.session.dialogue, old);
      assert.equal(h.ctx.revealShown, 0);
      assert.equal(h.paints.at(-1).drawn, 0);
      h.step(); assert.equal(h.ctx.revealShown, 1);
    } else {
      assert.equal(h.session.wait, 'delay'); assert.equal(h.session.delayTicks, 3);
      h.step(); assert.equal(h.session.delayTicks, 2);
    }
  }
});

test('partial reveal and page turn wait for one regular service without retiring the textbox', () => {
  const h = make(textOp, 'A'.repeat(150)), c = h.ctx, owner = h.session.dialogue;
  h.step(); assert.equal(c.revealShown, 1);
  const count = h.paints.length;
  c.advanceInput();
  assert.equal(h.session.hasPendingNativeWaitAck(), true);
  assert.equal(c.revealShown, 1); assert.equal(h.paints.length, count);
  h.step(); assert.equal(h.session.hasPendingNativeWaitAck(), false);
  const full = c.revealShown;
  c.advanceInput(); assert.equal(c.pageIndex, 0); assert.equal(c.revealShown, full);
  assert.equal(h.paints.length, count + 1);
  h.step();
  assert.equal(c.pageIndex, 1); assert.equal(c.revealShown, 0);
  assert.equal(h.session.dialogue, owner); assert.equal(h.session.hasPendingNativeWaitAck(), false);
  assert.equal(h.paints.length, count + 2);
  h.step(); assert.equal(c.revealShown, 1);
});

test('ordinary zero-total birth retains one proceed bit through initialization, then fills on the next service', () => {
  const h = make(), c = h.ctx, initialPaints = h.paints.length;
  assert.equal(c.pagesCache.nativePagePending, true);
  c.advanceInput(); const ack = h.session.nativeWaitAck;
  for (let i = 0; i < 5; i++) c.advanceInput();
  assert.equal(h.session.nativeWaitAck, ack);
  assert.equal(c.revealShown, 0); assert.equal(c.gameFrame, 0);
  assert.equal(h.paints.length, initialPaints);
  h.step();
  assert.equal(c.gameFrame, 1); assert.equal(c.revealShown, 1);
  assert.equal(c.pagesCache.nativePagePending, false);
  assert.equal(h.session.nativeWaitAck, ack, 'zero-total branch does not clear proceed');
  assert.equal(h.session.nativeDialogueServiceCount, 1);
  assert.equal(h.paints.length, initialPaints + 1);
  h.step();
  assert.equal(c.gameFrame, 2); assert.equal(c.revealShown, 4);
  assert.equal(h.session.nativeDialogueServiceCount, 2);
  assert.equal(h.session.hasPendingNativeWaitAck(), false);
  assert.equal(h.paints.length, initialPaints + 2);
});

test('synthetic truly empty text preserves native zero-total waiting instead of inventing a forced retirement', () => {
  const h = make(textOp, '');
  assert.equal(h.ctx.pagesCache.pages[0].rawEnd, h.ctx.pagesCache.pages[0].rawStart);
  h.ctx.advanceInput(); const ack = h.session.nativeWaitAck, owner = h.session.dialogue;
  for (let i = 1; i <= 3; i++) {
    h.step();
    assert.equal(h.session.nativeWaitAck, ack); assert.equal(h.session.dialogue, owner);
    assert.equal(h.session.wait, 'dialogue'); assert.equal(h.ctx.revealShown, 0);
    assert.equal(h.ctx.gameFrame, i);
  }
  // Static recovered 71-map/1017-function census has no empty raw text or
  // zero-raw page among 4686 ordinary text sites / 4705 laid-out page sites.
});

test('proceed chooses from the current page at service, never an input-time partial/page/final action', () => {
  const h = make([...textOp, ...textOp]), c = h.ctx;
  h.step(); assert.equal(c.revealShown, 1);
  c.advanceInput(); const old = h.session.dialogue;
  // Controlled service-seam fixture: advance the real natural-reveal owner
  // after receipt, before the reserved callback. This is not a route claim.
  for (let i = 0; i < 3; i++) c.tickDialogueReveal(h.session.snapshot(), old);
  assert.equal(c.revealShown, 4);
  h.step();
  assert.notEqual(h.session.dialogue, old, 'the current complete last page retires');
  assert.equal(c.revealShown, 0); assert.equal(c.gameFrame, 0);
  const k = make(textOp, 'A'.repeat(150)); k.step(); k.ctx.advanceInput();
  const page = k.ctx.pagesCache.pages[0];
  for (let i = 0; i < page.rawEnd + 1; i++) k.ctx.tickDialogueReveal(k.session.snapshot(), k.session.dialogue);
  k.step(); assert.equal(k.ctx.pageIndex, 1); assert.equal(k.ctx.revealShown, 0);
});

test('actual scheduled birth-paint receipt is single-use and rejects stale request/sequence/owner/ACK', async () => {
  const h = make(), c = h.ctx, render = c.renderGame;
  let receipt = null;
  c.renderGame = (token, proof) => { receipt = proof; return render(token); };
  c.advanceInput(); h.step();
  assert.equal(h.session.hasPendingNativeWaitAck(), true);
  assert.equal(receipt.service.sequence, 1); assert.equal(receipt.service.ack, h.session.nativeWaitAck);
  let downstream = 0;
  const isolated = vm.createContext({ session: h.session, request: 1, gate: { isCurrent: t => t === 1 }, nativeTitleReturnOwnsInput: () => false,
    // Pack1 menu-return guard precedes ACK admission; no menu owner exists in these isolated contexts.
    menuRepaintWanted: null, nativeMenu: { isOpen: () => false } });
  // Stop at a later existing owner guard, counting whether the authentic
  // production render function passed its ACK admission. No canvas claim.
  Object.defineProperty(isolated, 'lastSnap', { get() { downstream++; return { wait: 'credits' }; } });
  vm.runInContext(extractHostFunctions(source, ['renderGame']).source, isolated);
  for (const wrong of [null, true, { ...receipt, session: {} }, { ...receipt, request: 2 },
    { ...receipt, service: { ...receipt.service } }, { ...receipt, service: null },
    { ...receipt, service: { ...receipt.service, sequence: 0 } }]) {
    await isolated.renderGame(1, wrong); assert.equal(downstream, 0);
  }
  isolated.request = 2;
  await isolated.renderGame(1, receipt); assert.equal(downstream, 0);
  isolated.request = 1;
  await isolated.renderGame(1, receipt);
  assert.equal(receipt.service.consumed, true); assert.ok(downstream > 0);
  const after = downstream;
  await isolated.renderGame(1, receipt); assert.equal(downstream, after);
  await isolated.renderGame(1, { ...receipt }); assert.equal(downstream, after, 'cloning the wrapper cannot reuse its service');
  h.step(); c.advanceInput(); // new ACK, same original textbox
  await isolated.renderGame(1, { ...receipt, service: { ...receipt.service, consumed: false } });
  assert.equal(downstream, after, 'old service receipt cannot promote a later ACK');
});

test('ordinary basic/word/caption/control-marker proceed uses the shared raw-source owner once', () => {
  for (const [text, mode, command] of [
    ['A;&B', 'basic', textOp], ['ONE TWO! THREE', 'word', textOp],
    ['안에 뭐가 들어있나?&', 'basic', textOp], ['CAPTION TEXT', 'basic', [38, 7]],
  ]) {
    const h = make(command, text), c = h.ctx;
    c.textRevealMode = mode; h.step();
    const start = { shown: c.revealShown, raw: c.pagesCache.nativeRawOffset, frame: c.gameFrame, paints: h.paints.length };
    c.advanceInput();
    assert.deepEqual({ shown: c.revealShown, raw: c.pagesCache.nativeRawOffset, frame: c.gameFrame, paints: h.paints.length }, start);
    h.step();
    const page = c.pagesCache.pages[c.pageIndex];
    assert.equal(c.pagesCache.nativeRawOffset, page.rawEnd);
    assert.equal(c.revealShown, c.flatPageItems(page).length);
    assert.equal(c.gameFrame, start.frame + 1);
    assert.equal(h.session.hasPendingNativeWaitAck(), false);
  }
});

test('negative eager partial/page and double-service controls expose the saved early-paint/extra-glyph defects', () => {
  const h = make(textOp, 'A'.repeat(150)), c = h.ctx;
  h.step(); const paints = h.paints.length;
  // Reproduce the old input implementation with actual page and paint seams.
  const page = c.pagesCache.pages[0];
  c.revealShown = c.flatPageItems(page).length; c.pagesCache.nativeRawOffset = page.rawEnd;
  c.renderGame(1);
  assert.equal(h.paints.length, paints + 1, 'eager fill paints without a scheduled service');
  c.advanceInput(); h.step();
  assert.equal(c.pageIndex, 1); assert.equal(c.revealShown, 0);
  c.tickDialogueReveal(h.session.snapshot(), h.session.dialogue);
  assert.equal(c.revealShown, 1, 'an extra same-frame reveal reproduces the unwanted first glyph');
});

test('post-latch request/session/map/queue/textbox/wait replacement cancels without advancing a newer owner', () => {
  for (const change of ['request', 'gate', 'session', 'map', 'queue', 'textbox', 'wait']) {
    const h = make([...textOp, ...textOp]), c = h.ctx;
    completed(h); c.advanceInput();
    const original = h.session.dialogue;
    if (change === 'request') c.request = 2;
    if (change === 'gate') c.gate.isCurrent = () => false;
    if (change === 'session') c.session = make().session;
    if (change === 'map') h.session.mapId = 901;
    if (change === 'queue') h.session.funcQueue[0] = { ...h.session.funcQueue[0] };
    if (change === 'textbox') h.session.dialogue = { ...original };
    if (change === 'wait') h.session.wait = 'select';
    const owner = h.session.dialogue;
    let pumps = 0; h.session.pump = () => { pumps++; };
    h.session.tick();
    assert.equal(h.session.hasPendingNativeWaitAck(), false, change);
    assert.equal(h.session.dialogue, owner, change);
    assert.equal(pumps, 0, change);
  }
});

test('pre-latch busy input is bound to the original host and actual owner, not just text ID', () => {
  for (const change of ['request', 'gate', 'session', 'map', 'queue', 'textbox', 'wait']) {
    const h = make([...textOp, ...textOp]), c = h.ctx;
    completed(h); c.paintBusy = true; c.advanceInput();
    assert.equal(c.pendingActions.length, 1);
    if (change === 'request') c.request = 2;
    if (change === 'gate') c.gate.isCurrent = () => false;
    if (change === 'session') c.session = make().session;
    if (change === 'map') h.session.mapId = 901;
    if (change === 'queue') h.session.funcQueue[0] = { ...h.session.funcQueue[0] };
    if (change === 'textbox') h.session.dialogue = { ...h.session.dialogue };
    if (change === 'wait') h.session.wait = 'select';
    const owner = c.session.dialogue;
    c.paintBusy = false; c.pendingActions.shift().thunk();
    assert.equal(c.session.dialogue, owner, change);
    assert.equal(c.session.hasPendingNativeWaitAck(), false, change);
  }
  const h = make(); completed(h);
  h.ctx.paintBusy = true; h.ctx.advanceInput(); h.ctx.paintBusy = false;
  h.ctx.pendingActions.shift().thunk();
  assert.equal(h.session.hasPendingNativeWaitAck(), true, 'unchanged queued owner remains usable');
});

test('generic ACK input does not escape loader/choice/mini/terminal/menu/pause owners', () => {
  for (const wait of ['loader', 'select', 'minigame', 'credits', 'gameover']) {
    const h = make(); completed(h); h.session.wait = wait;
    h.ctx.advanceInput();
    assert.equal(h.session.hasPendingNativeWaitAck(), false, wait);
    assert.equal(h.session.wait, wait);
    assert.throws(() => h.session.requestDialogueAdvance(() => true), /invalid dialogue owner/);
  }
  for (const owner of ['menu', 'mini', 'paused']) {
    const h = make(); completed(h);
    if (owner === 'menu') h.ctx.nativeMenu.isOpen = () => true;
    if (owner === 'mini') h.ctx.mg = {};
    if (owner === 'paused') h.ctx.paused = true;
    h.ctx.advanceInput(); assert.equal(h.session.hasPendingNativeWaitAck(), false, owner);
  }
});

test('skip and map/reset ownership cannot preserve or replay a stale native ACK', () => {
  const h = make([...textOp, 14, 3]); completed(h); h.ctx.advanceInput();
  h.session.setSkipEvent(true); h.session.tick();
  assert.equal(h.session.hasPendingNativeWaitAck(), false);
  for (const action of ['enterMap', 'resetTransient', 'endEventToIdle']) {
    const k = make(); completed(k); k.ctx.advanceInput();
    k.session[action](900);
    assert.equal(k.session.hasPendingNativeWaitAck(), false, action);
  }
});

test('incidental production renderGame returns before any scene/paint dependency while ACK is pending', async () => {
  const h = make(); completed(h); h.ctx.advanceInput();
  // Only session exists: reaching any later renderer dependency fails loudly.
  const c = vm.createContext({ session: h.session, nativeTitleReturnOwnsInput: () => false,
    // Pack1 menu-return guard precedes ACK admission; no menu owner exists in these isolated contexts.
    menuRepaintWanted: null, nativeMenu: { isOpen: () => false } });
  vm.runInContext(extractHostFunctions(source, ['renderGame']).source, c);
  await c.renderGame(1); await c.renderGame(1);
  assert.equal(h.session.hasPendingNativeWaitAck(), true);
  assert.equal(h.session.wait, 'dialogue');
});

test('legacy direct VM API and non-Pack1 host ACK remain immediate', () => {
  const h = make(); h.session.advanceDialogue();
  assert.equal(h.session.wait, null); assert.equal(h.session.hasPendingNativeWaitAck(), false);
  const finalOnly = make(); finalOnly.session.requestDialogueAdvance(() => true);
  assert.equal(finalOnly.session.wait, 'dialogue');
  finalOnly.session.tick(); assert.equal(finalOnly.session.wait, null);
  const p2 = make(); completed(p2); p2.session.gamePack = { ...p2.session.gamePack, id: 2 };
  assert.equal(p2.session.requestDialogueAdvance(() => true), true);
  for (const id of [3, 4]) {
    const k = make(); completed(k); k.session.gamePack = { ...k.session.gamePack, id };
    assert.throws(() => k.session.requestDialogueAdvance(() => true), /requires Pack1/);
    k.ctx.advanceInput();
    assert.equal(k.session.wait, null); assert.equal(k.session.hasPendingNativeWaitAck(), false);
  }
});

test('serialization refuses pending host ACKs without mutation; normal legacy roundtrip remains valid', () => {
  const h = make([...textOp, ...textOp]);
  const restore = data => modules.core.GameSession.deserialize(data, {
    mapsJson: { maps: [...h.ctx.maps.values()] }, spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 240, h: 320 } },
  });
  const before = h.session.serialize(), restored = restore(before);
  assert.deepEqual(restored.serialize(), before);
  assert.equal(restored.hasPendingNativeWaitAck(), false);
  completed(h); h.ctx.advanceInput();
  const pending = h.session.nativeWaitAck, snap = h.session.snapshot();
  assert.throws(() => h.session.serialize(), /pending native acknowledgement/);
  assert.equal(h.session.nativeWaitAck, pending);
  assert.deepEqual(h.session.snapshot(), snap);
  h.session.tick();
  assert.equal(h.session.hasPendingNativeWaitAck(), false);
  assert.deepEqual(restore(h.session.serialize()).serialize(), h.session.serialize());
  h.session.advanceDialogue();
  assert.equal(h.session.wait, null);
  assert.deepEqual(restore(h.session.serialize()).serialize(), h.session.serialize());
});

test('closed popup cannot serialize an orphan wait; cancellation restores a valid save without pumping', () => {
  const h = make();
  const map = { ...h.ctx.maps.get(900), functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '1700' }] } };
  const options = { mapsJson: { maps: [map] }, spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 240, h: 320 } } };
  const s = new modules.core.GameSession(options); s.loadMap(900);
  const popup = s.popup, before = s.serialize();
  assert.equal(s.requestPopupDismiss(() => true), true);
  assert.equal(s.popup, null); assert.equal(s.wait, 'popup');
  const pending = s.nativeWaitAck, snap = s.snapshot();
  assert.throws(() => s.serialize(), /pending native acknowledgement/);
  assert.equal(s.nativeWaitAck, pending); assert.deepEqual(s.snapshot(), snap);
  s.cancelNativeWaitAck();
  assert.equal(s.popup, popup); assert.deepEqual(s.serialize(), before);
  const restored = modules.core.GameSession.deserialize(s.serialize(), options);
  assert.deepEqual(restored.serialize(), before);
  assert.equal(restored.hasPendingNativeWaitAck(), false);
});

test('negative immediate-pump control reproduces the early room paint before scheduled retirement', () => {
  const h = make(); completed(h);
  const before = h.paints.length;
  h.session.requestDialogueProceed = () => { h.session.advanceDialogue(); h.ctx.afterResume(1); };
  h.ctx.advanceInput();
  assert.equal(h.session.wait, null);
  assert.equal(h.paints.length, before + 1);
  assert.equal(h.paints.at(-1).wait, null);
  h.step(); assert.equal(h.paints.length, before + 2);
});
