/** Player-action facade: hit testing, inventory lifecycle, acquisitions. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { GameSession } from '../src/game/vm.js';
import { getSwitchEvent, setSwitchKeyword } from '../src/game/state.js';
import { getCharacterProfile, getProfileName, loadCatalogs } from '../src/resources/catalogs.js';
import {
  INVENTORY_CAPACITY,
  POPUP_CHAR,
  POPUP_ITEM,
  POPUP_KEYWORD,
  answerChoice,
  choiceOptions,
  clearUse,
  combinableWith,
  combineItems,
  disassembleItem,
  disassemblyFor,
  dismissAcquisition,
  findRecipe,
  hitTest,
  inspectAt,
  inspectItem,
  isRoomIdle,
  listInventory,
  mapSpriteName,
  markKeywordRead,
  pickUseSlot,
  recipeCountForMixCode,
  recipeIdForMixCode,
  recipesForItem,
  resolveSceneLayout,
  resetUseActor,
  cycleUseItem,
  movePlayerCursor,
  selectUseCharacter,
  spriteCollisionRect,
  transferItemTo,
  tryRoomEdge,
  unlockedCharacters,
  unlockedKeywords,
  useItemOn,
  useTransferredItemOn,
} from '../src/game/player-actions.js';

const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', import.meta.url), 'utf8'));
const mapsJson = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', import.meta.url), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', import.meta.url), 'utf8'));
const catalogs = loadCatalogs(JSON.parse(fs.readFileSync(new URL('../public/assets/catalogs.json', import.meta.url), 'utf8')));

const imageDimensions = {};
for (const record of manifest.records) {
  if (!record.name || !record.name.startsWith('mt/_IMG_M_')) continue;
  const id = Number(record.name.slice('mt/_IMG_M_'.length));
  if (!Number.isInteger(id)) continue;
  const first = manifest.images.find((image) => image.id === record.imageIds[0]);
  if (first) imageDimensions[id] = { w: first.width, h: first.height };
}
const spriteDefs = new Map(spritesJson.sprites.map((record) => [record.name, record]));
const mapsById = new Map(mapsJson.maps.map((map) => [map.id, map]));

const freshGame = () => {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  session.startNewGame();
  return session;
};

/** Drive auto-waits; dialogue/popup via callbacks; fail loudly on select. */
function drive(session, { onDialogue, onPopup, maxSteps = 30000 } = {}) {
  let dialogues = 0;
  let popups = [];
  let steps = 0;
  for (;;) {
    const snap = session.snapshot();
    if (snap.error) throw new Error(`drive halted: ${snap.error.message}`);
    if (isRoomIdle(snap)) return { dialogues, popups };
    if (steps++ > maxSteps) throw new Error('drive: step budget exceeded');
    switch (snap.wait) {
      case 'dialogue':
        dialogues += 1;
        if (onDialogue) onDialogue(snap);
        session.advanceDialogue();
        break;
      case 'popup':
        popups.push(snap.popup);
        if (onPopup) onPopup(snap);
        session.dismissPopup();
        break;
      case 'animation':
      case 'title':
        session.didRender();
        session.tick();
        break;
      case 'select':
        throw new Error('drive: unexpected blocking choice');
      case 'minigame':
      case 'gameover':
        throw new Error(`drive: unexpected ${snap.wait} handoff`);
      default:
        session.tick();
        break;
    }
  }
}

test('new game reaches map 0 room idle with exact entry state', () => {
  const session = freshGame();
  const { dialogues, popups } = drive(session);
  const snap = session.snapshot();
  assert.equal(snap.mapId, 0);
  assert.ok(isRoomIdle(snap));
  assert.ok(dialogues >= 10);
  assert.ok(popups.length >= 4); // keyword acquisitions on the opening path
  // Room-0 entry queue [1,2]: door 0 setup then overridden to closed,
  // cursor placed, title completed, BGM 2 selected.
  assert.equal(snap.doors[0].w, 29);
  assert.equal(snap.doors[0].h, 48);
  assert.equal(snap.doors[0].state, 0);
  assert.equal(snap.doors[0].eventId, 2);
  assert.deepEqual([snap.cursor.x, snap.cursor.y], [80, 103]);
  assert.equal(snap.zones.length, 10);
  assert.ok(snap.titleCounter === null || snap.titleCounter === -1); // title shown (24 render acks) then cleared
  assert.equal(snap.bgm.selected, 2);
  assert.equal(INVENTORY_CAPACITY, 15);
});

test('hit test uses exact zones/doors and native sprite collision', () => {
  const session = freshGame();
  drive(session);
  const snap = session.snapshot();
  const map0 = mapsById.get(0);
  // Zone event 3 rect (2,144,32,49).
  assert.deepEqual(hitTest({ x: 6, y: 150 }, snap, map0, spriteDefs), { kind: 'zone', eventId: 3, index: 0 });
  // Door 0 rect (69,84,29,48), state 0 stays investigable.
  assert.deepEqual(hitTest({ x: 75, y: 100 }, snap, map0, spriteDefs), { kind: 'door', eventId: 2, index: 0 });
  // Central sealed box sprite (176,152) inside its native collision union.
  const rect = spriteCollisionRect(spriteDefs.get(mapSpriteName(0)), 176, 152);
  assert.ok(rect !== null, 'sprite def carries a native collision rect');
  const inside = { x: rect.x + 1, y: rect.y + 1 };
  assert.deepEqual(hitTest(inside, snap, map0, spriteDefs).eventId, 13);
  // Empty floor misses everything.
  assert.equal(hitTest({ x: 130, y: 30 }, snap, map0, spriteDefs), null);
});

test('first door inspection runs function 10 with real acquisitions', () => {
  const session = freshGame();
  drive(session);
  const map0 = mapsById.get(0);
  const result = inspectAt(session, { x: 75, y: 100 }, session.snapshot(), map0, spriteDefs);
  assert.equal(result.dispatched, true);
  assert.equal(result.hit.eventId, 2);
  const seen = drive(session);
  assert.ok(seen.dialogues >= 10);
  const popupTypes = seen.popups.map((popup) => popup.type);
  assert.equal(popupTypes.filter((type) => type === POPUP_CHAR).length, 7);
  assert.ok(popupTypes.includes(POPUP_KEYWORD));
  const snap = session.snapshot();
  assert.equal(snap.mapId, 0); // the door stays closed; no transition
  assert.ok(isRoomIdle(snap));
  assert.equal(getSwitchEvent(session.game, 2), 1);
  const chars = unlockedCharacters(snap, catalogs);
  assert.equal(chars.length, 7);
  assert.deepEqual(chars.map((c) => c.name), ['김주환', '임선호', '박다희', '정은영', '여승아', '윤지애', '허강민']);
  const keywords = unlockedKeywords(snap, catalogs);
  const subjects = keywords.map((k) => k.subject);
  assert.ok(subjects.includes('인물 파일'));
  assert.ok(subjects.includes('폐소공포증'));
});

test('box-first alternate path inspects without granting items', () => {
  const session = freshGame();
  drive(session);
  const map0 = mapsById.get(0);
  const rect = spriteCollisionRect(spriteDefs.get(mapSpriteName(0)), 176, 152);
  const result = inspectAt(session, { x: rect.x + 1, y: rect.y + 1 }, session.snapshot(), map0, spriteDefs);
  assert.equal(result.dispatched, true);
  assert.equal(result.hit.eventId, 13);
  drive(session);
  const snap = session.snapshot();
  assert.ok(isRoomIdle(snap));
  assert.deepEqual(listInventory(snap, catalogs), []);
});

test('inspect/use input validates room phase; type and slot stay distinct', () => {
  const session = freshGame();
  drive(session);
  const map0 = mapsById.get(0);
  assert.throws(() => inspectAt(session, { x: 75, y: 100 }, { ...session.snapshot(), wait: 'dialogue', queue: [] }, map0), /room busy/);
  const { insertItem } = { insertItem: null };
  void insertItem;
  assert.throws(() => pickUseSlot(session, 0), /out of range|empty/);
  assert.throws(() => useItemOn(session, 0, 3), /out of range|empty/);
});

test('inventory lifecycle: select, item-use dispatch, combine, disassemble', async () => {
  const { insertItem } = await import('../src/game/state.js');
  const session = freshGame();
  drive(session);
  insertItem(session.game, 1); // 라이터
  insertItem(session.game, 2); // 초
  let snap = session.snapshot();
  assert.deepEqual(listInventory(snap, catalogs).map((e) => e.name), ['라이터', '초']);
  assert.equal(inspectItem(session, 0, catalogs).name, '라이터');
  // Mix-code path: items 1 and 2 both carry code 0 -> recipe 0 -> result 3.
  assert.deepEqual(recipesForItem(catalogs, 1), [0]);
  assert.deepEqual(findRecipe(catalogs, 1, 2), { mixId: 0, result: 3 });
  assert.equal(combinableWith(catalogs, snap, 0).length, 1);
  // Item 40 code 115 -> recipes 11 and 5 (never recipe 115).
  assert.equal(recipeCountForMixCode(115), 2);
  assert.equal(recipeIdForMixCode(115, 0), 11);
  assert.equal(recipeIdForMixCode(115, 1), 5);
  assert.deepEqual(findRecipe(catalogs, 49, 40), { mixId: 11, result: 50 });
  // Approved ROP1-B31 (S11-03): processItemMerge 0x4b4b0 searches only the
  // first item's recipes, so 52 then 55 finds nothing. The port searches both.
  assert.deepEqual(recipesForItem(catalogs, 55), [7]);
  assert.deepEqual(recipesForItem(catalogs, 52), [6]);
  assert.deepEqual(findRecipe(catalogs, 55, 52), { mixId: 7, result: 56 });
  assert.deepEqual(findRecipe(catalogs, 52, 55), { mixId: 7, result: 56 });
  // Normal 使用 clears the tuple and resets the actor to protagonist 0.
  pickUseSlot(session, 1);
  assert.deepEqual([...session.game.useData], [2, 1, 0]);
  clearUse(session);
  assert.deepEqual([...session.game.useData], [-1, -1, -1]);
  // Item-use on zone event 3 dispatches with cursor type 1.
  const used = useItemOn(session, 0, 3);
  assert.equal(used.type, 1);
  assert.equal(session.game.cursorType, 1);
  assert.equal(used.dispatched, true);
  drive(session);
  clearUse(session);
  // Combine 라이터+초 -> 녹은 초 via the compact store: entries shift
  // toward the front, only the result is appended, useData untouched.
  const combined = combineItems(session, catalogs, 0, 1);
  assert.equal(combined.resultName, '녹은 초');
  assert.equal(combined.heading, '조합 성공!');
  snap = session.snapshot();
  assert.deepEqual(listInventory(snap, catalogs).map((e) => e.type), [3]);
  assert.ok(!snap.inventory.includes(null)); // compact: no holes
  assert.deepEqual([...session.game.useData], [-1, -1, -1]); // cleared earlier, never adjusted
  // Disassemble a native-disassemblable item end to end.
  const disItem = catalogs.groups['0'].rows.findIndex((row) => row.disAsmIdx >= 0);
  assert.ok(disItem >= 0);
  const plan = disassemblyFor(catalogs, disItem);
  assert.ok(plan.outputs.some((v) => v !== -1));
  insertItem(session.game, disItem);
  snap = session.snapshot();
  const slot = snap.inventory.findIndex((t) => t === disItem);
  const result = disassembleItem(session, catalogs, slot);
  assert.equal(result.heading, '분해 성공!');
  snap = session.snapshot();
  assert.ok(!snap.inventory.includes(disItem));
  for (const output of result.outputs) assert.ok(snap.inventory.includes(output.type));
  assert.throws(() => disassembleItem(session, catalogs, 0), /cannot be disassembled/);
});

test('compact order matches native removal-then-append', async () => {
  const { insertItem } = await import('../src/game/state.js');
  const session = freshGame();
  drive(session);
  for (const type of [0, 1, 2, 4]) insertItem(session.game, type);
  combineItems(session, catalogs, 1, 2); // 라이터+초 -> 녹은 초
  assert.deepEqual(
    session.snapshot().inventory.filter((s) => s !== null && s !== undefined),
    [0, 4, 3],
  );
  const session2 = freshGame();
  drive(session2);
  for (const type of [0, 14, 4]) insertItem(session2.game, type);
  disassembleItem(session2, catalogs, 1); // 상자 -> 15, 16
  assert.deepEqual(
    session2.snapshot().inventory.filter((s) => s !== null && s !== undefined),
    [0, 4, 15, 16],
  );
});

test('character selection and edge probing use native rules', async () => {
  const session = freshGame();
  drive(session);
  assert.throws(() => selectUseCharacter(session, session.snapshot(), catalogs, 0), /not unlocked/);
  assert.throws(() => selectUseCharacter(session, session.snapshot(), catalogs, 99), /bad character row/);
  // Edge probe on map 0 with no mapped edges dispatches nothing.
  const probe = tryRoomEdge(session, session.snapshot());
  assert.deepEqual(probe, { edge: null, dispatched: false });
  assert.ok(isRoomIdle(session.snapshot())); // probing never disturbs idle
  assert.throws(
    () => tryRoomEdge(session, { ...session.snapshot(), wait: 'dialogue', queue: [] }),
    /room busy/,
  );
});

test('scene layout shares resolved sprite/door/zone state', () => {
  const session = freshGame();
  drive(session);
  const snap = session.snapshot();
  const map0 = mapsById.get(0);
  const layout = resolveSceneLayout(map0, snap);
  assert.equal(layout.sprites.length, map0.sprites.length);
  assert.ok(layout.sprites.every((s) => s.visible));
  assert.equal(layout.sprites[0].seq, 0);
  assert.equal(layout.doors[0].eventId, 2);
  assert.equal(layout.zones.length, 10);
  assert.throws(() => resolveSceneLayout(map0, null), TypeError);
});

test('combine refuses without a native recipe; same-slot no-ops; full disassembly refuses', async () => {
  const { insertItem } = await import('../src/game/state.js');
  const session = freshGame();
  drive(session);
  insertItem(session.game, 0); // 핀 (mix -1)
  insertItem(session.game, 1); // 라이터
  assert.equal(findRecipe(catalogs, 0, 1), null);
  assert.throws(() => combineItems(session, catalogs, 0, 1), /no native recipe/);
  // Same-slot confirm is a native silent no-op (@0x4b61c): no throw, merge stays armed.
  assert.deepEqual(combineItems(session, catalogs, 0, 0), { noop: true });
  // Approved ROP1-B30 (S11-02): processItemDisAsm 0x4b67c would consume the
  // source and drop outputs that do not fit. The port throws before removeItemAt.
  const disItem = catalogs.groups['0'].rows.findIndex((row) => row.disAsmIdx >= 0);
  while (session.game.itemSlots.filter((s) => s !== null).length < INVENTORY_CAPACITY) {
    insertItem(session.game, 0);
  }
  session.game.itemSlots[0] = disItem;
  const before = [...session.game.itemSlots];
  assert.throws(() => disassembleItem(session, catalogs, 0), /inventory full/);
  assert.deepEqual(session.game.itemSlots, before);
});

test('acquisition dismissal validates popup type and surfaces catalog text', () => {
  const session = freshGame();
  drive(session);
  const map0 = mapsById.get(0);
  inspectAt(session, { x: 75, y: 100 }, session.snapshot(), map0, spriteDefs);
  // Drive to the first character popup (function 10 profile registrations).
  let guard = 0;
  for (;;) {
    const snap = session.snapshot();
    if (snap.error) throw new Error(snap.error.message);
    if (guard++ > 30000) throw new Error('no popup reached');
    if (snap.wait === 'popup') break;
    if (snap.wait === 'dialogue') session.advanceDialogue();
    else if (snap.wait === 'animation' || snap.wait === 'title') { session.didRender(); session.tick(); }
    else session.tick();
  }
  const snap = session.snapshot();
  assert.equal(snap.popup.type, POPUP_CHAR);
  assert.throws(() => dismissAcquisition(session, catalogs, POPUP_ITEM), /not 0/);
  assert.throws(() => dismissAcquisition(session, catalogs, POPUP_KEYWORD), /not 2/);
  const detail = dismissAcquisition(session, catalogs, POPUP_CHAR);
  assert.equal(detail.heading, '캐릭터 갱신');
  assert.equal(detail.subject, '김주환');
  assert.ok(detail.text.length > 0);
});

test('first-room character-use route stores profile id and reaches map 1', () => {
  // Legal full route with no seeded flags: newgame 105->106->0, door event 2
  // grants character rows, box event 13 grants cutter 13, cutter on box
  // grants pin 0, pin + Kim profile on door opens it, plain inspect exits.
  // Native condition 9 compares useData[2] against the RDI4 profile id
  // (Kim row 0 -> profile 1); the facade must convert row -> profile.
  const session = freshGame();
  drive(session);
  const map0 = mapsById.get(0);
  assert.equal(session.snapshot().mapId, 0);

  // Door first: 7 character rows + 인물 파일/폐소공포증 keywords.
  inspectAt(session, { x: 75, y: 100 }, session.snapshot(), map0, spriteDefs);
  drive(session);
  let chars = unlockedCharacters(session.snapshot(), catalogs);
  assert.equal(chars.length, 7);
  assert.equal(getCharacterProfile(catalogs, 0), 1);
  assert.equal(getProfileName(catalogs, getCharacterProfile(catalogs, 0)), '김주환');

  // Locked alternate row of the same profile stays unselectable.
  assert.throws(() => selectUseCharacter(session, session.snapshot(), catalogs, 1), /not unlocked/);

  // Central box grants the cutter.
  const boxRect = spriteCollisionRect(spriteDefs.get(mapSpriteName(0)), 176, 152);
  assert.ok(boxRect !== null);
  inspectAt(session, { x: boxRect.x + 1, y: boxRect.y + 1 }, session.snapshot(), map0, spriteDefs);
  drive(session);
  assert.deepEqual(session.snapshot().inventory, [13]);

  // Cutter on box grants the pin (cutter consumed).
  useItemOn(session, session.snapshot().inventory.indexOf(13), 13);
  drive(session);
  assert.deepEqual(session.snapshot().inventory, [0]);

  // Pin on the door without a character fails natively: stays closed on map 0.
  useItemOn(session, session.snapshot().inventory.indexOf(0), 2);
  drive(session);
  assert.equal(session.snapshot().mapId, 0);
  assert.equal(session.snapshot().doors[0].state, 0);

  // Wrong 전달 recipient also fails: row 2 -> profile 2 is not Kim.
  // (Native explicit transfer flow: transferItemTo + useTransferredItemOn.
  // A free-standing character select followed by normal 使用 would reset
  // the actor to protagonist 0 per ItemPopupList_select 0x4b79c..804.)
  const wrong = transferItemTo(session, session.snapshot(), catalogs, session.snapshot().inventory.indexOf(0), 2);
  assert.equal(wrong.profile, getCharacterProfile(catalogs, 2));
  assert.equal(session.game.useData[2], 2);
  useTransferredItemOn(session, 2);
  drive(session);
  assert.equal(session.snapshot().mapId, 0);
  assert.equal(session.snapshot().doors[0].state, 0);

  // Correct 전달 row 0 maps to profile 1 (not raw row 0).
  const applied = transferItemTo(session, session.snapshot(), catalogs, session.snapshot().inventory.indexOf(0), 0);
  assert.equal(applied.profile, 1);
  assert.equal(session.game.useData[2], 1);
  useTransferredItemOn(session, 2);
  drive(session);
  assert.equal(session.snapshot().mapId, 0);
  assert.equal(session.snapshot().doors[0].state, 1);
  assert.deepEqual([...session.game.useData], [-1, -1, -1]);

  // Open door exits to map 1 on plain inspect.
  inspectAt(session, { x: 75, y: 100 }, session.snapshot(), map0, spriteDefs);
  drive(session);
  assert.equal(session.snapshot().mapId, 1);
});

test('normal use resets a prior actor; transfer keeps the chosen profile', async () => {
  const { insertItem } = await import('../src/game/state.js');
  const session = freshGame();
  drive(session);
  insertItem(session.game, 0);
  insertItem(session.game, 1);
  // Forged actor (as a prior transfer would leave) is wiped by normal 使用.
  session.game.useData = [0, 0, 1];
  pickUseSlot(session, 0);
  assert.deepEqual([...session.game.useData], [0, 0, 0]);
  // Key-1 reset clears only the actor byte, keeping item type/slot.
  session.game.useData = [0, 0, 2];
  resetUseActor(session, session.snapshot());
  assert.deepEqual([...session.game.useData], [0, 0, -1]);
  assert.equal(session.game.cursorType, 0);
});

test('item-cursor cycle advances with wrap; actor clears unless single item', async () => {
  const { insertItem } = await import('../src/game/state.js');
  const session = freshGame();
  drive(session);
  // Empty bag: Pack 1 is a silent no-op (INV-001, native return 0 changes
  // nothing); only other packs keep the legacy throw. freshGame() defaults
  // to Pack 1, so probe the gate with a swapped pack id and restore it.
  const pack = session.gamePack;
  session.gamePack = { id: 2 };
  assert.throws(() => cycleUseItem(session, session.snapshot()), /empty/);
  session.gamePack = pack;
  insertItem(session.game, 0);
  insertItem(session.game, 1);
  session.game.useData = [0, 0, 2];
  assert.deepEqual(cycleUseItem(session, session.snapshot()), { slot: 1, type: 1 });
  assert.deepEqual([...session.game.useData], [1, 1, -1]); // actor cleared (2 items)
  assert.deepEqual(cycleUseItem(session, session.snapshot()), { slot: 0, type: 0 });
  // Single held item preserves the actor.
  session.game.itemSlots = [0];
  session.game.useData = [0, 0, 2];
  assert.deepEqual(cycleUseItem(session, session.snapshot()), { slot: 0, type: 0 });
  assert.deepEqual([...session.game.useData], [0, 0, 2]);
});

test('player movement follows deadzone without jumps; refuses while busy', () => {
  const session = freshGame();
  drive(session);
  assert.equal(session.snapshot().mapId, 0);
  // Room idle: repeated small steps are accepted and stay in bounds.
  const before = session.snapshot();
  const { snapshot: after } = movePlayerCursor(session, before, 1, 0, { fast: false });
  assert.equal(after.cursor.x, before.cursor.x + 5); // native ordinary speed
  const { snapshot: fast } = movePlayerCursor(session, after, 0, 1, { fast: true });
  assert.equal(fast.cursor.y, after.cursor.y + 9); // native fast speed
  // World bounds clamp to 4..size-10 on map 0 (275x206 -> x 4..265).
  for (let i = 0; i < 200; i++) movePlayerCursor(session, session.snapshot(), 1, 0, { fast: true });
  const edge = session.snapshot();
  assert.ok(edge.cursor.x <= 265);
  // Busy waits refuse without mutating.
  const busySnap = { ...session.snapshot(), wait: 'dialogue', queue: [] };
  assert.throws(() => movePlayerCursor(session, busySnap, 1, 0), /room busy/);
  // The earlier moves can leave native option-1 camera work reserved. That
  // owner rejects all keys before direction validation; test invalid input
  // in a fresh idle room instead of bypassing the camera guard.
  const idleSession = freshGame();
  drive(idleSession);
  assert.equal(idleSession.cursorCameraTarget, null);
  assert.throws(() => movePlayerCursor(idleSession, idleSession.snapshot(), 2, 0), /-1\.\.1/);
});

test('choices never autoselect and validate indices', () => {
  const session = freshGame();
  drive(session);
  assert.throws(() => choiceOptions(session.snapshot()), /no selection/);
  assert.throws(() => answerChoice(session, 0), /not waiting for selection/);
  const stub = {
    game: {},
    snapshot: () => ({
      wait: 'select',
      select: { bodyTextId: 1, options: [{ labelText: '가', questId: 3 }, { labelText: '나', questId: 4 }], selected: 0 },
    }),
    respondSelect: (index) => {
      assert.equal(index, 1);
      return 'ok';
    },
  };
  assert.deepEqual(choiceOptions(stub.snapshot()).map((o) => o.labelText), ['가', '나']);
  assert.equal(answerChoice(stub, 1), 'ok');
});

test('markKeywordRead flips unread 2 to read 3 exactly once', () => {
  const session = freshGame();
  setSwitchKeyword(session.game, 10, 2);
  assert.deepEqual(markKeywordRead(session, catalogs, 10), { marked: true, state: 3 });
  assert.deepEqual(markKeywordRead(session, catalogs, 10), { marked: false, state: 3 });
  setSwitchKeyword(session.game, 11, 1);
  assert.deepEqual(markKeywordRead(session, catalogs, 11), { marked: false, state: 1 });
  assert.throws(() => markKeywordRead(session, catalogs, 9999), RangeError);
});
