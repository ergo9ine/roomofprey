/**
 * Approved ROP1-B222 (S02-V01): twelve scenery zones of maps 0, 1, 2 and 4
 * have no item-cursor branch. With an item armed (cursor type 1) the APK's
 * condition table takes the bare-hand arm, so the room's wrong-item line is
 * never played on: map 0 event 8 (wall speaker), map 1 events 10 (broken
 * wall) and 16 (half-open drawer), map 2 events 4 (light switch), 5 (barred
 * gap), 6 (boxes and cans) and 7 (searched pile), map 4 events 11..15
 * (drawer, planks, fallen lamp, device above the door, paint can).
 *
 * Native evidence: EventMgr_doInterpreteEvent 0x390b4 reads one chunk byte
 * (0x390e4) and queues it at once when it is <= the function count
 * (0x39108 cmp sl,[_script+8] / 0x39110 ble 0x39130), with no cursor test.
 * The only cursor reader is COND 6: EventMgr_onConditions 0x38cc8 entry
 * 0x38e88 Token_getByte then cmp with Cursor_getCursorType 0x300a4. The
 * shipped chunks above carry no 0xf8 (COND 6) byte; every sibling object of
 * these rooms starts with COND 6(1) -> the room's wrong-item function
 * (map 0 fn 11, map 1 fn 10, map 2 fn 20, map 4 fn 10). The port (pack 1
 * only, keyed by the exact shipped chunk bytes) inserts COND 6(1) -> that
 * function ahead of the shipped arms; bare-hand, foot-cursor, switch and
 * named-item answers stay exactly as shipped. Map 2 event 4 already carries
 * Approved ROP1-B204's entry zone; map 2 event 7 (the searched pile) is
 * selectable only through that approved zone.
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
// answer for a switch subset (set of ids); wrong: the room's wrong-item fn.
const SITES = [
  { mapId: 0, eventId: 8, wrong: 11, switches: [], bare: () => [16] },
  { mapId: 1, eventId: 10, wrong: 10, switches: [], bare: () => [24] },
  { mapId: 1, eventId: 16, wrong: 10, switches: [], bare: () => [30] },
  {
    mapId: 2,
    eventId: 4,
    wrong: 20,
    switches: [14, 13],
    bare: (sw) => (sw.has(14) ? [11] : sw.has(13) ? [12] : [13]),
  },
  { mapId: 2, eventId: 5, wrong: 20, switches: [], bare: () => [14] },
  { mapId: 2, eventId: 6, wrong: 20, switches: [], bare: () => [15] },
  {
    mapId: 2,
    eventId: 7,
    wrong: 20,
    switches: [15, 14],
    bare: (sw) => (sw.has(15) ? [16] : sw.has(14) ? [17] : []),
  },
  { mapId: 4, eventId: 11, wrong: 10, switches: [], bare: () => [26] },
  { mapId: 4, eventId: 12, wrong: 10, switches: [], bare: () => [27] },
  { mapId: 4, eventId: 13, wrong: 10, switches: [], bare: () => [28] },
  { mapId: 4, eventId: 14, wrong: 10, switches: [], bare: () => [29] },
  { mapId: 4, eventId: 15, wrong: 10, switches: [], bare: () => [30] },
];

function subsets(ids) {
  const out = [];
  for (let mask = 0; mask < (1 << ids.length); mask++) out.push(ids.filter((_, index) => mask & (1 << index)));
  return out;
}

function queueFor({ mapId, eventId }, { cursorType, switches = [], gamePack, item = 1 } = {}) {
  const session = new GameSession({ mapsJson, spritesJson, gamePack, nativeUseData: [item, 0, 0] });
  const map = session.mapsById.get(mapId);
  session.mapId = mapId;
  session.game.cursorType = cursorType;
  session.game.triggerType = 1;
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

test('Approved ROP1-B222 (S02-V01): a held item gets the wrong-item line on every corrected scenery zone', () => {
  for (const site of SITES) {
    for (const switches of subsets(site.switches)) {
      const label = `map ${site.mapId} event ${site.eventId} switches [${switches}]`;
      assert.deepEqual(queueFor(site, { cursorType: 0, switches }), site.bare(new Set(switches)),
        `${label}: the bare hand keeps the shipped arm`);
      assert.deepEqual(queueFor(site, { cursorType: 2, switches }), site.bare(new Set(switches)),
        `${label}: the foot cursor keeps the shipped arm`);
      assert.deepEqual(queueFor(site, { cursorType: 1, switches }), [site.wrong],
        `${label}: a held item gets the room's wrong-item function`);
    }
  }
});

test('Approved ROP1-B222 (S02-V01): every non-item state of the corrected chunks is unchanged', () => {
  for (const site of SITES) {
    for (const switches of subsets(site.switches)) {
      for (const cursorType of [0, 1, 2]) {
        const state = { cursorType, switches };
        const corrected = queueFor(site, state);
        const shipped = queueFor(site, { ...state, gamePack: SHIPPED_PACK });
        const label = `map ${site.mapId} event ${site.eventId} cursor ${cursorType} switches [${switches}]`;
        if (cursorType === 1) {
          assert.deepEqual(corrected, [site.wrong], `${label}: only the item arm was inserted`);
        } else {
          assert.deepEqual(corrected, shipped, `${label}: the shipped table answers exactly as before`);
        }
      }
    }
  }
});

test('Approved ROP1-B222 (S02-V01): packs 2-6 and non-matching chunks keep the shipped tables', () => {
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
  assert.match(vmSrc, /\/\/ Approved ROP1-B222 \(S02-V01\):/);
  assert.doesNotMatch(vmSrc, /ORIGINAL-BUG\s+S02-V01/);
});

test('Approved ROP1-B222 (S02-V01): the real inspect path plays the wrong-item text', () => {
  const cases = [
    { mapId: 0, eventId: 8, textId: 37 },
    { mapId: 2, eventId: 5, textId: 50 },
    { mapId: 4, eventId: 11, textId: 4 },
  ];
  for (const { mapId, eventId, textId } of cases) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, nativeUseData: [13, 0, 0] });
    session.game.itemSlots = [13];
    session.loadMap(mapId);
    drain(session);
    session.game.cursorType = 1;
    assert.equal(session.inspect(eventId), true, `map ${mapId} event ${eventId} queues an event`);
    assert.equal(session.dialogue?.textId, textId, `map ${mapId} event ${eventId}: the wrong-item line is playing`);
    assert.deepEqual(session.funcQueue.map((entry) => entry.id), [SITES.find((site) => site.mapId === mapId
      && site.eventId === eventId).wrong]);
    drain(session);
  }
});
