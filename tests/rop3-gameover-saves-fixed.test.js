/** Pack-3 GAMEOVER collection-save seam — D1/D2/D3 FIXED, proved end to end.
 *
 * READ-ONLY audit: no git commit, no browser runs, never view images.
 * Native binary `.analysis/rop3/native/guest3.arm32` (VA == file offset).
 *
 *  D1: state 3 (frame 81) mounts the collection QuikSave modal
 *      (QuickSave_OnMsgOpen(1) @0x4452c -> SysMenu_ProcessSave @0x531e8):
 *      busy t/T_SYS id 18 @ width 80 -> step-2 saveType(3) @0x4f170 kg_h
 *      write -> done id 19 @ width 240 (the modal words are loaded from the
 *      staged t/T_SYS bank and pinned by code point).
 *  D2: compPercent is recomputed from the live banks at save time
 *      (CollMain_checkCompPercent @0x8dd94: floor(100*sum/360)); the carried
 *      g.compPercent cell is never the save value. saves.js AND the
 *      checkpoint export both.
 *  D3: QuickSave_KeyPressed @0x53020 writes em+0x503 = 4 ONLY at step 1/state 1;
 *      roP3GameOverDismiss accepts only after the save completed (saveDone).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  ROP3_GAMEOVER_TIMING, ROP3_GAMEOVER_STATE,
  createRoP3GameOverState, roP3GameOverDismiss, roP3GameOverRunToModal,
} from '../src/render/rop3/gameover.js';
import {
  createMessagePopup, describeMessageDraw, ROP3_POPUP_MSG,
} from '../src/ui/rop3/popup.js';
import {
  QUICKSAVE_POPUP_WIDTH_BUSY, QUICKSAVE_POPUP_WIDTH_DONE,
} from '../src/ui/rop3/quicksave3.js';
import { createRoP3GameOverAdapter } from '../src/ui/rop3/index.js';
import { createRoP3SavesAdapter, projectProfileSave } from '../src/ui/rop3/saves.js';
import {
  computeRoP3CompPercent, exportRoP3Checkpoint, ROP3_COMP_PERCENT_DENOMINATOR,
} from '../src/game/rop3/checkpoint3.js';
import { decodeProfileSave, incSaveCntRoP3 } from '../src/game/rop3/saves3.js';
import { loadShellTexts } from '../src/resources/rop3/texts.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32'));
const u32 = (va) => BIN.readUInt32LE(va);
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};
const fromHex = (hex) => Uint8Array.from(hex.match(/../g).map((h) => Number.parseInt(h, 16)));
const codePoints = (s) => [...s].map((c) => c.codePointAt(0));

/** The REAL staged t/T_SYS notices (never a typed literal). */
const SHELL = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets3', 'shell-records.json'), 'utf8'));
const T_SYS = loadShellTexts(SHELL).banks['t/T_SYS'].entries;
const BUSY_TEXT = T_SYS[ROP3_POPUP_MSG.COLLECTING]; // id 18
const DONE_TEXT = T_SYS[ROP3_POPUP_MSG.COLLECTED];  // id 19
const CONTENT = () => ({ textBanks: { 't/T_SYS': { entries: T_SYS } } });

/* ------------------------------- helpers -------------------------------- */
function fakeStorage(initial = {}) {
  const data = { ...initial };
  return {
    data,
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
    removeItem: (k) => { delete data[k]; },
  };
}

/** A live run whose collection banks yield compPercent 44
 *  (100 profile + 60 keyword + 1 ending = 161 slots). */
function makeSession() {
  const zero = (n) => new Array(n).fill(0);
  const game = {
    // ---- dg_u lanes the run codec reads ----
    timerVisible: 0, rTimerVisible: 0, chapterTimerOn: 0,
    timerLimitMs: 0, rTimerLimitMs: 0,
    analogKey0: [0, 0, 0, 0], isMiniMapOn: 0, mapId: 7, miniMapIdx: 0, heroChar: 0,
    tickTime: -1, tickEvtNum: -1, timeCharCurIdx: 0, timeTimeCurIdx: 0, goalIdx: -1,
    charHp: [0, 0, 0, 0, 0], switchCharBytes: zero(4), passCharBytes: zero(4),
    swEventBytes: zero(0x5e), swSituBytes: zero(8), eachMapSituBytes: zero(7),
    norObjBytes: zero(0x114), doorBytes: zero(0x45), doorExistBytes: zero(0x45),
    topObjBytes: zero(0x45), topObjMotBytes: zero(0x8a), parObjBytes: zero(0x23),
    zoneObjBytes: zero(0x98), timelineBytes: new Array(0x84).fill(0xff), timelineCharBytes: zero(4),
    itemSlots: [1, -90],
    // ---- kg_h scalar cells + carried banks ----
    clearCount: 0, saveCnt: 3, invenCnt: 0, timeLCnt: 0, compPercent: 7, rankFlag: 0,
    rankFrameTimeMs: 0, playTimeMs: 0, rankTimeMs: 0,
    listUpCharBytes: zero(4), showCharBytes: zero(4), miniMapBytes: zero(6),
    swMissionBytes: zero(3), swProfileBytes: zero(26), swKeywordBytes: zero(53),
    swSelectBytes: zero(0x47),
  };
  game.swProfileBytes = new Array(26).fill(0xff); // 100 profile slots
  for (let i = 0; i < 15; i += 1) game.swKeywordBytes[i] = 0xff; // 60 keyword slots
  const profile = { endings: [0x08, 0, 0, 0], options: [3, 1, 1, 4, 0, 1, 0] };
  return {
    game,
    profile,
    saveGameState() {
      return {
        game: this.game,
        profile: projectProfileSave(this.game, this.profile),
        item: { itemSlots: this.game.itemSlots },
      };
    },
    saveProfileState() { return { endings: [...this.profile.endings], options: [...this.profile.options] }; },
    // [p3-G3] no-incsavecnt-on-save: GameData_saveType(0) @0x4f180 runs
    // GameData_incSaveCnt @0x4f0fc BEFORE the trio, and the saves adapter now
    // REQUIRES the seam (fails closed without it). The stub runs the REAL
    // counter (cap 0x1D, mission 6 at 30) so saveCnt rides the envelope it
    // belongs to; the saveType(3) collection arm never touches it.
    incSaveCnt() { return incSaveCntRoP3(this.game); },
  };
}

/* ====================================================================== */
/* 1. Native words                                                         */
/* ====================================================================== */

test('native words: frame-81 QuickSave(1), step-2 saveType(3), step-1 write of em+0x503=4', () => {
  assert.equal(u32(0x44528), 0xe3a00001, 'mov r0,#1 @0x44528 (collection arg)');
  assert.equal(branchTarget(0x4452c), 0x530cc, 'bl QuickSave_OnMsgOpen @0x4452c (state 3 entry)');
  assert.equal(u32(0x531a0), 0xe3a01012, 'mov r1,#0x12 @0x531a0 (busy t/T_SYS id 18)');
  assert.equal(u32(0x531a4), 0xe3a02050, 'mov r2,#0x50 @0x531a4 (busy width 80)');
  assert.equal(u32(0x53290), 0xe3a01013, 'mov r1,#0x13 @0x53290 (done id 19)');
  assert.equal(u32(0x53298), 0xe1d324fc, 'ldrsh r2,[r3,#0x4c] @0x53298 (done width [lcd+0x4c] = 240)');
  assert.equal(u32(0x532a4), 0xe3a00003, 'mov r0,#3 @0x532a4 (collection saveType arg)');
  assert.equal(branchTarget(0x532a8), 0x4f144, 'bl GameData_saveType @0x532a8');
  assert.equal(branchTarget(0x4f160), 0x4f170, 'saveType case 3 -> @0x4f170');
  assert.equal(branchTarget(0x4f174), 0x4e714, 'case 3 -> saveKGameData @0x4e714 (kg_h only)');
  assert.equal(branchTarget(0x4e774), 0x8dd94, 'saveKGameData -> checkCompPercent @0x8dd94');
  assert.equal(u32(0x8ddac), 0xe3a03f5a, 'mov r3,#0x168 @0x8ddac (denominator 360)');
  assert.equal(u32(0x8de3c), 0xe3a00064, 'mov r0,#0x64 @0x8de3c (multiplier 100)');
  assert.equal(branchTarget(0x8de58), 0x9bae8, 'bl __aeabi_idiv @0x8de58');
  assert.equal(u32(0x530a8), 0xe3a02004, 'mov r2,#4 @0x530a8 (step-1 ack)');
  assert.equal(u32(0x530ac), 0xe5c32503, 'strb r2,[r3,#0x503] @0x530ac (state := 4)');
  assert.equal(branchTarget(0x530b0), 0x41f54, 'bl OnMsgEvent @0x530b0');
});

/* ====================================================================== */
/* 2. Timeline + modal geometry                                            */
/* ====================================================================== */

test('timeline: drawn budget 3/74/4 then SAVE_WAIT at frame 81 with the collection modal', () => {
  assert.deepEqual([...ROP3_GAMEOVER_TIMING.stateLimits], [2, 2, 3, 0, 0]);
  assert.equal(ROP3_GAMEOVER_TIMING.preModalFrames, 81);
  const run = roP3GameOverRunToModal({ endingRaw: 5 });
  assert.equal(run.totalFrames, 81, '3 + 74 + 4 drawn frames before the modal');
  assert.deepEqual(run.perState, { state0: 3, state1: 74, state2: 4 });
  assert.equal(run.modalState, ROP3_GAMEOVER_STATE.SAVE_WAIT, 'modal opens on state 3');
  assert.equal(run.modalOpened, true);

  let saves = 0;
  const adapter = createRoP3GameOverAdapter({
    content: CONTENT,
    session: {
      gameoverId: () => 5,
      gameoverWait: () => ({ release: () => true }),
      gameoverFlushEndings: () => {},
      gameoverResolve: () => {},
      gameoverCollectionSave: () => { saves += 1; return true; },
    },
  });
  adapter.mount({ endingId: 5 });
  for (let f = 0; f < 80; f += 1) adapter.tick(50);
  assert.equal(adapter.status().state, ROP3_GAMEOVER_STATE.FADE_OUT, 'still fade-out at frame 80');
  adapter.tick(50);
  assert.equal(adapter.status().state, ROP3_GAMEOVER_STATE.SAVE_WAIT, 'state 3 at frame 81');
  assert.equal(adapter.status().modalMsgId, ROP3_POPUP_MSG.COLLECTING, 'busy id 18');
  assert.equal(adapter.status().modalWidth, QUICKSAVE_POPUP_WIDTH_BUSY, 'busy width 80');
  assert.equal(saves, 0, 'no write while busy');
});

test('collection modal: the t/T_SYS words and their geometry at 240x400 and 320x480', () => {
  // The staged bank words (code-point pinned; never a typed literal).
  assert.deepEqual(codePoints(BUSY_TEXT), [0xCEEC, 0xB809, 0xC158, 0x20, 0xC800, 0xC7A5, 0xC911]);
  assert.deepEqual(codePoints(DONE_TEXT), [0xCEEC, 0xB809, 0xC158, 0x20, 0xC800, 0xC7A5, 0xC644, 0xB8CC]);
  const busy = createMessagePopup({
    bank: 0, msgId: ROP3_POPUP_MSG.COLLECTING, width: QUICKSAVE_POPUP_WIDTH_BUSY, text: BUSY_TEXT,
  });
  const done = createMessagePopup({
    bank: 0, msgId: ROP3_POPUP_MSG.COLLECTED, width: QUICKSAVE_POPUP_WIDTH_DONE, text: DONE_TEXT,
  });
  for (const [W, H] of [[240, 400], [320, 480]]) {
    const b = describeMessageDraw(busy, { W, H });
    const bf = b.draws.find((d) => d.kind === 'popup-frame');
    const bm = b.draws.find((d) => d.kind === 'popup-msg');
    assert.equal(bf.w, 80, `busy frame width 80 at ${W}x${H}`);
    assert.equal(bf.x, (W - 80) >> 1, `busy frame centred at ${W}x${H}`);
    assert.equal(bf.y, (H - (15 + 4)) >> 1, `busy frame centred vertically at ${W}x${H}`);
    assert.equal(bm.text, BUSY_TEXT, 'busy text is the t/T_SYS id 18 string');
    const d = describeMessageDraw(done, { W, H });
    const df = d.draws.find((op) => op.kind === 'popup-frame');
    const dm = d.draws.find((op) => op.kind === 'popup-msg');
    assert.equal(df.w, 240, `done frame width 240 at ${W}x${H}`);
    assert.equal(df.x, (W - 240) >> 1, `done frame centred at ${W}x${H}`);
    assert.equal(dm.text, DONE_TEXT, 'done text is the t/T_SYS id 19 string');
  }
});

/* ====================================================================== */
/* 3. D3: key gating                                                       */
/* ====================================================================== */

test('D3: keys before the modal completes are consumed; only the step-1 ack dismisses', () => {
  const events = [];
  let saves = 0;
  const adapter = createRoP3GameOverAdapter({
    content: CONTENT,
    session: {
      gameoverId: () => 5,
      gameoverWait: () => ({ release: () => true }),
      gameoverFlushEndings: () => events.push('flush'),
      gameoverResolve: () => events.push('resolve'),
      gameoverCollectionSave: () => { saves += 1; return true; },
    },
  });
  adapter.mount({ endingId: 5 });
  for (let f = 0; f < 81; f += 1) adapter.tick(50);
  assert.equal(adapter.status().saveDone, false, 'modal open, save not complete');
  assert.equal(adapter.handleKey('OK'), 'inert', 'pre-done ack is consumed');
  assert.equal(adapter.handleKey('CLR'), 'inert', 'pre-done cancel is consumed');
  assert.equal(saves, 0, 'a consumed key never writes');
  assert.equal(adapter.status().state, ROP3_GAMEOVER_STATE.SAVE_WAIT, 'state stays 3');
  // step 3 -> 2 -> 1: the write lands and the done notice swaps in.
  for (let f = 0; f < 3; f += 1) adapter.tick(50);
  assert.equal(adapter.status().modalMsgId, ROP3_POPUP_MSG.COLLECTED, 'done id 19');
  assert.equal(adapter.status().modalWidth, QUICKSAVE_POPUP_WIDTH_DONE, 'done width 240');
  assert.equal(adapter.status().saveDone, true, 'save complete');
  assert.equal(saves, 1, 'exactly one collection write');
  assert.equal(adapter.handleKey('OK'), 'accepted', 'step-1 ack writes em+0x503 = 4');
  // Native rule (EventMgr_drawGameOver @0x442a8): state 4 renders the final black/free frame
  adapter.tick(50);
  assert.equal(adapter.status().freed, false, 'final black frame rendered before teardown');
  // Next frame resolves teardown and resumes interpreter
  adapter.tick(50);
  assert.equal(adapter.status().freed, true, 'freeGameOver teardown ran');
  assert.deepEqual(events, ['flush', 'resolve']);

  // [UD-1] any key at the done notice is the acknowledgement (QuickSave_KeyPressed never reads its key)
  const b = createRoP3GameOverAdapter({ content: CONTENT, session: { gameoverId: () => 5,
    gameoverWait: () => ({ release: () => true }), gameoverFlushEndings() {}, gameoverResolve() {}, gameoverCollectionSave: () => true } });
  b.mount({ endingId: 5 });
  for (let f = 0; f < 84; f += 1) b.tick(50); // 81 frames to the modal + busy hold + step 3->2->1 (as the test above)
  assert.equal(b.status().saveDone, true);
  assert.equal(b.handleKey('left'), 'accepted', 'HEAD: inert (only OK was accepted)');

  // Pure-machine contract: saveDone === false blocks; true accepts.
  const blocked = createRoP3GameOverState(5);
  blocked.state = ROP3_GAMEOVER_STATE.SAVE_WAIT;
  blocked.saveDone = false;
  assert.equal(roP3GameOverDismiss(blocked).accepted, false);
  assert.equal(roP3GameOverDismiss({ ...blocked, saveDone: true }).accepted, true);
});

/* ====================================================================== */
/* 4. D2: recomputed percent on the real write + checkpoint export          */
/* ====================================================================== */

test('D2: the collection save writes kg_h with the recomputed percent and preserves dg_u/it_e', () => {
  assert.equal(ROP3_COMP_PERCENT_DENOMINATOR, 360);
  const session = makeSession();
  const storage = fakeStorage();
  const saves = createRoP3SavesAdapter({ storage, session, publish: () => {} });
  // Seed the run BEFORE the collection is earned (empty banks -> 0%).
  session.game.swProfileBytes = new Array(26).fill(0);
  session.game.swKeywordBytes = new Array(53).fill(0);
  session.profile.endings = [0, 0, 0, 0];
  assert.equal(saves.saveRun(), true, 'seed a live run (dg_u/it_e)');
  const before = JSON.parse(storage.data['roomofprey3.save.run']);
  const beforeKg = decodeProfileSave(fromHex(before.kg_h));
  assert.equal(beforeKg.compPercent, 0, 'the seed run predates the collection');

  // The live banks now yield 44; the carried cell is a stale 7 that must be ignored.
  session.game.swProfileBytes = new Array(26).fill(0xff);
  for (let i = 0; i < 15; i += 1) session.game.swKeywordBytes[i] = 0xff;
  session.profile.endings = [0x08, 0, 0, 0];
  assert.equal(computeRoP3CompPercent(session.game, session.profile), 44);
  assert.equal(session.game.compPercent, 7, 'stale carried cell');

  const ok = saves.flushCollectionSave({
    endings: [...session.profile.endings], options: [...session.profile.options],
  });
  assert.equal(ok, true);
  const after = JSON.parse(storage.data['roomofprey3.save.run']);
  assert.equal(after.dg_u, before.dg_u, 'collection save leaves dg_u untouched');
  assert.equal(after.it_e, before.it_e, 'collection save leaves it_e untouched');
  const afterKg = decodeProfileSave(fromHex(after.kg_h));
  assert.equal(afterKg.compPercent, 44, 'kg_h compPercent is the recomputed live value (not the stale 7)');
  assert.equal(saves.hasRunSave(), true, 'all three records still present');
});

test('D2: a collection save with no run half writes kg_h but never fabricates a continue', () => {
  const session = makeSession();
  const storage = fakeStorage();
  const saves = createRoP3SavesAdapter({ storage, session, publish: () => {} });
  assert.equal(saves.hasRunSave(), false, 'fresh device');
  const ok = saves.flushCollectionSave({
    endings: [...session.profile.endings], options: [...session.profile.options],
  });
  assert.equal(ok, true, 'kg_h collection write lands');
  assert.equal(saves.hasRunSave(), false, 'isLoadGDExist @0x4d53c still refuses a continue (no dg_u/it_e)');
  const env = JSON.parse(storage.data['roomofprey3.save.run']);
  assert.equal(typeof env.kg_h, 'string');
  assert.equal(env.dg_u, undefined, 'never fabricate a run from the death state');
});

test('D2: the checkpoint export recomputes compPercent from the live banks too', () => {
  const live = makeSession();
  const session = {
    throwIfBlocked() {},
    wait: null, funcQueue: [], pendingRequest: null, pendingMapId: null,
    game: live.game, profile: live.profile, mapId: 7,
  };
  const checkpoint = exportRoP3Checkpoint(session);
  assert.equal(checkpoint.compPercent, 44, 'the checkpoint lane is the live-bank recompute');
  assert.equal(checkpoint.unsourced.compPercent, undefined, 'always sourced (computed, never stored)');
  // A carried cell alone is never read.
  assert.equal(computeRoP3CompPercent({ compPercent: 99 }, { endings: [0, 0, 0, 0] }), 0);
});