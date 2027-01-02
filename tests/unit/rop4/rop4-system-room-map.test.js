/**
 * Regression: system-bank rooms (mapId >= 172) resolve their room entry
 * through `scenario.bySystem.get(mapId + 172)`, not only `byScene`.
 *
 * Repro (stub data, no staged assets): mapId 178 lives only at
 * bySystem.get(178 + 172) with entry 23, and rooms[23].episode is 3.
 * Before the fix the HUD gate returned 0 and the collection room stayed
 * null for system maps.
 *
 * Both paths run at their production seams: the gf from
 * createRop4HudController(host).createHudGf(), and the live collection
 * services mounted by createRop4FrontendBridge(host).mountFrontend(),
 * whose attach() exposes the room callback as cGVar.f4 (room) and
 * cGVar.f6 (level/flagB) on the frame host.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRop4HudController } from '../../../src/packs/rop4/adapters/hud-controller.js';
import { createRop4FrontendBridge } from '../../../src/packs/rop4/adapters/frontend-bridge.js';
import { getNativeMxFont, setNativeMxFont } from '../../../src/packs/rop4/presentation/render/native-font.js';

const EP_BUY_PART = 3;

/** label, mapId, room entry (null = unknown map), rooms[entry].episode. */
const CASES = [
  { label: 'ordinary unlocked', mapId: 10, entry: 7, episode: 2 },
  { label: 'ordinary locked (episode 0)', mapId: 11, entry: 8, episode: 0 },
  { label: 'boundary last ordinary scene', mapId: 171, entry: 30, episode: 2 },
  { label: 'boundary first system bank', mapId: 172, entry: 29, episode: 1 },
  { label: 'system repro', mapId: 178, entry: 23, episode: 3 },
  { label: 'system 179', mapId: 179, entry: 31, episode: 1 },
  { label: 'system 180', mapId: 180, entry: 32, episode: 2 },
  { label: 'system locked (episode 0)', mapId: 181, entry: 33, episode: 0 },
  { label: 'unknown ordinary', mapId: 12, entry: null, episode: 0 },
  { label: 'unknown system (last bank value)', mapId: 310, entry: null, episode: 0 },
  { label: 'outside bank space', mapId: 311, entry: null, episode: 0 },
  { label: 'unknown outside', mapId: 999, entry: null, episode: 0 },
];

function stubRooms() {
  const rooms = Array.from({ length: 34 }, () => ({ episode: 0, name: 'stub' }));
  rooms[7] = { episode: 2, name: 'ordinary-unlocked' };
  rooms[8] = { episode: 0, name: 'ordinary-locked' };
  rooms[23] = { episode: 3, name: 'system-178' };
  rooms[29] = { episode: 1, name: 'system-first-172' };
  rooms[30] = { episode: 2, name: 'ordinary-last-171' };
  rooms[31] = { episode: 1, name: 'system-179' };
  rooms[32] = { episode: 2, name: 'system-180' };
  rooms[33] = { episode: 0, name: 'system-locked-181' };
  return rooms;
}

function stubScenario() {
  return {
    byScene: new Map([
      [10, { header: { entry: 7 } }],
      [11, { header: { entry: 8 } }],
      [171, { header: { entry: 30 } }],
    ]),
    bySystem: new Map([
      [172 + 172, { header: { entry: 29 } }],
      [178 + 172, { header: { entry: 23 } }],
      [179 + 172, { header: { entry: 31 } }],
      [180 + 172, { header: { entry: 32 } }],
      [181 + 172, { header: { entry: 33 } }],
    ]),
    scenes: [],
  };
}

function stubContent(rooms) {
  return {
    rooms,
    chars: [], items: [], keywords: [], profiles: [], missions: [],
    endings: [], timeline: [], goals: [], costumes: [],
  };
}

/** Mirrors the boot facade cells the lookups read (scene id + VM map id). */
function stubBoot(scenario, mapId) {
  return {
    currentSceneId: mapId,
    scenario,
    session: {
      mapId,
      epBuyPart4: EP_BUY_PART,
      game: { costumeHave4: new Array(35).fill(0) },
    },
  };
}

function setScene(boot, mapId) {
  boot.currentSceneId = mapId;
  boot.session.mapId = mapId;
}

function memoryStorage() {
  const entries = new Map();
  return {
    getItem: (key) => entries.get(key) ?? null,
    setItem: (key, value) => { entries.set(key, String(value)); },
    removeItem: (key) => { entries.delete(key); },
    key: (index) => [...entries.keys()][index] ?? null,
    get length() { return entries.size; },
  };
}

function stubFontJson() {
  return {
    format: 'roomofprey4-font-mx-v2',
    height: 11,
    advance: {},
    modes: { 0: {}, 1: {}, 3: {} },
  };
}

function makeHudGf(boot, content) {
  const host = { content, rop4Boot: boot, pumpPeriodNow: () => 33 };
  createRop4HudController(host);
  const gf = host.createHudGf();
  assert.equal(typeof gf?.miniMapGate, 'function', 'production HUD gf exposes miniMapGate');
  return { host, gf };
}

/**
 * Mounts the live collection services through the frontend bridge.
 * The font is served as stub JSON through the host fetchJson seam;
 * the module font mountFrontend installs from it is restored afterwards
 * so this file leaves no global state behind (the room callback does
 * not use the font once the services exist).
 */
async function makeLiveCollection(boot, content, { withHud = false } = {}) {
  const storage = memoryStorage();
  const host = {
    gate: { isCurrent: () => true },
    token: 1,
    canvas: {
      dataset: {}, width: 400, height: 240,
      addEventListener() {}, removeEventListener() {},
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 400, height: 240 }),
    },
    shell: {},
    doc: { hidden: false, addEventListener() {}, removeEventListener() {} },
    win: null,
    content,
    rop4Boot: boot,
    rop4Resident: null,
    // Preset so mountFrontend's menuBootEnsure() does not start a real boot.
    menuBoot: { scenario: null, session: null },
    menuBootPromise: null,
    patchPolicy: null,
    fetchJson: async (path) => (String(path).endsWith('font-mx.json') ? stubFontJson() : null),
    storageOf: () => storage,
    effectiveClockMs: () => 0,
    inputLive: () => false,
    vibrate: () => {},
    pumpPeriodNow: () => 33,
    hudGf: null,
    invSeam: null,
    rop4Gesture: undefined,
  };
  let gf = null;
  if (withHud) {
    createRop4HudController(host);
    gf = host.createHudGf();
  }
  const priorFont = getNativeMxFont();
  try {
    createRop4FrontendBridge(host);
    await host.mountFrontend();
  } finally {
    setNativeMxFont(priorFont);
  }
  assert.equal(typeof host.collectServices?.attach, 'function', 'live mount created collection services');
  const frameHost = { cGVar: { f0a: 1 }, request() {} };
  host.collectServices.attach(frameHost);
  return { host, gf, frameHost, storage };
}

function snapshotParts(boot, scenario, content) {
  return JSON.stringify({
    byScene: [...scenario.byScene].sort(([a], [b]) => a - b),
    bySystem: [...scenario.bySystem].sort(([a], [b]) => a - b),
    rooms: content.rooms,
    currentSceneId: boot.currentSceneId,
    mapId: boot.session.mapId,
    epBuyPart4: boot.session.epBuyPart4,
  });
}

for (const row of CASES) {
  test(`HUD miniMapGate: ${row.label} (map ${row.mapId})`, () => {
    const scenario = stubScenario();
    const content = stubContent(stubRooms());
    const boot = stubBoot(scenario, row.mapId);
    const { gf } = makeHudGf(boot, content);
    assert.equal(gf.miniMapGate(), row.episode);
  });
}

test('HUD miniMapGate: missing boot or scenario is a closed gate (0)', () => {
  const content = stubContent(stubRooms());
  assert.equal(makeHudGf(null, content).gf.miniMapGate(), 0);
  const boot = {
    currentSceneId: 178,
    session: { mapId: 178, epBuyPart4: EP_BUY_PART, game: {} },
  };
  assert.equal(makeHudGf(boot, content).gf.miniMapGate(), 0);
});

for (const row of CASES) {
  test(`collection room: ${row.label} (map ${row.mapId})`, async () => {
    const scenario = stubScenario();
    const content = stubContent(stubRooms());
    const boot = stubBoot(scenario, row.mapId);
    const { frameHost } = await makeLiveCollection(boot, content);
    assert.equal(frameHost.cGVar.f4, row.entry ?? 0, 'cGVar.f4 room entry');
    assert.equal(frameHost.cGVar.f6, row.entry === null ? 0 : EP_BUY_PART, 'cGVar.f6 level cell');
  });
}

test('collection room: no boot reads as no room (0/0)', async () => {
  const content = stubContent(stubRooms());
  const { frameHost } = await makeLiveCollection(null, content);
  assert.equal(frameHost.cGVar.f4, 0);
  assert.equal(frameHost.cGVar.f6, 0);
});

test('live HUD and collection lookups track scene changes on the same boot', async () => {
  const scenario = stubScenario();
  const content = stubContent(stubRooms());
  const boot = stubBoot(scenario, 178);
  const { gf, frameHost } = await makeLiveCollection(boot, content, { withHud: true });
  const byMapId = new Map(CASES.map((row) => [row.mapId, row]));
  for (const mapId of [178, 179, 10, 11, 172, 999]) {
    const row = byMapId.get(mapId);
    setScene(boot, mapId);
    assert.equal(gf.miniMapGate(), row.episode, `HUD map ${mapId}`);
    assert.equal(frameHost.cGVar.f4, row.entry ?? 0, `collection room map ${mapId}`);
    assert.equal(frameHost.cGVar.f6, row.entry === null ? 0 : EP_BUY_PART, `collection level map ${mapId}`);
  }
});

test('HUD and collection lookups are non-mutating and repeatable (system repro 178)', async () => {
  const scenario = stubScenario();
  const content = stubContent(stubRooms());
  const boot = stubBoot(scenario, 178);
  const { gf, frameHost, storage } = await makeLiveCollection(boot, content, { withHud: true });
  const before = snapshotParts(boot, scenario, content);
  const storageBefore = storage.length;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    assert.equal(gf.miniMapGate(), 3, `HUD attempt ${attempt}`);
    assert.equal(frameHost.cGVar.f4, 23, `collection room attempt ${attempt}`);
    assert.equal(frameHost.cGVar.f6, EP_BUY_PART, `collection level attempt ${attempt}`);
  }
  assert.equal(snapshotParts(boot, scenario, content), before, 'scenario/rooms/boot unchanged by reads');
  assert.equal(storage.length, storageBefore, 'reads write nothing to storage');
});
