/**
 * S06-R30-01/S10-02/S11-R30-01/S05-V01: the pack-1 HUD '1'/'3' keys, the
 * bag 사용 option and the armed-item OK write no port-only sentence into
 * the aria-live #status line; packs 2-6 keep theirs.
 *
 * Native (GameFrame_KeyProcess 0x3d784: key '1' 0x3da40 ->
 * GameData_initOtherUser 0x3b5b4 + Cursor_changeCursor 0x2fd94, key '3'
 * 0x3da58 -> Cursor_changeItem 0x30c84 -> GameData_changeNextUseItem
 * 0x3c2e0; Cursor_doingOkKey 0x309e4; ItemPopupList_setUseItemMode
 * 0x4b750): each action changes only the cursor/use tuple; no text,
 * popup or notice call exists on any of these paths.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { GameSession } from '../src/game/vm.js';
import { insertItem } from '../src/game/state.js';
import { loadCatalogs } from '../src/resources/catalogs.js';
import { resetUseActor, cycleUseItem, inspectItem, pickUseSlot } from '../src/game/player-actions.js';
import { loadFunctions } from './helpers/host-input-source.js';
import { inventoryHost } from './helpers/s11-inventory-host.js';

const json = (name) => JSON.parse(fs.readFileSync(new URL(`../public/assets/${name}.json`, import.meta.url), 'utf8'));
const mapsJson = json('maps'), spritesJson = json('sprites'), catalogs = loadCatalogs(json('catalogs'));

// applyMenuUseSlot runs through the real bag item popup (inventory host):
// Enter opens the popup, the next Enter confirms 사용.
test('bag 사용 writes no status sentence in pack 1, keeps it in pack 2', () => {
  const p1 = inventoryHost({ pack: 1, item: 13 });
  p1.send('Enter');
  p1.send('Enter');
  assert.deepEqual([...p1.session.game.useData], [13, 0, 0], 'the armed tuple still changes');
  assert.deepEqual(
    p1.notices.filter((n) => n.includes('사용 선택')),
    [],
    'pack 1 announces no item-selection sentence',
  );

  const p2 = inventoryHost({ pack: 2, item: 13 });
  p2.send('Enter');
  p2.send('Enter');
  assert.deepEqual([...p2.session.game.useData], [13, 0, 0], 'the armed tuple still changes');
  assert.ok(
    p2.notices.some((n) => n.includes('사용 선택: 조사 지점을 터치하세요.')),
    'pack 2 still announces the item-selection sentence',
  );
});

// Keys 1 and 3 run through the queued room keys (resetActorAction /
// cycleItemAction). The queue is drained here by calling the production
// functions with fromProcess=true (pack 1) / false (other packs); the
// thunk state changes (real player-actions facades) are unchanged.
function makeActorHost(pack) {
  const session = new GameSession({ mapsJson, spritesJson });
  insertItem(session.game, 13);
  session.gamePack = { ...session.gamePack, id: pack };
  const notices = [];
  const c = vm.createContext({
    GAME_PACK: { id: pack },
    session, catalogs,
    notify: (message) => notices.push(String(message)),
    syncChrome: () => {},
    isRoomIdle: () => true,
    runAction: (_label, thunk) => thunk(1),
    resetUseActor, cycleUseItem, inspectItem,
    describeCursor: () => ({ mode: 'examine' }),
    resolveSceneLayout: () => ({}),
    maps: new Map(), sprites: new Map(),
  });
  loadFunctions(c, ['resetActorAction', 'cycleItemAction']);
  return { c, session, notices };
}

test('key 1 (cursor-reset) writes no status sentence in pack 1, keeps it in pack 2', () => {
  const p1 = makeActorHost(1);
  p1.c.resetActorAction(true);
  assert.equal(p1.session.game.useData[2], -1, 'the actor clears like the native key 1');
  assert.deepEqual(p1.notices, [], 'pack 1 announces nothing on key 1');

  const p2 = makeActorHost(2);
  p2.c.resetActorAction(false);
  assert.equal(p2.session.game.useData[2], -1, 'the actor clears like the native key 1');
  assert.deepEqual(p2.notices, ['커서를 되돌렸습니다.'], 'pack 2 still announces the reset');
});

test('key 3 (item cycle) writes no status sentence in pack 1, keeps it in pack 2', () => {
  const p1 = makeActorHost(1);
  pickUseSlot(p1.session, 0);
  assert.deepEqual([...p1.session.game.useData], [13, 0, 0], 'item armed');
  p1.c.resetActorAction(true); // back to the examine cursor, item retained
  p1.c.cycleItemAction(true);
  assert.equal(p1.c.useCursorArmed, true, 'key 3 still arms the item cursor');
  assert.deepEqual(p1.notices, [], 'pack 1 announces nothing on key 3');

  const p2 = makeActorHost(2);
  pickUseSlot(p2.session, 0);
  p2.c.resetActorAction(false);
  p2.c.cycleItemAction(false);
  assert.equal(p2.c.useCursorArmed, true, 'key 3 still arms the item cursor');
  assert.ok(
    p2.notices.some((n) => n.includes('사용 선택: 조사 지점을 터치하세요.')),
    'pack 2 still announces the item-selection sentence',
  );
});
