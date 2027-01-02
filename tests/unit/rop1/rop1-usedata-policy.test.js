// WEB-06 / WEB-09 behavioral regression tests for the Pack 1 _useData
// lifecycle and the opcode-15 effect-bank receipt.
//
// WEB-06: with ROP1-B129 disabled (strict-original, or patched with a
// B129 override off) the native process tuple survives new game and
// checkpoint continue: a cold process starts at {0,0,0} (so the first
// numeric-3 cycle arms slot 1 of a two-item bag), while a warm process
// retains the current runtime tuple — including an explicit
// {-1,-1,-1} — never a tuple read back from the save record. With
// B129 enabled the approved reset to {-1,-1,-1} is unchanged, as are
// room-change handling and the other packs.
//
// WEB-09: opcode 15 with spriteId != 0 selects the effect's own bank
// when B12 or B74 is enabled and records the representative patch once:
// B12 alone records B12, B74 alone or both record B74, neither records
// nothing and selects no own bank.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { cycleUseItem, pickUseSlot } from '../../../src/packs/rop1/application/player-actions.js';
import { ROP1_PACK, ROP2_PACK } from '../../../src/game/registry.js';
import { GameSession } from '../../../src/packs/rop1/application/vm.js';
import { createPatchPolicy } from '../../../src/packs/rop1/domain/patches/policy.js';
import { createRop1HostState } from '../../../src/packs/rop1/adapters/state.js';
import { loadManifest } from '../../../src/resources/assets.js';
import { loadCatalogs } from '../../../src/resources/catalogs.js';
import { loadSprites } from '../../../src/resources/sprites.js';
import { loadGame, saveGame } from '../../../src/packs/rop1/application/saves.js';
import { createRop1HostContext } from '../../helpers/rop1-host-test-harness.js';

const assetJson = (name) => JSON.parse(
  readFileSync(new URL(`../../../public/assets/${name}.json`, import.meta.url), 'utf8'));
const catalogs = loadCatalogs(assetJson('catalogs'));
const manifest = loadManifest(assetJson('manifest'));
const sprites = loadSprites(assetJson('sprites'));
const mapsRaw = assetJson('maps');
const spritesRaw = assetJson('sprites');

try {
  if (typeof globalThis.localStorage === 'undefined') {
    globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
  }
} catch {
  /* expected: a sandboxed global may reject the storage seam */
}

const strictPolicy = () => createPatchPolicy({ mode: 'strict-original' });
const patchedPolicy = (overrides) => createPatchPolicy({
  mode: 'patched',
  ...(overrides === undefined ? {} : { overrides }),
});
const b129OffPolicy = () => patchedPolicy({ 'ROP1-B129': false });

// Synthetic room (controlled fixture, not an earned-story claim): empty
// condition chunk 0 so map entry settles idle immediately.
const room = (id) => ({
  id, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
  conditions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '' }, { id: 2, hex: '01' }] },
  functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '1303' }] },
  strings: { entries: [] },
});
const sessionDeps = () => ({
  mapsJson: { maps: [room(105), room(106), room(900), room(901)] },
  spritesJson: { sprites: [] },
  imageDimensions: { 0: { w: 240, h: 206 } },
  gamePack: ROP1_PACK,
});
function makeSession({ policy, nativeUseData } = {}) {
  return new GameSession({
    ...sessionDeps(),
    ...(policy === undefined ? {} : { policy }),
    ...(nativeUseData === undefined ? {} : { nativeUseData }),
  });
}
function seedCheckpoint(policy) {
  const seed = makeSession({ policy });
  seed.loadMap(105);
  seed.game.itemSlots = [42, 43];
  // Selection held at save time: Continue must NOT resurrect it.
  seed.game.useData = [42, 0, 0];
  return seed.exportCheckpoint();
}
function importWith(policy, nativeUseData, checkpoint = seedCheckpoint(policy)) {
  return GameSession.importCheckpoint(checkpoint, {
    ...sessionDeps(),
    policy,
    ...(nativeUseData === undefined ? {} : { nativeUseData }),
  });
}
function cycleRows(session, times = 3) {
  const rows = [];
  for (let i = 0; i < times; i += 1) {
    const moved = cycleUseItem(session);
    rows.push({
      moved: moved === null ? null : { slot: moved.slot, type: moved.type },
      useData: [...session.game.useData],
    });
  }
  return rows;
}
const slotsOf = (rows) => rows.map((row) => (row.moved === null ? null : row.moved.slot));

test('WEB-06 cold constructor: strict/B129-off boots {0,0,0}, B129-on boots the reset tuple', () => {
  assert.deepEqual(makeSession({ policy: strictPolicy() }).snapshot().useData, [0, 0, 0]);
  assert.deepEqual(makeSession({ policy: b129OffPolicy() }).snapshot().useData, [0, 0, 0]);
  assert.deepEqual(makeSession({ policy: patchedPolicy() }).snapshot().useData, [-1, -1, -1]);
  // An explicit host handoff always wins as the current runtime tuple.
  assert.deepEqual(
    makeSession({ policy: strictPolicy(), nativeUseData: [29, 0, -1] }).snapshot().useData,
    [29, 0, -1]);
  assert.deepEqual(
    makeSession({ policy: patchedPolicy(), nativeUseData: [29, 0, -1] }).snapshot().useData,
    [29, 0, -1]);
});

test('WEB-06 cold new game carries {0,0,0} through startNewGame; B129-on resets', () => {
  const cold = makeSession({ policy: strictPolicy() });
  cold.startNewGame({ route: 0 });
  assert.deepEqual(cold.game.useData, [0, 0, 0]);
  cold.game.itemSlots = [42, 43];
  const rows = cycleRows(cold);
  assert.deepEqual(slotsOf(rows), [1, 0, 1]);
  assert.deepEqual(rows.map((row) => row.useData), [[43, 1, -1], [42, 0, -1], [43, 1, -1]]);

  const off = makeSession({ policy: b129OffPolicy() });
  off.startNewGame({ route: 0 });
  assert.deepEqual(off.game.useData, [0, 0, 0]);

  const on = makeSession({ policy: patchedPolicy() });
  on.startNewGame({ route: 0 });
  assert.deepEqual(on.game.useData, [-1, -1, -1]);
  on.game.itemSlots = [42, 43];
  assert.deepEqual(slotsOf(cycleRows(on)), [0, 1, 0]);
});

test('WEB-06 warm restart on the same session retains the runtime tuple only while B129 is off', () => {
  const warm = makeSession({ policy: strictPolicy() });
  warm.loadMap(105);
  warm.game.itemSlots = [42, 43];
  pickUseSlot(warm, 1);
  assert.deepEqual(warm.game.useData, [43, 1, 0]);
  warm.startNewGame({ route: 0 });
  assert.deepEqual(warm.game.useData, [43, 1, 0]);
  warm.game.itemSlots = [42, 43];
  assert.deepEqual(slotsOf(cycleRows(warm)), [0, 1, 0]);

  const on = makeSession({ policy: patchedPolicy() });
  on.loadMap(105);
  on.game.itemSlots = [42, 43];
  pickUseSlot(on, 1);
  on.startNewGame({ route: 0 });
  assert.deepEqual(on.game.useData, [-1, -1, -1]);
});

test('WEB-06 new game twice on the same session retains the latest runtime tuple while B129 is off', () => {
  for (const makePolicy of [strictPolicy, b129OffPolicy]) {
    const session = makeSession({ policy: makePolicy() });
    session.loadMap(105);
    session.game.itemSlots = [42, 43];
    pickUseSlot(session, 1);
    assert.deepEqual(session.game.useData, [43, 1, 0]);
    session.startNewGame({ route: 0 });
    assert.deepEqual(session.game.useData, [43, 1, 0], 'first restart keeps the live selection');
    session.game.itemSlots = [42, 43];
    pickUseSlot(session, 0);
    assert.deepEqual(session.game.useData, [42, 0, 0]);
    session.startNewGame({ route: 0 });
    assert.deepEqual(session.game.useData, [42, 0, 0], 'second restart keeps the latest selection');
    session.game.itemSlots = [42, 43];
    assert.deepEqual(slotsOf(cycleRows(session)), [1, 0, 1]);
  }

  const on = makeSession({ policy: patchedPolicy() });
  on.loadMap(105);
  on.game.itemSlots = [42, 43];
  pickUseSlot(on, 1);
  on.startNewGame({ route: 0 });
  on.game.itemSlots = [42, 43];
  pickUseSlot(on, 0);
  on.startNewGame({ route: 0 });
  assert.deepEqual(on.game.useData, [-1, -1, -1], 'B129-on resets on every new game');
});

test('WEB-06 checkpoint-then-new with a live selection retains that selection while B129 is off', () => {
  for (const makePolicy of [strictPolicy, b129OffPolicy]) {
    const session = importWith(makePolicy(), [43, 1, -1]);
    assert.deepEqual(session.game.useData, [43, 1, -1]);
    pickUseSlot(session, 0);
    assert.deepEqual(session.game.useData, [42, 0, 0]);
    session.startNewGame({ route: 0 });
    assert.deepEqual(session.game.useData, [42, 0, 0]);
    session.game.itemSlots = [42, 43];
    assert.deepEqual(slotsOf(cycleRows(session)), [1, 0, 1]);
  }

  const on = importWith(patchedPolicy(), [43, 1, -1], seedCheckpoint(patchedPolicy()));
  assert.deepEqual(on.game.useData, [-1, -1, -1], 'B129-on continue starts from the reset tuple');
  pickUseSlot(on, 1);
  on.startNewGame({ route: 0 });
  assert.deepEqual(on.game.useData, [-1, -1, -1], 'B129-on new game after continue resets again');
});

test('WEB-06 deferred new game (host loader6 shape) carries the tuple at consume time', () => {
  const warm = makeSession({ policy: strictPolicy(), nativeUseData: [43, 1, -1] });
  warm.startNewGame({ route: 0, deferLoader: true });
  assert.equal(warm.wait, 'loader');
  assert.deepEqual(warm.game.useData, [43, 1, -1]);
  warm.tick();
  assert.equal(warm.mapId, 105);
  assert.deepEqual(warm.game.useData, [43, 1, -1]);
  warm.game.itemSlots = [42, 43];
  assert.deepEqual(slotsOf(cycleRows(warm)), [0, 1, 0]);

  const on = makeSession({ policy: patchedPolicy(), nativeUseData: [43, 1, -1] });
  on.startNewGame({ route: 0, deferLoader: true });
  on.tick();
  assert.deepEqual(on.game.useData, [-1, -1, -1]);
});

test('WEB-06 checkpoint continue: cold {0,0,0}, warm runtime tuple, saved tuple ignored', () => {
  const checkpoint = seedCheckpoint(strictPolicy());

  const cold = importWith(strictPolicy(), undefined, checkpoint);
  assert.deepEqual(cold.game.useData, [0, 0, 0]);
  assert.deepEqual(cold.game.itemSlots, [42, 43]);
  assert.deepEqual(slotsOf(cycleRows(cold)), [1, 0, 1]);

  const warmSecond = importWith(strictPolicy(), [43, 1, -1], checkpoint);
  assert.deepEqual(warmSecond.game.useData, [43, 1, -1]);
  assert.deepEqual(slotsOf(cycleRows(warmSecond)), [0, 1, 0]);

  const warmNone = importWith(strictPolicy(), [-1, -1, -1], checkpoint);
  assert.deepEqual(warmNone.game.useData, [-1, -1, -1]);
  assert.deepEqual(slotsOf(cycleRows(warmNone)), [0, 1, 0]);

  // A stale tuple smuggled into the record is never read back.
  const poisoned = { ...checkpoint, useData: [99, 0, 7] };
  const coldPoisoned = importWith(strictPolicy(), undefined, poisoned);
  assert.deepEqual(coldPoisoned.game.useData, [0, 0, 0]);
  const warmPoisoned = importWith(strictPolicy(), [43, 1, 3], poisoned);
  assert.deepEqual(warmPoisoned.game.useData, [43, 1, 3]);

  const on = importWith(patchedPolicy(), [43, 1, -1], seedCheckpoint(patchedPolicy()));
  assert.deepEqual(on.game.useData, [-1, -1, -1]);
});

test('WEB-06 deferred checkpoint continue (loader6 shape) retains the carried tuple into the saved room', () => {
  const checkpoint = seedCheckpoint(strictPolicy());
  const session = GameSession.importCheckpoint(checkpoint, {
    ...sessionDeps(), policy: strictPolicy(), nativeUseData: [42, 0, 5], deferLoader: true,
  });
  assert.equal(session.wait, 'loader');
  assert.deepEqual(session.game.useData, [42, 0, 5]);
  session.tick();
  assert.equal(session.mapId, 105);
  assert.deepEqual(session.game.useData, [42, 0, 5]);
  assert.deepEqual(session.game.itemSlots, [42, 43]);
  const rows = cycleRows(session);
  assert.deepEqual(slotsOf(rows), [1, 0, 1]);
  // Actor byte clears on the first advance with a two-item bag.
  assert.deepEqual(rows[0].useData, [43, 1, -1]);
});

test('WEB-06 realistic storage save/continue: cold arms slot 1, warm next-slot wins over saved selection', () => {
  const data = new Map();
  const storage = {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
  };
  const seed = makeSession({ policy: strictPolicy() });
  seed.loadMap(105);
  seed.game.itemSlots = [42, 43];
  seed.game.useData = [42, 0, 0];
  saveGame(storage, 'quick:0', seed, { fingerprint: 'test' });

  const cold = loadGame(storage, 'quick:0',
    { ...sessionDeps(), policy: strictPolicy() }, { fingerprint: 'test' }).session;
  assert.deepEqual(cold.game.useData, [0, 0, 0]);
  assert.deepEqual(slotsOf(cycleRows(cold)), [1, 0, 1]);

  // Warm process tuple at load differs from the tuple held at save time:
  // the runtime tuple (slot 1 armed) decides, so the first cycle wraps
  // to slot 0 instead of replaying the saved slot-0 selection.
  const warm = loadGame(storage, 'quick:0',
    { ...sessionDeps(), policy: strictPolicy(), nativeUseData: [43, 1, 0] },
    { fingerprint: 'test' }).session;
  assert.deepEqual(warm.game.useData, [43, 1, 0]);
  assert.deepEqual(slotsOf(cycleRows(warm)), [0, 1, 0]);
});

test('WEB-06 numeric-3 cycles over empty/one/two-item bags for cold and every warm selection', () => {
  const cases = [
    // [label, carried tuple, bag, expected slots, expected first tuple]
    ['cold {0,0,0}', [0, 0, 0], [42, 43], [1, 0, 1], [43, 1, -1]],
    ['warm none', [-1, -1, -1], [42, 43], [0, 1, 0], [42, 0, -1]],
    ['warm first', [42, 0, 0], [42, 43], [1, 0, 1], [43, 1, -1]],
    ['warm second', [43, 1, -1], [42, 43], [0, 1, 0], [42, 0, -1]],
    ['warm both', [43, 1, 7], [42, 43], [0, 1, 0], [42, 0, -1]],
    ['one item cold', [0, 0, 0], [42], [0, 0, 0], [42, 0, 0]],
    ['one item warm none', [-1, -1, -1], [42], [0, 0, 0], [42, 0, -1]],
    ['one item warm char kept', [42, 0, 7], [42], [0, 0, 0], [42, 0, 7]],
  ];
  for (const [label, tuple, bag, expectedSlots, expectedFirst] of cases) {
    const session = makeSession({ policy: strictPolicy(), nativeUseData: tuple });
    session.loadMap(105);
    session.game.itemSlots = [...bag];
    const rows = cycleRows(session);
    assert.deepEqual(slotsOf(rows), expectedSlots, label);
    assert.deepEqual(rows[0].useData, expectedFirst, label);
  }

  // Empty bag: native stores nothing; every cycle is a silent no-op.
  for (const tuple of [[0, 0, 0], [-1, -1, -1], [42, 0, 0]]) {
    const session = makeSession({ policy: strictPolicy(), nativeUseData: tuple });
    session.loadMap(105);
    session.game.itemSlots = [];
    const rows = cycleRows(session);
    assert.deepEqual(slotsOf(rows), [null, null, null]);
    assert.deepEqual(session.game.useData, tuple);
  }
});

test('WEB-06 room change is unchanged: strict retains the tuple, B129-on resets it', () => {
  const strict = makeSession({ policy: strictPolicy() });
  strict.loadMap(105);
  strict.game.itemSlots = [42, 43];
  pickUseSlot(strict, 1);
  strict.loadMap(106);
  assert.deepEqual(strict.game.useData, [43, 1, 0]);
  assert.deepEqual(strict.game.itemSlots, [42, 43]);

  const on = makeSession({ policy: patchedPolicy() });
  on.loadMap(105);
  on.game.itemSlots = [42, 43];
  pickUseSlot(on, 1);
  on.loadMap(106);
  assert.deepEqual(on.game.useData, [-1, -1, -1]);
});

test('WEB-06 other packs keep the fresh-state tuple through construction and new game', () => {
  const session = new GameSession({
    ...sessionDeps(), gamePack: ROP2_PACK, policy: strictPolicy(),
  });
  assert.deepEqual(session.snapshot().useData, [-1, -1, -1]);
  session.startNewGame({ route: 0 });
  assert.deepEqual(session.game.useData, [-1, -1, -1]);
});

test('WEB-06 host state cold retained tuple follows the resolved policy', () => {
  assert.deepEqual(
    createRop1HostState({ patchPolicy: strictPolicy() }).session.retainedNativeUseData,
    [0, 0, 0]);
  assert.deepEqual(
    createRop1HostState({ patchPolicy: b129OffPolicy() }).session.retainedNativeUseData,
    [0, 0, 0]);
  assert.deepEqual(
    createRop1HostState({ patchPolicy: patchedPolicy() }).session.retainedNativeUseData,
    [-1, -1, -1]);
  assert.deepEqual(
    createRop1HostState(strictPolicy()).session.retainedNativeUseData, [0, 0, 0]);
  // Detached construction without a policy keeps the legacy marker.
  assert.deepEqual(createRop1HostState().session.retainedNativeUseData, [-1, -1, -1]);
});

function hostContext({ policy, session = null }) {
  return createRop1HostContext({
    GAME_PACK: { id: 1 },
    patchPolicy: policy,
    session,
    request: 4,
    gate: { issue: () => 5, isCurrent: () => true },
    catalogs, manifest, sprites, linkedText: {},
    mapsJsonRaw: mapsRaw, spritesJsonRaw: spritesRaw, imageDimensions: {},
    syncChrome: () => {}, notify: () => {},
    ports: {
      createPlayer: (src) => ({
        src, readyState: 4, currentTime: 0, volume: 1,
        play: () => Promise.resolve(), pause() {}, load() {}, removeAttribute() { this.src = ''; },
      }),
    },
  });
}

test('WEB-06 host handoff: cold retained {0,0,0} under strict, warm capture incl. explicit none', () => {
  const cold = hostContext({ policy: strictPolicy() });
  assert.deepEqual(cold.state.session.retainedNativeUseData, [0, 0, 0]);
  const coldHanded = cold.nativeUseDataForSession();
  assert.deepEqual(coldHanded, [0, 0, 0]);
  coldHanded[0] = 99;
  assert.deepEqual(cold.nativeUseDataForSession(), [0, 0, 0], 'caller cannot mutate the retained tuple');

  for (const live of [[43, 1, -1], [42, 0, 5], [-1, -1, -1]]) {
    const c = hostContext({
      policy: strictPolicy(),
      session: { gamePack: { id: 1 }, snapshot: () => ({ useData: [...live], clearCount: 0 }) },
    });
    c.screen = 'game';
    c.backToTitle({ mainMenu: true });
    assert.equal(c.state.session.session, null);
    assert.deepEqual(c.state.session.retainedNativeUseData, live);
    const handed = c.nativeUseDataForSession();
    assert.deepEqual(handed, live);
    handed[0] = 99;
    assert.deepEqual(c.nativeUseDataForSession(), live, 'handed tuple is a copy');

    // The handed tuple drives a real continue: first cycle follows it.
    const session = importWith(strictPolicy(), c.nativeUseDataForSession());
    assert.deepEqual(session.game.useData, live);
    const expectedFirstSlot = live[1] >= 0 ? (live[1] + 1) % 2 : 0;
    assert.equal(cycleRows(session, 1)[0].moved.slot, expectedFirstSlot);
  }
});

test('WEB-09 opcode 15 receipt: B12 alone records B12, B74 alone/both record B74 once, neither none', () => {
  const effectSession = (policy) => new GameSession({
    mapsJson: { maps: [] }, spritesJson: spritesRaw, gamePack: ROP1_PACK, policy,
  });
  const loadSprite = (session, spriteId) => session.execute(
    { id: 0, pc: 0 }, { opcode: 15, offset: 0, operands: Uint8Array.of(spriteId, 1) });

  const cases = [
    ['B12 alone', { mode: 'patched', overrides: { 'ROP1-B12': true, 'ROP1-B74': false } }, 1, ['ROP1-B12']],
    ['B74 alone', { mode: 'patched', overrides: { 'ROP1-B12': false, 'ROP1-B74': true } }, 1, ['ROP1-B74']],
    ['both', { mode: 'patched', overrides: { 'ROP1-B12': true, 'ROP1-B74': true } }, 1, ['ROP1-B74']],
    ['neither', { mode: 'patched', overrides: { 'ROP1-B12': false, 'ROP1-B74': false } }, null, []],
    ['strict-original', { mode: 'strict-original' }, null, []],
    ['patched defaults', { mode: 'patched' }, 1, ['ROP1-B74']],
    ['strict-original with B12 opt-in', { mode: 'strict-original', overrides: { 'ROP1-B12': true } }, 1, ['ROP1-B12']],
  ];
  for (const [label, policyOptions, expectedBank, expectedReceipts] of cases) {
    const receipts = [];
    const policy = createPatchPolicy({
      ...policyOptions,
      onPatchFired: (event) => {
        if (event.id === 'ROP1-B12' || event.id === 'ROP1-B74') receipts.push(event.id);
      },
    });
    const session = effectSession(policy);
    loadSprite(session, 1);
    assert.equal(session.effectSprite.imageBankId, expectedBank, label);
    assert.deepEqual(receipts, expectedReceipts, label);
  }

  // Sprite 0 already loads the shared native bank: no own-bank
  // correction is applied and no receipt is recorded.
  const receipts = [];
  const policy = createPatchPolicy({
    mode: 'patched',
    overrides: { 'ROP1-B12': true, 'ROP1-B74': false },
    onPatchFired: (event) => {
      if (event.id === 'ROP1-B12' || event.id === 'ROP1-B74') receipts.push(event.id);
    },
  });
  const session = effectSession(policy);
  loadSprite(session, 0);
  assert.equal(session.effectSprite.imageBankId, 0);
  assert.deepEqual(receipts, []);
});

test('WEB-09 firePatch boundary scope: only the opcode-15 B74 request aliases to B12', () => {
  const trackedSession = (policyOptions, gamePack = ROP1_PACK) => {
    const receipts = [];
    const policy = createPatchPolicy({
      ...policyOptions,
      onPatchFired: (event) => receipts.push(event.id),
    });
    const session = new GameSession({
      mapsJson: { maps: [] }, spritesJson: spritesRaw, gamePack, policy,
    });
    return { session, receipts };
  };

  // B12 alone: the opcode-15 site records B12; any other B74 site is
  // still filtered by the policy as a disabled B74.
  const b12Only = trackedSession({ mode: 'patched', overrides: { 'ROP1-B12': true, 'ROP1-B74': false } });
  b12Only.session.firePatch('ROP1-B74', 'vm.execute.op15', { mapId: 105, spriteId: 1 }, true);
  b12Only.session.firePatch('ROP1-B74', 'vm.other.site', null, true);
  b12Only.session.firePatch('ROP1-B12', 'vm.execute.op15', null, true);
  assert.deepEqual(b12Only.receipts, ['ROP1-B12', 'ROP1-B12']);

  // Both enabled: B74 keeps precedence at the opcode-15 site.
  const both = trackedSession({ mode: 'patched', overrides: { 'ROP1-B12': true, 'ROP1-B74': true } });
  both.session.firePatch('ROP1-B74', 'vm.execute.op15', null, true);
  assert.deepEqual(both.receipts, ['ROP1-B74']);

  // Neither enabled: no receipt is recorded at any site.
  const neither = trackedSession({ mode: 'patched', overrides: { 'ROP1-B12': false, 'ROP1-B74': false } });
  neither.session.firePatch('ROP1-B74', 'vm.execute.op15', null, true);
  neither.session.firePatch('ROP1-B12', 'vm.execute.op15', null, true);
  assert.deepEqual(neither.receipts, []);

  // Non-Pack-1 sessions keep the strict policy boundary: no aliasing
  // and no observer receipt from a passed-in Pack 1 policy.
  const other = trackedSession(
    { mode: 'patched', overrides: { 'ROP1-B12': true, 'ROP1-B74': false } },
    ROP2_PACK);
  other.session.firePatch('ROP1-B74', 'vm.execute.op15', null, true);
  assert.deepEqual(other.receipts, []);
});
