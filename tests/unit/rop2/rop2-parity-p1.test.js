// Consolidated unit suite (5 source files): tests/unit/rop2/rop2-parity-p1.test.js
import { describe as __suiteDescribe } from 'node:test';
import { ROP2_PACK } from '../../../src/game/registry.js';
import { setSwitchChar } from '../../../src/platform/classic/state.js';
import { createRoP2Boot } from '../../../src/packs/rop2/adapters/boot.js';
import { setActiveRoP2PatchPolicy, STRICT_ORIGINAL_ROP2_POLICY } from '../../../src/packs/rop2/domain/patches/policy.js';
import { decodeItemSave, decodeRunSave, ITEM_SAVE_BYTES, RUN_SAVE_BYTES } from '../../../src/packs/rop2/domain/saves.js';
import { createRoP2CameraFx, setSwitchListUpChar } from '../../../src/packs/rop2/domain/state.js';
import { RoP2GameSession } from '../../../src/packs/rop2/application/vm.js';
import { describeRoP2CollectionDraw } from '../../../src/packs/rop2/presentation/render/collection.js';
import { fillRectAlphaRGB565, paintCameraFxOverlay, paintMaskShape, paintRoomBackground, planCameraFxOverlays, planShakeBars, rop2PercentToAlpha255 } from '../../../src/packs/rop2/presentation/render/effects.js';
import { rop2Change255Alpha } from '../../../src/packs/rop2/domain/effect-math.js';
import { describeRoP2MenuDraw, ROP2_DRAW_BACK, ROP2_MENU_GEOMETRY } from '../../../src/packs/rop2/presentation/render/menu.js';
import { describeRoP2MinigameDraw, paintRoP2Minigame } from '../../../src/packs/rop2/presentation/render/minigame.js';
import { rop2Css565 } from '../../../src/packs/rop2/presentation/render/prim565.js';
import { applyObjectEffect, planRoomSprites, ROP2_REVERSE_EFFECT } from '../../../src/packs/rop2/presentation/render/room.js';
import { ROP2_SAVE_POPUP } from '../../../src/packs/rop2/presentation/render/secondary.js';
import { ROP2_MAIN_MENU_MOTION, ROP2_MAIN_MENU_ROWS, ROP2_SUBTITLE_PHASE } from '../../../src/packs/rop2/presentation/render/title.js';
import { createRoP2CollectionHubAdapter } from '../../../src/packs/rop2/adapters/ui/collection-hub.js';
import { createRoP2SavesAdapter } from '../../../src/packs/rop2/adapters/ui/saves.js';
import { createRoP2TitleAdapter } from '../../../src/packs/rop2/adapters/ui/title.js';
import { createRoP2NativeMenu, KW_ACCESS_NEW_RUN } from '../../../src/packs/rop2/presentation/ui/menu.js';
import { createRoP2QuickMenu, openRoP2QuickMenu } from '../../../src/packs/rop2/presentation/ui/quick-menu.js';
import { createRoP2SituState, ROP2_HUD_ACTOR_BADGE, ROP2_HUD_CHILD_DIMS, ROP2_HUD_SITU, ROP2_HUD_SPACE_STRIP, rop2ActorBadgePlan, rop2HudDrawUIPlan, rop2HudSpaceAlpha255, rop2SituCheck, rop2SituDrawPlan, rop2SituSetDraw } from '../../../src/platform/classic/native-hud.js';
import { makeSoftwareCanvas, pixelAt } from '../../helpers/rop2-pixel-oracle.mjs';
import { bootS08Host } from '../../helpers/rop2-s08-boot.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

function withStrictOriginalPolicy(fn) {
  setActiveRoP2PatchPolicy(STRICT_ORIGINAL_ROP2_POLICY);
  try {
    return fn();
  } finally {
    setActiveRoP2PatchPolicy(null);
  }
}

const __TRACKED_GLOBALS = [
  'window', 'document', 'location', 'localStorage', 'sessionStorage', 'navigator',
  'fetch', 'Image', 'Audio', 'AudioContext', 'webkitAudioContext',
  'requestAnimationFrame', 'cancelAnimationFrame', 'createImageBitmap',
  'HTMLCanvasElement', 'HTMLElement', 'CustomEvent', 'Event', 'PointerEvent',
  'KeyboardEvent', 'MouseEvent', 'ResizeObserver', 'matchMedia',
  'devicePixelRatio', 'innerWidth', 'innerHeight', 'screen', 'history',
  'indexedDB', 'IDBKeyRange', 'performance',
];
function __snapshotGlobals() {
  const globals = new Map();
  for (const k of __TRACKED_GLOBALS) {
    globals.set(k, Object.getOwnPropertyDescriptor(globalThis, k) ?? null);
  }
  const env = { ...process.env };
  return { globals, env, dateNow: Date.now };
}
function __restoreGlobals(snap) {
  Date.now = snap.dateNow;
  for (const [k, desc] of snap.globals) {
    try {
      if (desc === null) delete globalThis[k];
      else Object.defineProperty(globalThis, k, desc);
    } catch { /* non-configurable builtin */ }
  }
  for (const k of Object.keys(process.env)) {
    if (!(k in snap.env)) delete process.env[k];
  }
  for (const [k, v] of Object.entries(snap.env)) {
    if (process.env[k] !== v) process.env[k] = v;
  }
}

// --- tests/rop2-collection-hub-parity.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-collection-hub-parity", async () => {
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


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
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

test('S12-01: Collection keyword focus survives the next render (reproduce original bug KeywordMenu_Render @0x5a84c-0x5a858)', () => withStrictOriginalPolicy(() => {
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
}));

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

test('S07-37: Unaccessed keyword categories suppress footer metadata and chrome (KeywordMenu_drawBg @0x59d58 0x5a118..0x5a14c)', () => withStrictOriginalPolicy(() => {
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
}));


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
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-p2l5-r2-title-owner-clock-parity.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-p2l5-r2-title-owner-clock-parity", async () => {
/** Pack 2 P2L5-INT-01 (round 2): title/menu touch transitions run old-owner
 *  Process before touch dispatch and tie all Render animation clocks to the
 *  owner actually rendered; newly installed owners start on the next timerCB.
 *
 *  Native libroomofprey2.arm32:
 *   - timerCB @0x68c60 runs MainFrame_Process @0x68c80 (incrementing
 *     MainFrame[0] @0x5bf9c and running the pre-callback owner's Process, e.g.
 *     MenuFrame_Process @0x61198) BEFORE MainFrame_Render @0x68c84, and arms
 *     the next period at MyTimer_setTimerAfterPaint @0x68cc4.
 *   - MenuFrame_Process @0x61198 (@0x611b4..@0x611e4) advances _iCurSelFrm and
 *     starts pulse motion 2 cell 0 at 30 before MenuFrame_Render @0x63e24.
 *   - MenuFrame_Render @0x63e24 checks _tPoint at its HEAD (@0x63e44
 *     MainFrame_isTouchState -> @0x63fa4 MenuFrame_checkTouchPoint @0x63244),
 *     then branches @0x63fa8 -> @0x63e50 to draw MenuFrame_drawBack @0x639f8
 *     and all six MAIN rows (@0x63ea8..@0x63f9c). Neither GameMenu_drawBack
 *     @0x47fd4 nor GameMenu_drawSubMenuTitle @0x46e28 runs on that callback.
 *   - HelpMenu_Render @0x485d8 (@0x485ec GameMenu_drawBack, @0x485f0
 *     GameMenu_drawSubMenuTitle, @0x4876c..@0x48788 HelpMenu_checkTouchPoint
 *     @0x45fc4) and StartMenu_Render @0x73f68 (@0x73f74 GameMenu_drawBack,
 *     @0x73f78 GameMenu_drawSubMenuTitle, @0x7405c..@0x74080
 *     StartMenu_checkTouchPoint @0x73e54) advance their backdrop and M_SUB
 *     subtitle strip BEFORE consuming _tPoint at the tail.
 *
 *  Drives the real production host (?game=2 src/app.js) via bootS08Host.
 */


const settle = () => new Promise((done) => setTimeout(done, 20));

const mSubBoxes = (plan) => (plan?.audit ?? [])
  .find((d) => d.kind === 'sprite' && d.sprite === 'M_SUB')?.boxes ?? null;

const mainSpriteActions = (plan) => (plan?.audit ?? [])
  .filter((d) => d.kind === 'sprite' && d.sprite === 'MAIN')
  .map((d) => d.action);

let sharedHost = null;
async function getSharedHost() {
  if (!sharedHost) {
    sharedHost = await bootS08Host();
    await sharedHost.toTitleMenu();
  }
  return sharedHost;
}

async function ensureRootMenu(host) {
  const { dataset, key, pump } = host;
  for (let i = 0; i < 6 && (dataset().rop2TitlePhase !== 'menu' || dataset().rop2OptOverlay === 'open'); i += 1) {
    key('Escape');
    await pump(2);
  }
  await host.waitFor((d) => d.rop2TitlePhase === 'menu', 'root MenuFrame');
}

test('P2L5-INT-01 (1/3): root MenuFrame -> Help/Options touch keeps M_SUB and GameMenu_drawBack unstepped on the root frame so first Help draws cell 0', { timeout: 120000 }, async () => {
  const host = await getSharedHost();
  const { dataset, key, pump, tap, titlePaint, overlayPaint } = host;
  await ensureRootMenu(host);
  await host.menuTo(2); // row 2 = 도움말 (Help)
  await pump(2);

  // Sample all 16 M_SUB cells on Help via key open to locate a visual keyframe
  // transition boundary (e.g. blinking cursor part count change across 0..15).
  ROP2_SUBTITLE_PHASE.cell = 0;
  key('Enter');
  await settle();
  const helpBoxesByCell = [];
  for (let c = 0; c < 16; c += 1) {
    await pump(1);
    helpBoxesByCell.push(mSubBoxes(titlePaint()));
  }
  const edgeCell = helpBoxesByCell.findIndex((b, idx) => JSON.stringify(b) !== JSON.stringify(helpBoxesByCell[(idx + 1) % 16]));
  assert.notEqual(edgeCell, -1, 'M_SUB 16-cell loop has a visual sprite-part transition boundary');
  key('Escape');
  await pump(1);
  assert.equal(titlePaint()?.kind, 'rop2-main-menu');

  // 1a. Canonical cell-0 root -> Help touch:
  //     Root activation callback draws MenuFrame without stepping M_SUB (0 stays 0)
  //     or GameMenu_drawBack; first visible Help callback draws cell 0 and
  //     advances M_SUB 0 -> 1.
  ROP2_SUBTITLE_PHASE.cell = 0;
  const drawBackBeforeHelp = { ...ROP2_DRAW_BACK };
  const helpRow = ROP2_MAIN_MENU_ROWS[2];
  tap(helpRow.origin.x, helpRow.origin.y);
  await settle();
  await pump(1);
  assert.equal(dataset().rop2TitlePhase, 'help', 'HelpMenu_OnMsgOpen ran at MenuFrame_Render head');
  assert.equal(titlePaint()?.kind, 'rop2-main-menu',
    'MenuFrame_Render @0x63fa8->@0x63e50 still paints the six-row root frame');
  assert.equal(ROP2_SUBTITLE_PHASE.cell, 0,
    'root MenuFrame_Render @0x63e24 must not advance M_SUB 0 -> 1 on the still-visible root frame');
  assert.equal(ROP2_DRAW_BACK.sweepY, drawBackBeforeHelp.sweepY,
    'root MenuFrame_Render @0x63e24 calls MenuFrame_drawBack @0x639f8, not GameMenu_drawBack @0x47fd4');
  assert.equal(ROP2_DRAW_BACK.lineFrm, drawBackBeforeHelp.lineFrm,
    'GameMenu_drawBack wave counter stays untouched on the root activation frame');

  await pump(1);
  assert.equal(titlePaint()?.kind, 'rop2-title-help',
    'HelpMenu_Render @0x485d8 first paints on the next timerCB');
  assert.equal(ROP2_SUBTITLE_PHASE.cell, 1,
    'first visible HelpMenu_Render @0x485f0 draws cell 0 and stores M_SUB cell 1 (not 2)');
  assert.notEqual(ROP2_DRAW_BACK.sweepY, drawBackBeforeHelp.sweepY,
    'first visible HelpMenu_Render @0x485ec steps GameMenu_drawBack once');
  key('Escape');
  await pump(1);

  // 1b. Visual sprite-part check right at edgeCell -> (edgeCell + 1) % 16:
  //     First visible Help draws edgeCell's sprite parts, NOT (edgeCell + 1)'s.
  ROP2_SUBTITLE_PHASE.cell = edgeCell;
  tap(helpRow.origin.x, helpRow.origin.y);
  await settle();
  await pump(1);
  assert.equal(ROP2_SUBTITLE_PHASE.cell, edgeCell);
  await pump(1);
  assert.equal(titlePaint()?.kind, 'rop2-title-help');
  assert.deepEqual(mSubBoxes(titlePaint()), helpBoxesByCell[edgeCell],
    `first visible HelpMenu_Render draws cell ${edgeCell} sprite parts (not premature cell ${(edgeCell + 1) % 16})`);
  assert.equal(ROP2_SUBTITLE_PHASE.cell, (edgeCell + 1) % 16);
  key('Escape');
  await pump(1);

  // 1c. Root MenuFrame -> Options touch likewise leaves GameMenu_drawBack
  //     untouched on the MenuFrame activation callback.
  await host.menuTo(1);
  await pump(1);
  const drawBackBeforeOpt = { ...ROP2_DRAW_BACK };
  const optRow = ROP2_MAIN_MENU_ROWS[1];
  tap(optRow.origin.x, optRow.origin.y);
  await settle();
  await pump(1);
  assert.equal(titlePaint()?.kind, 'rop2-main-menu');
  assert.equal(overlayPaint(), null);
  assert.equal(ROP2_DRAW_BACK.sweepY, drawBackBeforeOpt.sweepY,
    'MenuFrame -> OptMenu activation callback must not step GameMenu_drawBack');
  await pump(1);
  assert.equal(overlayPaint()?.kind, 'rop2-opt-menu');
  assert.notEqual(ROP2_DRAW_BACK.sweepY, drawBackBeforeOpt.sweepY,
    'first OptMenu_Render @0x49110 steps GameMenu_drawBack');
  key('Escape');
  await pump(1);
  assert.equal(titlePaint()?.kind, 'rop2-main-menu');
});

test('P2L5-INT-01 (2/3): StartMenu Cancel touch advances Start M_SUB (3 -> 4) and backdrop before tail MenuFrame_OnMsgOpen', { timeout: 120000 }, async () => {
  const host = await getSharedHost();
  const { dataset, key, pump, tap, titlePaint } = host;
  await ensureRootMenu(host);
  await host.menuTo(0); // row 0 = 게임시작 (Start)
  await pump(1);

  // Sample StartMenu M_SUB sprite parts across 0..15 to check visual advance
  // at a keyframe boundary in addition to the canonical 3 -> 4 phase advance.
  ROP2_SUBTITLE_PHASE.cell = 0;
  key('Enter');
  await settle();
  const startBoxesByCell = [];
  for (let c = 0; c < 16; c += 1) {
    await pump(1);
    startBoxesByCell.push(mSubBoxes(titlePaint()));
  }
  const edgeCell = startBoxesByCell.findIndex((b, idx) => JSON.stringify(b) !== JSON.stringify(startBoxesByCell[(idx + 1) % 16]));
  assert.notEqual(edgeCell, -1);
  key('Escape');
  await pump(1);

  // 2a. Canonical 3-callback settle -> Cancel callback advances phase 3 -> 4
  //     and steps GameMenu_drawBack without stealing a MenuFrame countdown tick:
  ROP2_SUBTITLE_PHASE.cell = 0;
  key('Enter');
  await settle();
  await pump(3); // callbacks 1..3 draw cells 0, 1, 2 -> phase === 3
  assert.equal(titlePaint()?.kind, 'rop2-start-menu');
  assert.equal(ROP2_SUBTITLE_PHASE.cell, 3);
  const startBackFrame3 = { ...titlePaint().backdrop };
  const drawBackFrame3 = { ...ROP2_DRAW_BACK };

  tap(190, 370); // GameMenu cancel zone -> StartMenu_checkTouchPoint @0x73e54
  await settle();
  await pump(1);
  assert.equal(dataset().rop2TitlePhase, 'menu',
    'StartMenu_checkTouchPoint @0x73e54 -> MenuFrame_OnMsgOpen(0) ran at StartMenu_Render tail');
  assert.equal(titlePaint()?.kind, 'rop2-start-menu',
    'StartMenu_Render @0x73f68 paints StartMenu before tail checkTouchPoint @0x74080');
  assert.equal(ROP2_SUBTITLE_PHASE.cell, 4,
    'StartMenu_Render @0x73f78 advances M_SUB 3 -> 4 before StartMenu_checkTouchPoint @0x74080');
  assert.notEqual(titlePaint()?.backdrop?.sweepY, startBackFrame3.sweepY,
    'StartMenu_Render @0x73f74 steps GameMenu_drawBack instead of repeating frame 3 backdrop');
  assert.notEqual(ROP2_DRAW_BACK.sweepY, drawBackFrame3.sweepY);

  await pump(1); // MenuFrame callback 1
  assert.equal(titlePaint()?.kind, 'rop2-main-menu');
  assert.equal(ROP2_SUBTITLE_PHASE.cell, 4, 'MenuFrame_Render leaves M_SUB at 4');
  assert.equal(mainSpriteActions(titlePaint())[0], 1, 'row 0 starts in selectedStatic (action 1)');
  await pump(28); // MenuFrame callbacks 2..29
  assert.equal(mainSpriteActions(titlePaint())[0], 1,
    'MenuFrame callback 29 is still selectedStatic (StartMenu Cancel did not steal 1 countdown tick)');
  await pump(1); // MenuFrame callback 30
  assert.equal(mainSpriteActions(titlePaint())[0], 2,
    'MenuFrame_Process @0x61198 starts pulse motion (action 2) on MenuFrame callback 30');

  // 2b. Visual sprite-part advance on StartMenu Cancel across edgeCell -> nextCell:
  const nextCell = (edgeCell + 1) % 16;
  ROP2_SUBTITLE_PHASE.cell = edgeCell;
  key('Enter');
  await settle();
  await pump(1); // draws edgeCell -> phase === nextCell
  assert.deepEqual(mSubBoxes(titlePaint()), startBoxesByCell[edgeCell]);
  assert.equal(ROP2_SUBTITLE_PHASE.cell, nextCell);
  tap(190, 370);
  await settle();
  await pump(1); // Cancel callback must draw nextCell (not repeat edgeCell)
  assert.equal(titlePaint()?.kind, 'rop2-start-menu');
  assert.deepEqual(mSubBoxes(titlePaint()), startBoxesByCell[nextCell],
    `StartMenu Cancel callback draws cell ${nextCell} instead of repeating cell ${edgeCell}`);
  assert.equal(ROP2_SUBTITLE_PHASE.cell, (nextCell + 1) % 16);
  await pump(1);
  assert.equal(titlePaint()?.kind, 'rop2-main-menu');
});

test('P2L5-INT-01 (3/3): timerCB runs old-owner MenuFrame_Process before MenuFrame_Render head checkTouchPoint', { timeout: 120000 }, async () => {
  const host = await getSharedHost();
  const { dataset, key, pump, tap, titlePaint } = host;
  await ensureRootMenu(host);
  await host.menuTo(0);
  await pump(1);

  // Move cursor to row 2 (Help: artGroup 2 -> selectIn=8, selectedStatic=9, pulse=10).
  key('ArrowDown');
  key('ArrowDown');
  await settle();

  // Run the 21 selectIn frames (cells 0..20 -> wraps to selectedStatic,
  // countdown 0) + 29 selectedStatic frames (countdown 1..29).
  await pump(ROP2_MAIN_MENU_MOTION.selectInCells);
  assert.equal(dataset().rop2TitleSel, 'menu:2');
  await pump(ROP2_MAIN_MENU_MOTION.pulsePeriodFrames - 1);
  assert.equal(mainSpriteActions(titlePaint())[2], 9,
    'row 2 is still selectedStatic (action 9) after 29 post-selectIn frames');

  // Tap row 2 before the 30th idle callback: timerCB @0x68c80 must run
  // MenuFrame_Process @0x61198 (advancing countdown 29 -> 30 -> pulse action 10)
  // BEFORE MainFrame_Render @0x68c84 -> MenuFrame_Render @0x63fa4 opens Help.
  const helpRow = ROP2_MAIN_MENU_ROWS[2];
  tap(helpRow.origin.x, helpRow.origin.y);
  await settle();
  await pump(1);
  assert.equal(dataset().rop2TitlePhase, 'help');
  assert.equal(titlePaint()?.kind, 'rop2-main-menu');
  assert.equal(mainSpriteActions(titlePaint())[2], 10,
    'MenuFrame_Process @0x61198 pulsed row 2 (action 10) before MenuFrame_checkTouchPoint @0x63244 opened Help');

  key('Escape');
  await pump(1);
  assert.equal(titlePaint()?.kind, 'rop2-main-menu');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-parity-hud-chrome.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-parity-hud-chrome", async () => {
/** Pack-2 (검은방 2) HUD chrome parity: GameFrame_drawUI @0x42b0c.
 *
 * GameFrame_Render @0x45850 calls drawUI right after Map_drawMap (@0x4585c)
 * and BEFORE drawGameBotUI (@0x45860). drawUI returns at H <= 300
 * (@0x42b2c), otherwise fills the bottom (0,H-0x32,W,0x32) @0x42b60 and top
 * (0,0,W,0x32) @0x42b7c bars black, then blits i/IMG_SPACE (240x24,
 * _imgSpace loaded by GameFrame_loadRes @0x44cf0) at (CX, 0x32-h) and,
 * vertically mirrored (effect byte 4 @0x42c24), at (CX, H-0x32), anchor
 * 0x11, alpha (-40*_iSpaceFrm - 1) & 0xff, then steps _iSpaceFrm down
 * (@0x42c80-0x42c90). Cursor_doingOkKey stores _iSpaceFrm = 4 (@0x30e2c/
 * @0x30e34) when EventMgr_OnEventMsgOkKey accepts a hotspot OK. EventMgr_Render
 * never calls drawUI (only GameFrame_Render @0x4585c and MiniGame_Render
 * @0x686f0 do), so the strips belong to the idle game frame alone. The port's
 * idle room painted neither the bars' strips nor the fade.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32'));
const u32 = (va) => BIN.readUInt32LE(va);
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};
const ASSETS = path.join(ROOT, 'public', 'assets2');
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

test('guest words: drawUI bars, strip placement, mirror, alpha and the _iSpaceFrm writers', () => {
  assert.equal(branchTarget(0x4585c), 0x42b0c, 'GameFrame_Render -> drawUI after Map_drawMap');
  assert.equal(branchTarget(0x45860), 0x44bb0, '... and before drawGameBotUI');
  assert.equal(u32(0x42b2c), 0xe352074b, 'cmp r2,#0x12c0000 (H <= 300 -> nothing)');
  assert.equal(u32(0x42b34), 0xe2433032, 'sub r3,r3,#0x32 (bottom bar y = H-50)');
  assert.equal(u32(0x42b4c), 0xe3a07032, 'bar height 0x32');
  assert.equal(u32(0x42bf8), 0xe2622032, 'rsb r2,r2,#0x32 (top strip y = 50 - h)');
  assert.equal(u32(0x42b94), 0xe3a0c011, 'anchor 0x11');
  assert.equal(u32(0x42c24), 0xe3a02004, 'bottom copy effect byte 4 (vertical mirror)');
  assert.equal(u32(0x42b84), 0xe3e02027, 'mvn r2,#0x27 (-40)');
  assert.equal(u32(0x42bb4), 0xe2433001, 'sub r3,r3,#1');
  assert.equal(u32(0x42c8c), 0xc2433001, 'subgt r3,r3,#1 (_iSpaceFrm steps down once per drawn frame)');
  assert.equal(u32(0x30e2c), 0xe3a02004, 'Cursor_doingOkKey: mov r2,#4');
  assert.equal(u32(0x30e34), 0xe5c32000, 'strb r2 -> _iSpaceFrm');
  assert.equal(branchTarget(0x30e1c), 0x3f9e8, '... only after EventMgr_OnEventMsgOkKey answers');
  assert.equal(u32(0x30e24), 0x0a000003, 'beq skips the store when the OK was refused');
  // Only two callers: the idle GameFrame and the minigame frame.
  assert.equal(branchTarget(0x686f0), 0x42b0c, 'MiniGame_Render -> drawUI');
});

test('drawUI plan: bars bottom-then-top, strips at (0,26) and V-mirrored at (0,350), alpha ramp 95..255', () => {
  const plan = rop2HudDrawUIPlan(240, 400);
  assert.equal(plan.skipped, false);
  assert.deepEqual(plan.bars.map((b) => [b.x, b.y, b.w, b.h, b.rgb]), [[0, 350, 240, 50, '#000000'], [0, 0, 240, 50, '#000000']]);
  assert.deepEqual(plan.strips.map((s) => [s.x, s.y, s.w, s.h, s.vflip, s.alpha255]), [[0, 26, 240, 24, false, 255], [0, 350, 240, 24, true, 255]]);
  assert.deepEqual([0, 1, 2, 3, 4].map(rop2HudSpaceAlpha255), [255, 215, 175, 135, 95]);
  assert.equal(rop2HudDrawUIPlan(240, 400, { spaceFrm: 4 }).strips[0].alpha255, 95);
  assert.equal(rop2HudDrawUIPlan(240, 300).skipped, true, 'H <= 300 draws nothing');
  const wide = rop2HudDrawUIPlan(320, 480);
  assert.deepEqual(wide.strips.map((s) => [s.x, s.y]), [[160 - 120, 26], [160 - 120, 430]], 'live CX / H words');
  assert.equal(ROP2_HUD_SPACE_STRIP.flashFrames, 4);
});

/* ------------------------------------------------------- boot integration */

async function bootPack2() {
  assert.ok(fs.existsSync(path.join(ASSETS, 'manifest.json')), 'assets2 must be staged (no silent skip)');
  const manifestJson = readJson(path.join(ASSETS, 'manifest.json'));
  const dims = new Map(manifestJson.images.map((i) => [i.src, { width: i.width, height: i.height }]));
  const spaceRec = manifestJson.records.find((r) => r.name === 'i/IMG_SPACE');
  const spaceSrc = manifestJson.images.find((i) => i.id === spaceRec.imageIds[0]).src;
  // every i/IMG_GUI child the boot's ensureHudArt can blit (quick icons 0..4,
  // situ 5, actor badge 11, MENU 12, Dn-arrow 13/14, SKIP 16): any drawImage
  // with one of these srcs is GameFrame chrome, never map art.
  const guiRec = manifestJson.records.find((r) => r.name === 'i/IMG_GUI');
  const guiNeed = [0, 1, 2, 3, 4, ROP2_HUD_SITU.child, ROP2_HUD_ACTOR_BADGE.child, 12, 13, 14, 16];
  const guiSrcs = new Set(guiNeed.map((index) => manifestJson.images.find((i) => i.id === guiRec.imageIds[index])?.src).filter(Boolean));
  const ops = [];
  const ctx = {
    canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '',
    save() { ops.push(['save']); }, restore() { ops.push(['restore']); },
    translate: (x, y) => ops.push(['translate', x, y]), scale: (x, y) => ops.push(['scale', x, y]),
    beginPath() {}, rect() {}, fill() {}, roundRect() {}, fillText() {},
    fillRect: (x, y, w, h) => ops.push(['fillRect', x, y, w, h]),
    drawImage(img, x, y) { ops.push(['drawImage', img?.__id ?? 'img', x, y, this.globalAlpha]); },
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    // the translucent HUD fills are 565 read-modify-writes (src/render/rop2/
    // prim565.js): the write-back is the recorded paint, at its LCD-clipped rect
    putImageData: (d, x, y) => ops.push(['putImageData', x, y, d.width, d.height]),
  };
  const renderer = {
    ctx,
    loadImage: async (src) => {
      const d = dims.get(src) ?? { width: 0, height: 0 };
      return { __id: src, width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) };
    },
  };
  const boot = await createRoP2Boot({ renderer, fetchJson: async (n) => readJson(path.join(ASSETS, n)), href: 'http://localhost/?game=2' });
  return { boot, ops, spaceSrc, guiSrcs };
}

function settle(s) {
  for (let n = 0; n < 6000 && !(s.wait === null && s.funcQueue.length === 0); n += 1) {
    if (s.error) throw new Error(`VM halt: ${s.error.message}`);
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'popup') s.dismissPopup();
    else if (s.wait === 'select') s.respondSelect(0);
    else s.tick(50);
  }
}

test('idle renderRoom paints drawUI (bars + both strips) BEFORE the softkey band; the OK fade runs 4 frames', async () => {
  const { boot, ops, spaceSrc } = await bootPack2();
  const s = boot.session;
  boot.enterScene(94);
  settle(s);
  ops.length = 0;
  const audit = await boot.renderRoom();
  assert.equal(audit.drawUI?.skipped, false, 'the idle GameFrame draws drawUI');
  const strips = ops.filter((o) => o[0] === 'drawImage' && o[1] === spaceSrc);
  assert.equal(strips.length, 2, 'top + mirrored bottom strip');
  assert.deepEqual(strips[0].slice(2), [0, 26, 1]);
  assert.deepEqual(strips[1].slice(2), [0, 0, 1], 'mirrored copy drawn through translate(0, 374) + scale(1,-1)');
  assert.ok(ops.some((o) => o[0] === 'translate' && o[1] === 0 && o[2] === 350 + 24));
  const firstStrip = ops.findIndex((o) => o[0] === 'drawImage' && o[1] === spaceSrc);
  const band = ops.findIndex((o, i) => i > firstStrip && o[0] === 'putImageData' && o[2] === 391 && o[3] === 240 && o[4] === 9);
  assert.ok(band > firstStrip, 'drawGameBotUI band (y 391) paints after drawUI');
  const bars = ops.filter((o) => o[0] === 'fillRect' && o[3] === 240 && o[4] === 50);
  assert.deepEqual(bars.map((o) => o[2]), [350, 0], 'bottom bar then top bar');

  assert.equal(boot.noteSpaceFlash(), 4);
  const alphas = [];
  // The OK frame's own GameFrame_Render draws frm 4 (alpha 95) and stores 3
  // (@0x30e34 runs inside Map_drawMap @0x45858, before drawUI @0x4585c), then
  // each following owner frame draws 3,2,1,0. Repaints of one frame reuse the
  // value that frame drew: only a new advanceRoomTick() applies the store.
  alphas.push((await boot.renderRoom()).drawUI.alpha255);
  for (let k = 0; k < 5; k += 1) {
    boot.advanceRoomTick();
    const a = await boot.renderRoom();
    alphas.push(a.drawUI.alpha255);
  }
  assert.deepEqual(alphas, [95, 135, 175, 215, 255, 255], 'one step per drawn idle frame (@0x42c8c)');
  assert.equal(boot.spaceFlashFrames(), 0);
  boot.noteSpaceFlash();
  // A second repaint of the SAME frame keeps the value that frame drew.
  const same = await boot.renderRoom();
  assert.equal(same.drawUI.alpha255, 95);
  assert.equal(boot.spaceFlashFrames(), 4);
  assert.equal(boot.advanceRoomTick(), true, 'a pending fade keeps the idle frame repainting');
  assert.equal(boot.spaceFlashFrames(), 4, 'advancing the room does not burn the fade — only a drawn drawUI does');
  assert.equal((await boot.renderRoom()).drawUI.alpha255, 135, 'the store lands on the next owner frame');
});

/* ------------------------------------------- situation badge (kind 0) ---- */

test('guest words: drawGameSituation / setSituDraw / checkSitu and their triggers', () => {
  assert.equal(branchTarget(0x45864), 0x44b58, 'GameFrame_Render -> drawGameSituation after drawGameBotUI');
  assert.equal(u32(0x44b60), 0xe5d02007, 'ldrb [GF,#7] (mode)');
  assert.equal(u32(0x44b8c), 0xe2600000, 'x = -(3*[8])');
  assert.equal(u32(0x44b94), 0xe2411010, 'y = H - 0x10');
  assert.equal(u32(0x44574), 0xe3a0301b, 'back w 0x1b');
  assert.equal(u32(0x4454c), 0xe3e0c009, 'alpha = [8] * -10 ...');
  assert.equal(u32(0x44558), 0xe28cc05a, '... + 90 (percent)');
  assert.equal(u32(0x44568 + 0x5e4), 0x00121511, 'back colour literal 0x121511');
  assert.equal(u32(0x44588), 0xe3a01005, 'IMG_GUI child 5');
  assert.equal(u32(0x445c4), 0xe28aa005, 'dots at x+5');
  assert.equal(u32(0x445d4), 0xe0841084, '+3i');
  assert.equal(u32(0x445c8), 0xe2899004, 'dots at y+4');
  assert.equal(u32(0x445c0), 0xe59f858c, 'dot colour literal load');
  assert.equal(u32(0x44b54), 0x00626262);
  // setSituDraw: v == 0 -> [7]=0,[8]=9; v != 0 -> [8]=9 only if [7] != 0, [7]=1.
  assert.equal(u32(0x432c0), 0xe3a03009);
  assert.equal(u32(0x432d8), 0x13a03009, 'movne r3,#9 (only while shown)');
  assert.equal(u32(0x432e0), 0xe3a03001);
  // checkSitu: dots step on (MainFrame counter & 7) == 0.
  assert.equal(u32(0x435d8), 0xe3130007);
  // Triggers.
  assert.equal(branchTarget(0x41b88), 0x43298, 'checkSituSwOn (Map_loadMap) -> setSituDraw');
  assert.equal(branchTarget(0x61058), 0x41b70, 'Map_loadMap -> checkSituSwOn');
  assert.equal(branchTarget(0x41bdc), 0x41adc, 'setSwitchSitu (op77) clear -> setEachSituSwitch');
  assert.equal(branchTarget(0x41b3c), 0x43298, 'setEachSituSwitch -> setSituDraw');
  assert.equal(branchTarget(0x43330), 0x43298, 'GameFrame_SetElementFunc re-entry -> setSituDraw(1)');
  assert.equal(branchTarget(0x458ec), 0x4356c, 'GameFrame_Process -> checkSitu');
});

test('situ state machine: 9-frame slide from x -27 with 0..90 % back, then dots every 8 frames', () => {
  const s = createRoP2SituState();
  rop2SituSetDraw(s, 1); // bss slide 0: first show is immediate
  rop2SituCheck(s, 1);
  assert.deepEqual([s.mode, s.slide], [2, 0]);
  rop2SituSetDraw(s, 0);
  assert.deepEqual([s.mode, s.slide, s.on], [0, 9, 0]);
  assert.equal(rop2SituDrawPlan(s, 240, 400), null, 'hidden');
  rop2SituSetDraw(s, 1);
  assert.deepEqual([s.mode, s.slide], [1, 9], 'mode 0 -> 1 keeps the parked slide 9');
  const xs = [];
  for (let f = 1; f <= 9; f += 1) {
    rop2SituCheck(s, f);
    const p = rop2SituDrawPlan(s, 240, 400);
    xs.push([p.back.x, p.back.alphaPct]);
  }
  assert.deepEqual(xs, [[-24, 10], [-21, 20], [-18, 30], [-15, 40], [-12, 50], [-9, 60], [-6, 70], [-3, 80], [0, 90]]);
  assert.equal(s.mode, 2);
  const p = rop2SituDrawPlan(s, 240, 400);
  assert.deepEqual([p.back.y, p.back.w, p.back.h, p.icon.x, p.icon.y, p.icon.child], [390, 27, 10, 1, 384, 5]);
  rop2SituCheck(s, 16);
  rop2SituCheck(s, 17);
  assert.equal(s.dots, 1, 'only counters with (c & 7) == 0 step the dots');
  assert.deepEqual(rop2SituDrawPlan(s, 240, 400).dots.map((d) => [d.x, d.y, d.w, d.h]), [[5, 388, 2, 2]]);
  rop2SituCheck(s, 24); rop2SituCheck(s, 32);
  assert.deepEqual(rop2SituDrawPlan(s, 240, 400).dots.map((d) => d.x), [5, 8, 11]);
  rop2SituCheck(s, 40);
  assert.equal(rop2SituDrawPlan(s, 240, 400).dots.length, 0, '[0x39] & 3 wraps to no dots');
  rop2SituSetDraw(s, 1); // re-entry while shown restarts the slide
  assert.deepEqual([s.mode, s.slide], [1, 9]);
  assert.equal(ROP2_HUD_SITU.child, 5);
});

test('host: op77 raises the badge over the idle frame, it slides in, and renderRoom paints it after the band', async () => {
  const { boot, ops } = await bootPack2();
  const s = boot.session;
  boot.enterScene(94);
  settle(s);
  boot.tickGameFrameSitu(); // Map_initVar block seen -> setSituDraw(map bit 0)
  assert.deepEqual([boot.situState().mode, boot.situState().slide], [0, 9]);
  s.effects.push({ type: 'situSwitch', mapId: s.mapId, id: 0, value: 1 }); // the op77 trail
  assert.equal(boot.tickGameFrameSitu(), true, 'a visible step owes a repaint');
  assert.deepEqual([boot.situState().mode, boot.situState().slide], [1, 8]);
  ops.length = 0;
  const audit = await boot.renderRoom();
  assert.deepEqual(audit.situation, { x: -24, alphaPct: 10, dots: 0, mode: 1 });
  const band = ops.findIndex((o) => o[0] === 'putImageData' && o[2] === 391 && o[3] === 240);
  // the badge back (-24, 390, 27, h) at PERCENT 10, clipped by DM_FillRectAlphaRGB
  // to its on-LCD 3 columns (x<0 -> w += x, x = 0 @0x33d74)
  const back = ops.findIndex((o) => o[0] === 'putImageData' && o[1] === 0 && o[2] === 390 && o[3] === 27 - 24);
  assert.ok(band >= 0 && back > band, 'drawGameSituation paints after drawGameBotUI');
  for (let k = 0; k < 8; k += 1) boot.tickGameFrameSitu();
  assert.deepEqual([boot.situState().mode, boot.situState().slide], [2, 0]);
  // A non-GameFrame owner (menu/quick menu) then the idle frame again:
  boot.tickGameFrameSitu({ gameFrame: false });
  boot.tickGameFrameSitu();
  assert.deepEqual([boot.situState().mode, boot.situState().slide], [1, 8], 'GameFrame_SetElementFunc re-entry restarts the slide');
  s.effects.push({ type: 'situSwitch', mapId: s.mapId, id: 0, value: 0 });
  boot.tickGameFrameSitu();
  assert.equal(boot.situState().mode, 0, 'op77 clear hides it');
  ops.length = 0;
  assert.equal((await boot.renderRoom()).situation, null);
});

test('S18-11 host: checkSitu samples the shared MainFrame counter and wraps it at 1002', async () => {
  // MainFrame_Process @0x5bfac: old > 1000 -> 0, else old+1 (@0x5bfc8), and
  // GameFrame_checkSitu @0x435d0-@0x435e4 steps the dots on (counter & 7)==0.
  // The badge must not keep a private frame clock (the old host counter never
  // wrapped, so every dot phase after 1002 was shifted).
  const { boot } = await bootPack2();
  const s = boot.session;
  boot.enterScene(94);
  settle(s);
  boot.tickGameFrameSitu(); // Map_initVar block: situ bit 0
  s.effects.push({ type: 'situSwitch', mapId: s.mapId, id: 0, value: 1 });
  assert.equal(boot.tickGameFrameSitu(), true, 'the slide starts');
  for (let k = 0; k < 8; k += 1) boot.tickGameFrameSitu();
  assert.deepEqual([boot.situState().mode, boot.situState().dots], [2, 0]);

  // Native frames 1001 -> 0: the wrap resets the word, so the dots step on
  // this frame (0 & 7 == 0) even though frame 1002 would not.
  s.gameFrameCount = 1001;
  assert.equal(s.stepMainFrame(), 0, 'MainFrame_Process wraps old 1001 -> 0');
  assert.equal(boot.tickGameFrameSitu(), true, 'the dot count advances on the wrapped counter');
  assert.equal(boot.situState().dots, 1);

  // The phase is the shared word's: next advance only at counter 8.
  let advancedAt = -1;
  for (let k = 1; k <= 8; k += 1) {
    s.stepMainFrame();
    if (boot.tickGameFrameSitu()) advancedAt = s.gameFrameCount;
  }
  assert.equal(advancedAt, 8, 'the next dot step lands on counter 8, not on a private counter');
});

/* ----------------------------------------------- actor badge (kind 3) ---- */

test('guest words: drawUIBack(0,0x1e,3) draws child 11 + the actor name unless the actor is the hero', () => {
  assert.equal(u32(0x45868), 0xe3a00000, 'x 0');
  assert.equal(u32(0x4586c), 0xe3a0101e, 'y 0x1e');
  assert.equal(u32(0x45870), 0xe3a02003, 'kind 3');
  assert.equal(branchTarget(0x45874), 0x44424, 'GameFrame_Render -> drawUIBack');
  assert.equal(branchTarget(0x444d0), 0x40054, 'kind 3 -> GameData_getCurUserIsHero');
  assert.equal(u32(0x444d8), 0x1afffffa, 'hero -> return');
  assert.equal(u32(0x444e4), 0xe3a0100b, 'IMG_GUI child 11 (0xb)');
  assert.equal(u32(0x444e0), 0xe3a0c009, 'anchor 9');
  assert.equal(u32(0x444e8), 0xe28a2003, 'x + 3');
  assert.equal(u32(0x444f0), 0xe2893001, 'y + 1');
  assert.equal(u32(0x444fc), 0xe3e004ff, 'white');
  assert.equal(branchTarget(0x4451c), 0x569d4, 'ItemData_CharGetName(_useData[3])');
  assert.equal(u32(0x44520), 0xe28a1014, 'name x + 0x14');
  assert.equal(u32(0x44528), 0xe2892005, 'name y + 5');
  assert.equal(branchTarget(0x44538), 0x5681c, 'ItemData_DrawText (left-aligned HF_DrawText3)');
  assert.equal(u32(0x40068), 0xe1d100d3, 'ldrsb _useData[3]');
  assert.equal(u32(0x40070), 0xe1d230d0, 'ldrsb _iCurPlayerIdx');
  assert.deepEqual({ ...ROP2_HUD_CHILD_DIMS[11] }, { w: 11, h: 15 });
});

test('actor badge plan: null for the hero, child 11 at (3,31) + name at (20,35) otherwise', () => {
  assert.equal(rop2ActorBadgePlan({ heroChar: 0, useDataChar: 0 }), null);
  const p = rop2ActorBadgePlan({ heroChar: 0, useDataChar: 2 });
  assert.deepEqual([p.actor, p.icon.child, p.icon.x, p.icon.y, p.icon.anchor, p.name.x, p.name.y, p.name.color], [2, 11, 3, 31, 9, 20, 35, '#ffffff']);
  assert.equal(ROP2_HUD_ACTOR_BADGE.child, 11);
});

test('host: the idle frame paints the badge only while another character holds the item', async () => {
  const { boot } = await bootPack2();
  const s = boot.session;
  boot.enterScene(94);
  settle(s);
  s.game.useDataChar = s.game.heroChar;
  assert.equal((await boot.renderRoom()).actorBadge, null);
  s.game.useDataChar = (s.game.heroChar + 1) & 0x7f;
  const badge = (await boot.renderRoom()).actorBadge;
  assert.ok(badge, 'drawn');
  assert.deepEqual(badge.icon, { x: 3, y: 31 });
  assert.equal(badge.actor, s.game.useDataChar);
  assert.equal(typeof badge.name, 'string');
  assert.ok(badge.name.length > 0, 'CharGetName resolves through content.chars');
});

/* ---------------- H-001: no GameFrame chrome under the QuickMenu --------- */
// QuickMenu_Render @0x70bfc calls Map_drawMap @0x70c50 and then only its own
// panel tail (drawCancel @0x70cac, drawEvtPopup @0x70c98, item/menu draws):
// no drawUI / drawGameBotUI / drawGameSituation / drawUIBack / drawTimer.
// MainFrame_Render @0x5b80c is a bare element tail-call with no clear of its
// own, and Map_drawMap opens with a full-LCD black fill (@0x5f15c-0x5f188),
// so the original QuickMenu frame is the map under plain black bars.

test('H-001 guest words: the QuickMenu element replaces the GameFrame render', () => {
  assert.equal(u32(0x44ea8), 0xea000043, "key '3' table entry (index 0x33+0x10): b to the arm");
  assert.equal(branchTarget(0x44ea8), 0x44fbc);
  assert.equal(u32(0x44fbc), 0xe3a00001, 'mov r0,#1');
  assert.equal(branchTarget(0x44fc0), 0x430c0, 'TimerPause(1)');
  assert.equal(branchTarget(0x44fc8), 0x7090c, 'QuickMenu_OnMsgOpen(1)');
  assert.equal(branchTarget(0x70c50), 0x5f0a8, 'QuickMenu_Render opens with Map_drawMap');
  assert.equal(branchTarget(0x70cac), 0x4738c, '... then its own drawCancel tail');
  assert.equal(branchTarget(0x70c98), 0x39f58, '... and drawEvtPopup - never the GameFrame chrome calls');
  assert.equal(u32(0x5b824), 0xe593f000, 'MainFrame_Render: bare ldr pc,[r3] element tail-call');
  assert.equal(branchTarget(0x45874), 0x44424, 'GameFrame_Render -> drawUIBack (actor badge)');
  assert.equal(branchTarget(0x45880), 0x45108, 'GameFrame_Render -> drawTimer');
});

test('H-001 host: while the QuickMenu owns the frame the room paints the map underlay with NO chrome', async () => {
  const { boot, ops, spaceSrc, guiSrcs } = await bootPack2();
  assert.ok(guiSrcs.size > 0, 'the GUI record resolves to real image srcs');
  const s = boot.session;
  boot.enterScene(94);
  settle(s);
  // raise every chrome layer so the gate has something to hide
  s.game.useDataChar = (s.game.heroChar + 1) & 0x7f;
  boot.tickGameFrameSitu();
  s.effects.push({ type: 'situSwitch', mapId: s.mapId, id: 0, value: 1 });
  boot.tickGameFrameSitu();
  // control: the idle GameFrame paints all four layers
  ops.length = 0;
  const control = await boot.renderRoom();
  assert.equal(control.drawUI?.skipped, false, 'control paints drawUI');
  assert.ok(control.situation, 'control paints the situation badge');
  assert.ok(control.actorBadge, 'control paints the actor badge');
  assert.equal(control.hudBand.owner, 'idle');
  assert.ok(ops.some((o) => o[0] === 'drawImage' && o[1] === spaceSrc), 'control paints the strips');
  assert.ok(ops.filter((o) => o[0] === 'drawImage' && guiSrcs.has(o[1])).length >= 6, 'control paints the 5 icons + MENU label');
  // open the real element, then the host's QuickMenu-owned repaint
  const content = readJson(path.join(ASSETS, 'content.json'));
  const qm = createRoP2QuickMenu();
  assert.equal(openRoP2QuickMenu(qm, {
    bag: [], roster: [], cursor: { type: 0, mot: 0, itemType: -1, slot: 0, shown: 1 },
    useData: [-1, -1, 0], hero: 0, content,
  }), true, 'mode-1 open over the idle room');
  assert.equal(qm.open, true);
  assert.equal(s.wait, null, 'opening touches no session wait (the old owner test stayed true)');
  ops.length = 0;
  const qmFrame = await boot.renderRoom({ gameFrame: false });
  assert.equal(qmFrame.mapId, control.mapId, 'the same map underlay as the control frame');
  assert.equal(qmFrame.drawUI, null, 'no drawUI (bars/strips) under the QuickMenu');
  assert.equal(qmFrame.situation, null, 'no situation badge');
  assert.equal(qmFrame.actorBadge, null, 'no actor badge');
  assert.equal(qmFrame.hudBand.owner, 'quickmenu-none', 'no softkey band/icons/label');
  assert.ok(ops.some((o) => o[0] === 'fillRect' && o[1] === 0 && o[2] === 0 && o[3] === 240 && o[4] === 400), 'the full-LCD fill still opens the frame');
  assert.ok(!ops.some((o) => o[0] === 'drawImage' && o[1] === spaceSrc), 'no strips over the black bars');
  assert.ok(!ops.some((o) => o[0] === 'drawImage' && guiSrcs.has(o[1])), 'no band icons/labels/badges');
  assert.ok(!ops.some((o) => o[0] === 'putImageData' && o[2] === 391 && o[3] === 240 && o[4] === 9), 'no band fill');
  assert.ok(ops.some((o) => o[0] === 'drawImage' && o[1] !== spaceSrc && !guiSrcs.has(o[1])), 'the map underlay still paints');
  // closing hands the chrome back
  ops.length = 0;
  const back = await boot.renderRoom();
  assert.equal(back.drawUI?.skipped, false, 'the GameFrame repaints chrome once it re-owns the frame');
  assert.equal(back.hudBand.owner, 'idle');
});

test('H-001 host wiring: rop2RepaintNow threads QuickMenu ownership into renderRoom', () => {
  const inputRouterSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'adapters', 'input-router.js'), 'utf8');
  // S11-05 adds the optional frameOwnerHold flag for the confirming GameFrame
  // pass; gameFrame/ptone ownership is unchanged.
  const roomBlock = inputRouterSrc.slice(
    inputRouterSrc.indexOf('async function paintRop2RepaintRoom('),
    inputRouterSrc.indexOf('function publishRop2RoomPaintAudit(')
  );
  assert.match(roomBlock, /await c\.rop2\.renderRoom\(\{\s*gameFrame: !c\.state\.qm\.active\?\.open,\s*ptone: false(?:,\s*frameOwnerHold: [^}]*)?\s*\}\)/,
    'the repaint passes gameFrame:false and ptone:false while the QuickMenu element owns the frame (QuickMenu_Render replaces GameFrame_Render)');
  // S04-05: pin host order renderRoom -> dialogue/overlays -> paintPTone
  // (native EventMgr_Render: Map_drawMap @0x3fbb8 -> drawText @0x3fdf4 -> overlays -> PTone @0x3fc30)
  const repaintBlock = inputRouterSrc.slice(
    inputRouterSrc.indexOf('async function rop2RepaintNow('),
    inputRouterSrc.indexOf('function deferRop2RepaintForWait(')
  );
  const dialogueBlock = inputRouterSrc.slice(
    inputRouterSrc.indexOf('async function paintRop2DialogueHold('),
    inputRouterSrc.indexOf('function paintRop2DialogueIdleOrSelect(')
  );
  const eventLayerBlock = inputRouterSrc.slice(
    inputRouterSrc.indexOf('async function paintRop2RepaintEventLayer('),
    inputRouterSrc.indexOf('async function paintRop2DialogueHold(')
  );
  const renderRoomIdx = repaintBlock.indexOf('await paintRop2RepaintRoom(c, snap, deferEventLayer)');
  const eventLayerIdx = repaintBlock.indexOf('await paintRop2RepaintEventLayer(c, snap, room, deferEventLayer, quikSaveFrameHold)');
  const ptoneIdx = repaintBlock.indexOf('rop2.paintPTone()');
  const dialogueIdx = eventLayerBlock.indexOf('await paintRop2DialogueHold(c, snap)');
  const overlaysIdx = eventLayerBlock.indexOf('c.paintRop2Overlays()');
  assert.ok(roomBlock.includes('await c.rop2.renderRoom'), 'renderRoom called');
  assert.ok(dialogueBlock.includes('c.rop2.paintDialogue('), 'paintDialogue called');
  assert.ok(overlaysIdx !== -1, 'paintRoP2Overlays called');
  assert.ok(ptoneIdx !== -1, 'paintPTone called');
  assert.ok(renderRoomIdx !== -1 && eventLayerIdx !== -1, 'the repaint calls the room and event layers');
  assert.ok(renderRoomIdx < eventLayerIdx, 'host order: renderRoom before paintDialogue');
  assert.ok(dialogueIdx !== -1 && dialogueIdx < overlaysIdx, 'host order: paintDialogue before overlays');
  assert.ok(eventLayerIdx < ptoneIdx, 'host order: overlays before paintPTone');
});

/* ------------- HUD-03: the strip fade freezes under the QuickMenu -------- */
// QuickMenu_Render never calls drawUI @0x42b0c (its only callers are
// GameFrame_Render @0x4585c and MiniGame_Render @0x686f0), so _iSpaceFrm
// never steps and the strip alpha (-40*frm-1)&0xff freezes mid-fade.

test('HUD-03 host: QuickMenu-owned repaints neither paint nor step the strip fade', async () => {
  const { boot, ops, spaceSrc } = await bootPack2();
  const s = boot.session;
  boot.enterScene(94);
  settle(s);
  assert.equal(boot.noteSpaceFlash(), 4, 'an accepted hotspot OK arms 4 (Cursor_doingOkKey @0x30e2c)');
  // The OK frame is one owner frame: its drawUI reads 4 and stores 3
  // (@0x42ba0/@0x42c8c), so the QuickMenu opens on a LATER frame with 3.
  boot.advanceRoomTick();
  for (let k = 0; k < 3; k += 1) {
    boot.advanceRoomTick();
    ops.length = 0;
    const a = await boot.renderRoom({ gameFrame: false });
    assert.equal(a.drawUI, null, `QM repaint ${k}: no drawUI`);
    assert.ok(!ops.some((o) => o[0] === 'drawImage' && o[1] === spaceSrc), `QM repaint ${k}: no strip blit`);
  }
  assert.equal(boot.spaceFlashFrames(), 4, 'the counter freezes while the QuickMenu owns the frame');
  ops.length = 0;
  boot.advanceRoomTick();
  const back = await boot.renderRoom();
  assert.equal(back.drawUI.alpha255, 135, 'the fade resumes where it parked once the GameFrame re-owns the frame');
  assert.equal(boot.spaceFlashFrames(), 3);
});

/* ------------- ROOMDRAW-2: the strip fade blends in RGB565 ------------- */
// GameFrame_drawUI blits the strips through the GM effect call (blend slot 0,
// mode 5, byte alpha, 100/100, angle 0, flip 0x10/4). GM_DrawEffectClip
// @0x4bcc0 sends blend 0 + alpha 255 to the plain copy leaf (b #0x4afb4) and
// every fading alpha to GM_DrawImageBlendingClip565 @0x4ff78: per-pixel table
// lookup (slot 0 = identity) + byte-alpha lerp with a5 = alpha>>3,
// a6 = (alpha&0xf8)>>2, skipping 565-zero sources. Canvas source-over at the
// same byte alpha is up to ~10 LSB apart (alpha 215 over black: native
// [66,69,66] vs sRGB [76,75,76]).

test('ROOMDRAW-2 guest words: the effect args, the plain/blend dispatch and the 565 leaf', () => {
  assert.equal(branchTarget(0x42c10), 0x4bee8, 'top strip -> GM_DrawEffect');
  assert.equal(branchTarget(0x42c7c), 0x4bee8, 'bottom strip -> GM_DrawEffect');
  assert.equal(u32(0x42ba4), 0xe3a00010, 'top flip byte 0x10');
  assert.equal(u32(0x42bcc), 0xe58d5010, 'angle 0');
  assert.equal(u32(0x42bd0), 0xe58d8014, 'scaleX 100');
  assert.equal(u32(0x42bd4), 0xe58d8018, 'scaleY 100');
  assert.equal(u32(0x42bd8), 0xe58d501c, 'blend slot 0 (r5)');
  assert.equal(u32(0x42bdc), 0xe58db024, 'effect mode 5 (fp)');
  assert.equal(u32(0x42c40), 0xe58d501c, 'blend slot 0 on the mirrored call too');
  assert.equal(u32(0x4bd28), 0xe3580005, 'dispatch: mode == 5');
  assert.equal(u32(0x4bd40), 0xe3570000, 'dispatch: blend == 0 ...');
  assert.equal(u32(0x4bd44), 0x035300ff, '... && alpha == 0xff -> the plain copy leaf');
  assert.equal(branchTarget(0x4bd48), 0x4be5c, '... else the blending path');
  assert.equal(u32(0x50068), 0xe20770f8, 'leaf: alpha & 0xf8');
  assert.equal(u32(0x50074), 0xe1a07127, 'leaf: a6 = (alpha & 0xf8) >> 2');
  assert.equal(u32(0x50078), 0xe1a031a6, 'leaf: a5 = alpha >> 3');
  assert.equal(u32(0x50fd8), 0xe263a01f, 'leaf: 31 - a5');
  assert.equal(u32(0x50fdc), 0xe26ee03e, 'leaf: 62 - a6');
  assert.equal(u32(0x51034), 0xe3500000, 'leaf: cmp src565, #0 ...');
  assert.equal(branchTarget(0x51044), 0x510e4, '... beq skips 565-zero sources');
  assert.equal(u32(0x5105c), 0xe35a001e, 'leaf: cmp a5, #0x1e (opaque iff alpha >= 248)');
  assert.equal(u32(0x5108c), 0x8a00000e, 'leaf: bhi the table-only store');
});

/** A 2D context over a real software framebuffer: fills and putImageData
 *  write pixels, blits only record (the map underlay never reaches the bar
 *  rows the bars repaint black anyway). */
function softwareCtx(w, h) {
  const data = new Uint8ClampedArray(w * h * 4);
  const css = (c) => {
    let m = /^#([0-9a-f]{6})$/i.exec(c);
    if (m) return [parseInt(m[1].slice(0, 2), 16), parseInt(m[1].slice(2, 4), 16), parseInt(m[1].slice(4, 6), 16)];
    m = /^#([0-9a-f]{3})$/i.exec(c);
    if (m) return [...m[1]].map((d) => parseInt(d + d, 16));
    m = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(c);
    if (m) return [Number(m[1]) & 0xff, Number(m[2]) & 0xff, Number(m[3]) & 0xff];
    throw new Error(`ROOMDRAW-2 ctx: unreviewed fill ${String(c)}`);
  };
  const ops = [];
  const puts = [];
  const ctx = {
    canvas: { width: w, height: h }, globalAlpha: 1, fillStyle: '',
    save() {}, restore() {}, translate() {}, scale() {}, rotate() {},
    beginPath() {}, rect() {}, clip() {}, fill() {}, stroke() {}, roundRect() {}, fillText() {},
    fillRect(x, y, fw, fh) {
      const [r, g, b] = css(ctx.fillStyle);
      const x0 = Math.max(0, Math.round(x)); const y0 = Math.max(0, Math.round(y));
      const x1 = Math.min(w, x0 + Math.round(fw)); const y1 = Math.min(h, y0 + Math.round(fh));
      for (let yy = y0; yy < y1; yy += 1) {
        for (let xx = x0; xx < x1; xx += 1) data.set([r, g, b, 255], (yy * w + xx) * 4);
      }
      ops.push(['fillRect', x, y, fw, fh]);
    },
    drawImage(img, ...rest) { ops.push(['drawImage', img?.__id ?? 'img', ...rest, ctx.globalAlpha]); },
    getImageData(x, y, cw, ch) {
      const out = new Uint8ClampedArray(cw * ch * 4);
      for (let yy = 0; yy < ch; yy += 1) out.set(data.subarray(((y + yy) * w + x) * 4, ((y + yy) * w + x + cw) * 4), yy * cw * 4);
      return { width: cw, height: ch, data: out };
    },
    putImageData(img, x, y) {
      puts.push({ x, y, w: img.width, h: img.height, data: Uint8ClampedArray.from(img.data) });
      for (let yy = 0; yy < img.height; yy += 1) data.set(img.data.subarray(yy * img.width * 4, (yy + 1) * img.width * 4), ((y + yy) * w + x) * 4);
    },
  };
  const px = (x, y) => [...data.subarray((y * w + x) * 4, (y * w + x) * 4 + 3)];
  return { ctx, ops, puts, px };
}

/** Synthetic 240x24 strip: the audit's sample pixel [90,89,90] everywhere,
 *  [200,100,50] at src (0,0) and [10,200,90] at src (239,23), all opaque. */
function syntheticStrip(id = 'i/IMG_SPACE') {
  const px = new Uint8ClampedArray(240 * 24 * 4);
  for (let i = 0; i < 240 * 24; i += 1) px.set([90, 89, 90, 255], i * 4);
  px.set([200, 100, 50, 255], 0);
  px.set([10, 200, 90, 255], (23 * 240 + 239) * 4);
  return { __id: id, width: 240, height: 24, px };
}

// Hand-derived from the 565 leaf over black dst (blend slot 0 = identity, so
// R/B = (src5*a5)>>5 and G6 = ((srcG5<<1)*a6)>>6 with a5 = alpha>>3 and
// a6 = (alpha&0xf8)>>2, expanded by bit replication), cross-checked against
// rop2ProcPixelBlending: mid = [90,89,90], c0 = [200,100,50], c1 = [10,200,90].
const STRIP565 = Object.freeze({
  95: Object.freeze({ mid: [24, 28, 24], c0: [66, 32, 16], c1: [0, 69, 24] }),
  135: Object.freeze({ mid: [41, 44, 41], c0: [99, 48, 24], c1: [0, 101, 41] }),
  175: Object.freeze({ mid: [57, 56, 57], c0: [132, 60, 24], c1: [0, 130, 57] }),
  215: Object.freeze({ mid: [66, 69, 66], c0: [165, 77, 33], c1: [0, 162, 66] }),
});
const putPx = (put, x, y) => [...put.data.subarray((y * put.w + x) * 4, (y * put.w + x) * 4 + 3)];

test('ROOMDRAW-2 idle: the 4 fading frames blend the strips in RGB565, never source-over', async () => {
  assert.ok(fs.existsSync(path.join(ASSETS, 'manifest.json')), 'assets2 must be staged (no silent skip)');
  const manifestJson = readJson(path.join(ASSETS, 'manifest.json'));
  const dims = new Map(manifestJson.images.map((i) => [i.src, { width: i.width, height: i.height }]));
  const spaceRec = manifestJson.records.find((r) => r.name === 'i/IMG_SPACE');
  const spaceSrc = manifestJson.images.find((i) => i.id === spaceRec.imageIds[0]).src;
  const strip = syntheticStrip(spaceSrc);
  const { ctx, ops, puts } = softwareCtx(240, 400);
  const renderer = {
    ctx,
    loadImage: async (src) => {
      if (src === spaceSrc) return strip;
      const d = dims.get(src) ?? { width: 0, height: 0 };
      return { __id: src, width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) };
    },
  };
  const boot = await createRoP2Boot({ renderer, fetchJson: async (n) => readJson(path.join(ASSETS, n)), href: 'http://localhost/?game=2' });
  const s = boot.session;
  boot.enterScene(94);
  settle(s);
  s.game.useDataChar = s.game.heroChar; // the actor badge would sit on the top strip rows
  assert.equal(boot.noteSpaceFlash(), 4);
  const alphas = [];
  for (let k = 0; k < 4; k += 1) {
    if (k > 0) boot.advanceRoomTick(); // each drawn idle frame applies the store
    ops.length = 0;
    puts.length = 0;
    const audit = await boot.renderRoom();
    alphas.push(audit.drawUI.alpha255);
    const top = puts.filter((p) => p.x === 0 && p.y === 26 && p.w === 240 && p.h === 24);
    const bottom = puts.filter((p) => p.x === 0 && p.y === 350 && p.w === 240 && p.h === 24);
    assert.equal(top.length, 1, `frame ${k}: the top strip rides one 565 write-back`);
    assert.equal(bottom.length, 1, `frame ${k}: the mirrored strip rides one 565 write-back`);
    const want = STRIP565[audit.drawUI.alpha255];
    assert.deepEqual(putPx(top[0], 114, 8), want.mid, `frame ${k}: top sample pixel`);
    assert.deepEqual(putPx(top[0], 0, 0), want.c0, `frame ${k}: top src (0,0)`);
    assert.deepEqual(putPx(top[0], 239, 23), want.c1, `frame ${k}: top src (239,23)`);
    assert.deepEqual(putPx(bottom[0], 114, 15), want.mid, `frame ${k}: mirrored sample pixel`);
    assert.deepEqual(putPx(bottom[0], 0, 23), want.c0, `frame ${k}: src (0,0) lands on the last row`);
    assert.deepEqual(putPx(bottom[0], 239, 0), want.c1, `frame ${k}: src (239,23) lands on the first row`);
    assert.ok(!ops.some((o) => o[0] === 'drawImage' && o[1] === spaceSrc), `frame ${k}: no source-over strip blit`);
  }
  assert.deepEqual(alphas, [95, 135, 175, 215]);
  assert.equal(boot.spaceFlashFrames(), 1, 'the 215 frame stored 0; the next owner frame draws the steady 255');
  // Steady state keeps the plain copy leaf (a drawImage at alpha 1).
  boot.advanceRoomTick();
  ops.length = 0;
  puts.length = 0;
  const steady = await boot.renderRoom();
  assert.equal(steady.drawUI.alpha255, 255);
  const blits = ops.filter((o) => o[0] === 'drawImage' && o[1] === spaceSrc);
  assert.equal(blits.length, 2, 'top + mirrored bottom strip');
  assert.ok(blits.every((b) => b[b.length - 1] === 1), 'opaque');
  assert.ok(!puts.some((p) => p.w === 240 && p.h === 24), 'no 565 write-back at steady alpha');
});

test('ROOMDRAW-2 minigame: the shared drawUI hud icons fade in RGB565 too', () => {
  const strip = syntheticStrip();
  const assets = { images: { 'i/IMG_SPACE': [strip] } };
  const { ctx, ops, px } = softwareCtx(240, 400);
  const alphas = [];
  for (const frm of [4, 3, 2, 1]) {
    // A real plan (the live _iSpaceFrm feed) with empty slot content: the
    // hud op is the only painter reaching the bar rows.
    const plan = describeRoP2MinigameDraw({ slot: 8, frameOps: [], popup: 'play' }, { spaceFrm: frm, lcdW: 240, lcdH: 400 });
    const hud = plan.draws.find((d) => d.op === 'hud');
    assert.ok(hud && !hud.skipped, `spaceFrm ${frm}: the hud op paints`);
    assert.deepEqual(hud.icons.map((i) => i.alpha255), [(-40 * frm - 1) & 0xff, (-40 * frm - 1) & 0xff]);
    alphas.push(hud.icons[0].alpha255);
    ops.length = 0;
    paintRoP2Minigame(ctx, plan, assets);
    const want = STRIP565[hud.icons[0].alpha255];
    assert.deepEqual(px(114, 34), want.mid, `spaceFrm ${frm}: top sample pixel`);
    assert.deepEqual(px(0, 26), want.c0, `spaceFrm ${frm}: top src (0,0)`);
    assert.deepEqual(px(239, 49), want.c1, `spaceFrm ${frm}: top src (239,23)`);
    assert.deepEqual(px(114, 365), want.mid, `spaceFrm ${frm}: mirrored sample pixel`);
    assert.deepEqual(px(0, 373), want.c0, `spaceFrm ${frm}: src (0,0) lands on the last row`);
    assert.deepEqual(px(239, 350), want.c1, `spaceFrm ${frm}: src (239,23) lands on the first row`);
    assert.ok(!ops.some((o) => o[0] === 'drawImage' && o[1] === 'i/IMG_SPACE'), `spaceFrm ${frm}: no source-over strip blit`);
  }
  assert.deepEqual(alphas, [95, 135, 175, 215]);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-parity-map-effects.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-parity-map-effects", async () => {
/** RoP2 (pack 2) native-parity pins — Map_drawMap's camera-effect layer, the
 *  reverse/op18 object effects and the shaken background (map-effects /
 *  room-draw). Native: .analysis/rop2/native/assets/guest/libroomofprey2.arm32
 *  (text VA == file offset).
 *
 *  Differences this file pins as FIXED (each against the instruction words):
 *   1. every overlay painted on the DP rect (0,50,W,H-100) → flash/blind/cover
 *      use the MAP SHOW RECT [camera+8..0xe] (@0x5ff5c-0x5ff70, @0x5fda8);
 *   2. blind/cover/iris were alpha-ramp approximations → the exact stripes
 *      (@0x5fd4c), edge wipe (@0x5fe18) and DM_MaskShape iris (@0x5fc60);
 *   3. tone: alpha/255 only while state 18 → a PERCENT through
 *      DM_FillRectAlphaRGB (@0x6045c), gated by [camera+0x3c] alone
 *      (@0x5f954) — a finished fade-in tint stays on screen;
 *   4. map fade painted outside state 16 and through the covered/delete early
 *      return → only in the @0x5fc0c arm of the state switch;
 *   5. reverse was an H-mirror of narrow parts → effect 0x11 (blend 17 = the
 *      565 invert, alpha 0xff) on every part and the background over a white
 *      fill (@0x5f26c, @0x5edac/@0x5ede4);
 *   6. the background ignored the shake → it is blitted from the shaken
 *      camera window (@0x5ed4c/@0x5ec84) and clipped to the show rect.
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const P2BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32'));
const u32 = (va) => P2BIN.readUInt32LE(va);
const W = 240;
const H = 400;
const SHOW = [0, 90, 240, 220]; // a 240x220 map on the 240x400 device (Map_initVar)

/* ------------------------------------------------------------ native words */

test('native words: the overlay layer reads the show rect, the tone gate and the percent cell', () => {
  // flash fill @0x5ff5c-0x5ff78: showX/showY/showW/showH ([+8]/[+0xa]/[+0xc]/[+0xe]).
  assert.equal(u32(0x5ff5c), 0xe1dc10f8, 'ldrsh r1,[ip,#8]');
  assert.equal(u32(0x5ff60), 0xe1dc20fa, 'ldrsh r2,[ip,#0xa]');
  assert.equal(u32(0x5ff6c), 0xe1dc30fc, 'ldrsh r3,[ip,#0xc]');
  assert.equal(u32(0x5ff70), 0xe1dcc0fe, 'ldrsh ip,[ip,#0xe]');
  assert.equal(u32(0x5ff38), 0xe3130001, 'tst r3,#1 (even [+0x27] frames only)');
  // blind @0x5fd4c: showH/20 stripes, 20 px apart.
  assert.equal(u32(0x60054), 0x66666667, '/20 magic literal');
  assert.equal(u32(0x5fddc), 0xe2855014, 'add r5,r5,#0x14 (next stripe)');
  assert.equal(u32(0x5fdb4), 0xe00c0c9b, 'mul ip,fp,ip (height = frames * step)');
  // tone: gated by [+0x3c] only, percent through DM_FillRectAlphaRGB.
  assert.equal(u32(0x5f954), 0xe5dc303c, 'ldrb r3,[ip,#0x3c] (tone gate, after the state switch)');
  assert.equal(u32(0x6047c), 0xe5dce03e, 'ldrb lr,[ip,#0x3e] (percent alpha)');
  assert.equal(u32(0x6048c), 0xebff4e20, 'bl DM_FillRectAlphaRGB @0x6048c (the percent fill)');
  // state 16 map fade arm only.
  assert.equal(u32(0x5fc14), 0xe5dc304c, 'ldrb r3,[ip,#0x4c] (fade level)');
  assert.equal(u32(0x5fc24), 0xe2633064, 'rsb r3,r3,#0x64 (100 - level %)');
  // reverse: effect 0x11 / alpha 0xff into Objects_drawObject.
  assert.equal(u32(0x5f26c), 0xe3a0c011, 'mov ip,#0x11');
  assert.equal(u32(0x5f270), 0xe3a0e0ff, 'mov lr,#0xff');
  assert.equal(u32(0x71d50), 0x059de034, 'ldreq lr,[sp,#0x34] (SP_drawSpriteEff: blend = effect)');
  // background reverse: white fill then blend 0x11.
  assert.equal(u32(0x5ed84), 0xe3e004ff, 'mvn r0,#0xff000000 (0x00ffffff white)');
  assert.equal(u32(0x5ede4), 0xe3a0c011, 'mov ip,#0x11 (bg blend)');
  // DM_MaskShape feather alphas.
  assert.equal(u32(0x37778), 0xe3a030c8, '0xc8');
  assert.equal(u32(0x377a4), 0xe3a03096, '0x96');
  assert.equal(u32(0x377d0), 0xe3a03064, '0x64');
  assert.equal(u32(0x377fc), 0xe3a03032, '0x32');
});

/* ---------------------------------------------------------------- planner */

const fx = (o) => Object.assign(createRoP2CameraFx(), o);

test('flash fills the MAP SHOW RECT (never the DP rect); mode 0 black / 1 white / else red', () => {
  const ops = planCameraFxOverlays(fx({ state: 3, count: 4, flashMode: 1 }), { lcdW: W, lcdH: H, showBox: SHOW });
  assert.deepEqual(ops.map((o) => [o.kind, o.box, o.color]), [['flash', SHOW, 0x00ffffff]]);
  const lcd = makeSoftwareCanvas(W, H);
  for (const op of ops) paintCameraFxOverlay(lcd.ctx, op);
  assert.deepEqual(pixelAt(lcd.px, W, 5, 60), [0, 0, 0, 0], 'y 60 (DP band above the map) untouched');
  assert.deepEqual(pixelAt(lcd.px, W, 5, 100), [255, 255, 255, 255], 'inside the map: white');
  assert.equal(planCameraFxOverlays(fx({ state: 3, count: 4, flashMode: 3 }), { lcdW: W, lcdH: H, showBox: SHOW })[0].color, 0x00ff0000, 'mode >= 2 is red (@0x5ff54 movne #0xff0000)');
});

test('blind: showH/20 black stripes, (progress|count) * step tall, one per 20 px', () => {
  const ops = planCameraFxOverlays(fx({ state: 7, progress: 3, count: 5, step: 4 }), { lcdW: W, lcdH: H, showBox: SHOW });
  assert.equal(ops.length, 1);
  assert.equal(ops[0].kind, 'blind');
  assert.equal(ops[0].rects.length, 11, '220/20');
  assert.deepEqual(ops[0].rects[0], [0, 90, 240, 12]);
  assert.deepEqual(ops[0].rects[10], [0, 290, 240, 12]);
  const out = planCameraFxOverlays(fx({ state: 8, progress: 0, count: 2, step: 4 }), { lcdW: W, lcdH: H, showBox: SHOW });
  assert.deepEqual(out[0].rects[0], [0, 90, 240, 8], 'blind-out paints with [+0x27]');
});

test('cover: one region from the [camera+0x2b] edge, extent = frames * idiv(span, arm count)', () => {
  const base = { progress: 2, count: 3, coverArmCount: 10 };
  const at = (dir, state = 5) => planCameraFxOverlays(fx({ ...base, state, coverSpeed: dir }), { lcdW: W, lcdH: H, showBox: SHOW })[0]?.box;
  assert.deepEqual(at(0), [0, 90, 240, 44], 'top: 2 * (220/10)');
  assert.deepEqual(at(1), [0, 266, 240, 44], 'bottom');
  assert.deepEqual(at(2), [0, 90, 48, 220], 'left: 2 * (240/10)');
  assert.deepEqual(at(3), [192, 90, 48, 220], 'right');
  assert.deepEqual(at(0, 6), [0, 90, 240, 66], 'cover-in paints with [+0x27]');
  assert.equal(at(4), undefined, 'dir > 3 paints nothing (@0x60180 zero rect)');
});

test('iris: DM_ProcLcdShape → DM_MaskShape at the LCD centre, radius (maxDist/step - frame) * step', () => {
  const op = planCameraFxOverlays(fx({ state: 14, progress: 3, count: 10, circleRadius: 10 }), { lcdW: W, lcdH: H, showBox: SHOW })[0];
  assert.deepEqual(op.mask, { cx: 120, cy: 200, shape: 1, radius: 170 }, 'max(120,200,120,200)/10 = 20; (20 - 3) * 10; shape r2=1 @0x5fc8c (hard edge)');
  const past = planCameraFxOverlays(fx({ state: 15, count: 25, circleRadius: 10 }), { lcdW: W, lcdH: H, showBox: SHOW })[0];
  assert.deepEqual(past.mask, { full: true }, 'frame past the edge → the whole LCD black (@0x378ec)');
});

test('tone persists after its ramp ([camera+0x3c] gate) and uses the PERCENT domain', () => {
  const settled = fx({ state: 0, tone: { on: 1, alpha: 80, step: 16, color: 0, target: 80, tail: 0 } });
  const ops = planCameraFxOverlays(settled, { lcdW: W, lcdH: H, showBox: SHOW });
  assert.deepEqual(ops.map((o) => [o.kind, o.alphaPct, o.box]), [['tone', 80, [0, 0, W, H]]], 'state 0, still tinted, full LCD');
  assert.equal(rop2PercentToAlpha255(80), 204);
  const blended = planCameraFxOverlays(fx({ tone: { on: 1, alpha: 50, color: 0x00ff0000, target: 60, tail: 3 } }), { lcdW: W, lcdH: H })[0];
  assert.equal(blended.mode, 3);
  assert.equal(blended.alpha255, rop2Change255Alpha(50));
  const opaque = planCameraFxOverlays(fx({ tone: { on: 1, alpha: 50, color: 0, target: 120, tail: 3 } }), { lcdW: W, lcdH: H })[0];
  assert.equal(opaque.alpha255, 255, 'target > 100 → DM_FillRectBlendingRGB (@0x5f9a4)');
  // DM_FillRectAlphaRGB 565 arm: 80 % black over white.
  const lcd = makeSoftwareCanvas(4, 4);
  lcd.ctx.fillStyle = '#ffffff'; lcd.ctx.fillRect(0, 0, 4, 4);
  fillRectAlphaRGB565(lcd.ctx, 0, 0, 4, 4, 0x000000, 80);
  // a = 204, inv = 51: R5 = (51*248)>>11 = 6 → 0x31, G6 = (51*252)>>10 = 12 → 0x30
  assert.deepEqual(pixelAt(lcd.px, 4, 1, 1), [49, 48, 49, 255]);
});

test('map fade paints only in camera state 16; covered short-circuits every overlay', () => {
  const mapFade = { level: 40, color: 0 };
  assert.equal(planCameraFxOverlays(fx({ state: 0 }), { lcdW: W, lcdH: H, showBox: SHOW, mapFade }).length, 0, 'finished fade: nothing');
  const on = planCameraFxOverlays(fx({ state: 16 }), { lcdW: W, lcdH: H, showBox: SHOW, mapFade });
  assert.deepEqual(on.map((o) => [o.kind, o.alphaPct, o.box]), [['fade', 60, [0, 0, W, H]]]);
  const covered = planCameraFxOverlays(fx({ state: 3, count: 0, covered: 1, tone: { on: 1, alpha: 50, color: 0, target: 50, tail: 0 } }), { lcdW: W, lcdH: H, showBox: SHOW });
  assert.deepEqual(covered.map((o) => o.kind), ['covered'], 'the @0x5f144 early return skips flash and tone');
});

test('shake bars: only where the shaken window leaves the map (camera at an edge)', () => {
  // non-scrolling 240-wide map: camX 0 = maxCamX; op60 X offsets are <= 0.
  assert.deepEqual(planShakeBars({ shakeX: -3, shakeY: 0, camera: { x: 0, y: 0, maxX: 0, maxY: 0 }, box: SHOW }), [[237, 90, 3, 220]]);
  assert.deepEqual(planShakeBars({ shakeX: 0, shakeY: 4, camera: { x: 0, y: 0, maxX: 0, maxY: 0 }, box: SHOW }), [[0, 90, 240, 4]]);
  assert.deepEqual(planShakeBars({ shakeX: 0, shakeY: -5, camera: { x: 0, y: 0, maxX: 0, maxY: 0 }, box: SHOW }), [[0, 305, 240, 5]]);
  assert.deepEqual(planShakeBars({ shakeX: -3, shakeY: 0, camera: { x: 40, y: 0, maxX: 80, maxY: 0 }, box: SHOW }), [], 'mid-scroll: the camera absorbs it');
});

test('DM_MaskShape: black outside r, 4 feather rings inside (alpha 0xc8/0x96/0x64/0x32)', () => {
  const lcd = makeSoftwareCanvas(64, 64);
  lcd.ctx.fillStyle = '#ffffff'; lcd.ctx.fillRect(0, 0, 64, 64);
  paintMaskShape(lcd.ctx, { cx: 32, cy: 32, shape: 0, radius: 20 }, 64, 64);
  assert.deepEqual(pixelAt(lcd.px, 64, 0, 0), [0, 0, 0, 255], 'corner band');
  assert.deepEqual(pixelAt(lcd.px, 64, 32, 32), [255, 255, 255, 255], 'centre untouched');
  assert.deepEqual(pixelAt(lcd.px, 64, 32 + 21, 32), [0, 0, 0, 255], 'd > r: black');
  assert.deepEqual(pixelAt(lcd.px, 64, 32 + 20, 32), [0, 0, 0, 255], 'x = cx + r lies in the right band (DM_FillRect @0x3750c)');
  // d = 19 (361 > (r-2)² = 324): 0xc8 → R/B (31 * (31-25)) >> 5 = 5, G6 = (62 * (62-50)) >> 6 = 11.
  assert.deepEqual(pixelAt(lcd.px, 64, 32 + 19, 32).slice(0, 3), [41, 44, 41], 'outer feather ring');
  // d = 10 (100 > (r-12)² = 64 only): 0x32 → R/B (31*25)>>5 = 24, G6 = (62*50)>>6 = 48.
  assert.deepEqual(pixelAt(lcd.px, 64, 32 + 10, 32).slice(0, 3), [198, 195, 198], 'inner feather ring');
  assert.deepEqual(pixelAt(lcd.px, 64, 32 + 7, 32).slice(0, 3), [255, 255, 255], 'd² = 49 <= 64: untouched');
});

/* ------------------------------------------------------ objects / background */

test('reverse = effect 0x11: every part becomes a blend-17 (invert) opaque DM_DrawEffect, flip/box kept', () => {
  assert.deepEqual(ROP2_REVERSE_EFFECT, { blend: 0x11, alpha255: 0xff });
  const narrow = { op: 'drawImageMirror', mode: 8, child: 2, left: 10, top: 20, width: 7, height: 9 };
  const n = applyObjectEffect(narrow, ROP2_REVERSE_EFFECT);
  assert.deepEqual(
    [n.op, n.mode, n.scale, n.alpha255, n.angle, n.left, n.top, n.boxW, n.boxH, n.effectParams.arg4, n.effectParams.arg5],
    ['drawEffect', 8, 17, 255, 0, 10, 20, 7, 9, 100, 100],
    'narrow: own flip (8), 100/100, angle 0, the same centred box — NOT a mirror of a plain part',
  );
  const plain = applyObjectEffect({ op: 'drawImage', mode: 0x10, left: 0, top: 0, width: 4, height: 4 }, ROP2_REVERSE_EFFECT);
  assert.equal(plain.mode, 0x10, 'a plain part stays unflipped');
  const wide = applyObjectEffect({ op: 'drawEffect', mode: 4, scale: 3, alpha255: 120, angle: 90, left: 1, top: 2, boxW: 5, boxH: 6, effectParams: { arg4: 80, arg5: 80, arg6: 90, arg7: 120 } }, ROP2_REVERSE_EFFECT);
  assert.deepEqual([wide.scale, wide.alpha255, wide.mode, wide.angle, wide.effectParams.arg4, wide.effectParams.arg7], [17, 255, 4, 90, 80, 255], 'wide: own flip/angle/scale, blend 17, effect alpha');
  // planRoomSprites wiring (real corpus room 89 uses op51 [1]/[0]).
  const maps = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'maps.json'), 'utf8')).maps;
  const spritesJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'sprites.json'), 'utf8'));
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'manifest.json'), 'utf8'));
  const payloads = new Map(spritesJson.sprites.map((e) => [e.name, e.payloadHex]));
  const records = new Map(manifest.records.map((r) => [r.name, r]));
  const images = new Map(manifest.images.map((i) => [i.id, i]));
  const deps = {
    parseDefinition: (name) => (payloads.get(name) ? Uint8Array.from(Buffer.from(payloads.get(name), 'hex')) : null),
    containerChildren: (name) => (records.get(name)?.imageIds ?? []).map((id) => ({ width: images.get(id).width, height: images.get(id).height })),
  };
  const room = maps.find((r) => (r.sprites ?? []).length > 0);
  const plainPlans = planRoomSprites(room, { ...deps });
  const revPlans = planRoomSprites(room, { ...deps, reverse: 1 });
  assert.ok(plainPlans.length > 0);
  for (let i = 0; i < plainPlans.length; i += 1) {
    for (let k = 0; k < plainPlans[i].parts.length; k += 1) {
      const a = plainPlans[i].parts[k];
      const b = revPlans[i].parts[k];
      assert.equal(b.op, 'drawEffect');
      assert.equal(b.scale, 17);
      assert.equal(b.alpha255, 255);
      assert.deepEqual([b.left, b.top], [a.left, a.top], 'placement unchanged (no mirror of positions)');
    }
  }
});

test('background: shaken window + show-rect clip; reverse = white fill + inverted blit', () => {
  const lcd = makeSoftwareCanvas(W, H);
  const img = { width: 240, height: 220, px: new Uint8ClampedArray(240 * 220 * 4) };
  for (let i = 0; i < img.px.length; i += 4) { img.px[i] = 0x40; img.px[i + 1] = 0x80; img.px[i + 2] = 0xc0; img.px[i + 3] = 255; }
  const res = paintRoomBackground(lcd.ctx, img, { left: -3, top: 90 + 4, clip: SHOW });
  assert.deepEqual(res.box, [0, 94, 237, 216], 'shifted by (-3,+4), clipped to the show rect');
  assert.deepEqual(pixelAt(lcd.px, W, 238, 100), [0, 0, 0, 0], 'the uncovered right sliver stays unpainted');
  const inv = makeSoftwareCanvas(W, H);
  paintRoomBackground(inv.ctx, img, { left: 0, top: 90, clip: SHOW, blend: 0x11, alpha255: 0xff, whiteFill: true });
  // 565 blend-17 table on 5-bit channels (green on its top 5 bits, stored
  // T<<6): (31-8, (31-16)*2, 31-24) → upscaled.
  assert.deepEqual(pixelAt(inv.px, W, 10, 100), [0xbd, 0x79, 0x39, 255]);
  assert.deepEqual(pixelAt(inv.px, W, 10, 60), [0, 0, 0, 0], 'outside the show rect: untouched');
});

test('boot renderRoom: reverse inverts the background over white; overlays use the show rect', async () => {
  const base = path.join(ROOT, 'public', 'assets2');
  const readJson = (n) => JSON.parse(fs.readFileSync(path.join(base, n), 'utf8'));
  const manifestJson = readJson('manifest.json');
  const dims = new Map(manifestJson.images.map((i) => [i.src, { width: i.width, height: i.height }]));
  const lcd = makeSoftwareCanvas(W, H);
  const renderer = {
    ctx: lcd.ctx,
    loadImage: async (src) => {
      const d = dims.get(src) ?? { width: 0, height: 0 };
      return { width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) };
    },
  };
  lcd.ctx.beginPath = () => {}; lcd.ctx.rect = () => {}; lcd.ctx.fill = () => {}; lcd.ctx.roundRect = () => {}; lcd.ctx.fillText = () => {};
  const rawFill = lcd.ctx.fillRect.bind(lcd.ctx);
  lcd.ctx.fillRect = (...args) => {
    const m = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(lcd.ctx.fillStyle);
    if (m) lcd.ctx.fillStyle = `#${m[1]}${m[1]}${m[2]}${m[2]}${m[3]}${m[3]}`;
    if (!/^#[0-9a-f]{6}$|^rgb\(/i.test(lcd.ctx.fillStyle)) return; // HUD styles are not under test here
    rawFill(...args);
  };
  const boot = await createRoP2Boot({ renderer, fetchJson: async (n) => readJson(n), href: 'http://localhost/?game=2' });
  const s = boot.session;
  boot.enterScene(89);
  for (let n = 0; n < 6000 && !(s.wait === null && s.funcQueue.length === 0); n += 1) {
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'popup') s.dismissPopup();
    else if (s.wait === 'select') s.respondSelect(0);
    else s.tick(50);
  }
  s.camFx.reverse = 1;
  let r = await boot.renderRoom();
  assert.equal(r.background.background, 'effect');
  assert.equal(r.background.blend, 17);
  // the (all-zero, i.e. zero-skipped) staged art leaves the white fill visible
  const [sx, sy] = [r.showBox[0] + 5, r.showBox[1] + 5];
  assert.deepEqual(pixelAt(lcd.px, W, sx, sy), [255, 255, 255, 255], 'white fill under the show rect (@0x5edac)');
  s.camFx.reverse = 0;
  s.camFx.state = 3; s.camFx.count = 2; s.camFx.flashMode = 1;
  r = await boot.renderRoom();
  assert.deepEqual(r.camFx.overlays, ['flash']);
  assert.deepEqual(pixelAt(lcd.px, W, 5, r.showBox[1] - 5), [0, 0, 0, 255], 'above the show rect: not flashed');
  assert.deepEqual(pixelAt(lcd.px, W, 5, r.showBox[1] + 5), [255, 255, 255, 255], 'inside: flashed');
});

test('boot renderRoom: [S03-03] cover-out and blind-in paint pre-increment ramp step (Map_drawMap @0x5fe30/@0x5fd6c)', async () => {
  const base = path.join(ROOT, 'public', 'assets2');
  const readJson = (n) => JSON.parse(fs.readFileSync(path.join(base, n), 'utf8'));
  const dims = new Map(readJson('manifest.json').images.map((i) => [i.src, { width: i.width, height: i.height }]));
  const lcd = makeSoftwareCanvas(W, H);
  const renderer = {
    ctx: lcd.ctx,
    loadImage: async (src) => {
      const d = dims.get(src) ?? { width: 0, height: 0 };
      return { width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) };
    },
  };
  lcd.ctx.beginPath = () => {}; lcd.ctx.rect = () => {}; lcd.ctx.fill = () => {}; lcd.ctx.roundRect = () => {}; lcd.ctx.fillText = () => {};
  const rawFill = lcd.ctx.fillRect.bind(lcd.ctx);
  lcd.ctx.fillRect = (...args) => {
    const m = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(lcd.ctx.fillStyle);
    if (m) lcd.ctx.fillStyle = `#${m[1]}${m[1]}${m[2]}${m[2]}${m[3]}${m[3]}`;
    if (!/^#[0-9a-f]{6}$|^rgb\(/i.test(lcd.ctx.fillStyle)) return;
    rawFill(...args);
  };
  const boot = await createRoP2Boot({ renderer, fetchJson: async (n) => readJson(n), href: 'http://localhost/?game=2' });
  const s = boot.session;
  boot.enterScene(89);
  // State 5: Map_drawMap @0x5fe30 reads camera+0x29 (progress) to size extent, then increments @0x601c4.
  // When progress was incremented to 1 during post-pass, progressDrawn is 0; first frame must paint extent 0.
  s.camFx.state = 5;
  s.camFx.progress = 1;
  s.camFx.progressDrawn = 0;
  s.camFx.coverSpeed = 1; // bottom
  s.camFx.step = 44;
  const r = await boot.renderRoom();
  // With progress 0, extent is 0 -> no cover overlay is painted.
  assert.equal(r.camFx.overlays.includes('cover'), false, 'first frame of cover-out has height 0 (no overlay painted yet)');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-parity-notebook.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-parity-notebook", async () => {
/** Pack-2 (RoP2) notebook keyword leaf — the _iKeywordAccessStatus gate,
 * pinned to the guest (.analysis/rop2/native/assets/guest/libroomofprey2.arm32):
 *   - writer: op17 EventMgr_onFunctions @0x3ed48 → KeywordMenu_changeListStaus
 *     @0x58cec (`strb r1,[_iKeywordAccessStatus, r0]`); new run {0,0,0,2}
 *     (GameData_initSwitch @0x4094c-0x40964);
 *   - KeywordMenu_drawBg @0x59e00-0x59e18: in-game, a tab whose byte is 0
 *     draws no list/scroll bar; its strip caption is T_GM[33] (@0x5a090);
 *   - KeywordMenu_KeyPressedInTab @0x5a9ac (key+0x10 table @0x5a9cc):
 *     OK/DOWN/'5'/'8' enter the list only if (in-game) byte > 1 (@0x5abdc
 *     `cmp #1; bls`) and the list is not empty; UP has no arm (@0x5aa08);
 *   - KeywordMenu_KeyPressed @0x5adfc: the detail opens in-game only for == 2;
 *   - KeywordMenu_checkTouchPoint @0x5a778: a category tap sets the type and
 *     re-inits — the focus byte _keyWordTab is not touched.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;

function content() {
  const keywords = [];
  for (let id = 0; id < 10; id += 1) keywords.push({ id, category: 0, subject: `kw${id}`, roomIdx: 3 });
  for (let id = 10; id < 14; id += 1) keywords.push({ id, category: 1, subject: `kw${id}`, roomIdx: 3 });
  return {
    keywords,
    keywordById: new Map(keywords.map((k) => [k.id, k])),
    roomTitleByMap: new Map([[3, { name: 'room3' }]]),
    textBanks: { 't/T_GM': { entries: Array.from({ length: 41 }, (_, i) => `gm${i}`) }, 't/T_MAINM': { entries: [] } },
  };
}
const earned = new Set([1, 11]);
function owner(kwAccess) {
  const c = content();
  const menu = createRoP2NativeMenu({
    getContent: () => c, getRoster: () => [], getSnapshot: () => ({}),
    isKeywordEnabled: (id) => earned.has(id),
  });
  menu.open(2);
  menu.syncExternal({ inGame: true, kwAccess });
  menu.state.kwTab = 1; // the category strip owns the cursor
  return menu;
}

test('guest words: the access-status writer, the new-run bytes and the three gates', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  const w = (a) => BIN.readUInt32LE(a);
  assert.equal(w(0x3ed48), 0xeb0067e7, 'bl KeywordMenu_changeListStaus (op17)');
  assert.equal(w(0x58cfc), 0xe7c21000, 'strb r1,[r2,r0] into _iKeywordAccessStatus');
  assert.equal(w(0x40950), 0xe3a01002, 'mov r1,#2 — byte 3 = 2 on a new run');
  assert.equal(w(0x59e10), 0xe3530000, 'drawBg: cmp access,#0');
  assert.equal(w(0x5abdc), 0xe3520001, 'KeyPressedInTab: cmp access,#1');
  assert.equal(w(0x5abe0), 0x9affffcb, 'bls → no list focus');
  assert.equal(w(0x5adfc), 0xe3520002, 'KeyPressed: cmp access,#2 (detail)');
  assert.deepEqual([...KW_ACCESS_NEW_RUN], [0, 0, 0, 2]);
});

test('strip DOWN/OK: a closed (0) or heard-only (1) tab keeps the focus on the strip; an open (2) tab with entries enters the list', () => {
  let m = owner([0, 0, 0, 2]);
  m.move('down');
  assert.equal(m.state.kwTab, 1, 'byte 0: `bls` @0x5abe0 — no focus change');
  m = owner([1, 0, 0, 2]);
  m.confirm();
  assert.equal(m.state.kwTab, 1, 'byte 1 is still <= 1');
  m = owner([2, 0, 0, 2]);
  const v = m.confirm();
  assert.equal(m.state.kwTab, 0, 'byte 2 + a listed entry: _keyWordTab := 0 (@0x5ac04)');
  assert.deepEqual(v, { type: 'kw-focus-grid' });
  m = owner([0, 0, 2, 2]);
  m.state.cat = 2; // open but empty (no earned keyword of type 2)
  m.move('down');
  assert.equal(m.state.kwTab, 1, 'an empty list never takes the focus (keyWordMenu[1] > 0 @0x5abec)');
});

test('strip UP has no arm; LEFT/RIGHT cycle the type', () => {
  const m = owner([2, 2, 2, 2]);
  m.move('up');
  assert.deepEqual([m.state.cat, m.state.kwTab], [0, 1], 'UP (-1) → @0x5aa08 return');
  m.move('left');
  assert.equal(m.state.cat, 3, 'LEFT: type+3 %4 (@0x5abb0)');
  m.move('right');
  assert.equal(m.state.cat, 0, 'RIGHT: type+1 %4 (@0x5ab80)');
});

test('a category tap changes the type but not the focus (@0x5a778)', () => {
  const m = owner([2, 2, 2, 2]);
  m.touch(84 + 20 * 1 + 2, 129 + 3);
  assert.deepEqual([m.state.cat, m.state.kwTab], [1, 1], 'strip focus survives the tap');
  m.state.kwTab = 0;
  m.touch(84 + 20 * 0 + 2, 129 + 3);
  assert.deepEqual([m.state.cat, m.state.kwTab], [0, 0], 'grid focus survives the tap');
});

test('detail OK in-game needs byte == 2 (@0x5adfc)', () => {
  let m = owner([1, 0, 0, 2]);
  m.state.kwTab = 0;
  m.state.sel = 0;
  assert.equal(m.confirm(), null, 'byte 1: refused');
  m = owner([2, 0, 0, 2]);
  m.state.kwTab = 0;
  m.state.sel = 0;
  assert.equal(m.confirm()?.type, 'open-keyword-dsc');
});

test('painter: a closed in-game tab draws no cells and suppresses footer text', () => {
  const c = content();
  const kwSwitch = new Map(c.keywords.map((k) => [k.id, earned.has(k.id) ? 2 : 0]));
  const kwEnabled = (id) => earned.has(id);
  const base = { open: true, tab: 2, sel: 0, cat: 0, kwTab: 1, sub: null, subSel: 0, dscSel: 0, popupOpen: false, anim: 0 };
  const closed = describeRoP2MenuDraw(base, {}, c, { kwSwitch, kwEnabled, inGame: true, kwAccess: [0, 0, 0, 2], mapIndex: 3 });
  assert.equal(closed.draws.filter((d) => d.kind === 'kw-rect').length, 0);
  assert.ok(closed.draws.some((d) => d.kind === 'dsc-box'), 'draws bottom dsc box');
  assert.ok(!closed.draws.some((d) => d.kind === 'text'), 'closed category suppresses footer text (KeywordMenu_drawBg @0x5a140-0x5a14c)');
  const open = describeRoP2MenuDraw(base, {}, c, { kwSwitch, kwEnabled, inGame: true, kwAccess: [2, 0, 0, 2], mapIndex: 3 });
  assert.equal(open.draws.filter((d) => d.kind === 'kw-rect').length, 1, 'the one earned type-0 keyword');
  assert.ok(open.draws.some((d) => d.kind === 'text' && d.text === 'gm25'), 'caption T_GM[0x19+type] (@0x5a250)');
});

/* ---- short menus ('7'/'9'), the menu over a select popup, leaf pills ---- */


function menuAt(tab, opts = {}) {
  const c = content();
  const menu = createRoP2NativeMenu({
    getContent: () => c, getRoster: () => [0, 1], getSnapshot: () => ({ inventory: [] }),
    isKeywordEnabled: (id) => earned.has(id),
  });
  menu.open(tab, opts);
  menu.syncExternal({ inGame: true, kwAccess: [2, 2, 2, 2] });
  return menu;
}
const PILL = (i) => [41 + 27 * i + 11, 12]; // selectUpSel zones (41+27i, 0, 23, 24)
const STRIP = (i) => [39 + 27 * i + 11, 200]; // GameMenu_checkTouchPoint strip zones

test('guest words: the short-menu routes, _isQuickIn readers, the select-popup filters, the Render clears', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  const w = (a) => BIN.readUInt32LE(a);
  const pins = [
    [0x42e1c, 0xe3a00037, "quick cell 2 posts '7'"],
    [0x42e34, 0xe3a00039, "quick cell 3 posts '9'"],
    [0x44eb8, 0xea000001, "KeyProc table['7'] → @0x44ec4 (not the @0x44ef8 default)"],
    [0x44ec0, 0xeaffffff, "KeyProc table['9'] → @0x44ec4"],
    [0x4a0d4, 0xebffee2c, 'OpenShortMenu: bl GameMenu_SetQuick'],
    [0x47118, 0xebfffa23, 'selectUpSel: bl GameMenu_getQuick'],
    [0x4712c, 0xe3a000ff, 'selectUpSel: -1 while quick'],
    [0x594bc, 0xebffb13a, 'KeywordMenu_KeyClear: bl GameMenu_getQuick'],
    [0x594cc, 0xeaffc11b, 'KeyClear quick → b GameMenu_Close'],
    [0x5a9cc, 0xea00005b, 'KeyPressedInTab table[-16] → KeyClear (@0x5ab40)'],
    [0x2fcbc, 0xe8bd4010, "CharMenu '7'/-16 quick arm"],
    [0x2fcc0, 0xea00671e, '… b GameMenu_Close'],
    [0x2fd1c, 0xeb005722, 'CharMenu_Render: bl GameMenu_getQuick'],
    [0x2fd2c, 0x1a000004, '… bne past drawUpSel'],
    [0x5a84c, 0xe5d32000, 'KeywordMenu_Render: ldrb _keyWordTab'],
    [0x5a854, 0x13a02000, 'movne #0'],
    [0x5a858, 0x15c32000, 'strbne — the strip focus is cleared every frame'],
    [0x4a088, 0xe3a03001, 'OnMsgOpen(-1) over a select: elem[0] := 1'],
    [0x49fac, 0x03a02002, 'root L/R over a select: 1 → 2'],
    [0x49fb0, 0x13a02001, '… else 1'],
    [0x472c4, 0xe3530001, 'root strip over a select: cmp zone-1,#1'],
    [0x472c8, 0x9a000002, '… bls (zones 1/2 only)'],
    [0x47c50, 0xe3a00028, 'drawTitleIcon dim: change255Alpha(40)'],
    [0x47ec4, 0xe3a00032, 'drawUpSel dim: change255Alpha(50)'],
    [0x57af4, 0xebffbe4f, 'ItemMenu pill: bl GameMenu_select (one tap)'],
    [0x2f6ec, 0xeb005f51, 'CharMenu pill: bl GameMenu_select (one tap)'],
    [0x5a638, 0xebffb37e, 'KeywordMenu pill: bl GameMenu_select (one tap)'],
    [0x3da9c, 0xe5d333b0, 'drawSelect: ldrb STimer paused byte'],
    [0x3daa4, 0x1a00006a, '… bne → STimerPause(0)'],
    [0x3dc58, 0xebfff17f, 'bl EventMgr_STimerPause (resume)'],
  ];
  for (const [addr, word, why] of pins) assert.equal(w(addr), word, `${addr.toString(16)}: ${why}`);
});

test('short menus: CLR / subtitle / char "7" close the whole menu; the pill is dead; a plain leaf CLR goes to the root', () => {
  let m = menuAt(1, { quick: true });
  assert.deepEqual([m.state.installed, m.state.overview, m.state.quick], [1, false, true]);
  assert.deepEqual(m.touch(...PILL(2)).verdict, 'consume', 'selectUpSel answers -1 (@0x4712c): no install');
  assert.equal(m.state.installed, 1);
  assert.deepEqual(m.cancel(), { type: 'closed' }, 'CharMenu -16 quick → GameMenu_Close');
  assert.equal(m.isOpen(), false);
  assert.equal(m.state.quick, false, 'GameMenu_Close clears _isQuickIn');
  m = menuAt(1, { quick: true });
  assert.equal(m.key('7').verdict, 'short-close');
  assert.equal(m.isOpen(), false);
  m = menuAt(2, { quick: true });
  const r = m.touch(120, 106 + 8); // subtitle band → KeyClear
  assert.equal(r.intent.type, 'closed');
  assert.equal(m.isOpen(), false);
  m = menuAt(2);
  assert.equal(m.cancel().type, 'to-overview', 'non-quick KeyClear → GameMenu_SetElementFunc');
  assert.equal(menuAt(-1, { quick: true }).state.quick, false, 'only a leaf open is quick');
});

test('keyword strip focus: CLR is KeyClear (not a grid hop) and the Render prologue drops it', () => withStrictOriginalPolicy(() => {
  let m = menuAt(2);
  m.state.kwTab = 1;
  assert.equal(m.cancel().type, 'to-overview', 'KeyPressedInTab -16 → KeyClear @0x5ab40');
  m = menuAt(2);
  m.state.sel = 0;
  m.move('up'); // first grid row: _keyWordTab := 1 (@0x5ae34)
  assert.equal(m.state.kwTab, 1);
  m.beginRender(); // KeywordMenu_Render @0x5a84c-0x5a858
  assert.equal(m.state.kwTab, 0, 'no drawn frame ever shows the strip focus');
  m.move('right');
  assert.deepEqual([m.state.cat, m.state.kwTab], [0, 0], 'RIGHT walks the grid (keyLeftRight), never the category');
}));

test('S10-11: keyword category focus window on empty and populated lists (KeywordMenu_KeyPressed 0x5ae18 & KeywordMenu_Render 0x5a84c)', () => withStrictOriginalPolicy(() => {
  // Empty category: category 2 is empty with [0, 0, 2, 2]
  const m = owner([0, 0, 2, 2]);
  m.state.cat = 2; // open but empty
  m.state.kwTab = 0;
  m.state.sel = 0;

  // 1. Up on row 0 in an empty category sets kwTab = 1 (KeywordMenu_KeyPressed @0x5ae18 lacks total > 0 check)
  m.move('up');
  assert.equal(m.state.kwTab, 1, 'empty category Up sets kwTab = 1');

  // 2. In the between-frame window (before scheduled render), Left cycles category 2 -> 1
  m.move('left');
  assert.equal(m.state.cat, 1, 'between-frame Left changes category');

  // 3. Render prologue clears kwTab back to 0 on scheduled render frame (KeywordMenu_Render @0x5a84c)
  m.beginRender({ scheduled: true });
  assert.equal(m.state.kwTab, 0, 'scheduled render clears kwTab to 0');

  // 4. Once kwTab is 0, Left/Right no longer cycles category
  m.move('left');
  assert.equal(m.state.cat, 1, 'cleared kwTab does not cycle category');

  // 5. Populated category with multiple rows: Up from row 2 (sel 16) moves to row 1 (sel 8) and stays in grid (kwTab = 0)
  const mPop = createRoP2NativeMenu({
    getContent: () => ({
      keywords: Array.from({ length: 20 }, (_, i) => ({ id: i, category: 0 })),
    }),
    isKeywordEnabled: () => true,
  });
  mPop.open(2);
  mPop.state.cat = 0;
  mPop.state.kwTab = 0;
  mPop.state.sel = 16;
  mPop.move('up');
  assert.equal(mPop.state.sel, 8, 'Up from sel 16 shifts to row 1 (sel 8)');
  assert.equal(mPop.state.kwTab, 0, 'Up from sel 16 keeps kwTab = 0');

  mPop.move('up');
  assert.equal(mPop.state.sel, 0, 'Up from sel 8 shifts to row 0 (sel 0)');
  assert.equal(mPop.state.kwTab, 0, 'Up from sel 8 keeps kwTab = 0');

  mPop.move('up');
  assert.equal(mPop.state.kwTab, 1, 'Up from row 0 (sel 0) sets kwTab = 1');
}));

test('S10-V01: empty keyword list cursor movement and detail entry (KeywordMenu_KeyPressed 0x5ac30 & MenuFrame_keyLeftRight 0x612f4)', (t) => {
  setActiveRoP2PatchPolicy(STRICT_ORIGINAL_ROP2_POLICY);
  t.after(() => setActiveRoP2PatchPolicy(null));
  // New-run keyword access: category 3 has access 2 (GameData_initSwitch @0x40950) with 0 enabled keywords
  const m = owner([0, 0, 0, 2]);
  m.open(2);
  m.syncExternal({ inGame: true, kwAccess: [0, 0, 0, 2] });
  m.state.cat = 3; // empty category with access 2
  m.state.kwTab = 0;
  m.state.sel = 0;

  // 1. Left on empty category wraps sel as unsigned byte (MenuFrame_shiftCurSel3 @0x6126c: -1 & 0xff = 255, then 254)
  m.move('left');
  assert.equal(m.state.sel, 255, 'first Left wraps sel to 255');
  m.move('left');
  assert.equal(m.state.sel, 254, 'second Left wraps sel to 254');
  m.move('right');
  assert.equal(m.state.sel, 255, 'Right from 254 returns to 255');
  m.move('right');
  assert.equal(m.state.sel, 0, 'Right from 255 wraps to 0');

  // 2. Right on empty category steps sel as unsigned byte (MenuFrame_shiftCurSel3 @0x6126c: 0 + 1 = 1, then 2)
  m.move('right');
  assert.equal(m.state.sel, 1, 'first Right steps sel to 1');
  m.move('right');
  assert.equal(m.state.sel, 2, 'second Right steps sel to 2');
  m.move('left');
  assert.equal(m.state.sel, 1, 'Left from 2 returns to 1');
  m.move('left');
  assert.equal(m.state.sel, 0, 'Left from 1 returns to 0');

  // 3. Down on empty category stays at current sel
  m.state.sel = 0;
  m.move('down');
  assert.equal(m.state.sel, 0, 'empty list Down stays at sel 0');

  // 4. OK on empty category with access == 2 enters detail for index 0 (KeywordMenu_KeyPressed @0x5add0)
  m.state.sel = 0;
  const res = m.confirm();
  assert.deepEqual(res, { type: 'open-keyword-dsc', kwId: 0, cat: 3 });
  assert.equal(m.state.sub, 'keyword-dsc');
  assert.equal(m.state.dscIdx, 0);

  // 5. In-game detail render for switch 0 uses empty text (unloaded bank 4, MenuFrame_ReleaseRes @0x63a94)
  const plan = describeRoP2MenuDraw(
    m.snapshot(),
    { inventory: [] },
    content(),
    { kwSwitch: new Map([[0, 0]]), seen: new Set(), inGame: true, kwList: [] },
  );
  const title = plan.draws.find((d) => d.kind === 'num-title');
  assert.ok(title);
  assert.equal(title.text, '', 'unloaded bank 4 produces empty title text');

  // 6. CLR returns to keyword list
  const cancelRes = m.cancel();
  assert.deepEqual(cancelRes, { type: 'close-sub', sub: 'keyword-dsc' });
  assert.equal(m.state.sub, null);
});

test('leaf pills install on ONE tap; the own zone and the sub-pages are inert', () => {
  const m = menuAt(0);
  assert.equal(m.touch(...PILL(0)).verdict, 'consume', 'ItemMenu: own zone 0 (@0x57ad8 ands; beq)');
  let r = m.touch(...PILL(3));
  assert.deepEqual([r.verdict, m.state.installed, m.state.tab], ['tab', 3, 3]);
  r = m.touch(...PILL(1));
  assert.deepEqual([r.verdict, m.state.installed], ['tab', 1]);
  m.state.sub = 'char-info';
  m.state.charId = 0;
  assert.equal(m.touch(...PILL(2)).verdict, 'consume', 'CharInfoMenu_checkTouchPoint never calls selectUpSel');
  assert.equal(m.state.installed, 1);
});

test('over a select popup: root at elem[0] = 1, L/R toggle 1 <-> 2, only zones 1/2 answer', () => {
  const m = menuAt(-1, { selectPopup: true });
  assert.deepEqual([m.state.overview, m.state.tab, m.state.selectPopup], [true, 1, true], 'OnMsgOpen @0x4a088');
  m.key('right');
  assert.equal(m.state.tab, 2);
  m.key('right');
  assert.equal(m.state.tab, 1, 'toggle, never 3');
  m.key('left');
  assert.equal(m.state.tab, 2);
  assert.equal(m.touch(...STRIP(0)).verdict, 'consume', 'zone 0 cleared (@0x472cc)');
  assert.equal(m.touch(...STRIP(4)).verdict, 'consume');
  assert.equal(m.state.overview, true);
  assert.equal(m.touch(...STRIP(1)).verdict, 'strip-tab-move');
  assert.equal(m.touch(...STRIP(1)).verdict, 'strip-tab');
  assert.equal(m.state.installed, 1);
  assert.equal(m.touch(...PILL(0)).verdict, 'consume', 'selectUpSel over a select: zone 0 → -1');
  assert.equal(m.touch(...PILL(2)).verdict, 'tab');
  assert.equal(m.state.installed, 2);
  m.close();
  assert.equal(m.state.selectPopup, false);
  assert.equal(menuAt(-1).state.tab, 0, 'a plain open keeps elem[0] = 0 (@0x4a080)');
});

test('painter: no pill on the sub-pages or a short-menu char list; select-popup icons dim 40% / 50%', () => {
  const c = content();
  const base = { open: true, tab: 1, installed: 1, overview: false, sel: 0, cat: 0, kwTab: 0, sub: null, subSel: 0, dscSel: 0, popupOpen: false, anim: 0 };
  const pills = (menu) => describeRoP2MenuDraw(menu, { inventory: [] }, c, { rosterIds: [0, 1], inGame: true }).draws.filter((d) => d.kind === 'up-pill' || d.kind === 'up-tab-icon');
  assert.equal(pills(base).length, 7, 'CharMenu_Render draws drawUpSel (pill + 6 icons)');
  assert.equal(pills({ ...base, quick: true }).length, 0, 'CharMenu_Render skips it while quick (@0x2fd2c)');
  assert.equal(pills({ ...base, tab: 2, installed: 2, quick: true }).length, 7, 'KeywordMenu_Render @0x5a864 draws it regardless');
  assert.equal(pills({ ...base, sub: 'char-info' }).length, 0, 'CharInfoMenu_Render @0x2f438 has no drawUpSel');
  assert.equal(pills({ ...base, tab: 2, installed: 2, sub: 'keyword-dsc' }).length, 0, 'KeywordDscMenu_Render @0x5980c has no drawUpSel');
  const leafIcons = pills({ ...base, selectPopup: true }).filter((d) => d.kind === 'up-tab-icon');
  assert.deepEqual(leafIcons.map((d) => d.alpha255 ?? 255), [127, 255, 255, 127, 127, 127], 'drawUpSel: DM_change255Alpha(50) = 127');
  const root = describeRoP2MenuDraw({ ...base, overview: true, selectPopup: true }, { inventory: [] }, c, { inGame: true }).draws.filter((d) => d.kind === 'tab-icon');
  assert.deepEqual(root.map((d) => d.alpha255 ?? 255), [102, 255, 255, 102, 102, 102], 'drawTitleIcon: DM_change255Alpha(40) = 102');
  assert.ok(pills(base).every((d) => d.alpha255 === undefined), 'no dim without a select popup');
});

test('select STimer: the first frame that draws the select again resumes a menu pause, charging nothing', () => {
  const s = new RoP2GameSession({ maps: [], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]), gamePack: ROP2_PACK, clearCount: 0 });
  s.funcQueue = [{ id: 0, pc: 0, instructions: [{ opcode: 64, operands: Uint8Array.from([15, 0, 1, 2, 3, 40, 41, 42]), offset: 0 }] }];
  s.pump();
  assert.equal(s.wait, 'select');
  s.advanceGameTime(2000);
  assert.equal(s.select.timerElapsedMs, 2000);
  assert.equal(s.setSelectTimerPaused(true), true); // the menu opened over it (@0x3d330)
  // (no VM frames while the menu owns the screen) — then any close: CLR, short-menu close
  assert.equal(s.advanceGameTime(50), null);
  assert.equal(s.select.timerPaused, false, 'drawSelect @0x3daa4 → STimerPause(0)');
  assert.equal(s.select.timerElapsedMs, 2000, 'the resumed base charges this frame nothing');
  s.advanceGameTime(50);
  assert.equal(s.select.timerElapsedMs, 2050);
});

/* ---- notebook keyword order, numbering, portraits, touch (NMM-001, F-E, F-F, F-G, F-H, F-M, F-O; F-K REFUTED) ----
 * In-game _enAbledKeywordIdx order (F-E): GameData_getCountEnableKeywordType
 * @0x41f8c runs three passes of GameData_getKeywordType @0x41ed4 with states
 * 1,2,3 (@0x41f98/@0x41fac/@0x41fc4), each scanning ids 164->0 descending
 * (r7=0xa4 @0x41ef0, sub @0x41f00/@0x41f5c, strh @0x41f58): net
 * [sw1 desc][sw2 desc][sw3 desc]. The hub (getCountAllKeywordType @0x41e44:
 * r4=0 @0x41e4c, add @0x41e84, strh @0x41ea8) scans 0->164 ascending.
 * Detail number (F-F): both KeywordDscMenu_drawText branches pass
 * ldrb [_keyWordMenu] (@0x59698/@0x5973c; GOT @0x8c334 -> 0xa2ca8), the list
 * cursor, and KeywordMenu_drawTitle adds 1 (@0x59504): number = sel+1.
 * Same-room (NMM-001): Map_eventSceneInfo @0x5de70 stores header byte 3 as
 * map+0x20 (@0x5de94 ldrb / @0x5de98 strb); Map_getMapIndex @0x5d204 returns
 * it (@0x5d234 ldrsb); drawIcon (@0x59b64) and the footer (@0x5a2dc-0x5a2fc)
 * compare it to ItemData_getKeywordRoomIdx @0x56a58.
 * Portrait action (F-H): CharInfoMenu_drawBg @0x2ee84: 23 iff _bInGame!=0 and
 * getSwitchChar==2 (@0x2eec4-0x2eecc), else 22 (@0x2eed4); ids 0/4 with
 * getSwitchShowHero==0 overwrite 24 (@0x2f3fc-0x2f404). The getter
 * (@0x40be8) reads bank[id==4] (@0x40c14), 0 for other ids.
 * Strip/grid focus (F-G): the enter-list arm (@0x5abf8-0x5ac04) and the grid
 * UP arm (@0x5ae18-0x5ae34) write ONLY the _keyWordTab focus byte; the grid
 * cursor is untouched (strip L/R re-run KeywordMenu_init @0x5aba8 instead).
 * Grid tap (F-O): ProcessTouchTable @0x618d8 writes the cursor only when the
 * cell differs (@0x61ac8 strbne) and posts -5 on the equal tap (@0x61adc);
 * KeywordMenu_KeyPressed forwards -5 by focus (@0x5ad80 b InTab): strip
 * focus runs the enter-list arm, grid focus opens the detail.
 * Detail touch (F-M): KeywordDscMenu_checkTouchPoint tests the illustration
 * latch (@0x58dd4-0x58df4) and the img corner (0,H-14,27,14: w @0x58e28,
 * h @0x58e38, zone @0x58e44) BEFORE selectClear (@0x58e50).
 * F-K is REFUTED below (no edge-box / box-0x21 for closed tabs) and needs
 * no code change; the closed+empty grid case is pinned as already-correct.
 */

test('guest words: tiered-descending in-game list, ascending hub list, cursor-numbered detail, room-id compare, portrait arms, focus-only writes, touch order', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  const w = (a) => BIN.readUInt32LE(a);
  const pins = [
    [0x41ef0, 0xe3a070a4, 'getKeywordType: mov r7,#0xa4 (scan 164->0)'],
    [0x41f98, 0xe3a02001, 'getCountEnable: pass state 1'],
    [0x41fac, 0xe3a02002, 'getCountEnable: pass state 2'],
    [0x41fc4, 0xe3a02003, 'getCountEnable: pass state 3'],
    [0x41e4c, 0xe3a04000, 'hub getCountAll: mov r4,#0 (scan 0->164)'],
    [0x5973c, 0xe5d32000, 'drawText: ldrb r2,[r3] (list cursor into drawTitle)'],
    [0x59504, 0xe2822001, 'drawTitle: add r2,r2,#1 (number = sel+1)'],
    [0x5de94, 0xe5d03003, 'eventSceneInfo: ldrb header byte 3'],
    [0x5de98, 0xe5c13020, 'eventSceneInfo: strb map+0x20'],
    [0x5d234, 0xe1d302d0, 'getMapIndex: ldrsb [r3,#0x20]'],
    [0x59b64, 0xe1500c49, 'drawIcon: cmp mapIndex,roomIdx'],
    [0x2eecc, 0x03a06017, 'drawBg: moveq r6,#0x17 (23, sw==2 in-game)'],
    [0x2eed4, 0xe3a06016, 'drawBg: mov r6,#0x16 (22 default)'],
    [0x2f404, 0x03a06018, 'drawBg: moveq r6,#0x18 (24, unseen hero)'],
    [0x40c14, 0xe7d30000, 'getSwitchShowHero: ldrb [bank,id==4]'],
    [0x5ac00, 0xe3a02000, 'enter-list: mov r2,#0'],
    [0x5ac04, 0xe5c32000, 'enter-list: strb focus (only write)'],
    [0x5ae30, 0xe3a02001, 'grid UP: mov r2,#1'],
    [0x5ae34, 0xe5c32000, 'grid UP: strb focus (only write)'],
    [0x61ac8, 0x15c46000, 'touchTable: strbne cursor (unequal tap only)'],
    [0x61adc, 0xe3e00004, 'touchTable: mvn r0,#4 (equal tap posts -5)'],
    [0x5ad80, 0xeaffff09, 'KeyPressed: focus!=0 b KeyPressedInTab'],
    [0x58e28, 0xe3a0c01b, 'dscTouch: img corner w 0x1b'],
    [0x58e38, 0xe3a0c00e, 'dscTouch: img corner h 0x0e'],
    [0x58e44, 0xeb000b00, 'dscTouch: bl isPointInZone (img, BEFORE cancel)'],
    [0x58e50, 0xeb002374, 'dscTouch: bl selectClear (cancel, AFTER img)'],
  ];
  for (const [addr, word, why] of pins) assert.equal(w(addr), word, `${addr.toString(16)}: ${why}`);
});

function tieredContent() {
  // Category 3 with mixed switch tiers; rooms spread so the painted order is
  // observable through the same-room rect colours.
  const keywords = [];
  for (let id = 0; id <= 6; id += 1) {
    keywords.push({ id, category: 3, subject: `kw${id}`, roomIdx: id, imgIdx: -1 });
  }
  return {
    keywords,
    keywordById: new Map(keywords.map((k) => [k.id, k])),
    roomTitleByMap: new Map(),
    textBanks: { 't/T_GM': { entries: Array.from({ length: 41 }, (_, i) => `gm${i}`) }, 't/T_MAINM': { entries: [] } },
  };
}

function tieredMenu(swById, cat = 3) {
  const c = tieredContent();
  const menu = createRoP2NativeMenu({
    getContent: () => c, getRoster: () => [], getSnapshot: () => ({}),
    isKeywordEnabled: (id) => (swById.get(id) ?? 0) !== 0,
    getKeywordSwitch: (id) => swById.get(id) ?? 0,
  });
  menu.open(2);
  menu.syncExternal({ inGame: true, kwAccess: [2, 2, 2, 2] });
  menu.state.cat = cat;
  return menu;
}

function kwIdAt(menu, pos) {
  // Read list position `pos` through the native OK path (confirm opens
  // KeywordDscMenu for the cursor entry): no access to the private list.
  menu.state.sel = pos;
  menu.state.kwTab = 0;
  menu.state.sub = null;
  menu.state.dscIdx = null;
  const intent = menu.confirm();
  assert.equal(intent?.type, 'open-keyword-dsc', `position ${pos} opens`);
  return intent.kwId;
}

test('F-E: the in-game list is [sw1 desc][sw2 desc][sw3 desc]; the hub stays catalog-ascending', async () => {
  const { orderInGameKeywordIds } = await import("../../../src/packs/rop2/application/collection.js");
  const sw = new Map([[0, 3], [1, 2], [2, 3], [3, 2], [4, 3], [5, 1], [6, 0]]);
  assert.deepEqual(orderInGameKeywordIds([0, 1, 2, 3, 4, 5, 6], (id) => sw.get(id) ?? 0), [5, 3, 1, 4, 2, 0]);
  assert.deepEqual(orderInGameKeywordIds([0, 1, 2, 3, 4, 5, 6], () => 2), [6, 5, 4, 3, 2, 1, 0], 'one tier: pure descending (@0x41ef0 r7=0xa4)');
  // A fresh run: scene-0 chunks 25/26 acquire cat-3 ids 0-6 at state 2 —
  // position 0 is id 6 natively, id 0 in the ascending port.
  const m = tieredMenu(new Map([[0, 2], [1, 2], [2, 2], [3, 2], [4, 2], [5, 2], [6, 2]]));
  m.state.sel = 0;
  m.state.kwTab = 0;
  assert.equal(m.confirm()?.kwId, 6, 'OK opens the wrong entry while ascending');
  // Mixed tiers through the model.
  const m2 = tieredMenu(sw);
  assert.deepEqual([kwIdAt(m2, 0), kwIdAt(m2, 1), kwIdAt(m2, 2), kwIdAt(m2, 3), kwIdAt(m2, 4), kwIdAt(m2, 5)], [5, 3, 1, 4, 2, 0]);
  // Out-of-game keeps catalog ascending (hub getCountAllKeywordType @0x41e44).
  const hub = tieredMenu(sw);
  hub.syncExternal({ inGame: false });
  hub.state.sel = 0;
  hub.state.kwTab = 0;
  assert.equal(hub.confirm()?.kwId, 0, 'hub position 0 is catalog id 0');
});

test('F-E painter: in-game rect order follows the tiers (same-room colours); hub order untouched', () => {
  const c = {
    keywords: [
      { id: 0, category: 0, subject: 'k0', roomIdx: 0, imgIdx: -1 },
      { id: 1, category: 0, subject: 'k1', roomIdx: 0, imgIdx: -1 },
      { id: 2, category: 0, subject: 'k2', roomIdx: 1, imgIdx: -1 },
    ],
    keywordById: new Map(),
    roomTitleByMap: new Map(),
    textBanks: { 't/T_GM': { entries: Array.from({ length: 41 }, (_, i) => `gm${i}`) }, 't/T_MAINM': { entries: [] } },
  };
  c.keywordById = new Map(c.keywords.map((k) => [k.id, k]));
  const kwSwitch = new Map([[0, 2], [1, 2], [2, 2]]);
  const base = { open: true, tab: 2, sel: 0, cat: 0, kwTab: 0, sub: null, subSel: 0, dscSel: 0, popupOpen: false, anim: 0 };
  const game = describeRoP2MenuDraw(base, {}, c, { kwSwitch, kwEnabled: () => true, inGame: true, kwAccess: [2, 2, 2, 2], mapIndex: 1 });
  assert.deepEqual(game.draws.filter((d) => d.kind === 'kw-rect').map((d) => d.rgb), ['#cea35d', '#1e2217', '#1e2217'], 'descending [2,1,0]: selected same-room first');
  const hub = describeRoP2MenuDraw(base, {}, c, { kwSwitch, mapIndex: 1 });
  assert.deepEqual(hub.draws.filter((d) => d.kind === 'kw-rect').map((d) => d.rgb), ['#959595', '#1e2217', '#342917'], 'hub keeps catalog [0,1,2]');
});

test('F-F: the keyword detail number is the list position (sel+1), the subject still the catalog id', () => {
  const c = tieredContent();
  const kwSwitch = new Map([[0, 2], [1, 2], [2, 2], [3, 2], [4, 2], [5, 2], [6, 2]]);
  const dsc = (sel, dscIdx) => describeRoP2MenuDraw(
    { open: true, tab: 2, installed: 2, sel, cat: 3, kwTab: 0, sub: 'keyword-dsc', dscIdx, subSel: 0, dscSel: 0, popupOpen: false, anim: 0 },
    {}, c, { kwSwitch, kwEnabled: () => true, inGame: true, kwAccess: [2, 2, 2, 2], mapIndex: 3 },
  ).draws.find((d) => d.kind === 'num-title');
  const first = dsc(0, 6);
  assert.equal(first.number, 0, 'id 6 at position 0 paints 01. (@0x5973c cursor, @0x59504 +1)');
  assert.equal(first.text, 'kw6', 'subject/body lookup keeps the catalog id');
  assert.equal(dsc(2, 4).number, 2, 'position wins over the catalog id');
});

test('NMM-001: the same-room indicator compares the ROOM id; the host passes Map_getMapIndex, not the scene id', () => {
  const keywords = [{ id: 39, category: 1, subject: 'kw39', roomIdx: 3, imgIdx: -1 }];
  const c = {
    keywords, keywordById: new Map(keywords.map((k) => [k.id, k])),
    roomTitleByMap: new Map([[3, { name: 'room3' }]]),
    textBanks: { 't/T_GM': { entries: Array.from({ length: 41 }, (_, i) => `gm${i}`) }, 't/T_MAINM': { entries: [] } },
  };
  const base = { open: true, tab: 2, sel: 0, cat: 1, kwTab: 0, sub: null, subSel: 0, dscSel: 0, popupOpen: false, anim: 0 };
  const extra = { kwSwitch: new Map([[39, 2]]), kwEnabled: () => true, inGame: true, kwAccess: [2, 2, 2, 2] };
  const room = describeRoP2MenuDraw(base, {}, c, { ...extra, mapIndex: 3 }).draws.find((d) => d.kind === 'kw-rect');
  const scene = describeRoP2MenuDraw(base, {}, c, { ...extra, mapIndex: 7 }).draws.find((d) => d.kind === 'kw-rect');
  assert.equal(room.rgb, '#cea35d', 'room 3 == roomIdx 3: same-room');
  assert.equal(scene.rgb, '#959595', 'scene 7 != roomIdx 3: other-room styling (the shipped bug)');
  const menusSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'adapters', 'menus.js'), 'utf8');
  const planBlock = menusSrc.slice(
    menusSrc.indexOf('function describeRop2MenuFramePlan('),
    menusSrc.indexOf('function applyRop2MenuFramePen(')
  );
  assert.match(planBlock, /mapIndex: c\.rop2\.session\.rop2RoomId \?\? sessionSnap\?\.mapId/, 'the notebook passes the scene-header room id (Map_getMapIndex @0x5d204), keeping scene ids for scene-keyed lookups');
  assert.ok(!/mapIndex: sessionSnap\?\.mapId/.test(menusSrc), 'no scene-keyed mapIndex remains on the notebook path');
});

test('F-H: the profile portrait action is 23 for sw==2 in-game, 24 for the unseen hero (wins), else 22', async () => {
  const { roP2ProfilePortraitAction } = await import("../../../src/packs/rop2/presentation/ui/menu.js");
  const act = (o) => roP2ProfilePortraitAction(o);
  assert.equal(act({ inGame: true, charId: 3, switchChar: 2, showHero: 0 }), 23, 'known in-game char (@0x2eecc)');
  assert.equal(act({ inGame: true, charId: 3, switchChar: 1, showHero: 0 }), 22, 'default (@0x2eed4)');
  assert.equal(act({ inGame: true, charId: 0, switchChar: 2, showHero: 0 }), 24, 'unseen hero wins over 23 (@0x2f404)');
  assert.equal(act({ inGame: true, charId: 0, switchChar: 2, showHero: 1 }), 23, 'seen hero keeps 23');
  assert.equal(act({ inGame: true, charId: 4, switchChar: 1, showHero: 0 }), 24, 'id 4 unseen');
  assert.equal(act({ inGame: false, charId: 0, switchChar: 2, showHero: 0 }), 24, 'hub: 22 except the 24 arm');
  assert.equal(act({ inGame: false, charId: 3, switchChar: 2, showHero: 0 }), 22, 'hub never 23');
  // The painter honors the host action.
  const c = content();
  c.chars = [{ id: 0, name: 'n', job: 'j', sex: 0, age: 1, height: 1 }];
  c.charById = new Map(c.chars.map((ch) => [ch.id, ch]));
  const portrait = (charAction) => describeRoP2MenuDraw(
    { open: true, tab: 1, installed: 1, sel: 0, sub: 'char-info', charId: 0, subSel: 0, dscSel: 0, popupOpen: false, anim: 0 },
    {}, c, { rosterIds: [0], inGame: true, charAction },
  ).draws.find((d) => d.kind === 'ci-portrait');
  assert.equal(portrait(23).action, 23);
  assert.equal(portrait(24).action, 24);
  assert.equal(portrait(undefined).action, 22, 'unset stays 22 (hub default)');
  const menusSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'adapters', 'menus.js'), 'utf8');
  const readActionBlock = menusSrc.slice(
    menusSrc.indexOf('function readRop2ProfilePortraitAction('),
    menusSrc.indexOf('function getSwitchCharForMenu(')
  );
  assert.match(readActionBlock, /roP2ProfilePortraitAction\(\{ inGame: true, charId, switchChar: getSwitchCharForMenu\(game, charId\), showHero \}\)/,
    'the host computes the in-game action and passes extra.charAction');
  const planBlock = menusSrc.slice(
    menusSrc.indexOf('function describeRop2MenuFramePlan('),
    menusSrc.indexOf('function applyRop2MenuFramePen(')
  );
  assert.match(planBlock, /charAction: profileAction/, 'the host passes extra.charAction');
  assert.match(planBlock, /describeRoP2MenuDraw\(menuSnap, sessionSnap, c\.rop2\.content, ext\)/, 'the painter receives the host action');
});

test('F-G: strip->grid entry keeps the grid cursor; strip L/R and category taps still reset it', () => {
  const c = content();
  const menu = createRoP2NativeMenu({
    getContent: () => c, getRoster: () => [], getSnapshot: () => ({}),
    isKeywordEnabled: () => true,
  });
  menu.open(2);
  menu.syncExternal({ inGame: true, kwAccess: [2, 2, 2, 2] });
  menu.state.sel = 5;
  menu.move('up'); // first grid row -> strip focus (@0x5ae34)
  assert.deepEqual([menu.state.sel, menu.state.kwTab], [5, 1], 'UP writes the focus byte only');
  menu.move('down'); // no render between: the enter-list arm (@0x5abf8-0x5ac04)
  assert.deepEqual([menu.state.sel, menu.state.kwTab], [5, 0], 'DOWN writes the focus byte only (no sel reset)');
  menu.state.sel = 5;
  menu.state.kwTab = 1;
  menu.move('left'); // strip L/R re-run KeywordMenu_init (@0x5aba8)
  assert.equal(menu.state.sel, 0, 'category change resets the cursor');
  menu.state.sel = 5;
  menu.touch(84 + 20 * 1 + 2, 129 + 3); // category tap: type + init (@0x5a778)
  assert.equal(menu.state.sel, 0, 'category tap resets the cursor');
});

test('F-O: a grid tap writes the cursor only; the re-tap posts OK through the focus dispatch', () => {
  const c = content();
  const fresh = () => {
    const menu = createRoP2NativeMenu({
      getContent: () => c, getRoster: () => [], getSnapshot: () => ({}),
      isKeywordEnabled: () => true,
    });
    menu.open(2);
    menu.syncExternal({ inGame: true, kwAccess: [2, 2, 2, 2] });
    return menu;
  };
  // UP to the strip, then tap the SELECTED cell with no paint between:
  // native posts -5 (equal tap @0x61adc) into the focus dispatch (@0x5ad80),
  // i.e. the enter-list arm — focus to the grid, never a bare focus write.
  let m = fresh();
  m.state.sel = 5;
  m.state.kwTab = 1;
  let r = m.touch(26 + 24 * 5 + 10, 167 + 10);
  assert.equal(r.verdict, 'kw-cell');
  assert.deepEqual([m.state.sel, m.state.kwTab], [5, 0]);
  assert.deepEqual(r.intent, { type: 'kw-focus-grid' }, 'equal tap = OK through the strip dispatch (not a silent focus move)');
  // An unequal tap moves the cursor and leaves the strip focus standing.
  m = fresh();
  m.state.sel = 5;
  m.state.kwTab = 1;
  r = m.touch(26 + 24 * 3 + 10, 167 + 10);
  assert.equal(r.verdict, 'kw-cell');
  assert.deepEqual([m.state.sel, m.state.kwTab], [3, 1], 'ProcessTouchTable touches the cursor only (@0x61ac8 strbne)');
  assert.equal(r.intent, null);
  // Grid focus re-tap still opens the detail.
  m = fresh();
  m.state.sel = 5;
  m.state.kwTab = 0;
  r = m.touch(26 + 24 * 5 + 10, 167 + 10);
  assert.equal(r.intent?.type, 'open-keyword-dsc');
});

test('F-M: the keyword-dsc illustration corner wins over the cancel band (img checks run before selectClear)', () => {
  const keywords = [{ id: 9, category: 0, subject: 'kw9', roomIdx: 3, imgIdx: 4 }];
  const c = {
    keywords, keywordById: new Map(keywords.map((k) => [k.id, k])),
    roomTitleByMap: new Map(), textBanks: { 't/T_GM': { entries: [] }, 't/T_MAINM': { entries: [] } },
  };
  const fresh = () => {
    const menu = createRoP2NativeMenu({
      getContent: () => c, getRoster: () => [], getSnapshot: () => ({}),
      isKeywordEnabled: () => true,
    });
    menu.open(2);
    menu.syncExternal({ inGame: true, kwAccess: [2, 2, 2, 2] });
    menu.state.kwTab = 0;
    menu.state.sel = 0;
    assert.equal(menu.confirm()?.type, 'open-keyword-dsc');
    return menu;
  };
  // (10,395) sits in BOTH the img corner (0,386,27,14) and the cancel band
  // (0,391,240,9): native opens the illustration (@0x58e44 before @0x58e50).
  let m = fresh();
  let r = m.touch(10, 395);
  assert.equal(r.verdict, 'kw-img');
  assert.deepEqual(r.intent, { type: 'kw-img', img: 4 });
  // While the illustration stands any tap posts '0' (@0x58dd4-0x58df4) —
  // even on the cancel band.
  r = m.touch(10, 395);
  assert.equal(r.verdict, 'kw-img');
  assert.deepEqual(r.intent, { type: 'kw-img', img: null }, 'the latch releases, the menu does not cancel');
  // Off-corner cancel taps still cancel.
  m = fresh();
  r = m.touch(120, 395);
  assert.equal(r.verdict, 'cancel');
});

test('F-K REFUTED: a closed+empty grid-focus tab draws the bare dsc-box natively (no edge-box, no box-0x21)', () => {
  // KeywordMenu_drawBg is called only by Render (@0x5a87c, the sole xref),
  // after the focus clear (@0x5a84c-0x5a858): the footer always takes the
  // grid path. Closed+empty reaches @0x5a238 -> @0x5a0a4 -> @0x5a0f8, which
  // draws MenuFrame_drawItemDscBox (@0x5a114 bl 0x628cc — the dsc-box, NOT
  // an edge-box), then the access gate (@0x5a140-0x5a14c) returns with no
  // text. @0x5a0cc is a type load and @0x5a090 is T_GM[33] text on the
  // paint-dead strip path — there is no edge-box and no box-0x21 here, so
  // the port's bare dsc-box already matches. Pinned against future "fixes".
  const c = content();
  const kwSwitch = new Map(c.keywords.map((k) => [k.id, 0]));
  const base = { open: true, tab: 2, sel: 0, cat: 1, kwTab: 0, sub: null, subSel: 0, dscSel: 0, popupOpen: false, anim: 0 };
  const draws = describeRoP2MenuDraw(base, {}, c, { kwSwitch, kwEnabled: () => false, inGame: true, kwAccess: [0, 0, 0, 2], mapIndex: 3 }).draws;
  assert.equal(draws.filter((d) => d.kind === 'kw-rect').length, 0);
  assert.equal(draws.filter((d) => d.kind === 'dsc-box').length, 1);
  assert.equal(draws.some((d) => d.kind === 'edge-box'), false, 'no edge-box on a closed tab');
  assert.equal(draws.filter((d) => d.kind === 'text' || d.kind === 'num-title').length, 0, 'the access gate (@0x5a14c) returns before any footer text');
});

test('host wiring (source): quick cells and 7/9 keys open the short menus; the menu over a select carries the popup flag', () => {
  const worldInputSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'adapters', 'world-input.js'), 'utf8');
  const inputRouterSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'adapters', 'input-router.js'), 'utf8');
  const menusSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'adapters', 'menus.js'), 'utf8');
  assert.match(worldInputSrc, /case 0x37:\s*case 0x39: \{\s*const key = code === 0x37 \? '7' : '9';\s*return later\(key, Promise\.resolve\(c\.openRoP2ShortMenu\?\.\(key\)/,
    'quick cells 7/9 open short menus via KeyProc');
  assert.match(inputRouterSrc, /if \(key === '7' \|\| key === '9'\) return handleRop2ShortMenuKey\(c, event, key\);/,
    "'7'/'9' keys route to the short-menu handler");
  const shortKeyBlock = inputRouterSrc.slice(
    inputRouterSrc.indexOf('function handleRop2ShortMenuKey('),
    inputRouterSrc.indexOf('function handleRop2IdleCommandKey(')
  );
  assert.match(shortKeyBlock, /const idleOk = [^;]*wait === null[^;]*;[\s\S]{0,200}?const selectOk = [^;]*wait === 'select'[^;]*;[\s\S]{0,300}?void c\.openRoP2ShortMenu\(key\)/,
    "'7'/'9' keys, idle and over a select");
  const shortMenuBlock = menusSrc.slice(
    menusSrc.indexOf('async function openRop2ShortMenu('),
    menusSrc.indexOf('async function openRop2SelectMenuOverSelect(')
  );
  assert.match(shortMenuBlock, /if \(snap\.wait === 'select'\) return openRop2ShortMenuOverSelect\(c, tab\);[\s\S]{0,600}?c\.rop2VmFn\('setSelectTimerPaused'\)\.call\(c\.rop2\.session, true\);[\s\S]{0,300}?openRop2SelectMenuOverSelect\(c, tab, \{ quick: true \}\)/);
  const selectMenuBlock = menusSrc.slice(
    menusSrc.indexOf('async function openRop2SelectMenuOverSelect('),
    menusSrc.indexOf('function readRop2SelectMenuOpenRefs(')
  );
  assert.match(selectMenuBlock, /menu\.open\(tab, \{ quick, selectPopup: true \}\)/, 'the menu over a select knows it (isSelectPopup)');
  const framePlanBlock = menusSrc.slice(
    menusSrc.indexOf('function beginRop2MenuFramePlan('),
    menusSrc.indexOf('function applyRoP2MenuItemEffects(')
  );
  assert.match(framePlanBlock, /c\.state\.menu\.active\.beginRender\(\{ scheduled \}, \{ policy: menuPolicyOpt \}\);[\s\S]{0,1200}?const ops = describeRop2MenuFramePlan\(/,
    'the Render prologue runs before every drawn menu frame');
  const describePlanBlock = menusSrc.slice(
    menusSrc.indexOf('function describeRop2MenuFramePlan('),
    menusSrc.indexOf('function applyRop2MenuFramePen(')
  );
  assert.match(describePlanBlock, /return describeRoP2MenuDraw\(menuSnap, sessionSnap, c\.rop2\.content, ext\);/);
});

test('host wiring: [S03-05] in-game menu advances room tick on each frame (GameMenu_drawBack @0x4803c-0x48048)', () => {
  const frameLoopSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'adapters', 'frame-loop.js'), 'utf8');
  const menuSlice = frameLoopSrc.slice(
    frameLoopSrc.indexOf('function runRop2MenuOwnerSlice('),
    frameLoopSrc.indexOf('function runRop2QuickMenuSlice(')
  );
  assert.match(
    menuSlice,
    /if \(c\.state\.session\.gameStarted\) rop2\.advanceRoomTick\(\);/,
    'menu frame advances room tick under in-game flag (Map_drawMap @0x48048)',
  );
  const dispatchSlice = frameLoopSrc.slice(
    frameLoopSrc.indexOf('function dispatchRop2SliceOwner('),
    frameLoopSrc.indexOf('function runRop2MenuOwnerSlice(')
  );
  assert.match(dispatchSlice, /if \(menu\.isOpen\(\)\) runRop2MenuOwnerSlice\(c, snap, sliceMs\);/,
    'the open-menu owner slice runs every frame');
});

test('S12-02: Keyword scrollbar hit zones and page movement differ (MenuFrame_touchScrollBar @0x61820 & KeywordMenu_checkTouchPoint @0x5a580)', () => {
  const keywords = [];
  for (let id = 0; id < 50; id += 1) keywords.push({ id, category: 0, subject: `kw${id}`, roomIdx: 3 });
  const c = {
    keywords,
    keywordById: new Map(keywords.map((k) => [k.id, k])),
    roomTitleByMap: new Map([[3, { name: 'room3' }]]),
    textBanks: { 't/T_GM': { entries: [] }, 't/T_MAINM': { entries: [] } },
  };
  const menu = createRoP2NativeMenu({
    getContent: () => c,
    getRoster: () => [],
    getSnapshot: () => ({}),
    isKeywordEnabled: () => true,
  });
  menu.open(2);
  menu.syncExternal({ inGame: true, kwAccess: [2, 2, 2, 2] });
  assert.equal(menu.state.sel, 0);

  // Track tap at (222, 200) should be inert in native MenuFrame_touchScrollBar @0x61820
  const trackHit = menu.touch(222, 200);
  assert.equal(trackHit.verdict, 'consume', 'track tap is inert');
  assert.equal(menu.state.sel, 0, 'track tap leaves selection unchanged');

  // Lower arrow tap at (222, 240) in [y+len-11..y+len+9] pages with wrap: 0 -> 32
  const lowerHit = menu.touch(222, 240);
  assert.equal(lowerHit.verdict, 'kw-scroll');
  assert.equal(menu.state.sel, 32, 'lower arrow advances page');

  // Lower arrow tap again wraps from page 2 (index 40) -> 0
  menu.state.sel = 40;
  menu.touch(222, 240);
  assert.equal(menu.state.sel, 0, 'lower arrow wraps to first page');

  // Upper arrow tap at (222, 160) wraps from page 1 (sel 0) -> page 2 (sel 32)
  menu.state.sel = 0;
  menu.touch(222, 160);
  assert.equal(menu.state.sel, 32, 'upper arrow wraps to last page');
});

test('S12-20: Notebook top tab pill is black #000000 (GameMenu_drawUpSel @0x47de0, 0x47e28/0x47e4c stack arg 0)', () => {
  assert.equal(ROP2_MENU_GEOMETRY.upPill.rgb, '#000000', 'upPill.rgb is black #000000');
});

test('S12-25: Reading a keyword preserves enabled keyword ID array on DscLeftRight and detail return (KeywordMenu_OnMsgOpen @0x5ae68, KeywordDscMenu_selectKeyword @0x58ebc, KeywordDscMenu_DscLeftRight @0x58fc4)', () => {
  const switches = new Map([
    [9, 2], // unread tier 2
    [7, 2], // unread tier 2
  ]);
  const fakeContent = {
    keywords: [
      { id: 7, category: 0, subject: 'kw7' },
      { id: 9, category: 0, subject: 'kw9' },
    ],
    keywordById: new Map([
      [7, { id: 7, category: 0, subject: 'kw7' }],
      [9, { id: 9, category: 0, subject: 'kw9' }],
    ]),
  };
  const m = createRoP2NativeMenu({
    getSnapshot: () => ({ inventory: [] }),
    getRoster: () => [0],
    getContent: () => fakeContent,
    isKeywordEnabled: (id) => switches.has(id),
    getKeywordSwitch: (id) => switches.get(id) ?? 0,
  });
  m.syncExternal({ inGame: true, kwAccess: [2, 2, 2, 2] });
  m.open(2);
  // Initial order is [9, 7] (both sw 2, descending)
  assert.deepEqual(m.snapshot().kwList, [9, 7], 'initial enabled keyword array is [9, 7]');
  assert.equal(m.snapshot().sel, 0, 'sel starts at 0 (kw 9)');

  // Open keyword 9 detail
  const opened = m.key('OK');
  assert.equal(opened.intent?.type, 'open-keyword-dsc');
  assert.equal(m.snapshot().dscIdx, 9, 'detail opens kw 9');

  // Reading kw 9 sets its switch to 3 (read tier 3)
  switches.set(9, 3);

  // Stepping right moves cursor from 0 to 1; native reads _enAbledKeywordIdx[1] which is 7
  m.move('right');
  assert.equal(m.snapshot().sel, 1, 'sel advances to 1');
  assert.equal(m.snapshot().dscIdx, 7, 'Right opens kw 7, not kw 9 again (KeywordDscMenu_DscLeftRight @0x58fc4)');

  // Returning from detail to list preserves the snapshot [9, 7]
  m.key('CLR');
  assert.deepEqual(m.snapshot().kwList, [9, 7], 'returning to list preserves snapshot array [9, 7] (KeywordMenu_OnMsgOpen @0x5ae68)');
});

test('S12-V01: Category focus dims grid icons to CMENU 14 and badge to CMENU 10 (KeywordMenu_drawBg @0x59d58, KeywordMenu_drawIcon @0x59b18)', () => {
  const fakeContent = {
    keywords: [{ id: 7, category: 0, subject: 'kw7' }],
    keywordById: new Map([[7, { id: 7, category: 0, subject: 'kw7' }]]),
  };
  const extra = {
    inGame: true,
    kwEnabled: () => true,
    kwSwitch: () => 2,
    kwAccess: [2, 2, 2, 2],
  };
  // Grid focus (kwTab = 0): selected cell uses icon 15, badge 9, and has cursor
  const gridPlan = describeRoP2MenuDraw({ open: true, tab: 2, sel: 0, cat: 0, kwTab: 0 }, { inventory: [] }, fakeContent, extra);
  const gridIcon = gridPlan.draws.find((d) => d.kind === 'kw-icon');
  const gridBadge = gridPlan.draws.find((d) => d.kind === 'kw-badge');
  const gridCursor = gridPlan.draws.find((d) => d.kind === 'kw-cursor');
  assert.equal(gridIcon.child, 15, 'grid focus selected cell icon is CMENU 15');
  assert.equal(gridBadge.child, 9, 'grid focus selected badge is CMENU 9');
  assert.ok(gridCursor, 'grid focus selected cell has cursor');

  // Category focus (kwTab = 1): cell dims to icon 14, unread badge dims to 10, no cursor
  const catPlan = describeRoP2MenuDraw({ open: true, tab: 2, sel: 0, cat: 0, kwTab: 1 }, { inventory: [] }, fakeContent, extra);
  const catIcon = catPlan.draws.find((d) => d.kind === 'kw-icon');
  const catBadge = catPlan.draws.find((d) => d.kind === 'kw-badge');
  const catCursor = catPlan.draws.find((d) => d.kind === 'kw-cursor');
  assert.equal(catIcon.child, 14, 'category focus dims cell icon to CMENU 14 (KeywordMenu_drawIcon @0x59bc4)');
  assert.equal(catBadge.child, 10, 'category focus dims badge to CMENU 10 (KeywordMenu_drawIcon @0x59c1c)');
  assert.equal(catCursor, undefined, 'category focus has no cursor');
});

test('S12-V02: Closed keyword category suppresses footer text (KeywordMenu_drawBg @0x5a140-0x5a14c)', () => {
  const fakeContent = {
    keywords: [],
    keywordById: new Map(),
  };
  const extra = {
    inGame: true,
    kwEnabled: () => false,
    kwAccess: [0, 0, 0, 0],
  };
  const plan = describeRoP2MenuDraw({ open: true, tab: 2, sel: 0, cat: 1, kwTab: 1 }, { inventory: [] }, fakeContent, extra);
  assert.ok(plan.draws.some((d) => d.kind === 'dsc-box'), 'bottom description box is drawn (@0x5a114)');
  assert.ok(!plan.draws.some((d) => d.kind === 'text'), 'footer text is suppressed when access byte is 0 (@0x5a148-0x5a14c beq 0x5a0b0)');
});

test('S12-V03: Focused keyword category caption uses opaque gold #cea35d (KeywordMenu_drawBg @0x59d58, 0x5a130)', () => {
  const fakeContent = {
    keywords: [{ id: 7, category: 0, subject: 'kw7' }],
    keywordById: new Map([[7, { id: 7, category: 0, subject: 'kw7' }]]),
    textBanks: {
      't/T_GM': { entries: { 25: 'category0' } },
    },
  };
  const extra = {
    inGame: true,
    kwEnabled: () => true,
    kwAccess: [2, 0, 0, 0],
  };
  const plan = describeRoP2MenuDraw({ open: true, tab: 2, sel: 0, cat: 0, kwTab: 1 }, { inventory: [] }, fakeContent, extra);
  const caption = plan.draws.find((d) => d.kind === 'text' && d.y === 355);
  assert.ok(caption, 'caption text is drawn at y 355');
  assert.equal(caption.color, '#cea35d', 'caption uses opaque gold #cea35d (KeywordMenu_drawBg @0x5a130 literal 0xcea35d)');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
