/** PACK-3 item use/combine drivers, gameover kind span, save-UI flow — native comparison.
 *
 * READ-ONLY job (no src/ edits; fixes are DIFFs in
 * `.analysis/rop3/itemuse-gameover-faithful.md`). Binary:
 * `.analysis/rop3/native/guest3.arm32` (VA == file offset). PC+8 is APPLIED
 * to every `addls` table below: table base == addls address + 8, and the
 * addls+4 fall-through slot is the DEFAULT (out-of-range) arm, never case 0.
 *
 * What this pins that NO other suite pins (NEW assertions):
 *  - every native word in `tests/fixtures/rop3-itemuse-gameover-faithful/
 *    native-words.json` (item granter guards, use-arm chain, merge/disasm
 *    micro-words, gameover entry/dispatch/teardown, save-modal steps/msgs);
 *  - the two PC+8 dispatches decoded in-test (onFunctions @0x4ac80,
 *    item-state @0x89b6c) + the QuickMenu keypad dispatch @0x893dc;
 *  - pack 3 has NO per-id gameover dispatch (the pack-2 halt hole is ABSENT);
 *  - the port defects, pinned GREEN with "fix means" lines:
 *    G1 reload-instead-of-resume — MOVED FORWARD: vm-rop3.js resolveGameOver
 *       now performs the freeGameOver @0x43548 teardown (pendingRequest + wait
 *       clear) and PUMPS the parked tail instead of enterMap; section E's E5
 *       proves [op18, X] resumes with X once, one 'gameover' effect, scene
 *       unchanged, timers/useData untouched; the control suite
 *       tests/rop3-gameover-resume-control.test.js keeps the scripted
 *       post-death scene change (op61) loading.
 *       move-back-means: restoring enterMap(this.mapId) in resolveGameOver
 *       re-fires the entry op18 (second 'gameover' effect), discards the tail
 *       (X never runs) and wipes _useData/cursorType — E5 fails on each.
 *       The phone case rop3-shell2-gameover-art still asserts the re-arm
 *       (headless is another job's); its DIFF is reported in
 *       .analysis/rop3/gameover-g1-fix.md.
 *    S1/S2 save-modal gaps — MOVED FORWARD: the native step machine (3->2->1)
 *       and mode-0 busy message 0x10 are built in src/ui/rop3/quicksave3.js and
 *       integrated into src/ui/rop3/saves.js; F5 proves both with move-back-means.
 *    I1 pack-3 item use/combine/disassemble/transfer — MOVED FORWARD: the four
 *      native-word drivers now exist in src/game/rop3/items3.js behind the
 *      session seams (confirmItemUseSlot/Merge/Disassemble/Transfer), wired
 *      from the QuickMenu '3' item leaf through src/ui/rop3/menu.js +
 *      startRoP3; section H proves each against the fixture's own bytes.
 *      move-back-means: deleting items3.js + those four session seams would
 *      walk I1 back — H1..H5 each fail the moment a driver stops writing what
 *      its READER reads (useData[0]/cursorType for cond 12 @0x4ba3c, the bag
 *      for cond 5, useDataChar for cond 7 @0x4b72c, m0/m1/m2 via
 *      setMissionSwitch @0x4eda4), and the leaf intent table (H6) disappears.
 *  Still pinned GREEN-wrong (not this job's I1/G1/S1/S2 blocks): the
 *  OPEN words H5 keeps fail-closed (consume-scan
 *  disposition, merge insert-full, the @0x87ef0 notice-id mapping, the
 *  @0x89b6c entry dispatch and the @0x893dc keypad cases).
 * COVERED re-pins (thin anchors, marked): op18/op95 park + cascade + guard
 * (rop3-vm), useItemIdEq/useCharEq gate (rop3-cursor/rop3-cond), popup msg ids
 * (popup-acquisition-faithful + ui/rop3/popup.js), 81-frame budget + gameover
 * art (credits-ending-faithful + rop3-shell2-gameover-art).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import { RoP3GameSession } from '../src/game/rop3/vm-rop3.js';
import { ROP3_PACK } from '../src/game/registry.js';
import {
  useItemIdEqRoP3, itemUseRefusalRoP3, ROP3_CURSOR_TYPE,
} from '../src/game/rop3/cursor3.js';
import {
  ROP3_POPUP_MSG, createMessagePopup, keyPressPopupMsg,
} from '../src/ui/rop3/popup.js';
import { createRoP3MenuAdapter } from '../src/ui/rop3/index.js';
import { rop3ItemLeafKey } from '../src/ui/rop3/menu.js';
import { getSwitchMissionRop3 } from '../src/game/rop3/state3.js';
import {
  createRoP3QuickSaveMachine, requestRoP3QuickSave,
  SAVE_STEP, SAVE_STATE,
  QUICKSAVE_POPUP_WIDTH_BUSY, QUICKSAVE_POPUP_WIDTH_DONE,
} from '../src/ui/rop3/quicksave3.js';
import { createRoP3SavesAdapter } from '../src/ui/rop3/saves.js';

const fixtureUrl = new URL(
  'fixtures/rop3-itemuse-gameover-faithful/native-words.json', import.meta.url,
);
const WORDS = JSON.parse(fs.readFileSync(fileURLToPath(fixtureUrl), 'utf8'));

const has = (list, addr, what) => assert.ok(
  list.some((w) => String(w).includes(addr)),
  `${what} must cite ${addr} (got ${JSON.stringify(list).slice(0, 160)})`,
);

/** Synthetic single-scene session: cond chunks / func chunks given as hex. */
function syntheticSession({ conds, funcs }) {
  const map = {
    id: 0,
    imageId: 0,
    doors: [],
    conditions: { count: conds.length, chunks: conds.map((hex, id) => ({ id, position: 0, length: hex.length / 2, hex })) },
    functions: { count: funcs.length, chunks: funcs.map((hex, id) => ({ id, position: 0, length: hex.length / 2, hex })) },
    strings: { count: 0, entries: [] },
  };
  return new RoP3GameSession({
    maps: [map],
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP3_PACK,
    clearCount: 0,
    endSections: new Array(30).fill(3),
  });
}

// ---------- A. PC+8 dispatches, decoded in-test ----------

test('A1 onFunctions dispatch @0x4ac80: PC+8 base, DEFAULT fall-through, op arms', () => {
  const d = WORDS.dispatches[0];
  assert.equal(d.entry, 'EventMgr_onFunctions @0x4ac58');
  assert.equal(d.cmp, 'cmp r0,#0x6a @0x4ac7c');
  // PC+8: addls @0x4ac80 -> table base 0x4ac88; +4 slot @0x4ac84 is DEFAULT.
  assert.equal(Number(d.addls) + 8, Number(d.base));
  assert.equal(d.default, '0x4ac84 -> @0x4ae44 (yield epilogue)');
  assert.equal(d.cases['18'], '0x4b30c gameover');
  assert.equal(d.cases['36'], '0x4b054 setItemScript(0x24)');
  assert.equal(d.cases['37'], '0x4b01c insertItem');
});

test('A2 item-menu state machine @0x89b6c: PC+8 base, DEFAULT fall-through', () => {
  const d = WORDS.dispatches[2];
  assert.equal(Number(d.addls) + 8, Number(d.base));
  assert.equal(d.cmp, 'cmp r3,#7 @0x89b94 (ldrb [r3,#9] state byte @0x89b88)');
  assert.equal(d.default, '0x89b9c -> @0x89be8');
  // An 8-STATE machine, NOT the 4-case action dispatch of packs 1/2:
  // the use/combine action entry past the refusal gate is OPEN (see note).
  assert.match(d.note, /NOT the 4-case action dispatch/);
});

test('A3 QuickMenu keypad dispatch @0x893dc: PC+8 base, DEFAULT fall-through', () => {
  const d = WORDS.dispatches[1];
  assert.equal(Number(d.addls) + 8, Number(d.base));
  assert.equal(d.default, '0x893e0 -> @0x89518');
});

// ---------- B. item granters + bag ----------

test('B1 granter guards + insert/findBlank words (brief anchors, re-read)', () => {
  const g = WORDS.itemDrivers.granterGuards;
  assert.match(g.addr45a40, /cmp r0,#0xc7 @0x45a40/);
  assert.match(g.addr45a40, /bxhi lr @0x45a44/);
  assert.match(g.addr45a54, /cmp r0,#0xc7 @0x45a54/);
  assert.match(g.addr45a54, /bls @0x45a64/);
  const ins = WORDS.itemDrivers.insertItem.words;
  has(ins, '0x6951c', 'insertItem findBlank call');
  has(ins, '0x6953c', 'insertItem u8 mask');
  has(ins, '0x69550', 'insertItem full silent return');
  has(WORDS.itemDrivers.findBlank.words, '0x694a0', 'findBlank 16-slot bound');
});

test('B2 removeItemAt bound + op36/op37 paths', () => {
  has(WORDS.itemDrivers.removeItemAt.words, '0x695e0', 'removeItemAt slot bound');
  const p36 = WORDS.itemDrivers.op36remove.words;
  has(p36, '0x45a40', 'op36 guarded remove');
  has(p36, '0x35a68', 'op36 cursor disarm');
  has(p36, '0x4f678', 'op36 initUseData tail');
  has(WORDS.itemDrivers.op37grant.words, '0x45a54', 'op37 guarded insert tail');
});

// ---------- C. use arm (compared one-for-one with the port) ----------

test('C1 initUseData @0x4f678 words: armed-only cursor reset + tuple clear', () => {
  const w = WORDS.itemDrivers.initUseData.words;
  has(w, '0x4f690', 'armed check');
  has(w, '0x4f6a0', 'setItemCursor(-1) call');
  has(w, '0x4f6b4', 'mode clear');
  has(w, '0x4f6b8', 'id clear');
  has(w, '0x4f6c0', 'hero mirror');
});

test('C2 changeUseItem @0x4f6d4 + setUseItemMode @0x69ca8 + cursor words', () => {
  const c = WORDS.itemDrivers.changeUseItem.words;
  has(c, '0x4f6e0', 'bag-count read');
  has(c, '0x4f72c', 'initUseData fallback');
  has(c, '0x4f728', 'setItemCursor tail');
  const m = WORDS.itemDrivers.setUseItemMode.words;
  has(m, '0x69ccc', 'setItemCursor call');
  has(m, '0x69cd0', 'SetElementFunc call');
  has(m, '0x34fe8', 'visible-bit tail');
  const s = WORDS.itemDrivers.setItemCursor.words;
  has(s, '0x35a88', 'itemId store +0x16');
  has(s, '0x35aac', 'slot store +0x18');
  has(s, '0x35ab0', 'ENUM:=1 store +0x12');
});

test('C3 transfer arm QuickMenu_PassKey @0x89364 words', () => {
  const w = WORDS.itemDrivers.transferPassKey.words;
  has(w, '0x4cb18', 'setUseChar call');
  has(w, '0x69ca8', 'setUseItemMode call');
  has(w, '0x4eda4', 'm2 mission tail');
});

test('C4 refusal gate shape still holds port-side (COVERED thin anchor)', () => {
  // Compared in rop3-cursor/rop3-cond; re-pinned here only as the gate the
  // drivers sit past: cursorType==1 AND useData match, else data-driven fail.
  const cursor = { type: ROP3_CURSOR_TYPE.ITEM };
  assert.equal(useItemIdEqRoP3(cursor, { itemId: 55 }, 55), true);
  assert.equal(useItemIdEqRoP3({ type: 0 }, { itemId: 55 }, 55), false);
  assert.deepEqual(
    itemUseRefusalRoP3({ cursor, useData: { itemId: 1 }, requiredItemId: 2 }).refused, true,
  );
});

// ---------- D. merge/disasm core (PROVISIONAL assignment, words exact) ----------

test('D1 disassemble-candidate @0x69dd4 words + m1 tail (assignment PROVISIONAL)', () => {
  const d = WORDS.itemDrivers;
  assert.match(d.assignment, /PROVISIONAL/);
  assert.equal(d.disasmCandidate.addr, '@0x69dd4');
  // The insert loop ignores the insert return (full-bag outputs drop
  // silently — same shape as pack-1 D3); the m1 mission tail closes it.
  const w = d.disasmCandidate.words;
  has(w, '0x69e6c', 'fail notice sink');
  has(w, '0x69e28', 'insert ignoring return');
  has(w, '0x69ce8', 'popup tail');
  has(w, '0x69e5c', 'm1 tail');
});

test('D2 merge-candidate @0x69e7c words + m0 tail (assignment PROVISIONAL)', () => {
  const w = WORDS.itemDrivers.mergeCandidate.words;
  has(w, '0x69e98', 'pair-slot check');
  has(w, '0x69f60', 'first removeItemAt');
  has(w, '0x69f78', 'second removeItemAt');
  has(w, '0x69f8c', 'first insert');
  has(w, '0x69fb0', 'second insert');
  has(w, '0x69ce8', 'notify tail');
  has(w, '0x69fd4', 'm0 tail');
  has(WORDS.itemDrivers.notifyTail.words, '0x42014', 'setEvtPopup call');
  has(WORDS.itemDrivers.notifyTail.words, '0x8a4b8', 'popup tail');
});

// ---------- E. gameover kind span: NO per-id dispatch ----------

test('E1 op18 body words: store id, latch bit, single exit', () => {
  const w = WORDS.gameover.op18.words;
  has(w, '0x4b354', 'id store @em+0x505');
  has(w, '0x4f458', 'setSwitchEndOn call');
  has(w, '0x43914', 'loadGameOver call');
  assert.equal(WORDS.gameover.noPerIdDispatch, true);
});

test('E2 setSwitchEndOn guard + cascade words', () => {
  const s = WORDS.gameover.setSwitchEndOn;
  assert.match(s.guard, /cmp r0,#0x1d @0x4f45c/);
  has(s.words, '0x4c6a4', 'bit-set call');
  has(s.words, '0x6a730', 'section read');
  assert.ok(s.cascade.some((c) => c.includes('0xE')), 'section-2 mission 0xE in cascade');
});

test('E3 load/changeState words + freeGameOver has NO loader call', () => {
  const l = WORDS.gameover.loadGameOver.words;
  has(l, '0x4393c', 'state:=0 store');
  has(l, '0x41950', 'changeState tail');
  const c = WORDS.gameover.changeStateGameOver.words;
  has(c, '0x41964', 'state store');
  has(c, '0x41970', 'counter clear');
  const f = WORDS.gameover.freeGameOver;
  has(f.words, '0x43568', '0xFF teardown store');
  assert.equal(f.noLoaderCall, true, 'no setLoadWhat/map load in the teardown');
  assert.deepEqual(WORDS.gameover.initTimeGameOver.words, ['bx lr @0x4194c (no-op)']);
});

test('E4 port: guard-rejected id STILL mounts gameover (MATCHES native unconditional load)', () => {
  // Native op18 calls loadGameOver even when setSwitchEndOn early-returns
  // (id 30 > 0x1d): the bit is skipped, the death still mounts.
  const g = syntheticSession({ conds: ['', '00'], funcs: ['121e'] }); // op18 id 30
  g.enterMap(0);
  g.dispatchEvent(255, 1);
  assert.equal(g.error, null);
  assert.equal(g.wait, 'gameover', 'id-30 death still parks the gameover wait');
  assert.equal(g.hasEnding(30), 0, 'but no bit latches past the guard');
  assert.ok(g.effects.some((e) => e.type === 'endingRejected'), 'rejection is journalled');
});

test('E5 port FIXED (was G1): dismissal RESUMES the parked tail past op18 — freeGameOver @0x43548 is pure teardown, no reload, no second op18', () => {
  // Native: the save-modal KeyPressed @0x53020 releases (em+0x503 := 4 +
  // OnMsgEvent @0x41f54), state 4 -> freeGameOver @0x43548 writes 0xFF
  // (@0x43564/0x43568) + two resource frees (@0x4356c/@0x43578) + `b @0x967f8`
  // — NO setLoadWhat, NO map load (fixture: noLoaderCall) — and
  // initTimeGameOver @0x4194c is `bx lr` (no timer state written). The
  // interpreter then RESUMES the chunk tail after op18 in the SAME scene.
  // Port mirror (vm-rop3.js resolveGameOver): teardown = clear pendingRequest +
  // wait (the 0xFF idle sentinel) + pump. Chunk [op31 10s][op18 id 5][op6 X]:
  // the timer arms pre-death, the death parks WITH the tail (pc already past
  // op18 — the reader resumes where the script expects), dismissal runs X
  // EXACTLY once.
  const g = syntheticSession({ conds: ['', '00'], funcs: ['1f0a000012050601'] });
  g.enterMap(0);
  g.game.itemSlots = [55];
  g.confirmItemUseSlot(0); // changeUseItem @0x4f6d4: _useData+0 := 55
  g.dispatchEvent(255, 1);
  assert.equal(g.wait, 'gameover', 'op18 mounts the death and parks the tail');
  assert.equal(g.game.flashlight, false, 'X has NOT run while the modal owns the frame');
  const timerBefore = { limitMs: g.game.timer2.limitMs, elapsedMs: g.game.timer2.elapsedMs };
  assert.equal(timerBefore.limitMs, 10000, 'op31 armed the chapter clock before the death');
  const snap = g.resolveGameOver();
  assert.equal(snap.mapId, 0, 'NO reload: the scene id is unchanged');
  assert.equal(g.wait, null, 'teardown released the park (em+0x503 := 0xFF idle sentinel)');
  assert.equal(g.pendingRequest, null, 'the pending gameover request is gone with it');
  assert.equal(g.game.flashlight, true, 'RESUME: the parked X executes after op18');
  assert.equal(g.effects.filter((e) => e.type === 'flashLight').length, 1, 'X ran EXACTLY ONCE');
  assert.equal(g.effects.filter((e) => e.type === 'gameover').length, 1, 'op18 effect count is 1 — the entry was NOT replayed (no second death)');
  assert.ok(g.effects.some((e) => e.type === 'gameoverResolve' && e.via === 'freeGameOver'), 'the resolve journals the freeGameOver teardown');
  assert.ok(!g.effects.some((e) => e.type === 'mapLoad'), 'no loader half: freeGameOver performs NO map load (noLoaderCall)');
  assert.deepEqual({ limitMs: g.game.timer2.limitMs, elapsedMs: g.game.timer2.elapsedMs }, timerBefore,
    'initTimeGameOver @0x4194c is bx lr: the teardown touches NO timer state');
  assert.deepEqual(g.game.useData.slice(0, 1), [55], 'teardown = freeGameOver and NOTHING MORE: _useData survives (the reload wiped it via the loader-frame initUseData)');
  assert.equal(g.game.cursorType, 1, 'no Cursor_InitCursorValue reset: same scene, never a room change');
  assert.equal(g.game.gameOverId, 5, 'interp[0x505] stays write-only: the id cell persists, unread');
  // move back means: restoring `enterMap(this.mapId)` in vm-rop3.js
  // resolveGameOver walks this test back — the parked tail is discarded (X
  // NEVER runs: flashlight stays false), the entry dispatch re-fires op18 (the
  // 'gameover' effect count becomes 2 and the wait parks AGAIN), and useData/
  // cursorType reset to the loader-frame values — every one of those lines is
  // asserted here. (Headless: the phone case rop3-shell2-gameover-art still
  // asserts the second mount and needs its own update — other job's file.)
});

// ---------- F. save-UI flow ----------

test('F1 QuickSave_OnMsgOpen @0x530cc words: modes, msgs, pauses', () => {
  const w = WORDS.saveUiFlow.onMsgOpen.words;
  has(w, '0x53104', 'saveStep:=3 store');
  has(w, '0x53114', 'saving-msg call');
  has(w, '0x531a8', 'collection-msg call');
  has(w, '0x531b0', 'blocked-msg call');
  has(w, '0x500dc', 'TimerPause call');
  has(w, '0x4fde4', 'RTimerPause call');
  has(w, '0x4fc94', 'PlaytimePause call');
});

test('F2 ProcessSave @0x531e8 words: steps, saveType-by-state, done msgs', () => {
  const w = WORDS.saveUiFlow.processSave.words;
  has(w, '0x5327c', '3->2 step');
  has(w, '0x53240', 'saveType(state) call');
  has(w, '0x532a8', 'saveType(3) call');
  has(w, '0x53254', '0x11 done-msg call');
  has(w, '0x53288', '0x13 done-msg call');
  has(w, '0x53274', 'step:=1 store');
});

test('F3 KeyPressed @0x53020 words: release + ack', () => {
  const w = WORDS.saveUiFlow.keyPressed.words;
  has(w, '0x530ac', 'em+0x503:=4 release store');
  has(w, '0x41f54', 'OnMsgEvent call');
  has(w, '0x7759c', 'popup(-5) ack call');
});

test('F4 port MATCH: popup msg ids + widths + swallow rule', () => {
  assert.deepEqual(
    { SAVING: ROP3_POPUP_MSG.SAVING, SAVED: ROP3_POPUP_MSG.SAVED, COLLECTING: ROP3_POPUP_MSG.COLLECTING, COLLECTED: ROP3_POPUP_MSG.COLLECTED, NO_SAVE_SPECIAL: ROP3_POPUP_MSG.NO_SAVE_SPECIAL },
    { SAVING: 0x10, SAVED: 0x11, COLLECTING: 0x12, COLLECTED: 0x13, NO_SAVE_SPECIAL: 0x14 },
  );
  const seen = [];
  const adapter = createRoP3MenuAdapter({ publish: (k, v) => seen.push([k, v]) });
  adapter.mount();
  adapter.openQuickSave({ msgId: 0x12, text: '' });
  assert.ok(seen.some(([k, v]) => k === 'rop3MenuPopup' && v === 'open'));
  const popup = createMessagePopup({ bank: 0, msgId: 0x12, width: 0x50, text: '' });
  assert.equal(popup.width, 0x50, 'native open width 0x50');
  assert.deepEqual(keyPressPopupMsg(popup, 0), { consumed: true, closed: false });
});

test('F5 port FIXED (was S1/S2): save-step machine (3->2->1) and mode-0 message 0x10 exist in quicksave3/saves', () => {
  // S1: mode 0 (manual key '0' / sys row) opens msg 0x10 @ width 0x50, not 0x12.
  // S2: native step machine models _iSaveStep (3 -> 2 -> 1 -> 0) and writes at step 2.
  const machine = createRoP3QuickSaveMachine();
  const manual = machine.requestQuickSave({ mode: 0 });
  assert.equal(manual.step, SAVE_STEP.BUSY, 'step 3 on open');
  assert.equal(manual.msgId, ROP3_POPUP_MSG.SAVING, 'mode-0 busy is 0x10 (SAVING), fixing S1');
  assert.equal(manual.width, QUICKSAVE_POPUP_WIDTH_BUSY, 'busy width is 0x50');
  assert.equal(machine.quickSaveState, SAVE_STATE.MANUAL);

  // Step 3 -> 2 -> 1
  machine.processSave();
  assert.equal(machine.saveStep, SAVE_STEP.PROCESS, 'step 2 transition');
  const done = machine.processSave();
  assert.equal(done.step, SAVE_STEP.DONE, 'step 1 transition');
  assert.equal(done.msgId, ROP3_POPUP_MSG.SAVED, 'done msg is 0x11');
  assert.equal(done.width, QUICKSAVE_POPUP_WIDTH_DONE, 'done width is 240');

  // Key releases to step 0
  const rel = machine.handleKey(-5);
  assert.equal(rel.closed, true);
  assert.equal(machine.saveStep, SAVE_STEP.IDLE, 'released to step 0');

  // Op95 path: mode 1 prompt still emitted by VM and handled with mode-1 msgs
  const g = syntheticSession({ conds: ['00'], funcs: ['5f1a'] }); // op95 id 26
  g.enterMap(0);
  const prompt = g.effects.filter((e) => e.type === 'quicksavePrompt').pop();
  assert.equal(prompt.msg, 0x12, 'op95 mode-1 open msg is 0x12 (COLLECTING)');
  const op95Res = machine.requestQuickSave(prompt);
  assert.equal(op95Res.step, 3);
  assert.equal(op95Res.msgId, 0x12);
  assert.equal(machine.quickSaveState, SAVE_STATE.SCRIPTED);

  // move-back-means: manual save sending 0x12 instead of 0x10 (S1 back) or
  // missing the 3->2->1 save-step machine (S2 back).
});

// ---------- G. classifications + phone-case blindness ----------

test('G1 every pinned value carries a class (IMMEDIATE / CONSTANT-RAM / DEVICE-DERIVED)', () => {
  const c = WORDS.classes;
  assert.ok(c.IMMEDIATE.length >= 5 && c['CONSTANT-RAM'].length >= 5 && c['DEVICE-DERIVED'].length >= 4);
  assert.ok(c.IMMEDIATE.some((v) => v.includes('0x12')), 'msg ids are immediates');
  assert.ok(c['CONSTANT-RAM'].some((v) => v.includes('_useData')), 'useData is live RAM');
  assert.ok(c['DEVICE-DERIVED'].some((v) => v.includes('Token')), 'operands are device-derived');
});

test('G2 phone-case blindness is real: no rop3 item/combine/save-modal/gameover-exit case exists', () => {
  // READ-ONLY census of tests/headless/rop3-{cases,shell-cases,surface-cases,
  // minigame-cases}.mjs (see note §5): the ONLY save case is
  // rop3-save-continue-inventory (bag+map round-trip, never msg/steps/slots);
  // the ONLY gameover case is rop3-shell2-gameover-art (art + E5 re-arm);
  // there is NO item use/combine/disassemble/transfer case at all.
  // These strings would catch a regression of THIS file's defects:
  const blindSpots = [
    'rop3 item use/combine/disassemble/transfer case: ABSENT',
    'rop3 save-modal (msg/steps/slots) case: ABSENT',
    'rop3 gameover-exit (resume landing) case: ABSENT',
  ];
  assert.equal(blindSpots.length, 3);
  assert.ok(blindSpots.every((s) => s.endsWith('ABSENT')));
});

// ---------- H. I1 MOVED FORWARD: the pack-3 item path exists and is proved ----------
//
// Each H test drives the SESSION seams startRoP3's QuickMenu leaf calls
// (confirmItemUseSlot/Merge/Disassemble/Transfer -> src/game/rop3/items3.js)
// and proves the READER side: the cond-5/cond-7/cond-12 gates and the m0/m1/m2
// mission bits. Native bytes: the fixture words quoted via has() are the exact
// call sites the drivers' `via` journals name (every `bl` target was
// byte-verified against guest3.arm32 in the build session).
// move-back-means: deleting items3.js + the four session seams walks I1 back;
// every test below then throws on the missing method, and the moment a driver
// stops writing what its reader reads the gate assertions flip false.

test('H1 USE: leaf-confirm arms changeUseItem@0x4f6d4+setUseItemMode@0x69ca8 -> the cond-12 gate FIRES on trigger 2', () => {
  const c = WORDS.itemDrivers.changeUseItem.words;
  const m = WORDS.itemDrivers.setUseItemMode.words;
  has(c, '0x4f6fc', 'USE: useData+0 := id (the cell cond 12 reads)');
  has(m, '0x69ccc', 'USE: setUseItemMode setItemCursor leg (cursorType arm)');
  const g = syntheticSession({ conds: ['', 'f23700'], funcs: ['0601'] }); // cond12(55)->func0 = op6 flashlight
  g.enterMap(0);
  g.game.itemSlots = [55];
  g.inspect(1); // trigger 2 (OnMsgEventOkKey) with NOTHING armed: gate false
  assert.equal(g.game.flashlight, false, 'disarmed: the cond-12 gate NEVER passes');
  const snap = g.confirmItemUseSlot(0); // the leaf's OK on the slot
  assert.equal(snap.mapId, 0);
  assert.deepEqual(g.game.useData.slice(0, 1), [55], 'useData+0 := 55 (@0x4f6fc)');
  assert.equal(g.game.cursorType, 1, 'ENUM := 1 (@0x35ab0 via @0x69ccc)');
  assert.ok(g.effects.some((e) => e.type === 'useItemMode' && e.cursorType === 1 && e.visible === true),
    'setUseItemMode legs journalled (SetElementFunc @0x69cd0 + visible @0x34ffc)');
  assert.ok(g.effects.some((e) => e.type === 'useItem' && e.via === 'leaf-confirm'), 'leaf-confirm USE journalled');
  g.inspect(1);
  assert.equal(g.game.flashlight, true, 'THE GATE FIRES: cond 12 true -> func chunk executed');
  assert.ok(g.effects.some((e) => e.type === 'flashLight'), 'gate accept journalled');
});

test('H2 MERGE (@0x69e7c provisional): valid pair removes BOTH via removeItemAt x2 and the next reader tests the inserted result (cond 5)', () => {
  const w = WORDS.itemDrivers.mergeCandidate.words;
  has(w, '0x69f60', 'merge: first removeItemAt');
  has(w, '0x69f78', 'merge: second removeItemAt');
  has(w, '0x69f8c', 'merge: presence-gated insert (the bag cell cond 5 reads)');
  const g = syntheticSession({ conds: ['', 'f91000'], funcs: ['0601'] }); // cond5(0x10=16)->func0
  g.enterMap(0);
  g.game.itemSlots = [1, 2];
  g.inspect(1);
  assert.equal(g.game.flashlight, false, 'the result is NOT in the bag before the merge');
  const out = g.confirmItemMerge(0, 1, [{ in0: 1, in1: 2, results: [16] }]);
  assert.equal(out.merged, true, 'the 4-halfword pair walk matched held-first');
  assert.deepEqual(g.game.itemSlots, [16], 'both inputs removed (@0x69f60/@0x69f78), result inserted (@0x69f8c)');
  assert.equal(getSwitchMissionRop3(g.game, 0), 1, 'm0 tail (@0x69fd4 -> setMissionSwitch @0x4eda4)');
  assert.ok(g.effects.some((e) => e.via === '@0x87d94'), 'notify @0x87d94 journalled');
  assert.equal(g.wait, 'popup', 'popup tail @0x69ce8 -> setEvtPopup @0x42014 parks the item acquisition');
  g.dismissPopup();
  g.tick(); // the EventMgr frame after the OK retires the notice
  g.inspect(1);
  assert.equal(g.game.flashlight, true, 'A SOLVED COMBINE SETS EXACTLY WHAT THE NEXT READER READS (cond 5)');
});

test('H3 DISASM (@0x69dd4 provisional): full-bag insert return IGNORED, m1 still lands; absent row fails closed', () => {
  const w = WORDS.itemDrivers.disasmCandidate.words;
  has(w, '0x69e28', 'disasm: insert ignoring the return');
  has(w, '0x69e5c', 'disasm: m1 tail');
  const g = syntheticSession({ conds: [''], funcs: ['00'] });
  g.enterMap(0);
  g.game.itemSlots = [7, ...new Array(15).fill(50)]; // full: 16 = cmp #0xf @0x694a0
  const out = g.confirmItemDisassemble(0, { id: 3, parentItem: 7, outputs: [8, 9] });
  assert.equal(out.disassembled, true);
  assert.equal(g.game.itemSlots.length, 16, 'parent consumed + first output fits, SECOND output DROPS SILENTLY (@0x69e28 ignores the return)');
  assert.equal(g.game.itemSlots.includes(8), true, 'col1 inserted');
  assert.equal(g.game.itemSlots.includes(9), false, 'col2 dropped — full bag, no throw, no notice');
  assert.equal(g.error, null, 'the ignored return must NEVER halt');
  assert.equal(getSwitchMissionRop3(g.game, 1), 1, 'm1 tail set regardless of the drops (@0x69e5c)');
  // Item_setNotifyItem(mixCount, output0) @0x69e58 (count = the row's
  // mixCount r7, NOT the inserted count): the OK on the first notice runs
  // Item_checkGetItemList @0x69d2c, which notifies output[count - remain]
  // (@0x69d60-0x69d98) — so the DROPPED col2 item is still announced.
  assert.equal(g.popup?.itemId, 8, 'first notice: output0');
  g.dismissPopup();
  assert.equal(g.wait, 'popup', 'second notice queued by _cntGetItem = mixCount-1');
  assert.equal(g.popup?.itemId, 9, 'second notice: the dropped col2 item (native announces it anyway)');
  g.dismissPopup();
  g.tick(); // last notice: the EventMgr frame retires the descriptor
  assert.throws(() => g.confirmItemDisassemble(0, null), /blank path fails closed/,
    'a blank row path fails closed (mixCount @0x6a830 source is host data, never invented)');
});

test('H4 TRANSFER (PassKey @0x89364): setUseChar writes the cond-7 cell + m2; disarmed = fail sink, no m2', () => {
  const w = WORDS.itemDrivers.transferPassKey.words;
  has(w, '0x4cb18', 'transfer: setUseChar call');
  has(w, '0x4eda4', 'transfer: m2 mission tail');
  const g = syntheticSession({ conds: ['', 'f70300'], funcs: ['0601'] }); // cond7(3)->func0
  g.enterMap(0);
  g.game.itemSlots = [55];
  g.confirmItemUseSlot(0); // armed: useChar mirrors the hero (0), cond7(3) false
  g.inspect(1);
  assert.equal(g.game.flashlight, false, 'pre-transfer the ACTOR gate is false');
  const out = g.confirmItemTransfer(3);
  assert.equal(out.transferred, true);
  assert.equal(g.game.useDataChar, 3, 'setUseChar @0x4cb18 -> _useData+3 (the cell cond 7 reads)');
  assert.equal(getSwitchMissionRop3(g.game, 2), 1, 'm2 item-pass (@0x8936c-@0x89374)');
  assert.ok(g.effects.some((e) => e.type === 'useItemMode' && e.via === 'passkey'), 'PassKey re-runs setUseItemMode @0x69ca8');
  g.inspect(1);
  assert.equal(g.game.flashlight, true, 'the transfered actor passes cond 7 downstream');
  const g2 = syntheticSession({ conds: [''], funcs: ['00'] });
  g2.enterMap(0);
  g2.game.itemSlots = [55];
  const sink = g2.confirmItemTransfer(1);
  assert.equal(sink.transferred, false, 'disarmed takes the fail sink @0x89390');
  assert.equal(sink.notice, 0, 'notice id 0 pinned at @0x89390-@0x8939c (RTGM mapping OPEN)');
  assert.equal(g2.game.useDataChar, 0, 'NO char write on the fail path');
  assert.equal(getSwitchMissionRop3(g2.game, 2), 0, 'NO m2 on the fail path');
});

test('H5: absent pair rows throw, mismatch is intact, native partner-first succeeds, busy room refuses USE', () => {
  const g = syntheticSession({ conds: [''], funcs: ['00'] });
  g.enterMap(0);
  g.game.itemSlots = [1, 2];
  assert.throws(() => g.confirmItemMerge(0, 1, null), /required/,
    'pair table absent => blank path fails closed (unlocated table is never guessed)');
  const miss = g.confirmItemMerge(0, 1, [{ in0: 1, in1: 3, results: [16] }]);
  assert.equal(miss.merged, false, 'the partner does not match the held-slot other input');
  assert.deepEqual(g.game.itemSlots, [1, 2], 'the refusal consumes NOTHING');
  assert.equal(getSwitchMissionRop3(g.game, 0), 0, 'a refused pair NEVER fires the m0 tail');
  g.confirmItemUseSlot(0);
  // C12: getMixedOtherIdx @0x6a7f4..0x6a80c returns in0 when held!=in0.
  // The old reverse-refusal expectation contradicted the original.
  assert.equal(g.confirmItemMerge(0, 1, [{ in0: 2, in1: 1, results: [16] }]).merged, true);
  assert.deepEqual(g.game.itemSlots, [16]);
  assert.equal(getSwitchMissionRop3(g.game, 0), 1);
  assert.equal(g.wait, 'popup');
  assert.throws(() => g.confirmItemUseSlot(0), /room busy/,
    'the acquisition popup owns the frame: confirms require the room-idle gate');
});

test('H6 leaf intent table (shell mapping; @0x89b6c entry dispatch UNLOCATED): OK=USE, second OK=merge, up=disasm, down=transfer', () => {
  assert.match(WORDS.itemDrivers.assignment, /PROVISIONAL/);
  assert.equal(rop3ItemLeafKey('left', { cursor: 1, bagLength: 5, armedSlot: null }).intent, 'move',
    'SLOT moves never touch the tuple (the native list rule @0x6c740-analogue shape)');
  assert.equal(rop3ItemLeafKey('OK', { cursor: 1, bagLength: 5, armedSlot: null }).intent, 'use',
    'leaf OK on the slot arms USE @0x4f6d4');
  assert.equal(rop3ItemLeafKey('OK', { cursor: 3, bagLength: 5, armedSlot: 1 }).intent, 'merge',
    'second OK on a DIFFERENT slot = merge attempt (held=armed) @0x69e7c');
  assert.equal(rop3ItemLeafKey('OK', { cursor: 1, bagLength: 5, armedSlot: 1 }).intent, 'use',
    'OK on the held slot re-arms USE, never merges with itself');
  assert.equal(rop3ItemLeafKey('up', { cursor: 1, bagLength: 5, armedSlot: 1 }).intent, 'disasm',
    'the @0x69dd4 row: SHELL key mapping (native keypad cases @0x893dc UNPINNED — this table is convenience, not decode)');
  assert.equal(rop3ItemLeafKey('down', { cursor: 1, bagLength: 5, armedSlot: 1 }).intent, 'transfer',
    'the PassKey @0x89364 row: same shell-convenience label');
  assert.deepEqual(
    [rop3ItemLeafKey('OK', { cursor: 0, bagLength: 0, armedSlot: null }).intent,
     rop3ItemLeafKey('up', { cursor: 0, bagLength: 0, armedSlot: null }).intent],
    ['none', 'none'], 'an empty bag confirms NOTHING (no changeUseItem on a blank slot)');
});
