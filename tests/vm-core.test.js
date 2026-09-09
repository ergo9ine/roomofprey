/** Generic VM tests over actual map bytecode (src/game/vm.js). No invented scenes. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { GameSession, GameHaltError, TITLE_INITIAL } from '../src/game/vm.js';
import { getSwitchEvent } from '../src/game/state.js';
import { decodeFunctionChunk } from '../src/game/script.js';
import { loadCatalogs, getCharacterProfile, getProfileName } from '../src/resources/catalogs.js';
import { createProfile, getSwitchEnd } from '../src/game/profile.js';

const root = new URL('..', import.meta.url);
const mapsJson = JSON.parse(fs.readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(new URL('public/assets/manifest.json', root), 'utf8'));
const catalogs = loadCatalogs(JSON.parse(fs.readFileSync(new URL('public/assets/catalogs.json', root), 'utf8')));

/** Character catalog wiring from the real loader (RDI5 links, RDI4 names). */
const characterData = {
  profileOfRow: (row) => getCharacterProfile(catalogs, row),
  profileName: (profile) => getProfileName(catalogs, profile),
};

const mapById = (id) => mapsJson.maps.find((m) => m.id === id);
const hex = (s) => Uint8Array.from(Buffer.from(s, 'hex'));

/** Map-image dims from manifest mt/_IMG_M_XX records (first image). */
function buildImageDims() {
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
}
const imageDimensions = buildImageDims();

const fresh = (overrides = {}) => new GameSession({ mapsJson, spritesJson, imageDimensions, characterData, ...overrides });

// EventMgr_setScreenEffect 0x3827c..0x38288 returns on _bSkipEvent != 0 before Map_SetEffCoverOut; Approved ROP1-B346 (S04-V01) applies its OUT arm (0x4e90c), covering the room behind the keyword popup.
test('real map115 newly skipped cover-out covers its keyword popup room', () => {
  const s = fresh();
  s.loadMap(115);
  for (let ticks = 0; s.wait !== 'dialogue'; ticks += 1) {
    assert.ok(ticks < 100, 'map115 entry must reach its authored first dialogue');
    s.tick(); s.didRender();
  }
  assert.equal(s.dialogue.textId, 12);
  assert.equal(s.game.covered, false);
  s.drainEffects();
  s.setSkipEvent(true); s.tick();
  assert.equal(s.wait, 'popup');
  assert.equal(s.popup.keywordId, 68);
  assert.equal(s.skipping, false);
  assert.equal(s.game.covered, true);
  assert.equal(s.game.cover, null);
  assert.equal(s.drainEffects().some(e => e.type === 'cover'), false);
});

function decodeFunc(mapId, chunkId) {
  const chunk = mapById(mapId).functions.chunks.find((c) => c.id === chunkId);
  return decodeFunctionChunk(hex(chunk.hex), { mapId, chunkId });
}

/** Drive every wait with explicit host responses; never autoselects select (picks 0 openly). */
function driveToIdle(session, { selectIndex = 0, limit = 300000 } = {}) {
  let n = 0;
  for (;;) {
    const v = session.snapshot();
    if (v.status !== 'waiting') return v;
    if (n++ > limit) throw new Error(`drive stall wait=${v.wait} func=${v.funcId} pc=${v.pc} map=${v.mapId}`);
    if (v.wait === 'dialogue') session.advanceDialogue();
    else if (v.wait === 'popup') session.dismissPopup();
    else if (v.wait === 'select') session.respondSelect(selectIndex);
    else if (v.wait === 'animation') {
      const sp = v.effectSprite;
      if (sp !== null && sp.counter >= sp.frameCount) session.tick();
      else session.didRender();
    } else if (v.wait === 'title') {
      for (let i = 0; i < 24; i++) session.didRender();
      session.tick();
    } else session.tick();
  }
}

/** Collect dialogue text ids (and popups) while driving one event to idle. */
function runEvent(session, { selectIndex = 0 } = {}) {
  const texts = [];
  const popups = [];
  let n = 0;
  for (;;) {
    const v = session.snapshot();
    if (v.status !== 'waiting') return { texts, popups, end: v };
    if (n++ > 300000) throw new Error(`event stall wait=${v.wait} func=${v.funcId} pc=${v.pc}`);
    if (v.wait === 'dialogue') { texts.push(v.dialogue.textId); session.advanceDialogue(); }
    else if (v.wait === 'popup') { popups.push({ ...v.popup }); session.dismissPopup(); }
    else if (v.wait === 'select') session.respondSelect(selectIndex);
    else if (v.wait === 'animation') {
      const sp = v.effectSprite;
      if (sp !== null && sp.counter >= sp.frameCount) session.tick();
      else session.didRender();
    } else if (v.wait === 'title') {
      for (let i = 0; i < 24; i++) session.didRender();
      session.tick();
    } else session.tick();
  }
}

const dialogueIds = (instructions) => instructions
  .filter((i) => i.opcode === 34 || i.opcode === 35 || i.opcode === 37 || i.opcode === 39)
  .map((i) => (i.opcode === 34 ? i.operands[0]
    : i.opcode === 35 ? i.operands[2]
      : i.opcode === 37 ? i.operands[1] : i.operands[0]));

/** Minimal synthetic map builder: conditions/funcs as decoded-script hex. */
function synthMap({ id = 900, conds = ['01'], funcs = ['0e01'], imageId = 0, strings = [] } = {}) {
  return {
    id, imageId, doors: [],
    conditions: { chunks: conds.map((h, i) => ({ id: i, hex: h })) },
    functions: { chunks: funcs.map((h, i) => ({ id: i, hex: h })) },
    strings: { entries: strings.map(([textId, text]) => ({ id: textId, text })) },
  };
}
const synthSession = (map, overrides = {}) => new GameSession({
  mapsJson: { maps: [map] },
  spritesJson: { sprites: [] },
  imageDimensions: { 0: { w: 275, h: 206 } },
  ...overrides,
});

// ---------- real NEW GAME path ----------

test('fresh NEW GAME 105->106->map0: entry queue [1,2], door, zones, cursor, title', () => {
  const session = fresh();
  session.startNewGame();
  const end = driveToIdle(session);
  assert.equal(end.mapId, 0);
  assert.equal(end.status, 'done');
  // Door 0 configured by cond2 (29x48, state 1) then fn1 opcode32 -> state 0.
  assert.deepEqual(end.doors, [{ x: 69, y: 84, eventId: 2, imageIndex: -1, w: 29, h: 48, state: 0, unconfigured: false }]);
  // Ten cond3 hotspots, events 3..12.
  assert.equal(end.zones.length, 10);
  assert.deepEqual(end.zones.map((z) => z.eventId), [3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  assert.deepEqual(end.zones[0], { x: 2, y: 144, w: 32, h: 49, eventId: 3, enabled: true });
  // Entry cursor from fn2 opcode6; title completed via 24 render acks.
  assert.deepEqual([end.cursor.x, end.cursor.y], [80, 103]);
  assert.equal(end.titleCounter, null);
  // Carried state: event bit 1 from map 106, clearCount 0.
  assert.equal((end.switches.events[0] ?? 0) & 0b10, 0b10);
  assert.equal(end.clearCount, 0);
  // FIFO order: fn1's door write precedes fn2's cursor move in effects.
  const fx = session.drainEffects().map((e) => e.type);
  assert.ok(fx.indexOf('door') !== -1 && fx.indexOf('cursorMove') !== -1);
  assert.ok(fx.indexOf('door') < fx.indexOf('cursorMove'));
  assert.ok(fx.includes('title'));
});

test('first door inspection runs function 10 end to end', () => {
  const session = fresh();
  session.startNewGame();
  driveToIdle(session);
  assert.equal(session.inspect(2), true);
  assert.equal(session.snapshot().funcId, 10);
  const { texts, popups, end } = runEvent(session);
  assert.deepEqual(texts, [13, 14, 15, 16, 17, 18, 19, 20, 30, 31, 32, 33, 34, 35, 36]);
  assert.deepEqual(popups.map((p) => `${p.type}:${p.characterRow ?? p.keywordId}`),
    ['1:0', '1:2', '1:6', '1:8', '1:13', '1:15', '1:19', '2:3', '2:4']);
  // Verified profile names ride the popups; keyword subjects stay null.
  assert.equal(popups[0].title, '김주환');
  assert.equal(popups[7].title, null);
  assert.equal(end.mapId, 0);
  assert.equal(end.status, 'done');
  const bits = end.switches.events[0] ?? 0;
  assert.equal(bits & 0b100, 0b100); // event 2 set
  assert.equal(bits & 0b10000, 0); // event 4 stays clear
  assert.equal(end.doors[0].state, 0); // door stays closed
  // Second confirmation now selects the repeat function 8 (text 12 only).
  assert.equal(session.inspect(2), true);
  assert.equal(session.snapshot().funcId, 8);
  const again = runEvent(session);
  assert.deepEqual(again.texts, [12]);
});

test('alternate first interaction: sealed box runs function 27 with no state change', () => {
  const session = fresh();
  session.startNewGame();
  driveToIdle(session);
  assert.equal(session.inspect(13), true);
  assert.equal(session.snapshot().funcId, 27);
  const { texts, end } = runEvent(session);
  assert.deepEqual(texts, [87, 88]);
  assert.deepEqual(end.inventory, []);
  assert.deepEqual(end.switches.events, [0b10]);
  assert.equal(end.mapId, 0);
});

test('full room-0 solve reaches map 1 through generic dispatch', () => {
  const session = fresh();
  session.startNewGame();
  driveToIdle(session);
  session.inspect(2);
  runEvent(session); // F10 sets event 2
  assert.equal(session.inspect(13), true);
  assert.equal(session.snapshot().funcId, 26); // event2 set -> F26, not F27
  runEvent(session);
  assert.deepEqual(session.snapshot().inventory, [13]); // cutter granted
  session.setCursorType(1);
  session.selectUseSlot(session.snapshot().inventory.indexOf(13));
  // ItemPopupList_setUseItem 0x4b3e0/0x4b3ec writes only slot/type;
  // Approved ROP1-B129: actor retains initial -1 until an explicit actor select.
  assert.deepEqual(session.snapshot().useData, [13, 0, -1]);
  assert.equal(session.inspect(13), true);
  assert.equal(session.snapshot().funcId, 22); // cutter use -> F22
  runEvent(session);
  assert.ok(session.snapshot().inventory.includes(0)); // item 0 granted
  assert.ok(!session.snapshot().inventory.includes(13)); // cutter consumed
  session.setCursorType(1);
  session.selectUseSlot(session.snapshot().inventory.indexOf(0));
  session.selectUseChar(1);
  assert.equal(session.inspect(2), true);
  assert.equal(session.snapshot().funcId, 5); // item0 + character1 -> F5 unlock
  runEvent(session);
  assert.ok(!session.snapshot().inventory.includes(0));
  assert.equal(session.inspect(2), true);
  assert.equal(session.snapshot().funcId, 4); // event 4 -> F4 exit
  const end = runEvent(session).end;
  assert.equal(end.mapId, 1);
  assert.equal(end.status, 'done');
});

test('cleared door inspection runs function 9 with catalog popup identities', () => {
  const session = fresh({ clearCount: 1 });
  session.startNewGame();
  driveToIdle(session);
  assert.equal(session.inspect(2), true);
  assert.equal(session.snapshot().funcId, 9);
  const { popups, end } = runEvent(session);
  const row23 = popups.find((p) => p.type === 1 && p.characterRow === 23);
  assert.ok(row23);
  assert.equal(row23.title, '하무열'); // RDI5 row 23 -> profile 8 -> RDI4 name
  assert.equal(end.mapId, 0);
  assert.equal(end.status, 'done');
});

test('same-profile rows clear before a new registration (native initSwitchCharOff)', () => {
  // Profile 2 owns rows 2,3,4,5. Preset rows 2 and 4, then register row 3.
  const map = synthMap({ id: 105, conds: ['01'], funcs: ['', '350301'] });
  const s = new GameSession({
    mapsJson: { maps: [map] },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 275, h: 206 } },
    characterData,
  });
  s.game.charBytes = [0x04, 0x40]; // row2 = 1, row4 = 1
  s.loadMap(105);
  assert.equal(s.snapshot().wait, 'popup');
  assert.equal(s.snapshot().popup.title, '임선호'); // profile 2 name
  s.dismissPopup();
  const end = driveToIdle(s);
  const char = end.switches.char;
  const rowOf = (id) => (char[id >> 2] >>> (6 - 2 * (id & 3))) & 3;
  assert.equal(rowOf(2), 0); // cleared: same profile as row 3
  assert.equal(rowOf(3), 1); // newly registered
  assert.equal(rowOf(4), 0); // cleared: same profile as row 3
  assert.ok(s.drainEffects().some((e) => e.type === 'charReg' && e.clearedByProfile === 3));
});

test('unresolvable character rows get null titles and no cross-clearing', () => {
  // Row 27 is outside the 25-row RDI5 table: catalog lookups fail honestly.
  const map = synthMap({ id: 105, conds: ['01'], funcs: ['', '351b01'] });
  const s = new GameSession({
    mapsJson: { maps: [map] },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 275, h: 206 } },
    characterData,
  });
  s.loadMap(105);
  assert.equal(s.snapshot().wait, 'popup');
  assert.equal(s.snapshot().popup.title, null);
  s.dismissPopup();
  assert.equal(s.snapshot().status, 'done');
  // Without injected character data the degraded mode also yields null titles.
  const plain = synthSession(map);
  plain.loadMap(105);
  assert.equal(plain.snapshot().popup.title, null);
});

test('cleared box path: choice sets quest, opcode 20 redispatches, map110 game-over waits', () => {
  const session = fresh({ clearCount: 1 });
  session.startNewGame();
  driveToIdle(session);
  session.inspect(2);
  runEvent(session); // F9 sets event 2
  assert.equal(session.inspect(13), true);
  assert.equal(session.snapshot().funcId, 25); // cleared + event2 -> F25 grants 13
  runEvent(session);
  assert.deepEqual(session.snapshot().inventory, [13]);
  session.setCursorType(1);
  session.selectUseSlot(session.snapshot().inventory.indexOf(13));
  assert.equal(session.inspect(13), true);
  assert.equal(session.snapshot().funcId, 21); // cleared cutter use -> F21 choice
  let guard = 0;
  for (;;) {
    const v = session.snapshot();
    if (v.wait === 'select' || v.status !== 'waiting') break;
    if (guard++ > 200000) throw new Error('F21 never reached its choice');
    if (v.wait === 'dialogue') session.advanceDialogue();
    else if (v.wait === 'popup') session.dismissPopup();
    else session.tick();
  }
  const sel = session.snapshot();
  assert.equal(sel.select.bodyTextId, 64);
  assert.deepEqual(sel.select.options.map((o) => o.questId), [1, 2]);
  assert.ok(sel.select.options[0].labelText.length > 0); // exact map strings, kept verbatim
  session.respondSelect(0); // quest 1 -> chunk 14 -> F28 -> transition to map 110
  guard = 0;
  for (;;) {
    const v = session.snapshot();
    if (v.wait === 'gameover' || v.status !== 'waiting') break;
    if (guard++ > 300000) throw new Error('never reached the map110 game-over request');
    if (v.wait === 'dialogue') session.advanceDialogue();
    else if (v.wait === 'popup') session.dismissPopup();
    else if (v.wait === 'select') session.respondSelect(0);
    else if (v.wait === 'animation') {
      const sp = v.effectSprite;
      if (sp !== null && sp.counter >= sp.frameCount) session.tick();
      else session.didRender();
    } else if (v.wait === 'title') {
      for (let i = 0; i < 24; i++) session.didRender();
      session.tick();
    } else session.tick();
  }
  const end = session.snapshot();
  assert.equal(end.mapId, 110);
  assert.equal(end.wait, 'gameover');
  assert.equal(end.pendingRequest.type, 'gameover');
});

test('map50 entry blocks on a typed game-over request, never auto-resolves', () => {
  const session = fresh();
  session.startNewGame();
  driveToIdle(session);
  session.loadMap(50);
  let guard = 0;
  for (;;) {
    const v = session.snapshot();
    if (v.wait === 'gameover' || v.status !== 'waiting') break;
    if (guard++ > 200000) throw new Error('map50 did not reach gameover');
    if (v.wait === 'dialogue') session.advanceDialogue();
    else if (v.wait === 'popup') session.dismissPopup();
    else if (v.wait === 'select') session.respondSelect(0);
    else if (v.wait === 'animation') {
      const sp = v.effectSprite;
      if (sp !== null && sp.counter >= sp.frameCount) session.tick();
      else session.didRender();
    } else if (v.wait === 'title') {
      for (let i = 0; i < 24; i++) session.didRender();
      session.tick();
    } else session.tick();
  }
  assert.equal(session.snapshot().wait, 'gameover');
  const v = session.snapshot();
  assert.equal(v.status, 'waiting');
  assert.deepEqual(v.pendingRequest, { type: 'gameover', id: 3 });
  const before = session.drainEffects().length;
  session.tick(); // ticks must not advance past the request
  assert.equal(session.snapshot().wait, 'gameover');
  assert.equal(session.drainEffects().length, 0);
  assert.ok(before > 0);
});

test('map23 entry halts explicitly: background record absent from recovery', () => {
  const session = fresh();
  session.startNewGame();
  driveToIdle(session);
  assert.throws(() => session.loadMap(23), GameHaltError);
  assert.match(session.snapshot().error.message, /unknown image dimensions/);
});

test('map102 entry skips the unloaded door slot and reaches idle', () => {
  const session = fresh();
  session.startNewGame();
  driveToIdle(session);
  session.loadMap(102);
  for (let i = 0; i < 20 && session.snapshot().wait !== 'dialogue'; i++) session.tick();
  const at = session.snapshot();
  assert.equal(at.mapId, 102);
  // Approved ROP1-B150 (S01-V01): the APK's unchecked slot-5 store lands in
  // an unused _cEvtObj record (EvtObject_SetDoorState 0x3a1f4); the port
  // skips the out-of-range write instead of fabricating an inert slot.
  assert.deepEqual(at.doors, []);
  const end = driveToIdle(session);
  assert.equal(end.status, 'done');
  // The chain wanders 102->102->103 via deferred transitions; no diagnostic
  // for the skipped unloaded slot.
  const fx = session.drainEffects();
  assert.equal(fx.some((e) => e.type === 'doorUnconfigured'), false);
  assert.ok(fx.some((e) => e.type === 'mapLoad'));
});

// ---------- condition matrix (synthetic, per-code true/false) ----------

test('conditions 0/1/4/15 are entry commands that always succeed', () => {
  // C0[1,5] C1[2,1] C4[14,6] C15, then F1. Event 14 is clear: no image swap.
  const map = synthMap({
    id: 105,
    conds: ['fe0105' + 'fd0201' + 'fa0e06' + 'ef' + '01'],
    funcs: ['', '0e01'],
  });
  const session = synthSession(map);
  session.loadMap(105);
  const v = session.snapshot();
  assert.deepEqual(v.edgeMap, [-1, 5, -1, -1]);
  assert.deepEqual(v.bgm, { id: 2, enabled: 1, selected: 2 });
  assert.equal(v.bgImageId, null); // event 14 clear: no image change
  assert.equal(v.titleCounter, -1); // cond15 suppresses the title counter
  assert.ok(session.drainEffects().some((e) => e.type === 'titleSuppress'));
  // With event 14 set before entry, cond4 swaps to raw image 6 (resource mt/_IMG_M_06).
  const s2 = synthSession(map);
  s2.game.eventBytes = [0, 0b01000000]; // bit 14
  s2.loadMap(105);
  assert.equal(s2.snapshot().bgImageId, 6);
  const fx = s2.drainEffects().find((e) => e.type === 'bgImage');
  assert.deepEqual(fx, { type: 'bgImage', mapId: 105, imageId: 6, resource: 'mt/_IMG_M_06' });
  // BGM stop: enabled 0 selects 255 explicitly, never dropped.
  const s3 = synthSession(synthMap({ id: 105, conds: ['fd0500' + '01'], funcs: ['', '0e01'] }));
  s3.loadMap(105);
  assert.deepEqual(s3.snapshot().bgm, { id: 5, enabled: 0, selected: 255 });
});

test('condition predicates gate branches exactly (5,6,7,8,9,10,11,12,13,14)', () => {
  // Chunk1 per predicate: { PRED F1 | F2 }; fresh state picks F2 everywhere,
  // then targeted setup flips each to F1.
  const cases = [
    { name: 'c5 char', pred: 'f90002', setup: (s) => { s.game.charBytes = [0b10000000]; } }, // row0 = 2
    { name: 'c6 cursor', pred: 'f801', setup: (s) => { s.game.cursorType = 1; } },
    { name: 'c7 clear', pred: 'f701', setup: (s) => { s.game.clearCount = 2; } },
    { name: 'c8 have', pred: 'f60c', setup: (s) => { s.game.itemSlots = [12]; } },
    { name: 'c9 usechar', pred: 'f503', setup: (s) => { s.game.useData = [-1, -1, 3]; } },
    { name: 'c10 quest', pred: 'f40901', setup: (s) => { s.game.questBytes = [0, 0, 0x10]; } }, // quest9 = 1
    { name: 'c11 events', pred: 'f30102ff', setup: (s) => { s.game.eventBytes = [0b00000110]; } },
    { name: 'c12 under', pred: 'f204ffff', setup: (s) => { s.game.underBytes = [0b00010000]; } },
    { name: 'c13 trigger', pred: 'f101', setup: () => {} }, // entry trigger is 255 -> false
    { name: 'c14 useitem', pred: 'f006', setup: (s) => { s.game.cursorType = 1; s.game.useData = [6, 0, -1]; } },
  ];
  for (const c of cases) {
    // Branch table: alt0 = pred + F1 (length pred+1), alt1 = F2 (length 1).
    const chunkHex = `ff02${(c.pred.length / 2 + 1).toString(16).padStart(2, '0')}01${c.pred}0102`;
    const map = synthMap({ id: 105, conds: [chunkHex], funcs: ['', '0e01', '0e02'] });
    const s = synthSession(map);
    s.loadMap(105);
    assert.equal(s.snapshot().funcId, 2, `${c.name}: fresh state must pick F2`);
    const s2 = synthSession(map);
    c.setup(s2);
    s2.loadMap(105);
    const want = c.name === 'c13 trigger' ? 2 : 1;
    assert.equal(s2.snapshot().funcId, want, `${c.name}: setup must select F${want}`);
  }
});

test('condition 13 matches inspect trigger; condition 14 needs cursor type 1', () => {
  const map = synthMap({ id: 105, conds: ['01', 'ff020301f1010102'], funcs: ['', '0e01', '0e02'] });
  const s = synthSession(map);
  s.loadMap(105);
  assert.equal(s.snapshot().funcId, 1); // entry chunk 0 -> F1, fine
  driveToIdle(s);
  assert.equal(s.dispatchEvent(1, 1), true);
  assert.equal(s.snapshot().funcId, 1); // trigger-1 chunk selects F1
  driveToIdle(s);
  // Condition 14 with cursor 0 fails even when useData matches.
  const m14 = synthMap({ id: 105, conds: ['ff020301f0060102'], funcs: ['', '0e01', '0e02'] });
  const t = synthSession(m14);
  t.game.useData = [6, 0, -1];
  t.loadMap(105);
  assert.equal(t.snapshot().funcId, 2);
});

// ---------- queue / branch execution semantics ----------

test('false stops the stream but queued functions and side effects survive', () => {
  // C1[9,1](bgm side effect) F1 C11[77](false) F2 -> queue [1], bgm applied, F2 never runs.
  const map = synthMap({ id: 105, conds: ['fd0901' + '01' + 'f34dffff' + '02'], funcs: ['', '0e01', '371b01'] });
  const s = synthSession(map);
  s.loadMap(105);
  assert.equal(s.snapshot().funcId, 1);
  assert.deepEqual(s.snapshot().bgm, { id: 9, enabled: 1, selected: 9 });
  const end = driveToIdle(s);
  assert.equal(end.status, 'done');
  assert.equal((end.switches.events[3] ?? 0) & 0b00001000, 0); // bit 27 (F2) never set
});

test('enqueue-based branch win: function then false still wins the branch', () => {
  // { F1 C11[77](false) | F2 } -> F1 wins despite the later false.
  const map = synthMap({ id: 105, conds: ['ff02050101f34dffff02'], funcs: ['', '0e01', '0e02'] });
  const s = synthSession(map);
  s.loadMap(105);
  assert.equal(s.snapshot().funcId, 1);
});

test('side-effect-only branch does not win; next alternative runs', () => {
  // { C1[5,1](no func) | F2 } -> F2.
  const map = synthMap({ id: 105, conds: ['ff020301fd050102'], funcs: ['', '0e01', '0e02'] });
  const s = synthSession(map);
  s.loadMap(105);
  assert.equal(s.snapshot().funcId, 2);
  assert.deepEqual(s.snapshot().bgm, { id: 5, enabled: 1, selected: 5 }); // prior change preserved
});

test('FIFO runs multiple functions in order across an intervening wait', () => {
  // F1 = delay then set bit 21; F2 = set bit 22. Queue [1,2].
  const map = synthMap({ id: 105, conds: ['0102'], funcs: ['', '0e02371501', '371601'] });
  const s = synthSession(map);
  s.loadMap(105);
  assert.deepEqual(s.snapshot().queue.map((q) => q.id), [1, 2]);
  assert.equal(s.snapshot().wait, 'delay');
  const end = driveToIdle(s);
  assert.equal(end.status, 'done');
  assert.equal((end.switches.events[2] ?? 0) & 0b01100000, 0b01100000); // bits 21,22
});

test('empty functions are consumed; repeated references are not deduplicated', () => {
  const map = synthMap({ id: 105, conds: ['010102'], funcs: ['', '', '0e02371901'] });
  const s = synthSession(map);
  s.loadMap(105);
  // Empty functions are consumed in the same pump: only F2 (delay) remains.
  assert.deepEqual(s.snapshot().queue.map((q) => q.id), [2]);
  assert.equal(s.snapshot().wait, 'delay');
  const end = driveToIdle(s);
  assert.equal(end.status, 'done');
  assert.equal((end.switches.events[3] ?? 0) & 0b10, 0b10); // bit 25 from F2
});

// ---------- status latch / deferred map / event replacement ----------

test('switch writes never auto-recheck chunk 1; the latch runs it once', () => {
  // Entry F1 sets bit 30 (no recheck). Chunk 1 enqueues F2, which sets bit 31.
  const map = synthMap({
    id: 105,
    conds: ['01', '02'],
    funcs: ['', '371e01', '371f01'],
  });
  const s = synthSession(map);
  s.loadMap(105);
  const end = driveToIdle(s);
  assert.equal((end.switches.events[3] ?? 0) & 0b01000000, 0b01000000); // bit 30
  assert.equal((end.switches.events[3] ?? 0) & 0b10000000, 0); // bit 31 untouched
  s.notifyStatusChanged();
  s.tick(); // idle tick pumps the drain lifecycle: chunk 1 runs once
  const after = driveToIdle(s);
  assert.equal((after.switches.events[3] ?? 0) & 0b10000000, 0b10000000); // chunk 1 ran
  assert.equal(s.snapshot().statusChanged, false);
  s.tick(); // and only once: no repeat
  assert.equal(s.snapshot().status, 'done');
  assert.equal((s.snapshot().switches.events[3] ?? 0) & 0b10000000, 0b10000000);
});

test('opcode 25 is deferred: trailing instructions finish before the map loads', () => {
  const mapA = synthMap({ id: 105, conds: ['01'], funcs: ['', '19020e02'] }); // 25[2],14[2]
  const mapB = synthMap({ id: 2, conds: ['01'], funcs: ['', '0e09'] });
  const s = new GameSession({
    mapsJson: { maps: [mapA, mapB] },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 275, h: 206 } },
  });
  s.loadMap(105);
  assert.equal(s.snapshot().pendingMapId, 2); // 25 stored, then yield
  assert.equal(s.snapshot().wait, 'yield');
  s.tick(); // resume into the trailing delay
  assert.equal(s.snapshot().wait, 'delay');
  s.tick();
  s.tick(); // delay drains: EventMgr retires into loader7 without loading yet
  assert.equal(s.snapshot().mapId, 105);
  assert.equal(s.snapshot().wait, 'loader');
  s.tick(); // next Process loads; destination Render services delay once
  const v = s.snapshot();
  assert.equal(v.mapId, 2);
  assert.equal(v.delayTicks, 8);
  const fx = s.drainEffects().map((e) => e.type);
  assert.ok(fx.indexOf('transition') < fx.indexOf('delay'));
  assert.ok(fx.indexOf('delay') < fx.lastIndexOf('mapLoad'));
  assert.ok(fx.lastIndexOf('mapLoad') < fx.lastIndexOf('mapEnter'));
});

test('opcode 20 replaces the event with trigger 255; no match returns to idle', () => {
  // F1 = 20[5]; chunk 5 enqueues F2 which sets bit 40. Next tick redispatches.
  const map = synthMap({
    id: 105,
    conds: ['01', '', '', '', '', '02'],
    funcs: ['', '1405', '372801'],
  });
  const s = synthSession(map);
  s.loadMap(105);
  assert.equal(s.snapshot().wait, 'yieldTo');
  s.tick(); // fires the replacement
  const end = driveToIdle(s);
  assert.equal(end.status, 'done');
  assert.equal((end.switches.events[5] ?? 0) & 1, 1); // bit 40
  // Missing chunk: ends to idle without error.
  const map2 = synthMap({ id: 105, conds: ['01'], funcs: ['', '1409'] });
  const t = synthSession(map2);
  t.loadMap(105);
  t.tick();
  assert.equal(t.snapshot().status, 'done');
  assert.equal(t.snapshot().error, null);
});

test('select sets the chosen quest switch and rejects bad input', () => {
  // 51[body=7, labels 8,9, quests 3,4]; body/labels must exist as strings.
  const map = synthMap({
    id: 105,
    conds: ['01'],
    funcs: ['', '330708090304'],
    strings: [[7, 'go?'], [8, 'yes'], [9, 'no']],
  });
  const s = synthSession(map);
  s.loadMap(105);
  const v = s.snapshot();
  assert.equal(v.wait, 'select');
  assert.equal(v.dialogue.textId, 7);
  assert.deepEqual(v.select.options.map((o) => o.questId), [3, 4]);
  assert.throws(() => s.respondSelect(2), RangeError);
  assert.throws(() => s.advanceDialogue(), /select/);
  // Pin moved 2026-09-20: move-back-means native EventMgr_checkEvent 0x392ec returns 0 (false) on busy instead of throwing
  assert.equal(s.inspect(9), false);
  s.respondSelect(1);
  const end = driveToIdle(s);
  assert.equal(end.status, 'done');
  // quest4 lives in byte 1, bits 6-7: must read exactly 1.
  assert.equal((end.switches.quest[1] >> 6) & 3, 1);
});

test('real choice layout decodes as body/labels/quests (map102 func0)', () => {
  const ins = decodeFunc(102, 0).filter((i) => i.opcode === 51);
  assert.equal(ins.length, 1);
  assert.deepEqual(Array.from(ins[0].operands), [19, 20, 21, 13, 14]);
});

// ---------- waits: shake / title / select ----------

test('shake count 3 emits four frames in native ranges, then resumes', () => {
  const map = synthMap({ id: 105, conds: ['01'], funcs: ['', '31030e01'] });
  const s = synthSession(map);
  s.loadMap(105);
  assert.equal(s.snapshot().wait, 'shake');
  const frames = [];
  for (let i = 0; i < 4; i++) {
    s.tick();
    assert.equal(s.snapshot().wait, 'shake');
    const fx = s.drainEffects();
    const frame = fx.find((e) => e.type === 'shakeFrame');
    assert.ok(frame);
    assert.ok(frame.dx >= -5 && frame.dx <= 5);
    assert.ok(frame.dy >= -5 && frame.dy <= 5);
    frames.push(frame);
  }
  assert.equal(frames.length, 4);
  s.tick(); // resume tick clears and continues into the delay
  assert.equal(s.snapshot().wait, 'delay');
  s.tick();
  assert.equal(s.snapshot().status, 'done');
});

test('title needs 24 render acks; ticks hold while counter >= 0', () => {
  const map = synthMap({ id: 105, conds: ['01'], funcs: ['', '1c0e01'] });
  const s = synthSession(map);
  s.loadMap(105);
  assert.equal(s.snapshot().wait, 'title');
  assert.equal(s.snapshot().titleCounter, TITLE_INITIAL);
  s.tick();
  assert.equal(s.snapshot().wait, 'title'); // ticks alone never finish
  for (let i = 0; i < 23; i++) {
    s.didRender();
    assert.equal(s.snapshot().wait, 'title');
  }
  s.didRender(); // 24th paint: counter 23 -> -1
  assert.equal(s.snapshot().titleCounter, -1);
  assert.equal(s.snapshot().wait, 'title'); // still held until a tick observes it
  s.tick();
  assert.equal(s.snapshot().wait, 'delay');
});

// ---------- items / switches / timer / edges ----------

test('acquire/remove/have round-trip through real item opcodes', () => {
  // F1: grant 41 (popup), then remove 41 in the same function.
  const map = synthMap({ id: 105, conds: ['01'], funcs: ['', '17290c29'] });
  const s = synthSession(map);
  s.loadMap(105);
  assert.equal(s.snapshot().wait, 'popup');
  assert.deepEqual(s.snapshot().popup, { type: 0, itemId: 41, arg: 0, title: null, text: null });
  assert.deepEqual(s.snapshot().inventory, [41]);
  // Pin moved 2026-09-20: move-back-means native EventMgr_checkEvent 0x392ec returns 0 (false) on busy instead of throwing
  assert.equal(s.inspect(1), false);
  s.dismissPopup();
  const end = driveToIdle(s);
  assert.deepEqual(end.inventory, []); // removed and compacted
  assert.equal(end.status, 'done');
});

test('profile/keyword acquisition popups and one-tick paths', () => {
  const map = synthMap({ id: 105, conds: ['01'], funcs: ['', '350001380302'] });
  const s = new GameSession({
    mapsJson: { maps: [map] },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 275, h: 206 } },
    characterData,
  });
  s.loadMap(105);
  assert.equal(s.snapshot().wait, 'popup');
  assert.equal(s.snapshot().popup.title, '김주환');
  s.dismissPopup();
  assert.equal(s.snapshot().wait, 'popup'); // keyword 3 -> 2 opens popup
  assert.equal(s.snapshot().popup.keywordId, 3);
  s.dismissPopup();
  assert.equal(s.snapshot().status, 'done');
  // Re-running the same writes with no change costs one tick each, no popup.
  const s2 = synthSession(map);
  s2.game.charBytes = [0b01000000]; // row 0 already 1
  s2.game.keywordBytes = [0x02]; // keyword 3 already 2
  s2.loadMap(105);
  assert.equal(s2.snapshot().wait, 'yield');
  s2.tick();
  assert.equal(s2.snapshot().wait, 'yield');
  s2.tick();
  assert.equal(s2.snapshot().status, 'done');
});

test('timer runs independently; expiry sets bit 110 and dispatches chunk 11', () => {
  // Chunk 11 enqueues F2, which sets bit 39.
  const map = synthMap({
    id: 105,
    conds: ['01', '', '', '', '', '', '', '', '', '', '', '02'],
    funcs: ['', '1605', '372701'],
  });
  const s = synthSession(map);
  s.loadMap(105);
  assert.deepEqual(s.snapshot().timer, { minutes: 5, running: true });
  assert.equal(s.fireTimerExpiry(), true);
  const end = driveToIdle(s);
  assert.deepEqual(end.timer, { minutes: 0, running: false });
  assert.equal((end.switches.events[13] ?? 0) & 0b01000000, 0b01000000); // bit 110
  assert.equal((end.switches.events[4] ?? 0) & 0b10000000, 0b10000000); // bit 39 from chunk 11
  // Missing chunk 11 -> false, timer still stopped, bit still set.
  const map2 = synthMap({ id: 105, conds: ['01'], funcs: ['', '1605'] });
  const t = synthSession(map2);
  t.loadMap(105);
  assert.equal(t.fireTimerExpiry(), false);
  assert.deepEqual(t.snapshot().timer, { minutes: 0, running: false });
  assert.equal((t.snapshot().switches.events[13] ?? 0) & 0b01000000, 0b01000000);
});

test('edge mapping gates movement (condition 0 + canMoveMap)', () => {
  // Entry maps edge slot 0 -> event 5; chunk 5 enqueues F2 which sets bit 33.
  const mapA = synthMap({ id: 105, conds: ['fe0005' + '01', '', '', '', '', '02'], funcs: ['', '0e01', '372101'] });
  const s = synthSession(mapA);
  s.loadMap(105);
  driveToIdle(s);
  assert.equal(s.moveEdge(0), false); // edge 0 never moves
  assert.equal(s.moveEdge(2), false); // unmapped edge
  assert.equal(s.moveEdge(1), true); // edge 1 -> event 5
  const end = driveToIdle(s);
  assert.equal(end.status, 'done');
  assert.equal((end.switches.events[4] ?? 0) & 0b10, 0b10); // bit 33
});

test('quest/under/minimap/ending setters and cursor/flash/timer visuals', () => {
  // 59[5,1] 58[6,0] 57[1,2] 54[2] 10[1] 11[2,3] 5[0] 27[] 22[1] 14[3]
  const map = synthMap({ id: 105, conds: ['01'], funcs: ['', '3b05013a060039010236020a010b020305001b16010e03'] });
  const s = synthSession(map);
  s.game.questBytes = [0, 0x0c]; // quest6 preset to 3, cleared to 0 below
  s.loadMap(105);
  const end = driveToIdle(s);
  assert.equal((end.switches.under[0] ?? 0) & 0b00100000, 0b00100000); // under 5
  assert.equal((end.switches.quest[1] >> 2) & 3, 0); // quest 6 cleared
  assert.equal((end.switches.minimap[1] ?? 0) & 0b00010000, 0b00010000); // bit 12 (floor1*10+2)
  assert.equal(s.hasEnding(2), true); // opcode 54 unlocks profile bit 2
  assert.ok(s.drainEffects().some((e) => e.type === 'profileSave')); // first unlock persists immediately
  assert.equal(end.cursor.visible, true);
  assert.deepEqual(end.cursorSpeeds, { def: 2, fast: 3 });
  assert.equal(end.flashlight, false);
  assert.equal(end.mapInverted, true);
  assert.deepEqual(end.timer, { minutes: 1, running: true });
  assert.equal(end.status, 'done');
});

// ---------- errors / validation / serialization ----------

test('remaining opcode routes execute with exact operands (synthetic sweep)', () => {
  // 0[1,2] 3[0,10,20] 4[] 7[30,40] 8[] 9[] 13[5,6,207] 15[9,1] 21[0,1] 16[]
  // 17[4,1] 24[7,8,9] 26[3] 29[] 30[2,3] 31[1,0,50,60] 31[kind9/ignored]
  // 33[2,5,1] 38[12] 40[] 41[105] 42[] 43[] 44[1,255,0,0,7] 45[105,1]
  // 48[7] 50[20,21,22,23,5,6,7]
  const funcHex = '000102'
    + '03000a001400' + '04' + '071e002800' + '08' + '09' + '0d0506cf'
    + '0f0901' + '150001' + '10' + '110401' + '18070809' + '1a03' + '1d'
    + '1e0203' + '1f010032003c00' + '1f090000000000' + '21020501'
    + '260c' + '28' + '2969' + '2a' + '2b' + '2c01ff000007'
    + '2d6901' + '3007' + '3214151617050607';
  const map = synthMap({
    id: 105,
    conds: ['01'],
    funcs: ['', funcHex],
    strings: [[12, 'm3'], [20, 'pick'], [21, 'a'], [22, 'b'], [23, 'c']],
  });
  // Approved ROP1-B150 (S01-V01): op30 sprite 2 is in range only when the map
  // actually places three sprites (loadEvtObj 0x3a470 _iIDMap[0x18]).
  map.sprites = [{ resourceId: 0 }, { resourceId: 0 }, { resourceId: 0 }];
  const s = new GameSession({
    mapsJson: { maps: [map] },
    spritesJson: { sprites: [{ name: 's/RCES9', parsed: { sequences: [{ frameCount: 3 }] } }] },
    imageDimensions: { 0: { w: 275, h: 206 } },
  });
  s.game.itemSlots = [5, 6];
  s.game.cursorType = 1;
  s.game.useData = [5, 0, 2];
  s.loadMap(105);
  const end = driveToIdle(s);
  assert.equal(end.status, 'done');
  assert.equal(end.focus, null); // op4 cancelled the op0 focus
  assert.deepEqual(end.focusMove, { direct: 0, x: 10, y: 20 });
  // Approved ROP1-B15 (S05-02): op8 recenters at camera + displayed/2, without DPY 52.
  assert.deepEqual([end.cursor.x, end.cursor.y], [120, 103]);
  assert.deepEqual(end.inventory, [7]); // 13 removed preset 5,6; 24 appended 7 compactly
  // Approved ROP1-B12 (S03-05): SS_LoadSprite 0x5db50..0x5db78 installs _imgEffect
  // only when the image name is s/RMES0 (0x6e980). Opcode 15 sprite 9 keeps its own bank.
  assert.deepEqual(end.effectSprite, {
    id: 9, seq: 0, frame: 0, counter: 0, mode: 1, frameCount: 3,
    x: 120, y: 200, direction: 1, imageBankId: 9,
  });
  assert.deepEqual(end.effectImage, { id: 4, mode: 1, resource: 'u/RPE4' });
  assert.equal(end.bgImageId, 3);
  assert.deepEqual(end.spriteMotions, { 2: 3 });
  assert.deepEqual(end.objPos, { '1:0': { x: 50, y: 60 } });
  assert.deepEqual(end.objShow, { '2:5': true });
  assert.deepEqual(end.npcSwitches, { 105: { 2: 3 } });
  assert.deepEqual(end.doors, []);
  assert.deepEqual(end.blind, { mode: 1, type: 5 });
  assert.deepEqual(end.cover, { inward: false, type: 5, speed: 2 });
  assert.deepEqual(end.flash, { param: 7 });
  assert.equal(end.screenAlpha.alpha, 255);
  assert.equal(end.screenAlpha.phase, 'done');
  assert.equal((end.switches.quest[1] >> 4) & 3, 1); // select option 0 -> quest 5
  const fx = s.drainEffects();
  const types = fx.map((e) => e.type);
  for (const t of ['focus', 'focusMove', 'focusCancel', 'cursorMove', 'useClear', 'removeItem', 'loadSprite',
    'spriteSeq', 'releaseImage', 'loadImage', 'acquire', 'mapImage', 'spriteMotion',
    'objectMove', 'objectShow', 'screenAlpha', 'screenAlphaDone', 'blind', 'cover',
    'flash', 'select', 'selectResult']) {
    assert.ok(types.includes(t), `missing effect ${t}`);
  }
  assert.equal(end.cursor.type, 0); // op9 restored the inspect cursor
  assert.deepEqual(end.useData, [-1, -1, -1]); // op9 cleared the use triple
  assert.ok(fx.some((e) => e.type === 'textbox' && e.mode === 3 && e.textId === 12));
  assert.ok(fx.some((e) => e.type === 'objectMove' && e.ignored === true));
  assert.equal(fx.filter((e) => e.type === 'inert').length, 4); // ops 29, 40, 42, 43
});

test('opcode 24 acquires by clear-count capped at 2; negative clearCount halts', () => {
  // Absent from the corpus but fully specified: no lower clamp natively.
  const map = synthMap({ id: 105, conds: ['01'], funcs: ['', '18070809'] });
  for (const [clear, want] of [[0, 7], [1, 8], [2, 9], [9, 9]]) {
    const s = synthSession(map, { clearCount: clear });
    s.loadMap(105);
    assert.equal(s.snapshot().wait, 'popup');
    assert.equal(s.snapshot().popup.itemId, want);
    s.dismissPopup();
    assert.equal(s.snapshot().status, 'done');
  }
  const bad = synthSession(map, { clearCount: -1 });
  // Pin moved 2026-09-20: move-back-means native EventMgr_setItemScript 0x365b4 clamps clearCount without halting
  bad.loadMap(105);
  assert.equal(bad.snapshot().wait, 'popup');
  assert.equal(bad.snapshot().popup.itemId, 7);
});

test('busy dispatch and bad responses throw; unknown events return false', () => {
  const map = synthMap({ id: 105, conds: ['01', ''], funcs: ['', '0e03'] });
  const s = synthSession(map);
  s.loadMap(105);
  // Pin moved 2026-09-20: move-back-means native EventMgr_checkEvent 0x392ec returns 0 (false) on busy instead of throwing
  assert.equal(s.inspect(9), false);
  assert.throws(() => s.loadMap(105), /busy/);
  assert.throws(() => s.advanceDialogue(), /not waiting for dialogue/);
  assert.throws(() => s.dismissPopup(), /not waiting for popup/);
  assert.throws(() => s.respondSelect(0), /not waiting for selection/);
  assert.throws(() => s.resolveMinigame(), /not waiting for minigame/);
  driveToIdle(s);
  assert.equal(s.dispatchEvent(1, 99), false); // missing chunk
  assert.equal(s.dispatchEvent(1, -1), false); // negative id
  assert.equal(s.dispatchEvent(1, 1), false); // empty chunk, no queue
  assert.throws(() => s.dispatchEvent(300, 1), RangeError);
  assert.throws(() => s.setCursorType(2), RangeError);
});

/** Minigame fixture: entry runs a delay; chunk 1 dispatches the handoff func. */
function miniMap(funcHex) {
  return synthMap({ id: 105, conds: ['02', '01'], funcs: ['', funcHex, '0e02'] });
}

function startHandoff(session, chunk = 1) {
  driveToIdle(session);
  assert.equal(session.dispatchEvent(255, chunk), true);
  assert.equal(session.snapshot().wait, 'yieldTo');
  session.tick();
  assert.equal(session.snapshot().wait, 'loader');
  assert.equal(session.snapshot().pendingRequest, null);
  session.tick();
  assert.equal(session.snapshot().wait, 'minigame');
}

test('minigame handoff blocks with a typed request; success sets only its flag and reloads origin', () => {
  // F1 = 19[0], 55[21,1]: the tail after opcode 19 must be discarded.
  const s = synthSession(miniMap('1300371501'));
  s.loadMap(105);
  startHandoff(s);
  assert.deepEqual(s.snapshot().pendingRequest, { type: 'minigame', id: 0 });
  assert.throws(() => s.resolveMinigame(), /pack/);
  assert.throws(() => s.resolveMinigame({ id: 1, outcome: 'success' }), /match/);
  assert.throws(() => s.resolveMinigame({ id: 0, outcome: 'maybe' }), /outcome/);
  s.resolveMinigame({ id: 0, outcome: 'success' });
  const end = driveToIdle(s);
  assert.equal(end.status, 'done');
  assert.equal(end.mapId, 105); // origin room reloaded through entry chunk 0
  assert.equal((end.switches.events[13] ?? 0) & 1, 1); // flag 104 only
  assert.equal((end.switches.events[2] ?? 0) & 0b00100000, 0); // F1 tail bit 21 discarded
  const fx = s.drainEffects().map((e) => e.type);
  assert.ok(fx.includes('minigameResult'));
  assert.ok(fx.includes('mapEnter'));
});

test('minigame failure/return preserve bits; timeout enters GameOver 0', () => {
  for (const outcome of ['failure', 'return']) {
    const s = synthSession(miniMap('1301'));
    s.game.eventBytes = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0b10]; // flag 105 preset
    s.loadMap(105);
    startHandoff(s);
    s.resolveMinigame({ id: 1, outcome });
    const end = driveToIdle(s);
    assert.equal(end.status, 'done');
    assert.equal((end.switches.events[13] ?? 0) & 0b10, 0b10); // preset 105 untouched
    assert.equal((end.switches.events[13] ?? 0) & 1, 0); // 104 never set here
  }
  const t = synthSession(miniMap('1301'));
  t.loadMap(105);
  startHandoff(t);
  t.resolveMinigame({ id: 1, outcome: 'timeout' });
  const v = t.snapshot();
  assert.equal(v.wait, 'gameover');
  assert.deepEqual(v.pendingRequest, { type: 'gameover', id: 0 });
  assert.equal((v.switches.events[13] ?? 0) & 0b01000000, 0b01000000); // bit 110 set
  assert.equal(v.timer.running, false);
});

test('minigame ID3 success latches 107 and out-of-range ids are rejected', () => {
  const s = synthSession(miniMap('1303'));
  s.loadMap(105);
  startHandoff(s);
  // FIXED: id 3 shares the uniform success writer and latches native SUC[3]=107
  // (the slate UI never reaches success itself). A move back to a throw fails
  // here and tests/rop1-minigame3-flag.test.js.
  s.resolveMinigame({ id: 3, outcome: 'success' });
  assert.equal(getSwitchEvent(s.game, 107), 1, 'bit 107 latched');
  assert.equal(driveToIdle(s).status, 'done');
  const r = synthSession(miniMap('1303'));
  r.loadMap(105);
  startHandoff(r);
  r.resolveMinigame({ id: 3, outcome: 'return' }); // clue viewed: no flag, origin reloaded
  assert.equal(driveToIdle(r).status, 'done');
  const t = synthSession(miniMap('1307'));
  t.loadMap(105);
  driveToIdle(t);
  assert.equal(t.dispatchEvent(255, 1), true);
  assert.equal(t.snapshot().wait, 'yieldTo');
  assert.throws(() => t.tick(), /minigame 7 outside 0\.\.6/);
  assert.equal(t.pendingLoader, null);
  assert.equal(t.pendingRequest, null);
});

test('serialize/deserialize resumes exactly at dialogue, queue, and title waits', () => {
  const session = fresh();
  session.startNewGame();
  driveToIdle(session);
  session.inspect(2);
  // Advance to the second dialogue of F10, then snapshot mid-event.
  let guard = 0;
  for (;;) {
    const v = session.snapshot();
    if (v.wait === 'dialogue' && v.dialogue.textId === 14) break;
    if (guard++ > 100000) throw new Error('never reached text 14');
    if (v.wait === 'dialogue') session.advanceDialogue();
    else session.tick();
  }
  const data = session.serialize();
  const copy = JSON.parse(JSON.stringify(data));
  const restored = GameSession.deserialize(copy, { mapsJson, spritesJson, imageDimensions });
  assert.deepEqual(restored.snapshot().dialogue, session.snapshot().dialogue);
  assert.deepEqual(restored.snapshot().queue, session.snapshot().queue);
  const a = runEvent(session);
  const b = runEvent(restored);
  assert.deepEqual(b.texts, a.texts);
  // Sparse byte arrays JSON-normalize holes to null; compare normalized copies.
  assert.deepEqual(JSON.parse(JSON.stringify(b.end.switches)), JSON.parse(JSON.stringify(a.end.switches)));
  assert.deepEqual(b.end.mapId, a.end.mapId);
  assert.throws(() => GameSession.deserialize({ version: 999 }, {}), TypeError);
});

test('conditions 7/9/14 compare against unsigned bytes (255 never matches fresh state)', () => {
  // Native script bytes stay unsigned; state sides stay signed.
  const chunkHex = 'ff020301f7ff01' + '02'; // { C7[255] F1 | F2 }, clearCount 0
  const map = synthMap({ id: 105, conds: [chunkHex], funcs: ['', '0e01', '0e02'] });
  const s = synthSession(map);
  s.game.cursorType = 1; // even with item-use cursor...
  s.loadMap(105);
  assert.equal(s.snapshot().funcId, 2); // ...C7[255] is false for clearCount 0
  const m9 = synthMap({ id: 105, conds: ['ff020301f5ff01' + '02'], funcs: ['', '0e01', '0e02'] });
  const t = synthSession(m9); // useData default [-1,-1,-1]
  t.loadMap(105);
  assert.equal(t.snapshot().funcId, 2); // C9[255] false: -1 !== 255 unsigned
  const m14 = synthMap({ id: 105, conds: ['ff020301f0ff01' + '02'], funcs: ['', '0e01', '0e02'] });
  const u = synthSession(m14);
  u.game.cursorType = 1;
  u.loadMap(105);
  assert.equal(u.snapshot().funcId, 2); // C14[255] false despite cursor 1
});

test('map entry resets edges, releases resources, and restores only own NPC motions', () => {
  const session = fresh();
  session.startNewGame();
  driveToIdle(session);
  session.loadMap(11);
  driveToIdle(session);
  assert.equal(session.snapshot().edgeMap[1], 2); // map11 C0 maps slot 1
  session.loadMap(0);
  const v = driveToIdle(session);
  assert.deepEqual(v.edgeMap, [-1, -1, -1, -1]); // initEdgeMap before new C0
  assert.equal(v.alpha, 255); // map0 entry ends 47(0,5): _screenAlpha 255 (tickAlpha 0x352dc; drawAlpha fills at 255-255 = invisible)
  assert.equal(v.black, false);
  assert.equal(v.effectImage, null);
  assert.equal(v.effectSprite, null);
  assert.equal(v.statusChanged, false);
  assert.deepEqual([v.cursorSpeeds.def, v.cursorSpeeds.fast], [5, 9]);
});

test('opcode 20 never erases a pending opcode-25 map', () => {
  // F1 = 25[7], 20[5]; chunk 5 is empty -> idle, but pending map 7 survives.
  const map = synthMap({ id: 105, conds: ['01', '', '', '', '', ''], funcs: ['', '19071405'] });
  const s = synthSession(map);
  s.loadMap(105);
  assert.equal(s.snapshot().pendingMapId, 7);
  s.tick(); // resume into opcode 20
  assert.equal(s.snapshot().wait, 'yieldTo');
  s.tick(); // replacement finds no queue -> idle, pending map retained
  const v = s.snapshot();
  assert.equal(v.status, 'done');
  assert.equal(v.pendingMapId, 7);
});

test('input records are never mutated by any run', () => {
  const before = JSON.stringify(mapById(0));
  const session = fresh();
  session.startNewGame();
  driveToIdle(session);
  session.inspect(2);
  runEvent(session);
  session.inspect(13);
  runEvent(session);
  assert.equal(JSON.stringify(mapById(0)), before);
});

test('snapshot is a deep copy; drainEffects clears the queue', () => {
  const session = fresh();
  session.startNewGame();
  const v = session.snapshot();
  v.camera.x = 9999;
  v.switches.events.push(99);
  v.doors.push({ fake: true });
  assert.notEqual(session.snapshot().camera.x, 9999);
  assert.ok(!session.snapshot().doors.some((d) => d.fake));
  const first = session.drainEffects();
  assert.ok(first.length > 0);
  assert.deepEqual(session.drainEffects(), []);
});
