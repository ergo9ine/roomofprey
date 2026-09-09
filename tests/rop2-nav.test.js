/** GAME-PACK 2 (RoP2) in-engine door/map navigation (G1) tests.
 *
 * Proves the door/edge -> event -> scene/map transition fires THROUGH THE VM
 * over real corpus data — no loader-facade scene entries after the opening.
 * These walks are written against the CORRECTED condition/opcode model
 * (8ae626c + 559f788), verified against RoP2's own binary:
 *  - op46 `EventMgr_onFunctions @0x3f084` stores the u8 token into the
 *    native `_mapToLoad` (0xa1606) and ends the event; the base postDrain
 *    enters the target scene (mirror of `EventMgr_tickEvent @0x3faa0` ->
 *    `LoadFrame_setLoadWhat(4)` -> `GameFrame_changeLoadRes @0x44c2c` ->
 *    `Map_loadMap`).
 *  - cond code 13 (`EventMgr_onConditions @0x3f484`) writes `_idxEdgeMap`
 *    (struct+0x36c+slot), read by `canMoveMap @0x398e8` / consumed by
 *    `onMsgMoveEdge @0x3f994` — the VM `moveEdge` gate.
 *  - `cursorType` is the cursor ENUM (0 none / 1 item-use / 2 give), NOT an
 *    item type; the armed item TYPE lives in `useData[0]`, its SLOT in
 *    `useData[1]` (`Cursor_setItemCursor @0x30280`). combineSlots/the
 *    disasm tail arm `cursorType = 1` + `useData = [resultType, slot]`.
 *  - op21 is "dispatch condition chunk N" (`EventMgr_tickEvent @0x3fa04` ->
 *    `checkAndDoEvent(-1, operand)`), NOT show-text; the dialogue wait lives
 *    on the text opcodes 37/38/39/41..45. Scene 0's F21 ends in op21[17],
 *    whose chunk C17 arms (selectSwitchEq(6)->F29 / (7)->F30) both open with
 *    op31[2] — the box's second half arrives IN-ENGINE.
 *  - the coin (item type 0) must be ARMED through the native menu (ItemPop
 *    row 0 -> selectUseSlot -> Cursor_setItemCursor) so scene 0's gumball
 *    (condition chunk C13, useItemEq(0)) takes its F19 arm instead of the
 *    passive haveItem(0) arm (F18).
 * The driven prologue walk: new game (scene 0) -> coin arm -> gumball ->
 * owner select -> op21[17] box -> copper-key combine -> door 4 x2 -> scene 1
 * (transition 1) -> edge DOWN -> back to scene 0 (transition 2). RoP1
 * (vm.js/state.js) is byte-identical.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import { loadRoP2Scenario } from '../src/game/rop2/scenario.js';
import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { ROP2_PACK } from '../src/game/registry.js';

const root = new URL('..', import.meta.url);
const mapsFile = ['public/assets2/maps.json', '.analysis/rop2/assets/maps.json']
  .map((p) => fileURLToPath(new URL(p, root)))
  .find((p) => fs.existsSync(p));
const contentFile = ['public/assets2/content.json', '.analysis/rop2/assets/content.json']
  .map((p) => fileURLToPath(new URL(p, root)))
  .find((p) => fs.existsSync(p));

function corpus() {
  const json = JSON.parse(fs.readFileSync(mapsFile, 'utf8'));
  const scenario = loadRoP2Scenario(json);
  const maps = [];
  for (const scene of scenario.byScene.values()) {
    maps.push({ ...scene, id: scene.sceneId, conditions: scene.conditions, functions: scene.functions, strings: scene.strings });
  }
  const recipes = contentFile
    ? JSON.parse(fs.readFileSync(contentFile, 'utf8')).recipes ?? []
    : [];
  return { scenario, maps, recipes };
}

function newSession(maps) {
  const imageDimensions = new Map();
  for (const scene of maps) if (!imageDimensions.has(scene.imageId)) imageDimensions.set(scene.imageId, { w: 275, h: 206 });
  return new RoP2GameSession({ maps, sprites: [], imageDimensions, gamePack: ROP2_PACK, clearCount: 0 });
}

function drain(session, { picks = [], limit = 20000 } = {}) {
  let n = 0;
  for (;;) {
    if (n++ > limit) throw new Error(`drain stall: wait=${session.wait} map=${session.mapId}`);
    if (session.error) throw new Error(`VM halt: ${session.error.message}`);
    if (session.wait === 'dialogue') { session.advanceDialogue(); continue; }
    if (session.wait === 'popup') { session.dismissPopup(); continue; }
    if (session.wait === 'select') {
      if (!picks.length) throw new Error('drain: unanswered select');
      session.respondSelect(picks.shift());
      continue;
    }
    if (session.wait === 'minigame') throw new Error('drain: minigame handoff');
    if (session.wait === 'gameover') return;
    if (session.wait === null && session.funcQueue.length === 0) return;
    session.tick();
  }
}

test('G1 new-game door walk: scene 0 coin-arm gumball -> op21[17] box hand-off -> copper-key combine -> door 4 -> op46 transition into scene 1', (t) => {
  if (!mapsFile || !contentFile) return t.skip('RoP2 corpus/content not staged');
  const { maps, recipes } = corpus();
  const s = newSession(maps);
  s.loadMap(0); // the loader frame NEW GAME enters (initForRestart: _mapToLoad = 0)
  drain(s, { picks: [0] }); // prologue quiz select (C15 -> F25/F26 roster enable)
  assert.equal(s.mapId, 0);
  // Search the restaurant: zone event 1 yields the coin (item type 0), event 2
  // the small key (item type 1). The corrected text-op dialogue wait (37/38/
  // 39/41..45) and the op21 chunk dispatch reorder the prologue relative to
  // the old show-text-at-op21 model.
  s.inspect(1); drain(s, { picks: [1] }); // C15 branch select (body 9)
  s.inspect(2); drain(s);
  assert.deepEqual(s.game.itemSlots, [0, 1], 'coin (0) + small key (1) in inventory');
  // The coin must be ARMED through the native menu (ItemPop row 0 ->
  // selectUseSlot -> Cursor_setItemCursor): the cursor TYPE byte := 1 and
  // useData := {type, slot}. Without this the gumball takes the passive
  // haveItem(0) arm (F18) and the owner select never queues.
  s.selectUseSlot(0); drain(s);
  assert.equal(s.game.cursorType, 1, 'equipping arms the cursor TYPE (enum 1), never the item type');
  assert.deepEqual(s.game.useData.slice(0, 2), [0, 0], 'useData[0]=armed TYPE, useData[1]=armed SLOT');
  // The gumball zone (event 13 -> condition chunk C13, useItemEq(0)) runs F19:
  // it consumes the coin (op30 removes the item AND clears the cursor/useData)
  // and latches event bit 1, which opens the owner select in C14.
  s.inspect(13); drain(s);
  assert.equal(((s.game.eventBytes[0] >> 1) & 1), 1, 'gumball F19 latched event bit 1 (useItemEq(0) arm, not haveItem)');
  assert.equal(s.game.cursorType, 0, 'op30 disarms the cursor');
  assert.deepEqual(s.game.itemSlots, [1], 'the used coin is removed');
  // The owner zone (event 14 -> C14 -> F21) queues its op65 select and ends in
  // op21[17]; the parked dispatch of condition chunk 17 reaches F29/F30, whose
  // op31[2] hands out the box IN-ENGINE (no loader enter, no scripted gift).
  s.inspect(14); drain(s, { picks: [1] }); // select ids [6,7] -> F30
  assert.deepEqual(s.game.itemSlots, [1, 2], 'small key + box via op21[17] -> C17 -> op31[2]');
  // Recipe 0 (RDI2): small key (1) + box (2) -> copper key (3); the merge arms
  // the item cursor with the RESULT TYPE at useData[0] (Cursor_setItemCursor).
  const recipe = recipes.find((r) => r.id === 0);
  assert.deepEqual([recipe.in0, recipe.in1, recipe.result0], [1, 2, 3]);
  s.combineSlots(0, 1, recipe);
  assert.deepEqual(s.game.itemSlots, [3]);
  assert.equal(s.game.cursorType, 1, 'merged result arms the item cursor (type byte 1)');
  assert.equal(s.game.useData[0], 3, 'the armed item TYPE is useData[0], not cursorType');
  // Door event 4, pass 1: C4 useItemEq(3) -> F6 turns the key (consumes it,
  // op30 removes the item + disarms; op71 latches event bit 3).
  const before = s.effects.length;
  assert.equal(s.inspect(4), true);
  drain(s, { picks: [] });
  assert.equal(((s.game.eventBytes[0] >> 3) & 1), 1, 'door unlocked (event bit 3)');
  assert.deepEqual(s.game.itemSlots, [], 'the copper key is consumed by the turn');
  // Door event 4, pass 2: bit 3 -> F7 -> op46[1] = the IN-ENGINE transition.
  // [p2-F5] RE-FROZEN: F7 walks `67 54[1,0,5] 46[1]` and op54 yields ONE frame
  // natively — @0x3ebdc `movne r2,#0; strbne r2,[em,#0x17]` clears the skip
  // byte BEFORE the @0x3eb4c epilogue reads it, so the return is 0 even under
  // skip (F4's carve-out kept op54 synchronous to protect this very pin; the
  // binary wins and the pin moves back to the yield). Drain that frame, THEN
  // the transition is published. MOVE-BACK-MEANS: if op54 ever returns 1 again
  // it contradicts @0x3ebdc -> @0x3eb4c; the assertion below holds either way
  // because the drain loop is a no-op on an already-advanced script.
  assert.equal(s.inspect(4), true);
  drain(s, { picks: [] });
  const transition = s.effects.slice(before).find((e) => e.type === 'transition');
  assert.ok(transition, 'op46 published the transition effect');
  assert.equal(transition.targetMapId, 1);
  drain(s, { picks: [] });
  assert.equal(s.mapId, 1, 'scene 1 entered through the VM, not the loader facade');
  assert.equal(s.rop2RoomId, 1, 'room core re-keyed (rendering only; G7: cond 6 reads the item-use actor _useData+3, not this)');
});

test('G1 edge walk: entry C0 sets _idxEdgeMap SLOT-DIRECT (cond 13 @0x3f4ac writes 0x36c+dir, dir 0=UP..3=RIGHT); moveEdge(DOWN) dispatches and op46 walks back', () => {
  const { maps } = corpus();
  const s = newSession(maps);
  s.loadMap(1); // destination-side view of the edge table (entry chunk 0 runs)
  drain(s);
  // Native cond 13 writes `_eventManager[0x36c + slot]` with the DIRECTION
  // code used directly (0=UP,1=DOWN,2=LEFT,3=RIGHT). The VM table is
  // edge-keyed (edgeMap[dir] ↔ 0x36c+dir), so the corpus's universal
  // (slot 1, event 1) declaration lives at edgeMap[1] and moveEdge reads it
  // as edge 2 = DOWN — the old off-by-one filed RoP2's only real exit under
  // the TOP band.
  assert.equal(s.game.edgeMap[1], 1, 'cond 13 [slot 1, event 1] wrote the DOWN band (dir code 1)');
  assert.equal(s.game.edgeMap[0], -1, 'UP stays gated');
  assert.equal(s.moveEdge(1), false, 'gated edge (slot -1, signed > 0 fails) does not move');
  assert.ok(s.effects.some((e) => e.type === 'edgeBlocked'));
  assert.equal(s.moveEdge(2), true, 'canMoveMap gate opens on DOWN, onMsgMoveEdge dispatches event 1');
  drain(s, { picks: [0] }); // scene 0's entry chunk re-runs its prologue select on re-entry
  assert.equal(s.mapId, 0, 'F2 op46[0] walked the edge back into scene 0');
});

test('G1 combineSlots: honest validation (occupied pair, recipe match, busy room)', () => {
  const { maps, recipes } = corpus();
  const s = newSession(maps);
  s.loadMap(0);
  drain(s, { picks: [0] }); // prologue quiz select
  assert.throws(() => s.combineSlots(0, 1, recipes.find((r) => r.id === 0)), /empty slot/);
  s.game.itemSlots = [5, 7]; // thin steel plate + insulated tape: no recipe 0
  assert.throws(() => s.combineSlots(0, 1, recipes.find((r) => r.id === 0)), /expects 1\+2/);
  assert.throws(() => s.combineSlots(1, 1, recipes.find((r) => r.id === 0)), /distinct slots/);
  assert.throws(() => s.combineSlots(0, 1, null), /recipe row/);
  assert.deepEqual(s.game.itemSlots, [5, 7], 'failed combines never mutate');
});

test('G5 combineSlots: held-mix candidate legality + second-result byte', () => {
  const { maps } = corpus();
  const content = JSON.parse(fs.readFileSync(contentFile, 'utf8'));
  const items = new Map(content.items.map((it) => [it.id, it]));
  const s = newSession(maps);
  s.loadMap(0);
  drain(s, { picks: [0] }); // prologue quiz select
  // held item 1 (mix [0,-1,-1] lists recipe 0): legal merge candidate table
  // (`ItemPop_setMergedItem @0x57300` reads the HELD item's mix bytes).
  s.game.itemSlots = [1, 2];
  s.combineSlots(0, 1, { ...content.recipes.find((r) => r.id === 0), heldMix: items.get(1).mix });
  assert.deepEqual(s.game.itemSlots, [3]);
  assert.equal(s.game.cursorType, 1, 'the merge arms the cursor TYPE (enum 1)');
  assert.equal(s.game.useData[0], 3, 'the armed item TYPE is useData[0]');
  // recipe 27 (118+114 -> item 133 블랙 리더기) is native DEAD DATA: neither
  // 118.mix=[-1,-1,-1] nor 114.mix lists row 27, so the quick menu never
  // offers it — heldMix must reject the merge.
  const r27 = content.recipes.find((r) => r.id === 27);
  assert.equal(r27.reachable, false);
  s.game.itemSlots = [118, 114];
  assert.throws(
    () => s.combineSlots(0, 1, { ...r27, heldMix: items.get(118).mix }),
    /menu-dead/,
    'a row no mix byte lists is never mergeable',
  );
  assert.deepEqual(s.game.itemSlots, [118, 114], 'rejected merge never mutates');
  // Second-result byte (RDI cols 4/5): recipe 3 = 13+19 -> 25 + 13.
  // Re-decoded 2026-09-19 (sweep-menu-leaves): `processItemMerge` inserts
  // result0 FIRST (@0x5807c, the [6] column held in r8) then result1
  // (@0x5809c, the [12] column in r6/sl) — getMixedResultIdx reads col r1+4
  // with the +2 framing base (@0x56ab4). @0x580bc `cmp r7,#0 / moveq r6,r8`
  // arms the cursor with result1, falling back to result0 at its -1 sentinel.
  const r3 = content.recipes.find((r) => r.id === 3);
  assert.deepEqual([r3.in0, r3.in1, r3.result0, r3.result1], [13, 19, 25, 13]);
  s.game.itemSlots = [13, 19];
  s.combineSlots(0, 1, r3);
  assert.ok(s.game.itemSlots.includes(25) && s.game.itemSlots.includes(13), 'both results inserted');
  assert.ok(s.game.itemSlots.indexOf(25) < s.game.itemSlots.indexOf(13), 'result0 before result1 in the bag (0x5807c then 0x5809c)');
  assert.equal(s.game.cursorType, 1);
  assert.equal(s.game.useData[0], 13, 'move back means 25 arming (old swapped decode): result1 (the catalyst 13) is the armed TYPE (@0x580bc prefers [12])');
});

test('G5 disassembleSlot: DI_4 rows insert 1..3 outputs and arm the cursor', () => {
  const { maps } = corpus();
  const content = JSON.parse(fs.readFileSync(contentFile, 'utf8'));
  const s = newSession(maps);
  s.loadMap(0);
  drain(s, { picks: [0] }); // prologue quiz select
  // row 0: item 10 작은 상자 (disAsm 0) -> 손잡이 막대 (item 11) — the ONLY
  // writer of the hub-door key (QuickMenu disasm @0x57e4c -> @0x57f34 ->
  // MergeDisasmSuc @0x6f6f0 -> Cursor_setItemCursor @0x30280).
s.game.itemSlots = [10, 2];
  const snap = s.disassembleSlot(0, { id: 0, parentItem: 10, outputs: [11], itemDisAsm: 0 });
  assert.deepEqual(s.game.itemSlots, [2, 11], 'parent removed, outputs appended in row order');
  assert.equal(s.game.cursorType, 1, 'disasm arms the cursor TYPE (enum 1)');
  assert.equal(s.game.useData[0], 11, 'the armed item TYPE is useData[0]');
  assert.ok(s.effects.some((e) => e.type === 'disassemble' && e.disasmId === 0));
  // multi-output row (13: 118 칩 -> 115+116+117 ) — the armed TYPE is the
  // LAST output (useData[0]), cursor TYPE stays the enum 1.
  s.game.itemSlots = [118];
  s.disassembleSlot(0, { id: 13, parentItem: 118, outputs: [115, 116, 117], itemDisAsm: 13 });
  assert.deepEqual(s.game.itemSlots, [115, 116, 117]);
  assert.equal(s.game.cursorType, 1);
  assert.equal(s.game.useData[0], 117, 'last output is the armed TYPE');
  // validation: parent binding, item disAsm byte, empty slot.
  s.game.itemSlots = [10];
  assert.throws(() => s.disassembleSlot(0, { id: 1, parentItem: 33, outputs: [34], itemDisAsm: 1 }), /belongs to item/);
  assert.throws(() => s.disassembleSlot(0, { id: 1, parentItem: 10, outputs: [34], itemDisAsm: 0 }), /disAsm byte/);
  assert.throws(() => s.disassembleSlot(9, { id: 0, parentItem: 10, outputs: [11] }), /empty slot/);
  void snap;
});

test('G5/G7 hub door opens IN-ENGINE: new game -> coin-arm gumball -> C17 box -> copper-key merge -> quiz roster -> act as chars 1/2 -> disasm item 11 -> F29 bit 19 -> op46 into scene 3 (zero loader enters)', (t) => {
  if (!mapsFile || !contentFile) return t.skip('RoP2 corpus/content not staged');
  const { maps, recipes } = corpus();
  const content = JSON.parse(fs.readFileSync(contentFile, 'utf8'));
  const items = new Map(content.items.map((it) => [it.id, it]));
  const s = newSession(maps);
  // The corrected hub walk's select answers (new-game quiz + the box select).
  const picks = [0, 1, 1, 1, 1, 1, 1, 1];
  const pickQ = [...picks];
  const auto = () => {
    let n = 0;
    for (;;) {
      if (n++ > 4000) throw new Error(`drain stall wait=${s.wait} map=${s.mapId}`);
      if (s.error) throw new Error(`VM halt: ${s.error.message}`);
      if (s.wait === 'dialogue') { s.advanceDialogue(); continue; }
      if (s.wait === 'popup') { s.dismissPopup(); continue; }
      if (s.wait === 'select') { if (!pickQ.length) throw new Error('unanswered select'); s.respondSelect(pickQ.shift()); continue; }
      if (s.wait === 'minigame') throw new Error('unexpected minigame handoff');
      if (s.wait === 'gameover') return;
      if (s.wait === null && s.funcQueue.length === 0) return;
      s.tick();
    }
  };
  const bitEv = (id) => ((s.game.eventBytes[id >> 3] ?? 0) >> (id & 7)) & 1;
  // G7: the corrected (8ae626c + 559f788) beam-solved hub walk. Scene 0 gives
  // the coin (event 1) and small key (event 2); the coin is ARMED via the menu
  // so the gumball C13 (useItemEq(0)) runs F19 and latches event bit 1, which
  // opens the owner select (event 14 -> C14 -> F21) whose op21[17] hands out
  // the box (C17 -> F29/F30 op31[2]). The copper-key merge + door 4 walk to
  // scene 1. The prologue quiz C15 branches reach F25/F26 (op22[1] roster
  // actor 1); the pipe maze is crossed by `charMenuSelect` beats (CharSelMenu
  // OK @0x2ffdc -> setUseChar @0x400d0 re-homes the item-use actor on the
  // chosen char), and disasm row 0 (item 10 -> item 11) arms the hub key. The
  // ONLY loadMap is the NEW GAME opening below.
  const walk = [
    { door: 1 }, { door: 2 }, { use: 0 }, { dispatch: 13 }, { door: 14 },
    { mix: { slots: [0, 1], recipe: { ...recipes.find((r) => r.id === 0), heldMix: items.get(1).mix } } },
    { door: 4 }, { door: 4 }, { door: 9 }, { use: 0 }, { charMenu: 1 }, { door: 3 }, { door: 3 }, { door: 4 },
    { dispatch: 11 }, { use: 0 }, { charMenu: 1 }, { door: 4 }, { door: 4 }, { dispatch: 11 },
    { use: 0 }, { door: 2 }, { door: 6 }, { use: 0 }, { door: 5 }, { dispatch: 11 }, { charMenu: 1 },
    { dispatch: 13 }, { dispatch: 13 }, { use: 0 }, { door: 5 }, { use: 0 }, { door: 7 },
    { disasm: { slot: 0, row: { id: 0, parentItem: 10, outputs: [11], itemDisAsm: 0 } } },
    { charMenu: 2 }, { door: 8 }, { door: 2 },
  ];
  s.loadMap(0); auto(); // NEW GAME loader frame — the only loadMap ever
  const effectsBefore = s.effects.length;
  let charSwitches = 0;
  for (const a of walk) {
    if (a.door !== undefined) s.inspect(a.door);
    else if (a.dispatch !== undefined) s.dispatchEvent(2, a.dispatch); // native zone tap (OK-key trigger 2)
    else if (a.use !== undefined) s.selectUseSlot(a.use);
    else if (a.charMenu !== undefined) { s.charMenuSelect(a.charMenu); charSwitches += 1; }
    else if (a.mix !== undefined) s.combineSlots(a.mix.slots[0], a.mix.slots[1], a.mix.recipe);
    else if (a.disasm !== undefined) s.disassembleSlot(a.disasm.slot, a.disasm.row);
    auto();
  }
  assert.ok(charSwitches >= 4, `the maze was crossed by ${charSwitches} legal CharSelMenu actor switches`);
  assert.equal(s.mapId, 3, 'the hub door walked INTO scene 3 in-engine (zero loader enters)');
  assert.equal(s.rop2RoomId, 3, 'room core re-keyed (rendering only; cond 6 reads _useData+3, not the room)');
  assert.equal(bitEv(19), 1, 'hub door event bit 19 latched by F29 (op71[19,0,1])');
  assert.ok(s.game.passCharBytes.length > 0, 'op22 pass-char bank written (CharSelMenu roster)');
  const eff = s.effects.slice(effectsBefore);
  assert.ok(eff.some((e) => e.type === 'disassemble' && e.outputs.includes(11) && e.consumed === 10), 'DI_4 row 0 consumed item 10 and produced item 11');
  const transitions = eff.filter((e) => e.type === 'transition');
  assert.ok(transitions.length >= 3, `multiple real op46 transitions on the walk (${transitions.length})`);
  assert.deepEqual(transitions.map((e) => e.targetMapId).slice(-3), [1, 2, 3], 'walked 0 -> 1 -> 2 -> 3 via door stores');
});

test('G1 static graph: every op46 target is a real scene id (transition domain)', async () => {
  const { maps } = corpus();
  const { decodeRoP2Function } = await import('../src/game/rop2/scenario.js');
  let sites = 0;
  for (const scene of maps) {
    for (const chunk of scene.functions.chunks) {
      let ins;
      try { ins = decodeRoP2Function(chunk.hex, { mapId: scene.sceneId, chunkId: chunk.id }); } catch { continue; }
      for (const i of ins) {
        if (i.opcode !== 46) continue;
        sites += 1;
        assert.ok(maps.some((m) => m.sceneId === i.operands[0]), `op46 target ${i.operands[0]} from ${scene.sceneId}/F${chunk.id} is not a scene`);
      }
    }
  }
  assert.ok(sites > 300, `corpus carries the transition op (${sites} op46 sites)`);
});
