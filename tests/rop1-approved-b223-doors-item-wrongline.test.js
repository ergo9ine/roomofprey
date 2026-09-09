/**
 * Approved ROP1-B223 (S02-V02): nine door events of maps 3, 4, 5, 7, 20, 21
 * and 29 have no item-cursor branch. On a closed door (state 0) the item
 * cursor stays (Cursor_CheckObject 0x30510 door loop 0x305c4..0x305e0 tests a
 * sentinel-image door in any state and calls Cursor_ChangeFootCursor 0x2fd04
 * only when door[+0x10] != 0 at 0x30870..0x3087c), so a held item plays the
 * bare-hand line. On the open door of index 0 the cursor rests on the door as
 * the foot cursor and arming an item from the menu sets cursor type 1
 * (setUseCursorIdx 0x2fecc), so OK walks through instead of playing the
 * room's wrong-item line.
 *
 * Native evidence: EventMgr_doInterpreteEvent 0x390b4 queues a byte <= the
 * function count at once (0x39108..0x39130) without a cursor test; COND 6 at
 * EventMgr_onConditions 0x38cc8 (0x38e88) is the only cursor reader. The
 * shipped chunks carry no 0xf8 byte. The port (pack 1 only, keyed by the
 * exact shipped chunk bytes) inserts COND 6(1) -> the room's wrong-item
 * function ahead of the shipped arms: map 3 fn 7, map 4 fn 10, map 5 fn 7
 * (behind its COND 13(1)), map 7 fn 18, map 20 fn 11, map 21 fn 8, map 29
 * fn 7. The foot cursor and the bare hand keep the shipped walk-through.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GameSession } from '../src/game/vm.js';
import { parseConditionChunk } from '../src/game/script.js';
import { setSwitchEvent } from '../src/game/state.js';
import { ROP1_PACK } from '../src/game/registry.js';

const root = new URL('..', import.meta.url);
const mapsJson = JSON.parse(readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));
const manifest = JSON.parse(readFileSync(new URL('public/assets/manifest.json', root), 'utf8'));
const byId = {};
for (const im of manifest.images) byId[im.id] = im;
const imageDimensions = {};
for (const record of manifest.records) {
  const match = /^mt\/_IMG_M_(\d+)$/.exec(record.name || '');
  if (!match) continue;
  const first = (record.imageIds || [])[0];
  if (first && byId[first]) imageDimensions[parseInt(match[1], 10)] = { w: byId[first].width, h: byId[first].height };
}

const SHIPPED_PACK = { id: 2, opcodes: ROP1_PACK.opcodes };

// switches: the switch operands the chunk reads (COND 11); bare: the shipped
// answer for a switch subset; wrong: the room's wrong-item fn; open: the
// shipped walk-through arm (switch state, target map); extras: the COND 7/13
// state the chunk reads; textId: the wrong-item textbox.
const SITES = [
  {
    mapId: 3,
    eventId: 3,
    wrong: 7,
    switches: [22, 18, 19, 20],
    bare: (sw) => (sw.has(22) ? [4] : (sw.has(18) && sw.has(19) && sw.has(20) ? [5] : [6])),
    open: { switches: [22], targetMap: 4 },
    textId: 2,
  },
  {
    mapId: 4,
    eventId: 3,
    wrong: 10,
    switches: [29, 26],
    bare: (sw) => (sw.has(29) ? [7] : (sw.has(26) ? [8] : [9])),
    open: { switches: [29], targetMap: 5 },
    textId: 4,
  },
  {
    mapId: 5,
    eventId: 2,
    wrong: 7,
    switches: [],
    gated: true,
    bare: (sw, { trigger }) => (trigger === 1 ? [6] : []),
    extras: [{ trigger: 1 }, { trigger: 2 }],
    open: { switches: [37], targetMap: 4 },
    textId: 7,
  },
  {
    mapId: 7,
    eventId: 3,
    wrong: 18,
    switches: [],
    bare: () => [10],
    open: { switches: [], targetMap: 8 },
    textId: 37,
  },
  {
    mapId: 20,
    eventId: 2,
    wrong: 11,
    switches: [91, 90],
    bare: (sw, { clearCount }) => (sw.has(91) ? [5] : (sw.has(90) ? (clearCount >= 1 ? [6] : [7]) : [8])),
    extras: [{ clearCount: 0 }, { clearCount: 1 }],
    open: { switches: [91], targetMap: 21 },
    textId: 9,
  },
  { mapId: 20, eventId: 3, wrong: 11, switches: [], bare: () => [9], textId: 9 },
  { mapId: 20, eventId: 4, wrong: 11, switches: [], bare: () => [10], textId: 9 },
  {
    mapId: 21,
    eventId: 2,
    wrong: 8,
    switches: [],
    bare: () => [5],
    open: { switches: [], targetMap: 20 },
    textId: 23,
  },
  {
    mapId: 29,
    eventId: 2,
    wrong: 7,
    switches: [145],
    bare: (sw) => (sw.has(145) ? [3] : [4]),
    open: { switches: [145], targetMap: 30 },
    textId: 10,
  },
];

function subsets(ids) {
  const out = [];
  for (let mask = 0; mask < (1 << ids.length); mask++) out.push(ids.filter((_, index) => mask & (1 << index)));
  return out;
}

function queueFor({ mapId, eventId }, {
  cursorType, switches = [], trigger = 1, clearCount = 0, gamePack, item = 1,
} = {}) {
  const session = new GameSession({
    mapsJson, spritesJson, gamePack, clearCount, nativeUseData: [item, 0, 0],
  });
  const map = session.mapsById.get(mapId);
  session.mapId = mapId;
  session.game.cursorType = cursorType;
  session.game.triggerType = trigger;
  for (const sw of switches) setSwitchEvent(session.game, sw, 1);
  const chunk = map.conditions.chunks.find((entry) => entry.id === eventId);
  return session.evaluateAndQueue(map, chunk, eventId).map((entry) => entry.id);
}

function signature(nodes) {
  return JSON.stringify(nodes, (key, value) => (key === 'offset' || key === 'byteOffset' ? undefined : value));
}

function drain(session, limit = 600) {
  for (let i = 0; i < limit; i++) {
    if (!session.busy) return;
    if (session.wait === 'gameover' || session.wait === 'minigame') return;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else if (['animation', 'title'].includes(session.wait)) { session.didRender(); session.tick(); }
    else session.tick();
  }
  throw new Error(`session did not settle: wait=${session.wait}`);
}

test('Approved ROP1-B223 (S02-V02): a held item gets the wrong-item line on every corrected door event', () => {
  for (const site of SITES) {
    for (const switches of subsets(site.switches)) {
      for (const extra of site.extras ?? [{}]) {
        const state = { switches, ...extra };
        const label = `map ${site.mapId} event ${site.eventId} switches [${switches}] ` +
          `trigger ${state.trigger ?? 1} clear ${state.clearCount ?? 0}`;
        assert.deepEqual(queueFor(site, { ...state, cursorType: 0 }), site.bare(new Set(switches), state),
          `${label}: the bare hand keeps the shipped arm`);
        assert.deepEqual(queueFor(site, { ...state, cursorType: 2 }), site.bare(new Set(switches), state),
          `${label}: the foot cursor keeps the shipped walk-through`);
        const itemArm = site.gated === true && (state.trigger ?? 1) !== 1 ? site.bare(new Set(switches), state) : [site.wrong];
        assert.deepEqual(queueFor(site, { ...state, cursorType: 1 }), itemArm,
          `${label}: a held item gets the room's wrong-item function`);
      }
    }
  }
});

test('Approved ROP1-B223 (S02-V02): every non-item state of the corrected chunks is unchanged', () => {
  for (const site of SITES) {
    for (const switches of subsets(site.switches)) {
      for (const extra of site.extras ?? [{}]) {
        for (const cursorType of [0, 1, 2]) {
          const state = { cursorType, switches, ...extra };
          const corrected = queueFor(site, state);
          const shipped = queueFor(site, { ...state, gamePack: SHIPPED_PACK });
          const label = `map ${site.mapId} event ${site.eventId} cursor ${cursorType} switches [${switches}]`;
          if (cursorType === 1 && (site.gated !== true || (state.trigger ?? 1) === 1)) {
            assert.deepEqual(corrected, [site.wrong], `${label}: only the item arm was inserted`);
          } else {
            assert.deepEqual(corrected, shipped, `${label}: the shipped table answers exactly as before`);
          }
        }
      }
    }
  }
});

test('Approved ROP1-B223 (S02-V02): packs 2-6 and non-matching chunks keep the shipped tables', () => {
  for (const site of SITES) {
    const map = mapsJson.maps.find((entry) => entry.id === site.mapId);
    const chunk = map.conditions.chunks.find((entry) => entry.id === site.eventId);
    const bytes = Uint8Array.from(Buffer.from(chunk.hex, 'hex'));
    const shipped = signature(parseConditionChunk(bytes, map.functions.count));
    for (const id of [2, 3, 4, 5, 6]) {
      const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
      assert.equal(signature(session.loadConditionChunk(map, bytes, site.eventId)), shipped,
        `pack ${id} keeps the shipped map ${site.mapId} event ${site.eventId} table`);
    }

    const edited = Uint8Array.from(bytes);
    assert.ok(edited[edited.length - 1] > 0, `map ${site.mapId} event ${site.eventId} ends on a function byte`);
    edited[edited.length - 1] -= 1;
    const session = new GameSession({ mapsJson, spritesJson });
    assert.equal(signature(session.loadConditionChunk(map, edited, site.eventId)),
      signature(parseConditionChunk(edited, map.functions.count)),
      `map ${site.mapId} event ${site.eventId}: a non-matching chunk is left untouched`);
  }

  const vmSrc = readFileSync(new URL('../src/game/vm.js', import.meta.url), 'utf8');
  assert.match(vmSrc, /\/\/ Approved ROP1-B223 \(S02-V02\):/);
  assert.doesNotMatch(vmSrc, /ORIGINAL-BUG\s+S02-V02/);
});

test('Approved ROP1-B223 (S02-V02): the real inspect path no longer walks through the open door', () => {
  for (const site of SITES.filter((entry) => entry.open !== undefined)) {
    // Item armed from the menu while the cursor rests on the open door: the
    // wrong-item line plays and the map does not change.
    const itemSession = new GameSession({ mapsJson, spritesJson, imageDimensions, nativeUseData: [12, 0, 0] });
    itemSession.game.itemSlots = [12];
    for (const sw of site.open.switches) setSwitchEvent(itemSession.game, sw, 1);
    itemSession.loadMap(site.mapId);
    drain(itemSession);
    itemSession.game.cursorType = 1;
    assert.equal(itemSession.inspect(site.eventId), true, `map ${site.mapId} event ${site.eventId} queues an event`);
    assert.equal(itemSession.dialogue?.textId, site.textId,
      `map ${site.mapId} event ${site.eventId}: the wrong-item line is playing`);
    assert.equal(itemSession.mapId, site.mapId, `map ${site.mapId}: the item does not walk through`);
    drain(itemSession);
    assert.equal(itemSession.mapId, site.mapId, `map ${site.mapId}: still in the room after the line`);

    // Control: the foot cursor on the same open door walks through.
    const footSession = new GameSession({ mapsJson, spritesJson, imageDimensions, nativeUseData: [12, 0, 0] });
    footSession.game.itemSlots = [12];
    for (const sw of site.open.switches) setSwitchEvent(footSession.game, sw, 1);
    footSession.loadMap(site.mapId);
    drain(footSession);
    footSession.game.cursorType = 2;
    assert.equal(footSession.inspect(site.eventId), true, `map ${site.mapId} foot cursor queues the walk-through`);
    drain(footSession);
    assert.equal(footSession.mapId, site.open.targetMap,
      `map ${site.mapId} event ${site.eventId}: the foot cursor still walks through`);
  }
});
