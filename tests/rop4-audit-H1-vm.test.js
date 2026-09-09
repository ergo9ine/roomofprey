/** JOB P4-H1 audit proofs — the pack-4 script VM, timers and save lanes.
 *
 * One pin per CONFIRMED finding id (verifier corrections applied). The
 * behaviour itself is modelled in src/game/rop4/{vm-rop4,cond,state4,
 * timer4,save4,inventory4}.js; the sibling lanes (rop4-wait/rop4-vm/
 * rop4-op29expiry/rop4-inventory/rop4-switch/rop4-cond8/rop4-events/
 * rop4-route-replay) carry the moved per-op parks — this file owns the
 * H1 contract as a unit:
 *
 *  - `checkpoint-drops-inventory` (blocker): the 16 x s16 Item record lane
 *    (`Item::SaveData @0xa4528` loop `cmp r4,#0x20`; copy
 *    `FS_SaveItemData @0x8e7f0` called for real at `bl @0x8e7f0 @0x8efdc`
 *    inside `FS_SaveGameData @0x8efc0`; reinstall `FS_LoadItemData @0x8f6a0
 *    -> @0xa44e0` at load step 4 `@0x8fdb8`).
 *  - `op110-flag1-halt`: the worker @0x87e30 runs the SAME write for every
 *    token0; the [1,id,1] tail is StopSkip @0x87e84 + `b SetCollectPopup
 *    @0x95d6c(r0=[g]+0xc0, r1=3, id)` @0x87e88 — the kind-3 card (park
 *    twin of op48/114/117), NOT the native DEFAULT @0x8b000 halt the old
 *    port claimed.
 *  - `op29-expiry-never-fires`: `GameData::ProcInsTimer @0x91e4c` pumped
 *    every frame from `GameFrame::PreRender` (`bl @0x9672c`, gate
 *    [gd+0x1929] != 0); expiry -> CheckAndDoEvent @0x88eb8 @0x91edc +
 *    InsTimerOff @0x91564 @0x91ee4, and the DGame REMAINING-u64 save lane
 *    (`GetInsTimerLimit @0x915a0` `bl @0x8ec88` -> record +0x3d, event byte
 *    +0x45 `strb @0x8ecb8`; load decodes `@0xd279c @0x8dab0` and RE-ARMS
 *    via the `InsTimerOn` callers `@0x8d8ec`/`@0x8ddc0`).
 *  - `chapter-timer-programmed-expiry-missing`: the DrawTimer DUR arm
 *    @0x92298-0x92370 (fire early at remaining <= durSs*1000, TimerPause
 *    only, dispatch WITHOUT TimerOff; on a dispatch hit BOTH cells consume
 *    to -1 @0x92358-0x92370 — disclosed: the port consumes at fire time
 *    because the deferred tail cannot observe the hit).
 *  - `passchar-save-lane-dropped`: the gd+0x05..07 2-bit bank rides the
 *    DGame +0x58 len-3 lane (`@0x8ece8-ff` save / `@0x8db08-1c` load).
 *  - `op119-situB-slot-mismatch`: `Map::GetMapFileIdx @0xa70d8` = the
 *    CURRENT scene's map-record byte 3; `RoP4GameSession.enterMap` banks it
 *    into situSelect4 so `SetEachSituSwitch @0x93578` writes the same index
 *    `Scene::ObjectAutoSet @0xa7c0c -> CheckSituSwOn @0x935d4` reads live.
 *  - `herochar-and-kgame-lanes-absent`: DGame +0x02 (`ldrb ip,[gd]
 *    @0x8ebb8` + `strb ip,[rec,#2] @0x8ebc4`; load `strb r2,[gd] @0x8d9bc`)
 *    round-trips the hero byte; the KGame record gets NO lane — only its
 *    LOAD side is proven (`FS_LoadKGameData @0x8f820` restores
 *    [gd+0x1890] @0x8f8ac and [gd+0x192E] @0x8f8c0); no FS_SaveKGameData
 *    write exists (verifier correction).
 *  - `cond-walker-bounds-policy`: dead cond bytes 0x80..0xeb decode to
 *    OUT-OF-RANGE POSITIVE codes (`code = -2 - s8(b)` -> 19..126) — native
 *    onCondition default FALSE + stop @0x9fdac-0x9fda8; branch count > 29
 *    FORCES FALSE + stop @0x9fdc4-cc/@0x9ff88-90. The port fails BOTH
 *    closed under one policy (zero corpus sites for either).
 *  - `restart-keeps-pack4-session-fields`: the EventMgr C1/C2 ctors
 *    (@0x8bfd4/@0x8c4b0) bulk-clear the pending cells — startNewGame
 *    re-defaults every pack-4 session field.
 *  - `camera-effect-ops-collapse`: the `[gctx+0x98]` camera object modelled
 *    per state (ProcCamera @0xa85d8 dispatch; two pumps per parked frame —
 *    the TickMovie hold tail `bl @0x871c4` + the PreRender tail
 *    `b @0x9688c`). Includes the H1 slot-PRE re-read: ops {2,3} take the
 *    `ldrbls r3,[r6,#0xda]` rewrite @0x88c48 and op4 the
 *    `cmp r4,#4; ldrbeq r3,[r6,#0xda]` override @0x88c50-58 — the zoom-in
 *    flag [+0xc7] is op4's TOKEN 4 (= 5 at all 29 corpus sites, a finite
 *    2+5+2-pump ramp), not token 2 (a coordinate: 106..193 — a byte that
 *    busy-returns at @0xa8684 FOREVER under the native s8-count compare
 *    @0xa8bf4).
 *  - `clock-expiry-forces-minigame-lose`: a DrawTimer expiry while a
 *    minigame lives force-LOSES it: `mov r1,#0; bl FinishMiniGame @0x89810;
 *    bl stopScript @0x9fbbc` — the zero arm @0x928c4-0x928dc and the DUR
 *    arm @0x92914-0x9292c both gate on the live session (`@0x922dc`).
 *  - `timer4-doc-mislabels-stopscript-as-freeqte`: @0x847e8 is
 *    EventMgr::StopScript (a one-instruction tail `b #0x9fbbc` =
 *    Interpreter::stopScript), the REAL EventMgr::FreeQTE is @0x8482c
 *    (StopScript + free ev+0xbc), reached only from the QTE poll @0x8ad84
 *    and the DUR arm @0x92908 — never from the zero handoff.
 *
 * No browser; the only fixture read is tests/fixtures/rop4-scenario (the
 * corpus census of the op110 [1,id,1] sites).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import { RoP4GameSession } from '../src/game/rop4/vm-rop4.js';
import { FUNCTION_WIDTHS_ROP4, CONDITION_WIDTHS_ROP4 } from '../src/game/rop4/opcode.js';
import { parseRoP4ConditionChunk } from '../src/game/rop4/cond.js';
import { ScriptDecodeError } from '../src/game/script.js';
import { ROP4_TIMER4 } from '../src/game/rop4/timer4.js';
import {
  ROP4_SAVED_LANES,
  diffRoP4Checkpoint,
  saveRoP4Run,
  loadRoP4Run,
} from '../src/game/rop4/save4.js';
import {
  gainItem4,
  hasItem4,
  serializeItemBag4,
  installItemBag4,
  ROP4_ITEM_RECORD_CELLS,
} from '../src/game/rop4/inventory4.js';
import { getSwitchPassChar4, setSwitchPassChar4, getSwitchSituB4 } from '../src/game/rop4/state4.js';
import { loadRoP4Scenario, decodeRoP4Function } from '../src/game/rop4/scenario.js';

const scenarioFile = fileURLToPath(new URL('./fixtures/rop4-scenario/scenario.json', import.meta.url));

function synthMap(id, funcHex, condHex = '00') {
  return {
    id,
    imageId: 0,
    doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex: funcHex }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: condHex }] },
    strings: { count: 0, entries: [] },
  };
}

function freshSession(maps) {
  return new RoP4GameSession({
    maps,
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
}

function memStorage() {
  const store = new Map();
  return {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => { store.set(k, String(v)); },
    removeItem: (k) => { store.delete(k); },
  };
}

/* ---------------- checkpoint-drops-inventory (blocker) ---------------- */

test('H1 checkpoint-drops-inventory: the 16 x s16 Item record survives save -> Continue', () => {
  assert.equal(ROP4_ITEM_RECORD_CELLS, 16, '0x20 bytes / stride 2 = the @0xa4528 `cmp r4,#0x20` loop');
  assert.ok(ROP4_SAVED_LANES.includes('itemSlots'), 'the lane is CARRIED, not excluded');
  const session = freshSession([synthMap(960, '11')]);
  session.enterMap(960);
  gainItem4(session.game, 41);
  gainItem4(session.game, 12);
  const rec = serializeItemBag4(session.game);
  assert.equal(rec.length, 16);
  assert.deepEqual(rec.slice(0, 2), [41, 12], 'held ids lead (the compacted prefix is the native truth: GetCountAll @0xa3bb4 counts until the first -1)');
  assert.deepEqual(rec.slice(2), new Array(14).fill(-1), '-1 free cells pad to the 0x20-byte record (@0xa3b14 scans for -1)');
  const storage = memStorage();
  saveRoP4Run(storage, session);
  const fresh = freshSession([synthMap(960, '11')]);
  assert.ok(loadRoP4Run(storage, fresh), 'run reloaded');
  assert.deepEqual(fresh.game.itemSlots, [41, 12], 'Continue keeps the bag (the H1 blocker: it used to empty)');
  assert.equal(hasItem4(fresh.game, 41), true);
  assert.equal(fresh.evaluateCondition({ code: 6, operands: [12], offset: 0 }, 0), true,
    'cond 6 haveItem passes behind its gates again (75 sites)');
});

test('H1 checkpoint-drops-inventory: the record rejects malformed bags (fail closed)', () => {
  const g = { itemSlots: [] };
  assert.throws(() => installItemBag4(g, new Array(15).fill(-1)), /exactly 16 s16 cells/);
  assert.throws(() => installItemBag4(g, [5, -1, 7, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1]),
    /after a free cell/, 'the native bag is compacted by the @0xa3bf0 memmove — holes are malformed');
  assert.throws(() => installItemBag4(g, [256, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1]),
    /outside -1\/0\.\.255/);
  assert.throws(() => serializeItemBag4({ itemSlots: new Array(17).fill(3) }), /exceeds the native 16-slot bag/);
  // A legacy record without the lane resets the bag (the FS_Load of a
  // record whose item file was never written installs emptiness).
  const s1 = freshSession([synthMap(961, '11')]);
  s1.enterMap(961);
  const cp = s1.exportRoP4Checkpoint();
  delete cp.itemSlots;
  const s2 = freshSession([synthMap(961, '11')]);
  s2.game.itemSlots = [9];
  s2.importRoP4Checkpoint(cp);
  assert.deepEqual(s2.game.itemSlots, [], 'absent lane = the zero-filled install');
});

test('H1 checkpoint-drops-inventory: diffRoP4Checkpoint detects the new lanes drifting', () => {
  const s1 = freshSession([synthMap(962, '11')]);
  s1.enterMap(962);
  gainItem4(s1.game, 77);
  s1.game.heroChar = 2;
  setSwitchPassChar4(s1.game, 3, 1);
  s1.game.insTimerB4.runFlag = 1;
  s1.game.insTimerB4.eventId = 3;
  s1.game.insTimerB4.limitMs = 5000;
  const a = s1.exportRoP4Checkpoint();
  const b = structuredClone(a);
  b.itemSlots = new Array(16).fill(-1);
  b.heroChar = 0;
  b.passCharBytes4 = [0, 0, 0];
  b.insTimerB4 = { runFlag: 0, eventId: -1, remainingMs: 0 };
  const drift = diffRoP4Checkpoint(a, b);
  for (const lane of ['itemSlots', 'heroChar', 'passCharBytes4', 'insTimerB4']) {
    assert.ok(drift.includes(lane), `drift names ${lane}`);
  }
  assert.deepEqual(diffRoP4Checkpoint(a, structuredClone(a)), [], 'identical records do not drift');
});

/* ---------------- op110-flag1-halt ---------------- */

test('H1 op110-flag1-halt: [1,id,1] writes the char-switch and queues the kind-3 collect card (one yielded frame, no park)', () => {
  const session = freshSession([synthMap(970, '6e010101')]);
  const snap = session.loadMap(970);
  // [rop4-parity-ui] The @0x95d6c tail QUEUES a free-running GameFrame card (SetCollectPopup kind 3 @0x87e98) and the op returns the skip
  // byte StopSkip @0x87e84 just cleared: one yielded frame. The pre-audit "park until a host dismissal" was non-native: TickMovie
  // @0x871ec polls EvtPopup::IsEvtPopup @0x7e904 (kind 0 only; tests/popup-acquisition-faithful.test.js, rop4-parity-ui-hud2.test.js).
  assert.equal(snap.wait, 'yield', 'the @0x95d6c tail queues the card and yields one frame (TickMovie-110 @0x871ec releases on its first tick)');
  assert.deepEqual(session.collectPopups4, [{ kind: 3, id: 1 }], 'SetCollectPopup(3, 1) is queued for the HUD frame');
  const fx = session.effects.find((e) => e.type === 'charSwitch');
  assert.equal(fx.id, 1);
  assert.equal(fx.value, 1);
  assert.equal(fx.wrote, true, 'the @0x903c8 write runs BEFORE the popup tail (@0x87e68 follows the write)');
  assert.equal(fx.popupFired, true);
  assert.equal(fx.collectKind, 3, 'mov r1,#3 @0x87e90 — the "new character" card kind');
  assert.equal(session.evaluateCondition({ code: 1, operands: [1, 1], offset: 0 }, 0), true,
    'cond 1 reads the gd+2 bank back (charSwitchEq @0x8bc04)');
  assert.equal(session.tick().wait, null, 'the next tick releases the script');
});

test('H1 op110-flag1-halt: the sibling flag arms — [1,id,0] yields, the equal field never pops, skip CONTINUEs', () => {
  // token0==1 && token2==0: the write lands, NO popup tail (@0x87e78 gate);
  // the @0x8b000 skip-flag epilogue YIELDS for one frame when not skipping.
  const a = freshSession([synthMap(971, '6e010100')]);
  assert.equal(a.loadMap(971).wait, 'yield');
  assert.equal(a.effects.find((e) => e.type === 'charSwitch').popupFired, false);
  assert.equal(a.tick().wait, null);
  // The equal field releases at @0x87e50 with no write and no popup ON ANY
  // FLAG — even [1,1,1] after the first write (the first parks the popup;
  // the second runs after the dismiss).
  const b = freshSession([synthMap(972, '6e0101016e010101')]);
  assert.equal(b.loadMap(972).wait, 'yield', 'the first [1,1,1] writes and queues the card (one yielded frame)');
  assert.equal(b.tick().wait, 'yield', 'the second [1,1,1] released at @0x87e50: no write, no popup, the @0x8b000 skip-read epilogue YIELDS (not skipping)');
  assert.equal(b.collectPopups4.length, 1, 'only the first [1,1,1] queued a card');
  const second = b.effects.filter((e) => e.type === 'charSwitch');
  assert.equal(second.length, 2);
  assert.equal(second[1].wrote, false);
  assert.equal(second[1].popupFired, false);
  assert.equal(b.tick().wait, null);
  // Skipping while flag != 0: the @0x8b000 `ldrb r5,[+0x7c5]` read CONTINUEs.
  // (The skip byte must survive to the op: scene load clears it — so the
  // op110 is dispatched post-load, not entered.)
  const c = freshSession([{
    id: 973, imageId: 0, doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex: '6e010102' }] }, // [1,1,2]: field differs, write runs
    conditions: { count: 2, chunks: [{ id: 0, hex: 'ef' }, { id: 1, hex: '00' }] }, // entry hard-FALSE; C1 -> F0
    strings: { count: 0, entries: [] },
  }]);
  c.loadMap(973);
  c.setSkipEvent(true);
  assert.equal(c.dispatchEvent(255, 1), true);
  assert.equal(c.effects.find((e) => e.type === 'charSwitch').wrote, true, 'the write still lands under skip');
  assert.equal(c.snapshot().wait, null, 'CONTINUE per @0x8b000 (the epilogue reads the skip byte, NOT a yield)');
  // The guards survive flag 1: id > 8 still halts BEFORE any write/popup.
  assert.throws(() => freshSession([synthMap(974, '6e010901')]).loadMap(974), /outside the audited 0\.\.8/);
  assert.throws(() => freshSession([synthMap(975, '6e010104')]).loadMap(975), /outside the 2-bit field/);
});

test('H1 op110-flag1-halt: the hub bank df372 carries the three [1,id,1] sites, and they replay through the popup arm', () => {
  const sc = loadRoP4Scenario(JSON.parse(fs.readFileSync(scenarioFile, 'utf8')));
  const bank = sc.bySystem.get(372);
  assert.ok(bank, 'hub bank df372 (reached by op80 v=200)');
  const sites = [];
  for (const ch of bank.functions.chunks) {
    for (const i of decodeRoP4Function(ch.hex, { mapId: bank.id, chunkId: ch.id })) {
      const os = Array.from(i.operands ?? []);
      if (i.opcode === 110 && os[0] === 1 && os[2] === 1) sites.push({ chunk: ch.id, offset: i.offset, id: os[1] });
    }
  }
  assert.deepEqual(sites.map((s) => `${s.chunk}@${s.offset}:${s.id}`), ['4@28:1', '4@32:3', '4@36:4'],
    "the finding's three [1,id,1] sites (char-switch 1/3/4 in one system bank)");
  // Replay the first site's instruction through the VM: write + popup park
  // (the pre-H1 port HALTED here).
  const chunk = bank.functions.chunks.find((c) => c.id === 4);
  const hex = chunk.hex.slice(28 * 2, 28 * 2 + 8);
  assert.equal(decodeRoP4Function(hex, { mapId: 976, chunkId: 0 })[0].opcode, 110);
  const session = freshSession([synthMap(976, hex)]);
  assert.equal(session.loadMap(976).wait, 'yield', 'the real df372 site queues its card and yields instead of halting');
  assert.equal(session.effects.find((e) => e.type === 'charSwitch').collectKind, 3);
});

/* ---------------- op29-expiry-never-fires ---------------- */

test('H1 op29-expiry-never-fires: the armed ins-timer FIRES its expiry event under a clock', () => {
  const sc = loadRoP4Scenario(JSON.parse(fs.readFileSync(scenarioFile, 'utf8')));
  const f14 = sc.byScene.get(102).functions.chunks.find((c) => c.id === 14);
  const arm = decodeRoP4Function(f14.hex, { mapId: 102, chunkId: 14 })
    .find((i) => i.opcode === 29);
  assert.ok(arm && Array.from(arm.operands).join(',') === '20,0,3',
    'scene 102 F14 arms 29(20,0,3) mid-chain: the 20 s beat, expiry event 3');
  const session = freshSession([synthMap(903, '1d140003')]);
  session.loadMap(903);
  const t = session.game.insTimerB4;
  assert.deepEqual([t.limitMs, t.eventId, t.runFlag, t.accMs, t.stampMs], [20000, 3, 1, 0, null],
    'InsTimerOn @0x91bd8: limit strd @0x91be8, runFlag @0x91bf4, acc strd-0 @0x91c28, stamp lazy without a clock');
  session.tick(0); // the first frame with a clock stamps (@0x91bfc currentTime read)
  assert.equal(t.stampMs, 0);
  session.tick(19999); // @0x91f44 bgt: limit > elapsed -> return arm
  assert.equal(t.runFlag, 1);
  assert.equal(session.effects.some((e) => e.type === 'insTimerExpiry'), false);
  session.tick(20000); // limit <= elapsed: fire
  const expiry = session.effects.find((e) => e.type === 'insTimerExpiry');
  assert.ok(expiry, 'the expiry dispatched');
  assert.equal(expiry.event, 3);
  assert.equal(t.runFlag, 0, 'InsTimerOff @0x91564 @0x91ee4 consumed ONCE at fire');
  assert.deepEqual([t.eventId, t.limitMs, t.accMs, t.stampMs], [-1, 0, 0, null]);
  assert.equal(session.rop4PendingGoto, 3, 'the dispatch rides the shared deferred tail');
  session.tick(20001); // the tail dispatches (synth bank holds no id 3: silent miss)
  assert.equal(session.rop4PendingGoto, null);
  for (let i = 0; i < 5; i += 1) session.tick(30000 + i);
  assert.equal(session.effects.filter((e) => e.type === 'insTimerExpiry').length, 1, 'one-shot: never re-fires');
});

test('H1 op29-expiry-never-fires: the checkpoint keeps the REMAINING time across Continue', () => {
  assert.ok(ROP4_SAVED_LANES.includes('insTimerB4'), 'the DGame remaining-u64 + event-byte lane is CARRIED');
  const session = freshSession([synthMap(904, '1d140003')]);
  session.loadMap(904);
  session.tick(5000); // stamps at 5000, elapsed 0
  session.tick(12000); // elapsed 7000 — still armed (limit 20000)
  const cp = session.exportRoP4Checkpoint();
  assert.deepEqual(cp.insTimerB4, { runFlag: 1, eventId: 3, remainingMs: 13000 },
    'the save side rides GetInsTimerLimit @0x915a0 — the REMAINING time, not the limit');
  const fresh = freshSession([synthMap(904, '11')]);
  fresh.importRoP4Checkpoint(cp);
  assert.equal(fresh.game.insTimerB4.runFlag, 1);
  assert.equal(fresh.game.insTimerB4.limitMs, 13000, 'the load RE-ARMS InsTimerOn(remaining) (@0x8d8ec/@0x8ddc0)');
  assert.equal(fresh.game.insTimerB4.eventId, 3);
  assert.equal(fresh.game.insTimerB4.stampMs, null, 'lazy-stamped on the first tick with a clock');
  fresh.tick(700);
  fresh.tick(700 + 12999); // 12999 < 13000 — not yet
  assert.equal(fresh.effects.some((e) => e.type === 'insTimerExpiry'), false);
  fresh.tick(700 + 13000);
  assert.ok(fresh.effects.some((e) => e.type === 'insTimerExpiry'), 'the continued countdown fires at its REMAINING, not a fresh 20 s');
});

/* ---------------- chapter-timer-programmed-expiry-missing ---------------- */

test('H1 chapter-timer: the op46 durSs threshold fires EARLY without tearing the clock down', () => {
  const session = freshSession([synthMap(905, '2c140001')]); // op44(20, show)
  session.loadMap(905);
  const t = session.game.insTimer4;
  assert.equal(t.runFlag, 1);
  assert.equal(t.accMs, 20000);
  // [rop4-parity-saves] TimerOn arms PAUSED (@0x929d4/@0x929e0); the first state-3 frame
  // (`AllTimerPause(0) @0x96850`) stamps it: a clock-0 frame starts the countdown.
  session.tick(0);
  // op46('2e0a0003') programs durSs := 10 s + expiry event 3 mid-flight
  // (the 15 dur>0 corpus sites: 1/10/15/20/30/40/45 s) — bank the cells.
  t.durSs = 10;
  t.expiryEvt = 3;
  session.nowMs4 = 15000;
  assert.equal(session.tickTimer4(), true, 'remaining 5000 <= 10000 — the DUR arm fires (@0x922c4/@0x928f8)');
  const dur = session.effects.find((e) => e.via === 'drawTimerDurThreshold');
  assert.ok(dur);
  assert.equal(dur.event, 3, 'all 49 op46 sites program event 3 (early and zero carry the same id)');
  assert.equal(t.runFlag, 1, 'the clock SURVIVES — no TimerOff on this arm (@0x922fc dispatches without teardown)');
  assert.equal(t.durSs, -1, 'durSs consumed to -1 (@0x92358)');
  assert.equal(t.expiryEvt, 0xff, 'and the event cell too (@0x92370) — the early fire happens exactly once');
  assert.notEqual(session.game.timerLatch4, 3, 'the zero-arm latch is untouched');
  session.tick(); // the deferred tail dispatches (synth bank holds no id 3: silent miss)
  assert.equal(session.rop4PendingGoto, null);
  assert.equal(session.tickTimer4(), false, 'no re-fire at the threshold (durSs consumed, remaining > 0)');
  // [rop4-parity-saves] DrawTimer (the only reader of the expiry arms) is drawn by PostRender
  // state 3 and by EventMgr::PostRender only while a QTE (`@0x8a738`) / minigame (`@0x8a88c`)
  // is live; an event script (state 2: `SetGFState(2)` `@0x96e74` TimerPause(1)) FREEZES the
  // clock. The old pin ran the zero arm over a 'delay' script — unreachable natively; the
  // equivalent live-script arm is a running QTE.
  session.wait = 'qte';
  session.nowMs4 = 99999;
  assert.equal(session.tickTimer4(), true, 'the clock still reaches its ZERO handoff later');
  const zero = session.effects.filter((e) => e.via === 'drawTimerHandoff');
  assert.equal(zero.length, 1);
  assert.equal(zero[0].event, 3);
  assert.equal(t.runFlag, 0, 'TimerOff @0x92044 tears it down at zero');
  assert.equal(session.timerShow4, 0, 'the paint does not linger');
  assert.ok(session.effects.some((e) => e.type === 'scriptStopped' && e.via === 'timerGameOver'),
    '@0x847e8 = StopScript (KILLS the running script — the old FreeQTE mislabel); NO QTE is cleared on the zero path');
});

/* ---------------- passchar-save-lane-dropped ---------------- */

test('H1 passchar-save-lane: the gd+5 2-bit bank rides the +0x58 record lane across Continue', () => {
  const session = freshSession([synthMap(906, '11')]);
  session.enterMap(906);
  setSwitchPassChar4(session.game, 3, 1);
  setSwitchPassChar4(session.game, 7, 2);
  const storage = memStorage();
  saveRoP4Run(storage, session);
  assert.ok(ROP4_SAVED_LANES.includes('passCharBytes4'), 'the lane is CARRIED (native @0x8ece8 save / @0x8db08 load)');
  const fresh = freshSession([synthMap(906, '11')]);
  loadRoP4Run(storage, fresh);
  assert.equal(getSwitchPassChar4(fresh.game, 3), 1, 'op37 (119 sites) survives Continue');
  assert.equal(getSwitchPassChar4(fresh.game, 7), 2);
  const cp = fresh.exportRoP4Checkpoint();
  assert.equal(cp.passCharBytes4.length, 3, 'the DGame lane width: gd+0x05/06/07 (+0x58..+0x5A)');
  // The native load OVERWRITES the three bytes — a legacy record (lane
  // absent) resets the bank.
  const legacy = structuredClone(cp);
  delete legacy.passCharBytes4;
  const again = freshSession([synthMap(906, '11')]);
  setSwitchPassChar4(again.game, 3, 1);
  again.importRoP4Checkpoint(legacy);
  assert.deepEqual(again.game.passCharBytes4, [], 'absent lane = the zero-filled install');
});

/* ---------------- op119-situB-slot-mismatch ---------------- */

test('H1 op119-situB-slot: the second write follows the CURRENT map file index (Map::GetMapFileIdx @0xa70d8)', () => {
  const withFile = synthMap(907, '11');
  withFile.mapFile = 42;
  const plain = synthMap(908, '770401'); // op119[4,1]
  const session = freshSession([withFile, plain]);
  session.enterMap(907);
  assert.equal(session.game.situSelect4, 42, 'enterMap banks the staged map file id (the map-record byte 3, `ldrb [r1,#3] @0xab458`)');
  session.enterMap(908); // the entry C0 dispatches F0 = op119[4,1]
  assert.equal(session.game.situSelect4, 42, 'a map WITHOUT a staged id keeps the previous cell (synthetic banks)');
  assert.equal(session.snapshot().wait, 'yield', 'op119 `mov r5,#0` + TickMovie-119 DEFAULT: one honest yield frame');
  const fx = session.effects.find((e) => e.type === 'situSwitch');
  assert.deepEqual([fx.charId, fx.set, fx.sel, fx.selWrote, fx.wrote], [4, true, 42, true, true]);
  assert.equal(getSwitchSituB4(session.game, 42), 1, 'the per-map bit landed on the CURRENT index — what CheckSituSwOn @0x935d4 (via ObjectAutoSet @0xa7c0c) reads back live');
  assert.equal(getSwitchSituB4(session.game, 0), 0, 'NOT the static slot 0 (the pre-H1 mismatch)');
});

/* ---------------- herochar-and-kgame-lanes-absent ---------------- */

test('H1 herochar-lane: DGame +0x02 round-trips the hero byte; KGame gets no lane', () => {
  const session = freshSession([synthMap(909, '1c01')]); // op28[1]
  session.loadMap(909);
  assert.equal(session.game.heroChar, 1);
  const storage = memStorage();
  saveRoP4Run(storage, session);
  assert.ok(ROP4_SAVED_LANES.includes('heroChar'));
  // [p4-H10] V2-D1/V2-A2 MOVE-BACK: the old pin asserted the KGame record had
  // NO save lane ("no FS_SaveKGameData write exists"). That was WRONG — the
  // save side exists as the misnamed `FS_SaveSGameData @0x8ef00` (per-slot
  // 'SP'/'_a' 9-byte record: `@0x8ef64 ldrd [gd+0x1890]` encode + `@0x8ef80
  // ldrb [gd+0x192E]`, flush `bl @0x8ef00 @0x8efe8`/`b @0x8ef00 @0x8f0a0`), the
  // exact inverse of `FS_LoadKGameData @0x8f820`. The lane now rides as
  // `kgame4`. A move back re-opens the id-36 non-persistence (V2-D1).
  assert.ok(ROP4_SAVED_LANES.includes('kgame4'),
    'the KGame record Rides the checkpoint: FS_SaveSGameData @0x8ef00 save / FS_LoadKGameData @0x8f820 load -> [gd+0x1890] + [gd+0x192E] (H10 resolves the H1 UNKNOWN)');
  const fresh = freshSession([synthMap(909, '11')]);
  loadRoP4Run(storage, fresh);
  assert.equal(fresh.game.heroChar, 1, 'op28 survives Continue (`ldrb ip,[gd] @0x8ebb8` + `strb ip,[rec,#2] @0x8ebc4`, load `strb r2,[gd] @0x8d9bc`)');
  const cp = fresh.exportRoP4Checkpoint();
  assert.equal(cp.heroChar, 1);
  const back = freshSession([synthMap(909, '11')]);
  back.importRoP4Checkpoint(cp);
  assert.equal(back.game.heroChar, 1);
});

/* ---------------- cond-walker-bounds-policy ---------------- */

test('H1 cond-walker-bounds-policy: dead bytes and oversized groups fail CLOSED identically', () => {
  // Dead bytes 0x80..0xeb: natively out-of-range POSITIVE codes
  // (`code = -2 - s8(b)` -> 19..126; onCondition default FALSE + stop the
  // walk @0x9fdac-0x9fda8). Port: ScriptDecodeError carrying the DECODED
  // code + the shared fail-closed policy word.
  assert.equal(CONDITION_WIDTHS_ROP4.length, 19, 'the modeled predicate space is 0..18');
  const condErr = (bytes) => {
    try {
      parseRoP4ConditionChunk(Uint8Array.from(bytes), 1, { mapId: 0, chunkId: 0 });
      return null;
    } catch (e) { return e; }
  };
  for (const [b, code] of [[0xeb, 19], [0x80, 126]]) {
    const e = condErr([b]);
    assert.ok(e instanceof ScriptDecodeError, `byte 0x${b.toString(16)} throws ScriptDecodeError`);
    assert.equal(e.opcode, code, `0x${b.toString(16)} decodes to out-of-range positive code ${code} (the -2 - s8(b) arm)`);
    assert.match(e.message, /fail-closed/);
  }
  // Branch count > 29: natively FORCED FALSE + stop (@0x9fdc4-cc ->
  // @0x9ff88-0x9ff90) BEFORE any length read; the port rejects under the
  // SAME policy word. Every shipped chunk has count <= 22 (the 3894/3894
  // walk in tests/rop4-scenario.test.js) — both arms are zero-content.
  const cap = condErr([0xff, 0x1e]); // marker + count 30 (no deltas present)
  assert.ok(cap instanceof ScriptDecodeError, 'count 30 rejects');
  assert.match(cap.message, /native 29 cap/);
  assert.match(cap.message, /fail-closed/);
  // The cap fires BEFORE the window read: 29 (inside the native cap)
  // proceeds and dies on the missing deltas instead — a different arm.
  const truncated = condErr([0xff, 0x1d]);
  assert.ok(truncated instanceof ScriptDecodeError);
  assert.doesNotMatch(truncated.message, /29 cap/, 'count 29 is inside the cap: the delta read reports the short window');
  assert.match(truncated.message, /branch table needs 29 deltas/);
});

/* ---------------- restart-keeps-pack4-session-fields ---------------- */

test('H1 restart-keeps-pack4-session-fields: startNewGame re-defaults every pack-4 session lane', () => {
  const session = freshSession([synthMap(910, '1d140003'), synthMap(105, '11')]);
  session.loadMap(910); // arm insTimerB4
  session.tick(5);
  session.game.timerLatch4 = 3;
  session.game.cameraFx4.state = 5;
  session.game.cameraFx4.effOn = 1;
  session.game.cameraFx4.covered = 1;
  session.game.battleCheckHold4 = 1;
  session.game.cam22Busy4 = 255;
  session.game.insTimer4.runFlag = 1;
  session.game.insTimer4.accMs = 9999;
  session.rop4PendingGoto = 42;
  session.timerShow4 = 1;
  const snap = session.startNewGame();
  assert.equal(snap.mapId, 105, 'the restart enters the new-game map');
  assert.equal(session.rop4PendingGoto, null, 'no stale deferred tail into the new run');
  assert.equal(session.wait, null);
  assert.equal(session.game.timerLatch4, -1, 'the C1/C2 ctor writes -1 (@0x8bfd4/@0x8c4b0)');
  assert.deepEqual([session.game.cameraFx4.state, session.game.cameraFx4.effOn, session.game.cameraFx4.covered], [0, 0, 0]);
  assert.equal(session.game.battleCheckHold4, 0);
  assert.equal(session.game.cam22Busy4, 0);
  assert.equal(session.game.insTimer4.runFlag, 0, 'the fresh game carries default banks');
  assert.equal(session.game.insTimer4.accMs, 0);
  assert.equal(session.game.insTimerB4.runFlag, 0, 'op29 block back to the zero-filled init');
  assert.equal(session.timerShow4, 0);
  assert.equal(session.minigame, null);
  assert.equal(session.qte, null);
  assert.equal(session.nowMs4, null, 'the injected clock does not survive a restart');
});

/* ---------------- camera-effect-ops-collapse ---------------- */

test('H1 camera: the state-9 zoom-in ramp terminates on its native pump count (op4 flag = t4 = 5)', () => {
  // op4[35,1,160,0,5] (scene 8 F8 @off 93 — the route-replay site): the
  // H1 slot re-read shows the zoom flag is [+0xda] = TOKEN 4 = 5
  // (@0x88c50-58 override; t2=160 is a coordinate). SetZoomIn @0xa8014
  // arms state 9 count 2 phase 0; the pump (@0xa8bd4) walks
  // 2 (phase 0) + 5 (flag) + terminus on the phase 1->2 re-arm.
  const session = freshSession([synthMap(911, '042301a00005')]);
  assert.equal(session.loadMap(911).wait, 'camera');
  const fx = session.game.cameraFx4;
  assert.deepEqual([fx.state, fx.count, fx.phase, fx.zoomMoveFlag, fx.effOn], [9, 2, 0, 5, 1],
    'the flag byte is t4=5 — never the 160 coordinate (which busy-returns at @0xa8684 forever under the s8-count compare @0xa8bf4)');
  let frames = 0;
  while (session.snapshot().wait === 'camera' && frames < 40) { session.tick(); frames += 1; }
  // One TickMovie pump per frame (the `b @0xa85d8 @0x9688c` tail is
  // GameFrame::Process state 3 only; an event is state 2 — @0x88f08): the
  // real EventMgr under unicorn ends op4[35,1,160,0,5] on frame 8
  // (tests/fixtures/rop4-parity-vm camera timelines).
  assert.equal(frames, 8, `the ramp drains on the native frame (${frames} frames)`);
  assert.equal(fx.zoomBusy, 1, '@0xa8db4 raises the arrived flag');
  assert.deepEqual([fx.state, fx.effOn], [0, 0]);
  assert.equal(session.snapshot().wait, null);
});

test('H1 camera: op0/2 take the direct/smooth mode from the slot-correct token (op2 = t4)', () => {
  // op0[?, ?, 1]: t2=1 -> DIRECT (SetEvtDirectCamera @0xa811c -> state 2).
  const a = freshSession([synthMap(912, '00010001')]);
  a.loadMap(912);
  assert.equal(a.game.cameraFx4.state, 2);
  a.tick(); a.tick();
  assert.equal(a.snapshot().wait, null, 'state 2 arrival: the zero banked delta is the native arrival shape (@0xa8b9c)');
  // op2 [xLo,xHi,yLo,yHi,1]: the mode byte is t4 (@0x88c34-48 for ops
  // 2/3/4/6..11 — `(r7-2)<<16 <= 0x10000` with r7 = the op u16-view picks
  // `ldrbls r3,[r6,#0xda]`) — t2 here is a coordinate and must NOT decide.
  const b = freshSession([synthMap(913, '0232007b0001')]); // [50,0,123,0,1]
  b.loadMap(913);
  assert.equal(b.game.cameraFx4.state, 2, 't4==1 -> direct (the old operands[2]=123 read picked smooth)');
  const c = freshSession([synthMap(914, '0232007b0002')]); // [50,0,123,0,2]
  c.loadMap(914);
  assert.deepEqual([c.game.cameraFx4.state, c.game.cameraFx4.speedMode], [1, 20], 't4=2 -> smooth + @0xa82c4 speed 20');
  const d = freshSession([synthMap(915, '00320005')]); // op0[50,0,5] (w3: t2 = the mode byte)
  d.loadMap(915);
  assert.deepEqual([d.game.cameraFx4.state, d.game.cameraFx4.speedMode], [1, 10], 'op0 t2=5 -> smooth + speed 10');
});

test('H1 camera: the snapshot publishes the machine for H2 and enterMap runs the InitVar clears', () => {
  const session = freshSession([synthMap(916, '11')]);
  session.enterMap(916);
  const snap = session.snapshot();
  assert.ok(snap.cameraFx4 && typeof snap.cameraFx4 === 'object', 'the presentation reads it EVERY frame (the pack-2 snapshot().camFx precedent)');
  const fx = session.game.cameraFx4;
  fx.covered = 1; fx.fadeDark = 1; fx.toneActive = 1; fx.cursorBusy = 1;
  fx.fadePct = 33; fx.fire = 1; fx.mapDelete = 1;
  fx.state = 5; fx.effOn = 1; fx.count = 9; // intentionally SURVIVING cells
  session.enterMap(916); // Scene::InitVar @0xa7a04 arm
  assert.deepEqual([fx.covered, fx.fadeDark, fx.toneActive, fx.cursorBusy, fx.fadePct, fx.fire, fx.mapDelete],
    [0, 0, 0, 0, 0xff, 0, 0], 'InitVar clears the flags and writes -1 to +0xe8 (pack words @0xa7b2c/@0xa7b34)');
  assert.deepEqual([fx.state, fx.effOn, fx.count], [5, 1, 9], 'state/+0xc1/+0xbc deliberately SURVIVE (InitVar writes none of them)');
});

test('H1 camera: the op25 battle-check park holds until the host verb releases it', () => {
  const session = freshSession([synthMap(917, '1901')]); // op25[1]
  const snap = session.loadMap(917);
  assert.equal(snap.wait, 'battleCheck', '@0x80fbc latches [+0xf7] := 1; TickMovie-25 @0x870d0 holds');
  assert.equal(session.game.battleCheckHold4, 1);
  for (let i = 0; i < 5; i += 1) session.tick();
  assert.equal(session.wait, 'battleCheck', 'no script clearer exists — @0x80a18 is Draw-side only');
  session.resolveBattleCheck();
  assert.equal(session.game.battleCheckHold4, 0);
  assert.equal(session.snapshot().wait, null);
});

/* ---------------- clock-expiry-forces-minigame-lose ---------------- */

test('H1 clock-expiry-forces-minigame-lose: a zero-handoff with a live minigame finishes(false) -> d9, then TimerGameOver', () => {
  const session = freshSession([synthMap(918, '11')]);
  session.enterMap(918);
  const t = session.game.insTimer4;
  t.accMs = 5000; t.baseMs = 0; t.runFlag = 1; t.durSs = -1;
  session.minigame = {
    gameIdx: 6,
    winEvt: 40,
    loseEvt: 41,
    finish() { return { trigger: 255, event: this.loseEvt, bool: false }; }, // the H4 `finish(false)` commit arm
  };
  session.wait = 'minigame'; // the op34 park the clock interrupts
  session.funcQueue = [{ id: 0, pc: 1, instructions: [{ opcode: 34, operands: [], offset: 0 }] }]; // its op34 chunk (current token)
  session.nowMs4 = 5000;
  assert.equal(session.tickTimer4(), true);
  const lose = session.effects.find((e) => e.minigameForcedLose === true);
  assert.ok(lose, 'the FinishMiniGame(false) @0x89810 arm fired (@0x928c4-0x928dc)');
  assert.equal(lose.finishMiniGame, ROP4_TIMER4.native.minigameLose);
  const verdict = session.effects.find((e) => e.type === 'minigameVerdict');
  assert.deepEqual([verdict.win, verdict.event, verdict.via], [false, 41, 'DrawTimerExpiry'],
    'd9 dispatches regardless of a latched win — the clock path passes verdict 0 itself');
  assert.equal(session.minigame, null);
  assert.ok(session.effects.some((e) => e.type === 'scriptStopped' && e.via === 'finishMiniGame'),
    'StopScript @0x89850 frees the parked op34 chunk');
  assert.deepEqual(session.funcQueue, []);
  // [P4-C06] the zero arm goes on into TimerGameOver @0x9288c: TimerOff @0x92044, then CheckAndDoEvent(-1, 3) @0x92208
  assert.deepEqual([t.accMs, t.runFlag], [0, 0], 'TimerOff: the clock is torn down');
  assert.ok(session.effects.findIndex((e) => e.type === 'timerExpiry' && e.via === 'drawTimerHandoff') > session.effects.indexOf(verdict),
    'TimerGameOver follows the forced loss');
  assert.deepEqual([session.rop4PendingGoto, session.wait], [null, null],
    'no deferred d9 (CheckAndDoEvent ran inside FinishMiniGame; events 41 and 3 miss in this bank, the dead op34 park is released)');
  // A session whose finish() returns null (already finished: [ev+0xf0] == 0)
  // takes FinishMiniGame @0x89884 (TimerPause(1) + FreeMiniGame) and never
  // dispatches CheckAndDoEvent; the DrawTimer arm still goes on into TimerGameOver.
  const s2 = freshSession([synthMap(919, '11')]);
  s2.enterMap(919);
  const t2 = s2.game.insTimer4;
  t2.accMs = 1000; t2.baseMs = 0; t2.runFlag = 1; t2.durSs = -1;
  s2.minigame = { gameIdx: 0, winEvt: 30, loseEvt: 31, finish() { return null; } };
  s2.wait = 'minigame';
  s2.nowMs4 = 1000;
  assert.equal(s2.tickTimer4(), true, 'the arm ran');
  assert.equal(s2.minigame, null, 'FreeMiniGame @0x898a0 clears the session');
  assert.equal(s2.rop4PendingGoto, null);
  assert.equal(s2.effects.some((e) => e.type === 'minigameVerdict'), false, 'FinishMiniGame @0x89884 dispatches no CheckAndDoEvent');
  assert.deepEqual([t2.accMs, t2.runFlag, s2.wait], [0, 0, null], 'TimerGameOver still turned the clock off');
});

test('H1 clock-expiry-forces-minigame-lose: the DUR arm force-loses too (gate @0x922dc, arms @0x92914-0x9292c, then b @0x922e8)', () => {
  const session = freshSession([synthMap(920, '11')]);
  session.enterMap(920);
  const t = session.game.insTimer4;
  t.accMs = 20000; t.baseMs = 0; t.runFlag = 1; t.durSs = 10; t.expiryEvt = 3;
  session.minigame = {
    gameIdx: 9, winEvt: 50, loseEvt: 51,
    finish() { return { trigger: 255, event: this.loseEvt, bool: false }; },
  };
  session.wait = 'minigame';
  session.nowMs4 = 15000; // remaining 5000 <= 10000
  assert.equal(session.tickTimer4(), true);
  assert.equal(session.rop4PendingGoto, null, 'no deferred d9');
  assert.equal(session.minigame, null);
  assert.deepEqual([t.paused, t.elapsedMs], [1, 15000], 'TimerPause(1) @0x922d8 / @0x89840');
  const dur = session.effects.filter((e) => e.type === 'timerExpiry' && e.via === 'drawTimerDurThreshold').pop();
  assert.deepEqual([dur.event, dur.hit, dur.consumed], [3, false, false],
    'the arm reaches CheckAndDoEvent(-1, 3) @0x92314 (b @0x92930 -> @0x922e8); this bank has no event 3');
  assert.equal(t.durSs, 10, 'a MISS keeps the program: the consume @0x92358 runs on a hit only (beq @0x9231c)');
});

/* ---------------- timer4-doc-mislabels-stopscript-as-freeqte ---------------- */

test('H1 timer4-doc: @0x847e8 is StopScript; the real FreeQTE is @0x8482c on the DUR arm only', () => {
  assert.equal(ROP4_TIMER4.native.stopScript, '@0x847e8');
  assert.equal(ROP4_TIMER4.native.freeQte, '@0x8482c');
  assert.equal(ROP4_TIMER4.native.stopScriptTail, '@0x9fbbc');
  assert.equal(ROP4_TIMER4.native.minigameLose, '@0x89810');
  assert.equal(ROP4_TIMER4.native.durFire, '@0x922fc');
  assert.equal(ROP4_TIMER4.native.durConsume, '@0x92358');
  // The zero handoff must not name FreeQTE anywhere:
  const zero = freshSession([synthMap(921, '11')]);
  zero.enterMap(921);
  const t = zero.game.insTimer4;
  t.accMs = 1000; t.baseMs = 0; t.runFlag = 1; t.durSs = -1;
  zero.nowMs4 = 1000;
  zero.tickTimer4();
  const handoff = zero.effects.find((e) => e.type === 'timerExpiry' && e.via === 'drawTimerHandoff');
  assert.ok(handoff, 'the zero handoff ran');
  assert.equal(handoff.stopScript, ROP4_TIMER4.native.stopScript,
    'the handoff names StopScript @0x847e8 — never FreeQTE (the mislabel the id closes)');
});

/* ---------------- shared width pins (the parks ride these tables) ---------------- */

test('H1 widths pin: op110 (w3), op29 (w3), op46 (w3), op4 (w5), op5 (w3), op119 (w2)', () => {
  assert.equal(FUNCTION_WIDTHS_ROP4[110], 3);
  assert.equal(FUNCTION_WIDTHS_ROP4[29], 3);
  assert.equal(FUNCTION_WIDTHS_ROP4[46], 3);
  assert.equal(FUNCTION_WIDTHS_ROP4[4], 5);
  assert.equal(FUNCTION_WIDTHS_ROP4[5], 3);
  assert.equal(FUNCTION_WIDTHS_ROP4[119], 2);
});
