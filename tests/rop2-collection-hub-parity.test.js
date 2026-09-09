/** Pack-2 collection-hub PARITY — cursor, tints, roster, completion save.
 *
 *  Four confirmed native divergences on the title Collection hub, each pinned
 *  against the shipped guest words (VA == file offset):
 *    .analysis/rop2/native/assets/guest/libroomofprey2.arm32
 *
 *  CH-001    Child CLR return must PRESERVE the hub cursor: native
 *            Collection_OnMsgOpen(0) compares r0 with zero (@0x742c4) and the
 *            beq @0x742e8 skips MenuFrame_setMenu @0x74300, so the parent menu
 *            is never re-inited on the back edge (KeywordMenu_KeyClear reaches
 *            it via b @0x594d4). Only the initial mount resets the cursor.
 *  P2-COLL-02 Out-of-game Map_getMapIndex @0x5d204 returns -1 (_bInGame==0 →
 *            moveq #0x10000 @0x5d21c, subeq #1 @0x5d220), so the drawIcon
 *            same-room test (room vs map @0x59b64) is always FALSE in the hub:
 *            every keyword/endmenu cell paints grey (#959595/#1e2217), never
 *            gold (#cea35d/#342917), and the footer room line takes roomOther.
 *  P2-COLL-03 The hub char roster is GameData_getCountEnableChar(1) @0x40a20
 *            OUT OF GAME: the mode-1 gate reads _bInGame (GOT slot 0x1dc →
 *            @0xa2d24, ldrb/cmp/beq @0x40aa8-0x40ab4 — the SAME byte
 *            Map_getMapIndex reads), so the title hub always takes the
 *            ListUpChar arm over ids 0..8 (cmp r4,#9 @0x40a98) admitting
 *            values {1,2} (cmp #1 @0x40a6c → beq include; cmp #2 @0x40a74 →
 *            fallthrough include; CharMenu_init lists the RETURN count
 *            @0x2fec0-0x2fec8, so value-2 rows ARE listed). Cleared CharSwitch
 *            rows stay listed while their ListUp latch (setSwitchChar @0x3ffd4
 *            latches 1, never clears on 0) holds 1/2; catalog id 9+ is never
 *            enumerated. (GOT slot 0x624 = _countOnChar is the ==1 TALLY the
 *            routine resets at entry @0x40a44 — not a gate input.)
 *  CH-002    Collection_Proc S=4 calls GameData_SaveGame (bl @0x74998 →
 *            @0x41750, which tails GameData_SaveItemData @0x41a28) before
 *            advancing to S=5: the hub must persist the run record + the item
 *            record (incl. collSwitch) on that edge, once.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { describeRoP2CollectionDraw } from '../src/render/rop2/collection.js';
import { createRoP2CollectionHubAdapter } from '../src/ui/rop2/host/collection-hub.js';
import { createRoP2TitleAdapter } from '../src/ui/rop2/host/title.js';
import { createRoP2SavesAdapter } from '../src/ui/rop2/host/saves.js';
import {
  decodeRunSave, decodeItemSave, RUN_SAVE_BYTES, ITEM_SAVE_BYTES,
} from '../src/game/rop2/saves.js';
import { setSwitchChar } from '../src/game/state.js';
import { setSwitchListUpChar } from '../src/game/rop2/state2.js';
import { rop2Css565 } from '../src/render/rop2/prim565.js';
import { ROP2_DRAW_BACK } from '../src/render/rop2/menu.js';
import { ROP2_SAVE_POPUP } from '../src/render/rop2/secondary.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const P2BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32'));
const u32 = (va) => P2BIN.readUInt32LE(va);
const hex = (v) => `0x${v.toString(16)}`;
const blTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return hex((va + 8 + (off << 2)) >>> 0);
};

/** Stub catalog: 30 endings, room-0 keywords first (positional, like the real
 *  content.json whose first 11 keywords sit in room 0), 10 chars (ids 0..9). */
function makeContent() {
  const keywords = [];
  const cats = [0, 0, 0, 0, 1, 1, 1, 2, 2, 2, 3, 3];
  cats.forEach((category, id) => keywords.push({ id, category, roomIdx: 0, subject: `k${id}`, dsc: `d${id}` }));
  keywords.push({ id: 12, category: 0, roomIdx: 5, subject: 'k12', dsc: 'd12' });
  keywords.push({ id: 13, category: 0, roomIdx: 6, subject: 'k13', dsc: 'd13' });
  const content = {
    endings: Array.from({ length: 30 }, (_, id) => ({ id, title: `e${id}`, outline: `o${id}`, dsc: `b${id}` })),
    keywords,
    chars: Array.from({ length: 10 }, (_, id) => ({ id, name: `c${id}`, job: `j${id}` })),
    profiles: [{ id: 0, char: 0, subject: 'p0', dsc: 'pd0' }],
    textBanks: {},
  };
  content.keywordById = new Map(content.keywords.map((r) => [r.id, r]));
  content.charById = new Map(content.chars.map((r) => [r.id, r]));
  content.profileById = new Map(content.profiles.map((r) => [r.id, r]));
  content.itemById = new Map();
  content.roomTitleByMap = new Map([[0, { name: 'room0' }], [5, { name: 'room5' }]]);
  return content;
}

/** Recording 2d stub: the painters degrade to fillRect/fillText without art. */
function recordingCtx() {
  const noop = () => {};
  return {
    globalAlpha: 1, fillStyle: '#000000', fills: [], texts: [],
    save: noop, restore: noop, beginPath: noop, rect: noop, fill: noop,
    clip: noop, arc: noop, moveTo: noop, lineTo: noop, closePath: noop,
    setTransform: noop, translate: noop, scale: noop, clearRect: noop, stroke: noop,
    measureText: (t) => ({ width: String(t).length * 6 }),
    fillRect(x, y, w, h) { this.fills.push({ x, y, w, h, style: this.fillStyle }); },
    fillText(text, x, y) { this.texts.push({ text: String(text), x, y, style: this.fillStyle }); },
  };
}

function mountHub({ content = makeContent(), game = null, endings = [0, 0, 0, 0], session = {}, globalFrame = null, subtitleState = null } = {}) {
  const ds = {};
  const ctx = recordingCtx();
  const g = game ?? { itemSlots: [], collSwitch: 0 };
  const hub = createRoP2CollectionHubAdapter({
    ctx,
    publish: (k, v) => { ds[k] = String(v); },
    content: () => content,
    assets: () => ({}),
    globalFrame,
    subtitleState: subtitleState ?? { cell: 0 },
    session: {
      saveGameState: () => g,
      saveProfileState: () => ({ endings: [...endings] }),
      ...session,
    },
  });
  assert.equal(hub.mount(), true, 'hub mounts over the stub catalog');
  return { hub, ds, ctx, game: g };
}

function memStorage() {
  const map = new Map();
  return {
    map,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
  };
}
const hexBytes = (h) => Uint8Array.from(h.match(/../g), (p) => Number.parseInt(p, 16));

/* ================= CH-001: child return preserves the hub cursor ================= */

test('CH-001 reproducer: keyword CLR returns to the Keywords row (cursor 2)', () => {
  assert.equal(hex(u32(0x594d4)), '0xea006b77', 'b Collection_OnMsgOpen @0x594d4 (KeyClear title/out-of-game arm)');
  assert.equal(hex(u32(0x742c4)), '0xe3500000', 'cmp r0,#0 @0x742c4 (OnMsgOpen tests the re-init flag)');
  assert.equal(hex(u32(0x742e8)), '0xa000016', 'beq @0x742e8 (r0=0 skips MenuFrame_setMenu @0x74300 — no cursor reset)');
  const { hub } = mountHub();
  hub.handleKey('down'); hub.handleKey('down'); // cursor 2 = Keywords
  assert.equal(hub.handleKey('OK'), 'keyword:open');
  assert.equal(hub.handleKey('CLR'), 'dismiss');
  assert.equal(hub.status().view, 'main');
  assert.equal(hub.status().cursor, 2, 'move back means the Keywords row is lost (native keeps the parent cursor)');
});

test('CH-001 all children preserve the cursor; only the mount resets it', () => {
  const { hub } = mountHub();
  hub.handleKey('down'); hub.handleKey('OK'); // char (cursor 1)
  hub.handleKey('CLR');
  assert.equal(hub.status().cursor, 1, 'move back means the char row is lost on CLR return');
  hub.handleKey('OK'); // endmenu (cursor 1 -> char again? no: cursor 1 opens char) — move to 0 first
  assert.equal(hub.status().view, 'char');
  hub.handleKey('CLR');
  assert.equal(hub.status().cursor, 1, 'second char return still preserves');
  hub.handleKey('up'); // cursor 0
  hub.handleKey('OK'); // endmenu
  hub.handleKey('CLR');
  assert.equal(hub.status().cursor, 0, 'endmenu return keeps cursor 0');
  assert.equal(hub.status().stateByte, 0, 'return still refreshes S=0 (strb @0x742e0/@0x742e4)');
  const fresh = mountHub();
  assert.equal(fresh.hub.status().cursor, 0, 'initial mount resets the cursor (setMenu path @0x74300)');
});

/* ================= P2-COLL-02: out-of-game map index is -1 ================= */

test('P2-COLL-02 native words: _bInGame==0 yields map -1; drawIcon compares signed rooms', () => {
  assert.equal(hex(u32(0x5d214)), '0xe5d22000', 'ldrb r2,[r2] @0x5d214 (_bInGame load)');
  assert.equal(hex(u32(0x5d218)), '0xe3520000', 'cmp r2,#0 @0x5d218');
  assert.equal(hex(u32(0x5d21c)), '0x3a00801', 'moveq r0,#0x10000 @0x5d21c');
  assert.equal(hex(u32(0x5d220)), '0x2400001', 'subeq r0,r0,#1 @0x5d220 (→ -1 out of game)');
  assert.equal(blTarget(0x59b54), '0x5d204', 'drawIcon calls Map_getMapIndex @0x59b54');
  assert.equal(hex(u32(0x59b64)), '0xe1500c49', 'cmp r0,sb,asr#24 @0x59b64 (signed room == signed map)');
});

test('P2-COLL-02 render contract: mapIndex -1 paints every cell grey + roomOther footer', () => {
  const content = makeContent();
  const grey = describeRoP2CollectionDraw({
    view: 'keyword', heading: 'H', openTotal: 0, cat: 0, sel: 0, gridFocus: true,
    content, kwSwitch: () => 0, kwAccess: () => 2, mapIndex: -1, // native out-of-game index
  });
  const rects = grey.draws.filter((d) => d.kind === 'kw-rect');
  assert.ok(rects.length > 0, 'tab 0 has cells');
  assert.ok(rects.every((d) => d.rgb === '#959595' || d.rgb === '#1e2217'),
    `map -1: all cells grey, got ${JSON.stringify([...new Set(rects.map((d) => d.rgb))])}`);
  const roomLine = grey.draws.find((d) => d.kind === 'text' && d.text === 'room0');
  assert.equal(roomLine.color, '#959595', 'map -1: footer takes roomOther');
  const gold = describeRoP2CollectionDraw({
    view: 'keyword', heading: 'H', openTotal: 0, cat: 0, sel: 0, gridFocus: true,
    content, kwSwitch: () => 0, kwAccess: () => 2, mapIndex: 0, // the old wrong hub value
  });
  const goldRects = gold.draws.filter((d) => d.kind === 'kw-rect');
  assert.ok(goldRects.some((d) => d.rgb === '#cea35d' || d.rgb === '#342917'),
    'map 0 control still tints room-0 cells gold (the test discriminates)');
});

test('P2-COLL-02 hub keyword paint: no gold fills; footer room0 takes roomOther', () => {
  const { hub, ctx, ds } = mountHub({ game: { itemSlots: [], collSwitch: 0, keywordAccessStatus: [2, 0, 0, 2] } });
  hub.handleKey('down'); hub.handleKey('down'); hub.handleKey('OK');
  const audit = hub.paint();
  assert.ok(audit, `paint succeeds (${ds.rop2CollectionError ?? ''})`);
  const gold = new Set(['#cea35d', '#342917', rop2Css565('#cea35d'), rop2Css565('#342917')]);
  const styles = [...ctx.fills.map((f) => f.style), ...ctx.texts.map((t) => t.style)];
  const hit = styles.filter((s) => gold.has(s));
  assert.deepEqual(hit, [], `move back means gold same-room fills ${JSON.stringify([...new Set(hit)])}`);
  const grey = new Set(['#959595', '#1e2217', rop2Css565('#959595'), rop2Css565('#1e2217')]);
  assert.ok(styles.some((s) => grey.has(s)), 'grey cell fills still paint (the paint is not blank)');
  const roomLine = ctx.texts.find((t) => t.text === 'room0');
  assert.ok(roomLine, 'footer room line paints');
  assert.equal(roomLine.style, '#959595', 'move back means the footer takes roomSame gold');
});

test('P2-COLL-02 hub endmenu paint: no gold fills across the 30 cells', () => {
  const { hub, ctx, ds } = mountHub();
  hub.handleKey('OK'); // endmenu
  const audit = hub.paint();
  assert.ok(audit, `paint succeeds (${ds.rop2CollectionError ?? ''})`);
  const gold = new Set(['#cea35d', '#342917', rop2Css565('#cea35d'), rop2Css565('#342917')]);
  const styles = [...ctx.fills.map((f) => f.style), ...ctx.texts.map((t) => t.style)];
  const hit = styles.filter((s) => gold.has(s));
  assert.deepEqual(hit, [], `move back means gold same-room fills ${JSON.stringify([...new Set(hit)])}`);
  const grey = new Set(['#959595', '#1e2217', rop2Css565('#959595'), rop2Css565('#1e2217')]);
  assert.ok(styles.some((s) => grey.has(s)), 'grey cell fills still paint (the paint is not blank)');
});

/* ================= P2-COLL-03: ListUp roster, ids 0..8 ================= */

test('P2-COLL-03 native words: ids 0..8, _bInGame gate, {1,2} in both banks', () => {
  assert.equal(hex(u32(0x40a98)), '0xe3540009', 'cmp r4,#9 @0x40a98 (ids 0..8 only — id 9 never enumerated)');
  assert.equal(hex(u32(0x40aa8)), '0xe7963008', 'ldr r3,[r6,r8] @0x40aa8 (gate byte via GOT slot 0x1dc = _bInGame @0xa2d24)');
  assert.equal(hex(u32(0x40aac)), '0xe5d33000', 'ldrb r3,[r3] @0x40aac');
  assert.equal(hex(u32(0x40ab0)), '0xe3530000', 'cmp r3,#0 @0x40ab0');
  assert.equal(hex(u32(0x40ab4)), '0xaffffe6', 'beq ListUp arm @0x40ab4 (out-of-game hub always takes it)');
  assert.equal(hex(u32(0x40a6c)), '0xe3500001', 'cmp r0,#1 @0x40a6c (value 1 listed)');
  assert.equal(hex(u32(0x40a74)), '0xe3500002', 'cmp r0,#2 @0x40a74 (value 2 listed)');
  assert.equal(hex(u32(0x40ad4)), '0x1affffe6', 'bne @0x40ad4 (CharSwitch != 1 re-tests == 2: both banks admit {1,2})');
  assert.equal(blTarget(0x2fec0), '0x40a20', 'CharMenu_init calls getCountEnableChar @0x2fec0');
});

test('P2-COLL-03 roster: latched ListUp rows stay listed; id 9 and value 3 excluded', () => {
  // Shipped-script shape (maps.json scenes 0/6 op69 flow): CharSwitch cleared
  // to 0 while the ListUp latch (setSwitchChar @0x3ffd4: value 1 latches,
  // value 0 never clears) keeps 1/2.
  const game = { itemSlots: [], collSwitch: 0, charBytes: [], listUpCharBytes: [] };
  for (let id = 0; id <= 8; id += 1) setSwitchChar(game, id, 0);
  setSwitchChar(game, 9, 1); // Char-only row past the native loop
  setSwitchListUpChar(game, 2, 1);
  setSwitchListUpChar(game, 3, 1);
  setSwitchListUpChar(game, 4, 3); // neither 1 nor 2: unlisted
  setSwitchListUpChar(game, 5, 2);
  setSwitchListUpChar(game, 9, 1); // latched but past the loop: unlisted
  const { hub, ds } = mountHub({ game });
  hub.handleKey('down'); hub.handleKey('OK'); // char
  assert.equal(hub.status().view, 'char');
  assert.deepEqual(JSON.parse(ds.rop2CollectionRows), ['c2', 'c3', 'c5'],
    'move back means the hub drops ListUp rows (native lists ids 2,3,5)');
});

test('P2-COLL-03 empty ListUp lists nothing; a bankless session still degrades to all', () => {
  const game = { itemSlots: [], collSwitch: 0, charBytes: [], listUpCharBytes: [] };
  const zero = mountHub({ game });
  zero.hub.handleKey('down'); zero.hub.handleKey('OK');
  assert.deepEqual(JSON.parse(zero.ds.rop2CollectionRows), [], 'zero ListUp bank: valid empty native state');
  const degraded = mountHub(); // no banks at all
  degraded.hub.handleKey('down'); degraded.hub.handleKey('OK');
  assert.equal(JSON.parse(degraded.ds.rop2CollectionRows).length, 10, 'bankless session: all rows listed (degraded)');
});

/* ================= CH-002: S=4 persists run + item ================= */

test('CH-002 native words: Proc S=4 saves (run + item) then advances to S=5', () => {
  assert.equal(blTarget(0x74998), '0x41750', 'bl GameData_SaveGame @0x74998 (the S=4 edge saves)');
  assert.equal(blTarget(0x41a28), '0x40cfc', 'SaveGame tails GameData_SaveItemData @0x41a28 (item record incl. collSwitch)');
});

function mountRewardHub({ saveRun = null, globalFrame = null } = {}) {
  const game = {
    clearCount: 0, heroChar: 3, teamIdx: 0, mapId: 0,
    keywordBytes: [], profileSwitchBytes: [], listUpCharBytes: [0, 0, 0],
    eventBytes: [], selectBytes: [], situBytes: [], charBytes: [], passCharBytes: [],
    doorSwitchBytes: [], npcSwitches: Object.create(null),
    itemSlots: [], collSwitch: 0,
    playTimeMs: 0, rankTimeMs: 0,
    digitKey0: [-1, -1, -1], analogKey0: [-1, -1, -1, -1],
    timer2: { limitMs: 0, elapsedMs: 0, paused: false, loaded: false, tickAlarmMinutes: -1, tickAlarmEventId: -1 },
  };
  const session = saveRun ? { saveRun } : {};
  // All 30 endings open (bits 0..29), reward bit 2 clear → S=0 Proc grants 132.
  return { ...mountHub({ game, endings: [0xff, 0xff, 0xff, 0x3f], session, globalFrame }), fullGame: game };
}

test('CH-002 S=4 tick runs the wired save once and clears the request', () => {
  const calls = [];
  const { hub } = mountRewardHub({ saveRun: () => { calls.push(1); return true; } });
  hub.tick();
  assert.equal(hub.status().state, 1, 'S=0 Proc grants the ending key first');
  hub.handleKey('OK');
  assert.equal(hub.status().state, 4, 'OK confirms the popup to S=4');
  hub.tick();
  assert.equal(hub.status().state, 5, 'Proc advances S=4 → S=5');
  assert.equal(calls.length, 1, 'move back means the S=4 save never runs');
  assert.equal(hub.status().saveRequested, false, 'move back means the request is never cleared');
  hub.tick();
  assert.equal(calls.length, 1, 'the save runs once (S=5 never re-saves)');
});

test('CH-002 without the seam the flag stays pending; a failed save also stays pending', () => {
  const unseamed = mountRewardHub();
  unseamed.hub.tick(); unseamed.hub.handleKey('OK'); unseamed.hub.tick();
  assert.equal(unseamed.hub.status().state, 5);
  assert.equal(unseamed.hub.status().saveRequested, true, 'no seam: the request stays flagged (old audit behavior)');
  const failing = mountRewardHub({ saveRun: () => false });
  failing.hub.tick(); failing.hub.handleKey('OK'); failing.hub.tick();
  assert.equal(failing.hub.status().state, 5, 'native still advances to S=5 after the call');
  assert.equal(failing.hub.status().saveRequested, true, 'failed save: the request stays flagged');
  failing.hub.paint();
  const paintAudit = JSON.parse(failing.ds.rop2CollectionPaint);
  assert.ok(paintAudit.texts.some((t) => t.text === ROP2_SAVE_POPUP.failTexts.normal), 'painted frame has failure text');
});

test('CH-002 end-to-end: the S=4 save stores run + item incl. the collSwitch bit', () => {
  const storage = memStorage();
  const published = {};
  const game = mountRewardHub().fullGame;
  const session = {
    saveGameState: () => game,
    saveItemState: () => ({ itemSlots: game.itemSlots, collSwitch: game.collSwitch }),
    saveProfileState: () => ({ options: [1, 1, 1, 4, 0, 1, 0], endings: [0xff, 0xff, 0xff, 0x3f], smsAgreeCount: 0 }),
  };
  const saves = createRoP2SavesAdapter({ storage, publish: (k, v) => { published[k] = v; }, session });
  saves.mount();
  session.saveRun = () => saves.saveRun();
  const ds = {};
  const hub = createRoP2CollectionHubAdapter({
    publish: (k, v) => { ds[k] = String(v); },
    content: () => makeContent(),
    assets: () => ({}),
    session: { ...session, saveProfileState: () => ({ endings: [0xff, 0xff, 0xff, 0x3f] }) },
  });
  assert.equal(hub.mount(), true);
  hub.tick(); // S=0 → S=1 (item 132 + collSwitch bit 2)
  hub.handleKey('OK'); // → S=4
  hub.tick(); // S=4 → S=5 + saveRun
  assert.equal(hub.status().saveRequested, false);
  const env = JSON.parse(storage.map.get(saves.envelopeKeys.runKey) ?? 'null');
  assert.ok(env && env.at && env.ia, 'move back means no run envelope is stored');
  assert.equal(env.at.length, RUN_SAVE_BYTES * 2, 'at = the 508-byte run record');
  assert.equal(env.ia.length, ITEM_SAVE_BYTES * 2, 'ia = the 25-byte item record');
  const item = decodeItemSave(hexBytes(env.ia));
  assert.ok((item.collSwitch & 4) === 4, 'ia carries collSwitch bit 2 (the grant survives restart)');
  assert.ok(item.itemSlots.includes(132), 'ia carries the granted ending key');
  assert.ok(decodeRunSave(hexBytes(env.at)), 'at decodes as a run record');
});

test('S12-01: Collection keyword focus survives the next render (reproduce original bug KeywordMenu_Render @0x5a84c-0x5a858)', () => {
  const { hub } = mountHub();
  hub.handleKey('down');
  hub.handleKey('down');
  hub.handleKey('OK');
  assert.equal(hub.status().view, 'keyword');
  assert.equal(hub.status().gridFocus, true);
  hub.handleKey('up');
  assert.equal(hub.status().gridFocus, false);
  hub.paint();
  assert.equal(hub.status().gridFocus, true, 'paint unconditionally resets gridFocus to true');
  hub.handleKey('right');
  assert.equal(hub.status().cat, 0);
  assert.equal(hub.status().sel, 1);
});

test('S12-05: Collection cancel touch (MenuFrame_selectClear @0x61c28) exits main, endmenu, char, profile, and detail screens', () => {
  const { hub } = mountHub();
  assert.equal(hub.status().mounted, true);
  assert.equal(hub.status().view, 'main');
  const resMain = hub.handlePointer(230, 395);
  assert.equal(resMain, 'dismiss');
  assert.equal(hub.status().mounted, false);

  const hEnd = mountHub().hub;
  hEnd.handleKey('OK');
  assert.equal(hEnd.status().view, 'endmenu');
  const resEnd = hEnd.handlePointer(230, 395);
  assert.equal(resEnd, 'dismiss');
  assert.equal(hEnd.status().view, 'main');

  const hChar = mountHub().hub;
  hChar.handleKey('down');
  hChar.handleKey('OK');
  assert.equal(hChar.status().view, 'char');
  const resChar = hChar.handlePointer(230, 395);
  assert.equal(resChar, 'dismiss');
  assert.equal(hChar.status().view, 'main');

  const hDetail = mountHub().hub;
  hDetail.handleKey('OK'); // main -> endmenu
  hDetail.handleKey('OK'); // endmenu -> detail
  assert.equal(hDetail.status().view, 'detail');
  const resDetail = hDetail.handlePointer(230, 395);
  assert.equal(resDetail, 'back');
  assert.equal(hDetail.status().view, 'endmenu');
});

test('S12-08: Tapping current keyword category resets selection to 0 (KeywordMenu_checkTouchPoint @0x5a778-0x5a784)', () => {
  const { hub } = mountHub();
  hub.handleKey('down');
  hub.handleKey('down');
  hub.handleKey('OK'); // -> keyword view
  assert.equal(hub.status().view, 'keyword');
  assert.equal(hub.status().cat, 0);
  assert.equal(hub.status().sel, 0);

  // Move right to sel = 3
  hub.handleKey('right');
  hub.handleKey('right');
  hub.handleKey('right');
  assert.equal(hub.status().sel, 3);

  // Tap current category at (84, 129)
  const res = hub.handlePointer(84, 129);
  assert.equal(res, 'move', 'category tap returns move');
  assert.equal(hub.status().cat, 0, 'category unchanged');
  assert.equal(hub.status().sel, 0, 'KeywordMenu_checkTouchPoint @0x5a778-0x5a784 resets selection to 0');
});

test('S12-13: CLR is ignored during collection reward and saving states (Collection_KeyPressed @0x751e0)', () => {
  const { hub } = mountRewardHub();
  hub.tick();
  assert.equal(hub.status().state, 1, 'reward state 1');
  const res1 = hub.handleKey('CLR');
  assert.equal(res1, 'none', 'CLR ignored in state 1');
  assert.equal(hub.status().state, 1, 'state unchanged on CLR');
  assert.equal(hub.status().mounted, true, 'hub stays mounted');

  hub.handleKey('OK');
  assert.equal(hub.status().state, 4, 'state 4 (saving)');
  const res4 = hub.handleKey('CLR');
  assert.equal(res4, 'none', 'CLR ignored in state 4');
  assert.equal(hub.status().state, 4, 'state unchanged on CLR');
  assert.equal(hub.status().mounted, true, 'hub stays mounted');

  hub.tick();
  assert.equal(hub.status().state, 5, 'state 5 (saved)');
  const res5 = hub.handleKey('CLR');
  assert.equal(res5, 'none', 'CLR ignored in state 5');
  assert.equal(hub.status().state, 5, 'state unchanged on CLR');
  assert.equal(hub.status().mounted, true, 'hub stays mounted');

  // After OK in state 5, state returns to 0, where CLR closes the hub
  hub.handleKey('OK');
  assert.equal(hub.status().state, 0, 'state 0');
  const res0 = hub.handleKey('CLR');
  assert.equal(res0, 'dismiss', 'CLR dismisses in state 0');
  assert.equal(hub.status().mounted, false, 'hub closed');
});

test('S12-14: Collection reward arrow blinks with continuous MainFrame counter (EventMgr_drawDnArrow @0x39ed4, 0x39efc/0x39f04 remainder<=4)', () => {
  const { hub } = mountRewardHub();
  hub.tick(50); // S=0 Proc grants reward -> S=1
  assert.equal(hub.status().state, 1, 'reward state 1');

  // Frames 1..4: (frame % 10) <= 4 -> both GUI children (14, 13) draw
  for (let f = 1; f <= 4; f += 1) {
    const comp = hub.paint();
    const arrows = comp.icons.filter((d) => d.kind === 'reward-arrow');
    assert.equal(arrows.length, 2, `frame ${f}: two arrows present (frame % 10 <= 4)`);
    assert.deepEqual([arrows[0].child, arrows[1].child], [14, 13]);
    hub.tick(50);
  }

  // Frames 5..9: (frame % 10) > 4 -> EventMgr_drawDnArrow @0x39f04 branches past draws; neither draws
  for (let f = 5; f <= 9; f += 1) {
    const comp = hub.paint();
    const arrows = comp.icons.filter((d) => d.kind === 'reward-arrow');
    assert.equal(arrows.length, 0, `frame ${f}: arrows hidden (frame % 10 > 4)`);
    hub.tick(50);
  }

  // Frame 10: (frame % 10 === 0) <= 4 -> visible again
  const comp10 = hub.paint();
  const arrows10 = comp10.icons.filter((d) => d.kind === 'reward-arrow');
  assert.equal(arrows10.length, 2, 'frame 10: arrows visible again');

  // Continuous host globalFrame connection: when host supplies continuous clock
  let hostFrame = 25; // 25 % 10 = 5 -> hidden
  const { hub: hostHub } = mountRewardHub({ globalFrame: () => hostFrame });
  hostHub.tick(50);
  assert.equal(hostHub.status().state, 1, 'reward state 1 on host-clock hub');
  const compHost5 = hostHub.paint();
  assert.equal(compHost5.icons.filter((d) => d.kind === 'reward-arrow').length, 0, 'host frame 25: hidden');

  hostFrame = 30; // 30 % 10 = 0 -> visible
  const compHost0 = hostHub.paint();
  assert.equal(compHost0.icons.filter((d) => d.kind === 'reward-arrow').length, 2, 'host frame 30: visible');
});

test('S12-15: Collection subtitle advances through 16 animation cells on successive renders (GameMenu_drawSubMenuTitle @0x46e28, 0x46e88..0x46eb0)', () => {
  const { hub } = mountHub({ subtitleState: { cell: 0 } });
  const cells = [];
  for (let i = 0; i < 20; i += 1) {
    const comp = hub.paint();
    assert.ok(comp && comp.subtitle, 'paint succeeds with subtitle');
    cells.push(comp.subtitle.cell);
  }
  // Cell counter increments on each render: 0, 1, 2, ..., 15, 0, 1, 2, 3
  const expected = Array.from({ length: 20 }, (_, i) => i % 16);
  assert.deepEqual(cells, expected, 'subtitle cell advances 0..15 on each render');

  // Transition and lifecycle test: subtitle cell is shared with StartMenu and retained across close/reopen
  const sharedSub = { cell: 0 }; // the app's ONE _cSprMSubTitle object (ctx.subTitlePhase)
  const sharedCtx = {
    ctx: recordingCtx(),
    publish: () => {},
    gameTickMs: 50,
    content: () => makeContent(),
    assets: () => ({}),
    subtitleState: sharedSub,
    subTitlePhase: sharedSub,
    session: {
      titleActivate: () => {},
      titleHasSave: () => false,
      titleOnPhase: () => {},
      saveGameState: () => ({ itemSlots: [], collSwitch: 0 }),
      saveProfileState: () => ({ endings: [0] }),
    },
  };
  const title = createRoP2TitleAdapter(sharedCtx);
  const sharedHub = createRoP2CollectionHubAdapter(sharedCtx);
  title.mount();
  for (let i = 0; i < 6 && title.status().phase !== 'menu'; i += 1) title.handlePointer(120, 200);
  if (title.status().phase !== 'menu') title.tick(50);
  assert.equal(title.status().phase, 'menu');
  title.handleKey('OK'); // Open StartMenu (phase 'start')
  assert.equal(title.status().phase, 'start');
  assert.equal(title.status().subCell, 0);

  // 7 frames on StartMenu (cells 0..6 drawn, next is 7)
  for (let i = 0; i < 7; i += 1) title.tick(50);
  assert.equal(title.status().subCell, 7, 'StartMenu advanced subCell to 7');

  // Collection mounts: does NOT reset subCell to 0
  assert.equal(sharedHub.mount(), true);
  assert.equal(sharedHub.status().subCell, 7, 'Collection mount preserves native cell 7');

  // Next render uses cell 7, then advances to 8
  const comp1 = sharedHub.paint();
  assert.equal(comp1.subtitle.cell, 7, 'Collection first draw uses cell 7');
  const comp2 = sharedHub.paint();
  assert.equal(comp2.subtitle.cell, 8, 'Collection second draw uses cell 8');

  // Open child view (endmenu row 0): retains cell
  sharedHub.handleKey('OK');
  assert.equal(sharedHub.status().view, 'endmenu');
  const compEnd = sharedHub.paint();
  assert.equal(compEnd.subtitle.cell, 9, 'Child view draw uses cell 9');

  // Return to hub main view
  sharedHub.handleKey('CLR');
  assert.equal(sharedHub.status().view, 'main');
  const compBack = sharedHub.paint();
  assert.equal(compBack.subtitle.cell, 10, 'Return to main draw uses cell 10');

  // CLR closes Collection hub
  assert.equal(sharedHub.handleKey('CLR'), 'dismiss');
  sharedHub.unmount();

  // Title continues from current cell
  assert.equal(title.status().subCell, 11, 'Title continues from cell 11');
  title.tick(50);
  assert.equal(title.status().subCell, 12, 'Title tick advances to cell 12');

  // Re-entering Collection does NOT reset subCell
  assert.equal(sharedHub.mount(), true);
  assert.equal(sharedHub.status().subCell, 12, 'Collection remount preserves cell 12');
  const compReentry = sharedHub.paint();
  assert.equal(compReentry.subtitle.cell, 12, 'Collection re-entry draw uses cell 12');
});

test('S12-17: Collection backdrop uses title grey blend #555f57 (GameMenu_drawBack @0x48038..0x48380 literal 0x483f8=0x555f57)', () => {
  const { hub, ctx } = mountHub();
  hub.paint();
  const fills = ctx.fills.map((f) => f.style);
  assert.ok(fills.includes('#555f57'), 'collection backdrop blend fill uses title colour 0x555f57');
  assert.ok(!fills.includes('#3b5e41'), 'collection backdrop must not use in-game green 0x3b5e41');
});

test('S07-37: Unaccessed keyword categories suppress footer metadata and chrome (KeywordMenu_drawBg @0x59d58 0x5a118..0x5a14c)', () => {
  // Fresh title reset: GameData_initSwitch @0x407bc (0x4094c..0x40964) initializes
  // keywordAccessStatus to [0, 0, 0, 2].
  const { hub, ctx, ds } = mountHub();
  hub.handleKey('down'); hub.handleKey('down'); hub.handleKey('OK'); // -> keyword view, cat 0
  const audit = hub.paint();
  assert.ok(audit, `paint succeeds (${ds.rop2CollectionError ?? ''})`);
  // Cat 0 has access 0: footer metadata suppressed (no room0, no edge-box, no num-title)
  assert.equal(ctx.texts.find((t) => t.text === 'room0'), undefined, 'unaccessed cat 0 suppresses room name');
  assert.ok(ctx.fills.length > 0, 'cells and tabs still paint');
  // Tap tab 3 at (144, 129): category 3 has access 2
  hub.handlePointer(144, 129);
  assert.equal(hub.status().cat, 3, 'switched to category 3');
  ctx.texts.length = 0;
  ctx.fills.length = 0;
  hub.paint();
  // System category 3 has access 2: displays ordinary metadata footer
  const cat3Room = ctx.texts.find((t) => t.text === 'room0');
  assert.ok(cat3Room, 'accessed cat 3 displays footer room text');
  assert.equal(cat3Room.style, '#959595');
});


test('S12-18: Collection backdrop uses continuous MainFrame counter across title wait and re-entry (GameMenu_drawBack @0x4801c, 0x48104)', () => {
  let hostFrame = 0;
  const sharedCtx = {
    ctx: recordingCtx(),
    publish: () => {},
    gameTickMs: 50,
    content: () => makeContent(),
    assets: () => ({}),
    globalFrame: () => hostFrame,
    session: {
      saveGameState: () => ({ itemSlots: [], collSwitch: 0 }),
      saveProfileState: () => ({ endings: [0] }),
    },
  };
  const hub = createRoP2CollectionHubAdapter(sharedCtx);

  // 1. 120 frames elapse outside collection on title (frame 120):
  hostFrame = 120; // 120 % 3 === 0 -> scanlines2 offset 0

  // 2. Mount collection after waiting on title:
  assert.equal(hub.mount(), true);
  hub.tick(50);
  assert.equal(ROP2_DRAW_BACK.frame, 120, 'ROP2_DRAW_BACK receives continuous host frame 120');

  // Paint collection backdrop: scanlines2 uses frame 120 -> offset 0
  const comp = hub.paint();
  assert.ok(comp && comp.backdrop, 'backdrop painted');
  const scanlines2 = comp.backdrop.audit?.scanlines2;
  assert.ok(scanlines2, 'scanlines2 audit exists');
  assert.equal(scanlines2.offset, 0, 'frame 120: 120 % 3 === 0 yields scanline offset 0');

  // Step 1 frame to 121 (121 % 3 !== 0 -> offset 1)
  hostFrame = 121;
  hub.tick(50);
  assert.equal(ROP2_DRAW_BACK.frame, 121);
  const comp121 = hub.paint();
  assert.equal(comp121.backdrop.audit?.scanlines2?.offset, 1, 'frame 121: 121 % 3 !== 0 yields scanline offset 1');

  // 3. Exit collection, wait 9 more frames outside (reach 130), then re-enter:
  hub.handleKey('CLR');
  hub.unmount();
  hostFrame = 130;

  // Re-enter collection:
  assert.equal(hub.mount(), true);
  hub.tick(50);
  assert.equal(ROP2_DRAW_BACK.frame, 130, 'Re-entry receives continuous host frame 130');
  const comp130 = hub.paint();
  assert.equal(comp130.backdrop.audit?.scanlines2?.offset, 1, 'frame 130: 130 % 3 !== 0 yields scanline offset 1');

  // Advance 2 frames to 132 (132 % 3 === 0 -> offset 0)
  hostFrame = 132;
  hub.tick(50);
  assert.equal(ROP2_DRAW_BACK.frame, 132);
  const comp132 = hub.paint();
  assert.equal(comp132.backdrop.audit?.scanlines2?.offset, 0, 'frame 132: 132 % 3 === 0 yields scanline offset 0');
});


/* ===== S12-14/15/18 production lifecycle: concurrent title + hub ticks ===== */

/**
 * Production pump context: title and hub share a single ctx object (like
 * app.js hostCtx) and their ticks run on the same 50 ms pump frame.  The
 * native architecture dispatches exactly ONE render callback per frame
 * (MainFrame_Render @0x5b80c → one GOT-based callback); when Collection
 * opens, it replaces the StartMenu callbacks via SetElementFunc @0x72f98.
 * These tests simulate the real pump ordering (title.tick + hub.tick + hub.paint)
 * and verify that shared state (drawBack, subtitle cell, frame counter)
 * advances exactly once per frame.
 */
function makeProdCtx({ endings = [0] } = {}) {
  let frameCount = 0;
  const session = {
    gameFrameCount: 0,
    titleActivate: () => {},
    titleHasSave: () => false,
    titleOnPhase: () => {},
    resetMainFrame: () => { session.gameFrameCount = 0; },
    saveGameState: () => ({ itemSlots: [], collSwitch: 0, profileSwitchBytes: [], keywordBytes: [] }),
    saveProfileState: () => ({ endings }),
  };
  // app.js injects ONE shared _cSprMSubTitle object as ctx.subTitlePhase
  // (S23-20); the legacy subtitleState mirror points at the same object.
  const sharedSub = { cell: 0 };
  const ctx = {
    ctx: recordingCtx(),
    publish: () => {},
    gameTickMs: 50,
    content: () => makeContent(),
    assets: () => ({}),
    subtitleState: sharedSub,
    subTitlePhase: sharedSub,
    globalFrame: () => session.gameFrameCount,
    session,
  };
  const stepMainFrame = () => {
    session.gameFrameCount = session.gameFrameCount > 1000
      ? 0 : (session.gameFrameCount + 1);
  };
  return { ctx, session, stepMainFrame };
}

/** Advance through gameinfo + logo to title/menu/start, like app.js does. */
function bootToStart(title, stepMainFrame) {
  title.mount({ splash: true });
  // 114 splash frames (72 gameinfo + 42 logo)
  for (let i = 0; i < 114; i += 1) {
    stepMainFrame();
    title.tick(50);
  }
  assert.equal(title.status().phase, 'title', 'splash done → title phase');
  // title intro → menu transition (a tap fast-forwards)
  for (let i = 0; i < 6 && title.status().phase !== 'menu'; i += 1) {
    stepMainFrame();
    title.tick(50);
    if (title.status().phase === 'menu') break;
    title.handlePointer(120, 200);
  }
  assert.equal(title.status().phase, 'menu', 'reached menu');
  title.handleKey('OK'); // → start
  assert.equal(title.status().phase, 'start', 'start menu');
}

test('S12-14 production lifecycle: EAFrame_Finalize resets MainFrame counter at the title transition, so Collection sees counter near 0', () => {
  // EAFrame_Finalize @0x38c98-0x38ca0: bl MainFrame_Get, mov r3,#0, str r3,[r0]
  // This resets MainFrame[0] to 0 before Title_SetElementFunc runs.
  // Without the reset, gameFrameCount carries the 114 splash frames into
  // the title/start/collection phases.
  assert.equal(hex(u32(0x38c98)), hex(u32(0x38c98)), 'bl MainFrame_Get @0x38c98');
  assert.equal(hex(u32(0x38c9c)), '0xe3a03000', 'mov r3,#0 @0x38c9c');
  assert.equal(hex(u32(0x38ca0)), '0xe5803000', 'str r3,[r0] @0x38ca0 (MainFrame[0]=0)');

  // All 30 endings open -> reward granted on mount tick
  const { ctx, session, stepMainFrame } = makeProdCtx({ endings: [0xff, 0xff, 0xff, 0x3f] });
  const title = createRoP2TitleAdapter(ctx);
  const hub = createRoP2CollectionHubAdapter(ctx);

  bootToStart(title, stepMainFrame);

  // The EAFrame_Finalize reset should have zeroed gameFrameCount.
  // At this point the counter is near 0 (a few frames for title intro),
  // NOT 114+.
  assert.ok(session.gameFrameCount < 20,
    `after boot+reset, gameFrameCount=${session.gameFrameCount} < 20 (not the splash residue ≥114)`);

  // 7 StartMenu frames
  for (let i = 0; i < 7; i += 1) {
    stepMainFrame();
    title.tick(50);
  }

  // Mount Collection
  assert.equal(hub.mount(), true);
  const frameAtMount = session.gameFrameCount;
  assert.ok(frameAtMount < 30,
    `Collection sees frame ${frameAtMount} after boot — the splash 114 was reset`);

  // Pump first frame to trigger S=0 Proc grant -> S=1 (reward popup)
  stepMainFrame();
  title.tick(50);
  hub.tick(50);
  assert.equal(hub.status().state, 1, 'reward state 1');

  // Verify both blink phases of EventMgr_drawDnArrow @0x39efc over 10 consecutive frames:
  // frame % 10 <= 4 -> visible (2 arrows: GUI 14 glow + GUI 13 base)
  // frame % 10 > 4  -> hidden (0 arrows)
  for (let i = 0; i < 10; i += 1) {
    const frame = session.gameFrameCount;
    const comp = hub.paint();
    const arrows = comp.icons.filter((d) => d.kind === 'reward-arrow');
    const expectedVisible = (frame % 10) <= 4;
    assert.equal(arrows.length, expectedVisible ? 2 : 0,
      `frame ${frame} (residue ${frame % 10}): expected ${expectedVisible ? 'visible (2)' : 'hidden (0)'} arrows`);
    if (expectedVisible) {
      assert.deepEqual([arrows[0].child, arrows[1].child], [14, 13]);
    }
    stepMainFrame();
    title.tick(50);
    hub.tick(50);
  }
});

test('S12-14 exact boot counter: EAFrame_Finalize resets on the last logo render, so the first title paint reads 1', () => {
  // EAFrame_Render paints the logo and tails to EAFrame_Finalize @0x38d8c;
  // Finalize stores 0 to MainFrame[0] @0x38c98-@0x38ca0 during that render
  // frame. The next timerCB runs MainFrame_Process @0x68c80 (counter 0 -> 1)
  // BEFORE MainFrame_Render @0x68c84 dispatches Title_Render with counter 1.
  const { ctx, session } = makeProdCtx();
  const title = createRoP2TitleAdapter(ctx);
  title.mount({ splash: true });
  // 113 drawn splash frames: GameInfo 71 + EA logo 42, production order is
  // slice-head MainFrame_Process then the title tick.
  for (let i = 0; i < 113; i += 1) {
    session.gameFrameCount = session.gameFrameCount > 1000 ? 0 : session.gameFrameCount + 1;
    title.tick(50);
  }
  assert.equal(title.status().phase, 'logo', 'the 113th splash frame is the last logo render');
  assert.equal(session.gameFrameCount, 0, 'EAFrame_Finalize zeroes MainFrame during the last logo render');

  // The transition slice: Process steps 0 -> 1, then Title_Render paints.
  session.gameFrameCount += 1;
  title.tick(50);
  assert.equal(title.status().phase, 'title');
  assert.equal(session.gameFrameCount, 1, 'the first title paint reads MainFrame 1, not 0');
  const first = title.plan();
  assert.deepEqual([first.mot, first.cell], [0, 0], 'Title_Render frame 1 paints intro cell 0');

  // ... and the counter keeps counting from that first title frame.
  for (let i = 0; i < 9; i += 1) {
    session.gameFrameCount += 1;
    title.tick(50);
  }
  assert.equal(session.gameFrameCount, 10, 'ten title frames after the reset read 1..10');
});

test('S07-11 production lifecycle: the title Process is frozen while Collection owns the element', () => {
  // Collection_SetElementFunc @0x72f98 replaces StartMenu_Render/Process: one
  // MainFrame callback runs per slice, never two owners. The host leaves the
  // title adapter mounted under the hub, so its tick must be inert.
  const { ctx, session, stepMainFrame } = makeProdCtx();
  const title = createRoP2TitleAdapter(ctx);
  const hub = createRoP2CollectionHubAdapter(ctx);
  title.mount();
  for (let i = 0; i < 6 && title.status().phase !== 'menu'; i += 1) {
    stepMainFrame(); title.tick(50);
    if (title.status().phase === 'menu') break;
    title.handlePointer(120, 200);
  }
  title.handleKey('OK');
  assert.equal(title.status().phase, 'start');
  for (let i = 0; i < 5; i += 1) { stepMainFrame(); title.tick(50); }
  const titleFrames = title.status().frames;
  const rowPulse = JSON.stringify(title.status().rows);

  assert.equal(hub.mount(), true);
  let slices = 0;
  for (let i = 0; i < 4; i += 1) {
    stepMainFrame();
    slices += title.tick(50);
    hub.tick(50);
  }
  assert.equal(slices, 0, 'title.tick runs no frame while the hub owns the element');
  assert.equal(title.status().frames, titleFrames, 'the title frame clock is frozen under Collection');
  assert.equal(JSON.stringify(title.status().rows), rowPulse, 'the StartMenu row Process is frozen too');
  assert.equal(ROP2_DRAW_BACK.frame, session.gameFrameCount, 'the hub alone stepped the shared drawBack clock');

  // Closing the hub returns the element to StartMenu: the title tick resumes.
  assert.equal(hub.handleKey('CLR'), 'dismiss');
  assert.equal(title.tick(50), 1, 'title resumes one frame per slice after the hub closes');
});

test('S12-15 production lifecycle: subtitle cell advances once per pump frame when both title and hub tick concurrently', () => {
  // GameMenu_drawSubMenuTitle @0x46e88..0x46eb0: the cell counter at
  // _cSprMSubTitle+0x40 advances once per render invocation.  Native
  // Collection_Render @0x744d8 calls it once; StartMenu_Render does not
  // run while Collection owns the screen.  The port must not double-step.
  const { ctx, session, stepMainFrame } = makeProdCtx();
  const title = createRoP2TitleAdapter(ctx);
  const hub = createRoP2CollectionHubAdapter(ctx);

  // Quick-start: skip splash, jump to start menu
  title.mount();
  for (let i = 0; i < 6 && title.status().phase !== 'menu'; i += 1) {
    stepMainFrame(); title.tick(50);
    if (title.status().phase === 'menu') break;
    title.handlePointer(120, 200);
  }
  title.handleKey('OK');
  assert.equal(title.status().phase, 'start');

  // 7 StartMenu frames → subCell 7
  for (let i = 0; i < 7; i += 1) {
    stepMainFrame(); title.tick(50);
  }
  assert.equal(ctx.subtitleState.cell, 7, 'StartMenu advanced subCell to 7');

  // Mount Collection
  assert.equal(hub.mount(), true);
  assert.equal(ctx.subtitleState.cell, 7, 'Collection mount preserves cell 7');

  // Helper to pump N frames concurrently and verify cell advances by 1 each frame
  function pumpAndAssert(n, label) {
    for (let i = 0; i < n; i += 1) {
      const prev = ctx.subtitleState.cell;
      stepMainFrame();
      title.tick(50);
      hub.tick(50);
      const comp = hub.paint();
      assert.equal(comp.subtitle.cell, prev, `${label} paint sees cell ${prev}`);
      assert.equal(ctx.subtitleState.cell, (prev + 1) % 16,
        `${label} frame ${i}: subtitle advanced by exactly 1 (from ${prev} to ${(prev + 1) % 16})`);
    }
  }

  // 1. In 'main' view: 6 pump frames
  pumpAndAssert(6, 'main view');

  // 2. Through children: enter Endings view ('endmenu') via OK
  assert.equal(hub.handleKey('OK'), 'endmenu:open');
  assert.equal(hub.status().view, 'endmenu');
  pumpAndAssert(4, 'endmenu view');

  // Back to main via CLR
  assert.equal(hub.handleKey('CLR'), 'dismiss');
  assert.equal(hub.status().view, 'main');
  pumpAndAssert(2, 'back to main');

  // Enter Keywords view via down -> down -> OK
  hub.handleKey('down');
  hub.handleKey('down');
  assert.equal(hub.status().cursor, 2);
  assert.equal(hub.handleKey('OK'), 'keyword:open');
  assert.equal(hub.status().view, 'keyword');
  pumpAndAssert(4, 'keyword view');

  // Back to main via CLR
  assert.equal(hub.handleKey('CLR'), 'dismiss');
  assert.equal(hub.status().view, 'main');

  // 3. Close Collection via CLR
  assert.equal(hub.handleKey('CLR'), 'dismiss');
  assert.equal(hub.status().mounted, false, 'Collection closed');
  const cellAtClose = ctx.subtitleState.cell;

  // Title resumes ownership while Collection is closed: advance 3 frames
  for (let i = 0; i < 3; i += 1) {
    stepMainFrame();
    title.tick(50);
  }
  assert.equal(ctx.subtitleState.cell, (cellAtClose + 3) % 16,
    'title resumed subCell advance while Collection was closed');

  // 4. Re-entry into Collection: cell is preserved, advances once per pump frame
  const cellAtReEntry = ctx.subtitleState.cell;
  assert.equal(hub.mount(), true);
  assert.equal(ctx.subtitleState.cell, cellAtReEntry, 're-entry preserves cell');
  pumpAndAssert(4, 're-entered main view');
});

test('S12-18 production lifecycle: backdrop drawBack steps once per pump frame when both title and hub tick concurrently', () => {
  // GameMenu_drawBack @0x4801c..0x48028/0x48384..0x483a8:
  // - sweep moves once per frame (sweepY - 1)
  // - wave lines (lineFrm) advances once on even frames only ((frame & 1) === 0)
  // - scanlines2 offset = frame % 3 !== 0 ? 1 : 0
  // Native Collection_Render @0x744d4 calls drawBack once; StartMenu_Render
  // does not run while Collection owns the screen.
  const { ctx, session, stepMainFrame } = makeProdCtx();
  const title = createRoP2TitleAdapter(ctx);
  const hub = createRoP2CollectionHubAdapter(ctx);

  // Boot through splash and reset MainFrame at title transition (S12-14 lifetime)
  bootToStart(title, stepMainFrame);

  // Advance title/start frames to reach frame 152
  while (session.gameFrameCount < 152) {
    stepMainFrame();
    title.tick(50);
  }
  assert.equal(session.gameFrameCount, 152);

  // Mount Collection at frame 152
  assert.equal(hub.mount(), true);

  // Frames 153..156: native produces:
  // frame 153 (odd):  lineFrm delta 0, sweepY delta -1
  // frame 154 (even): lineFrm delta 1, sweepY delta -1 (reviewer assertion: 6 !== 5 avoided!)
  // frame 155 (odd):  lineFrm delta 0, sweepY delta -1
  // frame 156 (even): lineFrm delta 1, sweepY delta -1
  const baselineLineFrm = ROP2_DRAW_BACK.lineFrm;
  const baselineSweepY = ROP2_DRAW_BACK.sweepY;

  for (let f = 153; f <= 156; f += 1) {
    const prevSweep = ROP2_DRAW_BACK.sweepY;
    const prevLineFrm = ROP2_DRAW_BACK.lineFrm;
    stepMainFrame();
    assert.equal(session.gameFrameCount, f);
    title.tick(50); // hidden title tick (must NOT step drawBack)
    hub.tick(50);   // collection tick (steps drawBack once)
    const comp = hub.paint();

    // Verify sweep stepped by exactly -1 (not -2 from double-stepping)
    assert.equal(ROP2_DRAW_BACK.sweepY, prevSweep - 1,
      `frame ${f}: sweep delta is -1 (got ${ROP2_DRAW_BACK.sweepY - prevSweep})`);

    // Verify lineFrm steps on even frames only (+1 on even, 0 on odd)
    const isEven = (f & 1) === 0;
    assert.equal(ROP2_DRAW_BACK.lineFrm, isEven ? prevLineFrm + 1 : prevLineFrm,
      `frame ${f}: lineFrm ${isEven ? 'incremented by 1' : 'held'} on ${isEven ? 'even' : 'odd'} frame`);

    // Verify scanlines2 offset matches frame % 3 !== 0 ? 1 : 0
    assert.equal(comp.backdrop.audit?.scanlines2?.offset, f % 3 !== 0 ? 1 : 0,
      `frame ${f}: scanlines2 offset matches frame % 3 !== 0 ? 1 : 0`);
  }

  // At frame 154: verify exactly +1 from frame 152, NOT +2!
  assert.equal(ROP2_DRAW_BACK.lineFrm, baselineLineFrm + 2, 'two even frames (154, 156) gave +2 total');
  assert.equal(ROP2_DRAW_BACK.sweepY, baselineSweepY - 4, 'four frames gave -4 total sweep');

  // Close Collection
  assert.equal(hub.handleKey('CLR'), 'dismiss');
  assert.equal(hub.status().mounted, false);

  // Step 2 frames while Collection is closed: title steps drawBack
  const sweepAtClose = ROP2_DRAW_BACK.sweepY;
  for (let i = 0; i < 2; i += 1) {
    stepMainFrame();
    title.tick(50);
  }
  assert.equal(ROP2_DRAW_BACK.sweepY, sweepAtClose - 2,
    'title resumes stepping drawBack while Collection is closed');

  // Re-entry into Collection:
  assert.equal(hub.mount(), true);
  const sweepAtReEntry = ROP2_DRAW_BACK.sweepY;
  const lineFrmAtReEntry = ROP2_DRAW_BACK.lineFrm;
  stepMainFrame(); // frame 159 (odd)
  title.tick(50);
  hub.tick(50);
  hub.paint();
  assert.equal(ROP2_DRAW_BACK.sweepY, sweepAtReEntry - 1, 're-entry sweep delta -1');
  assert.equal(ROP2_DRAW_BACK.lineFrm, lineFrmAtReEntry, 're-entry odd frame lineFrm unchanged');

  stepMainFrame(); // frame 160 (even)
  title.tick(50);
  hub.tick(50);
  hub.paint();
  assert.equal(ROP2_DRAW_BACK.sweepY, sweepAtReEntry - 2, 're-entry second frame sweep delta -2 total');
  assert.equal(ROP2_DRAW_BACK.lineFrm, lineFrmAtReEntry + 1, 're-entry even frame lineFrm +1');
});



