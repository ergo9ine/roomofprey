/**
 * S06-V03/S11-R30-01 (pack-1 status-line sweep): dismissing an acquisition
 * popup and a combine/disassembly success write no port-only sentence
 * into the aria-live #status line in pack 1; packs 2-6 keep theirs.
 *
 * Native (EventMgr_KeyPressed 0x378fc -> EventMgr_closeEvtPopup 0x354dc,
 * a 44-byte leaf with three byte stores; processItemMerge 0x4b4b0 ->
 * ItemMenu_setNotifyItem -> EventMgr_setEvtPopup; processItemDisAsm
 * 0x4b67c -> ItemMenu_setNotifyItem, one output per OK via
 * ItemMenu_checkGetItemList 0x4aca4): no post-dismiss or success toast
 * exists; the only player-visible result is the in-frame '입수' box.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { GameSession } from '../src/game/vm.js';
import { createPack1NativeRandom } from '../src/game/native-random.js';
import { insertItem } from '../src/game/state.js';
import { loadCatalogs } from '../src/resources/catalogs.js';
import * as playerActions from '../src/game/player-actions.js';
import { combineItems, disassembleItem, armCombineSlot, dismissAcquisition } from '../src/game/player-actions.js';
import { acquisitionIdentityOf, popupAckStillValid } from '../src/ui/native-acquisition.js';
import { loadFunctions } from './helpers/host-input-source.js';
import { inventoryHost } from './helpers/s11-inventory-host.js';

const json = (name) => JSON.parse(fs.readFileSync(new URL(`../public/assets/${name}.json`, import.meta.url), 'utf8'));
const catalogs = loadCatalogs(json('catalogs'));
const noop = () => {};

// --------------------------------------------------------------- dismiss
function popupSession(pack) {
  const map = {
    id: 900, imageId: 0, musicId: 0, doors: [], sprites: [], zones: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: Buffer.from([23, 0]).toString('hex') }] },
    strings: { entries: [{ id: 7, text: 'NEXT BODY' }] },
  };
  const session = new GameSession({
    mapsJson: { maps: [map] }, spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 240, h: 320 } }, nativeRandom: createPack1NativeRandom(),
  });
  session.loadMap(900);
  session.drainEffects();
  assert.equal(session.snapshot().wait, 'popup', 'the fixture waits on an acquisition popup');
  session.gamePack = { ...session.gamePack, id: pack };
  return session;
}

function dismissHost(pack) {
  const session = popupSession(pack);
  const notices = [];
  const c = vm.createContext({
    GAME_PACK: { id: pack },
    session, catalogs, request: 1, gate: { isCurrent: (token) => token === 1 },
    acquisitionIdentityOf, popupAckStillValid, dismissAcquisition,
    screen: 'game', halt: null, paused: false, mg: null,
    sessionPopupSeq: 0, lastSnap: session.snapshot(), lastPanelSig: 'before',
    notify: (message) => notices.push(String(message)), syncChrome: noop,
    runAction: (_label, thunk) => thunk(1),
    pageIndex: 2, revealShown: 3, lastDialogueKey: 'old', gameFrame: 10,
    portraits: { reset: noop }, pagesCache: { key: 'p', pages: [] },
    consumeEntryEffects: noop, syncPlacedBank: noop, ensureTrack: noop,
    trackKeyFor: () => null, dialogueKeyOf: () => null,
    paintOwner: { busy: () => false }, renderGame: noop,
  });
  loadFunctions(c, ['dismissPopupOfType']);
  return { c, session, notices };
}

test('acquisition dismiss writes no status sentence in pack 1, keeps it in other packs', () => {
  const p1 = dismissHost(1);
  p1.c.dismissPopupOfType(0);
  assert.equal(p1.session.popup, null, 'the descriptor still closes');
  assert.deepEqual(p1.notices, [], 'pack 1 announces nothing after dismiss');

  // The nativeOwner arm serves packs 1-2, but its capturedRequest guard
  // (request !== capturedRequest for non-pack-1) keeps pack 2 out of it in
  // production; the legacy dismiss arm (packs 3-6, untouched) is the live
  // other-pack path and must still announce.
  const p3 = dismissHost(3);
  p3.c.dismissPopupOfType(0);
  assert.equal(p3.session.popup, null, 'the descriptor still closes');
  assert.equal(p3.notices.length, 1, 'other packs still announce the dismissal');
  assert.match(p3.notices[0], /^[^:]+: .+/, 'the heading/subject sentence is unchanged');
});

// --------------------------------------------------------------- combine
function inventory(pack, items) {
  const h = inventoryHost({ pack, item: items[0] });
  for (const item of items.slice(1)) insertItem(h.session.game, item);
  Object.assign(h.c, {
    combineItems, disassembleItem, armCombineSlot,
    savePopupArmedTuple: playerActions.savePopupArmedTuple,
    restorePopupArmedTuple: playerActions.restorePopupArmedTuple,
    discardPopupArmedTuple: playerActions.discardPopupArmedTuple,
    ensureNativeMenuLayer: () => null,
    syncPlacedBank: noop, requestMenuPaint: noop,
    isPhoneKeyEvent: () => false,
    menuAcquireQueue: [], menuAcquireGen: 0, retireAcquireMount: noop,
  });
  loadFunctions(h.c, ['closeNativeMenu', 'setMenuAcquireQueue']);
  return h;
}
const bag = (h) => h.session.snapshot().inventory;

function combine(h) {
  h.send('Enter'); // item popup for slot 0
  h.send('ArrowRight'); // popup row 1: 합치기
  h.send('Enter'); // arm the merge
  h.send('Enter'); // close the merge instruction notice
  h.send('ArrowRight'); // move to slot 1 (second ingredient)
  h.send('Enter'); // confirm the merge
}

test('combine success writes no status sentence in pack 1, keeps it in pack 2', () => {
  const p1 = inventory(1, [1, 2]); // 라이터 + 초 -> 녹은 초
  combine(p1);
  assert.ok(bag(p1).includes(3), 'the merged item is in the bag');
  assert.ok(
    p1.notices.some((n) => n.includes('조합템을 선택하세요.')),
    'the in-frame merge instruction still mirrors to #status',
  );
  assert.ok(
    !p1.notices.some((n) => n.includes('조합 성공!')),
    'pack 1 announces no combine-success sentence',
  );

  const p2 = inventory(2, [1, 2]);
  combine(p2);
  assert.ok(bag(p2).includes(3), 'the merged item is in the bag');
  assert.ok(
    p2.notices.some((n) => n.includes('조합 성공!')),
    'pack 2 still announces the combine success',
  );
});

test('disassembly success writes no status sentence in pack 1, keeps it in pack 2', () => {
  const disItem = catalogs.groups['0'].rows.findIndex((row) => row.disAsmIdx >= 0);
  assert.ok(disItem >= 0, 'a disassemblable catalog row exists');
  const drive = (pack) => {
    const h = inventory(pack, [disItem]);
    h.send('Enter'); // item popup for slot 0
    h.send('ArrowRight'); // popup row 1
    h.send('ArrowRight'); // popup row 2: 분해
    h.send('Enter'); // disassemble
    return h;
  };
  const p1 = drive(1);
  assert.ok(!bag(p1).includes(disItem), 'the source item is consumed');
  assert.ok(
    !p1.notices.some((n) => n.includes('분해 성공!')),
    'pack 1 announces no disassembly-success sentence',
  );

  const p2 = drive(2);
  assert.ok(!bag(p2).includes(disItem), 'the source item is consumed');
  assert.ok(
    p2.notices.some((n) => n.includes('분해 성공!')),
    'pack 2 still announces the disassembly success',
  );
});
