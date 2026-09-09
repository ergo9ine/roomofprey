import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { HOST_NAMES, loadDialogueChoiceModules, makeDialogueChoiceHost } from '../tools/rop-audit/rop1-dialogue-choice-fast-audit.mjs';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';
import { readReviewedNative } from '../tools/rop-audit/rop1-minigame-fast-audit.mjs';

const root = resolve(import.meta.dirname, '..');
const source = readFileSync(resolve(root, 'src/app.js'), 'utf8');
const host = extractHostFunctions(source, HOST_NAMES);
const modules = await loadDialogueChoiceModules(root);
const textOp = [37, 255, 7];
const empty = () => {};

function make(command, text = 'ABCD', candidate = host) {
  const h = makeDialogueChoiceHost(candidate, modules, { opcode: 37, command, text });
  const c = h.ctx;
  Object.assign(c, {
    request: 1, pendingActions: [], paintBusy: false,
    paintOwner: { busy: () => c.paintBusy }, quickSaveOwnsInput: () => false,
    frameErrorOwnsGameplay: () => false, requestAnimationFrame: empty,
    gameTickMs: 50, lastTick: 100, lastPlaytimeTick: 100, playtimeMs: 0,
    lastMenuTick: 0, lastQuickRetry: 0, MENU_CADENCE_MS: 50, menuTickCount: 0,
    tickTimer: empty, resumeTimer: empty, revalidateMenuOwnership: empty,
    runAction: (_label, action) => action(1), consumeEntryEffects: empty,
  });
  vm.runInContext(extractHostFunctions(source, ['advanceInput', 'afterResume', 'frameLoop', 'nextTickAnchor']).source, c);
  const render = c.renderGame;
  c.renderGame = token => { const row = render(token); return row === undefined ? undefined : Promise.resolve(row); };
  h.paint();
  return h;
}

function fillFirstPage(h) {
  h.step(); // Native zero-total initialization services the first prefix.
  const prefix = h.ctx.revealShown;
  h.ctx.advanceInput(); assert.equal(h.ctx.revealShown, prefix);
  h.step();
  assert.equal(h.session.hasPendingNativeWaitAck(), false);
}

test('original EventMgr services the old movie before executing a new textbox opcode', () => {
  const native = readReviewedNative(readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32')));
  const branch = va => { const word = native.read(va, 4).readUInt32LE(); assert.equal(word >>> 24, 0xeb); return va + 8 + ((word << 8) >> 8) * 4; };
  assert.equal(branch(0x3957c), 0x37c28, 'EventMgr_tickEvent -> tickMovie first');
  assert.equal(branch(0x3960c), 0x39380, 'then execute the next script instructions');
  assert.equal(branch(0x37dc0), 0x373a0, 'existing dialogue arm owns tickTextBox');
  assert.equal(branch(0x36f34), 0x353e8, 'frame asks native byte-offset/page-total state');
  assert.equal(native.read(0x36f68, 4).readUInt32LE(), 0xeafffc69, 'completed-or-zero-total page tail calls drawDnArrow');
  assert.ok(source.indexOf('const dialogueAtTickStart = session.dialogue;', source.indexOf('function gameStep('))
    < source.indexOf('session.tick();', source.indexOf('function gameStep(')));
});

test('a textbox born in this tick paints zero glyphs; subsequent ticks reveal normally', () => {
  const h = make([14, 1, ...textOp]);
  assert.equal(h.session.wait, 'delay');
  assert.equal(h.step().revealed, 0);
  assert.equal(h.paints.at(-1).drawn, 0);
  // Approved ROP1-B140 (S09-01): suppress continue arrow on the blank birth frame.
  assert.equal(h.paints.at(-1).arrow, false);
  assert.equal(h.ctx.pagesCache.nativePagePending, true);
  assert.equal(h.step().revealed, 1);
  assert.equal(h.paints.at(-1).arrow, false);
  assert.equal(h.ctx.pagesCache.nativePagePending, false);
  assert.equal(h.step().revealed, 2);
  assert.equal(h.step().revealed, 3); assert.equal(h.paints.at(-1).arrow, false);
  assert.equal(h.step().revealed, 4); assert.equal(h.paints.at(-1).arrow, true);
});

test('a textbox already present before the tick does not receive an extra delay', () => {
  const h = make(textOp);
  assert.equal(h.session.wait, 'dialogue');
  assert.equal(h.step().revealed, 1);
});

test('same-key consecutive dialogue after a real delay gets its own blank birth frame', () => {
  const h = make([...textOp, 14, 1, ...textOp]);
  const oldTextbox = h.session.dialogue, oldKey = h.ctx.dialogueKeyOf(h.session.snapshot());
  fillFirstPage(h); assert.equal(h.ctx.revealShown, 4);
  h.ctx.advanceInput(); assert.equal(h.session.wait, 'dialogue');
  assert.equal(h.session.hasPendingNativeWaitAck(), true);
  h.step(); assert.equal(h.session.wait, 'delay');
  assert.equal(h.session.delayTicks, 1, 'new delay is not serviced in the ACK tick');
  assert.equal(h.step().revealed, 0);
  assert.notEqual(h.session.dialogue, oldTextbox);
  assert.equal(h.ctx.dialogueKeyOf(h.session.snapshot()), oldKey);
  assert.equal(h.step().revealed, 1);
});

test('same-key dialogue created by an OK input paints blank then types on the next real tick', () => {
  const h = make([...textOp, ...textOp]);
  const oldTextbox = h.session.dialogue;
  fillFirstPage(h); h.ctx.advanceInput();
  assert.equal(h.session.dialogue, oldTextbox, 'key input only reserves the acknowledgement');
  assert.equal(h.ctx.revealShown, 4);
  h.step();
  assert.notEqual(h.session.dialogue, oldTextbox);
  assert.equal(h.ctx.revealShown, 0);
  assert.equal(h.paints.at(-1).drawn, 0);
  // Approved ROP1-B140 (S09-01): chained textbox has no continue arrow on its blank birth frame.
  assert.equal(h.paints.at(-1).arrow, false);
  assert.equal(h.step().revealed, 1);
});

test('the reveal owner uses textbox generation even when the previous cache key is identical', () => {
  const h = make([...textOp, ...textOp]);
  fillFirstPage(h);
  const oldTextbox = h.session.dialogue, oldKey = h.ctx.pagesCache.key;
  h.session.advanceDialogue(); // Actual VM creates a new object with the same authored text.
  assert.equal(h.ctx.pagesCache.key, oldKey); assert.equal(h.ctx.revealShown, 4);
  assert.notEqual(h.session.dialogue, oldTextbox);
  assert.equal(h.ctx.tickDialogueReveal(h.session.snapshot(), oldTextbox), false);
  assert.equal(h.ctx.revealShown, 0);
  assert.equal(h.ctx.pagesCache.key, oldKey);
});

test('page completion and page turn retain their own input/reveal boundaries', () => {
  const h = make(textOp, 'A'.repeat(150));
  assert.ok(h.ctx.pagesCache.pages.length > 1);
  fillFirstPage(h); assert.ok(h.ctx.revealShown > 1);
  h.ctx.advanceInput(); assert.equal(h.ctx.pageIndex, 0);
  h.step(); assert.equal(h.ctx.pageIndex, 1); assert.equal(h.ctx.revealShown, 0);
  assert.equal(h.paints.at(-1).drawn, 0);
  assert.equal(h.paints.at(-1).arrow, false, 'page turn is not another textbox birth');
  assert.equal(h.step().revealed, 1);
});

test('pause, menu, hidden app and a pending paint cannot consume the newborn first glyph', () => {
  for (const owner of ['paused', 'menu', 'hidden', 'paint']) {
    const h = make([14, 1, ...textOp]), c = h.ctx;
    c.frameLoop(150); assert.equal(c.revealShown, 0);
    if (owner === 'paused') c.paused = true;
    if (owner === 'menu') c.nativeMenu.isOpen = () => true;
    if (owner === 'hidden') c.appHidden = true;
    if (owner === 'paint') c.paintBusy = true;
    c.frameLoop(200); c.frameLoop(250); assert.equal(c.revealShown, 0, owner);
    c.paused = false; c.nativeMenu.isOpen = () => false; c.appHidden = false; c.paintBusy = false;
    c.frameLoop(300); assert.equal(c.revealShown, 1, owner);
  }
});

test('stale repaint, repeated paint and queued OK input never advance the reveal tick', () => {
  const h = make([14, 1, ...textOp]), c = h.ctx;
  h.step(); c.paintBusy = true; c.advanceInput();
  assert.equal(c.pendingActions.length, 1); assert.equal(c.revealShown, 0);
  assert.equal(c.renderGame(2), undefined); h.paint(); h.paint(); assert.equal(c.revealShown, 0);
  // Approved ROP1-B140 (S09-01): blank birth frame keeps arrow false until pageFullyRevealed.
  assert.equal(c.pagesCache.nativePagePending, true); assert.equal(h.paints.at(-1).arrow, false);
  c.paintBusy = false; c.pendingActions.shift().thunk(); assert.equal(c.revealShown, 0);
  h.step(); assert.equal(c.revealShown, 1); assert.equal(h.session.hasPendingNativeWaitAck(), true);
  h.step(); assert.equal(c.revealShown, 4); assert.equal(h.session.hasPendingNativeWaitAck(), false);
  assert.equal(h.paints.at(-1).arrow, true);
});

test('a skipped-away dialogue cannot advance or transfer its reveal into a replacement', () => {
  const h = make([...textOp, 14, 1, ...textOp]);
  h.ctx.renderGame = empty; // Actual renderGame holds the last frame while skipping.
  h.session.setSkipEvent(true); h.step();
  assert.equal(h.ctx.revealShown, 0);
  assert.notEqual(h.session.wait, 'dialogue');
});

test('negative control that accepts a newborn owner reproduces the one-tick error', () => {
  const needle = 'const newTextbox = session.dialogue !== dialogueAtTickStart;';
  assert.equal(host.source.split(needle).length, 2);
  const bad = { ...host, source: host.source.replace(needle, 'const newTextbox = false;') };
  const h = make([14, 1, ...textOp], 'ABCD', bad);
  assert.equal(h.step().revealed, 1);
});

test('short and empty text keep their ordinary completion arrow after the birth latch clears', () => {
  for (const text of ['', 'A']) {
    const h = make([14, 1, ...textOp], text);
    // Approved ROP1-B140 (S09-01): non-empty 'A' suppresses arrow on the blank birth frame; '' is already 0/0 revealed.
    assert.equal(h.step().arrow, text === ''); assert.equal(h.ctx.pagesCache.nativePagePending, true);
    assert.equal(h.step().arrow, true); assert.equal(h.ctx.pagesCache.nativePagePending, false);
    assert.equal(h.ctx.revealShown, text.length);
  }
});

test('choice birth, typing and completion share the initialized textbox arrow state', () => {
  for (const opcode of [50, 51]) {
    const h = makeDialogueChoiceHost(host, modules, { opcode, text: 'ABCD' });
    // Approved ROP1-B140 (S09-01): choice body also suppresses arrow on its blank birth paint.
    h.paint(); assert.equal(h.paints.at(-1).arrow, false);
    assert.equal(h.ctx.pagesCache.nativePagePending, true);
    for (let shown = 1; shown <= 4; shown++) {
      h.step(); assert.equal(h.ctx.revealShown, shown);
      assert.equal(h.paints.at(-1).drawn, shown);
      assert.equal(h.paints.at(-1).arrow, shown === 4);
      assert.equal(h.ctx.pagesCache.nativePagePending, false);
      assert.equal(h.session.wait, 'select');
    }
  }
});

test('zero-reveal negative control would wrongly display a birth arrow on a later page', () => {
  // Approved ROP1-B140 (S09-01): arrow gating uses pageFullyRevealed without any birth/zero-reveal term.
  const needle = 'if (pageFullyRevealed && frame !== null';
  assert.equal(host.source.split(needle).length, 2);
  const bad = { ...host, source: host.source.replace(needle, 'if ((pageFullyRevealed || revealShown === 0) && frame !== null') };
  const h = make(textOp, 'A'.repeat(150), bad);
  fillFirstPage(h); h.ctx.advanceInput(); h.step();
  assert.equal(h.ctx.pageIndex, 1); assert.equal(h.ctx.pagesCache.nativePagePending, false);
  assert.equal(h.paints.at(-1).arrow, true, 'pageFullyRevealed, not a zero count, is required');
});

test('setTextBox preserves the running MainFrame phase on the blank birth frame', () => {
  const h = make([14, 5, ...textOp]), c = h.ctx;
  const rows = [];
  for (let i = 0; i < 9; i++) {
    h.step(); const scene = c.buildSceneState(h.session.snapshot());
    rows.push({ counter: c.gameFrame, shown: c.revealShown, up: scene.arrow?.up ?? null });
  }
  assert.deepEqual(rows.map(row => row.counter), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
  // Approved ROP1-B140 (S09-01): blank birth frame at counter 5 has no arrow (up: null); completion at counter 9 has up: false.
  assert.deepEqual(rows[4], { counter: 5, shown: 0, up: null });
  assert.equal(rows[5].shown, 1);
  assert.deepEqual(rows[8], { counter: 9, shown: 4, up: false });
});

test('native textbox retirement resets the counter even if the next authored text key is identical', () => {
  const h = make([...textOp, ...textOp]), c = h.ctx;
  for (let i = 0; i < 8; i++) h.step();
  assert.equal(c.gameFrame, 8);
  const oldTextbox = h.session.dialogue, oldKey = c.dialogueKeyOf(h.session.snapshot());
  c.advanceInput(); // Completed text: native key only sets the proceed latch.
  assert.equal(h.session.dialogue, oldTextbox);
  assert.equal(c.gameFrame, 8);
  h.step(); // The regular EventMgr tick owns textbox retirement.
  assert.notEqual(h.session.dialogue, oldTextbox);
  assert.equal(c.dialogueKeyOf(h.session.snapshot()), oldKey);
  assert.equal(c.gameFrame, 0);
  // Approved ROP1-B140 (S09-01): newborn chained textbox has arrow === null on its blank birth frame.
  assert.equal(c.buildSceneState(h.session.snapshot()).arrow, null);
  assert.equal(c.revealShown, 0);
  h.step(); assert.equal(c.gameFrame, 1); assert.equal(c.revealShown, 1);
  for (let i = 0; i < 3; i++) h.step();
  assert.equal(c.gameFrame, 4); assert.equal(c.buildSceneState(h.session.snapshot()).arrow.up, false);
});

test('same-key dialogue born after a delay resets its portrait generation but not global phase', () => {
  const faceOp = [35, 1, 2, 7];
  const h = make([...faceOp, 14, 5, ...faceOp]), c = h.ctx;
  for (let i = 0; i < 8; i++) h.step();
  c.advanceInput(); assert.equal(h.session.wait, 'dialogue'); assert.equal(c.gameFrame, 8);
  h.step(); assert.equal(h.session.wait, 'delay'); assert.equal(c.gameFrame, 0);
  assert.equal(h.session.delayTicks, 5);
  let resets = 0;
  const reset = c.portraits.reset;
  c.portraits.reset = () => { resets++; reset(); };
  for (let i = 0; i < 4; i++) h.step();
  const oldKey = c.lastDialogueKey;
  const resetsBeforeBirth = resets;
  h.step(); assert.equal(h.session.wait, 'dialogue'); assert.notEqual(c.lastDialogueKey, oldKey);
  assert.equal(c.gameFrame, 5); assert.equal(resets, resetsBeforeBirth + 1);
  assert.ok(h.paints.at(-1).faceParts);
});

test('portrait post-paint cadence reads global phase without changing reveal or repaint state', () => {
  const h = make([14, 5, 35, 1, 2, 7], 'A'.repeat(100)), c = h.ctx;
  const frames = [], stepFrames = [];
  const frameFor = c.portraits.frameFor, step = c.portraits.step;
  c.portraits.frameFor = (...args) => { const frame = frameFor(...args); frames.push({ phase: c.gameFrame, frame }); return frame; };
  c.portraits.step = () => { stepFrames.push(c.gameFrame); return step(); };
  for (let i = 0; i < 9; i++) {
    h.step();
    const scene = c.buildSceneState(h.session.snapshot());
    // This host renders synchronously. A successful production paint has the
    // same explicit acknowledgement; stale/repeated scene reads cannot step.
    if (scene.face && c.gameFrame % 3 === 1) c.portraits.step();
    const before = frames.at(-1)?.frame;
    if (scene.face && c.gameFrame % 3 !== 1) {
      h.paint(); assert.equal(frames.at(-1).frame, before);
    }
  }
  assert.deepEqual(stepFrames, [7]);
  assert.equal(frames.find(row => row.phase === 5).frame, 0);
  assert.equal(frames.find(row => row.phase === 8).frame, 1);
});

test('movieSkip retirement resets MainFrame but ordinary reveal ticks do not', () => {
  const h = make([...textOp, 14, 1, ...textOp]), c = h.ctx;
  h.step(); h.step(); assert.equal(c.gameFrame, 2);
  c.renderGame = empty;
  h.session.setSkipEvent(true); h.step();
  assert.equal(c.gameFrame, 0);
});

test('negative control resetting on new text reproduces the incorrect arrow bounce phase', () => {
  const needle = "    gameFrame = gameFrame > 1000 ? 0 : gameFrame + 1;\n    flashlightPhase = ((typeof flashlightPhase === 'number' ? flashlightPhase : 0) + 1) & 3; // Approved ROP1-B234 (S18-V03): advance with the counter.";
  assert.equal(host.source.split(needle).length, 2);
  const bad = { ...host, source: host.source.replace(needle,
    "    gameFrame = loaderBoundaries.length > 0 || retiredTextbox || replacedEvent || gameFrame > 1000 ? 0 : (snap.dialogue && session.dialogue !== dialogueAtTickStart ? 1 : gameFrame + 1);\n    flashlightPhase = ((typeof flashlightPhase === 'number' ? flashlightPhase : 0) + 1) & 3; // Approved ROP1-B234 (S18-V03): advance with the counter.") };
  // Approved ROP1-B140 (S09-01): birth frame has arrow === null; 6-char 'ABCDEF' completes 6 ticks later (bad gameFrame 7 -> up true, native 11 -> up false).
  const h = make([14, 5, ...textOp], 'ABCDEF', bad);
  for (let i = 0; i < 5; i++) h.step();
  assert.equal(h.ctx.gameFrame, 1);
  assert.equal(h.ctx.buildSceneState(h.session.snapshot()).arrow, null);
  for (let i = 0; i < 6; i++) h.step();
  assert.equal(h.ctx.gameFrame, 7);
  assert.equal(h.ctx.buildSceneState(h.session.snapshot()).arrow.up, true);
  const good = make([14, 5, ...textOp], 'ABCDEF');
  for (let i = 0; i < 11; i++) good.step();
  assert.equal(good.ctx.gameFrame, 11);
  assert.equal(good.ctx.buildSceneState(good.session.snapshot()).arrow.up, false);
});

test('long-lived room frame owner wraps at 1001, including repeated full periods', () => {
  const h = make(textOp), observed = [];
  for (let tick = 1; tick <= 2010; tick++) {
    h.step();
    assert.equal(h.ctx.gameFrame, tick % 1002, `owner tick ${tick}`);
    if (tick >= 999 && tick <= 1004) observed.push(h.ctx.gameFrame);
  }
  assert.deepEqual(observed, [999, 1000, 1001, 0, 1, 2]);
});

test('retirement still clears MainFrame when it coincides with the wrap boundary', () => {
  const h = make([...textOp, ...textOp]);
  for (let i = 0; i < 1001; i++) h.step();
  assert.equal(h.ctx.gameFrame, 1001);
  h.ctx.advanceInput(); assert.equal(h.ctx.gameFrame, 1001);
  h.step(); assert.equal(h.ctx.gameFrame, 0);
  h.step(); assert.equal(h.ctx.gameFrame, 1);
});
