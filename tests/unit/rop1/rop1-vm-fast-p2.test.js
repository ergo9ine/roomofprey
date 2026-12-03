// Consolidated unit suite (23 source files): tests/unit/rop1/rop1-vm-fast-p2.test.js
import { describe as __suiteDescribe } from 'node:test';
import { resolve as __suiteResolve } from 'node:path';
import { createPack1NativeRandom } from '../../../src/game/native-random.js';
import { isRoomIdle } from '../../../src/game/player-actions.js';
import { createProfile, getSwitchEnd } from '../../../src/game/profile.js';
import { ROP2_PACK, ROP3_PACK, ROP4_PACK, ROP5_PACK, ROP6_PACK } from '../../../src/game/registry.js';
import { decodeFunctionChunk } from '../../../src/game/script.js';
import { getSwitchChar, getSwitchEvent, getSwitchKeyword, getSwitchQuest, insertItem, setSwitchChar, setSwitchEvent, setSwitchKeyword, setSwitchQuest } from '../../../src/game/state.js';
import { GAMEOVER_RETRY_MAP, GameSession } from '../../../src/game/vm.js';
import { DRY_CHECK_IDX, DRY_DELAY_HOT_MS, DRY_DELAY_WARM_MS, DRY_HEAT_CAP, DRY_HOLD_GATE_MS, DRY_REGION_COUNT, DRY_RELEASE_TIME, dryStage } from '../../../src/minigames/constants.js';
import { createMiniGameController } from '../../../src/minigames/controller.js';
import { MiniGameSession } from '../../../src/minigames/session.js';
import { buildSteamDrawList, createSteamVisual, STEAM_BASE_H, STEAM_BASE_W, STEAM_BASE_X, STEAM_BASE_Y, STEAM_CELL_H, STEAM_CELL_W, STEAM_MIRROR_CHILD, STEAM_MIRROR_RECORD, STEAM_TOOL_CHILD, STEAM_TOOL_FRAMES, STEAM_TOOL_RECORD, steamCellRect, steamHitFromPoint } from '../../../src/minigames/steam.js';
import { HUD_OUTER_LINE_RGB, HUD_OUTER_LINES, ROP1_HUD_DESCRIPTOR } from '../../../src/render/native-hud.js';
import { paintNativeMask } from '../../../src/render/native-mask.js';
import { flashlightRadiusFor, focusRadiusFor, Renderer } from '../../../src/render/renderer.js';
import { rop1DisplayGeometry, rop1DisplayPoint } from '../../../src/render/rop1-display.js';
import { overlayForSnapshot } from '../../../src/render/scene.js';
import { VIEWPORT, viewportGeometry, worldToScreen } from '../../../src/render/viewport.js';
import { loadSprites } from '../../../src/resources/sprites.js';
import { createCloudSaveStorage } from '../../../src/storage/cloud-saves.js';
import { applyEndingUnlock, isEndingSet, loadProfile, loadRank, recordHappyEndClear, storeProfile } from '../../../src/storage/profile.js';
import { connectRoP1Storage, getRoP1Storage, isRoP1SaveKey } from '../../../src/storage/rop1-storage.js';
import { deleteSave, fingerprintOf, loadGame, QUICK_SLOT, saveGame, slotKey } from '../../../src/storage/saves.js';
import { createSoftwareCanvas } from '../../../tools/rop-audit/rop1-cpu-render-harness.mjs';
import { nativeCenter, nativeViewport } from '../../../tools/rop-audit/rop1-cursor-fast-audit.mjs';
import { entryCursorCommands, nativeCursorFrames } from '../../../tools/rop-audit/rop1-entry-pixel-cpu-audit.mjs';
import { applyRouteAction, bankView, drain, liveHotspotIds, loadInputs, newSession, replayRoute, replayRouteDoc } from '../../fixtures/rop1-routes/_replay.mjs';
import { endingSites, loadWorld } from '../../fixtures/rop1-routes/lib.mjs';
import { cases } from '../../headless/cases.mjs';
import assert from 'node:assert/strict';
import fs, { readFileSync } from 'node:fs';
import path, { dirname, join, resolve } from 'node:path';
import test, { after, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
const __TESTS_DIR = __suiteResolve(import.meta.dirname, '../..');
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

// --- tests/rop1-chain-asserts.test.js ---
await __suiteDescribe("rop1-chain-asserts", async () => {
/** Pack-1 chain PASS semantics (STATIC ONLY — never launches a browser,
 * never runs a pack-1 lane, chain or sweep, never touches src/ or headless/).
 *
 * Question: what does a pack-1 chain PASS actually assert? Answer, pinned:
 * every one of the 10 content-pinned lanes (of 12 certified — endings 4 and
 * 6 are certified browser-live lanes with hash-bound chain records, but this
 * file pins NO case-body assertions for them: their driver text was never
 * read here, so a 12-of-12 content claim would be fabricated) asserts the
 * ending screen mounted
 * (native canvas visible, generic panel hidden, zero manual offers), the
 * ending id observed live (exact ending-text sighting + terminal map +
 * pending gameover kind + inspector mapId/wait), and the profile/unlock bit
 * written (exact native bank transition, other bits preserved) — never just
 * "a walk completed without error". Ending 1's two known-weak spots — a
 * length-only sighting assert and a generic evidence readback — were pinned
 * here as found; both have since been FIXED in the driver, and those pins are
 * inverted below to prove the fix rather than the gap.
 *
 * Runner semantics pinned here: `observedEndingsLive` is COMPUTED by the
 * runner (union of validated-proven endings), never asserted by any case; a
 * case PASS is set before evidence validation and is never flipped by it;
 * the frozen pack-1 lanes do not pass `--require-ending`.
 */

const ROOT = join(dirname(fileURLToPath(__TESTS_URL)), '..');
const read = (rel) => fs.readFileSync(join(ROOT, rel), 'utf8');
const QUOTES = JSON.parse(
  fs.readFileSync(join(ROOT, 'tests', 'fixtures', 'rop1-chain-asserts', 'quotes.json'), 'utf8'),
);

const PACK1 = [
  { ending: 0, lane: 'fresh-ending0-timeout-native', file: 'tests/headless/fresh-ending0-route.mjs' },
  { ending: 1, lane: 'fresh-ending1-native', file: 'tests/headless/fresh-ending1-driver.mjs' },
  { ending: 2, lane: 'fresh-chain-ending2-native', file: 'tests/headless/fresh-ending2-route.mjs' },
  { ending: 3, lane: 'fresh-chain-ending3-native', file: 'tests/headless/fresh-ending3-route.mjs' },
  { ending: 5, lane: 'fresh-chain-ending5-native', file: 'tests/headless/fresh-ending5-route.mjs' },
  { ending: 8, lane: 'fresh-ending8-timeout-native', file: 'tests/headless/fresh-ending8-route.mjs' },
  { ending: 14, lane: 'fresh-chain-ending14-native', file: 'tests/headless/fresh-ending14-route.mjs' },
  { ending: 15, lane: 'fresh-chain-ending15-native', file: 'tests/headless/fresh-ending15-route.mjs' },
  { ending: 16, lane: 'fresh-chain-ending16-native', file: 'tests/headless/fresh-ending16-route.mjs' },
  { ending: 17, lane: 'fresh-chain-ending17-native', file: 'tests/headless/fresh-ending17-route.mjs' },
];

test('all 10 content-pinned lanes are registered browser-live cases (12 certified; 4 and 6 uncontent-pinned)', () => {
  for (const { ending, lane } of PACK1) {
    const c = cases.find((x) => x.id === lane);
    assert.ok(c, `lane ${lane} (ending ${ending}) registered in cases.mjs`);
    assert.equal(c.layer, 'browser-live', `${lane} is browser-live`);
    assert.ok((c.tags ?? []).includes('ending'), `${lane} tagged ending`);
  }
  // Endings 4 and 6 are certified (hash-bound chain records in
  // tests/fixtures/certifications/chains/) and their lanes are registered
  // browser-live ending cases — pinned here as REGISTRATION ONLY. No
  // assertion below quotes their driver bodies; that would be fabricated.
  for (const [ending, lane] of [[4, 'fresh-chain-ending4-native'], [6, 'fresh-chain-ending6-native']]) {
    const c = cases.find((x) => x.id === lane);
    assert.ok(c, `lane ${lane} (ending ${ending}) registered in cases.mjs`);
    assert.equal(c.layer, 'browser-live', `${lane} is browser-live`);
    assert.ok((c.tags ?? []).includes('ending'), `${lane} tagged ending`);
  }
});

test('fixture quotes table covers the 10 content-pinned lanes; endings 4 and 6 are certified but uncontent-pinned', () => {
  assert.deepEqual(
    QUOTES.chains.map((c) => c.ending).sort((a, b) => a - b),
    [0, 1, 2, 3, 5, 8, 14, 15, 16, 17],
    'quotes.json covers the content-pinned set: 10 of the 12 certified endings, nothing else',
  );
  for (const q of QUOTES.chains) {
    const want = PACK1.find((p) => p.ending === q.ending);
    assert.equal(q.lane, want.lane, `ending ${q.ending} lane`);
    assert.equal(q.file, want.file, `ending ${q.ending} file`);
  }
});

test('every quoted assertion is present verbatim in its live source file', () => {
  for (const q of QUOTES.chains) {
    const src = read(q.file);
    for (const quote of q.asserts) {
      // Strip any trailing `//` annotation. These used to be `// NOTE` markers
      // on the documented weak spots; now that those are closed the same
      // mechanism carries "this is the gate that replaced them" notes, so the
      // stripper matches any comment rather than one magic word.
      const needle = quote.replace(/\s*\/\/.*$/, '');
      assert.ok(src.includes(needle), `ending ${q.ending} (${q.file}) contains: ${needle.slice(0, 90)}`);
    }
  }
});

test('each chain asserts a terminal map, a pending gameover kind, and an inspector readback', () => {
  const pins = [
    { ending: 0, map: '"mapId": 19' },
    { ending: 1, map: '"mapId": 109' },
    { ending: 2, map: '"mapId": 110' },
    { ending: 3, map: '"mapId": 107' },
    { ending: 5, map: '"mapId": 108' },
    { ending: 8, map: '"mapId": 21' },
    { ending: 14, map: '"mapId": 31' },
    { ending: 15, map: '"mapId": 33' },
    { ending: 16, map: '"mapId": 33' },
    { ending: 17, map: '"mapId": 50' },
  ];
  for (const { ending, map } of pins) {
    const { file } = PACK1.find((p) => p.ending === ending);
    const src = read(file);
    assert.ok(src.includes(map), `ending ${ending}: inspector map pin ${map}`);
    assert.ok(src.includes('"wait": "gameover"'), `ending ${ending}: inspector wait pin`);
    assert.ok(src.includes('canvasVisible, true'), `ending ${ending}: canvas-visible pin`);
    assert.ok(src.includes('endingSightings.length > 0'), `ending ${ending}: sighting pin`);
  }
});

test('each chain asserts an exact native profile-bank transition (not just truthiness)', () => {
  const banks = [
    { ending: 0, needle: 'ending0 bit0 newly set' },
    { ending: 1, needle: 'endings.0 is 2' },
    { ending: 2, needle: '[6,0,0]' },
    { ending: 3, needle: '[10,0,0]' },
    { ending: 5, needle: '[34,0,0]' },
    { ending: 8, needle: 'ending8 bit newly set' },
    { ending: 14, needle: '[2,64,0]' },
    { ending: 15, needle: '[2,128,0]' },
    { ending: 16, needle: '[2,0,1]' },
    { ending: 17, needle: '[2,0,2]' },
  ];
  for (const { ending, needle } of banks) {
    const { file } = PACK1.find((p) => p.ending === ending);
    assert.ok(read(file).includes(needle), `ending ${ending}: bank pin ${needle}`);
  }
});

test('endings 3 and 5 pin exact ending text (as ending 1 now does too)', () => {
  const e3 = read('tests/headless/fresh-ending3-route.mjs');
  assert.ok(e3.includes('terminal.endingSightings.some((s) => s.includes(ENDING3_TEXT))'), 'ending3 exact-text sighting');
  assert.ok(e3.includes("export const ENDING3_TEXT = '엔딩3 [남겨진 자]'"), 'ending3 exact text pinned');
  assert.ok(e3.includes("sighting: terminal.endingSightings.find((s) => s.includes(ENDING3_TEXT))"), 'ending3 evidence sighting is the exact text');
  const e5 = read('tests/headless/fresh-ending5-route.mjs');
  assert.ok(e5.includes('terminal.endingSightings.some((s) => s.includes(ENDING5_TEXT))'), 'ending5 exact-text sighting');
  assert.ok(e5.includes("export const ENDING5_TEXT = '엔딩5 [시체들의 방]'"), 'ending5 exact text pinned');
  assert.ok(e5.includes("sighting: terminal.endingSightings.find((s) => s.includes(ENDING5_TEXT))"), 'ending5 evidence sighting is the exact text');
});

test('ending 16 is the kind-2 terminal (not gameover 3 like its neighbours)', () => {
  const src = read('tests/headless/fresh-ending16-route.mjs');
  assert.ok(src.includes("{ type: 'gameover', id: 2 }"), 'ending16 pins pending gameover id 2');
  assert.ok(!src.includes("{ type: 'gameover', id: 3 }"), 'ending16 never pins gameover id 3');
});

test('observedEndingsLive is runner-computed from validated evidence, never case-asserted', () => {
  const runner = read('scripts/qa-headless.mjs');
  assert.ok(
    runner.includes('const observedEndingsLive = unionSorted([provenEndings]);'),
    'observedEndingsLive = union of proven only',
  );
  assert.ok(
    runner.includes('endingEvidence = validateEndingEvidence(details, observed);'),
    'evidence validated against runner-observed state after the run',
  );
  assert.ok(
    runner.includes('if (status === \'PASS\')') && runner.includes('// Ending proof is validated against runner-observed state'),
    'validation happens inside the PASS branch, post-hoc',
  );
  for (const { lane } of PACK1) {
    void lane;
  }
  const casesSrc = read('tests/headless/cases.mjs');
  assert.ok(!casesSrc.includes('observedEndingsLive'), 'no chain case references observedEndingsLive');
});

test('a PASS is set by not-throwing; unproven evidence never flips it (gate goes INCOMPLETE instead)', () => {
  const runner = read('scripts/qa-headless.mjs');
  // runBody throw -> FAIL is the only in-run status transition; evidence
  // validation assigns endingEvidence.{proven,unproven} with no status write.
  assert.ok(runner.includes("status = 'FAIL';\n          failure = error;"), 'throw flips PASS to FAIL');
  assert.ok(
    runner.includes('missing browser-live evidence for ending(s):'),
    'unproven endings surface as an INCOMPLETE gate note, not a FAIL',
  );
  assert.ok(runner.includes('INCOMPLETE, never PASS.'), 'gate language pinned');
});

test('frozen pack-1 lanes do not use --require-ending (sole mention is an ending8 comment)', () => {
  const casesSrc = read('tests/headless/cases.mjs');
  const hits = casesSrc.split('--require-ending').length - 1;
  assert.equal(hits, 2, 'two --require-ending mentions in cases.mjs (ending8 comment + pack-2 comment)');
  assert.ok(
    casesSrc.includes('--filter fresh-ending8-timeout-native --workers 1 --require-ending 8'),
    'the single pack-1 mention is the optional ending8 standalone command',
  );
  const flagged = casesSrc
    .split('\n')
    .filter((line) => line.includes('--require-ending'));
  assert.equal(flagged.length, 2, 'two --require-ending lines in cases.mjs');
  assert.ok(
    flagged.some((line) => line.includes('fresh-ending8-timeout-native')),
    'one is the optional ending8 standalone command',
  );
  assert.ok(
    flagged.some((line) => line.includes('--game 2 --require-ending all')),
    'the other is the pack-2 validator comment, out of scope',
  );
  assert.ok(
    !flagged.some((line) => /fresh-chain-ending\d+-native/.test(line)),
    'no fresh-chain lane command uses --require-ending',
  );
  const cert = JSON.parse(read('tests/fixtures/certifications/certified.json'));
  // e9ca16f61 (chore(rop1): remove historical validation evidence and start
  // fresh checklist) retired pack-1's historical criterion together with its
  // run records. Pack 1 now carries source lane definitions only; the live
  // no-ending-gate rule is pinned by the --require-ending checks above.
  assert.deepEqual(
    Object.keys(cert.pack1).sort(),
    ['laneByEnding', 'totalEndingLanes'],
    'pack 1 carries source lane definitions only, no stored criterion or certification claims',
  );
  assert.ok(
    cert.honesty.includes('Pack 1 contains source lane definitions only, with no historical validation claims or run records.'),
    'the fixture states the fresh-checklist scope for pack 1',
  );
});

test('ending1 two weak spots are CLOSED (this test used to pin them as open)', () => {
  // Written when the weak spots were real: ending 1's sighting assert only
  // checked that SOME ending text was seen (length-only), and its evidence
  // envelope read back a generic gameover-wait string. So a drain that
  // sighted a DIFFERENT ending's text would have passed. Both are fixed in
  // tests/headless/fresh-ending1-driver.mjs, so these pins are inverted
  // rather than deleted -- they now prove the fix is present.
  const driver = read('tests/headless/fresh-ending1-driver.mjs');
  assert.ok(driver.includes('visible ending1 text sighted during drain'), 'length assert kept as well');
  assert.ok(
    driver.includes("s.includes('엔딩1 [종극]')"),
    'exact-text sighting gate present (the length-only weak spot is closed)',
  );
  assert.ok(!/const readback = '"wait": "gameover"';/.test(driver), 'generic readback is gone');
  assert.ok(
    driver.includes('const readback = driven.terminal.sighting;'),
    'evidence readback is the exact sighted line, not a generic envelope string',
  );
  // A move back -- the generic readback returning, or the exact gate
  // vanishing -- means ending 1 can again pass on another ending's text.
});
});

// --- tests/rop1-checkpoint-loader-boundary.test.js ---
await __suiteDescribe("rop1-checkpoint-loader-boundary", async () => {
// Native Continue installs loader6/NullKey in its callback. LoadFrame_Process
// restores the saved map, then that frame's EventMgr_Render services C0 once.
// These actual VM/storage contracts do not claim native pixels or OS I/O.
const map = (id, hex) => ({ id, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
  conditions: { chunks: [{ id: 0, hex: '01' }] },
  functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex }] }, strings: { entries: [] } });
const context = { mapsJson: { maps: [map(19, '2f0005'), map(105, '0e14'), map(2, '')] },
  spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 240, h: 206 } } };
const loader = { kind: 6, reason: 'checkpoint-load', originMapId: null, targetMapId: 19 };
function fixture(route = 1) {
  const source = new GameSession({ ...context, clearCount: route });
  source.enterMap(19);
  for (let n = 0; source.wait !== null && n < 100; n += 1) source.tick();
  assert.equal(source.wait, null);
  setSwitchEvent(source.game, 9, 1); insertItem(source.game, 28);
  source.game.underBytes[0] = 3; source.game.charBytes[0] = 5;
  source.game.questBytes[0] = 7; source.game.keywordBytes[0] = 9;
  source.game.minimapBytes[0] = 11; source.game.npcSwitches = { 19: { 0: 2 } };
  source.game.timer = { minutes: 10, running: true };
  const checkpoint = source.exportCheckpoint({ timerRemainingMs: 598900 });
  const profile = createProfile(); profile.endings = [1, 2, 4];
  const live = { ...context, profile, nativeUseData: [28, 3, 4] };
  return { source, checkpoint, live };
}
function persistent(s) {
  return { route: s.game.clearCount, eventBytes: [...s.game.eventBytes],
    underBytes: [...s.game.underBytes], charBytes: [...s.game.charBytes],
    questBytes: [...s.game.questBytes], keywordBytes: [...s.game.keywordBytes],
    minimapBytes: [...s.game.minimapBytes], npcSwitches: structuredClone(s.game.npcSwitches),
    inventory: [...s.game.itemSlots], timer: { ...s.game.timer } };
}
function memStorage() {
  const data = new Map(); let writes = 0;
  return { data, get writes() { return writes; }, getItem: k => data.get(k) ?? null,
    setItem(k, v) { writes += 1; data.set(k, String(v)); }, removeItem(k) { data.delete(k); } };
}

for (const route of [0, 1]) test(`checkpoint loader route ${route} preserves saved banks and services the first destination fade once`, () => {
  const { source, checkpoint, live } = fixture(route);
  const s = GameSession.importCheckpoint(checkpoint, { ...live, deferLoader: true });
  assert.equal(s.mapId, null); assert.equal(s.wait, 'loader');
  assert.deepEqual(s.pendingLoader, loader);
  assert.deepEqual(persistent(s), persistent(source));
  // Approved ROP1-B129 (S11-02): importCheckpoint resets _useData to [-1,-1,-1]
  // (the checkpoint carries no tuple) instead of keeping the live process tuple.
  assert.deepEqual(s.game.useData, [-1, -1, -1]);
  assert.deepEqual(s.exportProfile(), live.profile);
  assert.equal(s.fade, null);
  assert.deepEqual(s.drainEffects(), [{ type: 'checkpointLoad', mapId: 19, route, timerRemainingMs: 598900 }]);
  let entries = 0;
  const enterMap = s.enterMap.bind(s);
  s.enterMap = id => { entries += 1; return enterMap(id); };
  const banks = persistent(s), restoredGame = s.game;
  s.tick();
  assert.equal(s.game, restoredGame, 'Continue cannot use the fresh-run reset');
  assert.equal(entries, 1); assert.equal(s.mapId, 19); assert.equal(s.pendingLoader, null);
  assert.equal(s.wait, 'fade'); assert.equal(s.fade.alpha, 13);
  assert.deepEqual(persistent(s), banks);
  assert.equal(getSwitchEvent(s.game, 9), 1);
  // Approved ROP1-B129 (S11-02): the first tick enters the saved map through
  // the loader, so the tuple stays at the reset [-1,-1,-1].
  assert.deepEqual(s.game.useData, [-1, -1, -1]);
  const effects = s.drainEffects();
  assert.deepEqual(effects[0], { type: 'frameBoundary', owner: 'loader', phase: 'initialized',
    ...loader, destinationRenderOwner: 'event', dialogueReadyAtRenderStart: false });
  assert.equal(effects.filter(e => e.type === 'mapEnter').length, 1);
  assert.equal(effects.some(e => e.type === 'newGame'), false);
  s.tick();
  assert.equal(entries, 1); assert.equal(s.fade.alpha, 31, 'native step accelerates 12 -> 18 after the first service');
  assert.equal(s.drainEffects().some(e => e.type === 'frameBoundary'), false);
});

test('checkpoint loader is inert to pre-load input and incidental render helpers', () => {
  const { checkpoint, live } = fixture();
  const s = GameSession.importCheckpoint(checkpoint, { ...live, deferLoader: true });
  s.drainEffects(); const before = s.serialize();
  s.cutDelay(); s.setSkipEvent(true); s.didRender(); s.tickNormal(); s.tickSkipping();
  assert.throws(() => s.advanceDialogue(), /not waiting/);
  assert.throws(() => s.loadMap(2), /busy/);
  assert.throws(() => s.exportCheckpoint(), /not idle/);
  assert.deepEqual(s.serialize(), before); assert.deepEqual(s.drainEffects(), []);
  s.tick(); assert.equal(s.fade.alpha, 13); assert.equal(s.skipping, false);
});

test('checkpoint-loader debug roundtrip preserves the null-map reservation and copied banks', () => {
  const { checkpoint, live } = fixture();
  const s = GameSession.importCheckpoint(checkpoint, { ...live, deferLoader: true });
  const payload = s.serialize();
  const restored = GameSession.deserialize(payload, live);
  assert.deepEqual(restored.serialize(), payload);
  assert.notEqual(restored.pendingLoader, payload.pendingLoader);
  assert.notEqual(restored.game.eventBytes, payload.game.eventBytes);
  restored.tick(); assert.equal(restored.mapId, 19); assert.equal(restored.fade.alpha, 13);
  assert.equal(s.mapId, null); assert.deepEqual(s.pendingLoader, loader);
  assert.deepEqual(persistent(restored), persistent(s));
});

for (const [name, corrupt] of [
  ['missing reservation', p => { delete p.pendingLoader; }],
  ['unknown target', p => { p.pendingLoader.targetMapId = 404; }],
  ['string target', p => { p.pendingLoader.targetMapId = '19'; }],
  ['missing target', p => { delete p.pendingLoader.targetMapId; }],
  ['non-null origin', p => { p.pendingLoader.originMapId = 19; }],
  ['non-null map', p => { p.mapId = 19; }],
  ['pending map', p => { p.pendingMapId = 19; }],
  ['extra new-game route', p => { p.pendingLoader.route = 1; }],
  ['wrong kind', p => { p.pendingLoader.kind = 7; }],
  ['wrong reason', p => { p.pendingLoader.reason = 'new-game'; }],
  ['old wait counter', p => { p.delayTicks = 1; }],
  ['old script queue', p => { p.funcQueue = [{ id: 1, pc: 0 }]; }],
]) test(`checkpoint-loader debug restore rejects ${name}`, () => {
  const { checkpoint, live } = fixture();
  const s = GameSession.importCheckpoint(checkpoint, { ...live, deferLoader: true });
  const payload = s.serialize(); corrupt(payload);
  assert.throws(() => GameSession.deserialize(payload, live));
});

test('malformed checkpoint still fails before a staged load can be published', () => {
  const { checkpoint, live } = fixture();
  for (const bad of [{ mapId: 404 }, { mapId: '19' }, { route: 2 }, { inventory: [100] }]) {
    assert.throws(() => GameSession.importCheckpoint({ ...checkpoint, ...bad }, { ...live, deferLoader: true }));
  }
});

for (const deferLoader of [undefined, false]) test(`ordinary checkpoint import deferLoader=${deferLoader} retains immediate map entry`, () => {
  const { checkpoint, live } = fixture();
  const s = GameSession.importCheckpoint(checkpoint, { ...live, deferLoader });
  assert.equal(s.mapId, 19); assert.equal(s.pendingLoader, null);
  assert.equal(s.fade.alpha, 1);
  assert.equal(s.drainEffects().some(e => e.type === 'frameBoundary'), false);
});

test('loadGame opt-in preserves saved playtime, timer and storage bytes through the deferred map entry', () => {
  const { source, live } = fixture(); const storage = memStorage();
  saveGame(storage, QUICK_SLOT, source, { timerRemainingMs: 598900, playtimeMs: 7890 });
  const raw = storage.getItem(slotKey(QUICK_SLOT));
  const loaded = loadGame(storage, QUICK_SLOT, live, { deferLoader: true });
  assert.equal(loaded.playtimeMs, 7890); assert.equal(loaded.timerRemainingMs, 598900);
  assert.equal(loaded.mapId, 19); assert.equal(loaded.routeFlag, 1);
  assert.equal(loaded.session.mapId, null); assert.deepEqual(loaded.session.pendingLoader, loader);
  loaded.session.tick(); assert.equal(loaded.session.fade.alpha, 13);
  assert.deepEqual(persistent(loaded.session), persistent(source));
  assert.equal(storage.writes, 1); assert.equal(storage.getItem(slotKey(QUICK_SLOT)), raw);
  const immediate = loadGame(storage, QUICK_SLOT, live);
  assert.equal(immediate.session.mapId, 19); assert.equal(immediate.session.fade.alpha, 1);
});

for (const badSave of [null, '{not-json']) test(`fallback ${badSave === null ? 'empty' : 'corrupt'} save uses a fresh loader rather than checkpoint-load`, () => {
  const storage = memStorage(); if (badSave !== null) storage.data.set(slotKey(QUICK_SLOT), badSave);
  const loaded = loadGame(storage, QUICK_SLOT, context, { fallbackToNewGame: true, deferLoader: true });
  assert.equal(loaded.fallback, true); assert.equal(loaded.playtimeMs, 0); assert.equal(loaded.timerRemainingMs, 0);
  assert.equal(loaded.mapId, 105); assert.equal(loaded.session.mapId, null);
  assert.deepEqual(loaded.session.pendingLoader, { kind: 6, reason: 'new-game', originMapId: null, targetMapId: 105, route: 0 });
  loaded.session.tick(); assert.equal(loaded.session.mapId, 105); assert.equal(loaded.session.delayTicks, 19);
  assert.equal(storage.writes, 0); assert.equal(storage.getItem(slotKey(QUICK_SLOT)), badSave);
});

test('legacy fallback without opt-in remains immediate and does not write storage', () => {
  const storage = memStorage();
  const loaded = loadGame(storage, QUICK_SLOT, context, { fallbackToNewGame: true });
  assert.equal(loaded.session.mapId, 105); assert.equal(loaded.session.pendingLoader, null);
  assert.equal(loaded.session.delayTicks, 20); assert.equal(storage.writes, 0);
});
});

// --- tests/rop1-cloud-storage.test.js ---
await __suiteDescribe("rop1-cloud-storage", async () => {
const readJson = (path) => JSON.parse(readFileSync(new URL(path, __TESTS_URL), 'utf8'));
const manifest = readJson('../public/assets/manifest.json');
const mapsJson = readJson('../public/assets/maps.json');
const spritesJson = readJson('../public/assets/sprites.json');
const fingerprint = fingerprintOf(manifest);
const imageDimensions = {};
for (const record of manifest.records) {
  if (!record.name?.startsWith('mt/_IMG_M_')) continue;
  const image = manifest.images.find((candidate) => candidate.id === record.imageIds[0]);
  if (image) imageDimensions[Number(record.name.slice('mt/_IMG_M_'.length))] = { w: image.width, h: image.height };
}
imageDimensions[23] = { ...imageDimensions[18] };

function memoryStorage(seed = {}) {
  const values = new Map(Object.entries(seed));
  return {
    getItem: (key) => values.get(String(key)) ?? null,
    setItem: (key, value) => { values.set(String(key), String(value)); },
    removeItem: (key) => { values.delete(String(key)); },
    key: (index) => [...values.keys()][index] ?? null,
    get length() { return values.size; },
  };
}

function service({ user = { id: 'alice', name: 'Alice' }, entries = {} } = {}) {
  const remote = { user, entries: { ...entries }, revision: 0, offline: false, failSession: false, calls: [] };
  remote.fetch = async (path, options = {}) => {
    const url = new URL(path, 'https://play.example');
    remote.calls.push({ path, method: options.method ?? 'GET', options });
    const response = (value, status = 200) => ({ ok: status === 200, status, json: async () => value });
    if (url.pathname === '/api/session') {
      if (remote.failSession) throw new Error('Session offline');
      const suffix = `?return_to=${encodeURIComponent(url.searchParams.get('return_to') ?? '/')}`;
      return response({ user: remote.user, loginUrl: `/signin-with-chatgpt${suffix}`, logoutUrl: `/signout-with-chatgpt${suffix}` });
    }
    assert.equal(url.pathname, '/api/saves');
    if (remote.offline) throw new Error('Offline');
    if (!remote.user || options.headers['X-Save-User-Id'] !== remote.user.id) return response({}, 401);
    if (options.method !== 'PUT') return response({ revision: remote.revision, entries: { ...remote.entries } });
    const body = JSON.parse(options.body);
    if (body.baseRevision !== remote.revision) return response({}, 409);
    for (const [key, value] of Object.entries(body.changes)) {
      if (value === null) delete remote.entries[key];
      else remote.entries[key] = value;
    }
    return response({ revision: ++remote.revision });
  };
  remote.writes = () => remote.calls.filter((call) => call.method === 'PUT');
  return remote;
}

function host(storage) {
  const win = new EventTarget();
  win.localStorage = storage;
  win.location = { href: 'https://play.example/series/?game=1&inspect=1#continue' };
  const doc = new EventTarget();
  doc.visibilityState = 'visible';
  return { win, doc };
}

async function connect(t, remote, backing = memoryStorage(), extra = {}) {
  const { win, doc } = host(backing);
  const connection = await connectRoP1Storage({ window: win, document: doc, storage: backing, fetch: remote.fetch,
    mountPanel: false, debounceMs: 60000, ...extra });
  t.after(() => connection.dispose());
  return { connection, cloud: connection.cloud, storage: connection.storage, backing, win, doc };
}

function idleSession() {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  session.startNewGame();
  for (let step = 0; step < 30000; step += 1) {
    const snapshot = session.snapshot();
    assert.equal(snapshot.error, null);
    if (isRoomIdle(snapshot)) return session;
    if (snapshot.wait === 'dialogue') session.advanceDialogue();
    else if (snapshot.wait === 'popup') session.dismissPopup();
    else if (snapshot.wait === 'animation' || snapshot.wait === 'title') { session.didRender(); session.tick(); }
    else session.tick();
  }
  throw new Error('Session did not reach stable idle');
}

test('ROP1 key boundary excludes every other pack and local chooser metadata', () => {
  for (const key of ['roomofprey.profile', 'roomofprey.rank', 'roomofprey.endings', slotKey(QUICK_SLOT), 'roomofprey.save.manual:2']) assert.equal(isRoP1SaveKey(key), true);
  for (const key of ['roomofprey.series.last', 'roomofprey2.profile', 'roomofprey6.save', 'roomofprey.save.manual:3']) assert.equal(isRoP1SaveKey(key), false);
});

test('actual ROP1 checkpoint, profile and rank codecs restore on a fresh device', async (t) => {
  const remote = service();
  const first = await connect(t, remote);
  assert.equal(getRoP1Storage(), first.storage);
  const session = idleSession();
  saveGame(first.storage, QUICK_SLOT, session, { fingerprint, playtimeMs: 123456, timerRemainingMs: 90000, mapTitle: '5층 시작의 관' });
  const profile = loadProfile(first.storage);
  profile.options = [4, 0, 0, 2, 0];
  storeProfile(first.storage, profile);
  applyEndingUnlock(first.storage, 1);
  recordHappyEndClear(first.storage, 754000);
  assert.equal((await first.connection.flush()).state, 'ready');
  first.connection.dispose();
  const second = await connect(t, remote);
  const restored = loadGame(second.storage, QUICK_SLOT, { mapsJson, spritesJson, imageDimensions }, { fingerprint });
  assert.equal(restored.mapId, session.snapshot().mapId);
  assert.equal(restored.playtimeMs, 123456);
  assert.equal(restored.timerRemainingMs, 90000);
  assert.equal(isEndingSet(loadProfile(second.storage), 1), 1);
  assert.equal(loadProfile(second.storage).options[0], 4);
  assert.equal(loadRank(second.storage).records[1], 754);
  deleteSave(second.storage, QUICK_SLOT);
  await second.connection.flush();
  second.connection.dispose();
  const third = await connect(t, remote);
  assert.equal(third.storage.getItem(slotKey(QUICK_SLOT)), null);
  assert.equal(isEndingSet(loadProfile(third.storage), 1), 1);
});

test('guest saves stay local; accounts do not import them and other packs stay local', async (t) => {
  const backing = memoryStorage({ 'roomofprey.profile': 'guest-profile', 'roomofprey2.profile': 'pack2-profile' });
  const remote = service({ user: null });
  const guest = await connect(t, remote, backing);
  assert.equal(guest.storage.getItem('roomofprey.profile'), 'guest-profile');
  guest.storage.setItem('roomofprey.profile', 'guest-later');
  await guest.connection.flush();
  assert.equal(remote.writes().length, 0);
  guest.connection.dispose();
  remote.user = { id: 'alice' };
  const account = await connect(t, remote, backing);
  assert.equal(account.storage.getItem('roomofprey.profile'), null);
  assert.equal(account.storage.getItem('roomofprey2.profile'), 'pack2-profile');
  account.storage.setItem('roomofprey2.profile', 'pack2-local-change');
  account.storage.setItem('roomofprey.profile', 'account-progress');
  await account.connection.flush();
  assert.equal(backing.getItem('roomofprey.profile'), 'guest-later');
  assert.equal(backing.getItem('roomofprey2.profile'), 'pack2-local-change');
  assert.equal(remote.entries['roomofprey2.profile'], undefined);
});

test('ROP1 does not recover or flush standalone multi-pack journals', async (t) => {
  const backing = memoryStorage();
  const remote = service({ entries: { 'roomofprey2.profile': 'remote-pack2' } });
  const generic = createCloudSaveStorage({ storage: backing, fetch: remote.fetch, debounceMs: 60000 });
  await generic.initialize();
  generic.setItem('roomofprey6.save', 'pending-pack6');
  generic.setItem('roomofprey.profile', 'unrelated-standalone-pending');
  generic.dispose();
  const scoped = await connect(t, remote, backing);
  assert.equal(scoped.cloud.getState().pendingCount, 0);
  assert.equal(scoped.storage.getItem('roomofprey.profile'), null);
  assert.equal(scoped.storage.getItem('roomofprey2.profile'), null);
  scoped.storage.setItem('roomofprey.rank', 'rank-only');
  await scoped.connection.flush();
  assert.equal(remote.entries['roomofprey6.save'], undefined);
  assert.equal(remote.entries['roomofprey.profile'], undefined);
  assert.equal(remote.entries['roomofprey2.profile'], 'remote-pack2');
  assert.deepEqual(Object.keys(JSON.parse(remote.writes()[0].options.body).changes), ['roomofprey.rank']);
});

test('login return destination preserves current pathname, query and hash', async (t) => {
  const remote = service();
  const connected = await connect(t, remote);
  const sessionRequest = remote.calls.find((call) => call.path.startsWith('/api/session'));
  assert.equal(new URL(sessionRequest.path, 'https://play.example').searchParams.get('return_to'), '/series/?game=1&inspect=1#continue');
  const login = new URL(connected.cloud.getState().loginUrl, 'https://play.example');
  assert.equal(login.searchParams.get('return_to'), '/series/?game=1&inspect=1#continue');
});

test('offline pending ROP1 saves survive disposal and retry on online lifecycle', async (t) => {
  const remote = service();
  const backing = memoryStorage();
  const first = await connect(t, remote, backing);
  remote.offline = true;
  first.storage.setItem('roomofprey.profile', 'offline-progress');
  await first.connection.flush();
  assert.equal(first.cloud.getState().state, 'offline');
  first.connection.dispose();
  const second = await connect(t, remote, backing);
  assert.equal(second.storage.getItem('roomofprey.profile'), 'offline-progress');
  assert.equal(second.cloud.getState().pendingCount, 1);
  remote.offline = false;
  const synchronized = new Promise((resolve) => {
    const unsubscribe = second.cloud.subscribe((state) => {
      if (state.state === 'ready' && state.pendingCount === 0) { unsubscribe(); resolve(); }
    });
  });
  second.win.dispatchEvent(new Event('online'));
  await synchronized;
  assert.equal(remote.entries['roomofprey.profile'], 'offline-progress');
});

test('page lifecycle flushes pending data without oversized keepalive and detaches on dispose', async (t) => {
  const remote = service();
  const connected = await connect(t, remote);
  const before = remote.calls.length;
  connected.win.dispatchEvent(new Event('pagehide'));
  await connected.connection.flush();
  assert.equal(remote.calls.length, before);
  connected.storage.setItem('roomofprey.profile', 'hidden-progress');
  connected.doc.visibilityState = 'hidden';
  connected.doc.dispatchEvent(new Event('visibilitychange'));
  await connected.cloud.flush();
  assert.equal(remote.entries['roomofprey.profile'], 'hidden-progress');
  assert.equal(remote.writes()[0].options.keepalive, false);
  connected.connection.dispose();
  const settled = remote.calls.length;
  connected.win.dispatchEvent(new Event('online'));
  connected.win.dispatchEvent(new Event('pagehide'));
  connected.doc.dispatchEvent(new Event('visibilitychange'));
  assert.equal(remote.calls.length, settled);
});

test('session startup failure retains guest data and panel mounts after initialization', async (t) => {
  const remote = service();
  remote.failSession = true;
  const backing = memoryStorage({ 'roomofprey.profile': 'guest' });
  let mounted = 0;
  const { win, doc } = host(backing);
  doc.body = {};
  const connection = await connectRoP1Storage({ window: win, document: doc, storage: backing, fetch: remote.fetch,
    mountPanel: ({ cloud }) => { mounted += 1; assert.equal(cloud.getState().state, 'guest'); return { dispose() {} }; } });
  t.after(() => connection.dispose());
  assert.equal(connection.storage.getItem('roomofprey.profile'), 'guest');
  assert.equal(connection.cloud.getState().loginUrl, null);
  assert.equal(mounted, 1);
  assert.equal((await connectRoP1Storage({ window: win, document: doc })).storage, connection.storage);
});

test('unverified old service worker never receives private API traffic', async (t) => {
  const remote = service();
  const backing = memoryStorage({ 'roomofprey.profile': 'guest-under-old-worker' });
  const { win, doc } = host(backing);
  const serviceWorker = new EventTarget();
  serviceWorker.controller = { postMessage(_message, ports) { ports[0].postMessage({ accountApiSafe: false }); } };
  serviceWorker.getRegistration = async () => { throw new Error('Old worker cannot update'); };
  win.navigator = { serviceWorker };
  const connection = await connectRoP1Storage({ window: win, document: doc, storage: backing, fetch: remote.fetch, mountPanel: false });
  t.after(() => connection.dispose());
  assert.equal(remote.calls.length, 0);
  assert.equal(connection.cloud.getState().state, 'guest');
  assert.equal(connection.cloud.getState().loginUrl, null);
  assert.equal(connection.storage.getItem('roomofprey.profile'), 'guest-under-old-worker');
});

test('concurrent connection calls share one initialization and one lifecycle owner', async (t) => {
  const remote = service();
  const { win, doc } = host(memoryStorage());
  const options = { window: win, document: doc, fetch: remote.fetch, mountPanel: false };
  const first = connectRoP1Storage(options);
  const second = connectRoP1Storage(options);
  assert.equal(first, second);
  const connection = await first;
  t.after(() => connection.dispose());
  assert.equal(remote.calls.filter((call) => call.path.startsWith('/api/session')).length, 1);
});

test('game storage initializes and syncs without mounting account controls by default', async (t) => {
  const remote = service();
  const { win, doc } = host(memoryStorage());
  let createdElements = 0;
  doc.body = {};
  doc.createElement = () => { createdElements += 1; throw new Error('game UI must stay unchanged'); };
  const connection = await connectRoP1Storage({ window: win, document: doc, fetch: remote.fetch });
  t.after(() => connection.dispose());
  assert.equal(connection.panel, null);
  assert.equal(createdElements, 0);
  connection.storage.setItem('roomofprey.profile', 'account update');
  await connection.flush();
  assert.equal(remote.entries['roomofprey.profile'], 'account update');
});
});

// --- tests/rop1-cloud-sw.test.js ---
await __suiteDescribe("rop1-cloud-sw", async () => {
const source = readFileSync(new URL('../public/sw.js', __TESTS_URL), 'utf8');
const workerUrl = 'https://game.example/room/sw.js';
const dataCache = 'rop-ph3-data-test';
const shellCache = 'rop-ph3-shell-test';

function harness({ precache = [], fetchResponse = () => new Response('asset'), beforeDelete = async () => {} } = {}) {
  const handlers = new Map();
  const stores = new Map();
  const calls = [];
  const timers = [];
  const keyOf = (value) => new URL(typeof value === 'string' ? value : value.url, workerUrl).href;
  const caches = {
    async keys() { calls.push(['cache-keys']); return [...stores.keys()]; },
    async open(name) {
      calls.push(['open', name]);
      if (!stores.has(name)) stores.set(name, new Map());
      const entries = stores.get(name);
      return {
        async keys() { return [...entries.keys()].map((url) => new Request(url)); },
        async put(request, response) {
          calls.push(['put', name, keyOf(request)]);
          entries.set(keyOf(request), response.clone());
        },
        async delete(request) {
          calls.push(['delete-entry', name, keyOf(request)]);
          await beforeDelete(name, keyOf(request));
          return entries.delete(keyOf(request));
        },
      };
    },
    async match(request) {
      calls.push(['match', keyOf(request)]);
      for (const entries of stores.values()) {
        const response = entries.get(keyOf(request));
        if (response) return response.clone();
      }
      return undefined;
    },
    async delete(name) { calls.push(['delete-cache', name]); return stores.delete(name); },
  };
  const context = vm.createContext({
    URL, Request, Response, Set, Date, Promise,
    self: {
      location: new URL(workerUrl),
      addEventListener(name, handler) { handlers.set(name, handler); },
      async skipWaiting() { calls.push(['skipWaiting']); },
      clients: { async claim() { calls.push(['claim']); } },
    },
    caches,
    async fetch(request, options) {
      const url = keyOf(request);
      calls.push(['fetch', url, options]);
      return fetchResponse(url, request);
    },
    setTimeout(callback) { timers.push(callback); return timers.length; },
    setInterval(callback) { timers.push(callback); return timers.length; },
    clearTimeout() {}, clearInterval() {},
  });
  vm.runInContext(source.replaceAll('__ROP_BUILD_ID__', 'test')
    .replace('__ROP_PRECACHE__', JSON.stringify(precache)), context);

  return {
    calls, context, stores, timers,
    async seed(name, path, response = new Response('cached')) {
      await (await caches.open(name)).put(new URL(path, workerUrl).href, response);
      calls.length = 0;
    },
    async fetch(path, { method = 'GET', mode = 'cors', headers = {} } = {}) {
      const request = { url: new URL(path, workerUrl).href, method, mode, headers: new Headers(headers) };
      let intercepted = false;
      let response;
      handlers.get('fetch')({ request, respondWith(value) { intercepted = true; response = Promise.resolve(value); } });
      return { intercepted, response: response ? await response : null };
    },
    async activate() {
      let work;
      handlers.get('activate')({ waitUntil(value) { work = value; } });
      await work;
    },
    message(data, port) { handlers.get('message')({ data, ports: port ? [port] : [] }); },
    evaluate(code) { return vm.runInContext(code, context); },
  };
}

const privatePaths = [
  '/api', '/api/session', '/api/saves?game=1', '/api/saves/slot',
  '/signin-with-chatgpt?return_to=%2F%3Fgame%3D1', '/signout-with-chatgpt', '/callback?code=secret',
  '/room/api', '/room/api/session', '/room/api/saves?game=1',
  '/room/signin-with-chatgpt', '/room/signout-with-chatgpt', '/room/callback?code=secret',
];

test('API and authentication requests bypass interception, cache access, idle accounting and shell fallback', async () => {
  for (const path of privatePaths) {
    const worker = harness({ precache: ['index.html'] });
    await worker.seed(dataCache, path, new Response('stale private data'));
    for (const mode of ['cors', 'navigate']) {
      const result = await worker.fetch(path, { mode });
      assert.equal(result.intercepted, false, `${path} (${mode})`);
      assert.deepEqual(worker.calls, [], path);
      assert.equal(worker.timers.length, 0, path);
      assert.equal(worker.evaluate('lastFetchAt'), 0, path);
    }
  }
});

test('private URLs cannot enter fill queues or fillOne, including an unsafe precache list', async () => {
  const worker = harness({ precache: privatePaths });
  for (const path of privatePaths) {
    worker.context.targetUrl = new URL(path, workerUrl).href;
    worker.evaluate('wantFull(targetUrl)');
    assert.equal(await worker.evaluate('fillOne(targetUrl, DATA_CACHE)'), 0, path);
  }
  assert.equal(worker.evaluate('wantedData.size + wantedAudio.size'), 0);
  await worker.evaluate('fillPending()');
  assert.deepEqual(worker.calls, []);
});

test('activation purges legacy private entries in every owned cache before clients.claim', async () => {
  const worker = harness();
  for (const name of [dataCache, shellCache, 'rop-ph3-data-old']) {
    for (const path of privatePaths) await worker.seed(name, path);
    await worker.seed(name, '/room/assets/scene.bin');
  }
  await worker.seed('another-app', '/api/session', new Response('unrelated application'));
  await worker.activate();
  const claimIndex = worker.calls.findIndex(([name]) => name === 'claim');
  assert.ok(claimIndex > 0);
  for (const name of [dataCache, shellCache, 'rop-ph3-data-old']) {
    for (const path of privatePaths) {
      const url = new URL(path, workerUrl).href;
      const purgeIndex = worker.calls.findIndex(([op, cache, key]) => op === 'delete-entry' && cache === name && key === url);
      assert.ok(purgeIndex >= 0 && purgeIndex < claimIndex, `${name}: ${path}`);
    }
  }
  assert.equal(worker.stores.has('rop-ph3-data-old'), false);
  for (const name of [dataCache, shellCache]) {
    assert.deepEqual([...worker.stores.get(name).keys()], ['https://game.example/room/assets/scene.bin']);
  }
  assert.equal(worker.stores.get('another-app').has('https://game.example/api/session'), true);
});

test('a failed purge does not let claim race another pending private-entry purge', async () => {
  let release;
  const paused = new Promise((resolve) => { release = resolve; });
  const worker = harness({ beforeDelete: async (_name, url) => {
    if (url.endsWith('/api/session')) throw new Error('cache delete unavailable');
    await paused;
  } });
  await worker.seed(dataCache, '/api/session');
  await worker.seed(dataCache, '/api/saves');
  const activate = worker.activate();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(worker.calls.some(([name]) => name === 'claim'), false);
  release();
  await activate;
  assert.equal(worker.calls.some(([name]) => name === 'claim'), true);
  assert.equal(worker.stores.get(dataCache).has('https://game.example/api/saves'), false);
});

test('ordinary assets retain cache-first and Range reads from full cached bodies', async () => {
  const worker = harness();
  await worker.seed(dataCache, '/room/assets/scene.bin', new Response('0123456789', {
    headers: { 'Content-Type': 'application/octet-stream' },
  }));
  const result = await worker.fetch('/room/assets/scene.bin');
  assert.equal(result.intercepted, true);
  assert.equal(await result.response.text(), '0123456789');
  const range = await worker.fetch('/room/assets/scene.bin', { headers: { Range: 'bytes=2-5' } });
  assert.equal(range.response.status, 206);
  assert.equal(await range.response.text(), '2345');
  assert.equal(worker.calls.filter(([name]) => name === 'fetch').length, 0);
});

test('ordinary public assets and idle precache responses remain cacheable', async () => {
  const worker = harness({ precache: ['style.css'] });
  const first = await worker.fetch('/room/assets/new.bin');
  assert.equal(first.intercepted, true);
  assert.equal(await first.response.text(), 'asset');
  await Promise.resolve();
  assert.equal(worker.stores.get(dataCache).has('https://game.example/room/assets/new.bin'), true);
  await worker.evaluate('fillPending()');
  assert.equal(worker.stores.get(shellCache).has('https://game.example/room/style.css'), true);
});

test('no-store and private response directives prevent cache writes and cached fallback reads', async () => {
  for (const cacheControl of ['no-store', 'public, no-store', 'private', 'private="Authorization", max-age=0']) {
    const worker = harness({ fetchResponse: () => new Response('fresh', { headers: { 'Cache-Control': cacheControl } }) });
    await worker.seed(dataCache, '/room/assets/private.json', new Response('stale', { headers: { 'Cache-Control': cacheControl } }));
    const result = await worker.fetch('/room/assets/private.json');
    assert.equal(await result.response.text(), 'fresh', cacheControl);
    assert.equal(worker.calls.some(([name]) => name === 'put'), false, cacheControl);
    worker.context.targetUrl = 'https://game.example/room/assets/private.json';
    assert.equal(await worker.evaluate('fillOne(targetUrl, DATA_CACHE)'), 0, cacheControl);
    assert.equal(worker.calls.some(([name]) => name === 'put'), false, cacheControl);
  }
});

test('offline failure never falls back to an old no-store/private response', async () => {
  for (const cacheControl of ['no-store', 'private']) {
    const worker = harness({ fetchResponse: () => { throw new Error('offline'); } });
    await worker.seed(dataCache, '/room/assets/private.json', new Response('stale', { headers: { 'Cache-Control': cacheControl } }));
    await assert.rejects(worker.fetch('/room/assets/private.json'), /offline/);
  }
});

test('account API safety handshake identifies the updated worker without scheduling fill', () => {
  const worker = harness({ precache: ['index.html'] });
  let response;
  worker.message('rop-account-api-safe', { postMessage(value) { response = value; } });
  assert.equal(response?.accountApiSafe, true);
  assert.deepEqual(worker.calls, []);
  assert.equal(worker.timers.length, 0);
  assert.doesNotThrow(() => worker.message('rop-account-api-safe'));
});
});

// --- tests/rop1-cover-lcd-bands.test.js ---
await __suiteDescribe("rop1-cover-lcd-bands", async () => {
function host() {
  const width = 240, height = 400;
  const pixels = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < pixels.length; i += 4) pixels.set([42, 48, 58, 255], i);
  const writes = [];
  const ctx = {
    canvas: { width, height }, globalAlpha: 1,
    save() {}, restore() {}, beginPath() {}, rect() {}, clip() {}, drawImage() {},
    fillRect(x, y, w, h) {
      for (let row = Math.max(0, y); row < Math.min(height, y + h); row++)
        for (let col = Math.max(0, x); col < Math.min(width, x + w); col++)
          pixels.set([0, 0, 0, 255], (row * width + col) * 4);
    },
    getImageData(x, y, w, h) {
      const data = new Uint8ClampedArray(w * h * 4);
      for (let row = 0; row < h; row++)
        data.set(pixels.subarray(((y + row) * width + x) * 4,
          ((y + row) * width + x + w) * 4), row * w * 4);
      return { width: w, height: h, data };
    },
    putImageData(image, x, y) {
      writes.push([x, y, image.width, image.height]);
      for (let row = 0; row < image.height; row++)
        pixels.set(image.data.subarray(row * image.width * 4, (row + 1) * image.width * 4),
          ((y + row) * width + x) * 4);
    },
  };
  const renderer = Object.assign(Object.create(Renderer.prototype), { ctx, canvas: ctx.canvas });
  return { renderer, writes, pixel(x, y) { return [...pixels.slice((y * width + x) * 4, (y * width + x) * 4 + 3)]; } };
}

// drawMap 0x4fffc/0x50120/0x5008c/0x501bc emits three entire bands;
// DM_FillRectAlphaRGB 0x32b50..0x32bb4 intersects them only with the LCD.
// Its RGB565 black-alpha200 loop is 0x32ce8..0x32d48: [42,48,58] -> [8,8,8].
// Approved ROP1-B156 (S04-V02): the opaque body is floor(span*k/total), so the
// final out frame / first in frame covers all 206px (native step 41*5 = 205);
// the three soft bands keep their native showH/15 = 13px thickness past it.
const vectors = [
  { dir: 1, point: [15 + 2, 303], bands: [[17, 303, 206, 13], [17, 316, 206, 13], [17, 329, 206, 13]] },
  { dir: 2, point: [17, 96], bands: [[17, 84, 206, 13], [17, 71, 206, 13], [17, 58, 206, 13]] },
  { dir: 3, point: [223, 99], bands: [[223, 97, 13, 206], [236, 97, 4, 206]] },
  { dir: 4, point: [15, 99], bands: [[4, 97, 13, 206], [0, 97, 4, 206]] },
];

for (const kind of ['coverOut', 'coverIn']) for (const v of vectors) {
  test(`Pack1 ${kind} direction${v.dir} dims overhanging sprites up to the LCD boundary`, () => {
    const h = host();
    const mapEffect = { kind, type: 5, total: 5, counter: kind === 'coverOut' ? 0 : 5,
      speed: v.dir, step: 41, showX: 17, showY: 97, showW: 206, showH: 206 };
    h.renderer.paintMap(viewportGeometry(206, 206, 0, 0), {}, [], [], [],
      { mapEffect, nativeCursorBoundary: true });
    assert.deepEqual(h.writes, v.bands);
    assert.deepEqual(h.pixel(...v.point), [8, 8, 8]);
    assert.deepEqual(h.pixel(239, 399), [42, 48, 58], 'uncovered LCD pixels retain their source');
  });
}

test('other map painters retain the show-rectangle band clip', () => {
  for (const v of vectors) {
    const h = host();
    h.renderer.paintMap(viewportGeometry(206, 206, 0, 0), {}, [], [], [],
      { mapEffect: { kind: 'coverOut', type: 5, total: 5, counter: 0, speed: v.dir, step: 41 } });
    assert.deepEqual(h.pixel(...v.point), [42, 48, 58]);
    assert.ok(h.writes.every(([x, y, w, h]) => x >= 17 && y >= 97 && x + w <= 223 && y + h <= 303));
  }
});

// loadResource 0x50918..0x50934 divides showH by 15 with signed
// multiplier 0x88888889 and stores the raw quotient in camera+0x45.
// drawMap 0x50210..0x50258 uses that byte as each band's width without
// a minimum; zero-width/height DM_FillRectAlphaRGB calls change no pixels.
test('S04-14: pack1 cover bands allow zero thickness below height 15', () => {
  for (const kind of ['coverIn', 'coverOut']) for (const dir of [1, 2, 3, 4]) {
    for (const showH of [1, 14, 15, 29, 30]) {
      const h = host(), thickness = Math.floor(showH / 15);
      h.renderer.paintMap(viewportGeometry(206, showH, 0, 0), {}, [], [], [], {
        nativeCursorBoundary: true,
        mapEffect: { kind, type: 5, total: 5, counter: kind === 'coverIn' ? 0 : 5, speed: dir },
      });
      assert.equal(h.writes.length, thickness === 0 ? 0 : 3, `${kind} dir${dir} height${showH}`);
      for (const [, , w, height] of h.writes) {
        assert.deepEqual([w, height], dir >= 3 ? [thickness, showH] : [206, thickness]);
      }
      if (thickness === 0) assert.deepEqual(h.pixel(17, 200), [42, 48, 58]);
    }
  }
});

test('S04-14: other map painters retain their one-pixel minimum band thickness', () => {
  for (const kind of ['coverIn', 'coverOut']) for (const dir of [1, 2, 3, 4]) {
    const h = host();
    h.renderer.paintMap(viewportGeometry(206, 14, 0, 0), {}, [], [], [], {
      mapEffect: { kind, type: 5, total: 5, counter: kind === 'coverIn' ? 0 : 5, speed: dir },
    });
    assert.equal(h.writes.length, 3);
    for (const [, , w, height] of h.writes) {
      assert.deepEqual([w, height], dir >= 3 ? [1, 14] : [206, 1]);
    }
  }
});
});

// --- tests/rop1-covered-badge.test.js ---
await __suiteDescribe("rop1-covered-badge", async () => {
// Exercise the actual composed scene, map early-return and outer HUD with
// synthetic decoded assets. These are renderer regressions, not native pixels.

const env = createSoftwareCanvas(process.cwd());
after(() => env.restore());

function fixture({ covered, cursorVisible = false, show = true } = {}) {
  const image = (w, h, color) => {
    const canvas = env.createCanvas(w, h), ctx = canvas.getContext('2d');
    ctx.fillStyle = color; ctx.fillRect(0, 0, w, h); return canvas;
  };
  const canvas = env.createCanvas(240, 400), renderer = new Renderer(canvas);
  const background = image(240, 206, '#ff0000'), badgeImage = image(10, 12, '#fff');
  const cursorImage = image(1, 1, '#00f'), ui = Array.from({ length: 6 }, () => image(1, 1, '#0f0'));
  const textCalls = [], badgeCalls = [], sequence = [];
  const anchored = renderer.drawAnchored.bind(renderer);
  renderer.drawAnchored = (image, ...args) => {
    if (image === badgeImage) { badgeCalls.push(args); sequence.push('badge'); }
    return anchored(image, ...args);
  };
  renderer.drawRunText = (...args) => { textCalls.push(args); sequence.push('badge-text'); };
  const mapPaint = renderer.paintMap.bind(renderer), outerPaint = renderer.paintHudOuter.bind(renderer);
  renderer.paintMap = (...args) => { sequence.push('map'); return mapPaint(...args); };
  renderer.paintHudOuter = (...args) => { sequence.push('outer'); return outerPaint(...args); };
  const geometry = viewportGeometry(240, 206, 0, 0);
  const showMap = show ? { background: { url: 'unit-room' }, sprites: [], markers: [], covered,
    nativeCursorBoundary: true } : null;
  const state = { screen: 'scene', map: showMap, badge: { name: 'recipient' } };
  const resolved = { state, showMap, geometry, background, mapImages: [], badgeImage,
    mapCursor: cursorVisible ? { kind: 'icon', image: cursorImage, x: 80, y: 39, anchor: 9 } : null,
    hud: { outer: true, descriptor: ROP1_HUD_DESCRIPTOR }, hudUi: ui };
  const result = renderer.paintComposedScene(resolved);
  return { result, badgeCalls, textCalls, sequence,
    pixel: (x, y) => Array.from(canvas.getContext('2d').getImageData(x, y, 1, 1).data) };
}

test('covered map suppresses badge icon and recipient while outer HUD still paints', () => {
  const h = fixture({ covered: true, cursorVisible: true });
  assert.equal(h.result.status, 'painted');
  assert.deepEqual(h.badgeCalls, []); assert.deepEqual(h.textCalls, []);
  assert.deepEqual(h.pixel(4, 55), [0, 0, 0, 255]);
  assert.deepEqual(h.pixel(100, 200), [0, 0, 0, 255]);
  assert.deepEqual(h.sequence, ['map', 'outer']);
  const line = HUD_OUTER_LINES[0];
  assert.deepEqual(h.pixel(line.x, line.y), [HUD_OUTER_LINE_RGB, HUD_OUTER_LINE_RGB, HUD_OUTER_LINE_RGB, 255]);
});

for (const cursorVisible of [false, true]) test(`uncovered badge remains visible with cursorVisible=${cursorVisible}`, () => {
  const h = fixture({ covered: false, cursorVisible });
  assert.equal(h.result.status, 'painted');
  assert.deepEqual(h.badgeCalls, [[4, 55, 9]]);
  assert.deepEqual(h.textCalls, [['recipient', 17, 56, 'rgb(220,220,220)', 'left']]);
  assert.deepEqual(h.pixel(4, 55), [255, 255, 255, 255]);
  assert.deepEqual(h.pixel(100, 200), [255, 0, 0, 255]);
  assert.deepEqual(h.sequence, ['map', 'badge', 'badge-text', 'outer']);
});

test('legacy scene without a covered field retains the existing badge', () => {
  const h = fixture();
  assert.equal(h.badgeCalls.length, 1); assert.equal(h.textCalls.length, 1);
  assert.deepEqual(h.sequence, ['map', 'badge', 'badge-text', 'outer']);
});

test('numeric covered=1 preserves the legacy non-boolean map and badge behavior', () => {
  const h = fixture({ covered: 1 });
  assert.equal(h.badgeCalls.length, 1); assert.equal(h.textCalls.length, 1);
  assert.deepEqual(h.pixel(100, 200), [255, 0, 0, 255]);
  assert.deepEqual(h.sequence, ['map', 'badge', 'badge-text', 'outer']);
});

test('no-map scene keeps its existing no-badge behavior and outer HUD', () => {
  const h = fixture({ show: false });
  assert.deepEqual(h.badgeCalls, []); assert.deepEqual(h.textCalls, []);
  assert.deepEqual(h.sequence, ['outer']);
  assert.equal(h.result.status, 'painted');
});
});

// --- tests/rop1-credits-loader.test.js ---
await __suiteDescribe("rop1-credits-loader", async () => {
// Public GO2 completion reserves loader10 at phase149. The next Process
// installs credits at phase150 without entering a map or resetting a textbox.
// Host frame/paint ownership and APK pixels are tested independently.
const map = id => ({ id, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
  conditions: { chunks: [{ id: 0, hex: '00' }] },
  functions: { chunks: [{ id: 0, hex: '' }] }, strings: { entries: [] } });
const loader = originMapId => ({ kind: 10, reason: 'gameover-credits', originMapId, gameOverId: 2 });
function fixture({ origin = 33, pack = 1, kind = 2 } = {}) {
  const context = { mapsJson: { maps: [map(33), map(16), map(105)] },
    spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 240, h: 206 } } };
  const s = new GameSession(context);
  if (pack !== 1) s.gamePack = { ...s.gamePack, id: pack };
  if (origin !== null) s.loadMap(origin);
  // Same public method as the actual GO2 component replay; no wait/map writes.
  s.fireYieldAction({ op: 18, id: kind }); s.drainEffects();
  return { s, context };
}
function reserve(s) {
  const origin = s.mapId, snap = s.resolveGameOver();
  assert.equal(snap.mapId, origin); assert.equal(snap.wait, 'loader');
  assert.deepEqual(snap.pendingLoader, loader(origin)); assert.equal(snap.pendingRequest, null);
  assert.deepEqual(s.drainEffects(), [{ type: 'frameBoundary', owner: 'loader', phase: 'retired', ...loader(origin) }]);
}

for (const origin of [33, null]) test(`GO2 origin ${origin}: only next tick installs credits exactly once`, () => {
  const { s } = fixture({ origin }); let entries = 0;
  const enter = s.enterMap.bind(s); s.enterMap = id => { entries++; return enter(id); };
  const game = s.game; setSwitchEvent(s.game, 9, 1); insertItem(s.game, 28);
  s.profile.endings = [1, 2, 4]; const profile = s.exportProfile();
  reserve(s); assert.equal(entries, 0); assert.equal(s.game, game);
  const held = s.serialize();
  s.cutDelay(); s.setSkipEvent(true); s.tickNormal(); s.tickSkipping(); s.didRender();
  assert.throws(() => s.advanceDialogue(), /not waiting/);
  assert.throws(() => s.resolveGameOver(), /not waiting/);
  assert.throws(() => s.loadMap(16), /busy/);
  assert.throws(() => s.returnToMenu(), /pending loader/);
  assert.throws(() => s.exportCheckpoint(), /not idle/);
  assert.deepEqual(s.serialize(), held); assert.deepEqual(s.drainEffects(), []);
  const snap = s.tick();
  assert.equal(entries, 0); assert.equal(snap.mapId, origin); assert.equal(snap.wait, 'credits');
  assert.equal(snap.pendingLoader, null); assert.deepEqual(snap.pendingRequest, { type: 'credits', gameOverId: 2 });
  assert.deepEqual(s.drainEffects(), [
    { type: 'frameBoundary', owner: 'loader', phase: 'initialized', ...loader(origin),
      destinationRenderOwner: 'credits', dialogueReadyAtRenderStart: false },
    { type: 'credits', mapId: origin, gameOverId: 2 },
  ]);
  assert.equal(s.game, game); assert.equal(getSwitchEvent(s.game, 9), 1);
  assert.deepEqual(s.game.itemSlots, [28]); assert.deepEqual(s.exportProfile(), profile);
  s.tick(); assert.equal(entries, 0); assert.deepEqual(s.drainEffects(), []);
  assert.throws(() => s.resolveGameOver(), /not waiting/);
  assert.throws(() => s.exportCheckpoint(), /not idle/);
});

test('GO2 reservation preserves scene state while discarding old event admission', () => {
  const { s } = fixture(); s.alpha = 210; s.game.titleCounter = 8;
  s.effectSprite = { id: 0, seq: 0, frameCount: 4, counter: 2, frame: 2, mode: 1 };
  s.delayTicks = 7; s.skipping = true; s.pendingMapId = 16;
  const retained = { alpha: s.alpha, effectSprite: { ...s.effectSprite }, title: s.game.titleCounter, camera: { ...s.camera } };
  reserve(s);
  assert.deepEqual(s.funcQueue, []); assert.equal(s.delayTicks, 0); assert.equal(s.skipping, false);
  assert.equal(s.pendingMapId, null); assert.equal(s.yieldTo, null);
  s.didRender();
  assert.deepEqual({ alpha: s.alpha, effectSprite: s.effectSprite, title: s.game.titleCounter, camera: s.camera }, retained);
  s.tick();
  assert.deepEqual({ alpha: s.alpha, effectSprite: s.effectSprite, title: s.game.titleCounter, camera: s.camera }, retained);
});

for (const origin of [33, null]) test(`GO2 origin ${origin}: debug reservation copies and resumes, never a room checkpoint`, () => {
  const { s, context } = fixture({ origin }); reserve(s);
  const payload = s.serialize(), snap = s.snapshot(); snap.pendingLoader.gameOverId = 0;
  assert.equal(s.pendingLoader.gameOverId, 2);
  const restored = GameSession.deserialize(payload, context);
  assert.deepEqual(restored.serialize(), payload); assert.notEqual(restored.pendingLoader, payload.pendingLoader);
  assert.throws(() => restored.exportCheckpoint(), /not idle/);
  restored.tick(); assert.equal(restored.wait, 'credits'); assert.equal(s.wait, 'loader');
  assert.equal(restored.drainEffects().filter(e => e.type === 'credits').length, 1);
});

for (const origin of [33, null]) test(`credits origin ${origin}: completion reserves loader5 until the next public tick`, () => {
  const { s, context } = fixture({ origin }); reserve(s); s.tick(); s.drainEffects();
  const game = s.game, profile = s.exportProfile();
  const request = { kind: 5, reason: 'credits-menu', originMapId: origin, gameOverId: 2 };
  s.resolveCredits();
  assert.equal(s.mapId, origin);
  assert.equal(s.wait, 'loader');
  assert.equal(s.pendingRequest, null);
  assert.deepEqual(s.pendingLoader, request);
  assert.equal(s.game, game);
  assert.deepEqual(s.exportProfile(), profile);
  assert.deepEqual(s.drainEffects(), [{ type: 'frameBoundary', owner: 'loader', phase: 'retired', ...request }]);
  assert.throws(() => s.resolveCredits(), /not waiting/);
  const payload = s.serialize(), restored = GameSession.deserialize(payload, context);
  s.tickNormal(); s.didRender();
  assert.deepEqual(s.serialize(), payload);
  restored.tick();
  assert.equal(restored.mapId, null);
  assert.equal(restored.wait, null);
  assert.deepEqual(restored.drainEffects(), [
    { type: 'frameBoundary', owner: 'loader', phase: 'initialized', ...request,
      destinationRenderOwner: 'main', dialogueReadyAtRenderStart: false },
    { type: 'menu', mapId: null, gameOverId: 2 },
  ]);
  s.tick();
  assert.equal(s.mapId, null);
  s.drainEffects(); s.tick();
  assert.deepEqual(s.drainEffects(), []);
});

test('credits completion rejects an unrelated request and invalid loader identity', () => {
  const { s, context } = fixture();
  assert.throws(() => s.resolveCredits(), /not waiting/);
  reserve(s); s.tick(); s.drainEffects();
  s.pendingRequest.gameOverId = 3;
  assert.throws(() => s.resolveCredits(), /not waiting/);
  s.pendingRequest.gameOverId = 2; s.resolveCredits();
  const payload = s.serialize(); payload.pendingLoader.gameOverId = 3;
  assert.throws(() => GameSession.deserialize(payload, context), /invalid credits loader/);
});

for (const [name, corrupt] of [
  ['missing request', p => { delete p.pendingLoader; }],
  ['wrong kind', p => { p.pendingLoader.kind = 8; }],
  ['wrong reason', p => { p.pendingLoader.reason = 'credits'; }],
  ['wrong gameOverId', p => { p.pendingLoader.gameOverId = 1; }],
  ['string gameOverId', p => { p.pendingLoader.gameOverId = '2'; }],
  ['extra target', p => { p.pendingLoader.targetMapId = 33; }],
  ['different origin', p => { p.pendingLoader.originMapId = 16; }],
  ['unknown origin', p => { p.mapId = p.pendingLoader.originMapId = 404; }],
  ['mapless mismatch', p => { p.mapId = null; }],
  ['pending map', p => { p.pendingMapId = 16; }],
  ['live request', p => { p.pendingRequest = { type: 'credits', gameOverId: 2 }; }],
  ['live script', p => { p.funcQueue = [{ id: 0, pc: 0 }]; }],
  ['skip', p => { p.skipping = true; }],
  ['delay', p => { p.delayTicks = 1; }],
  ['dialogue', p => { p.dialogue = { textId: 0 }; }],
  ['popup', p => { p.popup = { id: 0 }; }],
  ['choice', p => { p.select = { id: 'stale' }; }],
  ['yield', p => { p.yieldTo = { op: 18, id: 2 }; }],
]) test(`GO2 debug loader rejects ${name}`, () => {
  const { s, context } = fixture(); reserve(s); const payload = s.serialize(); corrupt(payload);
  assert.throws(() => GameSession.deserialize(payload, context));
});

test('invalid live GO2 loader cannot emit credits or serialize', () => {
  const { s } = fixture({ origin: null }); reserve(s); s.pendingLoader.gameOverId = 3;
  assert.throws(() => s.serialize(), /invalid credits loader/);
  assert.throws(() => s.tick(), /invalid credits loader/);
  assert.equal(s.wait, 'loader'); assert.deepEqual(s.drainEffects(), []);
});

for (const pack of [2, 3, 4]) test(`Pack${pack} shared base-method canary retains immediate GO2 credits`, () => {
  const { s } = fixture({ pack }); const snap = s.resolveGameOver();
  assert.equal(snap.wait, 'credits');
  // Pack 2's own RoP2GameSession owns its LoadFrame slot directly via vm-core;
  // Pack 1's GameSession does not carry dead Pack-2 pendingLoader branching.
  assert.equal(Object.hasOwn(snap, 'pendingLoader'), false);
  assert.deepEqual(snap.pendingRequest, { type: 'credits', gameOverId: 2 });
  assert.deepEqual(s.drainEffects(), [{ type: 'credits', mapId: 33, gameOverId: 2 }]);
});

for (const kind of [0, 1, 3]) test(`Pack1 GO${kind} keeps its non-credits destination through its native loader`, () => {
  const { s } = fixture({ kind }); s.resolveGameOver();
  if (kind === 0) { assert.equal(s.wait, 'loader'); assert.equal(s.pendingLoader.kind, 7); s.tick(); assert.equal(s.mapId, 16); }
  if (kind === 1) {
    assert.equal(s.mapId, 33); assert.equal(s.game.clearCount, 0); assert.equal(s.wait, 'loader');
    assert.deepEqual(s.pendingLoader, { kind: 6, reason: 'gameover-nextcycle', originMapId: 33, targetMapId: 105, route: 1 });
    s.tick(); assert.equal(s.mapId, 105); assert.equal(s.game.clearCount, 1); assert.equal(s.pendingLoader, null);
  }
  if (kind === 3) {
    assert.equal(s.mapId, 33); assert.equal(s.wait, 'loader');
    assert.deepEqual(s.pendingLoader, { kind: 5, reason: 'gameover-menu', originMapId: 33, gameOverId: 3 });
    s.tick(); assert.equal(s.mapId, null); assert.equal(s.wait, null); assert.equal(s.pendingLoader, null);
  }
  assert.equal(s.drainEffects().some(e => e.type === 'credits'), false);
});
});

// --- tests/rop1-cursor-mask-parity.test.js ---
await __suiteDescribe("rop1-cursor-mask-parity", async () => {
// Approved ROP1-B15 (S05-02): Cursor_moveCenter 0x30d60 adds DPY (loadResource
// 0x507ac stores 52). Pack 1 production omits that margin, so a recenter is
// 52px above the APK oracle. An in-bounds cursor is still left unchanged.
function improvedCenter(cursor, camera, view, force = false) {
  const native = nativeCenter(cursor, camera, view, force);
  if (native.x === cursor.x && native.y === cursor.y) return native;
  return { x: native.x, y: native.y - 52 };
}

function session(w = 249, h = 206, event = '') {
  return new GameSession({ mapsJson: { maps: [{ id: 1, imageId: 0, sprites: [], doors: [],
    conditions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: event }] } }] },
  spritesJson: { sprites: [] }, imageDimensions: { 0: { w, h } } });
}

test('map entry resets an already-in-bounds cursor before C0, including small and scrolling maps', () => {
  for (const [w, h] of [[174, 206], [249, 206], [275, 206], [640, 640], [241, 297]]) {
    const s = session(w, h), view = nativeViewport(w, h);
    s.game.cursor = { x: 20, y: 20 }; s.game.cursorVisible = false;
    s.loadMap(1);
    assert.deepEqual(s.game.cursor, improvedCenter({ x: 20, y: 20 }, view.camera, view, true));
    assert.equal(s.snapshot().cursor.visible, true);
    s.game.cursor = { x: 100, y: 100 }; s.enterMap(1);
    assert.deepEqual(s.game.cursor, improvedCenter({ x: 100, y: 100 }, view.camera, view, true));
  }
});

test('conditional centering obeys inclusive 40/20 guards and relaxed camera endpoints', () => {
  const s = session(640, 640), view = nativeViewport(640, 640); s.loadMap(1);
  for (const camera of [{ x: 0, y: 0 }, { x: 20, y: 30 }, { ...view.maxscroll }]) {
    s.camera = camera;
    for (const x of [camera.x, camera.x + 39, camera.x + 40, camera.x + 200, camera.x + 201, camera.x + 240])
      for (const y of [camera.y, camera.y + 19, camera.y + 20, camera.y + 276, camera.y + 277, camera.y + 296]) {
        const cursor = { x, y }; s.game.cursor = cursor; s.moveCenter();
        assert.deepEqual(s.game.cursor, improvedCenter(cursor, camera, view));
      }
  }
});

test('event owner hides after first pump, preserves later explicit show, and restores on drain', () => {
  const s = session(249, 206, '0a010e010a010e020a00');
  s.loadMap(1); assert.equal(s.snapshot().cursor.visible, true);
  assert.equal(s.inspect(1), true); assert.equal(s.snapshot().cursor.visible, false);
  s.tick(); assert.equal(s.snapshot().wait, 'delay'); assert.equal(s.snapshot().cursor.visible, true);
  s.tick(); assert.equal(s.snapshot().cursor.visible, true);
  s.tick(); assert.equal(s.snapshot().wait, null); assert.equal(s.snapshot().cursor.visible, true);
});

test('cursor observers are read-only getters paired with every native frame; missing reads fail closed', () => {
  const commands = entryCursorCommands([43], 2), getters = ['getCursorX', 'getCursorY', 'getCursorShow', 'Cursor_getCursorType', 'getCursorMotion'];
  for (const frame of commands.filter(c => c.frame)) {
    const at = commands.indexOf(frame);
    assert.deepEqual(commands.slice(at - 5, at).map(c => c.call), getters);
  }
  const observations = getters.map((call, i) => ({ call, r0: [120, 155, 0, 0, 0][i] }));
  observations.push({ frame: 'entry-43-0' });
  assert.deepEqual(nativeCursorFrames({ observations }).get('entry-43-0'), { x: 120, y: 155, visible: false, type: 0, motion: 0 });
  assert.throws(() => nativeCursorFrames({ observations: observations.slice(1) }), /missing/);
});

test('pixel mask uses exact band arithmetic, half-open edge and explicit clip (putImageData ignores Canvas clip)', () => {
  let written;
  const ctx = { canvas: { width: 240, height: 400 },
    getImageData(x, y, w, h) { assert.deepEqual([x, y, w, h], [10, 20, 120, 120]);
      return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4).fill(255) }; },
    putImageData(image, x, y) { written = { image, x, y }; } };
  paintNativeMask(ctx, 70, 80, 60, { x: 10, y: 20, w: 120, h: 120 });
  assert.deepEqual([written.x, written.y], [10, 20]);
  const pixel = dx => [...written.image.data.slice((60 * 120 + 60 + dx) * 4, (60 * 120 + 61 + dx) * 4)];
  assert.deepEqual(pixel(0), [255, 255, 255, 255]);
  assert.deepEqual(pixel(49), [192, 200, 192, 255]); // alpha50, RGB565 truncation
  assert.deepEqual(pixel(59), [48, 52, 48, 255]); // alpha200
  assert.deepEqual(pixel(-60), [48, 52, 48, 255]); // included left boundary
});
});

// --- tests/rop1-cursor-png-565.test.js ---
await __suiteDescribe("rop1-cursor-png-565", async () => {
const root = resolve(__TESTS_DIR, '..');
const manifest = JSON.parse(readFileSync(resolve(root, 'public/assets/manifest.json')));
const hand = manifest.images.find(image => image.occurrences.some(row =>
  row.recordName === 'c/_IMG_C_0' && row.groupPath?.[0] === 0));
const sprite = JSON.parse(readFileSync(resolve(root, 'public/assets/sprites.json')))
  .sprites.find(row => row.name === 'c/_SPR_C_0');

const pixels = image => image.getContext('2d').getImageData(0, 0, image.width, image.height).data;
const whiteCount = (rgba, white) => {
  let count = 0;
  for (let i = 0; i < rgba.length; i += 4) {
    if (rgba[i] === white && rgba[i + 1] === white && rgba[i + 2] === white && rgba[i + 3] === 255) count++;
  }
  return count;
};

test('original hand PNG uses its EF7D colour while legacy decoding stays independent', async () => {
  const env = createSoftwareCanvas(root);
  try {
    for (const nativeFirst of [false, true]) {
      const renderer = new Renderer(env.createCanvas(240, 400));
      const first = await renderer.loadImage(hand.src, hand.format, { nativeRgb565: nativeFirst });
      const second = await renderer.loadImage(hand.src, hand.format, { nativeRgb565: !nativeFirst });
      const [native, legacy] = nativeFirst ? [first, second] : [second, first];
      assert.notEqual(native, legacy);
      // Actual original PNG/guest capture: 70 EEEEEE hand pixels become
      // EF7D in MC_grpGetPixelFromRGB, then 239/239/239 in GL's 565 texture.
      assert.equal(whiteCount(pixels(legacy), 238), 70);
      assert.equal(whiteCount(pixels(native), 239), 70);
      assert.equal(whiteCount(pixels(native), 238), 0);
      const oldPixels = pixels(legacy), newPixels = pixels(native);
      for (let i = 0; i < oldPixels.length; i += 4) {
        assert.equal(newPixels[i + 3], oldPixels[i + 3], 'native magenta transparency must remain identical');
        for (const [channel, shift] of [[0, 3], [1, 2], [2, 3]]) {
          assert.equal(newPixels[i + channel] >> shift, oldPixels[i + channel] >> shift,
            'alpha/mask primitives must receive the same original 565 channels');
        }
      }
    }
  } finally { env.restore(); }
});

test('Pack1 composed scene paints the decoded hand colour; unmarked callers keep their colour', async () => {
  const env = createSoftwareCanvas(root);
  try {
    const canvas = env.createCanvas(240, 400), renderer = new Renderer(canvas);
    const image = { url: hand.src, format: hand.format };
    const cursor = { kind: 'sprite', images: [image],
      parts: sprite.parsed.sequences[0].frames[0].directions[0].parts, x: 63, y: 148 };
    for (const nativeCursorBoundary of [false, true]) {
      const result = await renderer.render({ screen: 'scene', map: { background: image,
        mapW: 240, mapH: 296, camera: { x: 0, y: 0 }, sprites: [], markers: [],
        cursor, nativeCursorBoundary } });
      assert.equal(result.status, 'painted');
      const rgba = canvas.getContext('2d').getImageData(59, 196, 14, 14).data;
      assert.equal(whiteCount(rgba, nativeCursorBoundary ? 239 : 238), 70);
    }
  } finally { env.restore(); }
});
});

// --- tests/rop1-cursor-recenter-original.test.js ---
await __suiteDescribe("rop1-cursor-recenter-original", async () => {
function room(w, h) {
  const session = new GameSession({
    mapsJson: { maps: [{ id: 900, imageId: 0, doors: [], sprites: [],
      conditions: { chunks: [{ id: 0, hex: '' }] }, functions: { chunks: [] },
      strings: { entries: [] } }] },
    spritesJson: { sprites: [] }, imageDimensions: { 0: { w, h } },
  });
  session.enterMap(900);
  return session;
}

// Cursor_moveCenter 0x30cfc (stores 0x30d44/0x30d68), loadResource
// 0x507ac..0x507bc (DPY=52), Cursor_drawCursor 0x30b10..0x30b28.
// Approved ROP1-B15 (S05-02): the APK adds screen margin to world Y, double-adding showY on draw; the port centers within the camera viewport.
for (const [w, h, x, y] of [[240, 600, 120, 300], [240, 80, 120, 40],
  [400, 296, 200, 148], [100, 296, 50, 148], [275, 206, 137, 103]]) {
  test(`Approved ROP1-B15 (S05-02): room ${w}x${h} centers cursor within the visible area`, () => {
    const session = room(w, h);
    assert.deepEqual(session.game.cursor, { x, y });
    const geometry = viewportGeometry(w, h, session.camera.x, session.camera.y);
    assert.equal(worldToScreen(x, y, geometry).y, 200);
    session.game.cursor = { x: -100, y: -100 };
    assert.equal(session.moveCenter(), true);
    assert.deepEqual(session.game.cursor, { x, y });
    assert.ok(y <= h, 'cursor stays within map bounds');
  });
}
});

// --- tests/rop1-cursor-resume-alpha-sentinel.test.js ---
await __suiteDescribe("rop1-cursor-resume-alpha-sentinel", async () => {
// nativeCursorInput is the host's transient cursor-contact owner and is never serialized in a checkpoint
// (vm.js refreshNativeCursorContact); a restored session legitimately starts without it.
const checkpointSnapshot = session => { const { nativeCursorInput, ...rest } = session.snapshot(); return rest; };

const byte = value => (value & 255).toString(16).padStart(2, '0');
const word = value => byte(value) + byte(value >> 8);
function fixture(hex, pack = 1) {
  const map = { id: 900, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex }] }, strings: { entries: [] } };
  const context = { mapsJson: { maps: [map] }, spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 275, h: 206 } } };
  const session = new GameSession(context);
  if (pack !== 1) session.gamePack = { ...session.gamePack, id: pack };
  session.loadMap(900);
  return { session, context };
}
function glide(from, to, tail = '0e02', pack = 1) {
  const f = fixture('06' + from.map(word).join('') + '07' + to.map(word).join('') + tail, pack);
  f.session.tick(); // op6 retains its ordinary single owner wait.
  assert.equal(f.session.wait, 'cursor');
  return f;
}

for (const [name, from, to] of [
  ['right', [80, 100], [93, 100]], ['left', [93, 100], [80, 100]],
  ['down', [80, 100], [80, 112]], ['up', [80, 112], [80, 100]],
  ['both axes', [80, 100], [93, 112]], ['already there', [80, 100], [80, 100]],
]) test(`Pack1 cursor ${name}: arrival, clear, and script resume are distinct owner ticks`, () => {
  const { session: s } = glide(from, to);
  const ticks = Math.max(...from.map((value, i) => Math.ceil(Math.abs(to[i] - value) / 5)));
  for (let i = 1; i <= ticks; i++) {
    s.tick();
    assert.deepEqual([s.game.cursor.x, s.game.cursor.y], from.map((value, axis) =>
      value + Math.sign(to[axis] - value) * Math.min(i * 5, Math.abs(to[axis] - value))));
    assert.equal(s.wait, 'cursor'); assert.ok(s.cursorGlide);
  }
  const arrived = s.snapshot();
  s.tick(); assert.equal(s.cursorGlide, null); assert.equal(s.wait, 'yield');
  assert.deepEqual(s.snapshot().cursor, arrived.cursor); assert.equal(s.delayTicks, 0);
  s.tick(); assert.equal(s.wait, 'delay'); assert.equal(s.delayTicks, 2, 'New wait does not progress on the resume tick');
});

for (const phase of ['arrived', 'cleared']) {
  test(`Pack1 cursor ${phase} continuation survives serialization and independent restoration`, () => {
    const { session: s, context } = glide([80, 100], [83, 100]); s.tick();
    if (phase === 'cleared') s.tick();
    const saved = JSON.parse(JSON.stringify(s.serialize()));
    const copy = GameSession.deserialize(saved, context);
    assert.deepEqual(JSON.parse(JSON.stringify(copy.serialize())), saved);
    s.didRender(); s.didRender(); assert.deepEqual(JSON.parse(JSON.stringify(s.serialize())), saved);
    copy.tick(); assert.deepEqual(JSON.parse(JSON.stringify(s.serialize())), saved);
    s.tick(); assert.deepEqual(checkpointSnapshot(copy), checkpointSnapshot(s));
  });
  test(`Pack1 skip during ${phase} cursor completion does not replay motion`, () => {
    const { session: s } = glide([80, 100], [83, 100], ''); s.tick(); if (phase === 'cleared') s.tick();
    const cursor = { ...s.game.cursor }; s.setSkipEvent(true); s.tick();
    assert.equal(s.wait, null); assert.equal(s.snapshot().status, 'done');
    assert.deepEqual(s.game.cursor, cursor); assert.equal(s.cursorGlide, null);
  });
}

test('Pack1 cursor at function EOF stays event-owned through the clear frame', () => {
  const { session: s } = glide([80, 100], [83, 100], ''); s.tick(); s.tick();
  assert.equal(s.wait, 'yield'); assert.equal(s.snapshot().status, 'waiting');
  s.tick(); assert.equal(s.snapshot().status, 'done');
});

for (const pack of [2, 3, 4]) test(`Pack${pack} generic cursor retains previous immediate continuation`, () => {
  const { session: s } = glide([80, 100], [83, 100], '0e02', pack); s.tick();
  assert.equal(s.wait, 'delay'); assert.equal(s.delayTicks, 2);
});

for (const [direction, floor] of [[0, 0], [0, 155], [0, 255], [1, 0]]) {
  test(`Pack1 op44 direction${direction}/floor${floor} ${direction || floor === 255 ? 'keeps disabled alpha -1' : 'fades from 254'} until the first native step`, () => {
    const { session: s } = fixture('2c' + byte(direction) + '32323d' + byte(floor) + '0e02');
    // Approved ROP1-B251 (S09-01): direction 0 maps the disabled -1 to 254
    // like the 255 endpoint before EventMgr_tickAlpha 0x352dc.
    // S04-01: at floor 255 B251's -1 -> 254 start does not apply; the APK
    // keeps -1 (EventMgr_drawAlpha 0x35860 bhi, no fill).
    const startAlpha = direction || floor === 255 ? -1 : 254;
    assert.equal(s.wait, 'fade44'); assert.equal(s.alpha, startAlpha); assert.equal(s.game.screenAlpha.alpha, startAlpha);
    if (direction || floor === 255) assert.equal(overlayForSnapshot(s.snapshot(), { nativeRgb565: true }), null);
    else assert.notEqual(overlayForSnapshot(s.snapshot(), { nativeRgb565: true }), null);
    assert.deepEqual(s.screenColor, { r: 50, g: 50, b: 61 });
    s.tick();
    assert.equal(s.alpha, direction ? 4 : (floor === 255 ? 255 : 249));
    assert.equal(s.wait, 'fade44');
    let remaining = 40; while (s.wait === 'fade44' && remaining-- > 0) s.tick();
    assert.ok(remaining > 0); assert.equal(s.wait, 'delay'); assert.equal(s.delayTicks, 2);
    assert.equal(s.alpha, direction ? 255 : floor);
  });
}

test('Pack1 op44 direction0 fade from the disabled -1 keeps -1 at floor 255 and survives a save', () => {
  // S04-01: at floor 255 the disabled -1 is kept (no 1/255 tint frame); the
  // first tick settles it to 255 via tickNativeAlpha(-1, -5, 255).
  const { session: s, context } = fixture('2c0032323dff0e02');
  const copy = GameSession.deserialize(JSON.parse(JSON.stringify(s.serialize())), context);
  assert.equal(copy.alpha, -1); assert.equal(copy.game.screenAlpha.alpha, -1);
  copy.tick(); assert.equal(copy.alpha, 255); assert.equal(s.alpha, -1);
  s.tick(); assert.deepEqual(checkpointSnapshot(copy), checkpointSnapshot(s));
});

for (const pack of [2, 3, 4]) test(`Pack${pack} generic op44 retains previous disabled-alpha normalization`, () => {
  const { session: s } = fixture('2c0032323dff0e02', pack); assert.equal(s.alpha, 254);
});

test('Pack1 op44 still nudges only the exact enabled endpoint', () => {
  const { session: a } = fixture('2e012c0132323d00'); assert.equal(a.alpha, 1);
  const { session: b } = fixture('2f00052c0032323d00');
  let left = 40; while (b.wait === 'fade' && left-- > 0) b.tick();
  assert.equal(b.wait, 'fade44'); assert.equal(b.alpha, 254);
});
});

// --- tests/rop1-direct-camera-recenter.test.js ---
await __suiteDescribe("rop1-direct-camera-recenter", async () => {
function make(tail = '1c') {
  const session = new GameSession({
    mapsJson: { maps: [{ id: 900, imageId: 0, doors: [], sprites: [],
      conditions: { chunks: [{ id: 0, hex: '01' }] },
      functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: `0113016400${tail}` }] },
      strings: { entries: [] } }] },
    spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 275, h: 206 } },
  });
  session.enterMap(900);
  session.camera = { x: 0, y: 0 };
  session.game.cursor = { x: 10, y: 100 };
  session.drainEffects();
  return session;
}

// procCamera state 2: 0x50e78..0x50e90 applies both camera deltas and
// branches directly to 0x50e44..0x50e5c, clearing effOn before calling
// Cursor_moveCenter(1) in that same invocation. Cursor_moveCenter
// 0x30d28..0x30d68 stores camera + DPX/DPY + showW/H / 2.
// Approved ROP1-B15 (S05-02): pack 1 omits DPY, so y is showH/2 (103), not 155.
test('S04-04: direct camera applies scroll and recenters in the same frame', () => {
  const s = make();
  assert.deepEqual(s.snapshot().cameraTarget, { x: 35, y: 0 });
  s.tick();
  const snap = s.snapshot();
  assert.deepEqual(snap.camera, { x: 35, y: 0 });
  assert.deepEqual([snap.cursor.x, snap.cursor.y], [155, 103]);
  assert.equal(snap.cameraEffOn, false);
  assert.equal(snap.wait, 'camera', 'the next script opcode still waits for the following tick');
  assert.equal(snap.titleCounter, null);
  s.tick();
  assert.equal(s.snapshot().wait, 'title');
  assert.equal(s.snapshot().titleCounter, 23);
});

test('S04-04: script resume does not recenter a second time', () => {
  const s = make();
  s.tick();
  s.game.cursor = { x: 10, y: 100 };
  s.tick();
  assert.deepEqual(s.game.cursor, { x: 10, y: 100 });
  assert.equal(s.snapshot().wait, 'title');
});

// Cursor_moveCenter(1) 0x30d10..0x30d18 returns when
// checkCursorInsideMap 0x30418 accepts the existing cursor.
test('S04-04: an already valid cursor is retained on the application frame', () => {
  const s = make();
  s.game.cursor = { x: 100, y: 100 };
  s.tick();
  assert.deepEqual(s.game.cursor, { x: 100, y: 100 });
});

test('S04-04: the native effOn guard skips recenter when the flag is already clear', () => {
  const s = make();
  s.cameraEffOn = false;
  s.tick(); s.tick();
  assert.deepEqual(s.game.cursor, { x: 10, y: 100 });
});

test('S04-04: other packs retain their existing direct-camera resume timing', () => {
  for (const pack of [ROP2_PACK, ROP3_PACK, ROP4_PACK, ROP5_PACK, ROP6_PACK]) {
    const s = make('');
    s.gamePack = pack;
    s.tick();
    assert.deepEqual(s.game.cursor, { x: 10, y: 100 }, `pack ${pack.id} application`);
    s.tick();
    assert.deepEqual(s.game.cursor, { x: 155, y: 155 }, `pack ${pack.id} resume`);
  }
});
});

// --- tests/rop1-display-fractional-scale.test.js ---
await __suiteDescribe("rop1-display-fractional-scale", async () => {
// libmidas_bridge.so 0x1a9e34..0x1a9ed0: scale = min(W/240, H/400) (fdiv
// 0x1a9e64/0x1a9e74, fcsel 0x1a9e7c); the letterbox spare is one FMADD
// (0x1a9e88/0x1a9e98) of scale * -240/-400 + size, halved by FMUL
// (0x1a9ea0/0x1a9ea4) and truncated by FCVTZU (0x1a9eb8/0x1a9ec0) to unsigned
// integers passed as nativeInitDisplay arguments 8 and 9.
// Texture2D::Texture2D 0x699fc converts those integers with __aeabi_i2f
// (0x69a70..0x69a80) into the GL_NEAREST screen quad.
// Emulating the bridge FMADD/FMUL/FCVTZU and the Texture2D constructor
// at non-integer scales gives the fused offsets below: 408x700 drawY 9
// (fused half-spare 9.99999 truncates to 9, while the DEX-style
// fround(400*scale) margin is 10), 768x1600 drawY 159 (fused 159.99998)
// and 360x480 drawX 35 (fused 35.99999). The quad vertices are the executed
// guest constructor output for those integer origins.
// S22-01 review: the port must keep the DEX float margin as a reference
// value only and truncate the fused bridge margin for the shared quad and
// touch origin (B85). FixedRenderGeometry.touchX/Y DEX0x3c516..0x3c580 is
// retained as the approved exact rational projection from that origin.

// width, height, scale, drawX, drawY, vertices (native Texture2D quad).
const FRACTIONAL = [
  [408, 700, 1.7000000476837158, 0, 9, [0, 11, 408, 11, 0, 691, 408, 691]],
  [768, 1600, 3.200000047683716, 0, 159, [0, 161, 768, 161, 0, 1441, 768, 1441]],
  [360, 480, 1.2000000476837158, 35, 0, [35, -0.000030517578125, 323, -0.000030517578125, 35, 480, 323, 480]],
];

test('S22-01 review fused bridge offsets at fractional scales match the executed quad', () => {
  for (const [width, height, scale, drawX, drawY, vertices] of FRACTIONAL) {
    const geometry = rop1DisplayGeometry(width, height);
    assert.equal(geometry.scale, scale, `${width}x${height} scale`);
    assert.equal(geometry.drawX, drawX, `${width}x${height} drawX`);
    assert.equal(geometry.drawY, drawY, `${width}x${height} drawY`);
    assert.deepEqual([...geometry.vertices], vertices, `${width}x${height} vertices`);
  }
});

test('S22-01 review corrected shared-origin touch follows the fused drawY', () => {
  // Native drawY at 408x700 is 9, so physical y=11 is logical row 1.
  const geometry = rop1DisplayGeometry(408, 700);
  assert.equal(rop1DisplayPoint({ clientX: 100, clientY: 11 }, geometry,
    { left: 0, top: 0, width: 408, height: 700 }, 1).y, 1);
  // Native drawX at 360x480 is 35, so the quarter pixel x=36.25 is column 1.
  const wide = rop1DisplayGeometry(360, 480);
  assert.equal(rop1DisplayPoint({ clientX: 36.25, clientY: 0 }, wide,
    { left: 0, top: 0, width: 360, height: 480 }, 1).x, 1);
});

test('S22-01 review continuous quarter pixels use the single shared-origin quotient', () => {
  // libmidas_bridge display init 0x1a9e98 gives integer drawY 299 at
  // 1082x2402. The approved exact mapping is (434.25-299)*240/1082 = 30.
  const geometry = rop1DisplayGeometry(1082, 2402);
  assert.equal(geometry.drawY, 299);
  assert.equal((434.25 - 299) * 240 / 1082, 30);
  assert.equal(rop1DisplayPoint({ clientX: 100, clientY: 434.25 }, geometry,
    { left: 0, top: 0, width: 1082, height: 2402 }, 1).y, 30);
  // The companion quarter pixel at 845x391: (402.75-305)*400/391 = 100.
  const landscape = rop1DisplayGeometry(845, 391);
  assert.equal(landscape.drawX, 305);
  assert.equal((402.75 - 305) * 400 / 391, 100);
  assert.equal(rop1DisplayPoint({ clientX: 402.75, clientY: 0 }, landscape,
    { left: 0, top: 0, width: 845, height: 391 }, 1).x, 100);
});
});

// --- tests/rop1-display-integer-scale.test.js ---
await __suiteDescribe("rop1-display-integer-scale", async () => {
// libmidas_bridge.so 0x1a9e34..0x1a9ed0: scale = min(W/240, H/400) (fdiv
// 0x1a9e64/0x1a9e74, fcsel 0x1a9e7c); float letterbox margins (fmadd
// 0x1a9e88/0x1a9e98, fmul 0x1a9ea0/0x1a9ea4) are converted with FCVTZU to
// unsigned integers (0x1a9eb8/0x1a9ec0) and passed as nativeInitDisplay
// arguments 8 and 9. Java_co_kr_eamobile_CletEntry_nativeInitDisplay 0x65734
// forwards them to MIDASKernelManager::setTargetDisplayInfo 0x68378
// (+0x648/+0x64c), createTextures 0x68d28 passes them as the Texture2D
// constructor's integer margin arguments, and Texture2D::Texture2D 0x699fc
// converts them with __aeabi_i2f (0x69a70..0x69a80) into the GL_NEAREST
// screen quad (filter 9728.0 selected at 0x68d58..0x68d6c). Emulating the
// bridge + guest constructor gives e.g. 1281x800 quad x [400, 880) and
// 720x1257 quad y [29, 1229) in GL coordinates (drawY 28 top-down).
// S22-01: the port must truncate the shared B85 draw/touch margin to that
// integer the same way, so at integer scales every logical pixel covers
// exactly scale x scale device pixels and no pixel centre sits on a texel
// boundary.

// width, height, scale, drawX, drawY, vertices (native Texture2D quad).
const ODD_SPARE = [
  [1281, 800, 2, 400, 0, [400, 0, 880, 0, 400, 800, 880, 800]],
  [720, 1257, 3, 0, 28, [0, 29, 720, 29, 0, 1229, 720, 1229]],
  [721, 1200, 3, 0, 0, [0, 0, 720, 0, 0, 1200, 720, 1200]],
  [1441, 2400, 6, 0, 0, [0, 0, 1440, 0, 0, 2400, 1440, 2400]],
];

// Even spare: truncation is a no-op, so draw and touch stay as they were.
const EVEN_SPARE = [
  [1280, 800, 2, 400, 0, [400, 0, 880, 0, 400, 800, 880, 800]],
  [720, 1258, 3, 0, 29, [0, 29, 720, 29, 0, 1229, 720, 1229]],
];

function checkIntegerScale(rows) {
  for (const [width, height, scale, drawX, drawY, vertices] of rows) {
    const geometry = rop1DisplayGeometry(width, height);
    assert.equal(geometry.scale, scale, `${width}x${height} scale`);
    assert.equal(geometry.drawX, drawX, `${width}x${height} drawX`);
    assert.equal(geometry.drawY, drawY, `${width}x${height} drawY`);
    assert.deepEqual([...geometry.vertices], vertices, `${width}x${height} vertices`);
    // GL_NEAREST sampling of the uploaded quad: every device pixel centre
    // lands strictly inside one logical column/row, each scale px wide.
    for (let c = 0; c < 240; c++) {
      for (let k = 0; k < scale; k++) {
        const px = drawX + c * scale + k;
        const logical = Math.floor((px + 0.5 - drawX) / scale);
        assert.equal(logical, c, `${width}x${height} col ${c} px ${px}`);
      }
    }
    for (let r = 0; r < 400; r++) {
      for (let k = 0; k < scale; k++) {
        const py = drawY + r * scale + k;
        const logical = Math.floor((py + 0.5 - drawY) / scale);
        assert.equal(logical, r, `${width}x${height} row ${r} py ${py}`);
      }
    }
    // rop1DisplayPoint maps every device pixel of a drawn column/row to
    // that column/row (the B85 shared-margin alignment).
    const rect = { left: 0, top: 0, width, height };
    for (let c = 0; c < 240; c++) {
      for (let k = 0; k < scale; k++) {
        const px = drawX + c * scale + k;
        assert.equal(rop1DisplayPoint({ clientX: px, clientY: drawY }, geometry, rect, 1).x, c,
          `${width}x${height} touch col ${c} px ${px}`);
      }
    }
    for (let r = 0; r < 400; r++) {
      for (let k = 0; k < scale; k++) {
        const py = drawY + r * scale + k;
        assert.equal(rop1DisplayPoint({ clientX: drawX, clientY: py }, geometry, rect, 1).y, r,
          `${width}x${height} touch row ${r} py ${py}`);
      }
    }
  }
}

test('S22-01 odd-spare integer scale draws uniform columns and touch matches the drawn pixel', () => {
  checkIntegerScale(ODD_SPARE);
});

test('S22-01 even-spare integer scale is unchanged', () => {
  checkIntegerScale(EVEN_SPARE);
  assert.equal(rop1DisplayGeometry(1280, 800).marginX, 400);
  assert.equal(rop1DisplayGeometry(1280, 800).drawX, 400);
  assert.equal(rop1DisplayGeometry(720, 1258).marginY, 29);
  assert.equal(rop1DisplayGeometry(720, 1258).drawY, 29);
});
});

// --- tests/rop1-dryer-minigame-fixed.test.js ---
await __suiteDescribe("rop1-dryer-minigame-fixed", async () => {
/**
 * Pack 1 Hair Dryer (Steam / ID 1) Minigame Fix Verification.
 *
 * Verifies:
 * 1. STEAM_TOOL_CHILD = 0 and STEAM_MIRROR_CHILD = 1 from i/_IMG_M_1_06.
 * 2. buildSteamDrawList includes dl.tool.child === 0 and proper origins.
 * 3. Native constants: hold gate (>400ms), check indices [0, 1, 2, 5],
 *    release thresholds [0, 500, 1000, 1500, 4000], decay delays (10000ms / 3000ms).
 * 4. Tool sprite loading and rendering in loadSteamArt and paintSteam.
 * 5. State-only hold gate and four-region success popup on MiniGameSession.
 *
 * The real canvas proof (mounted ID1 + real touch holds + tool-pixel sample)
 * lives in the headless case `rop1-dryer-minigame-touch` (plus its desktop
 * twin `rop1-dryer-minigame-touch-desktop`) in tests/headless/cases.mjs:
 * static tests never launch a browser or sample pixels (paint-coverage rule,
 * the 2.78x lesson).
 */


const ROOT = resolve(dirname(fileURLToPath(__TESTS_URL)), '..');

const sprites = loadSprites(JSON.parse(readFileSync(join(ROOT, 'public', 'assets', 'sprites.json'), 'utf8')));
const steamEntries = [0, 1, 2, 3, 4, 5].map((i) => sprites.get(`s/_SPR_M_1_0${i}`));
const toolEntry = sprites.get('s/_SPR_M_1_06');

describe('pack 1 dryer minigame: contracts and native constants', () => {
  it('tool child index is 0, mirror child index is 1 (i/_IMG_M_1_06)', () => {
    assert.equal(STEAM_TOOL_CHILD, 0);
    assert.equal(STEAM_MIRROR_CHILD, 1);
    assert.equal(STEAM_MIRROR_RECORD, 'i/_IMG_M_1_06');
    assert.equal(STEAM_TOOL_RECORD, 's/_SPR_M_1_06');
    assert.deepEqual([...STEAM_TOOL_FRAMES], [1, 5]);
  });

  it('buildSteamDrawList includes child: STEAM_TOOL_CHILD on tool', () => {
    const dl = buildSteamDrawList({
      heat: [0, 0, 0, 0, 0, 0],
      selected: 0,
      holding: false,
      visual: createSteamVisual(),
      steamEntries,
      toolEntry,
    });
    assert.equal(dl.tool.child, 0);
    assert.equal(dl.tool.asset, 's/_SPR_M_1_06');
    assert.equal(dl.mirror.child, 1);
    assert.equal(dl.mirror.asset, 'i/_IMG_M_1_06');
  });

  it('native dry constants match disassembly', () => {
    assert.equal(DRY_HOLD_GATE_MS, 400);
    assert.deepEqual([...DRY_CHECK_IDX], [0, 1, 2, 5]);
    assert.deepEqual([...DRY_RELEASE_TIME], [0, 500, 1000, 1500, 4000]);
    assert.equal(DRY_HEAT_CAP, 4000);
    assert.equal(DRY_DELAY_HOT_MS, 10000);
    assert.equal(DRY_DELAY_WARM_MS, 3000);
    assert.equal(DRY_REGION_COUNT, 6);
  });

  it('stages map heat to native thresholds: <500 -> -1, 500..999 -> 0, 1000..1499 -> 1, >=1500 -> 2', () => {
    assert.equal(dryStage(0), -1);
    assert.equal(dryStage(499), -1);
    assert.equal(dryStage(500), 0);
    assert.equal(dryStage(999), 0);
    assert.equal(dryStage(1000), 1);
    assert.equal(dryStage(1499), 1);
    assert.equal(dryStage(1500), 2);
    assert.equal(dryStage(4000), 2);
  });

  it('six 60x48 cells match native touch coordinates inside 120x146 picture at (60, 127)', () => {
    assert.equal(STEAM_BASE_X, 60);
    assert.equal(STEAM_BASE_Y, 127);
    assert.equal(STEAM_BASE_W, 120);
    assert.equal(STEAM_BASE_H, 146);
    assert.equal(STEAM_CELL_W, 60);
    assert.equal(STEAM_CELL_H, 48);

    for (let i = 0; i < 6; i += 1) {
      const rect = steamCellRect(i);
      const col = i % 2;
      const row = (i / 2) | 0;
      assert.deepEqual(rect, {
        x: 60 + col * 60,
        y: 127 + row * 48,
        w: 60,
        h: 48,
      });
      // Center of cell maps to region i
      assert.equal(steamHitFromPoint(rect.x + 30, rect.y + 24), i);
    }
  });

  it('session hold gate: elapsed <= 400ms accumulates no heat; > 400ms accumulates up to 4000ms', () => {
    const s = new MiniGameSession({ id: 1 });
    s.onConfirm(); // dismiss instructions
    assert.equal(s.popup, -1);

    s.onPress({ index: 0, atMs: 1000 });
    assert.equal(s.selected, 0);
    assert.ok(s.holding !== null);

    // At 1400ms (elapsed = 400ms <= gate): heat is still 0
    s.tick(1400);
    assert.equal(s.heat[0], 0);

    // At 1401ms (elapsed = 401ms > gate): heat is 401ms
    s.tick(1401);
    assert.equal(s.heat[0], 401);

    // At 5500ms (elapsed = 4500ms > cap 4000ms): heat clamped to 4000ms
    s.tick(5500);
    assert.equal(s.heat[0], 4000);
    s.didRender(); // host render updates stages[0] to 2 before key release
    assert.equal(s.stages[0], 2);

    // Release: records release time and sets decay delay (10000ms for stage 2)
    s.onRelease({ atMs: 5500 });
    assert.equal(s.holding, null);
    assert.equal(s.releasedAt[0], 5500);
    assert.equal(s.decayDelay[0], 10000);
  });

  it('four check regions [0, 1, 2, 5] at stage 2 trigger success popup', () => {
    const s = new MiniGameSession({ id: 1 });
    s.onConfirm();
    assert.equal(s.popup, -1);

    // Dry regions 0, 1, 2, 5 to stage 2 (heat 1500ms)
    let t = 1000;
    for (const r of [0, 1, 2, 5]) {
      s.onPress({ index: r, atMs: t });
      t += 1600;
      s.tick(t);
      if (r !== 5) {
        s.didRender(); // paint updates stages[r] to 2 before release
        s.onRelease({ atMs: t });
      } else {
        s.onRelease({ atMs: t });
        s.didRender(); // final paint only writes the stage bytes
        assert.equal(s.popup, -1);
        s.tick(t); // next Process opens POPUP_SUCCESS from those stages
      }
      assert.equal(s.stages[r], 2);
    }

    assert.equal(s.popup, 2); // POPUP_SUCCESS
  });
});
});

// --- tests/rop1-dryer-mixed-input.test.js ---
await __suiteDescribe("rop1-dryer-mixed-input", async () => {
const enter = { key: 'Enter', code: 'Enter', repeat: false };
function fixture(nativeDryerInput = true) {
  const session = new MiniGameSession({ id: 1 });
  session.dispatch({ type: 'confirm' });
  let time = 100050, serial = 0;
  const paints = [];
  const ctl = createMiniGameController(session, { nativeDryerInput, autoStart: false,
    now: () => time, scheduler: { requestFrame: () => ++serial, cancelFrame() {} },
    onPaint: (snapshot, options) => paints.push({ snapshot, options }) });
  return { session, ctl, paints,
    at(t) { time = t; },
    frame(t) { time = t; ctl.step(); },
  };
}

test('Approved ROP1-B43 (S13-V01): native dryer key-held cell0 -> pointer cell5 releases old cell and heats cell5 independently', () => {
  const h = fixture(); h.at(100125); h.ctl.routeKeyEvent(enter);
  h.frame(100625);
  assert.deepEqual(h.session.heat, [500, 0, 0, 0, 0, 0]);
  assert.deepEqual(h.session.holding, { index: 0, startMs: 75 });
  const painted = h.paints.length;
  h.at(100650); h.ctl.press(5);
  assert.equal(h.session.selected, 5);
  // Approved ROP1-B43 (S13-V01): pointer press on new cell releases cell 0 and starts cell 5 at current time (600)
  assert.deepEqual(h.session.holding, { index: 5, startMs: 600 });
  assert.deepEqual(h.session.heat, [500, 0, 0, 0, 0, 0]);
  assert.equal(h.session.releasedAt[0], 600);
  assert.equal(h.session.decayDelay[0], 3000);
  assert.equal(h.paints.length, painted, 'input callback does not paint or service heat');
  h.frame(100700);
  // Approved ROP1-B43 (S13-V01): elapsed on cell 5 is 50ms (< 400ms hold gate), so heat remains 0
  assert.deepEqual(h.session.heat, [500, 0, 0, 0, 0, 0]);
  assert.deepEqual(h.session.stages, [0, -1, -1, -1, -1, -1]);
  h.at(100725); h.ctl.release();
  assert.equal(h.session.holding, null);
  assert.equal(h.session.releasedAt[5], 675);
  assert.equal(h.session.decayDelay[5], 3000);
  assert.equal(h.session.releasedAt[0], 600);
  h.frame(100775);
  h.at(100800); h.ctl.routeKeyUp(enter);
  // Approved ROP1-B42 (S13-R5-03): later OK release without active hold does not re-stamp
  assert.equal(h.session.releasedAt[5], 675, 'later OK release without active hold does not re-stamp');
  assert.deepEqual(h.session.heat, [500, 0, 0, 0, 0, 0]);
});

test('Approved ROP1-B42 (S13-R5-03): OK release without active hold does not stamp releasedAt or decayDelay', () => {
  // Native MiniGame_KeyReleased 0x53f20 unconditionally stamped the selected cell.
  // Approved ROP1-B42 only stamps releasedAt and decayDelay if holding was active.
  const h = fixture();
  h.at(100100);
  h.ctl.routeKeyUp(enter);
  assert.equal(h.session.releasedAt[0], null);
  assert.equal(h.session.decayDelay[0], 0);
});

test('native dryer repeated pointer press on the same cell neither resets nor backdates its hold', () => {
  const h = fixture(); h.at(100125); h.ctl.press(2);
  h.frame(100625);
  h.at(100650); h.ctl.press(2);
  assert.deepEqual(h.session.holding, { index: 2, startMs: 75 });
  h.frame(100700);
  assert.equal(h.session.heat[2], 575);
});

test('native dryer pointer hold -> OK key retains the pointer start time and release selection', () => {
  const h = fixture(); h.at(100125); h.ctl.press(4);
  h.frame(100625);
  h.at(100650); h.ctl.routeKeyEvent(enter);
  assert.deepEqual(h.session.holding, { index: 4, startMs: 75 });
  h.frame(100700);
  assert.equal(h.session.heat[4], 575);
  h.at(100725); h.ctl.routeKeyUp(enter);
  assert.equal(h.session.holding, null);
  assert.equal(h.session.releasedAt[4], 675);
  h.at(100750); h.ctl.release();
  assert.equal(h.session.releasedAt[4], 675, 'trailing pointer release has no remaining captured hold');
});

for (const index of [-1, 6, 1.5, NaN]) test(`native dryer invalid held selection ${index} leaves the owner unchanged`, () => {
  const h = fixture(); h.at(100125); h.ctl.press(1);
  const held = h.session.snapshot();
  h.at(100650);
  assert.throws(() => h.ctl.press(index));
  assert.deepEqual(h.session.snapshot(), held);
});

test('native dryer completed timeout cannot admit a held-selection press', () => {
  const h = fixture(); h.at(100125); h.ctl.press(1);
  h.session.dispatch({ type: 'timeout' });
  const stopped = h.session.snapshot();
  assert.throws(() => h.ctl.press(5), /session complete/);
  assert.deepEqual(h.session.snapshot(), stopped);
});

test('legacy dryer controller still ignores a second press while holding', () => {
  const h = fixture(false); h.frame(100050);
  h.ctl.press(0); h.frame(100250);
  const held = h.session.snapshot();
  h.ctl.press(5);
  assert.deepEqual(h.session.snapshot(), held);
});

test('legacy direct press without native preserveHold retains its existing reheat semantics', () => {
  const h = fixture();
  h.session.dispatch({ type: 'press', index: 0, atMs: 75 });
  h.session.tick(575);
  h.session.dispatch({ type: 'press', index: 5, atMs: 600 });
  assert.deepEqual(h.session.holding, { index: 5, startMs: 600 });
  h.session.tick(650);
  assert.deepEqual(h.session.heat, [500, 0, 0, 0, 0, 0]);
});
});

// --- tests/rop1-dryer-success-key-reset.test.js ---
await __suiteDescribe("rop1-dryer-success-key-reset", async () => {
const key = name => ({ key: name, code: name === '*' ? 'NumpadMultiply' : name });

function solvedDryer() {
  const session = new MiniGameSession({ id: 1 });
  let time = 100000;
  const paints = [], effects = [], exits = [];
  const controller = createMiniGameController(session, {
    nativeDryerInput: true, autoStart: false, now: () => time,
    scheduler: { requestFrame: () => 1, cancelFrame() {} },
    onPaint: snapshot => paints.push(snapshot),
    onEffects: events => effects.push(...events), onExit: result => exits.push(result),
  });
  const frame = () => { time += 55; controller.step(); };
  controller.routeKeyEvent(key('Enter')); frame(); controller.routeKeyUp(key('Enter'));
  for (const index of [0, 1, 2, 5]) {
    controller.press(index);
    for (let i = 0; i < 29; i++) frame();
    if (session.popup !== 2) controller.release({ keyRelease: true });
  }
  assert.equal(session.popup, 2);
  assert.deepEqual([0, 1, 2, 5].map(i => session.stages[i]), [2, 2, 2, 2]);
  assert.equal(controller._pendingNativeKey, null);
  return { session, controller, frame, paints, effects, exits };
}

// MiniGame_Render 0x54dbc/0x54ddc runs KeyProc before Process. The winning
// stages test (MiniGame_Process 0x53ce8..0x53d38) precedes the popup guard;
// 0x53ea4..0x53eb8 clears _iKeyCode on EVERY winning result frame.
for (const ignored of ['ArrowUp', 'ArrowRight', '*']) {
  test(`S13-02: solved Dry clears ${ignored} each Render, admitting OK before key-up`, () => {
    const h = solvedDryer();
    const effects = h.effects.length;
    for (let i = 0; i < 3; i++) {
      h.controller.routeKeyEvent(key(ignored));
      assert.equal(h.controller._pendingNativeKey.key, ignored);
      h.frame();
      assert.equal(h.controller._pendingNativeKey, null);
      assert.equal(h.session.popup, 2);
      assert.equal(h.controller.finished, false);
    }
    // SetPop 0x53880..0x53884 returns for an unchanged popup: no repeated cue.
    assert.equal(h.effects.length, effects);
    const paints = h.paints.length;
    h.controller.routeKeyEvent(key('Enter'));
    h.frame();
    assert.equal(h.controller.finished, true);
    assert.equal(h.paints.length, paints, 'KeyProc ACK exits before Process/paint');
    assert.equal(h.exits.length, 1);
    assert.equal(h.exits[0].successFlag, 105);
    h.controller.destroy();
  });
}
});

// --- tests/rop1-flashlight-lcd-clip.test.js ---
await __suiteDescribe("rop1-flashlight-lcd-clip", async () => {
function host() {
  const width = 240, height = 400;
  const pixels = new Uint8ClampedArray(width * height * 4);
  const calls = [];
  const pixel = (x, y) => [...pixels.slice((y * width + x) * 4, (y * width + x) * 4 + 3)];
  const set = (x, y) => pixels.set([88, 92, 88, 255], (y * width + x) * 4);
  const ctx = {
    canvas: { width, height }, save() {}, restore() {}, beginPath() {}, rect() {}, clip() {},
    fillRect(x, y, w, h) {
      for (let row = Math.max(0, y); row < Math.min(height, y + h); row++)
        for (let col = Math.max(0, x); col < Math.min(width, x + w); col++)
          pixels.set([0, 0, 0, 255], (row * width + col) * 4);
    },
    drawImage() { for (let y = 97; y < 303; y++) for (let x = 17; x < 223; x++) set(x, y); },
    getImageData(x, y, w, h) {
      const data = new Uint8ClampedArray(w * h * 4);
      for (let row = 0; row < h; row++) data.set(pixels.subarray(
        ((y + row) * width + x) * 4, ((y + row) * width + x + w) * 4), row * w * 4);
      return { width: w, height: h, data };
    },
    putImageData(image, x, y) {
      for (let row = 0; row < image.height; row++) pixels.set(
        image.data.subarray(row * image.width * 4, (row + 1) * image.width * 4),
        ((y + row) * width + x) * 4);
    },
  };
  const renderer = Object.assign(Object.create(Renderer.prototype), { ctx, canvas: ctx.canvas,
    drawSpriteParts() { calls.push('sprite'); set(15, 99); set(16, 100); },
    paintCursor() { calls.push('cursor'); },
    paintMask(...args) { calls.push(args); Renderer.prototype.paintMask.apply(this, args); },
  });
  return { renderer, calls, pixel };
}

function paint(h, options = {}, shake = null) {
  const geometry = viewportGeometry(206, 206, 0, 0);
  if (shake) { geometry.originX += shake.dx; geometry.originY += shake.dy; }
  h.renderer.paintMap(geometry, {}, [[]], [{ x: 40, y: 80, parts: [], nativeLcdClip: true }], [], {
    nativeCursorBoundary: true, flashlight: { x: 120, y: 100, radius: 60 },
    ...(shake ? { nativeShake: shake } : {}), ...options,
  });
}

// drawMap 0x4fb2c..0x4fb34 enables the flashlight, and 0x4fc68..0x4fc90
// calls DM_MaskShape(cursor + unshaken show-camera, radius60) BEFORE
// Cursor_drawCursor 0x4fb38. DM_MaskShape 0x3473c..0x347c0 blacks the
// outside rectangles using the LCD width/height, including sprite overhang.
test('S04-17: pack1 flashlight masks sprite pixels outside the centered room', () => {
  const h = host();
  paint(h);
  assert.deepEqual(h.pixel(15, 99), [0, 0, 0]);
  assert.deepEqual(h.pixel(16, 100), [0, 0, 0]);
  assert.deepEqual(h.pixel(137, 197), [88, 92, 88], 'the flashlight center stays lit');
  assert.deepEqual(h.calls, ['sprite', [137, 197, 60, { x: 0, y: 0, w: 240, h: 400 }, true], 'cursor']);
});

test('S04-17: flashlight retains its unshaken center and native pulse radii', () => {
  // drawMap radius immediates: 0x4fc88=60, 0x50310=59,
  // 0x50354=58, 0x4fc5c=59 for MainFrame residues 0/1/2/3.
  for (const [frame, radius] of [60, 59, 58, 59].entries()) {
    assert.equal(flashlightRadiusFor(frame), radius);
    const h = host();
    paint(h, { flashlight: { x: 120, y: 100, radius: flashlightRadiusFor(frame) } }, { dx: -3, dy: 2 });
    assert.deepEqual(h.calls[1], [137, 197, radius, { x: 0, y: 0, w: 240, h: 400 }, true]);
  }
});

test('S04-17: other map painters keep their existing show-rectangle flashlight clip', () => {
  const h = host();
  paint(h, { nativeCursorBoundary: false });
  assert.deepEqual(h.pixel(15, 99), [88, 92, 88]);
  assert.deepEqual(h.pixel(16, 100), [88, 92, 88]);
  assert.deepEqual(h.calls[1], [137, 197, 60, { x: 17, y: 97, w: 206, h: 206 }, false]);
});

test('S04-17: disabled flashlight and covered-map early return do not apply a mask', () => {
  const h = host();
  paint(h, { flashlight: null });
  assert.deepEqual(h.calls, ['sprite', 'cursor']);
  assert.deepEqual(h.pixel(15, 99), [88, 92, 88]);
  const covered = host();
  paint(covered, { covered: true });
  assert.deepEqual(covered.calls, []);
});
});

// --- tests/rop1-focus-resume-phase.test.js ---
await __suiteDescribe("rop1-focus-resume-phase", async () => {
// nativeCursorInput is the host's transient cursor-contact owner and is never serialized in a checkpoint
// (vm.js refreshNativeCursorContact); a restored session legitimately starts without it.
const checkpointSnapshot = session => { const { nativeCursorInput, ...rest } = session.snapshot(); return rest; };

// Original EventMgr_tickMovie @0x37e74 tests Map_isEffOn before calling
// procCamera and returns 1 unconditionally after that call (@0x37e84).
// Hold/cancel may finish visually now, but subsequent bytecode runs next tick.
const FOCUS = { hold: '030164003c00', smooth: '030064003c00', cancel: '04' };
function fixture(kind, { pack = 1, tail = '25ff00' } = {}) {
  const map = { id: 900, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: FOCUS[kind] + tail }] },
    strings: { entries: [{ id: 0, text: 'next' }] } };
  const context = { mapsJson: { maps: [map] }, spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 275, h: 206 } } };
  const session = new GameSession(context);
  // A non-Pack1 generic-VM context is a scope control, not a claim about the
  // separate RoP2/3 VMs' opcode geometry or original timing.
  if (pack !== 1) session.gamePack = { ...session.gamePack, id: pack };
  session.loadMap(900);
  return { session, context };
}
function finishVisual(session) {
  let ticks = 0;
  while (session.wait === 'focus') {
    assert.ok(ticks++ < 100, 'Focus must finish');
    session.tick();
  }
  return ticks;
}

test('Pack1 direct focus keeps 2+10 visual ticks, then a separate owner-resume tick', () => {
  const { session: s } = fixture('hold');
  assert.deepEqual([s.wait, s.game.focus.phase, s.game.focus.counter], ['focus', 'direct', 2]);
  s.tick(); assert.deepEqual([s.game.focus.phase, s.game.focus.counter], ['direct', 1]);
  s.tick(); assert.deepEqual([s.game.focus.phase, s.game.focus.counter], ['hold', 10]);
  for (let counter = 9; counter >= 1; counter--) {
    s.tick(); assert.deepEqual([s.wait, s.game.focus.phase, s.game.focus.counter], ['focus', 'hold', counter]);
  }
  s.tick();
  assert.equal(s.wait, 'yield');
  assert.equal(s.dialogue, null);
  assert.equal(s.cameraEffOn, false);
  assert.deepEqual([s.game.focus.phase, s.game.focus.counter], ['spot', 0]);
  assert.equal(s.funcQueue[0].pc, 1, 'Textbox opcode has not run');
  s.tick(); assert.equal(s.wait, 'dialogue'); assert.equal(s.dialogue.rawText, 'next');
});

test('Pack1 smooth focus also separates visible spot completion from bytecode resume', () => {
  const { session: s } = fixture('smooth');
  const movementTicks = Math.max(Math.ceil(Math.abs(s.cameraTarget.x - s.camera.x) / 5),
    Math.ceil(Math.abs(s.cameraTarget.y - s.camera.y) / 5));
  assert.equal(finishVisual(s), movementTicks + 11, 'Movement, arrival, then10hold ticks');
  assert.equal(s.wait, 'yield'); assert.equal(s.game.focus.phase, 'spot'); assert.equal(s.dialogue, null);
  s.tick(); assert.equal(s.wait, 'dialogue');
});

test('Pack1 cancel paints all 5 expansion counters then one clear frame before dialogue', () => {
  const { session: s } = fixture('cancel');
  const counters = [];
  while (s.wait === 'focus') { counters.push(s.game.focus.counter); s.tick(); }
  assert.deepEqual(counters, [5, 4, 3, 2, 1]);
  assert.equal(s.wait, 'yield'); assert.equal(s.game.focus, null); assert.equal(s.cameraEffOn, false);
  assert.equal(s.dialogue, null); assert.equal(s.funcQueue[0].pc, 1);
  s.tick(); assert.equal(s.wait, 'dialogue');
});

for (const kind of ['hold', 'cancel']) {
  test(`Pack1 ${kind} completion repaint/snapshot cannot consume the owner wait`, () => {
    const { session: s } = fixture(kind); finishVisual(s);
    const before = s.serialize();
    for (let i = 0; i < 3; i++) {
      const copy = s.snapshot(); if (copy.focus) copy.focus.phase = 'corrupted-copy';
      s.didRender();
    }
    assert.deepEqual(s.serialize(), before); assert.equal(s.wait, 'yield');
    assert.equal(s.dialogue, null);
    s.tick(); assert.equal(s.wait, 'dialogue');
  });

  test(`Pack1 ${kind} completed frame serializes and restores an independent one-tick continuation`, () => {
    const { session: s, context } = fixture(kind); finishVisual(s);
    const saved = JSON.parse(JSON.stringify(s.serialize()));
    const copy = GameSession.deserialize(saved, context);
    assert.deepEqual(JSON.parse(JSON.stringify(copy.serialize())), saved); assert.equal(copy.wait, 'yield');
    assert.equal(copy.snapshot().focus?.phase ?? null, kind === 'hold' ? 'spot' : null);
    copy.tick(); assert.equal(copy.wait, 'dialogue');
    assert.equal(s.wait, 'yield', 'Restored copy does not advance original');
    assert.equal(saved.wait, 'yield', 'Restoring does not alter serialized input');
    s.tick(); assert.deepEqual(checkpointSnapshot(copy), checkpointSnapshot(s));
  });

  test(`Pack1 skip from ${kind} completed frame resumes without replaying focus effects`, () => {
    const { session: s } = fixture(kind); finishVisual(s); s.drainEffects();
    const cursor = { ...s.game.cursor };
    s.setSkipEvent(true); s.tick();
    assert.equal(s.wait, null); assert.equal(s.dialogue, null);
    assert.equal(s.skipping, false, 'Event end clears skip');
    assert.deepEqual(s.game.cursor, cursor);
    assert.ok(!s.drainEffects().some(e => ['focusSpot', 'focusCancel', 'focusHold'].includes(e.type)));
  });

  test(`Pack1 skip during active ${kind} does not add the ordinary completion wait`, () => {
    const { session: s } = fixture(kind); s.setSkipEvent(true); s.tick();
    assert.equal(s.wait, null); assert.equal(s.skipping, false);
    assert.equal(s.game.focus?.phase ?? null, kind === 'hold' ? 'spot' : null);
  });

  test(`Pack1 ${kind} at function EOF retains event ownership until the next tick`, () => {
    const { session: s } = fixture(kind, { tail: '' }); finishVisual(s);
    assert.equal(s.wait, 'yield'); assert.equal(s.snapshot().status, 'waiting');
    s.tick(); assert.equal(s.wait, null); assert.equal(s.snapshot().status, 'done');
  });

  for (const pack of [2, 3, 4]) test(`Pack${pack} generic focus ${kind} retains its previous immediate continuation`, () => {
    const { session: s } = fixture(kind, { pack });
    assert.equal(finishVisual(s), kind === 'hold' ? 12 : 5);
    assert.equal(s.wait, 'dialogue');
  });
}

// F04: native Map_setFocusCancel @0x4e64c skip arm (0x4e674-0x4e680) clears
// only camera+0x4d and returns without Cursor_moveCenter @0x30cfc. A skipped
// opcode-4 cancel must clear focus and leave the cursor where it is;
// centering stays only on the focus-start/arrival paths.
function dialogueThenFixture(hex, { pack = 1 } = {}) {
  const map = { id: 900, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '2201' + hex }] },
    strings: { entries: [{ id: 1, text: 'a' }] } };
  const context = { mapsJson: { maps: [map] }, spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 275, h: 206 } } };
  const session = new GameSession(context);
  if (pack !== 1) session.gamePack = { ...session.gamePack, id: pack };
  session.loadMap(900);
  return session;
}

// (10,10) sits outside the camera-relative deadzone (x 57..217 at camera
// x=17 on the 275x206 fixture map), so any moveCenter() call observably
// moves it to (137,103). Approved ROP1-B15 (S05-02): pack 1 omits DPY 52.
const OUTSIDE_DEADZONE = { x: 10, y: 10 };

test('Pack1 skipped opcode 4 clears focus without recentering the cursor (execute path)', () => {
  const s = dialogueThenFixture('04');
  assert.equal(s.wait, 'dialogue');
  s.game.cursor = { ...OUTSIDE_DEADZONE };
  s.setSkipEvent(true);
  s.tick();
  assert.equal(s.game.focus, null);
  assert.deepEqual(s.game.cursor, OUTSIDE_DEADZONE);
});

test('Pack1 skip during an active cancel clears focus without recentering the cursor (drain path)', () => {
  const { session: s } = fixture('cancel', { tail: '' });
  assert.equal(s.wait, 'focus');
  s.game.cursor = { ...OUTSIDE_DEADZONE };
  s.setSkipEvent(true);
  s.tick();
  assert.equal(s.game.focus, null);
  assert.deepEqual(s.game.cursor, OUTSIDE_DEADZONE);
});

test('Pack1 skipped focus start still recenters an off-view cursor (arrival path)', () => {
  const s = dialogueThenFixture('030164003c00');
  assert.equal(s.wait, 'dialogue');
  // Outside both the pre-tick deadzone (x 57..217) and the post-move one
  // (x 0..200 at camera x=0), so the arrival recenter must fire.
  s.game.cursor = { x: 220, y: 10 };
  s.setSkipEvent(true);
  s.tick();
  assert.equal(s.game.focus?.phase, 'spot');
  // Approved ROP1-B15 (S05-02): camera 0 + show/2, without DPY 52.
  assert.deepEqual(s.game.cursor, { x: 120, y: 103 });
});

for (const pack of [2, 3, 4]) test(`Pack${pack} skipped cancel keeps its previous recenter (non-Pack1 unchanged)`, () => {
  const { session: s } = fixture('cancel', { pack, tail: '' });
  assert.equal(s.wait, 'focus');
  s.game.cursor = { ...OUTSIDE_DEADZONE };
  s.setSkipEvent(true);
  s.tick();
  assert.equal(s.game.focus, null);
  assert.notDeepEqual(s.game.cursor, OUTSIDE_DEADZONE);
});
});

// --- tests/rop1-focus-spot-corpse-fixed.test.js ---
await __suiteDescribe("rop1-focus-spot-corpse-fixed", async () => {
/**
 * Pack 1 regression: Focus spotlight centering on the corpse silhouette
 * in 4층 침대방5 ("지애의 죽음" scene).
 *
 * Native Map_setFocusObject @0x4f3cc resolves (kind, index) against shared-namespace
 * object tables (kinds 1..6: top, bottom, default/doors, evtObj/sprites, aniObj, evtZone).
 * The camera smooth-scrolls to targetScroll(focus.x, focus.y) and on arrival draws
 * the radius-60 circular mask (DM_MaskShape @0x346d4) around the camera-transformed point.
 *
 * Proves:
 * 1. 침대방5 (Map 12) Sprite 1 (corpse silhouette, resourceId 30, world 78, 68) resolves
 *    to focus point (78, 68).
 * 2. Clear-disc centroid on screen (110, 165) matches sprite anchor (110, 165) and
 *    horizontal sprite centroid (110) within 1 px (exact 0 px delta).
 * 3. Silhouette bounding box [67..153, 135..165] is fully enclosed in the clear disc.
 * 4. Camera clamped at map edges on scrolling maps (Map 0 Door 0 and Sprite 0).
 * 5. Opcode 31 position overrides take precedence.
 * 6. Skip-mode finishFocusInstant jumps immediately to terminal spot phase.
 * 7. Out-of-range kinds (<1 or >6) fall back to (0, 0) per native bic r0,r0,r0 asr#31.
 */

const root = new URL('..', __TESTS_URL);
const mapsJson = JSON.parse(fs.readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(new URL('public/assets/manifest.json', root), 'utf8'));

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

function ticksWhile(session, kind, limit = 500) {
  let n = 0;
  while (session.snapshot().wait === kind) {
    if (n++ > limit) throw new Error(`${kind} stall`);
    session.tick();
  }
  return n;
}

/** Compute centroid and bounds of the clear disc within the 240x400 screen. */
function clearDiscStats(cx, cy, radius, viewport = VIEWPORT) {
  let count = 0;
  let sumX = 0;
  let sumY = 0;
  let minX = 999;
  let maxX = -1;
  let minY = 999;
  let maxY = -1;
  const rSq = radius * radius;

  for (let y = viewport.y; y < viewport.y + viewport.h; y++) {
    for (let x = viewport.x; x < viewport.x + viewport.w; x++) {
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy < rSq) {
        count++;
        sumX += x;
        sumY += y;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  return {
    count,
    cx: count > 0 ? sumX / count : 0,
    cy: count > 0 ? sumY / count : 0,
    minX, maxX, minY, maxY,
  };
}

// Pin moved 2026-09-20: move-back-means native Map_setFocusObject 0x4f3cc
// (calls setSmoothCamera 0x4eab0, camera state 1; no iris, no spotlight) vs
// Map_setFoucsDirectMove 0x4f08c (camera state 10, iris closing). Opcode 0 is
// purely smooth camera movement toward the resolved object. The corpse discovery
// spotlight in 침대방5 is Opcode 3 direct mode in chunks 26/27 (03 01 7e 00 89 00).
test('Map 12 (침대방5): the real 0(85,66) resolves to (0,0) as smooth camera move without iris; chunk 26 3(1,126,137) is the corpse spotlight', () => {
  const map12 = mapsJson.maps.find((m) => m.id === 12);
  assert.ok(map12, 'Map 12 exists');
  assert.equal(map12.functions.chunks[19].hex.slice(0, 6), '005542', 'chunk 19 starts with 0(85,66)');
  assert.equal(map12.functions.chunks[26].hex.slice(0, 12), '03017e008900', 'chunk 26 starts with 3(1,126,137)');

  // 1. Chunk 19: Opcode 0 is smooth camera move (Map_setFocusObject 0x4f3cc)
  const testMap0 = {
    ...map12,
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '005542' }] }, // the real bytes: 0(85,66)
  };
  const session0 = new GameSession({ mapsJson: { maps: [testMap0] }, spritesJson, imageDimensions });
  session0.loadMap(12);
  assert.equal(session0.snapshot().wait, 'camera');
  assert.equal(session0.snapshot().focus, null, 'opcode 0 creates no focus/iris state');
  const focusFx = session0.effects.find((e) => e.type === 'focus');
  assert.deepEqual([focusFx.kind, focusFx.index, focusFx.x, focusFx.y], [85, 66, 0, 0]);

  ticksWhile(session0, 'camera');
  const snap0 = session0.snapshot();
  assert.equal(snap0.status, 'done');
  assert.equal(snap0.focus, null);
  assert.deepEqual(snap0.camera, { x: 0, y: 0 });

  // 2. Chunk 26: Opcode 3 direct mode is the real corpse spotlight (Map_setFoucsDirectMove 0x4f08c)
  const testMap3 = {
    ...map12,
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '03017e008900' }] }, // chunk 26: 3(1, 126, 137)
  };
  const session3 = new GameSession({ mapsJson: { maps: [testMap3] }, spritesJson, imageDimensions });
  session3.game.cursor = { x: 80, y: 55 };
  session3.loadMap(12);
  assert.equal(session3.snapshot().wait, 'focus');
  const first3 = session3.snapshot();
  assert.equal(first3.focus.phase, 'direct');
  assert.equal(first3.focus.counter, 2);
  assert.deepEqual([first3.focus.x, first3.focus.y], [126, 137]);

  // Tick 1: direct counter 2 -> 1
  session3.tick();
  assert.equal(session3.snapshot().focus.phase, 'direct');
  assert.equal(session3.snapshot().focus.counter, 1);

  // Tick 2: direct counter 1 -> 0, transitions to hold phase (counter = 10)
  session3.tick();
  assert.equal(session3.snapshot().focus.phase, 'hold');
  assert.equal(session3.snapshot().focus.counter, 10);
  assert.equal(focusRadiusFor(session3.snapshot().focus), 60 + 20 * 10);

  // 10 hold ticks: closing iris (counter 10 down to 1, then terminal spot phase)
  for (let c = 10; c >= 1; c--) {
    assert.equal(session3.snapshot().focus.counter, c);
    assert.equal(focusRadiusFor(session3.snapshot().focus), 60 + 20 * c);
    session3.tick();
  }

  const snap3 = session3.snapshot();
  assert.equal(snap3.wait, 'yield'); // Visible spot precedes tickMovie's next owner resume.
  session3.tick();
  assert.equal(session3.snapshot().status, 'done');
  assert.equal(snap3.focus.phase, 'spot');
  assert.equal(snap3.focus.counter, 0);
  assert.equal(focusRadiusFor(snap3.focus), 60);

  // Map 12 is 176x206, letterboxed in the 240x296 view.
  const geom = viewportGeometry(176, 206, snap3.camera.x, snap3.camera.y);
  assert.equal(geom.originX, 32);
  assert.equal(geom.originY, 97);
  const centre = worldToScreen(snap3.focus.x, snap3.focus.y, geom);
  const disc = clearDiscStats(centre.x, centre.y, 60);
  assert.ok(disc.count > 0);
  assert.ok(Math.abs(disc.cx - centre.x) <= 0.5 && Math.abs(disc.cy - centre.y) <= 0.5);
});

test('Opcode 31 position override takes precedence in opcode 0 camera target resolution', () => {
  const map12 = mapsJson.maps.find((m) => m.id === 12);
  const testMap = {
    ...map12,
    conditions: {
      chunks: [{ id: 0, hex: '01' }],
    },
    functions: {
      chunks: [
        { id: 0, hex: '' },
        // opcode 31: kind 4, index 1, x=95 (0x005f), y=110 (0x006e)
        // opcode 0: kind 4, index 1
        { id: 1, hex: '1f04015f006e00' + '000401' },
      ],
    },
  };

  const session = new GameSession({
    mapsJson: { maps: [testMap] },
    spritesJson,
    imageDimensions,
  });

  session.loadMap(12);
  assert.equal(session.snapshot().wait, 'camera');
  const focusFx = session.effects.find((e) => e.type === 'focus');
  assert.deepEqual([focusFx.x, focusFx.y], [95, 110]);
});

test('Camera clamping and opcode 0 camera on scrolling map (Map 0 Door 0 and Sprite 0)', () => {
  const map0 = mapsJson.maps.find((m) => m.id === 0);
  assert.ok(map0, 'Map 0 exists');
  // Map 0 is 275x206 (scrolling map: maxScrollX = 35)

  // Pin moved 2026-09-20: move-back-means native Map_setFocusObject 0x4f3cc
  // table 0x4f3e0 maps kind 4 (case 3) to _cEvtObj (doors) and kind 5 (case 4)
  // to _cAniObj (sprites); the old pin used kind 3 for doors and kind 4 for sprites.
  // 1. Focus on Door 0: (69, 84), kind 4, index 0
  const testMapDoor = {
    ...map0,
    conditions: {
      chunks: [{ id: 0, hex: '01' }],
    },
    functions: {
      chunks: [
        { id: 0, hex: '' },
        { id: 1, hex: '000400' }, // opcode 0, kind 4, index 0
      ],
    },
  };

  const session1 = new GameSession({
    mapsJson: { maps: [testMapDoor] },
    spritesJson,
    imageDimensions,
  });

  session1.loadMap(0);
  assert.equal(session1.snapshot().wait, 'camera');
  ticksWhile(session1, 'camera');
  const snap1 = session1.snapshot();
  // Camera clamped at left edge: x=0, y=0
  assert.equal(snap1.camera.x, 0);
  assert.equal(snap1.camera.y, 0);

  // 2. Focus on Sprite 0: (176, 152), kind 5, index 0
  const testMapSprite = {
    ...map0,
    conditions: {
      chunks: [{ id: 0, hex: '01' }],
    },
    functions: {
      chunks: [
        { id: 0, hex: '' },
        { id: 1, hex: '000500' }, // opcode 0, kind 5, index 0
      ],
    },
  };

  const session2 = new GameSession({
    mapsJson: { maps: [testMapSprite] },
    spritesJson,
    imageDimensions,
  });

  session2.loadMap(0);
  assert.equal(session2.snapshot().wait, 'camera');
  ticksWhile(session2, 'camera');
  const snap2 = session2.snapshot();
  // Target x: 176 - 120 = 56, clamped to maxScrollX = 35
  assert.equal(snap2.camera.x, 35);
  assert.equal(snap2.camera.y, 0);
});

test('Skip-mode finishFocusInstant jumps directly to terminal spot phase for opcode 3; finishCameraInstant snaps camera', () => {
  const map0 = mapsJson.maps.find((m) => m.id === 0);
  const testMap = {
    ...map0,
    conditions: {
      chunks: [{ id: 0, hex: '01' }],
    },
    functions: {
      chunks: [
        { id: 0, hex: '' },
        { id: 1, hex: '03015f006e00' }, // opcode 3: direct 1, x=95, y=110
      ],
    },
  };

  const session = new GameSession({
    mapsJson: { maps: [testMap] },
    spritesJson,
    imageDimensions,
  });

  session.loadMap(0);
  assert.equal(session.snapshot().wait, 'focus');
  session.finishFocusInstant();
  const snap = session.snapshot();
  assert.equal(snap.focus.phase, 'spot');
  assert.equal(snap.focus.counter, 0);
  assert.equal(snap.focus.x, 95);
  assert.equal(snap.focus.y, 110);
});

test('ME-1: steady-spot snapshot carries the stored focus point, never the live cursor', () => {
  // Native drawMap 0x4fbac..0x4fbe0: the +0x4d-gated steady spotlight loads
  // the STORED camera words ([cam,#0x38] x, [cam,#0x3c] y) and jumps to
  // DM_MaskShape with radius 0x3c. Only writers are the one-shot focus
  // setters (Map_setFoucsDirectMove 0x4f0ac/0x4f0b0, Map_setFocusSmoothMove
  // 0x4f198/0x4f19c); procCamera never stores +0x38. The getCursorX/Y calls
  // at 0x4fc3c/0x4fc44 sit past the steady branch's terminal jump and feed
  // the +0x4e-gated flashlight painter instead.
  const map12 = mapsJson.maps.find((m) => m.id === 12);
  const testMap = {
    ...map12,
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '03017e008900' }] }, // 3(1,126,137)
  };
  const session = new GameSession({ mapsJson: { maps: [testMap] }, spritesJson, imageDimensions });
  session.loadMap(12);
  ticksWhile(session, 'focus');
  assert.equal(session.snapshot().focus.phase, 'spot');
  // Mid-paint re-snapshot with the cursor far from the stored point (the
  // nativeCursorPaint path): the published spot must not follow the cursor.
  session.game.cursor = { x: 20, y: 50 };
  const live = session.snapshot();
  assert.deepEqual([live.focus.x, live.focus.y], [126, 137]);
  assert.equal(Object.hasOwn(live.focus, 'spotX'), false, 'steady spot must not publish the live cursor x');
  assert.equal(Object.hasOwn(live.focus, 'spotY'), false, 'steady spot must not publish the live cursor y');
});

test('ME-1: renderer centers the steady spot on the stored point even when spot aliases leak', () => {
  // Simulates the mid-paint `{ ...live.focus }` payload carrying stale
  // cursor aliases: the mask must still center on stored (126,137), i.e.
  // screen (158,234) on map 12, never on the cursor (20,50) -> (52,147).
  const calls = [];
  const host = Object.create(Renderer.prototype);
  host.ctx = {
    save() {}, restore() {}, beginPath() {}, rect() {}, clip() {},
    drawImage() {},
  };
  host.paintMask = (x, y, radius, clip) => { calls.push({ x, y, radius, clip }); };
  const geometry = viewportGeometry(176, 206, 0, 0);
  host.paintMap(geometry, { width: 176, height: 206 }, [], [], [], {
    focusSpot: { x: 126, y: 137, phase: 'spot', counter: 0, spotX: 20, spotY: 50 },
  });
  assert.deepEqual(calls, [{ x: 158, y: 234, radius: 60, clip: { x: 32, y: 97, w: 176, h: 206 } }]);
});

test('Invalid kind outside 1..6 resolves to (0, 0)', () => {
  const map12 = mapsJson.maps.find((m) => m.id === 12);
  const testMap = {
    ...map12,
    conditions: {
      chunks: [{ id: 0, hex: '01' }],
    },
    functions: {
      chunks: [
        { id: 0, hex: '' },
        { id: 1, hex: '005542' }, // opcode 0, kind 85, index 66 (chunk 19 case)
      ],
    },
  };

  const session = new GameSession({
    mapsJson: { maps: [testMap] },
    spritesJson,
    imageDimensions,
  });

  session.loadMap(12);
  assert.equal(session.snapshot().wait, 'camera');
  const focusFx = session.effects.find((e) => e.type === 'focus');
  assert.deepEqual([focusFx.x, focusFx.y], [0, 0]);
  ticksWhile(session, 'camera');
  const snap = session.snapshot();
  assert.deepEqual(snap.camera, { x: 0, y: 0 });
});
});

// --- tests/rop1-fresh-loader-boundary.test.js ---
await __suiteDescribe("rop1-fresh-loader-boundary", async () => {
// Native title confirmation reserves loader6/NullKey. The following Process
// initializes the run and map105; its EventMgr Render services delay20 -> 19.
// These are actual VM contracts, not a native execution or pixel comparison.
const opening = { id: 105, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
  conditions: { chunks: [{ id: 0, hex: '01' }] },
  functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '3705010e14' }] },
  strings: { entries: [] } };
const loader = route => ({ kind: 6, reason: 'new-game', originMapId: null, targetMapId: 105, route });
function fixture(pack = 1) {
  const context = { mapsJson: { maps: [opening, { ...opening, id: 2 }] },
    spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 240, h: 206 } } };
  const s = new GameSession({ ...context, profile: createProfile(), gamePack: { id: pack } });
  return { s, context };
}
function reserve(s, route = 0) {
  const snapshot = s.startNewGame({ route, deferLoader: true });
  assert.equal(snapshot.mapId, null);
  assert.equal(snapshot.wait, 'loader');
  assert.deepEqual(s.pendingLoader, loader(route));
  assert.equal(s.delayTicks, 0);
  assert.equal(s.pendingRequest, null);
  assert.deepEqual(s.funcQueue, []);
  assert.deepEqual(s.drainEffects(), [], 'reservation cannot initialize a run or publish a map boundary');
}

for (const route of [0, 1]) test(`fresh loader route ${route} resets run banks only on the next Process, preserving profile and resetting useData (Approved ROP1-B129)`, () => {
  const { s } = fixture();
  setSwitchEvent(s.game, 9, 1); insertItem(s.game, 28);
  s.game.useData = [28, 3, 4]; s.game.clearCount = 1 - route;
  s.profile.endings = [1, 2, 4]; s.profile.options = [4, 1, 0, 2, 0];
  const priorGame = s.game, priorProfile = s.exportProfile();
  let entries = 0;
  const enterMap = s.enterMap.bind(s);
  s.enterMap = id => { entries += 1; return enterMap(id); };
  reserve(s, route);
  assert.equal(entries, 0);
  assert.equal(s.game, priorGame);
  assert.equal(getSwitchEvent(s.game, 9), 1);
  assert.equal(getSwitchEvent(s.game, 5), 0);
  assert.deepEqual(s.game.itemSlots, [28]);
  assert.equal(s.game.clearCount, 1 - route);
  assert.deepEqual(s.exportProfile(), priorProfile);
  s.tick();
  assert.equal(entries, 1);
  assert.notEqual(s.game, priorGame);
  assert.equal(s.mapId, 105);
  assert.equal(s.pendingLoader, null);
  assert.equal(s.game.clearCount, route);
  assert.equal(getSwitchEvent(s.game, 9), 0);
  assert.equal(getSwitchEvent(s.game, 5), 1);
  assert.deepEqual(s.game.itemSlots, []);
  // Approved ROP1-B129 (S11-02): the loader Process runs startNewGame, which
  // resets _useData to [-1,-1,-1] instead of retaining the pre-loader tuple.
  assert.deepEqual(s.game.useData, [-1, -1, -1]);
  assert.deepEqual(s.exportProfile(), priorProfile);
  assert.equal(s.wait, 'delay');
  assert.equal(s.delayTicks, 19, 'initial destination Render services the new delay exactly once');
  const effects = s.drainEffects();
  assert.deepEqual(effects[0], { type: 'frameBoundary', owner: 'loader', phase: 'initialized',
    ...loader(route), destinationRenderOwner: 'event', dialogueReadyAtRenderStart: false });
  assert.equal(effects.filter(e => e.type === 'newGame').length, 1);
  assert.equal(effects.filter(e => e.type === 'mapEnter').length, 1);
  s.tick();
  assert.equal(entries, 1);
  assert.equal(s.delayTicks, 18);
  assert.equal(s.drainEffects().some(e => e.type === 'frameBoundary' || e.type === 'newGame'), false);
});

test('pre-load input, incidental Render and non-Process helpers cannot consume loader6', () => {
  const { s } = fixture(); reserve(s);
  const held = s.serialize();
  s.cutDelay(); s.setSkipEvent(true); s.didRender(); s.tickNormal(); s.tickSkipping();
  assert.throws(() => s.advanceDialogue(), /not waiting/);
  assert.throws(() => s.loadMap(2), /busy/);
  assert.throws(() => s.exportCheckpoint(), /not idle/);
  assert.deepEqual(s.serialize(), held);
  assert.deepEqual(s.drainEffects(), []);
  s.tick();
  assert.equal(s.delayTicks, 19);
  assert.equal(s.skipping, false);
});

test('debug roundtrip preserves a null-map loader6 and initializes only the restored Process owner', () => {
  const { s, context } = fixture(); reserve(s, 1);
  const payload = s.serialize();
  const snapshot = s.snapshot(); snapshot.pendingLoader.route = 0;
  assert.equal(s.pendingLoader.route, 1);
  const restored = GameSession.deserialize(payload, context);
  assert.deepEqual(restored.serialize(), payload);
  assert.notEqual(restored.pendingLoader, payload.pendingLoader);
  restored.tick();
  assert.equal(restored.mapId, 105);
  assert.equal(restored.game.clearCount, 1);
  assert.equal(restored.delayTicks, 19);
  assert.equal(s.mapId, null);
  assert.deepEqual(s.pendingLoader, loader(1));
});

for (const [name, corrupt] of [
  ['missing reservation', p => { delete p.pendingLoader; }],
  ['wrong known target', p => { p.pendingLoader.targetMapId = 2; }],
  ['unknown target', p => { p.pendingLoader.targetMapId = 404; }],
  ['string target', p => { p.pendingLoader.targetMapId = '105'; }],
  ['non-null origin', p => { p.pendingLoader.originMapId = 2; }],
  ['non-null map', p => { p.mapId = 2; }],
  ['invalid route', p => { p.pendingLoader.route = 2; }],
  ['string route', p => { p.pendingLoader.route = '0'; }],
  ['missing route', p => { delete p.pendingLoader.route; }],
  ['extra union metadata', p => { p.pendingLoader.miniId = 0; }],
  ['wrong kind', p => { p.pendingLoader.kind = 7; }],
  ['wrong reason', p => { p.pendingLoader.reason = 'event-map'; }],
  ['old wait counter', p => { p.delayTicks = 1; }],
  ['old script queue', p => { p.funcQueue = [{ id: 1, pc: 0 }]; }],
]) test(`fresh-loader debug restore rejects ${name}`, () => {
  const { s, context } = fixture(); reserve(s);
  const payload = s.serialize(); corrupt(payload);
  assert.throws(() => GameSession.deserialize(payload, context));
});

test('invalid live fresh target fails before run reset or C0', () => {
  const { s } = fixture(); setSwitchEvent(s.game, 9, 1); reserve(s);
  const priorGame = s.game;
  s.pendingLoader.targetMapId = 2;
  assert.throws(() => s.serialize());
  assert.throws(() => s.tick());
  assert.equal(s.game, priorGame);
  assert.equal(getSwitchEvent(s.game, 9), 1);
  assert.equal(getSwitchEvent(s.game, 5), 0);
  assert.equal(s.mapId, null);
  assert.deepEqual(s.drainEffects(), []);
});

test('direct Pack1 bootstrap retains its immediate-map contract when deferLoader is omitted', () => {
  const { s } = fixture(); s.startNewGame({ route: 0 });
  assert.equal(s.mapId, 105);
  assert.equal(s.pendingLoader, null);
  assert.equal(s.delayTicks, 20);
  assert.equal(getSwitchEvent(s.game, 5), 1);
  assert.equal(s.drainEffects().some(e => e.type === 'frameBoundary'), false);
});

test('shared Pack2 startNewGame keeps immediate initialization even with deferLoader supplied', () => {
  // Pack 2's own RoP2GameSession owns its LoadFrame slot directly via vm-core;
  // Pack 1's GameSession keeps non-Pack-1 controls immediate without Pack-2 branching.
  const { s } = fixture(2); s.startNewGame({ route: 0, deferLoader: true });
  assert.equal(s.mapId, 105);
  assert.equal(s.wait, 'delay');
  assert.equal(s.delayTicks, 20);
  assert.equal(Object.hasOwn(s.snapshot(), 'pendingLoader'), false,
    'Pack 1 GameSession omits pendingLoader for non-Pack-1 controls');
  assert.equal(s.drainEffects().some(e => e.type === 'frameBoundary'), false);
});
});

// --- tests/rop1-frozen-route.test.js ---
await __suiteDescribe("rop1-frozen-route", async () => {
/** Pack-1 frozen routes: TWO cold-replayable endings (ANALYSIS ONLY, no browser).
 *
 * Ending 3 ('엔딩3 [남겨진 자]') was chosen first because it is ALREADY
 * CERTIFIABLE:
 * the browser chain pins the terminal (map 107, pending gameover kind 3,
 * exact ending text), so a mismatch means the replay is wrong, not the
 * ending. Its terminal func M107/F0 hangs off the entry chunk with an EMPTY
 * pred list (see tests/rop1-static-reach.test.js method: no ladder, no
 * producer-list satisfiability claims — writer-present is NOT
 * gate-satisfiable and this route never says it is). The advisory E6-first
 * ranking was NOT followed for exactly this reason: freezing a route for an
 * ending whose terminal state is already known and pinned makes the first
 * replay self-checking.
 *
 * Ending 2 ('엔딩2 [시작되는 악몽]') was frozen second for the same reason:
 * already certifiable (chain `fresh-chain-ending2-native` pins map 110 /
 * gameover kind 3 / exact text), EMPTY first-gate pred list (M110/F1 refs
 * from entry chunk 0 with zero dominating gate preds), same 1-enter shape.
 * Its replay profile is [4,0,0] (bit 2 only) where the chain pins [6,0,0]
 * (ending-1's bit from the longer chained path) — reported, not smoothed,
 * exactly like ending 3's [8,0,0]-vs-[10,0,0] gap.
 *
 * What these prove: a fresh GameSession, driven through the legal facade
 * only, reaches each pinned terminal (gameover id 3 at map 107/110,
 * profile bit set, every other bit preserved) with per-step bank oracles.
 * What they do NOT prove: reachability of any other ending (a fact about
 * one case is not a rule about all of them).
 *
 * Headless engine code only. No browser sweep, lane or chain. No src/ edits.
 */

const HERE = fileURLToPath(new URL('.', __TESTS_URL));
const DOC = JSON.parse(fs.readFileSync(path.join(HERE, 'fixtures', 'rop1-routes', 'ending-3.json'), 'utf8'));
const DOC2 = JSON.parse(fs.readFileSync(path.join(HERE, 'fixtures', 'rop1-routes', 'ending-2.json'), 'utf8'));
const MAPS = JSON.parse(fs.readFileSync(path.join(HERE, '..', 'public', 'assets', 'maps.json'), 'utf8'));

test('frozen doc shape: ending 3, single op54 site M107/F0@140, [opening, enter 107]', () => {
  assert.equal(DOC.ending, 3);
  assert.equal(DOC.status, 'VERIFIED-MODEL');
  assert.deepEqual([DOC.site.scene, DOC.site.funcChunk, DOC.site.byteOffset], [107, 0, 140]);
  // Independent static anchor (lib.mjs path, not the freeze path): exactly
  // one op54[3] site in the whole corpus, at the recorded address.
  const sites = loadWorld() && endingSites(loadWorld()).get(3);
  assert.equal(sites.length, 1, 'exactly one op54[3] terminal in the corpus');
  assert.deepEqual([sites[0].scene, sites[0].funcChunk, sites[0].byteOffset], [107, 0, 140]);
  // And the raw bytes agree (decoder path, third angle): op54 operand 3.
  const scene = MAPS.maps.find((m) => m.id === 107);
  const ins = decodeFunctionChunk(
    Buffer.from(scene.functions.chunks.find((c) => c.id === 0).hex, 'hex'), { mapId: 107, chunkId: 0 },
  ).find((i) => i.offset === 140);
  assert.equal(ins.opcode, 54, 'byte 140 really is op54');
  assert.equal(ins.operands[0], 3, 'op54 unlocks ending 3');
  assert.deepEqual(DOC.picks, [], 'no selects or minigames on this path');
  assert.equal(DOC.steps.length, 2, 'opening + one enter');
  assert.deepEqual(DOC.steps[1].action, { enter: 107 });
  assert.deepEqual(DOC.terminal, {
    kind: 'gameover', mapId: 107, funcChunk: 0, opOffset: 144, gameoverId: 3, profileEndings: [8, 0, 0],
  });
});

test('cold replay VERIFIES through the real gates from a fresh state', () => {
  const summary = replayRoute(3, { quiet: true });
  assert.equal(summary.status, 'VERIFIED-MODEL');
  assert.equal(summary.ending, 3);
  assert.equal(summary.finalMap, 107);
  assert.equal(summary.terminal, 'gameover id=3');
  assert.deepEqual(summary.profileBank, [8, 0, 0]);
  assert.equal(summary.inEngineTransitions, 0, 'no in-engine walk on this route');
  assert.equal(summary.facadeEnters, 1, 'the single loader enter is counted, not hidden');
});

test('replayed terminal matches the browser chain pins (map, gameover kind, exact text)', () => {
  // Chain pins (tests/rop1-chain-asserts.test.js): inspector mapId 107,
  // wait gameover, pending gameover id 3, exact text '엔딩3 [남겨진 자]'.
  const summary = replayRoute(3, { quiet: true });
  assert.equal(summary.finalMap, 107, 'terminal map == chain inspector map pin');
  assert.equal(summary.terminal, 'gameover id=3', 'pending gameover kind == chain pin');
  const strings = MAPS.maps.find((m) => m.id === 107).strings.entries;
  const sighting = strings.find((e) => e.text.includes('엔딩3 [남겨진 자]'));
  assert.ok(sighting, 'the exact chain-pinned ending text is served content of scene 107');
  // Profile honesty: bit 3 set, every other bit preserved from the empty
  // opening bank. The chain's '[10,0,0]' carries ending-1's bit from the
  // longer browser path; this route never visits ending 1, so bit 1 stays 0.
  assert.equal(getSwitchEnd({ endings: DOC.terminal.profileEndings }, 3), 1, 'ending-3 bit set');
  DOC.terminal.profileEndings.forEach((byte, i) => {
    const want = i === 0 ? 8 : 0;
    assert.equal(byte, want, `profile byte ${i}: bit 3 only, all others preserved`);
  });
});

test('forgery gate BITES (1): a fabricated door is refused, not silently ignored', () => {
  const inputs = loadInputs();
  const session = newSession(inputs);
  session.startNewGame();
  drain(session);
  assert.equal(session.mapId, 0, 'at the opening idle scene');
  assert.ok(!liveHotspotIds(session, inputs).has(99), 'door 99 is no hotspot of scene 0 (setup)');
  const before = bankView(session);
  assert.throws(
    () => applyRouteAction(session, { door: 99 }, inputs, 99, []),
    /not a live hotspot/,
    'the gate REFUSES the fabricated door',
  );
  assert.deepEqual(bankView(session), before, 'refused attempt leaves zero state change');
  // Without the gate this would be silent: the native inspect hit-tests
  // nothing and returns false with no state change — a replay that called
  // inspect directly would ACCEPT the step.
  assert.equal(session.inspect(99), false, 'raw inspect(99) silently no-ops (the facade the gate guards)');
});

test('forgery gate BITES (2): a tampered teleport step fails its bank oracle', () => {
  const tampered = JSON.parse(JSON.stringify(DOC));
  tampered.steps[1].action = { enter: 5 }; // hand-built [opening, {enter:5}] teleport
  assert.throws(
    () => replayRouteDoc(tampered, { quiet: true }),
    /bank drift/,
    'the teleported step cannot reproduce scene-107 banks',
  );
});

test('forgery gate BITES (3): an attacker with honest banks still fails the terminal', () => {
  // The strong forgery: record REAL banks for [opening, enter 5] from the
  // engine, so every step oracle passes — the terminal assertions must still
  // reject it, because scene 5 parks at idle, never at ending 3's gameover.
  const inputs = loadInputs();
  const session = newSession(inputs);
  const picks = [];
  session.startNewGame();
  drain(session, picks);
  const openingBank = bankView(session);
  session.loadMap(5);
  const boundary = drain(session, picks);
  assert.equal(boundary, 'idle', 'scene 5 parks at idle (setup: no terminal there)');
  const forged = {
    ending: 3,
    picks: [],
    openingBank,
    steps: [
      { n: 0, beforeMap: openingBank.mapId, action: { opening: true }, bank: openingBank },
      { n: 1, beforeMap: openingBank.mapId, action: { enter: 5 }, bank: bankView(session) },
    ],
    site: DOC.site,
    navigation: { navigated: false },
    terminal: DOC.terminal,
  };
  assert.throws(
    () => replayRouteDoc(forged, { quiet: true }),
    /terminal wait is null, expected gameover/,
    'honest banks cannot fake the terminal: the gameover gate bites',
  );
});

test('frozen corpus census: exactly two pack-1 frozen routes exist', () => {
  const dir = path.join(HERE, 'fixtures', 'rop1-routes');
  const frozen = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort();
  assert.deepEqual(frozen, ['ending-2.json', 'ending-3.json'], 'two frozen routes, nothing else');
  // A move here means another ending was frozen (gap narrowing) or a route
  // was lost (move back). Two routes out of 18 is still not a denominator.
});

test('frozen doc shape: ending 2, single op54 site M110/F1@81, [opening, enter 110]', () => {
  assert.equal(DOC2.ending, 2);
  assert.equal(DOC2.status, 'VERIFIED-MODEL');
  assert.deepEqual([DOC2.site.scene, DOC2.site.funcChunk, DOC2.site.byteOffset], [110, 1, 81]);
  // Independent static anchor (lib.mjs path, not the freeze path): exactly
  // one op54[2] site in the whole corpus, at the recorded address.
  const sites = loadWorld() && endingSites(loadWorld()).get(2);
  assert.equal(sites.length, 1, 'exactly one op54[2] terminal in the corpus');
  assert.deepEqual([sites[0].scene, sites[0].funcChunk, sites[0].byteOffset], [110, 1, 81]);
  // And the raw bytes agree (decoder path, third angle): op54 operand 2.
  const scene = MAPS.maps.find((m) => m.id === 110);
  const ins = decodeFunctionChunk(
    Buffer.from(scene.functions.chunks.find((c) => c.id === 1).hex, 'hex'), { mapId: 110, chunkId: 1 },
  ).find((i) => i.offset === 81);
  assert.equal(ins.opcode, 54, 'byte 81 really is op54');
  assert.equal(ins.operands[0], 2, 'op54 unlocks ending 2');
  assert.deepEqual(DOC2.picks, [], 'no selects or minigames on this path');
  assert.equal(DOC2.steps.length, 2, 'opening + one enter');
  assert.deepEqual(DOC2.steps[1].action, { enter: 110 });
  assert.deepEqual(DOC2.terminal, {
    kind: 'gameover', mapId: 110, funcChunk: 1, opOffset: 85, gameoverId: 3, profileEndings: [4, 0, 0],
  });
});

test('ending 2 cold replay VERIFIES through the real gates from a fresh state', () => {
  const summary = replayRoute(2, { quiet: true });
  assert.equal(summary.status, 'VERIFIED-MODEL');
  assert.equal(summary.ending, 2);
  assert.equal(summary.finalMap, 110);
  assert.equal(summary.terminal, 'gameover id=3');
  assert.deepEqual(summary.profileBank, [4, 0, 0]);
  assert.equal(summary.inEngineTransitions, 0, 'no in-engine walk on this route');
  assert.equal(summary.facadeEnters, 1, 'the single loader enter is counted, not hidden');
});

test('ending 2 replayed terminal matches the browser chain pins (map, gameover kind, exact text)', () => {
  // Chain pins (tests/headless/fresh-ending2-route.mjs): inspector mapId 110,
  // wait gameover, pending gameover id 3, exact text '엔딩2 [시작되는 악몽]'.
  const summary = replayRoute(2, { quiet: true });
  assert.equal(summary.finalMap, 110, 'terminal map == chain inspector map pin');
  assert.equal(summary.terminal, 'gameover id=3', 'pending gameover kind == chain pin');
  const strings = MAPS.maps.find((m) => m.id === 110).strings.entries;
  const sighting = strings.find((e) => e.text.includes('엔딩2 [시작되는 악몽]'));
  assert.ok(sighting, 'the exact chain-pinned ending text is served content of scene 110');
  // Profile honesty: bit 2 set, every other bit preserved from the empty
  // opening bank. The chain's '[6,0,0]' carries ending-1's bit from the
  // chained browser path (intermediate [2,0,0] gated BEFORE the new cycle);
  // this route starts fresh, so bit 1 stays 0. Stated, not adjusted.
  assert.equal(getSwitchEnd({ endings: DOC2.terminal.profileEndings }, 2), 1, 'ending-2 bit set');
  DOC2.terminal.profileEndings.forEach((byte, i) => {
    const want = i === 0 ? 4 : 0;
    assert.equal(byte, want, `profile byte ${i}: bit 2 only, all others preserved`);
  });
  // Path-artifact gaps, stated not smoothed: the chain's longer walk leaves
  // quest1 set, quest2 clear and the cutter retained; the 1-enter replay
  // reaches the same terminal (same map/gameover/text/bit) with quest banks
  // empty and no inventory — the entry gate is EMPTY, so none of those are
  // gate requirements.
  const stepBank = DOC2.steps[1].bank;
  assert.deepEqual(stepBank.quest, [], 'replay quest bank empty (chain pins quest1 set on its longer path)');
  assert.deepEqual(stepBank.inventory, [], 'replay inventory empty (chain retains the cutter on its longer path)');
});

test('ending 2 forgery gate BITES (1): a fabricated door is refused, not silently ignored', () => {
  const inputs = loadInputs();
  const session = newSession(inputs);
  session.startNewGame();
  drain(session);
  assert.equal(session.mapId, 0, 'at the opening idle scene');
  assert.ok(!liveHotspotIds(session, inputs).has(99), 'door 99 is no hotspot of scene 0 (setup)');
  const before = bankView(session);
  assert.throws(
    () => applyRouteAction(session, { door: 99 }, inputs, 99, []),
    /not a live hotspot/,
    'the gate REFUSES the fabricated door',
  );
  assert.deepEqual(bankView(session), before, 'refused attempt leaves zero state change');
  assert.equal(session.inspect(99), false, 'raw inspect(99) silently no-ops (the facade the gate guards)');
});

test('ending 2 forgery gate BITES (2): a tampered teleport step fails its bank oracle', () => {
  const tampered = JSON.parse(JSON.stringify(DOC2));
  tampered.steps[1].action = { enter: 5 }; // hand-built [opening, {enter:5}] teleport
  assert.throws(
    () => replayRouteDoc(tampered, { quiet: true }),
    /bank drift/,
    'the teleported step cannot reproduce scene-110 banks',
  );
});

test('ending 2 forgery gate BITES (3): an attacker with honest banks still fails the terminal', () => {
  // The strong forgery: record REAL banks for [opening, enter 5] from the
  // engine, so every step oracle passes — the terminal assertions must still
  // reject it, because scene 5 parks at idle, never at ending 2's gameover.
  const inputs = loadInputs();
  const session = newSession(inputs);
  const picks = [];
  session.startNewGame();
  drain(session, picks);
  const openingBank = bankView(session);
  session.loadMap(5);
  const boundary = drain(session, picks);
  assert.equal(boundary, 'idle', 'scene 5 parks at idle (setup: no terminal there)');
  const forged = {
    ending: 2,
    picks: [],
    openingBank,
    steps: [
      { n: 0, beforeMap: openingBank.mapId, action: { opening: true }, bank: openingBank },
      { n: 1, beforeMap: openingBank.mapId, action: { enter: 5 }, bank: bankView(session) },
    ],
    site: DOC2.site,
    navigation: { navigated: false },
    terminal: DOC2.terminal,
  };
  assert.throws(
    () => replayRouteDoc(forged, { quiet: true }),
    /terminal wait is null, expected gameover/,
    'honest banks cannot fake the terminal: the gameover gate bites',
  );
});
});

// --- tests/rop1-gameover-retry-loader.test.js ---
await __suiteDescribe("rop1-gameover-retry-loader", async () => {
// ARM GameOver_end @3e490 resets retry banks before @3e468 reserves loader7.
// The terminating Render retains its last GO image. Only the next public
// Process reaches onMsgLoadMap @4d728..73c and initializes map16/C0.
const map = (id, entryFlag) => ({
  id, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
  conditions: { chunks: [{ id: 0, hex: '00' }, { id: 1, hex: '01' }] },
  functions: { chunks: [{ id: 0, hex: `37${entryFlag.toString(16).padStart(2, '0')}01` },
    { id: 1, hex: '1200370601' }] },
  strings: { entries: [] },
});
function fixture({ pack = 1, clearCount = 0 } = {}) {
  const context = { mapsJson: { maps: [map(19, 4), map(16, 5), map(105, 7), map(2, 8)] },
    spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 275, h: 206 } },
    nativeRandom: createPack1NativeRandom() };
  const s = new GameSession({ ...context, clearCount });
  if (pack !== 1) s.gamePack = { ...s.gamePack, id: pack };
  s.loadMap(19); assert.equal(s.inspect(1), true); s.tick();
  assert.equal(s.wait, 'gameover'); assert.deepEqual(s.pendingRequest, { type: 'gameover', id: 0 });
  s.drainEffects(); return { s, context };
}
const loader = () => ({ kind: 7, reason: 'gameover-retry', originMapId: 19, targetMapId: 16 });
const boundaries = effects => effects.filter(e => e.type === 'frameBoundary');
function reserve(s) {
  const snap = s.resolveGameOver();
  assert.equal(snap.mapId, 19); assert.equal(snap.wait, 'loader');
  assert.deepEqual(s.pendingLoader, loader());
  assert.equal(s.pendingRequest, null); assert.equal(s.pendingMapId, null);
  assert.deepEqual(s.funcQueue, []); assert.equal(isRoomIdle(snap), false);
}

test('Pack1 GO0 reserves map16; only next outer tick consumes loader7 once', () => {
  const { s } = fixture(); let entries = 0;
  const enterMap = s.enterMap.bind(s);
  s.enterMap = id => { entries += 1; return enterMap(id); };
  reserve(s); assert.equal(entries, 0);
  assert.equal(getSwitchEvent(s.game, 5), 0, 'retry C0 has not run inside GO completion');
  assert.equal(getSwitchEvent(s.game, 6), 0, 'old opcode18 tail is discarded');
  assert.deepEqual(s.drainEffects(), [
    { type: 'gameoverResolve', mapId: 19, kind: 0 },
    { type: 'frameBoundary', owner: 'loader', phase: 'retired', ...loader() },
  ]);
  const held = s.serialize();
  s.tickNormal(); s.tickSkipping(); s.didRender(); s.setSkipEvent(true);
  assert.deepEqual(s.serialize(), held, 'render/skip helpers cannot consume Process-owned loader');
  assert.deepEqual(s.drainEffects(), []);
  assert.throws(() => s.resolveGameOver(), /not waiting for game over/);
  assert.deepEqual(s.serialize(), held, 'duplicate completion cannot reset banks or replace the owner');
  s.tick(); assert.equal(entries, 1); assert.equal(s.mapId, GAMEOVER_RETRY_MAP);
  assert.equal(s.wait, null); assert.equal(s.pendingLoader, null);
  assert.equal(getSwitchEvent(s.game, 5), 1); assert.equal(getSwitchEvent(s.game, 6), 0);
  const initialized = s.drainEffects();
  assert.deepEqual(boundaries(initialized), [{ type: 'frameBoundary', owner: 'loader', phase: 'initialized',
    ...loader(), destinationRenderOwner: 'room', dialogueReadyAtRenderStart: false }]);
  assert.equal(initialized.filter(e => e.type === 'mapEnter').length, 1);
  assert.ok(initialized.findIndex(e => e.type === 'frameBoundary') < initialized.findIndex(e => e.type === 'mapEnter'));
  s.tick(); assert.equal(entries, 1); assert.deepEqual(boundaries(s.drainEffects()), []);
});

for (const clearCount of [0, 1]) test(`GO0 reset occurs at reservation; unrelated banks survive (route ${clearCount})`, () => {
  const { s } = fixture({ clearCount });
  for (const id of [69, 70, 97, 98, 110, 112, 123, 124, 127, 128, 129]) setSwitchEvent(s.game, id, 1);
  for (const id of [0, 1, 21, 22, 25, 26]) setSwitchQuest(s.game, id, 2);
  for (const id of [36, 37, 44, 45, 69, 70]) setSwitchKeyword(s.game, id, 2);
  setSwitchChar(s.game, 12, 2); setSwitchChar(s.game, 21, 2); setSwitchChar(s.game, 22, 3);
  for (const item of [28, 29, 30, 43, 44]) insertItem(s.game, item);
  for (const id of [16, 17, 18, 19, 20, 21]) s.game.npcSwitches[String(id)] = { 0: 2, 7: 3, 8: 1 };
  s.game.useData = [28, 0, 0]; s.game.underBytes = [0x81]; s.game.minimapBytes = [0x42];
  s.profile.endings = [1, 2, 4]; s.profile.options = [4, 1, 0, 2, 0];
  const profile = s.exportProfile(); const game = s.game;
  reserve(s); assert.equal(s.game, game, 'partial retry does not replace the run');
  assert.equal(s.game.clearCount, clearCount); assert.deepEqual(s.exportProfile(), profile);
  assert.deepEqual(s.game.itemSlots, [28, 44]); assert.deepEqual(s.game.useData, [28, 0, 0]);
  assert.deepEqual(s.game.underBytes, [0x81]); assert.deepEqual(s.game.minimapBytes, [0x42]);
  for (const id of [70, 97, 112, 128]) assert.equal(getSwitchEvent(s.game, id), 0);
  for (const id of [69, 98, 110, 123, 129]) assert.equal(getSwitchEvent(s.game, id), 1);
  for (const id of [124, 127]) assert.equal(getSwitchEvent(s.game, id), clearCount ? 0 : 1);
  assert.equal(getSwitchQuest(s.game, 0), 0);
  for (const id of [1, 21, 26]) assert.equal(getSwitchQuest(s.game, id), 2);
  for (const id of [22, 25]) assert.equal(getSwitchQuest(s.game, id), clearCount ? 0 : 2);
  for (const id of [37, 44]) assert.equal(getSwitchKeyword(s.game, id), 0);
  for (const id of [36, 45]) assert.equal(getSwitchKeyword(s.game, id), 2);
  // Approved ROP1-B281 (S02-06): the second-cycle retry resets keyword 70
  // together with 69; both keep their state in the first cycle.
  assert.equal(getSwitchKeyword(s.game, 70), clearCount ? 0 : 2);
  assert.equal(getSwitchKeyword(s.game, 69), clearCount ? 0 : 2);
  // Approved ROP1-B279 (S02-04): the second-cycle retry restores 정은영 to
  // row 11, not row 12. Approved ROP1-B280 (S02-05): the first-cycle retry
  // restores rows 10 and 21. This catalog-free fixture models the degraded
  // mode (no profile clearing), so rows 12/22 keep their armed states.
  assert.equal(getSwitchChar(s.game, 12), 2);
  assert.equal(getSwitchChar(s.game, 21), 1);
  assert.equal(getSwitchChar(s.game, 11), clearCount ? 1 : 0);
  assert.equal(getSwitchChar(s.game, 10), clearCount ? 0 : 1);
  assert.equal(getSwitchChar(s.game, 22), 3);
  // Approved ROP1-B278 (S02-03): the retry also resets map 21's sprite motions.
  for (const id of [17, 18, 19, 20, 21]) assert.deepEqual(s.game.npcSwitches[String(id)], { 0: 0, 7: 0, 8: 1 });
  assert.deepEqual(s.game.npcSwitches['16'], { 0: 2, 7: 3, 8: 1 });
  assert.equal(getSwitchEvent(s.game, 5), 0, 'reset happened but target entry has not');
});

test('reservation preserves scene state until initialization and clears stale event admission', () => {
  const { s } = fixture();
  s.alpha = 210; s.game.titleCounter = 8; s.game.flashlight = true;
  s.effectSprite = { id: 0, seq: 0, frameCount: 4, counter: 2, frame: 2, mode: 1 };
  s.pendingMapId = 2; s.skipping = true; s.delayTicks = 7;
  const retained = { camera: { ...s.camera }, cursor: { ...s.game.cursor }, cursorVisible: s.game.cursorVisible,
    titleCounter: s.game.titleCounter, alpha: s.alpha, effectSprite: { ...s.effectSprite } };
  reserve(s); assert.equal(s.delayTicks, 0); assert.equal(s.skipping, false); assert.equal(s.yieldTo, null);
  assert.deepEqual({ camera: s.camera, cursor: s.game.cursor, cursorVisible: s.game.cursorVisible,
    titleCounter: s.game.titleCounter, alpha: s.alpha, effectSprite: s.effectSprite }, retained);
  s.didRender(); assert.equal(s.effectSprite.counter, 2); assert.equal(s.game.titleCounter, 8);
  s.tick(); assert.equal(s.alpha, -1); assert.equal(s.effectSprite, null);
  assert.equal(s.game.titleCounter, null); assert.equal(s.game.flashlight, false);
});

test('debug roundtrip copies the strict reservation; next restored Process initializes it', () => {
  const { s, context } = fixture(); reserve(s); s.drainEffects();
  assert.throws(() => s.exportCheckpoint(), /not idle/);
  const payload = s.serialize(); const snap = s.snapshot(); snap.pendingLoader.targetMapId = 2;
  assert.equal(s.pendingLoader.targetMapId, 16);
  const restored = GameSession.deserialize(payload, context);
  assert.deepEqual(restored.serialize(), payload); assert.notEqual(restored.pendingLoader, payload.pendingLoader);
  restored.tick(); assert.equal(restored.mapId, 16); assert.equal(restored.pendingLoader, null);
  assert.equal(s.wait, 'loader'); assert.equal(s.mapId, 19); assert.equal(getSwitchEvent(s.game, 5), 0);
});

for (const [name, corrupt] of [
  ['missing reservation', p => { delete p.pendingLoader; }],
  ['different known target', p => { p.pendingLoader.targetMapId = 2; }],
  ['unknown target', p => { p.pendingLoader.targetMapId = 404; }],
  ['string target', p => { p.pendingLoader.targetMapId = '16'; }],
  ['origin mismatch', p => { p.pendingLoader.originMapId = 2; }],
  ['stale map', p => { p.mapId = 2; }],
  ['wrong kind', p => { p.pendingLoader.kind = 8; }],
  ['unknown reason', p => { p.pendingLoader.reason = 'retry'; }],
  ['extra kind metadata', p => { p.pendingLoader.gameOverId = 0; }],
  ['old pending map', p => { p.pendingMapId = 2; }],
  ['live GO request', p => { p.pendingRequest = { type: 'gameover', id: 0 }; }],
  ['old script tail', p => { p.funcQueue = [{ id: 1, pc: 0 }]; }],
  ['skip flag', p => { p.skipping = true; }],
  ['old dialogue', p => { p.dialogue = { textId: 0 }; }],
  ['old popup', p => { p.popup = { id: 1 }; }],
  ['old choice', p => { p.select = { id: 'old' }; }],
  ['yield action', p => { p.yieldTo = { op: 18, id: 0 }; }],
  ['delay counter', p => { p.delayTicks = 1; }],
]) test(`GO0 loader debug restore rejects ${name}`, () => {
  const { s, context } = fixture(); reserve(s); const payload = s.serialize(); corrupt(payload);
  assert.throws(() => GameSession.deserialize(payload, context));
});

test('invalid live retry target fails before C0 and cannot be serialized', () => {
  const { s } = fixture(); reserve(s); s.drainEffects(); s.pendingLoader.targetMapId = 2;
  assert.throws(() => s.serialize(), /retry must load map16/);
  assert.throws(() => s.tick(), /retry must load map16/);
  assert.equal(s.mapId, 19); assert.equal(getSwitchEvent(s.game, 5), 0); assert.deepEqual(s.drainEffects(), []);
});

test('pending retry blocks manual map/menu admission; explicit restart invalidates it', () => {
  const { s } = fixture(); reserve(s); s.drainEffects();
  assert.throws(() => s.loadMap(2), /busy/); assert.throws(() => s.returnToMenu(), /pending loader/);
  s.startNewGame(); assert.equal(s.pendingLoader, null); assert.equal(s.mapId, 105);
  assert.equal(boundaries(s.drainEffects()).some(e => e.phase === 'initialized'), false);
});

for (const pack of [2, 3, 4]) test(`shared Pack${pack} base-method canary retains immediate GO0 retry`, () => {
  const { s } = fixture({ pack }); s.resolveGameOver();
  assert.equal(s.mapId, 16); assert.equal(getSwitchEvent(s.game, 5), 1);
  // Pack 2's own RoP2GameSession owns its LoadFrame slot directly via vm-core;
  // Pack 1's GameSession carries no dead Pack-2 pendingLoader branching.
  assert.equal(Object.hasOwn(s.snapshot(), 'pendingLoader'), false);
  const effects = s.drainEffects(); assert.equal(effects.filter(e => e.type === 'mapEnter').length, 1);
  assert.deepEqual(boundaries(effects), []);
});

for (const kind of [1, 2, 3]) test(`Pack1 GO${kind} preserves its non-retry destination with the native loader boundary`, () => {
  const { s } = fixture(); s.pendingRequest = { type: 'gameover', id: kind };
  // A GO branch retires its caller before these existing terminal handoffs.
  s.funcQueue = [];
  s.resolveGameOver();
  if (kind === 2) {
    const creditsLoader = { kind: 10, reason: 'gameover-credits', originMapId: 19, gameOverId: 2 };
    assert.equal(s.wait, 'loader'); assert.equal(s.pendingRequest, null); assert.deepEqual(s.pendingLoader, creditsLoader);
    assert.deepEqual(boundaries(s.drainEffects()), [{ type: 'frameBoundary', owner: 'loader', phase: 'retired', ...creditsLoader }]);
    s.tick(); assert.equal(s.pendingLoader, null);
    assert.deepEqual(boundaries(s.drainEffects()), [{ type: 'frameBoundary', owner: 'loader', phase: 'initialized',
      ...creditsLoader, destinationRenderOwner: 'credits', dialogueReadyAtRenderStart: false }]);
  } else if (kind === 1) {
    const nextcycleLoader = { kind: 6, reason: 'gameover-nextcycle', originMapId: 19, targetMapId: 105, route: 1 };
    assert.equal(s.mapId, 19); assert.equal(s.game.clearCount, 0); assert.equal(s.wait, 'loader');
    assert.deepEqual(s.pendingLoader, nextcycleLoader);
    assert.deepEqual(boundaries(s.drainEffects()), [{ type: 'frameBoundary', owner: 'loader', phase: 'retired', ...nextcycleLoader }]);
    s.tick(); assert.equal(s.pendingLoader, null);
    assert.deepEqual(boundaries(s.drainEffects()), [{ type: 'frameBoundary', owner: 'loader', phase: 'initialized',
      ...nextcycleLoader, destinationRenderOwner: 'room', dialogueReadyAtRenderStart: false }]);
  } else {
    const menuLoader = { kind: 5, reason: 'gameover-menu', originMapId: 19, gameOverId: 3 };
    assert.equal(s.mapId, 19); assert.equal(s.wait, 'loader'); assert.deepEqual(s.pendingLoader, menuLoader);
    assert.deepEqual(boundaries(s.drainEffects()), [{ type: 'frameBoundary', owner: 'loader', phase: 'retired', ...menuLoader }]);
    s.tick(); assert.equal(s.pendingLoader, null);
    assert.deepEqual(boundaries(s.drainEffects()), [{ type: 'frameBoundary', owner: 'loader', phase: 'initialized',
      ...menuLoader, destinationRenderOwner: 'main', dialogueReadyAtRenderStart: false }]);
  }
  if (kind === 1) { assert.equal(s.mapId, 105); assert.equal(s.game.clearCount, 1); }
  if (kind === 2) { assert.equal(s.mapId, 19); assert.equal(s.wait, 'credits'); assert.deepEqual(s.pendingRequest, { type: 'credits', gameOverId: 2 }); }
  if (kind === 3) { assert.equal(s.mapId, null); assert.equal(s.wait, null); }
});
});
