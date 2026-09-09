import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { GameSession } from '../src/game/vm.js';
import { isRoomIdle } from '../src/game/player-actions.js';
import { nativeSequenceCollisionRect } from '../src/render/native-cursor.js';
import { loadSprites } from '../src/resources/sprites.js';
import { fnSource } from './helpers/host-input-source.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const mapsJson = JSON.parse(readFileSync(new URL('../public/assets/maps.json', import.meta.url)));
const spritesJson = JSON.parse(readFileSync(new URL('../public/assets/sprites.json', import.meta.url)));
const sprites = loadSprites(spritesJson);
const probe = spawnSync(process.execPath, ['tools/rop-audit/run-native-elf.mjs', '--probe'], {
  cwd: root, encoding: 'utf8', windowsHide: true,
  env: { ...process.env, PYTHONPATH: resolve(root, '.analysis/native-audit/deps') },
});
const python = probe.status === 0 ? JSON.parse(probe.stdout).python : null;

// SS_LoadSpriteDataColl 0x5d6e4..0x5d700 stores FE+1 as FF; SS_getColW/H
// 0x5cb30/0x5cb3c read it signed. checkCollision 0x2ff8c rejects only zero.
// Cursor_CheckObject 0x30688..0x3072c chooses sprites before zones, and
// Cursor_doingOkKey 0x30a10..0x30a18 keeps -999 from dispatching a zone event.
test('S05-04 original VFS sprite caches and ARM collision preserve the three no-event dead spots', {
  skip: python ? false : 'requires Python with Capstone/pyelftools/Unicorn',
}, () => {
  const result = spawnSync(python, ['-I', '-B', 'tests/helpers/s05-native.py', 'phantom'], {
    cwd: root, encoding: 'utf8', windowsHide: true, timeout: 30000,
  });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), {
    rects: [
      [[1, 0, -1, -1], [1, 1, -1, -1], [1, 1, -1, -1]],
      [[1, 1, -1, -1], [1, 1, -1, -1], [1, 1, -1, -1]],
      [[1, 1, -1, -1], [1, 1, -1, -1], [1, 1, -1, -1]],
    ], targets: [-999, -999, -999, 4, 5, 6], dispatches: [[], [], [], [4], [5], [6]],
  });
});

function room(x, y) {
  const map = mapsJson.maps.find(m => m.id === 32);
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions: { [map.imageId]: { w: 240, h: 176 } } });
  session.enterMap(32);
  session.endEventToIdle(); // Isolate input after the entry fade; keep C0's real zones/sprites.
  session.setCursorPos(x, y); session.refreshNativeCursorContact();
  return session;
}

function confirm(session) {
  const input = session.nativeCursorInput, owner = { input };
  const calls = [], actualInspect = session.inspect.bind(session);
  session.inspect = id => { calls.push(id); return actualInspect(id); };
  const noop = () => {};
  const c = vm.createContext({ session, currentNativeCursorOwner: () => owner,
    gate: { isCurrent: token => token === 7 }, request: 7, maps: session.mapsById, sprites,
    isRoomIdle, tapUsesItem: () => false, armedUseSlot: null, useCursorArmed: false,
    shouldPauseTimerOnConfirm: () => false, nativeMenu: { isOpen: () => false },
    consumeEntryEffects: noop, dialogueKeyOf: () => null, lastSnap: session.snapshot(),
    lastDialogueKey: null, syncPlacedBank: noop, ensureTrack: noop, trackKeyFor: () => null,
    lastPanelSig: null, syncChrome: noop,
  });
  vm.runInContext(fnSource('finishNativeCursorPaint'), c);
  input.pressOk('examine', 4);
  for (let frame = 0; frame < 4; frame++) {
    assert.equal(c.finishNativeCursorPaint({ owner, motion: { ...input.confirmation } }, 7), frame === 3);
  }
  return calls;
}

for (const [index, point, control, event] of [
  [3, [30, 120], [10, 110], 4], [4, [70, 92], [60, 65], 5], [5, [90, 75], [85, 55], 6],
]) test(`Approved ROP1-B17 (S05-04): room32 sprite${index} with negative size does not block zone${event - 4}`, () => {
  const roomPoint = room(...point);
  // Approved ROP1-B17 (S05-04): APK hits sprite with -1x-1 size; port ignores nonpositive sizes and hits the zone.
  assert.deepEqual(roomPoint.nativeCursorInput.contact.hit, { kind: 'zone', index: event - 4, eventId: event });
  const def = sprites.get(`os/_SPR_ANI_${91 + index}`);
  for (let motion = 0; motion < def.parsed.sequences.length; motion++) {
    const rect = nativeSequenceCollisionRect(def, 0, 0, motion);
    assert.equal(rect.w, -1); assert.equal(rect.h, -1);
  }
  assert.deepEqual(confirm(roomPoint), [event]);
  const active = room(...control);
  assert.deepEqual(active.nativeCursorInput.contact.hit, { kind: 'zone', index: event - 4, eventId: event });
  assert.deepEqual(confirm(active), [event]);
});
