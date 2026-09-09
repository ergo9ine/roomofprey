/**
 * Approved ROP1-B328 (S02-01): Map 0 (5층 / 시작의 관) event 13 (the box
 * contact) — the shipped branch table is
 * c6(1) c14(13) c7(1) -> F21 | c6(1) c14(13) -> F22 | c6(1) -> F11 |
 * c13(1) c11(1,2,3) -> F23 | c11(151) -> F24 |
 * c13(1) c7(1) c11(2) -> F25 | c13(1) c11(2) -> F26 | c13(1) -> F27
 * and neither cutter arm tests switch 3 (box opened), although the opened
 * state has its own bare-hand arm (F23, "텅 빈 상자가 놓여 있다"). Because
 * EventMgr_doInterpreteSubEvent takes the first alternative that queues a
 * function, the second cutter — picked up in the storage room (map 4
 * event 7, switch 27) — replays the opening scene on the already opened
 * box, grants a second pin and removes the cutter, so the map-4 wallpaper
 * (switch 28), item 14 and map 5 can never be reached. The synthetic
 * cases below arm the opened state with switches 1,2,3 only (they never
 * set switch 27); the end-to-end cases below run the real pickup on
 * map 4 and set switch 27 through event 7.
 *
 * Native evidence: EventMgr_doInterpreteSubEvent 0x391a0 stops at the first
 * branch EventMgr_doInterpreteEvent 0x390b4 enqueues (loop 0x39228..0x3925c,
 * break on queued at 0x39254..0x3925c). EventMgr_onConditions 0x38cc8
 * dispatches condition codes (1 BGM, 6 cursor type, 7 clear count,
 * 11 event bit via onCondDefaultSw 0x386d8, 13 trigger type, 14 useData[0]).
 * EventMgr_setItemScript 0x36540 dispatches function opcodes (12 -> remove
 * at 0x3662c..0x36618, 23 -> grant at 0x365c8..0x364e0). VFS mf/_FILE_M_00
 * condition chunk 13 (byte-equal to public/assets/maps.json) is the table
 * above. The port inserts COND 11(3) & COND 6(1) -> fn 11 (the chunk's
 * generic wrong-item line F11) as the first alternative for pack 1 only, so
 * once switch 3 is set the cutter answers exactly as any other item and
 * stays in the bag; the first opening (switch 3 clear) is unchanged.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GameSession } from '../src/game/vm.js';
import { getSwitchChar, getSwitchEvent, getSwitchKeyword, getSwitchQuest, haveItem, setSwitchEvent } from '../src/game/state.js';
import { ROP1_PACK } from '../src/game/registry.js';

const root = new URL('..', import.meta.url);
const mapsJson = JSON.parse(readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));
const manifest = JSON.parse(readFileSync(new URL('public/assets/manifest.json', root), 'utf8'));

// Map image dimensions (mt/_IMG_M_*), the same committed derivation the
// other loadMap tests use, so the camera opcodes in F21/F22 run for real.
const imageDimensions = (() => {
  const byId = {};
  for (const im of manifest.images) byId[im.id] = im;
  const dims = {};
  for (const r of manifest.records) {
    const m = /^mt\/_IMG_M_(\d+)$/.exec(r.name || '');
    if (!m) continue;
    const first = (r.imageIds || [])[0];
    if (first && byId[first]) dims[parseInt(m[1], 10)] = { w: byId[first].width, h: byId[first].height };
  }
  return dims;
})();

// Production drain: answer every blocking wait through the public session
// APIs (advanceDialogue / dismissPopup / respondSelect / tick + didRender)
// and collect the text ids, acquisition popups and choices in order.
function drain(session, log, { choose = 1, limit = 5000 } = {}) {
  for (let n = 0; n < limit; n++) {
    const v = session.snapshot();
    if (v.status !== 'waiting') return;
    if (v.wait === 'dialogue') {
      log.texts.push(v.dialogue.textId);
      session.advanceDialogue();
    } else if (v.wait === 'popup') {
      log.popups.push({ ...v.popup });
      session.dismissPopup();
    } else if (v.wait === 'select') {
      log.selects.push({ body: v.select.bodyTextId, opts: v.select.options.map((o) => o.questId) });
      session.respondSelect(choose);
    } else if (v.wait === 'animation' || v.wait === 'title') {
      session.didRender();
      session.tick();
    } else {
      session.tick();
    }
  }
  throw new Error(`drain: wait ${session.snapshot().wait} never settled`);
}

function armCutter(session) {
  assert.ok(haveItem(session.game, 13), 'cutter must be held before arming');
  session.game.useData = [13, 0, 0];
  session.game.cursorType = 1;
}

function queueFor({ item = 0, profile = 0, cursorType = 1, switches = [], clearCount = 0, triggerType = 1 }, gamePack) {
  const session = new GameSession({ mapsJson, spritesJson, gamePack, clearCount, nativeUseData: [item, 0, profile] });
  const map = session.mapsById.get(0);
  session.mapId = 0;
  session.game.cursorType = cursorType;
  session.game.triggerType = triggerType;
  for (const sw of switches) setSwitchEvent(session.game, sw, 1);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 13);
  return session.evaluateAndQueue(map, chunk, 13).map((entry) => entry.id);
}

test('Approved ROP1-B328 (S02-01): cutter on the opened box plays fn 11 and stays', () => {
  // State after the storage-room cutter pickup: box already opened (switch 3,
  // with 1,2 set by the opening scene) and the second cutter armed.
  assert.deepEqual(queueFor({ item: 13, switches: [1, 2, 3], clearCount: 0 }), [11]);
  assert.deepEqual(queueFor({ item: 13, switches: [1, 2, 3], clearCount: 1 }), [11]);
  // The guard needs only switch 3, so the answer matches any other item.
  assert.deepEqual(queueFor({ item: 13, switches: [3], clearCount: 0 }), [11]);
  assert.deepEqual(queueFor({ item: 1, switches: [1, 2, 3], clearCount: 0 }), [11]);
  // Bare-hand examine keeps the empty-box line fn 23.
  assert.deepEqual(queueFor({ cursorType: 0, switches: [1, 2, 3] }), [23]);

  // Controls: the first opening (switch 3 clear) runs exactly as before.
  assert.deepEqual(queueFor({ item: 13, switches: [], clearCount: 0 }), [22]);
  assert.deepEqual(queueFor({ item: 13, switches: [], clearCount: 1 }), [21]);
});

test('Approved ROP1-B328 (S02-01): packs 2-6 and a non-matching table keep the shipped branches', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 0);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 13);
  const bytes = Uint8Array.from(Buffer.from(chunk.hex, 'hex'));
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    const table = session.loadConditionChunk(map, bytes, 13)
      .find((node) => node.kind === 'branch');
    assert.equal(table.branches.length, 8, `pack ${id} keeps the shipped 8 branches`);
    assert.equal(table.branches[0].at(-1).id, 21, `pack ${id} keeps sub[0] at index 0`);
  }

  const p1 = new GameSession({ mapsJson, spritesJson });
  const table = p1.loadConditionChunk(map, bytes, 13)
    .find((node) => node.kind === 'branch');
  assert.equal(table.branches.length, 9, 'pack 1 has the inserted guard');
  assert.equal(table.branches[0].at(-1).id, 11, 'guard is first');
  assert.equal(table.branches[1].at(-1).id, 21, 'shipped cutter arm follows');

  // The guard needs the exact shipped branch order; flipping a function id
  // makes the table non-matching and leaves it untouched.
  const edited = Uint8Array.from(bytes);
  const at = edited.findIndex((byte, index) => byte === 0x15 && index > 0);
  assert.ok(at > 0, 'F21 reference present');
  edited[at] = 0x16;
  const table2 = p1.loadConditionChunk(map, edited, 13)
    .find((node) => node.kind === 'branch');
  assert.equal(table2.branches.length, 8, 'non-matching table is left untouched');
  assert.equal(table2.branches[0].at(-1).id, 22, 'non-matching table keeps the edited arm');

  const vmSrc = readFileSync(new URL('../src/game/vm.js', import.meta.url), 'utf8');
  assert.match(vmSrc, /\/\/ Approved ROP1-B328 \(S02-01\):/);
  assert.doesNotMatch(vmSrc, /ORIGINAL-BUG\s+S02-01/);
});

// End-to-end flow (production GameSession: loadMap -> dispatchEvent ->
// advanceDialogue / dismissPopup / respondSelect / tick): cycle 0 opens
// the box with the first cutter (E13 -> F22), takes the storage-room
// cutter (map 4 E7 -> F17, switch 27), walks back to map 0 and uses the
// cutter on the opened box (E13 -> F11: T37 only, bag unchanged), then
// cuts the map-4 wallpaper (E8 -> F19: switch 28, item 14).
test('Approved ROP1-B328 (S02-01): end-to-end cycle 0 opens, reopens safely, cuts wallpaper', () => {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  const log = { texts: [], popups: [], selects: [] };
  session.loadMap(0);
  drain(session, log);
  log.texts = []; log.popups = []; log.selects = [];

  session.game.itemSlots = [13];
  armCutter(session);
  assert.equal(session.dispatchEvent(1, 13), true, 'box queues its opening');
  drain(session, log);
  // F22: T49..T76 (text 67 on the cycle-0 arm), pin grant, cutter consumed.
  assert.deepEqual(log.texts, [49, 50, 51, 52, 53, 67, 55, 56, 57, 58, 59, 60, 68, 69, 70, 71, 72, 73, 74, 75, 76]);
  assert.deepEqual(log.selects, []);
  assert.deepEqual(log.popups.map((p) => p.type), [0, 1, 2]);
  assert.equal(log.popups[0].itemId, 0, 'pin granted');
  assert.deepEqual([...session.game.itemSlots], [0]);
  assert.equal(getSwitchEvent(session.game, 3), 1, 'box opened');
  log.texts = []; log.popups = []; log.selects = [];

  session.loadMap(4);
  drain(session, log);
  assert.equal(session.dispatchEvent(1, 7), true, 'storage cutter pickup queues');
  drain(session, log);
  assert.deepEqual([...session.game.itemSlots], [0, 13], 'second cutter in the bag');
  assert.equal(getSwitchEvent(session.game, 27), 1, 'switch 27 set by the pickup');
  assert.equal(log.popups.length, 1);
  assert.equal(log.popups[0].itemId, 13);
  log.texts = []; log.popups = []; log.selects = [];

  session.loadMap(0);
  drain(session, log);
  log.texts = []; log.popups = []; log.selects = [];
  armCutter(session);
  const bagBefore = [...session.game.itemSlots];
  assert.equal(session.dispatchEvent(1, 13), true, 'opened box answers the cutter');
  drain(session, log);
  assert.deepEqual(log.texts, [37], 'T37 wrong-item line only');
  assert.deepEqual(log.popups, [], 'no second pin');
  assert.deepEqual([...session.game.itemSlots], bagBefore, 'bag unchanged: cutter still held');
  assert.ok(haveItem(session.game, 13));
  assert.equal(getSwitchEvent(session.game, 28), 0);
  log.texts = []; log.popups = []; log.selects = [];

  session.loadMap(4);
  drain(session, log);
  log.texts = []; log.popups = []; log.selects = [];
  armCutter(session);
  assert.equal(session.dispatchEvent(1, 8), true, 'wallpaper queues');
  drain(session, log);
  assert.equal(getSwitchEvent(session.game, 28), 1, 'switch 28 set');
  assert.ok(haveItem(session.game, 14), 'item 14 granted');
  assert.deepEqual([...session.game.itemSlots], [0, 14]);
  assert.deepEqual(log.texts, [33, 34, 35, 36, 37, 38, 39, 40, 41], 'F19 cycle-0 wallpaper texts');
});

// Same flow one cycle later (clearCount 1): the first opening runs
// F21 -> the E14 choice (body T64, quests 1/2) -> F29 exactly as before,
// then the cutter on the opened box answers F11 and the wallpaper (F18)
// sets switch 28 and grants item 14.
test('Approved ROP1-B328 (S02-01): end-to-end cycle 1 opens via the choice, reopens safely, cuts wallpaper', () => {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 1 });
  const log = { texts: [], popups: [], selects: [] };
  session.loadMap(0);
  drain(session, log);
  log.texts = []; log.popups = []; log.selects = [];

  session.game.itemSlots = [13];
  armCutter(session);
  assert.equal(session.dispatchEvent(1, 13), true, 'box queues its opening');
  drain(session, log);
  // F21 texts, then the two-way choice, then F29 texts.
  assert.deepEqual(log.texts, [49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 94, 95, 96, 97, 98, 72, 73, 75, 76, 99, 100, 101, 102, 103]);
  assert.deepEqual(log.selects, [{ body: 64, opts: [1, 2] }]);
  assert.equal(getSwitchQuest(session.game, 2), 1, 'option 2 commits quest 2 -> F29');
  assert.equal(getSwitchQuest(session.game, 1), 0);
  assert.deepEqual(log.popups.map((p) => p.type), [0, 1, 2]);
  assert.deepEqual([...session.game.itemSlots], [0]);
  assert.equal(getSwitchEvent(session.game, 3), 1, 'box opened');
  assert.equal(getSwitchChar(session.game, 9), 1);
  assert.equal(getSwitchKeyword(session.game, 5), 2);
  log.texts = []; log.popups = []; log.selects = [];

  session.loadMap(4);
  drain(session, log);
  log.texts = []; log.popups = []; log.selects = [];
  assert.equal(session.dispatchEvent(1, 7), true, 'storage cutter pickup queues');
  drain(session, log);
  assert.deepEqual([...session.game.itemSlots], [0, 13]);
  assert.equal(getSwitchEvent(session.game, 27), 1, 'switch 27 set by the pickup');
  log.texts = []; log.popups = []; log.selects = [];

  session.loadMap(0);
  drain(session, log);
  log.texts = []; log.popups = []; log.selects = [];
  armCutter(session);
  const bagBefore = [...session.game.itemSlots];
  assert.equal(session.dispatchEvent(1, 13), true, 'opened box answers the cutter');
  drain(session, log);
  assert.deepEqual(log.texts, [37], 'T37 wrong-item line only');
  assert.deepEqual(log.popups, [], 'no second pin');
  assert.deepEqual([...session.game.itemSlots], bagBefore, 'bag unchanged: cutter still held');
  log.texts = []; log.popups = []; log.selects = [];

  session.loadMap(4);
  drain(session, log);
  log.texts = []; log.popups = []; log.selects = [];
  armCutter(session);
  assert.equal(session.dispatchEvent(1, 8), true, 'wallpaper queues');
  drain(session, log);
  assert.equal(getSwitchEvent(session.game, 28), 1, 'switch 28 set');
  assert.ok(haveItem(session.game, 14), 'item 14 granted');
  assert.deepEqual([...session.game.itemSlots], [0, 14]);
  assert.deepEqual(log.texts, [33, 34, 35, 36, 37, 38, 39, 40], 'F18 cycle-1 wallpaper texts');
});

// Shipped-table control: a pack-2 session loads the raw 8-branch table
// (no ROP1-B328 guard), so the same flow reproduces the original softlock
// in both cycles: the reopen replays the opening scene (second pin,
// cutter consumed), items end [0,0] and switch 28 stays 0.
test('Approved ROP1-B328 (S02-01): shipped-table control softlocks in both cycles', () => {
  for (const clearCount of [0, 1]) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount, gamePack: { id: 2, opcodes: ROP1_PACK.opcodes } });
    const log = { texts: [], popups: [], selects: [] };
    session.loadMap(0);
    drain(session, log);
    log.texts = []; log.popups = []; log.selects = [];

    session.game.itemSlots = [13];
    session.game.useData = [13, 0, 0];
    session.game.cursorType = 1;
    assert.equal(session.dispatchEvent(1, 13), true);
    drain(session, log);
    assert.equal(getSwitchEvent(session.game, 3), 1);
    const openingTexts = [...log.texts];
    assert.ok(openingTexts.length > 0);
    log.texts = []; log.popups = []; log.selects = [];

    session.loadMap(4);
    drain(session, log);
    log.texts = []; log.popups = []; log.selects = [];
    assert.equal(session.dispatchEvent(1, 7), true);
    drain(session, log);
    assert.deepEqual([...session.game.itemSlots], [0, 13]);
    assert.equal(getSwitchEvent(session.game, 27), 1);
    log.texts = []; log.popups = []; log.selects = [];

    session.loadMap(0);
    drain(session, log);
    log.texts = []; log.popups = []; log.selects = [];
    session.game.useData = [13, 0, 0];
    session.game.cursorType = 1;
    assert.equal(session.dispatchEvent(1, 13), true);
    drain(session, log);
    assert.deepEqual(log.texts, openingTexts, `cycle ${clearCount}: reopen replays the opening scene`);
    assert.equal(log.popups[0]?.itemId, 0, 'second pin granted');
    assert.deepEqual([...session.game.itemSlots], [0, 0], 'cutter consumed, two pins');
    log.texts = []; log.popups = []; log.selects = [];

    session.loadMap(4);
    drain(session, log);
    log.texts = []; log.popups = []; log.selects = [];
    // No cutter is held, so the player can only examine the wallpaper
    // bare-handed: F21, no switch 28, no item 14.
    assert.equal(session.dispatchEvent(1, 8), true);
    drain(session, log);
    assert.deepEqual(log.texts, [33, 34, 43, 44, 45], 'bare-hand wallpaper examine');
    assert.deepEqual([...session.game.itemSlots], [0, 0]);
    assert.equal(getSwitchEvent(session.game, 28), 0, 'switch 28 never set: softlock');
    assert.equal(haveItem(session.game, 14), false);
  }
});
