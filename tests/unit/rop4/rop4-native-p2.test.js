// Consolidated unit suite (16 source files): tests/unit/rop4/rop4-native-p2.test.js
import { describe as __suiteDescribe } from 'node:test';
import { getSwitchEnd } from '../../../src/game/profile.js';
import { ROP4_PACK } from '../../../src/game/registry.js';
import { decodeFunctionChunk } from '../../../src/game/script.js';
import { createRoP4Boot, ROP4_BANK_COUNT, ROP4_BOOT_FORMAT, rop4LogicalSize, rop4MapIdOfSystemAsset, rop4UnstagedBg } from '../../../src/packs/rop4/core/boot.js';
import { parseRoP4ConditionChunk } from '../../../src/packs/rop4/core/cond.js';
import { condFuncRefs, DANGLE_ROP4, EVT_VTABLE_ROP4, reachableTransitions, resolveEvtIdx, tapPlacement, tapToResolution, TRIGGER_TAP_ROP4 } from '../../../src/packs/rop4/core/events.js';
import { colAniOf, doorsOf, findOp80Targets, zonesOf } from '../../../src/packs/rop4/core/map-file.js';
import { FUNCTION_WIDTHS_ROP4, ROP4_GEOMETRY } from '../../../src/packs/rop4/core/opcode.js';
import { setActiveRoP4PatchPolicy, STRICT_ORIGINAL_ROP4_POLICY } from '../../../src/packs/rop4/core/patches/policy.js';
import { ROP4_EXCLUDED_LANES, ROP4_SAVED_LANES } from '../../../src/packs/rop4/core/save.js';
import { decodeRoP4Function, loadRoP4Scenario } from '../../../src/packs/rop4/core/scenario.js';
import { decodeRoP4MapFile } from '../../../src/packs/rop4/core/scene.js';
import { getSwitchSelect4, ROP4_ENDING_LAYOUT } from '../../../src/packs/rop4/core/state.js';
import { ROP4_GALLERY_TABS as TITLEFLOW_TABS } from '../../../src/packs/rop4/core/titleflow.js';
import { ROP4_EVTSPR_SEQS, ROP4_FUNCTION_ROUTES, rop4EvtSprMaxFrame, RoP4GameSession } from '../../../src/packs/rop4/core/vm.js';
import { ACHIEVEMENT_BAR_ANCHOR_COMP, ACHIEVEMENT_BAR_ANCHOR_ROP4, ACHIEVEMENT_BAR_BASE_OFFSET_X, ACHIEVEMENT_BAR_BASE_OFFSET_Y, ACHIEVEMENT_BAR_FILL_ASSET, ACHIEVEMENT_BAR_HEIGHT, ACHIEVEMENT_BAR_TAIL_ASSET, achievementBarAnchor, calculateAchievementBudget, planAchievementBarForFrame, renderAchievementBarForFrame, resolveAchievementFrameState } from '../../../src/packs/rop4/legacy-v1/render/achievement.js';
import { buildRoP4CollectionModel, getRoP4EndSwitch, ROP4_ENDING_BANK_BYTES, setRoP4EndSwitch } from '../../../src/packs/rop4/legacy-v1/render/collection.js';
import { buildRoP4GalleryPage, GALLERY_SCENE8_BLOBS, hitRoP4Gallery, paintRoP4GalleryPage, ROP4_CE_TAB_BUTTONS, ROP4_GALLERY_COUNT_OFFSET } from '../../../src/packs/rop4/legacy-v1/render/gallery.js';
import { buildKeywordFrame } from '../../../src/packs/rop4/legacy-v1/render/notebook.js';
import { createRoP4CharHub, ROP4_CHARHUB_LANDINGS_ROP4, ROP4_CHARHUB_LOCKED_POPUP_ROP4, ROP4_CHARHUB_TOUCH_ROP4 } from '../../../src/packs/rop4/legacy-v1/ui/charhub.js';
import { createRoP4CollectDetailController } from '../../../src/packs/rop4/legacy-v1/ui/collectdetail.js';
import { createRoP4GalleryController } from '../../../src/packs/rop4/legacy-v1/ui/gallery.js';
import { SCREEN_ROP4, UISCENE_BLOB_ROP4 } from '../../../src/packs/rop4/render/controls.js';
import { evtSprPos4, evtSprUnitOps, paintEvtSprUnit565 } from '../../../src/packs/rop4/render/effect-sprites.js';
import { cgImageGroupUrl, collectPopupCgAsset, effectCgAssetForImage, expandStagedChild, eyePlayCgAssets, iconThumbsCgAsset, mapSliverCgAsset, ROP4_CG_EFFECT_ASSETS, titlePlatesCgAsset } from '../../../src/packs/rop4/render/images.js';
import { countRop4PaintedPixels } from '../../../src/packs/rop4/render/layout-helpers.js';
import { createSurface4 } from '../../../src/packs/rop4/render/prim565.js';
import { parseRoP4SpriteDef } from '../../../src/packs/rop4/render/spritedef.js';
import { Fb565, prepareImage } from '../../../src/packs/rop4/render/ui565.js';
import { spriteResource } from '../../../src/packs/rop4/render/uisprite.js';
import { buildRoP4Content, decodeRoP4Catalog, disassemblyOutputs, enabledKeywordIds, enabledProfileIds, getRoP4Item, keywordsByTab, loadRoP4Content, mixCandidates, ROP4_CATALOG_FORMAT, ROP4_EXPECTED_HEADER, ROP4_EXPECTED_ROWS, ROP4_MERGE_PHYSICAL_ROWS, ROP4_SETTERS, wrapRoP4Bundle } from '../../../src/packs/rop4/resources/catalogs.js';
import { EventMgrUi } from '../../../src/packs/rop4/ui/eventmgr.js';
import { BaseFrame, createFrameHost } from '../../../src/packs/rop4/ui/framehost.js';
import { bootHost as __imp_0_bootHost, settle, waitFor as __imp_1_waitFor } from '../../helpers/rop4-host-stub.js';
import { idleSlotSeed as __imp_2_idleSlotSeed } from '../../helpers/rop4-idle-seed.js';
import { nodeAssets } from '../../helpers/rop4-ui-assets.js';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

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

// --- tests/rop4-boot.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-boot", async () => {
/** RoP4 scene boot (src/game/rop4/boot.js): the host seam over staged bytes.
 *
 * Drives the boot against the REAL staged pack (`public/assets4/`, the same
 * files the browser serves) with a stub canvas: landscape mount, 311-bank
 * join, scene-0 funnel to scene-163 idle, committed draw-call list with
 * staged bg dims, byte-exact dialogue layout, tap routing, and the named
 * bg-pixels-unstaged gap. Never opens an image (structured numbers only).
 */


const ROOT = fileURLToPath(new URL('../', __TESTS_URL));
const A4 = path.join(ROOT, 'public', 'assets4');

const fetchJson = async (p) => JSON.parse(fs.readFileSync(path.join(A4, p), 'utf8'));
const stubCanvas = () => ({ width: 0, height: 0, getContext: () => null });

test('rop4 boot: landscape 400x240 comes from the registry and resizes the canvas', async () => {
  assert.deepEqual(rop4LogicalSize(), { width: 400, height: 240 });
  assert.equal(ROP4_PACK.logical.width, 400);
  assert.equal(ROP4_PACK.logical.height, 240);
  const canvas = stubCanvas();
  await createRoP4Boot({ fetchJson, canvas });
  assert.equal(canvas.width, 400);
  assert.equal(canvas.height, 240);
});

test('rop4 boot: system asset ids map into the 311-bank op80 space', () => {
  assert.equal(ROP4_BANK_COUNT, 311);
  assert.equal(rop4MapIdOfSystemAsset(344), 172);
  assert.equal(rop4MapIdOfSystemAsset(482), 310);
  assert.throws(() => rop4MapIdOfSystemAsset(343), /outside band C/);
  assert.throws(() => rop4MapIdOfSystemAsset(483), /outside band C/);
  assert.throws(() => rop4UnstagedBg('df524_0'), /bg-pixels-unstaged/);
});

test('rop4 boot: joins the full 311-bank space and funnels scene 0 -> 163 idle', async () => {
  const boot = await createRoP4Boot({ fetchJson, canvas: stubCanvas() });
  assert.equal(boot.format, ROP4_BOOT_FORMAT);
  assert.equal(boot.session.mapsById.size, 311);
  // [rop4-parity-saves] The fresh-install Cash default sets bit 0 of gd+0x1847 (FS_LoadCashData @0x8e7d0 `SetBuyItem(2,0,1)`,
  // Unicorn: tests/rop4-parity-bonus.test.js), so scene 0's cond-0 arm takes F1 -> scene 48 (`5a01...503000`) and
  // scene 48's own default arm hops on to 163 (the old pin `funnel 163` + `transitions [163]` was the all-zero cash state).
  assert.deepEqual(boot.funnel, { scene: 48, chunk: 'F1', arm: 'cond0(1)', op80: 48, hex: '5a0100000000503000' });
  const run = await boot.drainOpening();
  assert.equal(run.idle, true);
  assert.equal(run.sceneId, 163);
  assert.equal(run.mapId, 163);
  assert.equal(run.wait, null);
  assert.equal(run.wall, null);
  assert.deepEqual(run.transitions, [{ targetMapId: 48, via: 'op80' }, { targetMapId: 163, via: 'op80' }]);
  assert.ok(run.steps > 0, 'the drain pumps the VM');
  assert.equal(boot.audioTracks.length, 87);
  assert.equal(boot.audioFirstSrc, '/assets4/audio/e74ab413.ogg');
});

test('rop4 boot: renders scene 163 through the committed draw-call list', async () => {
  const boot = await createRoP4Boot({ fetchJson, canvas: stubCanvas() });
  await boot.drainOpening();
  const { list, bgAsset, bg } = await boot.renderRoom();
  assert.equal(bgAsset, 'df523_0');
  assert.deepEqual([bg.w, bg.h], [324, 240]);
  assert.equal(list.calls[0].kind, 'background');
  assert.equal(list.calls.length, 30);
  assert.deepEqual([...new Set(list.calls.map((c) => c.kind))].sort(),
    ['background', 'hotspot', 'sprite']);
});

test('rop4 boot: lays out staged dialogue bytes to pages with a caption', async () => {
  const boot = await createRoP4Boot({ fetchJson, canvas: stubCanvas() });
  const scene = boot.scenario.byScene.get(163);
  const entry = scene.strings.entries.find((e) => e.text.length > 0);
  assert.ok(entry, 'scene 163 carries text');
  const laid = boot.layoutDialogueHex(entry.hex, 'chunk');
  assert.ok(laid.pages.length >= 1, 'at least one page');
  assert.equal(laid.stats.pageCount, laid.pages.length);
  const caption = boot.captionForHex(entry.hex);
  assert.equal(typeof caption, 'string');
  assert.ok(caption.length > 0, 'CP949 decodes to a non-empty caption');
});

test('rop4 boot: routes pointer events through input4 (door hit, empty miss)', async () => {
  const boot = await createRoP4Boot({ fetchJson, canvas: stubCanvas() });
  await boot.drainOpening();
  assert.equal(boot.keyKind(0x10), 'ok');
  assert.deepEqual(boot.tapPhase('release', true), { kind: 'confirm-tap' });
  const tap = boot.tapAt(307 + 1, 60 + 1);
  assert.equal(tap.tap.kind, 'hit');
  assert.equal(tap.resolution.status, 'chunk');
  assert.equal(tap.resolution.condId, 23);
  const miss = boot.tapAt(1, 1);
  assert.equal(miss.tap.kind, 'miss');
  assert.equal(miss.resolution, null);
});

test('rop4 boot: paints a 400x240 frame from staged pixels with the 0xF81F key', async () => {
  const realImageData = globalThis.ImageData;
  const seen = [];
  globalThis.ImageData = class {
    constructor(w, h) { this.width = w; this.height = h; this.data = new Uint8ClampedArray(w * h * 4); }
  };
  try {
    const canvas = { width: 0, height: 0, getContext: () => null };
    const boot = await createRoP4Boot({ fetchJson, canvas });
    await boot.drainOpening();
    const calls = { put: 0, stroke: 0, fill: 0, rect: 0 };
    const fakeCtx = {
      get globalAlpha() { return 1; },
      set globalAlpha(_) {},
      set fillStyle(_) {},
      set strokeStyle(_) {},
      fillRect: () => { calls.rect += 1; },
      strokeRect: () => { calls.stroke += 1; },
      fillText: () => { calls.fill += 1; },
      putImageData: (img, x, y) => { seen.push({ w: img.width, h: img.height, x, y }); calls.put += 1; },
    };
    canvas.getContext = () => fakeCtx;
    // Re-mount the context path: create a second boot sharing the canvas.
    const boot2 = await createRoP4Boot({ fetchJson, canvas });
    await boot2.drainOpening();
    const report = await boot2.paintSceneFrame({ caption: 'test' });
    assert.equal(report.painted, true);
    assert.deepEqual(report.canvas, { width: 400, height: 240 });
    assert.equal(seen.length, 1);
    assert.deepEqual([seen[0].w, seen[0].h], [400, 240]);
    assert.match(report.key, /0xF81F/);
    // Objects::DrawObject @0xbbc2c: every object starts hidden (GameData show bits 0 ->
    // SetColAniObjIdx @0x934d0 SetObjShow(false)); scene 163's entry script shows none, so the
    // first frame draws zero object parts (the old port painted all 5 colAni unconditionally)
    assert.equal(report.spritesPainted, 0);
    assert.deepEqual(report.spritesSkipped, []);
    // [p4-H2 move-back] the caption now walks the native per-glyph advance
    // grid (`nativefont.js`, `GetRealHanWidth @0x7bd2c` /
    // `GetRealEngWidth @0x7bf9c`), so the text sink fires once PER GLYPH,
    // not once per line: 'test' = 4 glyphs. A fall back to one fillText per
    // line is exactly the pre-H2 host-metrics regression this catches.
    // [rop4-parity-text T1] with the real MX font installed (createRoP4Boot loads font-mx.json) the glyph sink is
    // the bitmap blit (fillRect pixels), not fillText: the host-rasteriser walk was the labelled fallback.
    assert.equal(calls.fill, 0, 'no host fillText once the real MX font is installed');
    assert.ok(calls.rect >= report.dialogue.glyphs, 'each glyph paints at least one native bitmap pixel');
  } finally {
    if (realImageData === undefined) delete globalThis.ImageData;
    else globalThis.ImageData = realImageData;
  }
});

test('rop4 boot: narrow bgs keep the engine bar — 324-wide bg at native top-left', async () => {
  const realImageData = globalThis.ImageData;
  globalThis.ImageData = class {
    constructor(w, h) { this.width = w; this.height = h; this.data = new Uint8ClampedArray(w * h * 4); }
  };
  try {
    const canvas = { width: 0, height: 0, getContext: () => null };
    const boot = await createRoP4Boot({ fetchJson, canvas });
    await boot.drainOpening();
    assert.equal(boot.currentSceneId, 163);
    const { bgAsset, bg } = await boot.renderRoom();
    assert.equal(bgAsset, 'df523_0');
    assert.deepEqual([bg.w, bg.h], [324, 240], 'scene 163 bg is narrower than the 400-wide playfield');
    const fakeCtx = {
      get globalAlpha() { return 1; },
      set globalAlpha(_) {},
      set fillStyle(_) {},
      set strokeStyle(_) {},
      fillRect: () => {},
      strokeRect: () => {},
      fillText: () => {},
      putImageData: () => {},
    };
    canvas.getContext = () => fakeCtx;
    const boot2 = await createRoP4Boot({ fetchJson, canvas });
    await boot2.drainOpening();
    const report = await boot2.paintSceneFrame({});
    assert.equal(report.painted, true);
    // Scene::InitVar @0xa7a04: the 324-wide photo is centred in the 360-wide GameFrame (viewX = 18)
    assert.deepEqual(report.bg, { asset: 'df523_0', w: 324, h: 240, placedAt: { x: 18, y: 0 } });
    assert.match(report.scale, /0xa92f0/, 'placement cites the audited bg painter Map::DrawMapImg');
    assert.match(report.scale, /leaves a bar/, 'the engine genuinely leaves a bar — the host matches it');
  } finally {
    if (realImageData === undefined) delete globalThis.ImageData;
    else globalThis.ImageData = realImageData;
  }
});

test('rop4 boot: missing staged pixels fail closed with the named gap', async () => {
  const boot = await createRoP4Boot({
    fetchJson: async (p) => {
      if (p.startsWith('images/')) throw new Error(`404 ${p}`);
      return fetchJson(p);
    },
    canvas: stubCanvas(),
  });
  await boot.drainOpening();
  await assert.rejects(() => boot.renderRoom(), /bg-pixels-unstaged/);
});

test('rop4 boot: system-bank 211 renders through the bank group, not the scene namespace', async () => {
  // 211 is op80 211 = asset 383 (172 + 211, C band 344..482 via
  // `add r0,r8,#0xac @0xab508` in `Scene::LoadScene @0xab4bc`) — a saved
  // map field the host must never read as a scene id (`unknown scene 211`
  // was the host applying `sceneRecordOf` to a bank id; the save lane is
  // correct and the VM seam accepts it).
  const boot = await createRoP4Boot({ fetchJson, canvas: stubCanvas() });
  boot.session.loadMap(211);
  boot.syncSceneFromVm();
  assert.equal(boot.currentSceneId, 211);
  assert.equal(boot.session.mapId, 211);
  const run = boot.runToIdle({});
  boot.syncSceneFromVm();
  assert.equal(run.wall, null);
  assert.equal(run.idle, true);
  const { list, bgAsset, bg } = await boot.renderRoom();
  assert.equal(bgAsset, 'df484_0', 'bank 383 header bg 0 -> 0x1E4 + 0');
  assert.deepEqual([bg.w, bg.h], [324, 240]);
  assert.equal(list.calls[0].kind, 'background');
  assert.equal(list.calls[0].asset, 'df484_0');
  // The empty bank room (map 171: 0 sections, 0 keyed rows) is a bare
  // background — one call — and taps miss honestly.
  assert.equal(list.calls.length, 1);
  const miss = boot.tapAt(1, 1);
  assert.equal(miss.tap.kind, 'miss');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-buygate.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-buygate", async () => {
/** GAME-PACK 4 (RoP4) buy gate: the two `GetBuyItem` flags, their writers, and reach.
 *
 * Reversal (all `libroomofprey4.arm32`; write-up in
 * `.analysis/rop4/spec-play/buygate.md`):
 * - `GameData::GetBuyItem @0x91404` serves THREE 1-bit slots (id 0/1/2 ->
 *   gd+0x1845/0x1846/0x1847 via `GetBitSwitch @0x8fefc`).
 * - Cond-0 handler `@0x8bbc4` hardcodes the slot (`mov r1,#2`, bytes
 *   `02 10 a0 e3 @0x8bbe0`): operand 0 -> `@0x8bb00` false, ANY nonzero
 *   operand -> (gd+0x1847 == 1). All 6 corpus sites test the same bit.
 * - Writers of slot 2 (the script gate) are external-transaction only:
 *   `Network_SetBuyComp @0xb7e60` -> `SetSwitchBuyComp @0x917cc` ->
 *   `SetBuyItem @0x91388`; `Network_SuccessRedeem @0xb7a34`; restore from the
 *   separate cash file `FS_LoadCashData @0x8e6c4`. NO gameplay writer.
 *   Slot 1 IS gameplay-writable (`CheckCollectBonus @0x92d4c/@0x92de0`,
 *   `InsertBonusItemInInventory @0x916f8/@0x91758`) but no script byte reads it.
 * - Dispatch trap checked: `onCondition` table `@0x8ba90` has case 0 ->
 *   `@0x8bbc4` with the out-of-range DEFAULT in the SEPARATE addls+4 slot
 *   `@0x8ba8c` -> `@0x8bb00`. Case 0 is not the default.
 *
 * GREEN (all pass; nothing here sets a flag in any VM — the "set" column is a
 * labelled guard-aware probe over parsed arms, see the fixture note):
 * census + decodes + guard-aware reach + standing tallies.
 * DIVERGE (port today vs native, pinned green as behaviour documentation):
 * the port reads `buyItems[id-1]` per operand while the native tests slot 2
 * for every nonzero operand. Precise diff lives in buygate.md §9; NO red test
 * is executed here (a failing test would poison the parallel jobs' runs).
 */


const scenarioFile = fileURLToPath(new URL('./fixtures/rop4-scenario/scenario.json', __TESTS_URL));
const gateFile = fileURLToPath(new URL('./fixtures/rop4-buygate/buygate.json', __TESTS_URL));
const graphFile = fileURLToPath(new URL('./fixtures/rop4-graph/reachability.json', __TESTS_URL));
const closureFile = fileURLToPath(new URL('./fixtures/rop4-entry-edges/closure.json', __TESTS_URL));
const reach2File = fileURLToPath(new URL('./fixtures/rop4-reach2/reach2.json', __TESTS_URL));

const H = (hex) => Uint8Array.from(Buffer.from(hex, 'hex'));
const gate = JSON.parse(fs.readFileSync(gateFile, 'utf8'));
const loadScenario = () => loadRoP4Scenario(JSON.parse(fs.readFileSync(scenarioFile, 'utf8')));

function synthMap(id) {
  return {
    id, imageId: 0, doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex: '11' }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
    strings: { count: 0, entries: [] },
  };
}

function freshSession(id = 720) {
  const session = new RoP4GameSession({
    maps: [synthMap(id)], sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 }, clearCount: 0,
  });
  session.loadMap(id);
  return session;
}

const cond = (session, code, ops) => session.evaluateCondition(
  { code, operands: Uint8Array.from(ops), offset: 0 }, 0,
);

// ---- Section A: census — 6 cond-0 sites on exactly 2 chunks ----

test('rop4 buygate census: 6 cond-0 sites, domain {1,2}, scenes {0, 48} only', () => {
  assert.equal(gate.cond0Sites.length, 6);
  assert.ok(gate.cond0Sites.every((s) => !s.sys), 'no system-bank cond-0 site');
  assert.deepEqual(
    [...new Set(gate.cond0Sites.map((s) => s.ops[0]))].sort((a, b) => a - b), [1, 2],
  );
  assert.deepEqual(
    [...new Set(gate.cond0Sites.map((s) => `${s.map}/${s.chunk}`))].sort(),
    ['0/0', '48/0'],
  );
  assert.deepEqual(
    gate.cond0Sites.filter((s) => s.map === 0).map((s) => s.ops),
    [[2], [1]],
  );
});

// ---- Section B: scene-0 C0 full decode + arm attribution ----

test('rop4 buygate scene-0 C0 decodes to c0(2)->F1, c0(1)->F1, default F0', () => {
  const scenario = loadScenario();
  const s0 = scenario.byScene.get(0);
  const c0 = s0.conditions.chunks.find((c) => c.id === 0);
  assert.equal(c0.hex, 'ff03030301fe0201fe010100');
  const nodes = parseRoP4ConditionChunk(H(c0.hex), s0.functions.chunks.length, {});
  assert.equal(nodes.length, 1);
  assert.equal(nodes[0].kind, 'branch');
  assert.equal(nodes[0].branches.length, 3);
  const fmt = (ns) => ns.map((n) => (n.kind === 'cond'
    ? `c${n.code}[${Array.from(n.operands)}]` : `F${n.id}`)).join(' ');
  assert.deepEqual(nodes[0].branches.map(fmt), ['c0[2] F1', 'c0[1] F1', 'F0']);
  assert.deepEqual(gate.scene0.arms.map((a) => a.nodes), ['c0[2] F1', 'c0[1] F1', 'F0']);
});

test('rop4 buygate scene-0 F1 is op80[48], F0 is op80[163] (s16le)', () => {
  const scenario = loadScenario();
  const s0 = scenario.byScene.get(0);
  const hexOf = (fid) => s0.functions.chunks.find((c) => c.id === fid).hex;
  assert.equal(hexOf(1), '5a0100000000503000');
  assert.equal(hexOf(0), '5a010000000050a300');
  const ops = (fid) => decodeFunctionChunk(H(hexOf(fid)), {}, ROP4_GEOMETRY)
    .filter((i) => i.opcode === 80).map((i) => Array.from(i.operands));
  assert.deepEqual(ops(1), [[48, 0]]);
  assert.deepEqual(ops(0), [[163, 0]]);
  assert.deepEqual(gate.op80['0F1'], [[48, 0]]);
  assert.deepEqual(gate.op80['0F0'], [[163, 0]]);
});

// ---- Section C: scene-48 C0 — the only other script use ----

test('rop4 buygate scene-48 C0: empty arm0, four buy arms, F0 default to 163', () => {
  const scenario = loadScenario();
  const s48 = scenario.byScene.get(48);
  const c0 = s48.conditions.chunks.find((c) => c.id === 0);
  assert.equal(c0.hex, 'ff06000505050501f925fe0207f924fe0201f919fe0207f906fe010600');
  const nodes = parseRoP4ConditionChunk(H(c0.hex), s48.functions.chunks.length, {});
  assert.equal(nodes[0].branches.length, 6);
  const fmt = (ns) => ns.map((n) => (n.kind === 'cond'
    ? `c${n.code}[${Array.from(n.operands)}]` : `F${n.id}`)).join(' ');
  const arms = nodes[0].branches.map(fmt);
  assert.equal(arms[0], '', 'arm0 is the empty (delta-0) no-op');
  assert.equal(arms[5], 'F0', 'arm5 is the bare default');
  assert.ok(arms.slice(1, 5).every((a) => a.includes('c0[')), 'arms 1-4 all carry a buy test');
  assert.deepEqual(arms, gate.scene48.arms.map((a) => a.nodes));
});

test('rop4 buygate scene-48 buy arms transition nowhere live (F7/F6 UI-only, F1 bank 287)', () => {
  const scenario = loadScenario();
  const s48 = scenario.byScene.get(48);
  const op80s = (fid) => decodeFunctionChunk(
    H(s48.functions.chunks.find((c) => c.id === fid).hex), {}, ROP4_GEOMETRY,
  ).filter((i) => i.opcode === 80).map((i) => Array.from(i.operands));
  assert.deepEqual(op80s(7), [], 'F7: select/UI setup, no transition');
  assert.deepEqual(op80s(6), [], 'F6: select/UI setup, no transition');
  assert.deepEqual(op80s(1), [[31, 1]], 'F1: op80 bank 287 = system asset 459');
  assert.deepEqual(gate.op80['48F1'], [[31, 1]]);
  const bank459 = loadScenario().bySystem.get(459);
  assert.ok(bank459, 'system asset 459 exists (3 funcs)');
  assert.equal(bank459.functions.chunks.length, 3);
});

// ---- Section D: the ending road exists as bytes but its first hop is undispatched ----

test('rop4 buygate road bytes: 48F4->46, 46F5->51, 51F6 holds op111[12]', () => {
  assert.deepEqual(gate.op80['48F4'], [[46, 0]]);
  const scenario = loadScenario();
  const f5 = scenario.byScene.get(46).functions.chunks.find((c) => c.id === 5);
  const f5ops = decodeFunctionChunk(H(f5.hex), {}, ROP4_GEOMETRY)
    .filter((i) => i.opcode === 80).map((i) => Array.from(i.operands));
  assert.deepEqual(f5ops, [[51, 0]]);
  const f6 = scenario.byScene.get(51).functions.chunks.find((c) => c.id === 6);
  const unlocks = decodeFunctionChunk(H(f6.hex), {}, ROP4_GEOMETRY)
    .filter((i) => i.opcode === 111).map((i) => Array.from(i.operands));
  assert.deepEqual(unlocks, [[12]]);
});

// ---- Section E: guard-aware reach — the probe (no flag set in any VM) ----

test('rop4 buygate probe: boot reaches {0,163}; buy probe adds only scene 48', () => {
  assert.deepEqual(gate.probe.base.scenes, [0, 163]);
  assert.deepEqual(gate.probe.base.banks, []);
  assert.deepEqual(gate.probe.buySet.scenes, [0, 48, 163]);
  assert.deepEqual(gate.probe.buySet.banks, []);
  assert.deepEqual(gate.probe.buySetEndOpen.scenes, [0, 48, 163]);
  assert.deepEqual(gate.probe.buySetEndOpen.banks, [459]);
});

test('rop4 buygate probe reaches zero endings in every variant', () => {
  assert.deepEqual(gate.endingScenes, [], 'no ending scene is statically reachable at all');
  const graph = JSON.parse(fs.readFileSync(graphFile, 'utf8'));
  assert.deepEqual(graph.combined, [0, 48, 163]);
  for (const variant of [gate.probe.base, gate.probe.buySet, gate.probe.buySetEndOpen]) {
    for (const s of variant.scenes) {
      assert.ok(!graph.endingScenesReachable.includes(s), `scene ${s} is not an ending scene`);
    }
  }
});

// ---- Section F: standing tallies do not move ----

test('rop4 buygate tallies: closure 60/95/14, static fixpoint 134/95/29', () => {
  const closure = JSON.parse(fs.readFileSync(closureFile, 'utf8'));
  assert.equal(closure.sceneCount, 60);
  assert.equal(closure.bankCount, 95);
  assert.equal(closure.endingHitCount, 14);
  const reach2 = JSON.parse(fs.readFileSync(reach2File, 'utf8'));
  assert.equal(reach2.restated.scenes.length, 134);
  assert.equal(reach2.restated.bankCount, 95);
  assert.equal(reach2.restated.endingsHitCount, 29);
  assert.equal(reach2.restated.newlyReachedEndingsCount, 15);
});

// ---- Section G: cond 0 now matches the native (the divergence is fixed) ----

test('rop4 buygate: cond 0 operand n tests bit n-1 of gd+0x1847 (GetBuyItem(2, op-1) @0x8bbec)', () => {
  const session = freshSession(721);
  // Shipped state: cleared flags -> every operand false.
  assert.equal(cond(session, 0, [0]), false);
  assert.equal(cond(session, 0, [1]), false);
  assert.equal(cond(session, 0, [2]), false);
  // The native passes r1 = 2 (@0x8bbe0, `02 10 a0 e3`) as GetBuyItem's BANK id and
  // r2 = operand-1 (`sub r2,r2,#1 @0x8bbdc`, live) as the bit index into
  // `GetBitSwitch(gd+0x1847, idx) @0x9144c/@0x8fefc`: operand 1 reads bit 0
  // (buyItems[0]) and operand 2 reads bit 1 (buyItems[1]). A previous revision
  // of this test pinned "every nonzero operand reads slot 2" on the belief that
  // the `sub` was dead; the real onCondition under unicorn (rop4-vm-cpu.py
  // condfuzz, buy byte 0/1/2/3 x operands 0..3) disagrees.
  session.game.buyItems = [1, 0];
  assert.equal(cond(session, 0, [1]), true, 'operand 1 reads bit 0');
  assert.equal(cond(session, 0, [2]), false, 'bit 1 clear -> operand 2 false');
  session.game.buyItems = [0, 1];
  assert.equal(cond(session, 0, [1]), false, 'bit 0 clear -> operand 1 false');
  assert.equal(cond(session, 0, [2]), true, 'operand 2 reads bit 1');
  // Scene-0's C0 arms therefore test two different purchase bits (F1 / F1 / F0).
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-charhub-touch.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-charhub-touch", async () => {
/** RoP4 CharMenu HUB (2,4) touch — tests/rop4-charhub-touch.test.js.
 *
 *  Taps every component of `CharMenu::onReleasedComponent @0x507cc` against
 *  `src/packs/rop4/legacy-v1/ui/charhub.js` and asserts its target / locked popup / back.
 *  The 19 table slots (@0x507fc = addls @0x507f4 + 8, PC+8 applied; +4 slot
 *  @0x507f8 is the DEFAULT) are re-decoded FROM THE BINARY in this file —
 *  the machine's arm map must match slot-for-slot, and the DEFAULT @0x50854
 *  is proven to be a bare `ldmfd` return (word e8bd81f0).
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const P4BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const u32 = (va) => P4BIN.readUInt32LE(va);
const hx = (n) => `0x${n.toString(16)}`;
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};

const WANT_ARMS = {
  5: 0x508a0, 6: 0x508d0, 7: 0x508dc, 8: 0x50848, 9: 0x508e8, 10: 0x5094c,
  11: 0x509a8, 12: 0x508e8, 13: 0x50854, 14: 0x50854, 15: 0x50854, 16: 0x50854,
  17: 0x50854, 18: 0x50854, 19: 0x50854, 20: 0x50854, 21: 0x50854, 22: 0x50854, 23: 0x50858,
};

test('charhub touch: PC+8 table @0x507fc — every one of the 19 slot arms matches the binary', () => {
  assert.equal(u32(0x507ec), 0xe2413005, 'sub r3,r1,#5 @0x507ec');
  assert.equal(u32(0x507f0), 0xe3530012, 'cmp r3,#0x12 @0x507f0 (comps 5..23)');
  assert.equal(u32(0x507f4) >>> 8, 0x908ff1, 'addls pc,pc,r3,lsl#2 @0x507f4');
  assert.equal(ROP4_CHARHUB_TOUCH_ROP4.tableBase, 0x507f4 + 8, 'base = addls+8 (PC+8 applied)');
  assert.equal(branchTarget(0x507f8), 0x50854, '+4 fall-through slot is the DEFAULT -> @0x50854 (never case 0)');
  assert.equal(u32(0x50854), 0xe8bd81f0, 'DEFAULT body is a bare ldmfd return (no-op)');
  for (let comp = 5; comp <= 23; comp += 1) {
    const slot = 0x507fc + (comp - 5) * 4;
    assert.equal(branchTarget(slot), WANT_ARMS[comp], `comp ${comp} slot @${hx(slot)}`);
  }
  // The nine prolist slot comps (0xd prop_list .. 0x16 prolist9) are in-table
  // but every arm is the DEFAULT return — display cells, never buttons.
  for (let comp = 13; comp <= 22; comp += 1) assert.equal(WANT_ARMS[comp], 0x50854);
});

const ALL = [1, 1, 1, 1, 1, 1, 1, 1, 1];
const CODES9 = [0, 1, 2, 3, 4, 5, 6, 7, 8];

test('charhub touch: comps 5/6/7 route to the SIBLING collection frames (5,7)/(5,8)/(5,9)', () => {
  const hub = createRoP4CharHub({ bank: ALL, charCodes: CODES9, profileReader: () => 1 });
  assert.deepEqual({ verb: 5, frame: 5, sub: 7 }, (() => { const r = hub.press(5); return { verb: r.verb, frame: r.frame, sub: r.sub }; })(), 'comp 5 -> Keyword (5,7)');
  const r5 = hub.press(5);
  assert.equal(r5.action, 'nav');
  assert.match(r5.via, /mov r0,#5 \/ @508a4 mov r1,#7 -> ChangeFrame\(5,7\) @508a8/);
  const r6 = hub.press(6);
  assert.deepEqual([r6.verb, r6.frame, r6.sub], [5, 5, 8], 'comp 6 -> ColEnd gallery (5,8)');
  const r7 = hub.press(7);
  assert.deepEqual([r7.verb, r7.frame, r7.sub], [5, 5, 9], 'comp 7 -> Mission (5,9)');
});

test('charhub touch: every nav target is a NATIVE frame of the frame host (no placeholder landing any more)', () => {
  // The five hub targets (CharMenu::onReleasedComponent @0x507cc arms: ChangeFrame(5, 7..9) @0x508a0.., ClosePage ChangeFrame(2, 0x11) @0x4fd64,
  // ChangeFrame(2, 5) @0x506bc) are ported frames now - src/ui/rop4/frames/{keyword,colend,mission,costume,profilebase}.js, each replayed against
  // the shipped frame under Unicorn (tests/rop4-parity-notebook-*.test.js) and mounted by src/ui/rop4/frontmount.js - so the old
  // landing='placeholder' / absentInPort claims ("frame ABSENT in the port") pinned a state the binary does not have.
  const hub = createRoP4CharHub({ bank: ALL, charCodes: CODES9, profileReader: () => 1 });
  const cases = [[5, '5,7', 'Keyword'], [6, '5,8', 'ColEnd'], [7, '5,9', 'Mission'], [8, '2,17', 'CostumePageList'], [9, '2,5', 'ProfileBase']];
  for (const [comp, key, frame] of cases) {
    const r = hub.press(comp);
    assert.equal(r.landing, 'native-frame', `comp ${comp} lands on a native frame`);
    assert.equal(r.nativeFrame, frame);
    assert.equal(r.absentInPort, undefined, `comp ${comp}: nothing is absent in the port`);
    assert.equal(ROP4_CHARHUB_LANDINGS_ROP4[key].nativeFrame, frame);
    assert.match(ROP4_CHARHUB_LANDINGS_ROP4[key].module, /^src\/ui\/rop4\/frames\/[a-z]+\.js$/);
  }
});

test('charhub touch: comp 8 pushes (2,17) via ClosePage @0x4fd64', () => {
  const hub = createRoP4CharHub({ bank: ALL, charCodes: CODES9 });
  const r = hub.press(8);
  assert.deepEqual([r.verb, r.frame, r.sub], [2, 2, 17], 'ChangeFrame(2,17) verb 2 (push)');
  assert.match(r.via, /ClosePage @4fd64 mov r0,#2 \/ @4fd68 mov r1,#0x11/);
});

test('charhub touch: comps 9/12 are the READER gate — nonzero -> (2,5), zero -> locked popup @0x4fd80', () => {
  const pass = createRoP4CharHub({ bank: ALL, charCodes: CODES9, profileReader: () => 3 });
  for (const comp of [9, 12]) {
    const r = pass.press(comp);
    assert.deepEqual([r.action, r.verb, r.frame, r.sub], ['nav', 2, 2, 5], `comp ${comp} with profiles -> ProfileBase (2,5) @0x4fd10`);
    assert.match(r.via, /GetCountEnableProfile @908f0 = 3/);
  }
  const shut = createRoP4CharHub({ bank: ALL, charCodes: CODES9, profileReader: () => 0 });
  for (const comp of [9, 12]) {
    const r = shut.press(comp);
    assert.equal(r.action, 'locked-popup', `comp ${comp} with zero profiles -> the locked popup (state, not a dead button)`);
    assert.equal(r.popup, ROP4_CHARHUB_LOCKED_POPUP_ROP4.popup);
    assert.match(r.via, /@50904 @0x908f0 == 0 -> CM_PopupState\(1\) @0x4fd80/);
  }
  assert.equal(shut.snapshot().popup, 'charhub-profile-locked', 'popup is armed STATE');
  shut.closePopup();
  assert.equal(shut.snapshot().popup, null, 'dismissed — the reader will decide again next press');
  assert.throws(() => createRoP4CharHub({ bank: ALL, charCodes: CODES9, profileReader: () => -1 }).press(9), /non-negative int/, 'a broken reader fails closed at the press, like the native bl-site consumer');
});

test('charhub touch: arrows 10/11 page next/prev over PERMITTED slots only (UI_ChangeCharacter @0x5075c)', () => {
  const bank = [1, 0, 1, 1, 1, 1, 1, 1, 1]; // slot 1 locked (bank byte decides)
  const codes = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]; // 2 pages (9 + 3)
  const hub = createRoP4CharHub({ bank, charCodes: codes, profileReader: () => 1 });
  assert.deepEqual({ ...hub.snapshot() }, { page: 0, selection: 0, popup: null, enableCount: 10 },
    '10 permitted of 12 rows: bank[1] locks BOTH pages (GetCountEnableChar folds to the same count)');
  const next = hub.press(10);
  assert.deepEqual([next.action, next.direction, next.selection, next.page], ['page', 'next', 2, 0], 'skips the LOCKED slot 1');
  assert.match(next.via, /@0xab980\(8\).*UI_ChangeCharacter @5075c/, 'comp 10 -> bl @0xab980(8) @0x50954');
  for (let i = 0; i < 6; i += 1) hub.press(10);
  assert.equal(hub.snapshot().selection, 8, 'walks the rest of page 0');
  const pageJump = hub.press(10);
  assert.deepEqual([pageJump.selection, pageJump.page], [9, 1], 'past row 9 the band pages (page = floor(sel/9))');
  const skipLocked = hub.press(10);
  assert.deepEqual([skipLocked.selection, skipLocked.page], [11, 1], 'the locked slot-1 row is skipped on page 2 too');
  const edgeNext = hub.press(10);
  assert.equal(edgeNext.moved, false, 'clamped at the last permitted char (no invented wrap)');
  const prev1 = hub.press(11);
  assert.deepEqual([prev1.direction, prev1.selection, prev1.page], ['prev', 9, 1], 'comp 11 -> @0xab980(4) @0x509b0 prev, past the lock');
  const prev2 = hub.press(11);
  assert.deepEqual([prev2.selection, prev2.page], [8, 0], 'pages back below row 0');
});

test('charhub touch: comp 0x17 pops back to the title — both (3,0)/(3,2) arms are verb 3', () => {
  const hub = createRoP4CharHub({ bank: ALL, charCodes: CODES9 });
  const r = hub.press(0x17);
  assert.equal(r.action, 'back');
  assert.equal(r.verb, 3, 'ChangeFrame(3,*) is ReturnFrame (POP) @0x4a138 — back to the title');
  assert.deepEqual(r.changeFrame, [3, 0], 'cmp r1,#0 @0x4fd28 equal -> (3,0) @0x4fd30');
  const r2 = hub.press(0x17, { fromSecondState: true });
  assert.deepEqual(r2.changeFrame, [3, 2], 'not-equal -> (3,2) @0x4fd3c/@0x4fd40');
  assert.deepEqual([r.arms.eq.changeFrame, r.arms.ne.changeFrame], [[3, 0], [3, 2]], 'both binary arms recorded (tails b ChangeFrame @0x97bc8)');
  assert.match(r.via, /@50858 arm -> bl @4fbd8/);
  assert.match(r.lands, /title/);
});

test('charhub touch: slot comps 0xd..0x16 and out-of-window comps are the DEFAULT no-op @0x50854', () => {
  const hub = createRoP4CharHub({ bank: ALL, charCodes: CODES9 });
  for (let comp = 0xd; comp <= 0x16; comp += 1) {
    const r = hub.press(comp);
    assert.equal(r.action, 'inert', `prolist comp 0x${comp.toString(16)} is inert`);
    assert.match(r.via, /-> @50854/, 'table slot branches to the DEFAULT return');
  }
  for (const comp of [0, 2, 3, 4, 24, 99]) {
    const r = hub.press(comp);
    assert.equal(r.action, 'inert', `comp ${comp} is out of the 5..23 window`);
    assert.match(r.via, /DEFAULT slot @507f8 -> @50854/);
  }
  assert.equal(hub.press(null).action, 'inert', 'a non-integer comp id is the DEFAULT too');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-cond0.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-cond0", async () => {
/** GAME-PACK 4 (RoP4) cond 0 — native single-bit rule vs the port's per-operand split.
 *
 * RED-BY-DESIGN (fails against today's `src/`; DO NOT run in a shared lane
 * while red — a pack-1 chain is mid-run and any red lane output poisons it).
 * Run only in isolation AFTER the freeze lifts, or not at all until the
 * integrator lands the patch pinned in `.analysis/rop4/spec-vm/cond0.md`.
 *
 * Native rule, re-derived from `libroomofprey4.arm32` (not trusted prose):
 * - `EventMgr::onCondition @0x8ba6c`, `cmp r1,#0x12 @0x8ba84`,
 *   `addls pc,pc,r1,lsl#2 @0x8ba88`, table @0x8ba90; out-of-range DEFAULT in
 *   the SEPARATE addls+4 slot @0x8ba8c -> @0x8bb00. Case-0 slot @0x8ba90 ->
 *   @0x8bbc4. Case 0 is NOT the default.
 * - Handler @0x8bbc4: `mov r1,#1 @0x8bbc4` (GetCondByteToken WIDTH, not a slot),
 *   `bl @0x88d0c`, `ldrb r2,[r5,#0xcc] @0x8bbcc` (u8 operand), `cmp r2,#0`,
 *   `beq @0x8bb00` (operand 0 -> hard-false epilogue `mov r0,#0`), then
 *   `sub r2,r2,#1 @0x8bbdc` and `mov r1,#2 @0x8bbe0` (bytes `02 10 a0 e3`):
 *   r1 = 2 is GetBuyItem's FIRST argument (the bank id), r2 = operand-1 is its
 *   SECOND argument (the s16 bit index) — r2 is untouched between @0x8bbdc and
 *   `bl GetBuyItem @0x8bbec`. (An earlier revision of this file called the
 *   `sub` dead; the unicorn run of the real onCondition shows operands 1 and 2
 *   test different bits — rop4-vm-cpu.py condfuzz.)
 * - `GameData::GetBuyItem @0x91404` serves three 1-bit banks via
 *   `GetBitSwitch @0x8fefc` (bit `idx&7` of byte `idx>>3`, LSB first): id 0 ->
 *   gd+0x1845 (@0x91434), id 1 -> gd+0x1846 (@0x91464), id 2 -> gd+0x1847
 *   (@0x9144c); anything else returns -1.
 * Net: operand 0 -> false; operand n >= 1 -> bit (n-1) of gd+0x1847 == 1.
 * Port `buyItems[0]/[1]` = bits 0/1 of that byte (corpus domain {1,2}).
 *
 * Corpus: 6 cond-0 sites, domain {1,2}, scenes {0,48} only (see buygate.md).
 * Scene-0 C0 `ff03030301fe0201fe010100` decodes to `c0[2] F1 / c0[1] F1 / F0`.
 */


const fixtureFile = fileURLToPath(new URL('./fixtures/rop4-cond0/cond0.json', __TESTS_URL));
const fixture = JSON.parse(fs.readFileSync(fixtureFile, 'utf8'));

const H = (hex) => Uint8Array.from(Buffer.from(hex, 'hex'));

function synthMap(id) {
  return {
    id, imageId: 0, doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex: '11' }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
    strings: { count: 0, entries: [] },
  };
}

function freshSession(id = 730) {
  const session = new RoP4GameSession({
    maps: [synthMap(id)], sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 }, clearCount: 0,
  });
  session.loadMap(id);
  return session;
}

const cond = (session, code, ops) => session.evaluateCondition(
  { code, operands: Uint8Array.from(ops), offset: 0 }, 0,
);

// ---- Green anchor: what the red tests act on (passes both ways) ----

test('rop4 cond0 anchor: scene-0 C0 is c0(2)->F1, c0(1)->F1, default F0', () => {
  const nodes = parseRoP4ConditionChunk(H('ff03030301fe0201fe010100'), 2, {});
  const fmt = (ns) => ns.map((n) => (n.kind === 'cond'
    ? `c${n.code}[${Array.from(n.operands)}]` : `F${n.id}`)).join(' ');
  assert.deepEqual(nodes[0].branches.map(fmt), fixture.scene0Arms);
});

// ---- Green controls: operand 0 is false under both rules ----

test('rop4 cond0 control: operand 0 is false in every flag state', () => {
  for (const state of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
    const session = freshSession(731);
    session.game.buyItems = [...state];
    assert.equal(cond(session, 0, [0]), false, `operand 0 with ${state}`);
  }
});

// ---- operand n reads bit n-1 of gd+0x1847 (unicorn-verified) ----

test('rop4 cond0 NATIVE: cond0(1) with buyItems [1,0] is TRUE, cond0(2) FALSE (bit 0 set)', () => {
  const session = freshSession(732);
  session.game.buyItems = [1, 0];
  assert.equal(cond(session, 0, [1]), true);
  assert.equal(cond(session, 0, [2]), false);
});

test('rop4 cond0 NATIVE: cond0(1) with buyItems [0,1] is FALSE, cond0(2) TRUE (bit 1 set)', () => {
  const session = freshSession(733);
  session.game.buyItems = [0, 1];
  assert.equal(cond(session, 0, [1]), false);
  assert.equal(cond(session, 0, [2]), true);
});

// ---- each operand follows its OWN bit; bits past the modelled two read 0 ----

test('rop4 cond0 NATIVE: operands 1 and 2 follow their own bits (GetBitSwitch(gd+0x1847, op-1))', () => {
  for (const [state, want1, want2] of [[[1, 0], true, false], [[0, 1], false, true], [[1, 1], true, true], [[0, 0], false, false]]) {
    const session = freshSession(734);
    session.game.buyItems = [...state];
    assert.equal(cond(session, 0, [1]), want1, `operand 1 with buyItems ${state}`);
    assert.equal(cond(session, 0, [2]), want2, `operand 2 with buyItems ${state}`);
    assert.equal(cond(session, 0, [3]), false, `operand 3 (bit 2) has no in-port writer: ${state}`);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-content-catalogs.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-content-catalogs", async () => {
/** GAME-PACK 4 (RoP4) content-catalog proofs (node only — no browser, no images).
 *
 * Oracles: the RAW catalog records `df<1582+i>_0` under
 * `.analysis/rop4/analysis/records/` (sha256 = `.analysis/rop4/assets/manifest.json`),
 * the independent re-parse (`.analysis/rop4/spec-content/csv_scan.py` +
 * `records-verify.json` + `csv_scan.out`) and the native setters
 * (CSVData::LoadCsvData @0x4f8bc, Set_* @0x4e220..0x4f110, Set_Text @0x4e4f0).
 *
 * Proves: 13/13 declared catalogs present (a missing record is a FAILURE,
 * never a silent skip), every catalog exact-EOF across its whole record at
 * the physical row count, the ItemMergedata header-133-vs-38-rows quirk from
 * both sides, measured counts vs the PORT_PLAN §7 expectations, four
 * byte-exact spot checks spanning catalogs (raw hex vs decoded fields, incl.
 * a Korean string), and that the served `public/assets4/content.json` bundle
 * is identical to a fresh decode while exposing the assets2/assets3 loader
 * shape (itemById/keywordById/charById + title/categoryLabel/dsc/hint endings).
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const R4REC = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');
const R4MAN = path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json');
const BUNDLE = path.join(ROOT, 'public', 'assets4', 'content.json');
const FIXTURE = path.join(ROOT, 'tests', 'fixtures', 'rop4-content', 'spot-checks.json');

const manifest = JSON.parse(fs.readFileSync(R4MAN, 'utf8'));
const byname = new Map(manifest.records.filter((r) => r.name).map((r) => [r.name, r]));

/** Declared catalog without its record is a FAILURE — no skip path exists. */
function readRecord(name) {
  const rec = byname.get(name);
  assert.ok(rec, `${name} is not in the RoP4 manifest although pack 4 declares it`);
  const prefix = String(rec.index).padStart(4, '0');
  const file = fs.readdirSync(R4REC).find((f) => f.startsWith(`${prefix}-`));
  assert.ok(file, `${name} (index ${rec.index}) has no record file although the RoP4 corpus declares it`);
  const raw = new Uint8Array(fs.readFileSync(path.join(R4REC, file)));
  assert.equal(
    crypto.createHash('sha256').update(raw).digest('hex'),
    rec.sha256,
    `${name} sha256 matches the manifest`,
  );
  return raw;
}

const hexOf = (u8) => Buffer.from(u8).toString('hex');
const GROUPS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const recordName = (g) => `df${1582 + g}_0`;
const physicalRows = (g) => (g === 1 ? ROP4_MERGE_PHYSICAL_ROWS : ROP4_EXPECTED_HEADER[g]);

function decodeAll() {
  return GROUPS.map((g) => decodeRoP4Catalog(readRecord(recordName(g)), g, {
    ...(g === 1 ? { rowCount: ROP4_MERGE_PHYSICAL_ROWS } : {}),
  }));
}

/* ------------------------- presence + exact-EOF -------------------------- */

test('RoP4 catalogs: all 13 declared records present, sha256 = manifest', () => {
  assert.equal(ROP4_SETTERS.length, 13);
  for (const g of GROUPS) {
    const raw = readRecord(recordName(g)); // throws = FAILURE, never a skip
    assert.ok(raw.length > 2, `${recordName(g)} non-empty`);
  }
});

test('RoP4 catalogs: every group exact-EOF across its whole record', () => {
  const expectBytes = {
    0: 7483, 1: 306, 2: 104, 3: 237, 4: 6712, 5: 20731, 6: 4573,
    7: 1176, 8: 6040, 9: 956, 10: 3545, 11: 398, 12: 1934,
  };
  for (const g of GROUPS) {
    const d = decodeRoP4Catalog(readRecord(recordName(g)), g, { rowCount: physicalRows(g) });
    assert.equal(d.headerCount, ROP4_EXPECTED_HEADER[g], `csv${g} header count`);
    assert.equal(d.rowsParsed, ROP4_EXPECTED_ROWS[g], `csv${g} physical rows`);
    assert.equal(d.byteLength, expectBytes[g], `csv${g} record size`);
    assert.equal(d.exactEof, true, `csv${g} exact EOF`);
  }
});

test('RoP4 merge quirk: header 133 is capacity, 38 rows are physical (both sides)', () => {
  const raw = readRecord('df1583_0');
  assert.equal(raw[0] | (raw[1] << 8), 133, 'header declares 133');
  // Walking all 133 header rows overruns the 306 B file — the shipped parser's
  // heap read is real; the port must NOT reproduce it.
  assert.throws(() => decodeRoP4Catalog(raw, 1), /past EOF/, '133-row walk overruns');
  // The 38 physical rows reach exact EOF.
  const d = decodeRoP4Catalog(raw, 1, { rowCount: 38 });
  assert.equal(d.rowsParsed, 38);
  assert.equal(d.byteLength, 306);
  assert.equal(d.exactEof, true);
  // Row 0 is the direct-index proof: mix code bytes address merge rows as ids.
  assert.deepEqual(
    [raw[2] | (raw[3] << 8), raw[4] | (raw[5] << 8), raw[6] | (raw[7] << 8), raw[8] | (raw[9] << 8) << 16 >> 16],
    [1, 2, 4, -1],
    'merge row 0 = [in0 1][in1 2][result0 4][result1 -1]',
  );
});

/* ---------------------- measured counts vs the plan ---------------------- */

test('RoP4 catalogs: measured counts vs PORT_PLAN §7 (measurement wins)', () => {
  const built = buildRoP4Content(decodeAll());
  const c = built.counts;
  // Plan: "182/133/17 items, 200 keywords, 9 chars, 75 rooms, 24 missions,
  // 54 costumes, 22 route-selects, 262 timeline rows, 94 goals" (+40 endings,
  // 80 profiles per §0/§3).
  assert.equal(c.items, 182, 'ItemUseData 182 agrees');
  assert.equal(c.recipesCapacity, 133, 'merge header capacity 133 agrees');
  assert.equal(c.recipes, 38, 'DISAGREEMENT (plan wrong as a file census): only 38 merge rows physically present');
  assert.equal(c.disassembly, 17, 'ItemDisassemble 17 agrees (11 real + 6 all--1 padding)');
  assert.equal(c.keywords, 200, 'Keyword 200 agrees');
  assert.equal(c.chars, 9, 'CharData 9 agrees');
  assert.equal(c.profiles, 80, 'CharListData 80 agrees');
  assert.equal(c.endings, 40, 'Ending 40 agrees');
  assert.equal(c.rooms, 75, 'Room 75 agrees');
  assert.equal(c.missions, 24, 'Mission 24 agrees');
  assert.equal(c.costumes, 54, 'Costume 54 agrees (9 chars x 6)');
  assert.equal(c.routeSelect, 22, 'RouteSel 22 agrees');
  assert.equal(c.timeline, 262, 'TimeLine 262 agrees');
  assert.equal(c.goals, 94, 'Goal 94 agrees');
  // Semantic cross-checks from the disassembly (spec.md §2/§5).
  assert.ok(built.recipes.every((r) => r.reachable), 'no RoP2 recipe-27 class dead row: all 38 merge rows reachable');
  assert.ok(itemsMixBounded(built), 'every ItemUseData mix code <= 37');
  assert.ok(built.disassembly.filter((d) => !d.padding).every((d) => d.parentItem !== null), '11 real disasm rows 1:1 with parents');
  assert.equal(built.costumes.length, built.chars.length * 6, 'costumes = chars x 6');
});

function itemsMixBounded(built) {
  return built.items.every((it) => it.mix.every((m) => m < 0 || m <= 37));
}

/* ------------------------- byte-exact spot checks ------------------------ */

test('RoP4 catalogs: four byte-exact spot checks incl. a Korean string', () => {
  const spots = JSON.parse(fs.readFileSync(FIXTURE, 'utf8')).spotChecks;
  assert.equal(spots.length, 4);

  // S1 csv0 row 0: the id-0 ERROR placeholder (Korean dsc = UTF-16BE-bank era
  // note: catalog text itself is CP949 len-prefixed, NOT UTF-16BE — only the
  // t_en/t_ko font banks are UTF-16).
  const raw0 = readRecord('df1582_0');
  const s1 = spots[0];
  assert.equal(hexOf(raw0.slice(s1.offset, s1.offset + 43)), s1.hex, 'S1 raw row hex');
  const d0 = decodeRoP4Catalog(raw0, 0, { rowCount: 182 });
  const r0 = d0.rows[0];
  assert.deepEqual(r0.filter((f) => f[0] === 'b').map((f) => (f[1] > 127 ? f[1] - 256 : f[1])), [-1, -1, -1, -1, -1]);
  const t0 = r0.filter((f) => f[0] === 't');
  assert.equal(t0[0][1], s1.expect.name);
  assert.equal(t0[1][1], s1.expect.dsc, 'S1 Korean dsc decodes from CP949 bytes');
  assert.equal(t0[1][3], 'b3cab4c220bdbac5a9b8b3c6aeb8a620c0dfb8f820bde8c0bbb0cdc0ccbfa9');

  // S2 csv1 row 0: s16 recipe [1,2,4,-1].
  const raw1 = readRecord('df1583_0');
  const s2 = spots[1];
  assert.equal(hexOf(raw1.slice(s2.offset, s2.offset + 8)), s2.hex, 'S2 raw row hex');
  const built = buildRoP4Content(decodeAll());
  assert.deepEqual(
    [built.recipes[0].in0, built.recipes[0].in1, built.recipes[0].result0, built.recipes[0].result1],
    [s2.expect.in0, s2.expect.in1, s2.expect.result0, s2.expect.result1],
  );

  // S3 csv5 row 0: keyword header bytes + Korean subject head.
  const raw5 = readRecord('df1587_0');
  const s3 = spots[2];
  assert.equal(hexOf(raw5.slice(s3.offset, s3.offset + 6)), s3.prefixHex, 'S3 raw header bytes [tab flagA roomIdx flagB imgIdx subjLen]');
  const kw0 = built.keywords[0];
  assert.equal(kw0.tab, s3.expect.tab);
  assert.equal(kw0.flagA, s3.expect.flagA);
  assert.equal(kw0.roomIdx, s3.expect.roomIdx);
  assert.equal(kw0.flagB, s3.expect.flagB);
  assert.equal(kw0.imgIdx, s3.expect.imgIdx);
  assert.ok(kw0.subject.startsWith(s3.expect.subject), 'S3 Korean subject head');

  // S4 csv6 row 36: the type-2 true end — ASCII title, 없엉 hint -> null, scene 203.
  const raw6 = readRecord('df1588_0');
  const s4 = spots[3];
  assert.equal(hexOf(raw6.slice(s4.offset, s4.offset + 107)), s4.hex, 'S4 raw row hex');
  const e36 = built.endings[36];
  assert.equal(e36.type, s4.expect.type, 'type 2 = the SetSwitchEnd special case');
  assert.equal(e36.category, s4.expect.category);
  assert.equal(e36.title, s4.expect.title);
  assert.equal(e36.hint, s4.expect.hint, '없엉 literal normalizes to null');
  assert.equal(e36.scene, s4.expect.scene);
});

/* ------------------- served bundle shape (assets2/assets3) --------------- */

test('RoP4 bundle: public/assets4/content.json is a fresh decode, assets2/3 shape', () => {
  assert.ok(fs.existsSync(BUNDLE), 'served bundle exists inside owned public/assets4');
  const served = JSON.parse(fs.readFileSync(BUNDLE, 'utf8'));
  assert.equal(served.format, ROP4_CATALOG_FORMAT, 'format mirrors roomofprey{2,3}-content-v1');
  assert.equal(served.schemaVersion, 1);
  const fresh = wrapRoP4Bundle(buildRoP4Content(decodeAll()));
  for (const k of ['items', 'recipes', 'disassembly', 'keywords', 'chars', 'profiles', 'endings', 'timeline', 'rooms', 'goals', 'missions', 'routeSelect', 'costumes']) {
    assert.deepEqual(served[k], fresh[k], `served ${k} == fresh decode`);
  }
  assert.deepEqual(served.counts, fresh.counts);
  // Loader exposes the itemById/keywordById/charById maps every browser case expects.
  const content = loadRoP4Content(served);
  assert.equal(content.itemById.size, 182);
  assert.equal(content.keywordById.size, 200);
  assert.equal(content.charById.size, 9);
  assert.equal(content.endingById.size, 40);
  assert.equal(content.roomById.size, 75);
  assert.equal(getRoP4Item(content, 0).name, 'ERROR');
  // Endings carry title/categoryLabel/dsc/hint (RoP2's title/outline/dsc role).
  const e0 = content.endingById.get(0);
  assert.ok(typeof e0.title === 'string' && typeof e0.dsc === 'string');
  assert.ok(typeof e0.categoryLabel === 'string' && ('hint' in e0) && Number.isInteger(e0.scene));
  // Combine/disassemble paths mirror the rop2 loader semantics.
  const cand = mixCandidates(content, 6); // item 6 (파이프) lists mix [1,2,-1,-1]
  assert.ok(cand.length >= 1 && Number.isInteger(cand[0].partner));
  assert.ok(enabledKeywordIds(content, 1).length > 0, 'tab-1 keywords exist');
  assert.ok(keywordsByTab(content).has(0), 'tab 0 present');
  assert.ok(enabledProfileIds(content, 0).length === 43, 'char-0 profile count is data-exact (43)');
  const dis = builtDis(content);
  assert.ok(dis, 'item 5 (너트 파이프, disAsm 0) disassembles');
});

function builtDis(content) {
  return disassemblyOutputs(content, 5);
}

test('RoP4 catalogs fail closed: truncation, residue and bad shapes throw', () => {
  const raw = readRecord('df1582_0');
  assert.throws(() => decodeRoP4Catalog(raw.slice(0, raw.length - 100), 0, { rowCount: 182 }), /past EOF/);
  const padded = new Uint8Array(raw.length + 1);
  padded.set(raw, 0);
  assert.throws(() => decodeRoP4Catalog(padded, 0, { rowCount: 182 }), /residue 1/);
  assert.throws(() => decodeRoP4Catalog(new Uint8Array(0), 0), /too short/);
  assert.throws(() => decodeRoP4Catalog(raw, 13), RangeError, 'unknown group');
  assert.throws(() => loadRoP4Content({}), /unexpected content\.json/);
  assert.throws(() => buildRoP4Content({}), /csv0.*missing|missing/, 'missing group is a FAILURE');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-cutin-host.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-cutin-host", async () => {
/** [P4-C30] The op64 cut-in on the live page (startRoP4 on the DOM stub, B-S09): the event frame draws the picture while the VM owns the
 *  park (vm-rop4 op 64 + tickCutin), one native frame per hand-driven pump step (`surfaceTick(1)`; the page's own game pump is not
 *  started here).
 *
 *  The original under unicorn (B-S09 design Appendix B): the shipped game booted to the free-roam room of scene 163 (the room this page
 *  continues into), the scene 6 F13 bytes `20(29,0,1,4) 64(1,5) 63(1,255,82) 18 73(2,83)` set with scene 6's strings and dispatched:
 *  op64 runs in f0; f0..f4 each draw the 0x96 dim over the playfield (0, 0, 360, 240) and df600_0 (240 x 240) at (180, 120), anchor
 *  0x12 (@0x8aa98, @0x83be4), +0x35c 5..1; in f5 the count ends (FreeCloseImage @0x87268) and op63 draws the same picture under its
 *  line. A skip key (or the TALK page's skip button) released before f2 ends it in f2 (MovieSkip -> InitTextBox; op63 bypassed, op18
 *  parks). An OK key or a tap on the playfield during the count changes nothing. A key hold 64(1,1) let go before f4 releases in f4.
 *
 *  One app instance per file (module state): the scenarios run in order on the same live game.
 */

globalThis.ImageData ??= class {
  constructor(w, h) { this.width = w; this.height = h; this.data = new Uint8ClampedArray(w * h * 4); }
};
// one `surfaceTick(1)` = one native frame: the page's own game pump interval would add frames between the steps
const nativeSetInterval = globalThis.setInterval;
globalThis.setInterval = (fn, ms, ...rest) => (String(fn).includes('rop4SurfaceTick')
  ? { ref() { return this; }, unref() { return this; } }
  : nativeSetInterval(fn, ms, ...rest));
const { bootHost, waitFor, ROOT } = await import("../../helpers/rop4-host-stub.js");
const { idleSlotSeed } = await import("../../helpers/rop4-idle-seed.js");

const env = await bootHost({ seed: await idleSlotSeed() });
const { canvas } = env;
const boot = () => env.boot();
const host = () => env.host();
const S6 = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'scenario.json'), 'utf8')).scenes.find((s) => s.id === 6);
// the scene 163 room's view (Scene::InitVar @0xa7a04: a 324 x 240 map on the 360 x 240 playfield), as tests/rop4-parity-dialogue.test.js
const VIEW = { s2: 0, s4: 0, s6: 360, s8: 240, viewX: 18, viewY: 0, viewW: 324, viewH: 240 };
const DIM = { op: 'fillA', rec: null, x: 0, y: 0, w: 360, h: 240, anchor: null, argb: 0x96000000 };
const PICTURE = { op: 'region', rec: 'df600_0', x: 180, y: 120, w: 240, h: 240, anchor: 0x12, argb: null };
const C_SKIP = '141d000104' + '400105' + '3f01ff52' + '12';
const C_HOLD = '141d000104' + '400101' + '12';
const C_F13 = '141d000104' + '400105' + '3f01ff52';

/** The bytes on the live room of scene 163 (its map record, this chunk, scene 6's strings): the entry chunk runs at once, op20 parks. */
function park(hex) {
  const s = boot().session;
  s.funcQueue.length = 0;
  if (s.wait !== null) s.wait = null;
  s.mapsById.set(163, {
    ...s.mapsById.get(163),
    functions: { count: 1, chunks: [{ id: 0, hex }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
    strings: S6.strings,
  });
  assert.equal(s.loadMap(163).wait, 'yield', 'the dispatch frame: op20');
}
function dispatchKey(type, k) {
  const ev = {
    type, key: k, code: k === '#' ? 'Digit3' : k, repeat: false, target: null, stopped: false, defaultPrevented: false,
    preventDefault() { this.defaultPrevented = true; },
    stopPropagation() { this.stopped = true; },
    stopImmediatePropagation() { this.stopped = true; },
  };
  for (const fn of [...(env.docListeners.get(type) ?? [])]) {
    if (ev.stopped) break;
    fn(ev);
  }
  return ev;
}
const event = () => host().surfaces().event;
const shown = (e) => [e.ops.filter((o) => o.op === 'fillA' && o.argb === 0x96000000).length, e.ops.filter((o) => o.rec === 'df600_0').length];
const fxOf = (mark) => boot().session.effects.slice(mark)
  .filter((e) => ['cutinShow', 'cutinFree', 'dialogue', 'effectImage'].includes(e?.type))
  .map((e) => [e.type, e.opcode ?? null, e.via ?? null]);
async function mounted() {
  await waitFor(() => canvas.dataset.rop4Event === 'cutin:64', 'the cut-in frame mounted', 5000);
}
/** op18's frame, then the script end: the event frame is down and the room idle. */
async function ended() {
  await waitFor(() => { host().surfaceTick(1); return canvas.dataset.rop4Event === undefined && boot().session.wait === null; }, 'the script ended', 5000);
}

test('setup: Continue lands at room idle in scene 163 (the room the original was run on)', async () => {
  await env.enterGame({ mode: 'load', slot: 1 });
  await waitFor(() => {
    if (canvas.dataset.rop4Phase === 'game') host()?.surfaceTick(1);
    return canvas.dataset.rop4Phase === 'game' && boot()?.session?.wait === null;
  }, 'room idle', 20000);
  assert.equal(boot().session.mapId, 163);
  assert.equal(canvas.dataset.rop4Event, undefined);
});

test('a counted cut-in ignores the OK key and a tap on the playfield; the skip key ends it at once and op63 is skipped (MovieSkip)', async () => {
  park(C_SKIP);
  host().surfaceTick(1); // f0: op64 parks
  assert.deepEqual([boot().session.wait, boot().session.cutin.left], ['cutin', 5]);
  await mounted();
  host().surfaceTick(1); // f1
  assert.deepEqual([event().op, event().lock, ...shown(event())], [64, 4, 1, 1]);
  const okUp = dispatchKey('keyup', 'Enter');
  assert.equal(okUp.defaultPrevented, true);
  assert.equal(canvas.dataset.rop4SoftkeyTap, 'keyup:Enter:mask0x10:cutin:ignored');
  canvas.firePointer('pointerdown', 200, 120);
  host().surfaceTick(1); // f2
  canvas.firePointer('pointerup', 200, 120);
  host().surfaceTick(1); // f3: the frame's Touch_Proc -> KeyReleased(0x10): nothing on a counted cut-in
  assert.deepEqual([boot().session.wait, boot().session.cutin.left, boot().session.cutin.flag], ['cutin', 2, 0], 'the count runs on');
  const mark = boot().session.effects.length;
  dispatchKey('keyup', '#');
  await waitFor(() => canvas.dataset.rop4Event === undefined, 'the frame closed', 5000);
  assert.deepEqual(fxOf(mark), [['cutinFree', 64, 'MovieSkip'], ['dialogue', 63, 'skip'], ['effectImage', 18, 'FreeAllSpr']]);
  await waitFor(() => String(canvas.dataset.rop4SoftkeyTap).endsWith(':released-cutin'), 'the skip lane published', 5000);
  await ended();
});

test('a key hold (64(1,1)) waits for the OK key; its release lets go and the next frame ends it (@0x86454 -> @0x86db0 -> @0x87268)', async () => {
  park(C_HOLD);
  host().surfaceTick(1);
  await mounted();
  for (let f = 1; f <= 3; f += 1) host().surfaceTick(1);
  assert.deepEqual([boot().session.wait, boot().session.cutin.flag, boot().session.cutin.left], ['cutin', 1, 0], 'held');
  assert.deepEqual([event().op, event().lock, event().flag, ...shown(event())], [64, 0, 1, 1, 1]);
  dispatchKey('keyup', 'Enter');
  assert.equal(canvas.dataset.rop4SoftkeyTap, 'keyup:Enter:mask0x10:cutin:hold-released');
  assert.equal(boot().session.cutin.flag, 0);
  const mark = boot().session.effects.length;
  host().surfaceTick(1); // the release frame: +0x35c 0 -> -1, FreeCloseImage, op18 parks
  assert.deepEqual(fxOf(mark), [['cutinFree', 64, 'FreeCloseImage'], ['effectImage', 18, 'FreeAllSpr']]);
  assert.equal(canvas.dataset.rop4Event, undefined, 'op18 is not a frame op: the frame closes in the release frame');
  await ended();
});

test('the TALK page\'s skip button ends a counted cut-in the same way (onReleasedComponent @0x86698 -> KeyReleased(0x40000))', async () => {
  park(C_SKIP);
  host().surfaceTick(1);
  await mounted();
  host().surfaceTick(1);
  const mark = boot().session.effects.length;
  canvas.firePointer('pointerdown', 381, 223);
  host().surfaceTick(1);
  canvas.firePointer('pointerup', 381, 223);
  host().surfaceTick(1); // the frame's Process takes the release before this frame's TickMovie ([A-01]: the skip lands in this frame)
  await waitFor(() => canvas.dataset.rop4Event === undefined, 'the frame closed', 5000);
  assert.deepEqual(fxOf(mark), [['cutinFree', 64, 'MovieSkip'], ['dialogue', 63, 'skip'], ['effectImage', 18, 'FreeAllSpr']]);
  await ended();
});

test('[A-01] a skip-button release latched before the expiry frame (+0x35c 1) is consumed before that frame\'s TickMovie: MovieSkip, op63 bypassed', async () => {
  // Native order (full game under unicorn, audit A-01): GameImpl::update @0x9969c dispatches the touch latches (virtual [vt+0x48]
  // @0x996ec) before SDKCanvas::paint -> EventMgr::PreRender `bl TickEvent` @0x8a958 -> TickMovie. A press before f4 and a release
  // before f5 over 64(1,5) therefore raises +0x7c5 (onReleasedComponent @0x86698 -> KeyReleased(0x40000)) while +0x35c is still 1:
  // f5 is MovieSkip(64) @0x86a78 -> op18, no picture, op63 bypassed - not the counted FreeCloseImage end with op63 shown.
  park(C_SKIP);
  host().surfaceTick(1); // f0: op64 parks
  await mounted();
  host().surfaceTick(1); // +0x35c 4
  host().surfaceTick(1); // 3
  host().surfaceTick(1); // 2
  assert.equal(boot().session.cutin.left, 2);
  canvas.firePointer('pointerdown', 381, 223);
  host().surfaceTick(1); // the press is taken; +0x35c 1
  assert.deepEqual([boot().session.wait, boot().session.cutin.left], ['cutin', 1]);
  canvas.firePointer('pointerup', 381, 223);
  const mark = boot().session.effects.length;
  host().surfaceTick(1); // the expiry frame: the release must reach this frame's TickMovie, not the next mount
  assert.deepEqual(fxOf(mark), [['cutinFree', 64, 'MovieSkip'], ['dialogue', 63, 'skip'], ['effectImage', 18, 'FreeAllSpr']]);
  assert.equal(boot().session.wait, 'yield', 'op18 parks; op63 was bypassed, not shown');
  assert.equal(canvas.dataset.rop4Event, undefined, 'the frame closes in the skip frame');
  await ended();
});

test('[A-01] a tap letting a key hold go releases in the same frame whose update takes it (Touch_Proc before TickMovie-64)', async () => {
  // Native (audit A-01 secondary run): the playfield tap's release reaches KeyReleased(0x10) in GameImpl::update, so +0x358 clears
  // (@0x86454) before that frame's TickMovie-64 counts +0x35c 0 -> -1 and releases (@0x86db0-@0x86dc0 -> @0x87268): one frame, not two.
  park(C_HOLD);
  host().surfaceTick(1);
  await mounted();
  host().surfaceTick(1);
  assert.deepEqual([boot().session.wait, boot().session.cutin.flag, boot().session.cutin.left], ['cutin', 1, 0], 'held');
  canvas.firePointer('pointerdown', 200, 120);
  host().surfaceTick(1); // the press is taken; still held
  assert.equal(boot().session.wait, 'cutin');
  canvas.firePointer('pointerup', 200, 120);
  const mark = boot().session.effects.length;
  host().surfaceTick(1); // the release frame itself ends the hold
  assert.deepEqual(fxOf(mark), [['cutinFree', 64, 'FreeCloseImage'], ['effectImage', 18, 'FreeAllSpr']]);
  assert.equal(boot().session.wait, 'yield', 'op18 parks in the release frame');
  assert.equal(canvas.dataset.rop4Event, undefined);
  await ended();
});

test('a counted cut-in (64(1,5)) is drawn from the frame that runs op64 for its 5 frames, as the original, then op63 takes the picture over', async () => {
  park(C_F13);
  host().surfaceTick(1); // f0: op64 parks; the frame starts fetching the picture
  assert.deepEqual([boot().session.wait, boot().session.cutin.left, boot().session.cutin.image], ['cutin', 5, 1]);
  host().surfaceTick(1);
  host().surfaceTick(1);
  assert.equal(boot().session.cutin.left, 5, 'the picture is not up yet: the pump holds the frame (and the count)');
  await mounted();
  const e0 = event();
  assert.deepEqual([e0.kind, e0.released, e0.op, e0.lock, e0.flag, e0.image], ['cutin', false, 64, 5, 0, 'df600_0']);
  assert.deepEqual(Object.fromEntries(Object.keys(VIEW).map((k) => [k, e0.view[k]])), VIEW);
  assert.deepEqual(e0.ops.filter((o) => o.argb === 0x96000000), [DIM], 'PreRender @0x8aa98-@0x8aacc');
  assert.deepEqual(e0.ops.filter((o) => o.rec === 'df600_0'), [PICTURE], 'DrawCloseUp @0x83bdc');
  const seen = [];
  for (let f = 1; f <= 5; f += 1) {
    host().surfaceTick(1);
    const e = event();
    seen.push([boot().session.wait, e.kind, e.op, e.lock, ...shown(e)]);
  }
  assert.deepEqual(seen, [
    ['cutin', 'cutin', 64, 4, 1, 1],
    ['cutin', 'cutin', 64, 3, 1, 1],
    ['cutin', 'cutin', 64, 2, 1, 1],
    ['cutin', 'cutin', 64, 1, 1, 1],
    ['dialogue', 'cutin', -1, 0, 1, 1], // f5: ended (FreeCloseImage); the frame keeps its last picture until op63's box is up
  ]);
  await waitFor(() => canvas.dataset.rop4Event === 'dialogue:63', 'op63 mounted on the same frame', 5000);
  host().surfaceTick(1);
  const e6 = event();
  assert.deepEqual([e6.kind, e6.op, e6.image, ...shown(e6)], ['dialogue', 63, 'df600_0', 1, 1]);
  assert.deepEqual(e6.ops.filter((o) => o.rec === 'df600_0'), [PICTURE], 'op63 draws it in the same place');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-cutin-paint.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-cutin-paint", async () => {
/** [P4-C30] The cut-in of op 64 on the event frame while the VM owns its park (B-S09). The VM counts +0x35c, holds +0x358 and takes the
 *  skip (vm-rop4 op 64 + tickCutin, frame-exact against TickMovie @0x86da4 / MovieSkip @0x86a78: tests/rop4-lastmile.test.js); the frame
 *  (src/ui/rop4/eventmgr.js startVmCutin / cutinSync / cutinRelease) draws the picture and hands its keys to the VM.
 *
 *  Replayed against the guest's own frames (tools/rop-audit/rop4-dialogue-cpu.py -> tests/fixtures/rop4-parity-dialogue/
 *  dialogue-vectors.json, scenarios op64-cutin [3, 10] and op64-key [3, 1]: the real EventMgr::onFunction + GameImpl::update /
 *  SDKCanvas::paint under unicorn) with the comparator of tests/rop4-parity-dialogue.test.js: the cells and the event frame's draw list,
 *  frame by frame. The vectors run onFunction between two frames, so their f0 is the VM's first tick after the park.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const V = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-dialogue', 'dialogue-vectors.json'), 'utf8'));
// Scene::InitVar @0xa7a04 view struct of the oracle's room (324x240 map on the 360x240 playfield), as tests/rop4-parity-dialogue.test.js
const VIEW = { s2: 0, s4: 0, s6: 360, s8: 240, viewX: 18, viewY: 0, viewW: 324, viewH: 240 };
const ROOM_FILLS = new Set(['0,0,400,240', '18,0,324,240', '0,0,18,240', '342,0,20,240', '360,0,40,240']);
const isRoomOp = (o) => (o.op === 'fillA' && o.x === 0 && o.y === 0 && o.w === 400 && o.h === 240)
  || (o.op === 'fill' && ROOM_FILLS.has(`${o.x},${o.y},${o.w},${o.h}`));
const ASSETS = nodeAssets();
const ENV = {
  lcd: { w: 400, h: 240 },
  def: (id) => ASSETS.def(id),
  container: (name, sub) => ASSETS.handle(name, sub),
  single: (id) => { const c = ASSETS.childData(`df${id}_0`, 0); return { rec: `df${id}_0`, child: null, w: c.w, h: c.h }; },
  costume: () => 0,
  charSet: () => 1,
  hero: () => 1,
  charName: () => new Uint8Array(0),
  npcName: () => new Uint8Array(0),
  unknownName: () => Uint8Array.from([0x3f, 0x3f, 0x3f]),
};

class CutinFrame extends BaseFrame {
  constructor(host, id) {
    super(host, id);
    this.sunk = [];
    this.em = new EventMgrUi({
      frame: this, view: VIEW, now: () => host.now(), getString: () => null, env: ENV,
      sinks: { cutinKey: () => this.sunk.push('key'), cutinSkip: () => this.sunk.push('skip') },
    });
  }

  touchProc() { this.em.touchProc(this.host); }
  onPressedComponent(i, j) { this.em.onPressedComponent(i, j); }
  onReleasedComponent(i, j) { this.em.onReleasedComponent(i, j); }
  uiOnSpriteEndFrame(i, a) { this.em.uiOnSpriteEndFrame(i, a); }
  keyReleased(code) { if (!this.em.keyReleased(code)) super.keyReleased(code); }
  preRender(g) { this.em.preRender(g); }
  postRender(g) { this.em.postRender(g); this.em.drawDefSingle(g); }
}

function makeHost() {
  const assets = nodeAssets();
  const host = createFrameHost({ data: assets.uiData, sprites: assets.sprites, images: assets, factories: { 2: (h, id) => new CutinFrame(h, id) } });
  host.cVar.gfxReady = true;
  host.cVar.op = 1; host.cVar.idx = 2;
  host.framemgrProc();
  return host;
}

/** A VM session parked on the op 64 that starts its only chunk. */
function parkedVm(t0, t1) {
  const s = new RoP4GameSession({
    maps: [{
      id: 742,
      imageId: 0,
      doors: [],
      functions: { count: 1, chunks: [{ id: 0, hex: Buffer.from([0x40, t0, t1]).toString('hex') }] },
      conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
      strings: { count: 0, entries: [] },
    }],
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
  assert.equal(s.loadMap(742).wait, 'cutin');
  return s;
}

const compsOf = (frame) => frame.ui.comps.flatMap((c, i) => (c.activated || c.single ? [[i, c.activated ? 1 : 0, c.single ? 1 : 0]] : []));
const cellsOf = (em, frame) => ({
  op: em.op, lock: em.tb.lock, f358: em.f358, start: em.tb.start, cur: em.tb.cur, size: em.tb.size, page: em.tb.page, full: em.tb.full,
  scene: frame.UI_GetSceneIndex(), comps: compsOf(frame),
});
const nativeCells = (c) => ({
  op: c.op, lock: c.lock, f358: c.f358, start: c.start, cur: c.cur, size: c.size, page: c.page, full: c.full,
  scene: c.scene, comps: c.comps.map((x) => x.slice(0, 3)),
});
const plain = (o) => JSON.parse(JSON.stringify(o));

/** The page's protocol (app.js): the VM's tick, then the frame: cutinSync + one frame while the VM still parks, or cutinRelease + one frame
 *  in the frame the VM ended it. An OK key released between two frames goes to the VM (the keyup lane: vm-rop4 cutinKey4) and the
 *  frame mirrors the cell. Returns the frame of the release. */
function replay(name) {
  const sc = V.scenes[name];
  const host = makeHost();
  const frame = host.frame;
  const em = frame.em;
  const vm = parkedVm(sc.bytes[0], sc.bytes[1]);
  em.startVmCutin(sc.op, sc.bytes, vm.cutin);
  assert.deepEqual({ scene: frame.UI_GetSceneIndex(), comps: compsOf(frame) }, { scene: sc.open.scene, comps: sc.open.comps.map((c) => c.slice(0, 3)) }, `${name}: open`);
  assert.deepEqual([em.op, em.tb.lock, em.f358, em.closeImg?.rec], [sc.open.op, sc.open.lock, sc.open.f358, `df${0x257 + sc.bytes[0]}_0`], `${name}: open cells`);
  for (const fr of sc.frames) {
    for (const pre of fr.pre) {
      assert.deepEqual(pre.ev, ['keyr', 0x10], `${name} f${fr.f}: only OK releases in these vectors`);
      assert.equal(vm.cutinKey4(), true);
      em.cutinSync(vm.cutin);
      assert.deepEqual(cellsOf(em, frame), nativeCells(pre.cells), `${name} f${fr.f} pre cells`);
    }
    const mark = vm.effects.length;
    vm.tick();
    const parked = vm.wait === 'cutin';
    if (parked) em.cutinSync(vm.cutin);
    else {
      assert.deepEqual(vm.effects.slice(mark).filter((e) => e.type === 'cutinFree').map((e) => e.via), ['FreeCloseImage'], `${name} f${fr.f}: the VM's end`);
      assert.equal(em.cutinRelease('free', sc.bytes[1] === 1 ? -1 : 0), true);
    }
    const ops = plain(host.step());
    assert.deepEqual(cellsOf(em, frame), nativeCells(fr.cells), `${name} f${fr.f} cells`);
    assert.deepEqual(ops, fr.ops.filter((o) => !isRoomOp(o)), `${name} f${fr.f} ops`);
    if (!parked) return fr.f;
  }
  throw new Error(`${name}: the VM never released`);
}

test('C1: a counted cut-in (op64-cutin [3, 10]): the VM counts, the frame draws the dim and df602_0 as the guest, frame by frame, and ends with it', () => {
  assert.equal(replay('op64-cutin'), 9, 'the guest releases in f9 (+0x35c 10 -> 0)');
});

test('C2: a key hold (op64-key [3, 1]): held through f9; the OK release before f10 goes to the VM and f10 ends it (+0x35c -1)', () => {
  assert.equal(replay('op64-key'), 10);
});

test('C3: the op\'s own frame (the page draws it right after the mount): the guest\'s picture, and no count on the frame', () => {
  const sc = V.scenes['op64-cutin'];
  const host = makeHost();
  const em = host.frame.em;
  const vm = parkedVm(3, 10);
  em.startVmCutin(64, [3, 10], vm.cutin);
  const ops = plain(host.draw());
  assert.equal(em.tb.lock, 10, 'TickMovie-64 does not count on the frame (the VM does)');
  assert.deepEqual(ops, sc.frames[0].ops.filter((o) => !isRoomOp(o)), 'the guest draws the same list in every held frame');
});

test('C4: the keys the frame takes during a VM-owned cut-in go to the VM: an OK release or a tap on a key hold, the skip key, the skip button', () => {
  const run = (t1, input) => {
    const host = makeHost();
    const frame = host.frame;
    const em = frame.em;
    const vm = parkedVm(3, t1);
    em.startVmCutin(64, [3, t1], vm.cutin);
    host.step();
    input(host);
    host.step(); // the frame's update takes the latched input (GameImpl::update -> KeyReleased / Touch_Proc)
    return { sunk: frame.sunk.splice(0), cells: [em.op, em.f358, em.skipping, em.closeImg?.rec ?? null] };
  };
  const ok = (h) => h.key('release', 0x10);
  const skip = (h) => h.key('release', 0x40000);
  const tap = (x, y) => (h) => { h.pointer('press', x, y); h.step(); h.pointer('release', x, y); };
  // a counted cut-in: an OK release or a tap on the playfield changes nothing (`beq` @0x86450); the picture stays
  assert.deepEqual(run(10, ok), { sunk: [], cells: [64, 0, false, 'df602_0'] });
  assert.deepEqual(run(10, tap(200, 120)), { sunk: [], cells: [64, 0, false, 'df602_0'] });
  // a key hold: the release goes to the VM's +0x358 (@0x86454); the frame's copy changes with the next cutinSync
  assert.deepEqual(run(1, ok), { sunk: ['key'], cells: [64, 1, false, 'df602_0'] });
  assert.deepEqual(run(1, tap(200, 120)), { sunk: ['key'], cells: [64, 1, false, 'df602_0'] });
  // the skip key and the TALK page's skip button (onReleasedComponent @0x86698 -> KeyReleased(0x40000)): the VM's skip lane
  assert.deepEqual(run(10, skip), { sunk: ['skip'], cells: [64, 0, false, 'df602_0'] });
  assert.deepEqual(run(10, tap(381, 223)), { sunk: ['skip'], cells: [64, 0, false, 'df602_0'] });
});

test('C5: the skip end (MovieSkip @0x86a78 -> InitTextBox): the guest\'s cells after the skip frame, and no picture after it', () => {
  const host = makeHost();
  const em = host.frame.em;
  const vm = parkedVm(1, 5);
  em.startVmCutin(64, [1, 5], vm.cutin);
  host.step();
  em.opPrev = 0x49; // +0xca of an earlier op: MovieSkip's release keeps it (@0x86d60-@0x86d70 store no +0xca)
  assert.equal(em.cutinRelease('skip'), true);
  // unicorn (scene 6 F13, a skip key released before f2): after f2 +0x35c -1, +0x358 0, +0x74c 0, +0x32a -1
  assert.deepEqual([em.op, em.tb.lock, em.f358, em.closeImg, em.tb.id, em.opPrev, em.vmCutin], [-1, -1, 0, null, -1, 0x49, false]);
  const ops = plain(host.step());
  assert.equal(ops.some((o) => o.op === 'fillA' && o.argb === 0x96000000), false, 'no dim');
  assert.equal(ops.some((o) => o.op === 'region' && o.rec === 'df600_0'), false, 'no picture');
  assert.equal(em.cutinRelease('skip'), false, 'once');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-dialogue-key-host.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-dialogue-key-host", async () => {
      const bootHost = __imp_0_bootHost;
      const waitFor = __imp_1_waitFor;
      const idleSlotSeed = __imp_2_idleSlotSeed;
/** U-B06-1 (B-S08 design): a dialogue line answers the OK key on its RELEASE only (startRoP4 on the DOM stub).
 *
 *  EventMgr::KeyPressed @0x847c8 has no text-box arm (the skip flag `ldrb [+0x7c5]` @0x847c8, then the QTE @0x847d4-@0x847e4); the text
 *  box is answered from EventMgr::KeyReleased @0x861f0: GameFrame::IsOkKey @0x86304, IsTalkState @0x863dc, `b KeyPressedInTextBox`
 *  @0x86408. Under unicorn (the shipped opening, the op77 plate up) appKeyPressed(0x10) reaches EventMgr::KeyPressed only and
 *  appKeyReleased(0x10) reaches EventMgr::KeyReleased and KeyPressedInTextBox. A mounted event frame already takes the release
 *  (presenter.key); this file pins the legacy lane a line takes while its frame is not up, the lane a touch release takes.
 *
 *  One app instance per file (module state): the scenarios run in order on the same live game.
 */


const env = await bootHost({ seed: await idleSlotSeed() });
const { canvas } = env;
const boot = () => env.boot();

const STRINGS = { count: 2, entries: [{ id: 0, text: 'A', hex: '4100' }, { id: 1, text: 'B', hex: '4200' }] };
const craft = (id, hex) => ({
  id, imageId: 0, doors: [],
  functions: { count: 1, chunks: [{ id: 0, hex }] }, conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] }, strings: STRINGS,
});
/** A crafted room whose entry chunk runs at once, from the frame a fresh room entry has. No publish edge: no event frame. */
function park(id, hex) {
  const s = boot().session;
  s.funcQueue.length = 0;
  if (s.wait !== null) s.wait = null;
  s.mapsById.set(id, craft(id, hex));
  s.loadMap(id);
}
/** A key event through the document listeners in registration order (the pack-4 capture lane first); stopPropagation ends the walk. */
function key(type, k, { repeat = false } = {}) {
  const ev = {
    type, key: k, code: k, repeat, target: null, stopped: false, defaultPrevented: false,
    preventDefault() { this.defaultPrevented = true; },
    stopPropagation() { this.stopped = true; },
    stopImmediatePropagation() { this.stopped = true; },
  };
  for (const fn of [...(env.docListeners.get(type) ?? [])]) {
    if (ev.stopped) break;
    fn(ev);
  }
  return ev;
}

test('Continue lands at room idle with no event frame up', async () => {
  await env.enterGame({ mode: 'load', slot: 1 });
  await waitFor(() => (canvas.dataset.rop4Wait ?? 'idle') === 'idle' && boot()?.session, 'room idle', 20000);
  assert.equal(canvas.dataset.rop4Event, undefined);
});

test('the OK press never turns a line whose frame is not up, nor does an auto-repeat; the release turns it (EventMgr::KeyReleased @0x86304 -> @0x86408)', async () => {
  park(150, '49ff00'); // op73 (255, 0): SetTextBox(0) parks the line 'A'
  const s = boot().session;
  assert.equal(s.wait, 'dialogue');
  assert.equal(s.dialogue.textId, 0);
  assert.equal(canvas.dataset.rop4Event, undefined, 'no publish edge: no event frame');
  delete canvas.dataset.rop4TapDispatch;
  const down = key('keydown', 'Enter');
  await settle(30);
  assert.equal(down.defaultPrevented, true, 'the page keeps the key');
  assert.equal(canvas.dataset.rop4SoftkeyTap, 'key:Enter:mask0x10:dialogue:press-ignored');
  assert.equal(s.wait, 'dialogue', 'the press turns nothing (EventMgr::KeyPressed @0x847c8)');
  key('keydown', 'Enter', { repeat: true });
  await settle(30);
  assert.equal(s.wait, 'dialogue', 'nor does an auto-repeat');
  assert.equal(canvas.dataset.rop4TapDispatch, undefined);
  const up = key('keyup', 'Enter');
  assert.equal(up.defaultPrevented, true);
  assert.equal(canvas.dataset.rop4SoftkeyTap, 'keyup:Enter:mask0x10:dialogue:ok');
  await waitFor(() => canvas.dataset.rop4TapDispatch === 'dialogue:advance', 'the release turned the line', 5000);
  await waitFor(() => boot().session.wait === null, 'the one-line chunk ran out', 5000);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-draw-effsprite.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-draw-effsprite", async () => {
/** [P4-C29] The event sprites of ops 18 / 19 / 20 / 21: EventMgr::DrawEffSprite @0x837d4 (B-S11).
 *
 *  The original under unicorn (B-S11 design §1.5, Appendix B): the shipped game booted to the free-roam room of scene 163 (camera view
 *  x 18, y 0, w 324, h 240), a chunk set through EventMgr::SetEventData and dispatched with CheckAndDoEvent(-1, 1) (the dispatch runs
 *  op20), frames stepped with GameImpl::update + SDKCanvas::paint; logged per frame: every SP_DrawSprite of DrawEffSprite (@0x83944:
 *  slot, action, frame, x, y) and the slot cells. Port: loadMap is the dispatch, tick k is f(k - 1).
 */


const BIN = fs.readFileSync(new URL('../.analysis/rop4/native/libroomofprey4.arm32', __TESTS_URL));
const SCENARIO = JSON.parse(fs.readFileSync(new URL('../public/assets4/scenario.json', __TESTS_URL), 'utf8'));
const S6 = SCENARIO.scenes.find((s) => s.id === 6);

function branchTarget(at) {
  const w = BIN.readUInt32LE(at);
  const op = (w >>> 24) & 0xf;
  assert.ok(op === 0xa || op === 0xb, `@${at.toString(16)} is a B / BL`);
  let imm = (w & 0xffffff) << 2;
  if (imm & 0x02000000) imm -= 0x04000000;
  return (at + 8 + imm) >>> 0;
}

const mapOf = (id, hex) => ({
  id, imageId: 0, entry: 0, doors: [],
  functions: { count: 1, chunks: [{ id: 0, hex }] },
  conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
  strings: S6.strings,
});
function session(hex, more = []) {
  return new RoP4GameSession({
    maps: [mapOf(420, hex), ...more],
    sprites: [], imageDimensions: new Map([[0, { w: 324, h: 240 }]]), gamePack: { id: 4 }, clearCount: 0,
  });
}

/** f0 .. f(n - 1) after the dispatch: per frame null or the draws as 'slot:sprite:action:frame:pos' joined by '+'. */
function frames(hex, n, events = {}) {
  const s = session(hex);
  assert.equal(s.loadMap(420).wait, 'yield', 'the dispatch runs op20 (a one-frame yield)');
  const out = [];
  for (let f = 0; f < n; f += 1) {
    const ev = events[f];
    if (ev === 'skip') {
      s.setSkipEvent(true); // the host's skip pulse (a skip key released before the frame)
      s.tick();
      s.setSkipEvent(false);
    } else {
      if (ev === 'b1') s.battleText4 = 1;
      if (ev === 'b0') s.battleText4 = 0;
      s.tick();
    }
    out.push(s.evtSprDraw4 === null ? null : s.evtSprDraw4.map((d) => `${d.slot}:${d.sprite}:${d.action}:${d.frame}:${d.pos}`).join('+'));
  }
  return { s, out };
}
const span = (from, to, fn) => Array.from({ length: to - from + 1 }, (_, i) => fn(from + i));

// SP_GetActionCnt / SP_GetMaxFrame + 1 of the 31 shipped sprites, read from the running original (design §1.5 T)
const NATIVE_SEQS = {
  0: [1, 19], 3: [1, 10, 10], 5: [4, 2, 10, 3, 2, 10, 3, 2, 10, 3, 2, 10, 3, 2, 10, 3, 2, 10, 3, 2, 10, 3, 2, 10, 3],
  6: [36, 1, 1, 1, 39, 39], 7: [19, 19, 19, 19, 1], 10: [1, 26, 1, 4, 13, 1], 11: [11], 12: [25, 1, 25], 13: [25, 1, 25], 14: [11],
  15: [25, 1, 25], 16: [10], 17: [25, 1, 25], 18: [10], 19: [1], 20: [1], 21: [3, 1, 3], 22: [1, 1, 1], 23: [1, 1, 1, 1], 24: [1],
  25: [1, 1, 1, 1, 1, 1, 1], 26: [1, 34, 1, 5, 5, 5, 11, 5, 5], 27: [9, 5, 5, 5, 7, 7], 28: [1], 29: [30], 30: [30],
  31: [5, 1, 5, 5, 1, 5, 5, 1, 5, 5, 1, 5, 5, 1, 5], 32: [5, 1, 5, 5, 1, 5, 5, 1, 5, 5, 1, 5, 5, 1, 5],
  33: [5, 1, 5, 5, 1, 5, 5, 1, 5, 5, 1, 5, 5, 1, 5], 34: [5, 1, 5, 5, 1, 5, 5, 1, 5, 5, 1, 5, 5, 1, 5],
  35: [5, 1, 5, 5, 1, 5, 5, 1, 5, 5, 1, 5, 5, 1, 5, 8, 1, 8, 1, 8],
};

test('[P4-C29] the native chain: PreRender -> DrawScreenEffect -> DrawEffSprite -> SP_DrawSprite; the loaders and the frees', () => {
  assert.equal(branchTarget(0x8abfc), 0x83b54, 'EventMgr::PreRender @0x8abfc: bl DrawScreenEffect');
  assert.equal(branchTarget(0x83b54), 0x837d4, 'DrawScreenEffect @0x83b54 is `b DrawEffSprite`');
  assert.equal(branchTarget(0x83944), 0xca4bc, 'DrawEffSprite @0x83944: bl SP_DrawSprite');
  assert.equal(BIN.readUInt32LE(0x8392c), 0xe3a0c012, 'mov ip,#0x12 @0x8392c: anchor 0x12');
  assert.equal(BIN.readUInt32LE(0x839a8), 0xe3550002, 'cmp r5,#2 @0x839a8: two slots');
  assert.equal(BIN.readUInt32LE(0x83ac4), 0xe08110cc, 'add r1,r1,ip,asr #1 @0x83ac4: t3 4 X = viewX + (viewW >> 1), no lr');
  assert.equal(branchTarget(0x8b168), 0x87a0c, 'onFunction 18..21 -> SetEffectImage');
  for (const at of [0x87a68, 0x87aa4, 0x87ac0]) assert.equal(branchTarget(at), 0x81100, `@${at.toString(16)} -> LoadEvtSpr`);
  assert.equal(branchTarget(0x87ae8), 0x7de24, 'op19 -> ChangeMotEvtSpr');
  assert.equal(branchTarget(0x87af4), 0x80d10, 'op18 -> FreeAllSpr');
  assert.equal(branchTarget(0x81cb8), 0x80d10, 'ReleaseRes -> FreeAllSpr (the script end, FreeScene)');
  assert.equal(branchTarget(0x81178), 0xcb094, 'LoadEvtSpr -> SP_LoadSpriteRes');
});

test('[P4-C29] the sequence table equals the staged definitions and the original', () => {
  assert.equal(ROP4_EVTSPR_SEQS.length, 36);
  for (let t = 0; t < 36; t += 1) {
    const doc = JSON.parse(fs.readFileSync(new URL(`../public/assets4/defs/df${1527 + t}_0.json`, __TESTS_URL), 'utf8'));
    const def = parseRoP4SpriteDef(new Uint8Array(Buffer.from(doc.payloadB64, 'base64')));
    assert.deepEqual([...ROP4_EVTSPR_SEQS[t]], def.actions.map((a) => a.subs[0].seqs.length), `df${1527 + t}_0`);
  }
  for (const [t, seqs] of Object.entries(NATIVE_SEQS)) assert.deepEqual([...ROP4_EVTSPR_SEQS[t]], seqs, `sprite ${t}: the original's counts`);
  assert.deepEqual([rop4EvtSprMaxFrame(7, 0), rop4EvtSprMaxFrame(29, 0), rop4EvtSprMaxFrame(29, 1)], [18, 29, -1]);
});

test('[P4-C29] census: 203 / 223 / 188 / 18 sites of ops 18 / 19 / 20 / 21, every one naming a sprite and an action it holds', () => {
  const n = { 18: 0, 19: 0, 20: 0, 21: 0 };
  const holds = (t0, action, where) => assert.ok(action < (ROP4_EVTSPR_SEQS[t0]?.length ?? 0), `${where}: sprite ${t0} action ${action}`);
  for (const bank of [...SCENARIO.scenes, ...SCENARIO.systemBanks]) {
    for (const ch of bank.functions.chunks) {
      for (const ins of decodeRoP4Function(ch.hex, {})) {
        const o = ins.operands;
        const where = `bank ${bank.id} F${ch.id} @${ins.byteOffset}`;
        if (ins.opcode in n) n[ins.opcode] += 1;
        if (ins.opcode === 19 || ins.opcode === 20) holds(o[0], o[1], where);
        if (ins.opcode === 21) { holds(o[0], o[1], where); holds(o[4], o[5], where); }
      }
    }
  }
  assert.deepEqual(n, { 18: 203, 19: 223, 20: 188, 21: 18 });
});

test('[P4-C29] a type-0 sprite plays once and holds its last frame; a type-1 sprite loops; the script end frees (unicorn C, D, H)', () => {
  const c = frames('1407000004' + '1016', 23); // 20(7,0,0,4) 16(22)
  assert.deepEqual(c.out, [...span(0, 18, (f) => `0:7:0:${f}:4`), ...span(19, 21, () => '0:7:0:18:4'), null]);
  assert.deepEqual([c.s.evtSpr4.slots[0].loaded, c.s.evtSpr4.count], [false, 0], 'f22: InitTemp + ChangeGameState -> FreeAllSpr');
  const c19 = frames('1407000004' + '1016', 19).s.evtSpr4.slots[0]; // after f18
  assert.deepEqual([c19.type, c19.frame], [2, 19], 'after f18: type 2, frame byte 19 (the original\'s cells)');
  const d = frames('141d000104' + '1020', 33); // 20(29,0,1,4) 16(32)
  assert.deepEqual(d.out, [...span(0, 29, (f) => `0:29:0:${f}:4`), '0:29:0:0:4', '0:29:0:1:4', null]);
  assert.deepEqual(frames('1407000104' + '1002', 5).out, ['0:7:0:0:4', '0:7:0:1:4', null, null, null], 'H: no draw in the end frame');
});

test('[P4-C29] op19 changes the motion of the slot holding the id and draws it in its own frame; op18 frees in its frame (unicorn E, F)', () => {
  const e = frames('1403000004' + '1003' + '13030100' + '1004' + '13030201' + '1004', 16);
  assert.deepEqual(e.out, [
    ...span(0, 2, () => '0:3:0:0:4'), '0:3:1:0:4', ...span(4, 7, (f) => `0:3:1:${f - 3}:4`),
    '0:3:2:0:4', ...span(9, 12, (f) => `0:3:2:${f - 8}:4`), null, null, null,
  ]);
  const f = frames('1407000104' + '1002' + '12' + '1003', 8);
  assert.deepEqual(f.out, ['0:7:0:0:4', '0:7:0:1:4', null, null, null, null, null, null]);
  // ChangeMotEvtSpr keys on the id byte of each slot independently (@0x7de2c / @0x7de48)
  const s = session('15070001040700010410' + '03'); // 21(7,0,1,4, 7,0,1,4) 16(3)
  s.loadMap(420);
  s.changeMotEvtSpr4(7, 2, 0);
  assert.deepEqual(s.evtSpr4.slots.map((x) => [x.action, x.type, x.frame]), [[2, 0, 0], [2, 0, 0]]);
});

test('[P4-C29] a reload starts at frame 0, a third load is dropped, two slots draw in slot order (unicorn K)', () => {
  const k = frames('1407000104' + '1003' + '12' + '1407000104' + '1406000104' + '1403000104' + '1002', 12);
  assert.deepEqual(k.out, [
    '0:7:0:0:4', '0:7:0:1:4', '0:7:0:2:4', null, '0:7:0:0:4',
    '0:7:0:1:4+1:6:0:0:4', '0:7:0:2:4+1:6:0:1:4', '0:7:0:3:4+1:6:0:2:4', '0:7:0:4:4+1:6:0:3:4', null, null, null,
  ]);
  const k7 = frames('1407000104' + '1003' + '12' + '1407000104' + '1406000104' + '1403000104' + '1002', 7).s.evtSpr4;
  assert.deepEqual([k7.count, k7.slots[1].id, k7.slots[1].sprite], [2, 6, 6], 'f6: Load(3,0,1,4) returned at @0x81130');
  // FreeAllSpr does nothing while the count is 0 (@0x80d14-@0x80d20)
  const z = session('14070001041003');
  z.loadMap(420);
  z.evtSpr4.count = 0;
  z.freeAllSpr4();
  assert.equal(z.evtSpr4.slots[0].loaded, true);
});

test('[P4-C29] PreRender\'s gates: the skip byte, +0x319, the game-over roll, the staff roll, the route select (unicorn G, J, L)', () => {
  assert.deepEqual(frames('1407000104' + '100a' + '100a', 6, { 3: 'skip' }).out, ['0:7:0:0:4', '0:7:0:1:4', '0:7:0:2:4', null, null, null]);
  const l = frames('1407000104' + '1005' + '150600010403000104' + '1005', 3, { 1: 'skip' });
  assert.deepEqual(l.out, ['0:7:0:0:4', null, null], 'L: op21 loads while skipping, the script ends, nothing drawn');
  assert.deepEqual([l.s.evtSpr4.count, l.s.evtSpr4.slots[1].id, l.s.evtSpr4.slots[1].loaded], [0, 6, false]);
  assert.deepEqual(frames('1407000104' + '1006', 6, { 2: 'b1', 4: 'b0' }).out,
    ['0:7:0:0:4', '0:7:0:1:4', null, null, '0:7:0:2:4', '0:7:0:3:4'], 'J: +0x319 draws nothing and keeps the frame byte');
  const s = session('1407000104' + '100a');
  s.loadMap(420);
  s.tick(); // f0 draws frame 0
  for (const [set, clear] of [
    [() => { s.gameoverHold = { column: 0, frame: 0, busy: 0 }; }, () => { s.gameoverHold = null; }],
    [() => { s.game.staffBusy4 = 1; }, () => { s.game.staffBusy4 = 0; }],
    [() => { s.route = { routeId: 0, count: 1, dsts: [1] }; }, () => { s.route = null; }],
  ]) {
    set();
    assert.equal(s.drawEffSprite4(), null);
    clear();
  }
  assert.equal(s.evtSpr4.slots[0].frame, 1, 'a refused frame does not advance');
  assert.deepEqual(s.drawEffSprite4(), [{ slot: 0, sprite: 7, action: 0, frame: 1, pos: 4 }]);
});

test('[P4-C29] +0x319: op58 raises it, the quarrel select (op104) and the script end clear it; a scene load frees the slots', () => {
  const s = session('3a00000000005200' + '680052535400'); // 58(0,0,0,0,0,82,0) 104(0,82,83,84,0)
  assert.equal(s.loadMap(420).wait, 'dialogue');
  assert.equal(s.battleText4, 1, 'SetTextBox_BattleTwo @0x89c38');
  s.advanceDialogue();
  assert.deepEqual([s.wait, s.battleText4], ['select', 0], 'SetSelect @0x8754c (op 0x68)');
  s.battleText4 = 1;
  s.endEventToIdle();
  assert.equal(s.battleText4, 0, 'InitTemp -> ReleaseBattle @0x80ca8');
  const m = session('1407000104' + '100a', [mapOf(421, '1003')]); // scene 421's entry chunk loads no sprite
  m.loadMap(420);
  m.tick();
  assert.equal(m.evtSpr4.slots[0].loaded, true);
  m.enterMap(421);
  assert.deepEqual([m.evtSpr4.count, m.evtSpr4.slots[0].loaded], [0, false], 'FreeScene -> ReleaseRes -> FreeAllSpr; InitValue');
});

/* ---------------------------- Step 2: the leaf calls and their paint ---------------------------- */

// the camera cells of the run's room (scene 163 free roam): view 18 / 0 / 324 / 240 in the 360 x 240 GameFrame, screen 400 x 240
const FX = { viewX: 18, viewY: 0, viewW: 324, viewH: 240, frameX: 0, frameY: 0, frameW: 360, frameH: 240 };
const COVERS = [['fill', 360, 0, 40, 240], ['fill', 0, 0, 18, 240], ['fill', 342, 0, 20, 240]];
const DOCS = new Map();
function resOf(t0) {
  const doc = JSON.parse(fs.readFileSync(new URL(`../public/assets4/defs/df${1527 + t0}_0.json`, __TESTS_URL), 'utf8'));
  const def = parseRoP4SpriteDef(new Uint8Array(Buffer.from(doc.payloadB64, 'base64')));
  const names = spriteResource(def, 1491 + t0).containers;
  for (const n of names) {
    if (DOCS.has(n)) continue;
    for (const dir of ['images', 'rest/images']) {
      const url = new URL(`../public/assets4/${dir}/${n}.json`, __TESTS_URL);
      if (fs.existsSync(url)) { DOCS.set(n, JSON.parse(fs.readFileSync(url, 'utf8'))); break; }
    }
  }
  return { def, gbm: (child, sub) => { const c = DOCS.get(names[child]).children[sub]; return { rec: names[child], child: sub, w: c.w, h: c.h }; } };
}
const rows = (ops) => ops.map((o) => {
  if (o.op === 'fill') return ['fill', o.x, o.y, o.w, o.h];
  if (o.op === 'region2' || o.op === 'rot2') return [o.op, o.rec, o.child, o.sx, o.sy, o.w, o.h, o.t, o.x, o.y, o.pctW, o.pctH, o.anchor, o.alpha, o.mode];
  return [o.op, o.rec, o.child, o.sx, o.sy, o.w, o.h, o.t, o.x, o.y, o.anchor, o.alpha, o.mode];
});
// the original's leaf calls (SDKGraphics::drawRegion / drawRegion scaled / drawRegionRoatate under unicorn, design §1.5):
// [op, rec, child, sx, sy, w, h, transform, x, y, (pctW, pctH,) anchor, alpha, mode]
const A_F0 = [
  ['region', 'df1520_0', 1, 0, 0, 46, 39, 0, 103, 31, 18, 50, 4], ['region', 'df1520_0', 1, 0, 0, 46, 39, 0, 260, 30, 18, 20, 4],
  ['region', 'df1520_0', 1, 0, 0, 46, 39, 0, 202, 12, 18, 50, 4], ['region2', 'df1520_0', 1, 0, 0, 46, 39, 0, 228, 40, 68, 68, 18, 25, 4],
  ['region', 'df1520_0', 1, 0, 0, 46, 39, 0, 146, 36, 18, 50, 4], ['region2', 'df1520_0', 1, 0, 0, 46, 39, 0, 199, 129, 68, 68, 18, 50, 4],
  ['region', 'df1520_0', 1, 0, 0, 46, 39, 0, 93, 118, 18, 50, 4], ['region', 'df1520_0', 1, 0, 0, 46, 39, 0, 72, 145, 18, 50, 4],
  ['region2', 'df1520_0', 1, 0, 0, 46, 39, 0, 244, 173, 68, 68, 18, 30, 4], ['region', 'df1520_0', 1, 0, 0, 46, 39, 0, 83, 189, 18, 50, 4],
  ['region', 'df1520_0', 1, 0, 0, 46, 39, 0, 289, 204, 18, 50, 4], ['region', 'df1520_0', 1, 0, 0, 46, 39, 0, 75, 204, 18, 50, 4],
  ['region', 'df1520_0', 1, 0, 0, 46, 39, 0, 87, 214, 18, 50, 4], ['region', 'df1520_0', 0, 0, 0, 50, 240, 2, 46, 120, 18, 100, 3],
  ['region', 'df1520_0', 0, 0, 0, 50, 240, 2, 43, 120, 18, 255, 3], ['region', 'df1520_0', 0, 0, 0, 50, 240, 0, 312, 120, 18, 100, 3],
  ['region', 'df1520_0', 0, 0, 0, 50, 240, 0, 317, 120, 18, 255, 3],
];
const A_F5 = [
  ['region', 'df1520_0', 2, 0, 0, 240, 240, 0, 180, 120, 18, 10, 3], ['region', 'df1520_0', 1, 0, 0, 46, 39, 0, 97, 28, 18, 50, 4],
  ['region', 'df1520_0', 1, 0, 0, 46, 39, 0, 267, 31, 18, 20, 4], ['region', 'df1520_0', 1, 0, 0, 46, 39, 0, 202, 5, 18, 50, 4],
  ['region2', 'df1520_0', 1, 0, 0, 46, 39, 0, 228, 40, 68, 68, 18, 25, 4], ['region', 'df1520_0', 1, 0, 0, 46, 39, 0, 143, 28, 18, 50, 4],
  ['region2', 'df1520_0', 1, 0, 0, 46, 39, 0, 214, 121, 68, 68, 18, 50, 4], ['region', 'df1520_0', 1, 0, 0, 46, 39, 0, 79, 110, 18, 50, 4],
  ['region', 'df1520_0', 1, 0, 0, 46, 39, 0, 67, 140, 18, 50, 4], ['region2', 'df1520_0', 1, 0, 0, 46, 39, 0, 258, 168, 68, 68, 18, 30, 4],
  ['region', 'df1520_0', 1, 0, 0, 46, 39, 0, 71, 179, 18, 50, 4], ['region', 'df1520_0', 1, 0, 0, 46, 39, 0, 301, 190, 18, 50, 4],
  ['region', 'df1520_0', 1, 0, 0, 46, 39, 0, 75, 183, 18, 50, 4], ['region', 'df1520_0', 1, 0, 0, 46, 39, 0, 87, 199, 18, 50, 4],
  ['region2', 'df1520_0', 1, 0, 0, 46, 39, 0, 238, 36, 68, 68, 18, 50, 4], ['region', 'df1520_0', 3, 0, 0, 17, 320, 0, 61, 104, 18, 50, 3],
  ['region', 'df1520_0', 0, 0, 0, 50, 240, 2, 46, 120, 18, 100, 3], ['region', 'df1520_0', 0, 0, 0, 50, 240, 2, 43, 120, 18, 255, 3],
  ['region', 'df1520_0', 0, 0, 0, 50, 240, 0, 312, 120, 18, 100, 3], ['region', 'df1520_0', 0, 0, 0, 50, 240, 0, 317, 120, 18, 255, 3],
];
const T7_POS1 = [['region', 'df1498_0', 5, 0, 0, 261, 176, 0, 346, -8, 18, 255, 4], ['region', 'df1498_0', 0, 0, 0, 40, 27, 0, 342, -9, 18, 255, 0]];
const T22_A2 = [
  ['region', 'df1513_0', 0, 0, 0, 256, 194, 0, 174, 130, 18, 255, 0], ['region', 'df1513_0', 3, 0, 0, 113, 26, 0, 180, 106, 18, 255, 0],
  ['region', 'df1513_0', 2, 0, 0, 177, 213, 0, 134, 120, 18, 255, 0], ['region', 'df1513_0', 4, 0, 0, 162, 216, 2, 237, 144, 18, 150, 0],
  ['rot2', 'df1513_0', 4, 0, 0, 162, 216, 1, 197, 25, 148, 160, 18, 150, 0], ['region', 'df1513_0', 4, 0, 0, 162, 216, 2, 58, 97, 18, 60, 0],
  ['region', 'df1513_0', 4, 0, 0, 162, 216, 0, 84, 146, 18, 70, 0], ['rot', 'df1513_0', 4, 0, 0, 162, 216, 3, 249, 168, 18, 100, 0],
];
const T27_A4 = [
  ['region', 'df1518_0', 1, 0, 0, 240, 240, 0, 180, 120, 18, 255, 0], ['region', 'df1518_0', 2, 0, 0, 21, 28, 0, 249, 164, 18, 60, 4],
  ['region', 'df1518_0', 3, 0, 0, 21, 28, 0, 111, 164, 18, 60, 4], ['region', 'df1518_0', 4, 0, 0, 21, 28, 0, 180, 119, 18, 60, 4],
];
const SYS456 = [ // 21(31,0,0,8, 30,0,1,8): slot 0 then slot 1, both at (342, 120)
  ['region', 'df1522_0', 0, 0, 0, 176, 220, 0, 274, 120, 18, 50, 0], ['region', 'df1522_0', 5, 0, 0, 50, 240, 2, 172, 120, 18, 100, 3],
  ['region', 'df1522_0', 5, 0, 0, 50, 240, 2, 169, 120, 18, 255, 3], ['region', 'df1522_0', 5, 0, 0, 50, 240, 1, 374, 120, 18, 100, 3],
  ['region', 'df1522_0', 5, 0, 0, 50, 240, 0, 379, 120, 18, 255, 3],
  ['region', 'df1521_0', 1, 0, 0, 46, 39, 0, 142, 31, 18, 50, 4], ['region', 'df1521_0', 1, 0, 0, 46, 39, 0, 299, 30, 18, 20, 4],
  ['region', 'df1521_0', 1, 0, 0, 46, 39, 0, 241, 12, 18, 50, 4], ['region2', 'df1521_0', 1, 0, 0, 46, 39, 0, 267, 40, 68, 68, 18, 25, 4],
  ['region', 'df1521_0', 1, 0, 0, 46, 39, 0, 185, 36, 18, 50, 4], ['region2', 'df1521_0', 1, 0, 0, 46, 39, 0, 238, 129, 68, 68, 18, 50, 4],
  ['region', 'df1521_0', 1, 0, 0, 46, 39, 0, 182, 118, 18, 50, 4], ['region', 'df1521_0', 1, 0, 0, 46, 39, 0, 170, 145, 18, 50, 4],
  ['region2', 'df1521_0', 1, 0, 0, 46, 39, 0, 283, 173, 68, 68, 18, 30, 4], ['region', 'df1521_0', 1, 0, 0, 46, 39, 0, 190, 189, 18, 50, 4],
  ['region', 'df1521_0', 1, 0, 0, 46, 39, 0, 328, 204, 18, 50, 4], ['region', 'df1521_0', 1, 0, 0, 46, 39, 0, 191, 204, 18, 50, 4],
  ['region', 'df1521_0', 1, 0, 0, 46, 39, 0, 200, 214, 18, 50, 4], ['region', 'df1521_0', 0, 0, 0, 50, 240, 2, 147, 120, 18, 100, 3],
  ['region', 'df1521_0', 0, 0, 0, 50, 240, 2, 144, 120, 18, 255, 3], ['region', 'df1521_0', 0, 0, 0, 50, 240, 0, 349, 120, 18, 100, 3],
  ['region', 'df1521_0', 0, 0, 0, 50, 240, 0, 354, 120, 18, 255, 3], ['rot', 'df1521_0', 0, 0, 0, 50, 240, 2, 248, -7, 18, 255, 3],
  ['rot', 'df1521_0', 0, 0, 0, 50, 240, 1, 258, 248, 18, 255, 3],
];
const LCD = { w: 400, h: 240 }; // [g+0x20] / [g+0x24]
const unit = (draws) => evtSprUnitOps({ draws, fx: FX, resOf, lcd: LCD });

test('[P4-C29] the nine position cases at the run\'s view; an out-of-range case keeps the previous slot\'s (unicorn B, B2, B3)', () => {
  const view = { x: 18, y: 0, w: 324, h: 240 };
  const NATIVE = [[18, 0], [342, 0], [18, 240], [342, 240], [180, 120], [180, 0], [180, 240], [18, 120], [342, 120]];
  for (let p = 0; p < 9; p += 1) assert.deepEqual(evtSprPos4(p, view), { x: NATIVE[p][0], y: NATIVE[p][1] }, `t3 ${p}`);
  assert.deepEqual(evtSprPos4(9, view), { x: 0, y: 0 }, 't3 9 on slot 0: sp+0x20 / sp+0x1c as initialised @0x83804');
  assert.deepEqual(evtSprPos4(9, view, { x: 180, y: 120 }), { x: 180, y: 120 }, 't3 9 on slot 1 after a t3-4 slot 0');
  assert.deepEqual(evtSprPos4(-1, view, { x: 7, y: 8 }), { x: 7, y: 8 }, 'negative: `addls` is unsigned');
  const u = unit([{ slot: 0, sprite: 7, action: 0, frame: 0, pos: 9 }, { slot: 1, sprite: 6, action: 0, frame: 0, pos: 4 }]);
  assert.deepEqual(u.draws.map((d) => [d.x, d.y]), [[0, 0], [180, 120]]);
});

test('[P4-C29] the leaf calls equal the original\'s, then GameFrame::PreRender\'s and DrawTape\'s fills (scene 6 F13 f0 / f5, five more)', () => {
  assert.deepEqual(rows(unit([{ slot: 0, sprite: 29, action: 0, frame: 0, pos: 4 }]).ops), [...A_F0, ...COVERS], 'A f0: the native order after DrawCloseUp');
  assert.deepEqual(rows(unit([{ slot: 0, sprite: 29, action: 0, frame: 5, pos: 4 }]).ops), [...A_F5, ...COVERS]);
  assert.deepEqual(rows(unit([{ slot: 0, sprite: 7, action: 0, frame: 0, pos: 1 }]).ops), [...T7_POS1, ...COVERS]);
  const t22 = unit([{ slot: 0, sprite: 22, action: 2, frame: 0, pos: 4 }]);
  assert.deepEqual(rows(t22.ops), [...T22_A2, ...COVERS]);
  assert.deepEqual(t22.unpainted, [], 'every leaf paints (the scaled-rotate leaf since A-01)');
  assert.deepEqual(rows(unit([{ slot: 0, sprite: 27, action: 4, frame: 0, pos: 4 }]).ops), [...T27_A4, ...COVERS], 'relImages [1]: the image id itself');
  const sys = unit([{ slot: 0, sprite: 31, action: 0, frame: 0, pos: 8 }, { slot: 1, sprite: 30, action: 0, frame: 0, pos: 8 }]);
  assert.deepEqual(rows(sys.ops), [...SYS456, ...COVERS]);
  assert.deepEqual(sys.draws.map((d) => [d.def, d.x, d.y]), [['df1558_0', 342, 120], ['df1557_0', 342, 120]]);
  const none = evtSprUnitOps({ draws: [{ slot: 0, sprite: 7, action: 0, frame: 0, pos: 4 }], fx: FX, resOf: () => null, lcd: LCD });
  assert.deepEqual([none.ops, none.missing], [[...COVERS.map(([op, x, y, w, h]) => ({ op, x, y, w, h, rgb: 0 }))], [7]]);
});

test('[P4-C29] the unit paints on a 565 surface: every leaf incl. the scaled-rotate one, the spill under the covers', () => {
  const imageOf = (rec, child) => prepareImage(DOCS.get(rec).children[child]);
  const surf = createSurface4(400, 240);
  const a = paintEvtSprUnit565(surf, unit([{ slot: 0, sprite: 21, action: 0, frame: 0, pos: 4 }]).ops, imageOf);
  assert.deepEqual([a.fills, a.skipped], [3, 0]);
  assert.ok(a.parts > 0);
  let spill = 0;
  for (let y = 0; y < 240; y += 1) for (let x = 0; x < 400; x += 1) if ((x < 18 || x >= 342) && surf.px[y * 400 + x] !== 0) spill += 1;
  assert.equal(spill, 0, 'sprite 21 spans x -303..636: nothing shows outside the playfield, as the original');
  const b = paintEvtSprUnit565(createSurface4(400, 240), unit([{ slot: 0, sprite: 22, action: 2, frame: 0, pos: 4 }]).ops, imageOf);
  assert.deepEqual([b.parts, b.fills, b.skipped], [8, 3, 0], 'all eight parts of sprite 22 / action 2 paint (A-01)');
});

test('[A-01] the shipped bank-453 scaled-rotate leaf (sys 453 F0 @121 op20(22,2,0,4)) reproduces the original framebuffer', () => {
  // tests/fixtures/rop4-parity-ui/evtspr-bank453.json: SDKGraphics::drawRegionRoatate @0x6368c run in Unicorn over df1513_0 child 4
  // (162x216, 4bpp) on a black 400x240 framebuffer with the leaf's shipped arguments; `changed` = every nonzero word as [x, y, rgb565]
  const fx = JSON.parse(fs.readFileSync(new URL('./fixtures/rop4-parity-ui/evtspr-bank453.json', __TESTS_URL), 'utf8'));
  assert.deepEqual([fx.container, fx.child, fx.args, fx.alpha, fx.mode], ['df1513_0', 4, [0, 0, 162, 216, 1, 197, 25, 148, 160, 0x12], 150, 0]);
  assert.equal(fx.changed.length, 2509, 'the original leaf changes 2,509 pixels (2,473 inside the playfield)');
  resOf(22); // loads df1513_0 into DOCS
  const img = prepareImage(DOCS.get('df1513_0').children[4]);
  const fb = new Fb565(400, 240, new Uint16Array(400 * 240));
  fb.alpha = fx.alpha;
  fb.blendMode = fx.mode;
  fb.drawRegionRotateScaled(img, ...fx.args);
  const got = [];
  for (let i = 0; i < fb.data.length; i += 1) if (fb.data[i] !== 0) got.push([i % 400, (i / 400) | 0, fb.data[i]]);
  assert.deepEqual(got, fx.changed);
});

test('[P4-C29] scene 6 F13: sprite 29 is drawn through the cut-in and the line that follows it (unicorn A)', () => {
  const a = frames('141d000104' + '400105' + '3f01ff52' + '12' + '490253', 9);
  assert.deepEqual(a.out, span(0, 8, (f) => `0:29:0:${f}:4`));
  assert.equal(a.s.wait, 'dialogue', 'f5..f8: op63 parks with the sprite still drawn');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-effect-renderer.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    setActiveRoP4PatchPolicy(STRICT_ORIGINAL_ROP4_POLICY);
    await __suiteDescribe("rop4-effect-renderer", async () => {
/** RoP4 effect renderer — ops 20/21 + op93 + op25 DRAW (build, no guesses).
 *
 *  VERDICT: THREE FAMILIES LANDED, TWO DRAW IN BOOT'S LIVE HOOK AND 26 AT THE
 *  RENDERER ONCE THE SPRITE DEFINITIONS PARSE — AND evm+0x394
 *  IS NOW MODELLED FROM ITS FOUR WRITERS. The 35 staged pack-4 images
 *  (31 effect-band pixel records, 138 children, 1,531,486 disciplined
 *  painted pixels, byte-equal to a fresh raw-source decode per
 *  tests/rop4-cg.test.js, plus 4 draw-arm records, 28 children per
 *  tests/rop4-drawarms.test.js + tests/rop4-drawarms2.test.js) sit staged
 *  in `public/assets4/images/cg.json` (38 assets / 169 children) with
 *  resolvers in `src/packs/rop4/render/images.js` — the boot loads them once
 *  per boot (`loadCgImageGroup`, `src/packs/rop4/core/boot.js`), and the new
 *  `src/packs/rop4/render/effect-sprites.js` draws three of the four opcode
 *  families at the reversed origins pinned by
 *  tests/rop4-sprite-positions.test.js:
 *  - ops 20/21 event sprites (27 records): full chain implemented —
 *    position `X0 = s16[evm+0x394]+4*s16[evm+0x3BE]`, `Y0 =
 *    s16[disp+8]+s16[disp+4]`, plus caller frame adjustment; child
 *    `action-byte & 0x1f`; PostRender gate `s8[evm+0x320] ∉ {0,1,4,5}`
 *    read LIVE from the VM bank (`session.game.battleBusy4`: op60 arms
 *    0 @0x834b8, op59 writes 4, resolveBattle writes 2/3/5/0xff),
 *    evaluated BEFORE any position word. Paint-PROVEN at the render
 *    layer (df1495_0 child 0: 7,317 disciplined pixels; df1491_0 child
 *    5: 1,527). The X0 base `s16[evm+0x394]` is now banked as a
 *    last-writer marker (`session.game.evm394`: op60 BattleStart @0x83400
 *    and op58 BattleTwo @0x89c34 mark `centre`, op67 SetCenterFace
 *    @0x7e5b4 marks `centreFace`, op66 SetTextBoxWithFace @0x83134 fails
 *    closed on unmodelled gate cells — full map in
 *    .analysis/rop4/spec-content/evm394-model.md, every branch target
 *    PC+8) and resolved at paint time against the LIVE display halves
 *    (`evm394LiveBase`: [disp+0xa] = live origin-X, [disp+0xe] = live
 *    width — zero baked values); `s16[evm+0x3BE]` is the boot's
 *    render-tick counter (seed/reset 0, `+1 iff <= 4` per hook-attempt
 *    frame @0x81708). The action-frame extents are now a port source — read
 *    from the decoded definition (`evtSprDefPlacement`, @0xca02c/@0xca03c via
 *    leaf @0xd2818) and fed to `evtSprScreenPos`; a permitted record whose def
 *    has not been resolved fails closed naming the extent (@0xca02c) — an
 *    effect placed off a guessed extent would look finished, the worst outcome.
 *    `FreeAllSpr` (op18) clears to null.
 *  - op93 focus line (df1493_0): draws END-TO-END in boot — position is
 *    display-derived (`X = s16[d+2]+(s16[d+6]>>1)`, `Y =
 *    s16[d+4]+(s16[d+8]>>1)`), the record gate reads the live
 *    `focusLine{load}` latch (free/absent reads 0xff), the child is the
 *    live boot counter (`++` per draw `@0x837ac`). Child 0: 2,312
 *    disciplined pixels, buffer-exact in the frame.
 *  - op25 eye-play (4 records): both position arms implemented (main
 *    `[0x140]==0`, alt `[0x140]!=0` off the banked `match`) and
 *    paint-PROVEN at the render layer (slot0 df1572_0 child 0: 2,421;
 *    slot1 df1563_0 child 0: 9,644). The boot hook fails
 *    closed on `[evm+0x10C]` (`@0x819ec` — no port source) and honors
 *    `applied:false` as null (the live F7 latch saying no).
 *  With the sprite definitions staged (36 records df1527_0..df1562_0 under
 *  public/assets4/defs/, byte-verified) and parsed, 26 of the 35 draw at the
 *  effect renderer: `df2124_0` (popup) + `df1493_0` (focus, which also presents
 *  def 1529's action 0) + the 24 single/presentable-action-0 event sprites, each
 *  placed on its DECODED action-0 extents + child and painted buffer-exact — the
 *  authoritative count, ids that drew, and the ids that still refuse by name are
 *  proven in tests/rop4-spritedef-build.test.js. Boot's LIVE evt-spr hook still
 *  reports 2 (focus + popup) because the boot seam (host-integration's) does not
 *  yet resolve a def into the renderer, so a permitted record fails closed naming
 *  the extent word — never a guessed draw. Nine still refuse BY NAME:
 *  `df1491_0`/def 1527 and `df1494_0`/def 1530 (action 0 is a 0x7f blank frame —
 *  need the action-index word @0x812c8), the 4 op25 banners ([0x10C] @0x819ec),
 *  the map sliver df2123_0 (MapSetBack @0x94b0c), and the 2 def-less draw arms
 *  df2128_0/df2196_0. A move back — the effect-sprite hook deleted from
 *  `paintSceneFrame`, `focus93` no longer read from live `focusLine` effects, the
 *  VM marker writes removed from op60/op58/op67, or the boot 3BE counter reseeded
 *  to anything but 0 — reverts the pins below (permit-with-marker skips name the
 *  decoded extent `extentX @0xca02c`, never `frameAdjX @0xca144`, and never a draw).
 *
 *  NOT built, by design: op101 draws no image (shake amplitude via
 *  `SetEffShake @0xa81f8` — untouched) and no case 99 was added (the
 *  port halts on op99; zero reachable sites, nothing lost).
 *
 *  HARD RULE honored: no image is ever opened/viewed. Addresses,
 *  instruction words, ids, counts, and source-text scans only.
 *
 *  Owns: this file + tests/fixtures/rop4-effect-renderer/. Reads (never
 *  writes): src/**, public/assets4/images/cg.json + manifest, the native
 *  binary, coverage/reach fixtures. Builds the rop4 effect block:
 *  effect-sprites.js, boot.js paint lines (app.js untouched — pixels
 *  ride the frame like the popup icon), the VM evm394 marker writes
 *  (vm-rop4.js opcode arms only — state4.js untouched, the marker rides
 *  undefined pre-write).
 */


const ROOT = fileURLToPath(new URL('../', __TESTS_URL));
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const MAP = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-effect-renderer', 'renderer-map.json'), 'utf8'));
const COV = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-coverage', 'coverage.json'), 'utf8'));

const guestW32 = (addr) => BIN.readUInt32LE(addr);
function guestBranchTarget(at) {
  const word = guestW32(at);
  const op = (word >>> 24) & 0xf;
  assert.ok(op === 0xa || op === 0xb, `word @${at.toString(16)} is not a B/BL`);
  let imm = (word & 0xffffff) << 2;
  if (imm & 0x02000000) imm -= 0x04000000;
  return (at + 8 + imm) >>> 0;
}

/** All src .js files as text (for the zero-consumers scan; reads only). */
function srcJsFiles() {
  const out = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith('.js')) out.push(p);
    }
  };
  walk(path.join(ROOT, 'src'));
  return out;
}
/** Code (non-comment) lines mentioning `name(` — def + call sites, no prose. */
function codeHits(name) {
  const hits = [];
  for (const file of srcJsFiles()) {
    const lines = fs.readFileSync(file, 'utf8').split('\n');
    lines.forEach((line, i) => {
      const code = line.split('//')[0];
      const t = code.trim();
      if (t.startsWith('*') || t.startsWith('/*')) return;
      if (code.includes(`${name}(`)) hits.push(`${path.relative(ROOT, file).split(path.sep).join('/')}:${i + 1}:${t.slice(0, 100)}`);
    });
  }
  return hits;
}
/** Code (non-comment) lines mentioning a bare token (for baked-value scans). */
function codeTokenLines(relFile, token) {
  const lines = fs.readFileSync(path.join(ROOT, relFile), 'utf8').split('\n');
  const hits = [];
  lines.forEach((line, i) => {
    const code = line.split('//')[0];
    const t = code.trim();
    if (t.startsWith('*') || t.startsWith('/*')) return;
    if (code.includes(token)) hits.push(`${i + 1}:${t.slice(0, 100)}`);
  });
  return hits;
}

/* ---------------- 1. the seam: loader wired once per boot, cached ---------------- */

test('rop4 effect-renderer: loadCgImageGroup is defined once and called once per boot (boot.js)', () => {
  const hits = codeHits('loadCgImageGroup');
  // The df2120_0 digit-strip staging added one line to ROP4_CG_EFFECT_ASSETS
  // in images.js, so the definition moved 1135 -> 1138; move this back and it
  // names a line images.js no longer has (the CG list shrank again). Match on
  // code, not a fragile line number: the INTENT (one def + one boot call) is
  // the assertion.
  // [p4-H2 move-back] the paint-pipeline hunks (camera/icon/show-title hooks)
  // shifted boot.js, so the once-per-boot call's LINE number is no longer 597
  // — normalized away the same way images.js's is; the intent (one def + one
  // boot call) is unchanged.
  const norm = (arr) => arr.map((h) => h
    .replace(/^src\/packs\/rop4\/render\/images\.js:\d+:/, 'src/packs/rop4/render/images.js:<line>:')
    .replace(/^src\/packs\/rop4\/core\/boot\.js:\d+:/, 'src/packs/rop4/core/boot.js:<line>:'));
  assert.deepEqual(norm(hits), [
    'src/packs/rop4/core/boot.js:<line>:const group = await loadCgImageGroup(fetchJsonImages);',
    'src/packs/rop4/render/images.js:<line>:export async function loadCgImageGroup(fetchJson) {',
  ], 'loadCgImageGroup has exactly two code mentions: its definition and the once-per-boot call in cgPixelsForBoot');
  // A move back to the definition-only single hit would mean the loader
  // wiring was reverted: pixelsForCurrent would serve room groups only and
  // all 38 staged effect assets would go inert again (staged files, zero
  // drawn pixels). That regression is this assertion failing.
  const boot = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop4', 'core', 'boot.js'), 'utf8');
  assert.ok(boot.includes('cgPixelsForBoot'), 'boot.js caches the CG group beside pixelCache (cgPixelsForBoot)');
  assert.ok(boot.includes('loadSceneImageGroup'), 'boot.js still loads scene groups (the contrast)');
  assert.ok(boot.includes('loadBankImageGroup'), 'boot.js still loads bank groups (the contrast)');
});

test('rop4 effect-renderer: boot loads the 38-asset CG group exactly once, room list unmoved', async () => {
  let cgFetches = 0;
  const fetchJson = async (p) => {
    if (p === 'images/cg.json') cgFetches += 1;
    return JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', p), 'utf8'));
  };
  const { createRoP4Boot } = await import("../../../src/packs/rop4/core/boot.js");
  const boot = await createRoP4Boot({ fetchJson, canvas: null });
  await boot.drainOpening();
  // Room list byte-identical: scene 163 renders the committed 30-call list
  // off bg df523_0 — CG wiring adds no room entry and moves no room byte.
  const { list, bgAsset, bg } = await boot.renderRoom();
  assert.equal(bgAsset, 'df523_0', 'scene 163 bg unmoved');
  assert.deepEqual([bg.w, bg.h], [324, 240], 'scene 163 bg dims unmoved');
  assert.equal(list.calls.length, 30, 'scene 163 room list still 30 calls');
  assert.equal(list.calls[0].kind, 'background', 'room list still opens on the bg');
  // The CG group loads once per boot no matter how many frames paint:
  // pixelsForCurrent (via the room paint below) + two direct reads.
  const first = await boot.cgPixels();
  assert.deepEqual([...first.group.assets].sort(), [...ROP4_CG_EFFECT_ASSETS].sort(), 'cg group == resolver list (38/38)');
  assert.ok(first.pixels.has('df2124_0'), 'popup icon asset rides the cached group');
  const report = await boot.paintSceneFrame({});
  assert.equal(report.calls, 30, 'paint report still counts the 30 room calls');
  const second = await boot.cgPixels();
  assert.ok(first === second, 'second read returns the cached object (no refetch)');
  assert.equal(cgFetches, 1, 'images/cg.json fetched exactly once per boot');
  // First-room payload unmoved: the per-room fetch is still exactly its own
  // group (scene_0.json + 1 asset file = 130,492 B on disk and manifest).
  const stagedManifest = JSON.parse(fs.readFileSync(
    path.join(ROOT, 'public', 'assets4', 'images', 'manifest.json'), 'utf8'));
  assert.deepEqual(stagedManifest.sizes.firstRoom, { scene: 0, assets: 1, bytes: 130492 },
    'manifest first-room still 130,492 B (CG rides a separate once-per-boot fetch)');
});

test('rop4 effect-renderer: cg.json has zero src/ consumers (group URL included)', () => {
  assert.equal(cgImageGroupUrl(), '/assets4/images/cg.json', 'cg group URL pack-local');
  const hits = codeHits('cgImageGroupUrl');
  // Line-independent (the df2120_0 staging shifted images.js by a line): the
  // INTENT is "referenced only inside its own module (def + self-call)".
  const norm = (arr) => arr.map((h) => h.replace(/^src\/packs\/rop4\/render\/images\.js:\d+:/, 'src/packs/rop4/render/images.js:<line>:'));
  assert.deepEqual(norm(hits), [
    'src/packs/rop4/render/images.js:<line>:export function cgImageGroupUrl() {',
    'src/packs/rop4/render/images.js:<line>:const doc = await fetchJson(cgImageGroupUrl());',
  ], 'cgImageGroupUrl is referenced only inside its own module (def + self-call)');
  const app = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop4', 'index.js'), 'utf8');
  assert.ok(!app.includes('loadCgImageGroup') && !app.includes('cg.json'),
    'the browser host never fetches cg.json either');
});

test('rop4 effect-renderer: staged group is 38 assets / 169 children, none drawn by the effect renderer', () => {
  const doc = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'images', 'cg.json'), 'utf8'));
  assert.deepEqual(doc.assets, [...ROP4_CG_EFFECT_ASSETS], 'cg.json assets == resolver list (38/38)');
  assert.equal(doc.bindings.length, 13, '13 binding rows (9 opcode-carried + 4 op-less)');
  const manifest = JSON.parse(fs.readFileSync(
    path.join(ROOT, 'public', 'assets4', 'images', 'manifest.json'), 'utf8'));
  assert.deepEqual(manifest.coverage.cg, { records: 38, children: 169 }, 'manifest cg cell 38/169 (was 35/166; +argrole-23 -> 37/168 with gauges, +df2120 -> 38/169)');
});

/* ---------------- 2. native draw addresses, per family ---------------- */

test('rop4 effect-renderer: ops 20/21 SetEffectImage @0x87a0c -> LoadEvtSpr @0x81100; @0x811ac is DrawBattleFace, the event sprites are DrawEffSprite @0x837d4', () => {
  // [P4-C29, B-S11] the live draw: EventMgr::PreRender @0x8abfc -> DrawScreenEffect @0x83b54 (`b`) -> DrawEffSprite -> SP_DrawSprite @0x83944
  assert.equal(guestBranchTarget(0x8abfc), 0x83b54, '@0x8abfc -> DrawScreenEffect @0x83b54');
  assert.equal(guestBranchTarget(0x83b54), 0x837d4, 'DrawScreenEffect is `b DrawEffSprite @0x837d4`');
  assert.equal(guestBranchTarget(0x83944), 0xca4bc, 'DrawEffSprite -> SP_DrawSprite @0xca4bc');
  assert.equal(guestBranchTarget(0x8b168), 0x87a0c, '@0x8b168 -> SetEffectImage @0x87a0c');
  for (const at of [0x87a68, 0x87aa4, 0x87ac0]) {
    assert.equal(guestBranchTarget(at), 0x81100, `@${at.toString(16)} -> LoadEvtSpr @0x81100`);
  }
  assert.equal(guestBranchTarget(0x81178), 0xcb094, '@0x81178 -> SP_LoadSpriteRes @0xcb094');
  assert.equal(guestBranchTarget(0x8a6b8), 0x811ac, '@0x8a6b8 -> DrawBattleFace @0x811ac (PostRender\'s battle arm, not the event sprites)');
  assert.equal(guestBranchTarget(0x89730), 0x811ac, '@0x89730 -> DrawBattleFace @0x811ac (DrawBattle)');
  assert.equal(guestBranchTarget(0x81328), 0xca404, '@0x81328 -> SP_DrawSprite_Res @0xca404');
  assert.equal(guestBranchTarget(0x813bc), 0xca404, '@0x813bc -> SP_DrawSprite_Res @0xca404');
  assert.equal(FUNCTION_WIDTHS_ROP4[20], 4, 'op20 width 4 (N=4 GetFuncByteToken @0x874a4 @0x87a48)');
  assert.equal(FUNCTION_WIDTHS_ROP4[21], 8, 'op21 width 8 (N=8 GetFuncByteToken @0x874a4 @0x87a84)');
});

test('rop4 effect-renderer: op93 LoadFocusLine @0x810b4 immediates (def 1529 / img 1493)', () => {
  assert.equal(guestBranchTarget(0x8b9d0), 0x810b4, '@0x8b9d0 -> LoadFocusLine @0x810b4');
  assert.equal(guestW32(0x810d4), 0xe3a02e5f, '@0x810d4 mov r2,#0x5f0');
  assert.equal(guestW32(0x810e0), 0xe2822009, '@0x810e0 add #9 (-> def 1529)');
  assert.equal(guestW32(0x810d8), 0xe3a03e5d, '@0x810d8 mov r3,#0x5d0');
  assert.equal(guestW32(0x810e4), 0xe2833005, '@0x810e4 add #5 (-> img 1493)');
  assert.equal(guestBranchTarget(0x810ec), 0xcb094, '@0x810ec -> SP_LoadSpriteRes @0xcb094');
});

test('rop4 effect-renderer: op99 scroll slot tails to SetEffScroll @0xa7ec4 (op101 is shake, not scroll)', () => {
  // PC+8 correction (tests/rop4-sprite-positions.test.js): k=17 @0x88178 is
  // op99's scroll slot, NOT op101's — op101 (k=19 @0x8811c) tails to
  // SetEffShake @0xa81f8 and draws no image.
  assert.equal(guestBranchTarget(0x881c4), 0xa7ec4, '@0x881c4 -> SetEffScroll @0xa7ec4');
  assert.equal(guestBranchTarget(0x88134), 0xa81f8, '@0x88134 -> SetEffShake @0xa81f8 (op101, imageless)');
});

test('rop4 effect-renderer: op25 LoadEyePlay @0x80fbc immediates + draw @0x819e8', () => {
  assert.equal(guestBranchTarget(0x8b22c), 0x80fbc, '@0x8b22c -> LoadEyePlay @0x80fbc');
  assert.equal(guestW32(0x80fc0), 0xe3510008, '@0x80fc0 cmp r0,#8 (operand guard)');
  assert.equal(guestW32(0x80fe8), 0xe2812e62, '@0x80fe8 add 0x620');
  assert.equal(guestW32(0x80ff0), 0xe2822005, '@0x80ff0 add #5 (-> def 1573+r1)');
  assert.equal(guestW32(0x80ffc), 0xe3a03e61, '@0x80ffc mov r3,#0x610');
  assert.equal(guestW32(0x81004), 0xe283300b, '@0x81004 add #0xb (-> imgBase 1563)');
  assert.equal(guestBranchTarget(0x81010), 0xcb094, '@0x81010 -> SP_LoadSpriteRes @0xcb094');
  assert.equal(guestBranchTarget(0x8a730), 0x819e8, '@0x8a730 -> eye-play draw fn @0x819e8');
  assert.equal(guestBranchTarget(0x81aa8), 0xc9f2c, '@0x81aa8 -> SP_DrawSpriteEff @0xc9f2c');
});

test('rop4 effect-renderer: non-opcode draws (icon loop, popup kind-1, title table PC+8, map thunk)', () => {
  assert.equal(guestW32(0x8025c), 0xe3a01e89, '@0x8025c mov r1,#0x890 (icon img base)');
  assert.equal(guestW32(0x80260), 0xe2811004, '@0x80260 add r1,#4 (-> 0x894 = 2196)');
  assert.equal(guestBranchTarget(0x80060), 0x9ad80, '@0x80060 -> child fetch (icon loop @0x8000c draws)');
  assert.equal(guestBranchTarget(0x800b8), 0x9e6d4, '@0x800b8 -> image blit (icon loop @0x8000c draws)');
  assert.equal(guestW32(0x95e48), 0xe3a01d21, '@0x95e48 mov r1,#0x840 (popup img base)');
  assert.equal(guestW32(0x95e4c), 0xe281100c, '@0x95e4c add r1,#0xc (-> 0x84c = 2124)');
  assert.equal(guestBranchTarget(0x95e54), 0x9ea64, '@0x95e54 -> LoadGbmMerger (2124 into obj+0x130)');
  assert.equal(guestW32(0x95968), 0xe59d1044, 'kind-1 arm @0x95968 (op117 collect path, popup draw @0x9544c)');
  assert.equal(guestBranchTarget(0x95630), 0x9ad80, '@0x95630 -> child fetch (popup kind-1 draws child 1)');
  assert.equal(guestBranchTarget(0x95694), 0x9e63c, '@0x95694 -> image blit (popup kind-1 draws)');
  assert.equal(guestW32(0xccebc), 0x908ff103, '@0xccebc addls pc,pc,r3,lsl#2 (SetState dispatch)');
  assert.equal(guestBranchTarget(0xccec0), 0xccf84, 'DEFAULT @0xccf84 (table base @0xccec4 = PC+8, addls+4 is NOT case 0)');
  assert.equal(guestBranchTarget(0xccf10), 0xcd224, 'slot @0xccf10 (state 20) -> 2128 arm @0xcd224');
  assert.equal(guestW32(0xcd228), 0xe3a01e85, '@0xcd228 mov r1,#0x850 (= 2128)');
  assert.equal(guestBranchTarget(0xcd22c), 0x9ea64, '@0xcd22c -> LoadGbmMerger (title plates 2128)');
  assert.equal(guestBranchTarget(0x96a6c), 0x94b0c, '@0x96a6c -> MapSetBack draw thunk (unconditional)');
  assert.equal(guestBranchTarget(0x96740), 0x94a64, '@0x96740 -> MapSetBack draw @0x94a64 (mode-3 block)');
});

/* ---------------- 3. reachability: rank by player visibility ---------------- */

test('rop4 effect-renderer: reachable-site counts pin the visibility ranking', () => {
  const byOp = new Map(COV.ops.map((o) => [o.op, o]));
  assert.equal(byOp.get(101).reachSites, 1482, 'op101 eff-scroll reachSites 1482/1734 (rank 1)');
  assert.equal(byOp.get(93).reachSites, 718, 'op93 focus-line reachSites 718/805');
  assert.equal(byOp.get(20).reachSites, 149, 'op20 reachSites 149/188');
  assert.equal(byOp.get(21).reachSites, 14, 'op21 reachSites 14/18');
  assert.equal(byOp.get(25).reachSites, 36, 'op25 reachSites 36/63');
  assert.deepEqual(byOp.get(25).reachBankList, [26, 86], 'op25 reach banks [26,86]');
  assert.equal(byOp.get(75).reachSites, 35, 'op75 icon reachSites 35/35');
  assert.equal(byOp.get(117).reachSites, 69, 'op117 popup reachSites 69/80');
});

/* ---------------- 4. surface map: exists or does not ---------------- */

test('rop4 effect-renderer: fixture map agrees with the resolvers (ids only)', () => {
  assert.equal(MAP.format, 'roomofprey4-effect-renderer-map-v1', 'fixture format tag');
  assert.equal(MAP.families.length + MAP.draws.length, 8, '4 opcode families + 4 non-opcode draws');
  assert.equal(effectCgAssetForImage(0), 'df1491_0', 'op20 image 0 -> 1491');
  assert.equal(effectCgAssetForImage(2), 'df1493_0', 'op93 focus-line image 2 -> 1493');
  assert.equal(effectCgAssetForImage(4), 'df1495_0', 'op20 image 4 -> 1495 (t0=4 alias through the ops 20/21 path)');
  assert.deepEqual(eyePlayCgAssets(0), ['df1572_0', 'df1563_0'], 'op25 operand 0 banners');
  assert.deepEqual(eyePlayCgAssets(1), ['df1572_0', 'df1564_0'], 'op25 operand 1 banners');
  assert.deepEqual(eyePlayCgAssets(8), ['df1572_0', 'df1571_0'], 'op25 operand 8 banners');
  assert.equal(iconThumbsCgAsset(), 'df2196_0', 'op75 icon thumbs');
  assert.equal(collectPopupCgAsset(), 'df2124_0', 'op117 collect popup');
  assert.equal(mapSliverCgAsset(), 'df2123_0', 'frame-init map sliver');
  assert.equal(titlePlatesCgAsset(), 'df2128_0', 'title-boot plates');
  const staged = new Set(ROP4_CG_EFFECT_ASSETS);
  for (const row of [...MAP.families, ...MAP.draws]) {
    for (const a of (row.assets ?? [row.asset])) assert.ok(staged.has(a), `${a} is a staged cg.json asset`);
  }
});

test('rop4 effect-renderer: effect-sprites.js exists and owns 20/21+93+25; renderer/cg-overlay still absent', () => {
  assert.ok(fs.existsSync(path.join(ROOT, 'src', 'packs', 'rop4', 'render', 'effect-sprites.js')),
    'effect-sprites.js exists (ops 20/21 + op93 + op25 at reversed origins, live words only)');
  assert.ok(!fs.existsSync(path.join(ROOT, 'src', 'packs', 'rop4', 'render', 'effect-renderer.js')),
    'no effect-renderer module (that name stays unbuilt; positions spec pins its absence)');
  assert.ok(!fs.existsSync(path.join(ROOT, 'src', 'packs', 'rop4', 'render', 'cg-overlay.js')),
    'no cg-overlay module either');
  const boot = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop4', 'core', 'boot.js'), 'utf8');
  assert.ok(boot.includes('effect-sprites.js'), 'boot.js imports the effect-sprite module');
  assert.ok(boot.includes('resolveFocusChild'), 'boot.js resolves focus pixels from the cached CG group');
  assert.ok(boot.includes('focus93'), 'boot.js reports the op93 paint (focus93, null when the gate says no)');
  assert.ok(boot.includes('eyeRecordGate'), 'boot.js enforces the op25 record gate');
  // [P4-C29, B-S11] the ops 20/21 sprites are DrawEffSprite's (@0x837d4): boot builds its leaf calls; the battle-face hook is gone
  assert.ok(boot.includes('evtSprUnitOps'), 'boot.js builds the DrawEffSprite leaf calls of the VM\'s frame record');
  assert.ok(boot.includes('evtSprPrepare'), 'boot.js loads the slots\' resources before a frame paints them');
  assert.ok(!boot.includes('evtSprScreenPos('), 'no DrawBattleFace placement for the event sprites');
  assert.ok(!boot.includes('evtSprPostRenderGate('), 'no battle-busy gate on the event sprites (DrawEffSprite has none)');
  assert.ok(!boot.includes('evtSprAnim3BE'), 'no 0x3BE counter on the event sprites');
  // A move back (hook deleted, or focus93 no longer read from live
  // focusLine effects) reverts df1493_0 to inert: exactly the boot
  // paint tests below fail.
});

test('rop4 effect-renderer: no case 99 added, op101 left alone (imageless shake)', () => {
  const vm = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop4', 'core', 'vm.js'), 'utf8');
  assert.ok(!vm.includes('case 99:'), 'vm has no case 99 (op99 scroll halts; nothing added speculatively)');
  assert.ok(vm.includes("strength, via: 'SetEffShake'"), 'port banks op101 strength as shake envelope (no image)');
  const mod = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop4', 'render', 'effect-sprites.js'), 'utf8');
  assert.deepEqual(codeTokenLines('src/packs/rop4/render/effect-sprites.js', 'case 99'), [],
    'effect-sprites.js adds no case 99 either (prose may name it; code must not)');
  assert.deepEqual(codeTokenLines('src/packs/rop4/render/effect-sprites.js', 'op101('), [], 'no op101 image path in code (prose only)');
});

test('rop4 effect-renderer: VM banks these as effect records with no pixel consumer of its own', () => {
  const vm = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop4', 'core', 'vm.js'), 'utf8');
  for (const t of ["type: 'effectImage'", "type: 'focusLine'", "type: 'battleCheck'", "type: 'iconImage'"]) {
    assert.ok(vm.includes(t), `vm banks ${t} records`);
  }
  assert.ok(vm.includes("type: 'screenEffect'"), 'vm banks screenEffect records (op101)');
  assert.ok(!vm.includes('1491') && !vm.includes('loadCgImageGroup') && !vm.includes('cg.json'),
    'the VM never references staged pixels (reader-side gap, not writer-side)');
});

/* ---------------- 5. the pin, rewritten forward: 2 draw in boot, 26 at the renderer ---------------- */

test('rop4 effect-renderer: 2 draw in boot (popup + focus), the 24 event sprites draw at the renderer (rop4-spritedef-build)', async () => {
  const { createRoP4Boot } = await import("../../../src/packs/rop4/core/boot.js");
  const fetchJson = async (p) => JSON.parse(
    fs.readFileSync(path.join(ROOT, 'public', 'assets4', p), 'utf8'));
  globalThis.ImageData = globalThis.ImageData ?? class {
    constructor(w, h) { this.width = w; this.height = h; this.data = new Uint8ClampedArray(w * h * 4); }
  };
  const boot = await createRoP4Boot({ fetchJson, canvas: null });
  await boot.drainOpening();
  // Clean frame: popup unparked, no focus latch, no sprites, no eye —
  // every family null, room list unmoved.
  const plain = await boot.paintSceneFrame({});
  assert.equal(plain.popup, null, 'unparked frame carries no popup paint');
  assert.equal(plain.focus93, null, 'unlatched frame carries no focus paint');
  assert.equal(plain.evtSpr, null, 'sprite-free frame carries no evt-spr skip');
  assert.equal(plain.eye25, null, 'check-free frame carries no eye skip');
  assert.equal(plain.calls, 30, 'room list unmoved');
  // Focus latch live -> df1493_0 draws (the second of the two).
  boot.session.effects.push({
    type: 'focusLine', mapId: 163, opcode: 93, operands: [1], load: true, via: 'LoadFocusLine',
  });
  const lit = await boot.paintSceneFrame({});
  assert.equal(lit.focus93.asset, 'df1493_0', 'boot LIVE hook: 2 draw (df2124_0 popup + df1493_0 focus); the 24 event sprites draw at the renderer (rop4-spritedef-build)');
  assert.equal(lit.calls, 30, 'focus is overlay, never a room entry');
});

/* ---------------- 6. paint proof: counts only, never a view ---------------- */

/** Disciplined painted-pixel count (alpha > 127 AND r+g+b > 30), integer counts only. */
function countPaintedRgba(rgba, count) {
  let n = 0;
  for (let i = 0; i < count; i += 1) {
    if (rgba[i * 4 + 3] > 127 && (rgba[i * 4] + rgba[i * 4 + 1] + rgba[i * 4 + 2]) > 30) n += 1;
  }
  return n;
}

async function cgMap() {
  const { createRoP4Boot } = await import("../../../src/packs/rop4/core/boot.js");
  const fetchJson = async (p) => JSON.parse(
    fs.readFileSync(path.join(ROOT, 'public', 'assets4', p), 'utf8'));
  const boot = await createRoP4Boot({ fetchJson, canvas: null });
  await boot.drainOpening();
  return boot.cgPixels();
}

function blankTarget(w, h) {
  return { data: new Uint8ClampedArray(w * h * 4), width: w, height: h };
}

/** Every disciplined source pixel lands buffer-exact (exact RGB, alpha 255). */
function assertBufferExact(target, sprite, x, y) {
  let painted = 0;
  let exact = 0;
  for (let i = 0; i < sprite.w * sprite.h; i += 1) {
    const a = sprite.rgba[i * 4 + 3];
    const s = sprite.rgba[i * 4] + sprite.rgba[i * 4 + 1] + sprite.rgba[i * 4 + 2];
    if (!(a > 127 && s > 30)) continue;
    painted += 1;
    const dx = x + (i % sprite.w);
    const dy = y + Math.floor(i / sprite.w);
    const d = (dy * target.width + dx) * 4;
    const s4 = i * 4;
    if (target.data[d] === sprite.rgba[s4] && target.data[d + 1] === sprite.rgba[s4 + 1]
      && target.data[d + 2] === sprite.rgba[s4 + 2] && target.data[d + 3] === 255) exact += 1;
  }
  return { painted, exact };
}

test('rop4 effect-renderer: df2124 child 1 is 373 painted pixels under pack-4 black-opaque', async () => {
  const { expandStagedChild } = await import("../../../src/packs/rop4/render/images.js");
  const {
    layoutRoP4ItemPopup,
    popupIconPlacement,
    resolvePopupIconPixels,
    describeRoP4ItemPopupIcon,
  } = await import("../../../src/packs/rop4/render/itempopup.js");
  const {
    compositePopupIcon,
    countRop4PaintedPixels,
  } = await import("../../../src/packs/rop4/render/layout-helpers.js");
  const { createRoP4Boot } = await import("../../../src/packs/rop4/core/boot.js");
  const fetchJson = async (p) => JSON.parse(
    fs.readFileSync(path.join(ROOT, 'public', 'assets4', p), 'utf8'));
  const boot = await createRoP4Boot({ fetchJson, canvas: null });
  await boot.drainOpening();
  const cg = await boot.cgPixels();
  const icon = resolvePopupIconPixels(cg.pixels);
  assert.equal(icon.asset, 'df2124_0', 'kind-1 arm paints the collect-popup container');
  assert.equal(icon.child, 1, 'kind-1 arm paints child 1 (@0x95630 fetch / @0x95694 blit)');
  assert.deepEqual([icon.w, icon.h], [26, 28], 'staged child-1 dims');
  assert.equal(countRop4PaintedPixels(icon.rgba, icon.w * icon.h), 373,
    'child 1 paints 373 disciplined pixels (alpha > 127 AND r+g+b > 30)');
  assert.equal(countPaintedRgba(icon.rgba, icon.w * icon.h), 373,
    'independent recount agrees (no shared-code mirage)');
  // Pack 4's rule, pinned on staged bytes: df2124_0 child 0 carries 56
  // opaque-black pixels (alpha 255, r+g+b == 0) through the DEFAULT
  // key-only expansion. A packs-1-3 transparent-black rule would zero all
  // 56 — the compositing below must use pack 4's rule.
  const child0 = cg.pixels.get('df2124_0').children[0];
  const rgba0 = expandStagedChild(child0);
  let opaqueBlack = 0;
  for (let i = 0; i < child0.w * child0.h; i += 1) {
    if (rgba0[i * 4 + 3] > 127 && (rgba0[i * 4] + rgba0[i * 4 + 1] + rgba0[i * 4 + 2]) === 0) opaqueBlack += 1;
  }
  assert.equal(opaqueBlack, 56, 'child 0 keeps 56 opaque-black pixels (pack-4 black-OPAQUE, not keyed away)');
  // A blank canvas scores 0 by construction — the predicate's floor.
  const blank = new Uint8ClampedArray(400 * 240 * 4);
  assert.equal(countRop4PaintedPixels(blank, 400 * 240), 0, 'blank canvas scores 0');
  // Placement is the decoded native struct S (+0x14,+0x37) at the 400x240 fixture halves.
  // move back means: the fallback centering (187,164) returned in place of @0x9544c.
  const layout = layoutRoP4ItemPopup({ opcode: 117, kind: 'profile', id: 10 });
  assert.deepEqual({ ...popupIconPlacement(layout) }, { x: 20, y: 55, w: 26, h: 28 },
    'icon sits at the native collect-popup position (@0x9544c, S7c+0x14 / S80+0x37)');
  const desc = describeRoP4ItemPopupIcon(layout);
  assert.equal(desc.asset, 'df2124_0');
  assert.equal(desc.child, 1);
  assert.match(desc.position, /@0x9544c/, 'placement cites the native draw routine');
  // Unit composite into a blank buffer: 373 painted, 0 clipped.
  const target = blankTarget(400, 240);
  const done = compositePopupIcon(target, icon, { x: 20, y: 55 });
  assert.deepEqual({ ...done.clipped }, { left: 0, top: 0, right: 0, bottom: 0 }, 'no clipping at the native placement');
  assert.equal(countRop4PaintedPixels(target.data, 400 * 240), 373, 'composited buffer scores exactly the icon count');
});

test('rop4 effect-renderer: the collect card is the HUD frame\'s, not a room-frame composite (no popup paint in paintSceneFrame)', async () => {
  // [rop4-parity-ui] The pre-audit compositor painted df2124_0 into the room frame for a parked 'itemPopup' wait. Natively the card is
  // GameFrame::DrawCollectPopup @0x9544c in PostRender (src/ui/rop4/frames/collectpopup.js, replayed against the shipped routine by
  // tests/rop4-parity-ui-hud2.test.js: kind 0 item icon df483_0, kinds 1..3 df2124_0 child kind at (20, 55), kind 4 child 4 bottom right),
  // free-running and never a VM wait; paintSceneFrame draws the room only.
  const realImageData = globalThis.ImageData;
  globalThis.ImageData = class {
    constructor(w, h) { this.width = w; this.height = h; this.data = new Uint8ClampedArray(w * h * 4); }
  };
  try {
    const { createRoP4Boot } = await import("../../../src/packs/rop4/core/boot.js");
    const { resolvePopupIconPixels } = await import("../../../src/packs/rop4/render/itempopup.js");
    const fetchJson = async (p) => JSON.parse(
      fs.readFileSync(path.join(ROOT, 'public', 'assets4', p), 'utf8'));
    const canvas = {
      width: 0, height: 0,
      getContext: () => ({
        putImageData: () => {},
        strokeRect: () => {}, fillRect: () => {}, fillText: () => {},
        set fillStyle(_) {}, set strokeStyle(_) {}, set globalAlpha(_) {},
      }),
    };
    const boot = await createRoP4Boot({ fetchJson, canvas });
    await boot.drainOpening();
    const plain = await boot.paintSceneFrame({});
    assert.equal(plain.popup, null, 'unparked frame carries no popup paint');
    assert.equal(plain.calls, 30, 'room list unmoved');
    // a queued card and the (never reached) legacy wait name change nothing in the room frame
    boot.session.effects.push({
      type: 'profileSwitch', mapId: 163, opcode: 117, operands: [10],
      id: 10, value: 1, before: 0, wrote: true, popupFired: true, via: 'SetSwitch75',
    });
    boot.session.queueCollect4(1, 10);
    const rep = await boot.paintSceneFrame({});
    assert.equal(rep.calls, 30, 'room list still 30 calls');
    assert.equal(rep.popup, null, 'the room frame paints no popup: the HUD frame owns the card');
    // the staged icon the HUD frame blits is still the 373-pixel decode
    const cg = await boot.cgPixels();
    const icon = resolvePopupIconPixels(cg.pixels);
    assert.deepEqual([icon.asset, icon.child, icon.w, icon.h], ['df2124_0', 1, 26, 28], 'df2124_0 child 1 is staged (26x28)');
  } finally {
    if (realImageData === undefined) delete globalThis.ImageData;
    else globalThis.ImageData = realImageData;
  }
});

test('rop4 effect-renderer: ops 20/21 paint at the reversed origin (df1495_0 child 0: 7,317)', async () => {
  const {
    evtSprScreenPos,
    evtSprChildIndex,
    evtSprPostRenderGate,
    resolveEvtSprChild,
    compositeEffectSprite,
    describeEffectSpriteDraw,
  } = await import("../../../src/packs/rop4/render/effect-sprites.js");
  const { countRop4PaintedPixels } = await import("../../../src/packs/rop4/render/layout-helpers.js");
  const cg = await cgMap();
  // Live words (caller-read, never baked): X0 = 50 + 4*10 = 90
  // (@0x81218/@0x811f4/@0x81230); Y0 = 100 + 20 = 120
  // (@0x811dc/@0x811e0/@0x812ac); the action-frame extents now come from the
  // decoded definition (evtSprDefPlacement, @0xca02c/@0xca03c) — fed through 0/0
  // here to isolate the origin arithmetic (the real df1531 extents + every
  // record's decoded placement are proven in tests/rop4-spritedef-build.test.js).
  // move back: a frameAdjX/frameAdjY word here (the removed caller-adjustment
  // refusal) means the def stopped feeding placement and the 24 event sprites
  // went dark again.
  const at = evtSprScreenPos({ evm394: 50, evm3BE: 10, d4: 20, d8: 100, extentX: 0, extentY: 0 });
  assert.deepEqual({ ...at }, { x: 90, y: 120 }, 'reversed origin arithmetic (no immediates, no constants)');
  // Record gate open (state 2 draws; 0/1/4/5 do not — proven below).
  assert.equal(evtSprPostRenderGate(2), true, 'PostRender @0x8a6b8 draws state 2');
  // Child: action byte 0 & 0x1f = 0 (the op20 t0=4 alias record df1495_0,
  // 80x120, single staged child — shared with op99's scroll image).
  const child = evtSprChildIndex(0, cg.pixels.get('df1495_0').children.length);
  assert.equal(child, 0, 'action-byte & 0x1f (@0xca00c)');
  const spr = resolveEvtSprChild(cg.pixels, 4, child);
  assert.equal(spr.asset, 'df1495_0', 'op20 image 4 -> 1495 (alias, same staged record)');
  assert.deepEqual([spr.w, spr.h], [80, 120], 'staged child dims');
  assert.equal(countRop4PaintedPixels(spr.rgba, spr.w * spr.h), 7317,
    '7,317 disciplined pixels (alpha > 127 AND r+g+b > 30)');
  assert.equal(countPaintedRgba(spr.rgba, spr.w * spr.h), 7317, 'independent recount agrees');
  const desc = describeEffectSpriteDraw({
    family: 'ops20/21', op: 20, asset: spr.asset, child, x: at.x, y: at.y,
    draw: '@0x811ac', arm: '@0x8a6b8',
  });
  assert.equal(desc.asset, 'df1495_0');
  // Composite into a blank buffer at the reversed origin: exact fit
  // (90+80 x 120+120 inside 400x240), zero clipped, buffer-exact.
  // [p4-H9] the anchor word CENTRES: @0xca17c bakes 0x12 into the join's
  // DrawEffect, @0x6835c/@0x68368 subtract half the cell — box top-left
  // (90-40, 120-60) = (50,60).
  const target = blankTarget(400, 240);
  const done = compositeEffectSprite(target, spr, { x: at.x, y: at.y });
  assert.deepEqual({ ...done.placedAt }, { x: 50, y: 60 }, 'drawn box = anchor minus half the footprint');
  assert.deepEqual({ ...done.anchor }, { x: 90, y: 120 }, 'the word is echoed as the anchor');
  assert.deepEqual({ ...done.clipped }, { left: 0, top: 0, right: 0, bottom: 0 }, 'no clipping at the reversed origin');
  assert.equal(countRop4PaintedPixels(target.data, 400 * 240), 7317, 'composited buffer scores exactly the sprite count');
  const { painted, exact } = assertBufferExact(target, spr, 50, 60);
  assert.equal(painted, 7317, 'sprite holds 7,317 disciplined pixels');
  assert.equal(exact, 7317, 'all 7,317 land buffer-exact at the reversed origin');
});

test('rop4 effect-renderer: ops 20/21 child mask (action 0x26 -> 6, df1491_0: 1,527)', async () => {
  const {
    evtSprChildIndex,
    resolveEvtSprChild,
    compositeEffectSprite,
  } = await import("../../../src/packs/rop4/render/effect-sprites.js");
  const { countRop4PaintedPixels } = await import("../../../src/packs/rop4/render/layout-helpers.js");
  const cg = await cgMap();
  const child = evtSprChildIndex(0x26, cg.pixels.get('df1491_0').children.length);
  assert.equal(child, 6, '0x26 & 0x1f = 6 (@0xca00c, not the raw byte)');
  const spr = resolveEvtSprChild(cg.pixels, 0, child);
  assert.equal(spr.asset, 'df1491_0', 'op20 image 0 -> 1491');
  assert.equal(countRop4PaintedPixels(spr.rgba, spr.w * spr.h), 1527, '1,527 disciplined pixels');
  assert.equal(countPaintedRgba(spr.rgba, spr.w * spr.h), 1527, 'independent recount agrees');
  // [p4-H9] the 121x74 child CENTRES on the word (@0x9e5c0 → @0x6835c):
  // anchor (10+60, 10+37) = (70,47) lands the box exactly at (10,10).
  const target = blankTarget(400, 240);
  const doneMask = compositeEffectSprite(target, spr, { x: 10 + (spr.w >> 1), y: 10 + (spr.h >> 1) });
  assert.deepEqual({ ...doneMask.placedAt }, { x: 10, y: 10 }, 'centred box top-left');
  assert.equal(countRop4PaintedPixels(target.data, 400 * 240), 1527, 'composited buffer scores exactly the sprite count');
});

test('rop4 effect-renderer: op93 paints the live centre (df1493_0 child 0: 2,312)', async () => {
  const {
    focusScreenPos,
    focusRecordGate,
    focusChildIndex,
    resolveFocusChild,
    compositeEffectSprite,
  } = await import("../../../src/packs/rop4/render/effect-sprites.js");
  const {
    readRoP4DisplayLive,
    displayHalves,
    countRop4PaintedPixels,
  } = await import("../../../src/packs/rop4/render/layout-helpers.js");
  const cg = await cgMap();
  // Display halves read live (paint arg -> canvas -> registry); origin
  // halves structurally 0 (no scroll layer on the host paint path).
  const live = readRoP4DisplayLive({ canvasW: 400, canvasH: 240, fallbackW: 1, fallbackH: 1 });
  assert.deepEqual({ ...live }, { w: 400, h: 240 }, 'live view size (canvas wins over fallback)');
  const halves = displayHalves(live, 0, 0);
  const at = focusScreenPos(halves);
  assert.deepEqual({ ...at }, { x: 200, y: 120 }, 'device-derived centre (zero immediates)');
  // Record gate: load latch 0 draws; free 0xff does not.
  assert.equal(focusRecordGate(0), true, 'PostRender @0x8a558 draws while +0x2ce == 0');
  assert.equal(focusRecordGate(0xff), false, 'free arm (0xff) draws nothing');
  // Child: live counter 0 -> child 0 (89x83, 4 staged children).
  const child = focusChildIndex(0, cg.pixels.get('df1493_0').children.length);
  assert.equal(child, 0, 'counter [evm+0x310] (++ per draw @0x837ac)');
  const spr = resolveFocusChild(cg.pixels, child);
  assert.equal(spr.asset, 'df1493_0', 'img 1493 (mov @0x810d8 + add @0x810e4)');
  assert.deepEqual([spr.w, spr.h], [89, 83], 'staged child-0 dims');
  assert.equal(countRop4PaintedPixels(spr.rgba, spr.w * spr.h), 2312,
    '2,312 disciplined pixels (alpha > 127 AND r+g+b > 30)');
  assert.equal(countPaintedRgba(spr.rgba, spr.w * spr.h), 2312, 'independent recount agrees');
  const target = blankTarget(400, 240);
  const done = compositeEffectSprite(target, spr, { x: at.x, y: at.y });
  // [p4-H9] focus blits via @0x837a8 -> @0xca404 -> the @0xc9f2c join (hard
  // 0x12 @0xca17c): the CENTRE word (200,120) draws the 89x83 child's box at
  // (200-44, 120-41) = (156,79) (@0x6835c/@0x68368).
  assert.deepEqual({ ...done.placedAt }, { x: 156, y: 79 }, 'centred box on the live word');
  assert.deepEqual({ ...done.clipped }, { left: 0, top: 0, right: 0, bottom: 0 }, 'no clipping at the live centre');
  assert.equal(countRop4PaintedPixels(target.data, 400 * 240), 2312, 'composited buffer scores exactly the sprite count');
  const { painted, exact } = assertBufferExact(target, spr, 156, 79);
  assert.equal(painted, 2312, 'sprite holds 2,312 disciplined pixels');
  assert.equal(exact, 2312, 'all 2,312 land buffer-exact at the live centre');
});

test('rop4 effect-renderer: op25 paints both arms (slot0 df1572_0: 2,421; slot1 df1563_0: 9,644)', async () => {
  const {
    eyeScreenPos,
    eyeRecordGate,
    eyeChildIndex,
    resolveEyeRow,
    compositeEffectSprite,
  } = await import("../../../src/packs/rop4/render/effect-sprites.js");
  const { countRop4PaintedPixels } = await import("../../../src/packs/rop4/render/layout-helpers.js");
  const cg = await cgMap();
  const halves = (match140) => ({ d2: 0, d4: 0, d6: 400, d8: 240, match140 });
  // Main arm ([0x140]==0): X = 0+400-0x69 = 295; Y = 0+0x11+(240>>1) = 137.
  const main = eyeScreenPos(halves(0));
  assert.deepEqual({ ...main }, { x: 295, y: 137, arm: 'main' }, 'main arm (@0x81a20-@0x81a3c)');
  // Alt arm ([0x140]!=0): X = 0+0x69 = 105; Y = 0+0x36+(400>>1) = 254.
  const alt = eyeScreenPos(halves(1));
  assert.deepEqual({ ...alt }, { x: 105, y: 254, arm: 'alt' }, 'alt arm (@0x81b18-@0x81b28, both arms implemented)');
  // Record gates: F7 AND 10C; either zero draws nothing.
  assert.equal(eyeRecordGate({ flagF7: 1, cell10C: 1 }), true, 'both latches draw');
  assert.equal(eyeRecordGate({ flagF7: 0, cell10C: 1 }), false, 'F7 == 0 draws nothing');
  assert.equal(eyeRecordGate({ flagF7: 1, cell10C: 0 }), false, '[0x10C] == 0 draws nothing');
  // Slot0 (df1572_0, always) child 0 at the main origin; the 400-wide
  // target clips it, so prove on a roomier buffer (canvas reality is
  // reported, never hidden — target size is scaffolding, not an origin).
  const slot = eyeChildIndex({ slotF8: 0, frame138: 0, childCount: 5 });
  assert.equal(slot, 0, 'slot + frame (@0x81a5c/@0x81ab8)');
  const spr0 = resolveEyeRow(cg.pixels, 0, 0, slot);
  assert.equal(spr0.asset, 'df1572_0', 'operand 0 slot0 (always)');
  assert.equal(countRop4PaintedPixels(spr0.rgba, spr0.w * spr0.h), 2421, '2,421 disciplined pixels');
  assert.equal(countPaintedRgba(spr0.rgba, spr0.w * spr0.h), 2421, 'independent recount agrees');
  const wide = blankTarget(800, 480);
  const done0 = compositeEffectSprite(wide, spr0, { x: main.x, y: main.y });
  // [p4-H9] @0x81aa8 calls the join DIRECTLY (hard 0x12 @0xca17c): the
  // 208x107 row CENTRES on the word — (295-104, 137-53) = (191,84).
  assert.deepEqual({ ...done0.placedAt }, { x: 191, y: 84 }, 'centred main-arm box (@0x6835c/@0x68368)');
  assert.deepEqual({ ...done0.clipped }, { left: 0, top: 0, right: 0, bottom: 0 }, 'no clipping on the roomier buffer');
  assert.equal(countRop4PaintedPixels(wide.data, 800 * 480), 2421, 'main-arm buffer scores exactly the row count');
  const { painted: p0, exact: e0 } = assertBufferExact(wide, spr0, 191, 84);
  assert.equal(p0, 2421, 'row holds 2,421 disciplined pixels');
  assert.equal(e0, 2421, 'all 2,421 land buffer-exact on the main arm');
  // Slot1 banner row (operand 0 -> df1563_0) resolves and paints at the
  // module layer; the banner-switch word that selects it per frame is
  // the bounded unknown, so the boot fails closed on it (proven below).
  const spr1 = resolveEyeRow(cg.pixels, 0, 1, 0);
  assert.equal(spr1.asset, 'df1563_0', 'operand 0 slot1 banner');
  assert.equal(countRop4PaintedPixels(spr1.rgba, spr1.w * spr1.h), 9644, '9,644 disciplined pixels');
  assert.equal(countPaintedRgba(spr1.rgba, spr1.w * spr1.h), 9644, 'independent recount agrees');
  const wide1 = blankTarget(800, 480);
  compositeEffectSprite(wide1, spr1, { x: main.x, y: main.y });
  assert.equal(countRop4PaintedPixels(wide1.data, 800 * 480), 9644, 'banner-row buffer scores exactly its count');
  // Alt-arm placement composites the same row without clipping on the
  // roomier buffer (native alt-Y is device-dependent; live halves rule).
  const wideAlt = blankTarget(800, 480);
  const doneAlt = compositeEffectSprite(wideAlt, spr0, { x: alt.x, y: alt.y });
  assert.deepEqual({ ...doneAlt.clipped }, { left: 0, top: 0, right: 0, bottom: 0 }, 'no clipping on the alt arm either');
  assert.equal(countRop4PaintedPixels(wideAlt.data, 800 * 480), 2421, 'alt-arm buffer scores exactly the row count');
});

/* ---------------- 7. fail-closed: the gate saying no draws nothing ---------------- */

test('rop4 effect-renderer: ops 20/21 gates fail closed (states 0/1/4/5 draw nothing; missing words named)', async () => {
  const {
    evtSprPostRenderGate,
    evtSprScreenPos,
    evtSprChildIndex,
  } = await import("../../../src/packs/rop4/render/effect-sprites.js");
  for (const s of [0, 1, 4, 5]) {
    assert.equal(evtSprPostRenderGate(s), false, `PostRender @0x8a6b8 skips state ${s}`);
  }
  for (const s of [2, 3, 6, 7]) {
    assert.equal(evtSprPostRenderGate(s), true, `PostRender @0x8a6b8 draws state ${s}`);
  }
  // PIN MOVED FORWARD (battle-draw-build job): {0,1,4,5} are no longer a
  // dead refusal. The native @0x8a690-@0x8a6ac routes those states to
  // DrawBattle @0x89604 (`bl @0x8a6f0`), and the port now routes them
  // through rop4BattlePostRenderArm -> compositeBattlePostRender
  // (src/render/rop4/battle.js) instead of painting nothing. The evt-spr
  // gate above is unchanged and still correct (DrawBattle owns that frame).
  // move-back-means: deleting src/render/rop4/battle.js + the {0,1,4,5} arm
  // and hook in effect-sprites.js restores the blank room frame this pinned;
  // this import fails first.
  const { rop4BattlePostRenderArm, compositeBattlePostRender } = await import("../../../src/packs/rop4/legacy-v1/render/battle.js");
  for (const s of [0, 1, 4, 5]) {
    assert.equal(rop4BattlePostRenderArm(s), true, `PostRender @0x8a6ac routes state ${s} to DrawBattle @0x89604 (was: painted nothing)`);
  }
  for (const s of [2, 3]) {
    assert.equal(rop4BattlePostRenderArm(s), false, `state ${s} stays on the evt-spr/face/text path`);
  }
  assert.equal(typeof compositeBattlePostRender, 'function', 'the battle hook is the {0,1,4,5} arm');
  // stub 2d ctx (a plain empty buffer): fixture data, never a live sample.
  const noBattle = compositeBattlePostRender(
    { getImageData: () => ({ data: new Uint8ClampedArray(400 * 240 * 4), width: 400, height: 240 }), putImageData: () => {} },
    { w: 400, h: 240, battle: { state: 2 }, frame: 0 },
  );
  assert.equal(noBattle.visible, false, 'state 2 is not a battle arm (no battle paint)');
  assert.throws(() => evtSprScreenPos({ d4: 0, d8: 240 }),
    /evm394.*@0x81218/, 'missing X0 base names s16[evm+0x394] @0x81218');
  assert.throws(() => evtSprScreenPos({ evm394: 0, d4: 0, d8: 240 }),
    /evm3BE.*@0x811f4/, 'missing X0 stride names s16[evm+0x3BE] @0x811f4');
  assert.throws(() => evtSprScreenPos({ evm394: 0, evm3BE: 0, d4: 0, d8: 240 }),
    /extentX.*@0xca02c/, 'missing action-frame extent names the decoded width extent @0xca02c (leaf @0xd2818)');
  // move back: the old refusal named the caller frame adjustment `frameAdjX
  // @0xca144`; the def now supplies the extents, so a permitted record with no
  // resolved extent names the extent read instead (the two blank-action defs
  // and the banners still fail closed by name — @0x812c8 / [0x10C] @0x819ec).
  assert.throws(() => evtSprChildIndex(7, 1),
    /count gate @0xca19c/, 'child past the staged count names the count gate');
});

test('rop4 effect-renderer: op93 + op25 gates fail closed (0xff / 0 / missing named)', async () => {
  const {
    focusRecordGate,
    focusChildIndex,
    eyeRecordGate,
    eyeChildIndex,
    resolveEyeRow,
  } = await import("../../../src/packs/rop4/render/effect-sprites.js");
  assert.equal(focusRecordGate(0xff), false, 'free arm (0xff @0x80a84) draws nothing');
  assert.throws(() => focusChildIndex(4, 4), /staged count 4/, 'focus child past count names it');
  assert.equal(eyeRecordGate({ flagF7: 0, cell10C: 0 }), false, 'both gates zero draws nothing');
  assert.throws(() => eyeRecordGate({ flagF7: 1 }), /@0x819ec/, 'missing [0x10C] names @0x819ec');
  assert.throws(() => eyeRecordGate({ cell10C: 1 }), /@0x8a520/, 'missing [0xF7] names @0x8a520');
  assert.throws(() => eyeChildIndex({ slotF8: 0, frame138: 9, childCount: 5 }), /staged count 5/, 'eye child past count names it');
  assert.throws(() => resolveEyeRow(new Map(), 2, 0, 0), /operand 2/, 'unobserved operand 2 fails closed (corpus {0,1,8})');
  assert.throws(() => resolveEyeRow(new Map(), 9, 0, 0), /operand 9/, 'guard operand 9 fails closed');
});

/* ---------------- 8. origins are read live: zero baked values ---------------- */

test('rop4 effect-renderer: positions follow the live display (no baked origin)', async () => {
  const {
    focusScreenPos,
    eyeScreenPos,
  } = await import("../../../src/packs/rop4/render/effect-sprites.js");
  const {
    readRoP4DisplayLive,
    displayHalves,
  } = await import("../../../src/packs/rop4/render/layout-helpers.js");
  // Precedence: explicit arg -> canvas -> fallback; nothing baked.
  assert.deepEqual({ ...readRoP4DisplayLive({ displayW: 800, displayH: 480, canvasW: 400, canvasH: 240, fallbackW: 1, fallbackH: 1 }) },
    { w: 800, h: 480 }, 'explicit arg wins');
  assert.deepEqual({ ...readRoP4DisplayLive({ canvasW: 400, canvasH: 240, fallbackW: 1, fallbackH: 1 }) },
    { w: 400, h: 240 }, 'canvas wins over fallback');
  assert.deepEqual({ ...readRoP4DisplayLive({ fallbackW: 400, fallbackH: 240 }) },
    { w: 400, h: 240 }, 'registry fallback last');
  assert.throws(() => readRoP4DisplayLive({}), /no live view size/, 'no source anywhere fails closed');
  // Same halves-builder, two devices: the centre moves with the device.
  const small = focusScreenPos(displayHalves({ w: 400, h: 240 }, 0, 0));
  const big = focusScreenPos(displayHalves({ w: 800, h: 480 }, 0, 0));
  assert.deepEqual({ ...small }, { x: 200, y: 120 }, 'centre on the small device');
  assert.deepEqual({ ...big }, { x: 400, y: 240 }, 'centre on the big device (a baked origin would not move)');
  const eyeSmall = eyeScreenPos({ d2: 0, d4: 0, d6: 400, d8: 240, match140: 0 });
  const eyeBig = eyeScreenPos({ d2: 0, d4: 0, d6: 800, d8: 480, match140: 0 });
  assert.notDeepEqual({ ...eyeSmall }, { ...eyeBig }, 'eye origin moves with the live halves too');
  // The module holds no display literals in code (comments excluded):
  // a baked 400/240 anywhere in the math would be correct on exactly
  // one device.
  const code = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop4', 'render', 'effect-sprites.js'), 'utf8');
  const baked = [];
  code.split('\n').forEach((line, i) => {
    const stripped = line.split('//')[0].trim();
    if (stripped.startsWith('*') || stripped.startsWith('/*')) return;
    if (/\b(400|240)\b/.test(stripped)) baked.push(`${i + 1}:${stripped.slice(0, 80)}`);
  });
  assert.deepEqual(baked, [], 'zero baked display values in effect-sprites.js code');
});

/* ---------------- 9. boot frame: focus paints, gates hold, skips named ---------------- */

test('rop4 effect-renderer: boot focus paints buffer-exact and counts the child up; free parks nothing', async () => {
  const realImageData = globalThis.ImageData;
  globalThis.ImageData = class {
    constructor(w, h) { this.width = w; this.height = h; this.data = new Uint8ClampedArray(w * h * 4); }
  };
  try {
    const { createRoP4Boot } = await import("../../../src/packs/rop4/core/boot.js");
    const { resolveFocusChild } = await import("../../../src/packs/rop4/render/effect-sprites.js");
    const { countRop4PaintedPixels } = await import("../../../src/packs/rop4/render/layout-helpers.js");
    const fetchJson = async (p) => JSON.parse(
      fs.readFileSync(path.join(ROOT, 'public', 'assets4', p), 'utf8'));
    let held = null;
    const canvas = {
      width: 0, height: 0,
      getContext: () => ({
        putImageData: (img) => { held = img; },
        strokeRect: () => {}, fillRect: () => {}, fillText: () => {},
        set fillStyle(_) {}, set strokeStyle(_) {}, set globalAlpha(_) {},
      }),
    };
    const boot = await createRoP4Boot({ fetchJson, canvas });
    await boot.drainOpening();
    // Latch live: the real VM effect shape for op93's load arm.
    boot.session.effects.push({
      type: 'focusLine', mapId: 163, opcode: 93, operands: [1], load: true, via: 'LoadFocusLine',
    });
    const rep = await boot.paintSceneFrame({});
    assert.equal(rep.calls, 30, 'room list still 30 calls (focus is overlay, never a room entry)');
    assert.equal(rep.focus93.asset, 'df1493_0', 'latched frame composites the focus line');
    assert.equal(rep.focus93.child, 0, 'first draw uses counter 0 ([evm+0x310] @0x837ac)');
    assert.deepEqual(rep.focus93.placedAt, { x: 200, y: 120 }, 'at the live display centre');
    assert.deepEqual(rep.focus93.drawnBox, { x: 156, y: 79 }, '[p4-H9] centred box: word minus half the 89x83 child (@0xca17c 0x12, @0x6835c/@0x68368)');
    assert.equal(rep.focus93.paintedPixels, 2312, '2,312 disciplined painted pixels in the frame report');
    assert.match(rep.focus93.key, /black 0x0000 opaque/, 'report names pack-4 black-opaque rule');
    assert.match(rep.focus93.draw, /@0x8373c/, 'report names the native draw');
    assert.match(rep.focus93.arm, /@0x8a558/, 'report names the PostRender arm');
    const cg = await boot.cgPixels();
    const spr = resolveFocusChild(cg.pixels, 0);
    const { painted, exact } = assertBufferExact(held, spr, 156, 79); // [p4-H9] centred box, not the word
    assert.equal(painted, 2312, 'sprite holds 2,312 disciplined pixels');
    assert.equal(exact, 2312, 'all 2,312 land buffer-exact in the composited frame');
    // Second frame: the counter advanced (++ per draw @0x837ac).
    const rep2 = await boot.paintSceneFrame({});
    assert.equal(rep2.focus93.child, 1, 'counter ++ per draw');
    assert.equal(rep2.focus93.paintedPixels, 481, 'child 1 paints 481 disciplined pixels');
    assert.equal(countRop4PaintedPixels(spr.rgba, spr.w * spr.h), 2312, 'child-0 resolve unchanged');
    // Free arm: the gate says no — null, zero extra pixels.
    boot.session.effects.push({
      type: 'focusLine', mapId: 163, opcode: 93, operands: [0], load: false, via: 'FreeFocusLine',
    });
    const rep3 = await boot.paintSceneFrame({});
    assert.equal(rep3.focus93, null, 'free latch ([evm+0x2ce]==0xff) paints nothing');
    assert.equal(rep3.calls, 30, 'room list unmoved');
  } finally {
    if (realImageData === undefined) delete globalThis.ImageData;
    else globalThis.ImageData = realImageData;
  }
});

test('[P4-C29] boot paints the VM\'s DrawEffSprite record on the room surface, with no battle gate; the event layer takes it when told', async () => {
  const { createRoP4Boot } = await import("../../../src/packs/rop4/core/boot.js");
  const fetchJson = async (p) => JSON.parse(
    fs.readFileSync(path.join(ROOT, 'public', 'assets4', p), 'utf8'));
  globalThis.ImageData = globalThis.ImageData ?? class {
    constructor(w, h) { this.width = w; this.height = h; this.data = new Uint8ClampedArray(w * h * 4); }
  };
  const boot = await createRoP4Boot({ fetchJson, canvas: null });
  await boot.drainOpening();
  const s = boot.session;
  // (kept from the retired test: the battle-face cells the VM banks for DrawBattleFace, untouched by B-S11)
  assert.equal(s.game.battleId4, -1, 'op60 byte-0 cell starts banked (0x3B0 tracked as battleId4, boot value -1)');
  assert.equal(s.game.evm394, undefined, 's16[evm+0x394] starts unmarked (no writer ran in the opening drain)');
  assert.equal(s.game.evm3BE, undefined, 's16[evm+0x3BE] is banked under no VM name');
  assert.equal((await boot.paintSceneFrame({})).evtSpr, null, 'no event sprite drawn this frame');
  // op20(29,0,1,4) loaded and the frame's DrawEffSprite drew frame 0 (vm-rop4 drawEffSprite4); battle-busy states 0 / 1 / 4 / 5 refused
  // the old DrawBattleFace gate, DrawEffSprite has no such gate
  s.loadEvtSpr4(29, 0, 1, 4);
  s.evtSprDraw4 = [{ slot: 0, sprite: 29, action: 0, frame: 0, pos: 4 }];
  const fx = s.game.cameraFx4;
  for (const state of [0, 1, 4, 5, 0xff]) {
    s.game.battleBusy4 = state;
    const rep = await boot.paintSceneFrame({});
    assert.deepEqual([rep.evtSpr.layer, rep.evtSpr.painted, rep.evtSpr.parts, rep.evtSpr.fills, rep.evtSpr.skipped], ['room', true, 17, 3, 0]);
    assert.deepEqual(rep.evtSpr.draws.map((d) => [d.def, d.x, d.y]), [['df1556_0', fx.viewX + (fx.viewW >> 1), fx.viewY + (fx.viewH >> 1)]]);
    assert.deepEqual([rep.evtSpr.missing, rep.evtSpr.unpainted], [[], []]);
    assert.equal(rep.calls, 30, 'room list unmoved');
  }
  const ev = await boot.paintSceneFrame({ evtSprLayer: 'event' });
  assert.deepEqual([ev.evtSpr.layer, ev.evtSpr.painted, ev.evtSpr.ops], ['event', false, 20], 'the event frame draws it (17 leaves + 3 covers)');
  assert.equal(boot.evtSprUnit().ops.length, 20, 'the event frame\'s sink gets the same unit');
  s.freeAllSpr4();
  s.evtSprDraw4 = null;
  assert.equal((await boot.paintSceneFrame({})).evtSpr, null, 'op18 FreeAllSpr: nothing drawn');
  // the retired hook read the VM's effectImage effects; the VM owns the slots now (vm-rop4 evtSpr4 / evtSprDraw4)
  const src = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop4', 'core', 'boot.js'), 'utf8');
  assert.ok(!src.includes("e?.type === 'effectImage'"), 'boot reads no effectImage effect');
});

test('rop4 effect-renderer: boot eye fails closed naming [0x10C]; applied:false parks nothing', async () => {
  const { createRoP4Boot } = await import("../../../src/packs/rop4/core/boot.js");
  const fetchJson = async (p) => JSON.parse(
    fs.readFileSync(path.join(ROOT, 'public', 'assets4', p), 'utf8'));
  const boot = await createRoP4Boot({ fetchJson, canvas: null });
  await boot.drainOpening();
  // Guard/skip path first: applied:false IS the F7 latch saying no.
  boot.session.effects.push({
    type: 'battleCheck', mapId: 163, opcode: 25, operands: [9],
    applied: false, reason: 'operand-guard', via: 'op25',
  });
  const repGuard = await boot.paintSceneFrame({});
  assert.equal(repGuard.eye25, null, 'applied:false (F7 == 0) paints nothing');
  // Live check: F7 latched, but [evm+0x10C] has no port source — fail
  // closed naming @0x819ec (both arms; the match cell rides the record).
  boot.session.effects.push({
    type: 'battleCheck', mapId: 163, opcode: 25, operands: [0],
    applied: true, battleId: 8, match: 0, via: 'op25',
  });
  const rep = await boot.paintSceneFrame({});
  assert.match(rep.eye25.skipped, /0x10C/, 'skip names [evm+0x10C]');
  assert.match(rep.eye25.skipped, /@0x819ec/, 'skip names the native draw gate');
  assert.equal(rep.calls, 30, 'room list unmoved');
});

/* ---------------- 10. evm+0x394: four writers, three marks, one fail-closed ---------------- */

const SCENARIO_FILE_394 = fileURLToPath(new URL('./fixtures/rop4-scenario/scenario.json', __TESTS_URL));

function synthMap394(id, funcHex) {
  return {
    id,
    imageId: 0,
    doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex: funcHex }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
    strings: { count: 0, entries: [] },
  };
}

/** Synthetic single-op map reusing the REAL scene-64 string bank bytes. */
async function textUnitMap394(id, funcHex) {
  const { loadRoP4Scenario } = await import("../../../src/packs/rop4/core/scenario.js");
  const scenario = loadRoP4Scenario(JSON.parse(fs.readFileSync(SCENARIO_FILE_394, 'utf8')));
  return {
    id,
    imageId: 0,
    doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex: funcHex }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
    strings: scenario.byScene.get(64).strings,
  };
}

async function freshSession394(maps) {
  const { RoP4GameSession } = await import("../../../src/packs/rop4/core/vm.js");
  return new RoP4GameSession({
    maps,
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
}

test('rop4 effect-renderer: VM/marker protocol is one shared pair (no drift)', async () => {
  const vm = await import("../../../src/packs/rop4/core/vm.js");
  const fx = await import("../../../src/packs/rop4/render/effect-sprites.js");
  assert.equal(vm.ROP4_EVM394_CENTRE, fx.EVM394_CENTRE, 'centre marker identical both sides');
  assert.equal(vm.ROP4_EVM394_CENTRE_FACE, fx.EVM394_CENTRE_FACE, 'centreFace marker identical both sides');
  assert.equal(vm.ROP4_EVM394_CENTRE, 'centre', 'centre wire value pinned');
  assert.equal(vm.ROP4_EVM394_CENTRE_FACE, 'centreFace', 'centreFace wire value pinned');
});

test('rop4 effect-renderer: evm394LiveBase resolves live, moves with the device, refuses unknown', async () => {
  const {
    evm394LiveBase,
    EVM394_CENTRE,
    EVM394_CENTRE_FACE,
  } = await import("../../../src/packs/rop4/render/effect-sprites.js");
  const {
    readRoP4DisplayLive,
    displayHalves,
  } = await import("../../../src/packs/rop4/render/layout-helpers.js");
  const small = displayHalves(readRoP4DisplayLive({ canvasW: 400, canvasH: 240, fallbackW: 1, fallbackH: 1 }), 0, 0);
  const big = displayHalves(readRoP4DisplayLive({ displayW: 800, displayH: 480, fallbackW: 1, fallbackH: 1 }), 0, 0);
  // Writers 2/3/4 value: s16[disp+0xa]+(s16[disp+0xe]>>1) = 0+(W>>1).
  assert.equal(evm394LiveBase(EVM394_CENTRE, small), 200, 'centre on the small device (0 + 400>>1)');
  assert.equal(evm394LiveBase(EVM394_CENTRE, big), 400, 'centre on the big device (a baked origin would not move)');
  // Writer 1 value: minus 0x4b (sub @0x7e5ac).
  assert.equal(evm394LiveBase(EVM394_CENTRE_FACE, small), 125, 'centreFace small (200 - 0x4b)');
  assert.equal(evm394LiveBase(EVM394_CENTRE_FACE, big), 325, 'centreFace big (400 - 0x4b)');
  // Fail-closed: no writer ran (undefined) or an unknown marker names the word.
  assert.throws(() => evm394LiveBase(undefined, small), /@0x81218/, 'unmarked names s16[evm+0x394] @0x81218');
  assert.throws(() => evm394LiveBase('centre??', small), /@0x81218/, 'unknown marker names the word');
  assert.throws(() => evm394LiveBase(EVM394_CENTRE, {}), /disp/, 'missing halves fail closed (read live, never baked)');
});

test('rop4 effect-renderer: stepEvm3BE carries the exact normal-arm bounds', async () => {
  const { stepEvm3BE } = await import("../../../src/packs/rop4/render/effect-sprites.js");
  assert.equal(stepEvm3BE(0), 1, 'seed 0 steps to 1 (first draw after BattleStart reads 0)');
  assert.equal(stepEvm3BE(4), 5, '+1 iff <= 4 (strhle @0x81708 taken)');
  assert.equal(stepEvm3BE(5), 5, 'saturates at 5 (strhle not taken past 4)');
  assert.equal(stepEvm3BE(-4), -3, 'negative side steps while <= 4');
  assert.equal(stepEvm3BE(-5), -4, 'floor side still steps (the >= -4 bound belongs to the unstepped decrement arm @0x81794)');
  assert.throws(() => stepEvm3BE(1.5), /integer/, 'non-integer counter throws');
});

test('rop4 effect-renderer: op60 marks centre unconditionally (both arms of the old-id test reach the @0x83400 store), even while skipping', async () => {
  // `3c 0806000805` = op60[8,6,0,8,5] (scene-86 F0 site verbatim).
  const session = await freshSession394([synthMap394(910, '3c0806000805')]);
  assert.equal(session.loadMap(910).wait, 'battle');
  assert.equal(session.game.evm394, 'centre', 'op60 BattleStart @0x83400 marks centre');
  // [rop4-parity-battle] `cmn r3,#1 ; beq @0x83540` (@0x833cc) reads the old +0x3b0 but only decides LoadFace(a) first: the @0x83400 store
  // runs either way (tests/rop4-parity-battle.test.js replays BattleStart from the -1 boot state and from every other id under Unicorn).
  const fresh = await freshSession394([synthMap394(911, '3c0806000805')]);
  fresh.game.battleId4 = -1;
  assert.equal(fresh.loadMap(911).wait, 'battle');
  assert.equal(fresh.game.battleId4, 8, 'the id bank moves');
  assert.equal(fresh.game.evm394, 'centre', 'old id -1: the mark is still written');
  // No skip early-out in @0x83320: mid-chunk skip banks the mark and pumps on.
  const skip = await freshSession394([synthMap394(912, '10053c0806000805')]);
  assert.equal(skip.loadMap(912).wait, 'delay');
  skip.setSkipEvent(true);
  assert.equal(skip.tick().wait, null);
  assert.equal(skip.game.evm394, 'centre', 'op60 marks even while skipping');
});

test('rop4 effect-renderer: op58 marks centre unconditionally (bypasses the skip check)', async () => {
  // `3a 00000000000100` = op58, string id = byte 5 = 1 (scene-64 bank).
  const session = await freshSession394([await textUnitMap394(920, '3a00000000000100')]);
  assert.equal(session.loadMap(920).wait, 'dialogue');
  assert.equal(session.game.evm394, 'centre', 'op58 BattleTwo @0x89c34 marks centre');
  assert.equal(session.dialogue.textId, 1, 'the dialogue still parks on string 1');
  session.advanceDialogue();
  // Two-chunk drive under skip (skip cannot cross a map load): the op58
  // beq @0x8a314 predates the @0x89f20 skip check, so the mark lands anyway.
  const banked = await textUnitMap394(921, '3a00000000000100');
  const skip = await freshSession394([{
    id: 921, imageId: 0, doors: [],
    functions: { count: 2, chunks: [{ id: 0, hex: '11' }, { id: 1, hex: '3a00000000000100' }] },
    conditions: { count: 2, chunks: [{ id: 0, hex: '00' }, { id: 1, hex: '01' }] },
    strings: banked.strings,
  }]);
  skip.loadMap(921);
  assert.equal(skip.snapshot().wait, null);
  skip.setSkipEvent(true);
  assert.equal(skip.dispatchEvent(255, 1), true);
  assert.equal(skip.game.evm394, 'centre', 'op58 marks while skipping (no skip read on the path)');
});

test('rop4 effect-renderer: op67 marks centreFace off-skip only; op66 never marks (fail closed)', async () => {
  // `43 080601` = op67, string id = byte 2 = 1 (scene-64 bank).
  const face = await freshSession394([await textUnitMap394(930, '43080601')]);
  assert.equal(face.loadMap(930).wait, 'dialogue');
  assert.equal(face.game.evm394, 'centreFace', 'op67 SetCenterFace @0x7e5b4 marks centreFace');
  face.advanceDialogue();
  // Under skip the @0x89f20 early-out bypasses the slot: no mark.
  const banked = await textUnitMap394(931, '43080601');
  const skip = await freshSession394([{
    id: 931, imageId: 0, doors: [],
    functions: { count: 2, chunks: [{ id: 0, hex: '11' }, { id: 1, hex: '43080601' }] },
    conditions: { count: 2, chunks: [{ id: 0, hex: '00' }, { id: 1, hex: '01' }] },
    strings: banked.strings,
  }]);
  skip.loadMap(931);
  skip.setSkipEvent(true);
  assert.equal(skip.dispatchEvent(255, 1), true);
  assert.equal(skip.game.evm394, undefined, 'op67 while skipping writes nothing (bne @0x8a008)');
  // `42 010001` = op66, string id = byte 2 = 1: displays and parks, but
  // the @0x83134 store's gate cells ([0x39a]/[0x3a0]) are unmodelled, so
  // no marker — a sprite at the centre here would be placed by guess.
  const withFace = await freshSession394([await textUnitMap394(932, '42010001')]);
  assert.equal(withFace.loadMap(932).wait, 'dialogue', 'op66 still parks dialogue');
  assert.equal(withFace.game.evm394, undefined, 'op66 SetTextBoxWithFace @0x83134 failed closed by name (unmodelled gates)');
  withFace.advanceDialogue();
});
    });
  } finally {
    setActiveRoP4PatchPolicy(null);
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-endingops.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-endingops", async () => {
/** GAME-PACK 4 (RoP4) ending-gate ops 39/42/93/118: native reversal + drain.
 *
 * Status: RED-BY-DESIGN. The four `*_lands_with_diff` tests below drive the
 * live VM and FAIL today (fail-closed halt naming the native case address);
 * they pass unchanged once the `endingops.md` VM diff lands in
 * `src/packs/rop4/core/vm.js`. Everything else in this file is GREEN today:
 * native case addresses, widths, corpus operand fingerprints, and the static
 * drain measurement (blocker sets replayed from the rop4-drain model, no VM).
 *
 * Native ground (all `libroomofprey4.arm32`, re-derived for this file):
 * - op42 `frameMode` — case @0x8b674 (width 1): GetFuncByteToken(1) @0x874a4,
 *   StopSkip @0x7e72c, token==0 -> [_cVar+#0x10] := 5 else 6 (GOT slot 0x270
 *   = _cVar @0xfd974), then GameImpl::ChangeFrame @0x97bc8(2, 0xd):
 *   [_cVar+5] := 2, [_cVar+6] := 13. `mov r5,#0` yield; TickMovie case 42 ->
 *   DEFAULT @0x86d30. Readers: QuickSave::Init @0xc6070 (+0x10) and
 *   GameImpl::framemgr_proc @0x987a0 (+5/+6) — host frame/quicksave cells no
 *   cond, TickMovie arm, or switch bank reads back. EFFECT, no bank, no park.
 * - op118 `selectWrite` — case @0x8b4c8: SetSwitch trampoline number 0x76 ->
 *   tier-1 @0x87cf8 (3 bytes) -> tier-2 slot 0x4e @0x87ca0 -> worker @0x87ee8:
 *   index = u8(t1)+(u8(t0)<<2), value = s8(t2), tail SetSelectSwitch @0x90a04
 *   (guard idx >= 0x190 silent drop; Set2BitSwitch @0x8fea8). `mov r5,#1`
 *   CONTINUE. Reader: cond 10 @0x8bd78. STATE in selectBytes4.
 * - op93 `focusLine` — case @0x8b440 (width 1): token==1 -> StopSkip +
 *   LoadFocusLine @0x810b4 ([evmgr+#0x2ce] := 0), else FreeFocusLine @0x80a6c
 *   (:= 0xff). Skip-flag yield; TickMovie 93 -> DEFAULT @0x86d30. Reader:
 *   PostRender @0x8a544 (render-side). EFFECT, no bank, no park.
 * - op39 `soundStop` — case @0x8b6d8 (width 0): [evmgr+#0xb8] := 1, tail
 *   @0x8b1e4 -> SoundMgr::StopSound @0xc9570. `mov r5,#0`; TickMovie 39 ->
 *   DEFAULT @0x86d30. Reader: TickEvent's end-of-script arm @0x89480 ->
 *   ChangeFrame(1, 0) @0x895e8 (P4-C08): banked as `titleFlag4`, the script
 *   end becomes the title request (`pendingRequest.type === 'titleReturn'`).
 *   No cond or switch bank reads it; no park.
 *
 * Drain (measured, blocker model replayed live from fixtures): baseline 1390
 * / +42 -> 1404 / +42+118 -> 1408. bank:358:F3 (ending 19) blockers {42} ->
 * drains with +42 alone: the first ending chunk pack 4 can reach.
 * scene:104:F4 (ending 9) blockers {42,118} -> drains with the pair.
 */


const scenarioFile = fileURLToPath(new URL('./fixtures/rop4-scenario/scenario.json', __TESTS_URL));
const closureFile = fileURLToPath(new URL('./fixtures/rop4-entry-edges/closure.json', __TESTS_URL));
const coverageFile = fileURLToPath(new URL('./fixtures/rop4-coverage/coverage.json', __TESTS_URL));
const proofFile = fileURLToPath(new URL('./fixtures/rop4-endingops/endingops-proof.json', __TESTS_URL));
const proof = JSON.parse(fs.readFileSync(proofFile, 'utf8'));

function freshSession(maps) {
  return new RoP4GameSession({
    maps,
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
}

function synthMap(id, funcHex) {
  return {
    id,
    imageId: 0,
    doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex: funcHex }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
    strings: { count: 0, entries: [] },
  };
}

/** Two-chunk map for the skip-at-dispatch flow (skip never survives map load,
 * so StopSkip/skip-pump arms are driven through an in-map event, exactly like
 * the op35 skip test: entry runs inert op17, event 1 runs the op under test). */
function eventMap(id, funcHex) {
  return {
    id,
    imageId: 0,
    doors: [],
    functions: { count: 2, chunks: [{ id: 0, hex: '11' }, { id: 1, hex: funcHex }] },
    conditions: { count: 2, chunks: [{ id: 0, hex: '00' }, { id: 1, hex: '01' }] },
    strings: { count: 0, entries: [] },
  };
}

/** Byte-walk the whole corpus (scenes + system banks) for one op's operands. */
function census(op) {
  const raw = JSON.parse(fs.readFileSync(scenarioFile, 'utf8'));
  const out = [];
  for (const s of [...raw.scenes, ...(raw.systemBanks || [])]) {
    for (const c of s.functions.chunks) {
      if (!c.hex) continue;
      const b = Buffer.from(c.hex, 'hex');
      let i = 0;
      while (i < b.length) {
        const o = b[i++];
        const n = FUNCTION_WIDTHS_ROP4[o];
        const args = [...b.subarray(i, i + n)];
        i += n;
        if (o === op) out.push(args);
      }
    }
  }
  return out;
}

/** Replay the rop4-drain blocker model for one reachable chunk, optionally
 * against an implementation set with ops removed (to prove load-bearing). */
function chunkOps(key, without = []) {
  const raw = JSON.parse(fs.readFileSync(scenarioFile, 'utf8'));
  const closure = JSON.parse(fs.readFileSync(closureFile, 'utf8'));
  const cov = JSON.parse(fs.readFileSync(coverageFile, 'utf8'));
  const impl = new Set(cov.implementedOps);
  for (const op of without) impl.delete(op);
  const [kind, sid, fid] = key.split(':');
  const id = Number(sid.slice(0));
  const list = kind === 'scene'
    ? raw.scenes.find((r) => r.id === id).functions.chunks
    : raw.systemBanks.find((r) => r.assetId === id).functions.chunks;
  const hex = list.find((c) => `F${c.id}` === fid).hex;
  const b = Buffer.from(hex, 'hex');
  const ops = [];
  let i = 0;
  while (i < b.length) {
    const o = b[i++];
    ops.push(o);
    i += FUNCTION_WIDTHS_ROP4[o];
  }
  const blockers = (extra) => [...new Set(ops.filter((o) => !impl.has(o) && !extra.has(o)))].sort((a, b) => a - b);
  void closure;
  return { ops, blockers };
}

test('rop4 endingops: native case addresses + widths are frozen', () => {
  assert.equal(ROP4_FUNCTION_ROUTES[42].addr, 0x8b674);
  assert.equal(ROP4_FUNCTION_ROUTES[118].addr, 0x8b4c8);
  assert.equal(ROP4_FUNCTION_ROUTES[93].addr, 0x8b440);
  assert.equal(ROP4_FUNCTION_ROUTES[39].addr, 0x8b6d8);
  assert.equal(FUNCTION_WIDTHS_ROP4[42], 1);
  assert.equal(FUNCTION_WIDTHS_ROP4[118], 3);
  assert.equal(FUNCTION_WIDTHS_ROP4[93], 1);
  assert.equal(FUNCTION_WIDTHS_ROP4[39], 0);
});

test('rop4 endingops: op42 census is a binary flag (55 sites)', () => {
  const sites = census(42);
  assert.equal(sites.length, 55);
  const vals = {};
  for (const a of sites) vals[a[0]] = (vals[a[0]] || 0) + 1;
  assert.deepEqual(vals, { 0: 13, 1: 42 });
});

test('rop4 endingops: op118 census is select-group/index/value (111 sites)', () => {
  const sites = census(118);
  assert.equal(sites.length, 111);
  assert.deepEqual([...new Set(sites.map((a) => a[2]))].sort(), [0, 1]);
  assert.deepEqual([...new Set(sites.map((a) => a[1]))].sort(), [0, 1, 2]);
  // Group-hi is its own namespace: it ranges 0..55, past ending maxId 39,
  // so these numerals are NOT ending ids (ending ids are their own space).
  const hi = [...new Set(sites.map((a) => a[0]))].sort((a, b) => a - b);
  assert.deepEqual(hi, proof.ops[118].operandDomain.t0hi);
  assert.ok(hi[hi.length - 1] > 39);
  // No corpus site reaches the native >= 0x190 silent-drop guard.
  let max = 0;
  for (const a of sites) max = Math.max(max, a[1] + (a[0] << 2));
  assert.equal(max, 221);
  assert.ok(max < 0x190);
});

test('rop4 endingops: op93 census is binary (805 sites), op39 argless (98)', () => {
  const s93 = census(93);
  assert.equal(s93.length, 805);
  const vals = {};
  for (const a of s93) vals[a[0]] = (vals[a[0]] || 0) + 1;
  assert.deepEqual(vals, { 0: 405, 1: 400 });
  const s39 = census(39);
  assert.equal(s39.length, 98);
  assert.ok(s39.every((a) => a.length === 0));
});

test('rop4 endingops: bank:358:F3 (ending 19) drains; op42 is load-bearing', () => {
  const { ops, blockers } = chunkOps('bank:358:F3');
  assert.deepEqual(ops, proof.blockers['bank:358:F3'].ops);
  // Post-landing the chunk drains (the FIRST ending chunk pack 4 reaches).
  assert.deepEqual(blockers(new Set()), []);
  // Load-bearing: without op42 the chunk blocks on exactly {42} again.
  assert.deepEqual(chunkOps('bank:358:F3', [42]).blockers(new Set()), [42]);
});

test('rop4 endingops: scene:104:F4 (ending 9) drains; {42,118} are load-bearing', () => {
  const { ops, blockers } = chunkOps('scene:104:F4');
  assert.deepEqual(ops, proof.blockers['scene:104:F4'].ops);
  // Post-landing the chunk drains (ending 9's scene-local chunk).
  assert.deepEqual(blockers(new Set()), []);
  // Load-bearing: without the pair the chunk blocks on exactly {42,118}.
  assert.deepEqual(chunkOps('scene:104:F4', [42, 118]).blockers(new Set()), [42, 118]);
  assert.deepEqual(chunkOps('scene:104:F4', [42]).blockers(new Set()), [42]);
  assert.deepEqual(chunkOps('scene:104:F4', [118]).blockers(new Set()), [118]);
  // The ending unlock itself is already live: op26 + op111 run today.
  assert.equal(ROP4_FUNCTION_ROUTES[26].route, 'run');
  assert.equal(ROP4_FUNCTION_ROUTES[111].route, 'run');
});

test('rop4 endingops: op42 token 0 lands with diff (frame slot 5 + yield)', () => {
  const session = freshSession([synthMap(710, '2a00')]);
  const snap = session.loadMap(710);
  // The mov r5,#0 parks one frame.
  assert.equal(snap.wait, 'yield');
  assert.deepEqual(
    session.effects.find((e) => e.type === 'frameMode'),
    {
      type: 'frameMode', mapId: 710, opcode: 42, operands: [0],
      slot: 5, frame: 2, sub: 13, via: 'ChangeFrame',
    },
  );
  // TickMovie case 42 -> DEFAULT @0x86d30: release on the next tick.
  assert.equal(session.tick().wait, null);
  // StopSkip @0x7e72c clears fast-forward (driven through an event: skip
  // never survives a map load).
  const skippy = freshSession([eventMap(715, '2a00')]);
  assert.equal(skippy.loadMap(715).wait, null);
  skippy.setSkipEvent(true);
  assert.equal(skippy.dispatchEvent(255, 1), true);
  assert.equal(skippy.snapshot().skipping, false);
  assert.equal(skippy.snapshot().wait, 'yield');
  assert.equal(skippy.tick().wait, null);
});

test('rop4 endingops: op42 nonzero token lands with diff (frame slot 6)', () => {
  const session = freshSession([synthMap(711, '2a01')]);
  assert.equal(session.loadMap(711).wait, 'yield');
  assert.deepEqual(
    session.effects.find((e) => e.type === 'frameMode'),
    {
      type: 'frameMode', mapId: 711, opcode: 42, operands: [1],
      slot: 6, frame: 2, sub: 13, via: 'ChangeFrame',
    },
  );
  assert.equal(session.tick().wait, null);
});

test('rop4 endingops: op118 lands with diff (select bank write + CONTINUE)', () => {
  const session = freshSession([synthMap(720, '76000201')]);
  const snap = session.loadMap(720);
  // mov r5,#1 CONTINUE: no wait, queue drained in the same tick.
  assert.equal(snap.wait, null);
  assert.equal(snap.status, 'done');
  assert.equal(getSwitchSelect4(session.game, 2), 1);
  assert.deepEqual(
    session.effects.find((e) => e.type === 'selectWrite'),
    {
      type: 'selectWrite', mapId: 720, opcode: 118, operands: [0, 2, 1],
      index: 2, value: 1, wrote: true, via: 'SetSwitch76',
    },
  );
  // The reader: cond 10 selectSwitchEq @0x8bd78 sees the latch.
  const cond = (ops) => session.evaluateCondition(
    { code: 10, operands: Uint8Array.from(ops), offset: 0 }, 0,
  );
  assert.equal(cond([0, 2]), true);
  assert.equal(cond([0, 3]), false);
});

test('rop4 endingops: op118 guard drop lands with diff (silent, wrote:false)', () => {
  // t0=100, t1=0 -> index 400 >= 0x190: native bxhs lr, no write, no halt.
  const session = freshSession([synthMap(721, '76640001')]);
  assert.equal(session.loadMap(721).wait, null);
  const fx = session.effects.find((e) => e.type === 'selectWrite');
  assert.deepEqual([fx.index, fx.wrote], [400, false]);
  assert.equal(getSwitchSelect4(session.game, 400), 0);
});

test('rop4 endingops: op93 token 1 lands with diff (focus load + stopSkip)', () => {
  const session = freshSession([synthMap(730, '5d01')]);
  assert.equal(session.loadMap(730).wait, 'yield');
  assert.deepEqual(
    session.effects.find((e) => e.type === 'focusLine'),
    {
      type: 'focusLine', mapId: 730, opcode: 93, operands: [1],
      load: true, via: 'LoadFocusLine',
    },
  );
  assert.equal(session.tick().wait, null);
  // The load arm StopSkips first (same event flow as op42 above).
  const skippy = freshSession([eventMap(735, '5d01')]);
  assert.equal(skippy.loadMap(735).wait, null);
  skippy.setSkipEvent(true);
  assert.equal(skippy.dispatchEvent(255, 1), true);
  assert.equal(skippy.snapshot().skipping, false);
  assert.equal(skippy.snapshot().wait, 'yield');
  assert.equal(skippy.tick().wait, null);
});

test('rop4 endingops: op93 token 0 lands with diff (focus free; skip pumps)', () => {
  const free = freshSession([synthMap(731, '5d00')]);
  assert.equal(free.loadMap(731).wait, 'yield');
  assert.deepEqual(
    free.effects.find((e) => e.type === 'focusLine'),
    {
      type: 'focusLine', mapId: 731, opcode: 93, operands: [0],
      load: false, via: 'FreeFocusLine',
    },
  );
  assert.equal(free.tick().wait, null);
  // Free arm has no StopSkip: dispatched while skipping, the skip-flag
  // yield keeps pumping (native r5 = 1) instead of parking.
  const skippy = freshSession([eventMap(736, '5d00')]);
  assert.equal(skippy.loadMap(736).wait, null);
  skippy.setSkipEvent(true);
  assert.equal(skippy.dispatchEvent(255, 1), true);
  assert.equal(skippy.snapshot().wait, null);
  assert.deepEqual(skippy.snapshot().queue, []);
  assert.deepEqual(
    skippy.effects.find((e) => e.type === 'focusLine'),
    {
      type: 'focusLine', mapId: 736, opcode: 93, operands: [0],
      load: false, via: 'FreeFocusLine',
    },
  );
});

test('rop4 endingops: op39 lands with diff (sound stop + one-frame yield)', () => {
  const session = freshSession([synthMap(740, '27')]);
  assert.equal(session.loadMap(740).wait, 'yield');
  assert.deepEqual(
    session.effects.find((e) => e.type === 'soundStop'),
    { type: 'soundStop', mapId: 740, opcode: 39, operands: [], via: 'StopSound' },
  );
  assert.equal(session.titleFlag4, 1, '[P4-C08] strb 1,[ev+0xb8] @0x8b6dc');
  // TickMovie case 39 -> DEFAULT @0x86d30: release on the next tick. The script is then exhausted and TickEvent's +0xb8 arm
  // requests ChangeFrame(1, 0) (@0x89480 -> @0x895e8, P4-C08): the EventMgr is finished, the GameFrame awaits the title menu.
  assert.equal(session.tick().wait, null);
  assert.equal(session.pendingRequest?.type, 'titleReturn');
});

test('rop4 endingops: ending-chunk routes go run with diff', () => {
  // bank:358:F3 needs {42} run; scene:104:F4 needs {42,118} run.
  // op26 (gameover park, host-resolved) and op111 are already run.
  for (const op of [26, 42, 111]) {
    assert.equal(ROP4_FUNCTION_ROUTES[op].route, 'run', `op${op} must run for bank:358:F3`);
  }
  for (const op of [26, 42, 111, 118]) {
    assert.equal(ROP4_FUNCTION_ROUTES[op].route, 'run', `op${op} must run for scene:104:F4`);
  }
});

// ---- [P4-C08] op39's EventMgr+0xb8 and TickEvent's end-of-script title request ------------------------------------------
// Native (B-S04 design §1, unicorn V-A..V-H): onFunction case 39 stores [ev+0xb8] := 1 (@0x8b6dc). When Interpreter::tick
// @0xa0300 has nothing left (TickEvent @0x89454), TickEvent asks Camera::IsCameraMoving (@0x8946c; moving -> return 1 @0x89474),
// runs InitTemp (@0x8947c) and, with the flag set (@0x89480 / @0x89488), requests ChangeFrame(1, r8 = 0) (@0x895e8-0x895f0) and
// returns 0: no ChangeGameState, no +0xb9 replay return, no [_cGVar+2] scene load. The flag is cleared only by the EventMgr
// constructors and every scene load (InitValue @0x8737c); TickEvent's latch-arm misses (@0x8943c -> @0x89588) never read it.

const shippedScenario = JSON.parse(fs.readFileSync(fileURLToPath(new URL('../public/assets4/scenario.json', __TESTS_URL)), 'utf8'));
/** One shipped bank as a session map: scenes 0..171 by id, system banks at their op80 value id (asset - 172). */
function shippedSession(vm) {
  const rec = vm < 172 ? shippedScenario.scenes.find((s) => s.id === vm) : shippedScenario.systemBanks.find((b) => b.assetId === vm + 172);
  return freshSession([{ ...rec, id: vm, imageId: 0, doors: [] }]);
}
const TITLE_RETURN_VIA = 'TickEvent@0x89480 -> ChangeFrame(1,0) @0x895f0';
const titleReturns = (session) => session.effects.filter((e) => e.type === 'titleReturn');

test('rop4 endingops: [P4-C08] the tick after op39 ends the script into ChangeFrame(1, 0); the GameFrame takes nothing more (V-A)', () => {
  const session = freshSession([eventMap(741, '27')]);
  assert.equal(session.loadMap(741).wait, null, 'the entry (inert op17) leaves the room idle');
  assert.equal(session.dispatchEvent(255, 1), true);
  assert.equal(session.wait, 'yield', 'V-A: op39 runs in the dispatch pass and yields');
  assert.equal(session.titleFlag4, 1, 'strb 1,[ev+0xb8] @0x8b6dc');
  assert.equal(session.pendingRequest, null);
  const snap = session.tick();
  assert.equal(snap.wait, null, 'V-A frame 1: TickMovie 39 releases and the script is exhausted (latch -1, no token)');
  assert.deepEqual(snap.queue, []);
  assert.deepEqual(session.pendingRequest, { type: 'titleReturn', mapId: 741, due: true }, 'V-A frame 1: InitTemp + ChangeFrame(1, 0), return 0');
  assert.deepEqual(titleReturns(session), [{ type: 'titleReturn', mapId: 741, frame: 1, id: 0, via: TITLE_RETURN_VIA }]);
  assert.equal(session.skipping, false, 'InitTemp @0x87314-0x8732c clears the skip byte');
  // framemgr_proc frees the GameFrame on the next update: no second request, no dispatch, no clock, no checkpoint
  for (let n = 0; n < 3; n += 1) session.tick();
  assert.equal(titleReturns(session).length, 1);
  assert.equal(session.dispatchEvent(255, 1), false);
  assert.equal(session.timerRunning4(), false, 'the GameFrame never returns to state 3: the clocks stay paused');
  assert.throws(() => session.exportRoP4Checkpoint(), /pending handoff/);
});

test('rop4 endingops: [P4-C08] the shipped decline functions request on the native frame (scene 89 F1: V-A, scene 48 F2: V-B)', () => {
  // [vm, event, frame op39 runs in (0 = the dispatch pass), frame of the request] from the unicorn runs V-A / V-B
  for (const [vm, event, op39Frame, requestFrame] of [[89, 2, 0, 1], [48, 6, 7, 8]]) {
    const session = shippedSession(vm);
    session.loadMap(vm);
    session.stopScript4('P4-C08 fixture: the entry is not under test');
    session.rop4PendingGoto = null;
    let frame = 0;
    const op39At = [];
    const orig = session.execute.bind(session);
    session.execute = (e, ins) => { if (ins.opcode === 39) op39At.push(frame); return orig(e, ins); };
    assert.equal(session.dispatchEvent(255, event), true, `scene ${vm} C${event} dispatches`);
    let request = null;
    for (frame = 1; frame <= 20 && request === null; frame += 1) {
      session.tick();
      if (session.pendingRequest?.type === 'titleReturn') request = frame;
    }
    assert.deepEqual({ op39At, request }, { op39At: [op39Frame], request: requestFrame }, `scene ${vm} C${event}`);
    assert.deepEqual(session.pendingRequest, { type: 'titleReturn', mapId: vm, due: true });
  }
});

test('rop4 endingops: [P4-C08] the request waits while Camera::IsCameraMoving reads [cam+0xc6] != 0 (V-C)', () => {
  const session = freshSession([eventMap(742, '27')]);
  session.loadMap(742);
  assert.equal(session.dispatchEvent(255, 1), true);
  session.stepMovingCamera4 = () => {}; // the camera stays where the test puts it
  session.game.cameraFx4.cursorBusy = 1;
  session.tick();
  assert.deepEqual(session.pendingRequest, { type: 'titleReturn', mapId: 742, due: false }, 'V-C: TickEvent returns 1 @0x89474, no request');
  assert.deepEqual(titleReturns(session), []);
  // a '#' release during the hold (EventMgr::KeyReleased @0x86338 stores the skip byte [ev+0x7c5]): InitTemp has not run
  session.skipping = true;
  session.tick();
  assert.equal(session.pendingRequest.due, false);
  assert.equal(session.skipping, true, 'V-C frames 1-3: TickEvent returns 1 at @0x89474, before InitTemp @0x8947c');
  assert.equal(session.dispatchEvent(255, 1), false, 'the GameFrame stays in its event state meanwhile');
  session.game.cameraFx4.cursorBusy = 0; // the camera arrived
  session.tick();
  assert.deepEqual(session.pendingRequest, { type: 'titleReturn', mapId: 742, due: true }, 'V-C frame 4: ChangeFrame(1, 0)');
  assert.equal(session.skipping, false, 'V-C frame 4: InitTemp (@0x87314-0x8732c clears the skip byte) runs in the request frame');
  assert.equal(titleReturns(session).length, 1);
});

test('rop4 endingops: [P4-C08] the +0xb8 arm wins over a pending op80 scene load (V-D)', () => {
  const session = freshSession([eventMap(743, '500a0027')]);
  session.loadMap(743);
  assert.equal(session.dispatchEvent(255, 1), true);
  assert.equal(session.pendingMapId, 10, 'op80: [_cGVar+2] := 10');
  session.tick(); // op39
  assert.equal(session.titleFlag4, 1);
  session.tick();
  assert.deepEqual(session.pendingRequest, { type: 'titleReturn', mapId: 743, due: true }, 'V-D: ChangeFrame(1, 0) without SetGFState(1)');
  for (let n = 0; n < 3; n += 1) session.tick();
  assert.equal(session.mapId, 743, 'the scene load never runs (map 10 is not even staged here)');
  assert.equal(session.pendingMapId, 10, '[_cGVar+2] stays as it was: the GameFrame dies with it');
});

test('rop4 endingops: [P4-C08] a scene load clears +0xb8 before the destination entry runs (InitValue @0x8737c, V-F)', () => {
  const session = freshSession([eventMap(744, '27'), synthMap(745, '11')]);
  session.loadMap(744);
  assert.equal(session.dispatchEvent(255, 1), true);
  assert.equal(session.titleFlag4, 1);
  session.enterMap(745);
  assert.equal(session.titleFlag4, 0);
  for (let n = 0; n < 3; n += 1) session.tick();
  assert.equal(session.pendingRequest, null);
  assert.equal(session.mapId, 745);
  assert.deepEqual(titleReturns(session), []);
});

test('rop4 endingops: [P4-C08] op39 then op42(1): the checkpoint reload clears the flag before any TickEvent (scenes 113-120)', () => {
  const session = freshSession([eventMap(746, '272a01')]);
  session.hostQuickSave4 = true;
  session.loadMap(746);
  assert.equal(session.dispatchEvent(255, 1), true);
  assert.equal(session.titleFlag4, 1);
  session.tick(); // op42(1): [_cVar+0x10] := 6, ChangeFrame(2, 13)
  assert.deepEqual([session.wait, session.quickSave4?.mode], ['quicksave', 6]);
  // QuickSave mode 6: FS_LoadEventData + SetGFState(1); the GameFrame comes back in state 1 (GameFrame::PreRender runs no
  // EventMgr::PreRender below state 2, @0x965e4-0x965f4) and ChangeLoadRes -> Scene::LoadScene -> InitValue clears +0xb8
  session.resolveQuickSave4({ record: null });
  assert.equal(session.titleFlag4, 0);
  for (let n = 0; n < 3; n += 1) session.tick();
  assert.equal(session.pendingRequest, null);
  assert.deepEqual(titleReturns(session), []);
});

test('rop4 endingops: [P4-C08] a latch-arm miss keeps +0xb8 and the next script end requests (V-G)', () => {
  const session = freshSession([eventMap(747, '27237f')]);
  session.loadMap(747);
  assert.equal(session.dispatchEvent(255, 1), true); // op39 yields
  session.tick(); // op35(0x7f): the deferred goto (latch 0x23)
  assert.equal(session.rop4PendingGoto, 127);
  session.tick(); // CheckAndDoEvent(-1, 127) misses: InitTemp + ChangeGameState (V-G frame 1)
  session.tick(); // a state-3 frame: no TickEvent
  assert.equal(session.titleFlag4, 1, 'the miss arm (@0x8943c -> @0x89588) never reads +0xb8');
  assert.equal(session.pendingRequest, null);
  assert.equal(session.dispatchEvent(255, 0), true, 'the room takes the next event (C0 -> F0, inert op17)');
  assert.deepEqual(session.pendingRequest, { type: 'titleReturn', mapId: 747, due: true }, 'its script end takes the +0xb8 arm (V-G frame 2)');
});

test('rop4 endingops: [P4-C08] a shipped death roll (scene 58 F1) and the normal ending 36 tail (bank 456 F1) end at the title request', () => {
  for (const [vm, chunk, ending] of [[58, 1, 18], [284, 1, 36]]) {
    const session = shippedSession(vm);
    session.loadMap(vm);
    session.stopScript4('P4-C08 fixture: the entry is not under test');
    session.rop4PendingGoto = null;
    session.funcQueue.push({ id: chunk, pc: 0, instructions: session.decodeFunction(session.mapsById.get(vm), chunk) });
    for (let n = 0; n < 2000 && session.pendingRequest?.type !== 'titleReturn'; n += 1) {
      const w = session.wait; // (op26 parks with its own pendingRequest { type: 'gameover' })
      if (w === 'gameover') session.resolveGameOver();
      else if (w === 'credits') session.resolveCredits();
      else if (w === 'dialogue') session.advanceDialogue();
      else if (w === 'popup') session.dismissPopup();
      else session.tick();
    }
    assert.ok(session.effects.some((e) => e.type === 'ending' && e.endingId === ending), `ending ${ending} unlocked on the way`);
    assert.equal(getSwitchEnd(session.profile, ending, ROP4_ENDING_LAYOUT), 1, 'op111 leaves field value 1; the title return writes no ending field');
    assert.deepEqual(session.pendingRequest, { type: 'titleReturn', mapId: vm, due: true }, `scene ${vm} F${chunk} ends at ChangeFrame(1, 0)`);
    assert.equal(session.wait, null);
    assert.equal(session.mapId, vm);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-events.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-events", async () => {
/** GAME-PACK 4 (RoP4) evtIdx resolution: the tap-to-room joint, reversed + swept.
 *
 * Reverses `Interpreter::DoEvent @0xa0010` -> `Scripts::getToken @0x9fa74`
 * (cond bank @ interp+0x18) -> `Interpreter::doEvent @0x9fc94` (no-op aux
 * advance @0x9fcd0 via `onInitEvent @0x7ddc4` = 0; walk @0x9fd04+;
 * predicates via `onCondition @0x8ba6c`), closing the H1/H2 fork as H1
 * (cond index) with a per-scene bound (see `src/packs/rop4/core/events.js` for
 * the address-per-step note), then proves it against the whole corpus:
 * every door/zone/colAni of every scene's own map resolved against that
 * scene's cond bank (2885 placements: 2349 chunk / 536 dangle, tallies
 * hard-coded from `tests/fixtures/rop4-events/tally.json` so drift fails
 * loudly), plus the tap-to-dispatch drive on the live VM for a third link
 * from untouched scene 115 (door#0 E8 -> cond#8 -> func#10 -> op80@12 ->
 * 116), which runs to the documented op89 wall with a failing-by-design
 * transition test carrying the wiring note.
 *
 * Reads only: RAW A-band dumps + the committed scenario fixture + the two
 * owned fixtures. Imports (never edits) the sibling-owned VM for the drive.
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const R4REC = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');
const R4MAN = path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json');
const SCENARIO = path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json');
const TALLY = path.join(ROOT, 'tests', 'fixtures', 'rop4-events', 'tally.json');
const LINKS = path.join(ROOT, 'tests', 'fixtures', 'rop4-events', 'links.json');

const manifest = JSON.parse(fs.readFileSync(R4MAN, 'utf8'));
const byName = new Map(manifest.records.map((r) => [r.name, r]));
const scenario = loadRoP4Scenario(JSON.parse(fs.readFileSync(SCENARIO, 'utf8')));
const tally = JSON.parse(fs.readFileSync(TALLY, 'utf8'));
const links = JSON.parse(fs.readFileSync(LINKS, 'utf8'));

function readRecord(name) {
  const rec = byName.get(name);
  assert.ok(rec, `${name} missing from manifest`);
  return new Uint8Array(fs.readFileSync(path.join(R4REC, `${String(rec.index).padStart(4, '0')}-${rec.hash}.bin`)));
}

const maps = new Map();
for (let aid = 0; aid <= 171; aid += 1) {
  maps.set(aid, decodeRoP4MapFile(readRecord(`df${aid}_0`), { name: `df${aid}_0` }));
}

const sceneMap = (record) => ({
  id: record.id, imageId: 0, doors: [],
  functions: record.functions, conditions: record.conditions, strings: record.strings,
});
const freshSession = (records) => new RoP4GameSession({
  maps: records, sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
  gamePack: { id: 4 }, clearCount: 0,
});

/* ------------------------- resolution units ------------------------- */

test('rop4 events: trigger + vtable constants pin the native addresses', () => {
  assert.equal(TRIGGER_TAP_ROP4, 2); // mov r1,#2 @0x8a42c
  assert.deepEqual({ ...EVT_VTABLE_ROP4 }, {
    table: 0xf1050, onInitScene: 0x7ddbc, onInitEvent: 0x7ddc4,
    onEvent: 0x7ddcc, onCondition: 0x8ba6c, onFunction: 0x8add8,
  });
});

test('rop4 events: every miss path dangles by name, never chunk 0', () => {
  const sc51 = scenario.byScene.get(51); // nc=8
  assert.deepEqual(resolveEvtIdx(sc51, 7), { status: 'chunk', condId: 7 });
  assert.deepEqual(resolveEvtIdx(sc51, 10).status, 'dangle');
  assert.equal(resolveEvtIdx(sc51, 10).reason, DANGLE_ROP4.OUT_OF_RANGE);
  assert.equal(resolveEvtIdx(sc51, -1).reason, DANGLE_ROP4.NEGATIVE);
  assert.equal(resolveEvtIdx(sc51, 1.5).reason, DANGLE_ROP4.NOT_INTEGER);
  // Empty-chunk miss (native offsets[i]==offsets[i+1] -> getToken 0):
  // scene 149 cond#0 is the empty entry.
  const sc149 = scenario.byScene.get(149);
  assert.equal(sc149.conditions.chunks.find((c) => c.id === 0).hex, '');
  assert.equal(resolveEvtIdx(sc149, 0).reason, DANGLE_ROP4.EMPTY_CHUNK);
  assert.throws(() => resolveEvtIdx(null, 3), /conditions/);
  assert.throws(() => condFuncRefs(sc51, 10), /not a runnable chunk/);
});

/* ------------------------- H1 anchors + H2 refutation ------------------------- */

test('rop4 events: scene-51 anchor resolves cond#7 -> func#7 -> op80@268 -> 41', () => {
  const sc51 = scenario.byScene.get(51);
  const link = links.links[0];
  assert.equal(link.condHex, sc51.conditions.chunks.find((c) => c.id === 7).hex);
  const refs = condFuncRefs(sc51, 7);
  assert.deepEqual(refs.map((r) => r.func), [7]);
  const full = reachableTransitions(sc51, 7);
  assert.equal(full.status, 'chunk');
  assert.deepEqual(full.refs.map((r) => r.func), [7]);
  assert.deepEqual(full.refs[0].targets.map((t) => [t.offset, t.target]), [[268, 41]]);
});

test('rop4 events: scene-6 door#0 E13 resolves to cond#13 (no op80) — H2 refuted', () => {
  // The old "E13 -> func#13 -> op80 -> 27" reading indexed the WRONG bank:
  // DoEvent getTokens interp+0x18 (cond). cond#13 is the branch
  // `ff020301fc012f21` -> funcs {47, 33}, neither carrying op80.
  const sc6 = scenario.byScene.get(6);
  assert.equal(sc6.conditions.chunks.find((c) => c.id === 13).hex, 'ff020301fc012f21');
  assert.deepEqual(condFuncRefs(sc6, 13).map((r) => r.func), [47, 33]);
  const full = reachableTransitions(sc6, 13);
  assert.equal(full.status, 'chunk');
  assert.ok(full.refs.every((r) => r.targets.length === 0), 'no reachable op80: no native transition');
  // ...while func#13 DOES hold op80 -> 27, unreachable from evtIdx 13.
  assert.deepEqual(
    findOp80Targets(sc6.functions.chunks[13].hex).map((t) => [t.offset, t.target]),
    [[522, 27]],
  );
});

test('rop4 events: scene-22 unbracketed extras dangle (the H1/H2 fork case)', () => {
  // Scene 22: nc=3/nf=16 on shared map 1 whose extras run to 27.
  // getToken's count(3) bound misses everything >= 3: silent no-op.
  const sc22 = scenario.byScene.get(22);
  assert.equal(sc22.header.mapFile, 1);
  assert.equal(sc22.conditions.count, 3);
  const map1 = maps.get(1);
  const extras = [
    ...doorsOf(map1).map((p) => p.evtIdx),
    ...zonesOf(map1).map((p) => p.evtIdx),
    ...colAniOf(map1).map((p) => p.evtIdx),
  ].filter((e) => e !== null);
  assert.ok(extras.length > 0 && extras.every((e) => e >= 3));
  for (const e of new Set(extras)) {
    assert.equal(resolveEvtIdx(sc22, e).reason, DANGLE_ROP4.OUT_OF_RANGE, `scene-22 evt ${e} must dangle`);
  }
  // Same map under scene 2 (nc=33) resolves the small extras: per-scene bound.
  const sc2 = scenario.byScene.get(2);
  assert.ok(sc2.header.mapFile === 1 && sc2.conditions.count === 33);
  assert.equal(resolveEvtIdx(sc2, 14).status, 'chunk');
  assert.equal(resolveEvtIdx(sc2, 27).status, 'chunk');
});

/* ------------------------- corpus sweep ------------------------- */

test('rop4 events: corpus tally — 2885 placements resolve 2349 chunk / 536 dangle', () => {
  let tot = 0; let resolved = 0;
  const dangle = { 'out-of-range': 0, 'null': 0, 'empty-chunk': 0 };
  const perKind = { door: [0, 0], zone: [0, 0], colAni: [0, 0] };
  let reachFunc = 0; let reachOp80 = 0;
  const doorOp80Scenes = new Set();
  let evtMin = Infinity; let evtMax = -Infinity; let inLow = 0;
  for (const scene of scenario.byScene.values()) {
    const map = maps.get(scene.header.mapFile);
    const groups = [['door', doorsOf(map)], ['zone', zonesOf(map)], ['colAni', colAniOf(map)]];
    for (const [kind, list] of groups) {
      for (const p of list) {
        tot += 1; perKind[kind][0] += 1;
        const e = p.evtIdx;
        if (e === null || e === undefined) { dangle.null += 1; continue; }
        evtMin = Math.min(evtMin, e); evtMax = Math.max(evtMax, e);
        if (e >= 0 && e <= 5) inLow += 1;
        const r = resolveEvtIdx(scene, e);
        if (r.status !== 'chunk') {
          dangle[r.reason === 'out-of-range' ? 'out-of-range' : 'empty-chunk'] += 1;
          continue;
        }
        resolved += 1; perKind[kind][1] += 1;
        const full = reachableTransitions(scene, e);
        assert.equal(full.status, 'chunk');
        const refs = full.refs.map((x) => x.func);
        if (refs.length > 0) reachFunc += 1;
        if (full.refs.some((x) => x.targets.length > 0)) {
          reachOp80 += 1;
          if (kind === 'door') doorOp80Scenes.add(scene.id);
        }
        for (const ref of full.refs) {
          for (const t of ref.targets) {
            assert.ok(t.target >= 0 && t.target <= 310, `op80 target ${t.target} outside 0..310 (sc${scene.id} evt${e})`);
          }
        }
      }
    }
  }
  assert.equal(tot, tally.totals.placements);
  assert.equal(resolved, tally.resolved.placements);
  assert.deepEqual([dangle['out-of-range'], dangle.null, dangle['empty-chunk']],
    [tally.dangling.outOfRange, tally.dangling.nullExtra, tally.dangling.emptyChunk]);
  assert.deepEqual({ door: perKind.door[0], zone: perKind.zone[0], colAni: perKind.colAni[0] },
    { door: tally.totals.doors, zone: tally.totals.zones, colAni: tally.totals.colAni });
  assert.deepEqual({ door: perKind.door[1], zone: perKind.zone[1], colAni: perKind.colAni[1] },
    { door: tally.resolved.doors, zone: tally.resolved.zones, colAni: tally.resolved.colAni });
  assert.equal(reachFunc, tally.reachability.withFuncRef);
  assert.equal(reachOp80, tally.reachability.withOp80.placements);
  assert.equal(doorOp80Scenes.size, tally.reachability.withOp80.doorScenes);
  // Domain fence: evtIdx lives in 6..33 with 38 nulls; cond rows 0..5 are
  // never placement-targeted (entry/edge rows, not hotspot rows).
  assert.deepEqual([evtMin, evtMax], [tally.evtDomain.min, tally.evtDomain.max]);
  assert.equal(inLow, tally.evtDomain.inZeroToFive);
});

/* ------------------------- third link: scene-115 door#0 ------------------------- */

test('rop4 events: tap inside scene-115 door#0 picks it and resolves E8 -> cond#8', () => {
  const sc115 = scenario.byScene.get(115);
  assert.equal(sc115.header.mapFile, 95);
  const map95 = maps.get(95);
  const link = links.links[2];
  // Static link (fixture-pinned, decoder-reproduced):
  const doors = doorsOf(map95);
  assert.deepEqual([doors[0].x, doors[0].y, doors[0].w, doors[0].h, doors[0].evtIdx],
    [link.placement.x, link.placement.y, link.placement.w, link.placement.h, link.placement.evtIdx]);
  // Tap at the rect centre: doors phase first, index 0 hits first.
  const hit = tapPlacement(map95, link.tap.x, link.tap.y);
  assert.deepEqual([hit.kind, hit.index, hit.evtIdx], ['doors', 0, 8]);
  const both = tapToResolution(map95, sc115, link.tap.x, link.tap.y);
  assert.deepEqual([both.placement.kind, both.placement.index], ['doors', 0]);
  assert.deepEqual(both.resolution, { status: 'chunk', condId: 8 });
  // ...and a clean miss far from every placement stays a miss.
  assert.equal(tapPlacement(map95, 0, 0), null);
  // Cond#8 walk: branch [cursorTypeEq(1), F15] / [F10]; F10 ends op80 -> 116.
  assert.equal(sc115.conditions.chunks.find((c) => c.id === 8).hex, link.condHex);
  const full = reachableTransitions(sc115, 8);
  assert.deepEqual(full.refs.map((r) => r.func), link.funcRefs);
  const f10 = full.refs.find((r) => r.func === 10);
  assert.deepEqual(f10.targets.map((t) => [t.offset, t.target]), [[12, 116]]);
});

test('rop4 events: live VM drives the scene-115 tap through its whole chunk', () => {
  const sc115 = scenario.byScene.get(115);
  const session = freshSession([sceneMap(sc115)]);
  const entered = session.loadMap(115);
  assert.equal(entered.wait, null); // idle entry: the tap, not the entry, drives
  assert.deepEqual(entered.queue, []);
  // Hit test -> evtIdx -> resolution (same helpers as the static link).
  const hit = tapPlacement(maps.get(95), 80, 137);
  assert.deepEqual([hit.kind, hit.index, hit.evtIdx], ['doors', 0, 8]);
  assert.equal(resolveEvtIdx(sc115, hit.evtIdx).status, 'chunk');
  // Dispatch with the hotspot trigger: cursorType 0 kills window 0, F10 queues.
  assert.equal(session.dispatchEvent(2, 8), true);
  assert.equal(session.error, null);
  const snd = session.effects.find((e) => e.type === 'sound');
  assert.deepEqual([snd.opcode, snd.soundId, snd.via], [109, 0x652 + 31, 'PlaySound']);
  const mv = session.effects.find((e) => e.type === 'movePos');
  assert.deepEqual([mv.opcode, mv.operands], [1, [1, 7, 2]]);
  // op89 ARMS its cover-out ramp and parks (H1 `camera-effect-ops-collapse`:
  // SetEffCoverOut @0xa7e14 state 5 [+0xbc] := 5, TickMovie-89 @0x87194 holds
  // on IsEffOn — the old same-tick run-through let op16 arm under the wipe).
  assert.ok(session.effects.some((e) => e.type === 'screenEffect'));
  assert.equal(session.wait, 'camera');
  assert.equal(session.pendingMapId, null); // op16 and op80 both sit past the park
  // A dangling evt dispatches nothing (native getToken miss -> DoEvent 0).
  const idle = freshSession([sceneMap(sc115)]);
  idle.loadMap(115);
  assert.equal(idle.dispatchEvent(2, 27), false);
});

test('rop4 events: the scene-115 tap arms pendingMapId 116 on the 5th tick', () => {
  // This test was written FAILING BY DESIGN while ops 89/91 were still
  // fail-closed, carrying the wiring note for the VM owner. They landed,
  // and H1 `camera-effect-ops-collapse` MODELLED the park, so the chain
  // E8 -> cond#8 -> F10[op109, op1, op89, op16[5], op80@12 -> 116]
  // completes as: 7 frames of IsEffOn hold (count 5 walks ONE pump per frame,
  // the TickMovie hold arm `bl @0xa85d8 @0x871c4`: the `b @0x9688c` tail is
  // GameFrame::Process state 3 only and an event is state 2, SetGFState(2)
  // @0x88f08; 6 pumps to the terminus, then the release frame 7), then
  // op16's 5-frame counted delay, then op80 on frame 12. The real
  // EventMgr::onFunction/TickMovie/TickEvent under unicorn runs this exact
  // chunk shape (bank 7 chunk 30, bank 10 chunk 8, ...) as op109/op1/op89 at
  // frame 0, op16 at frame 7, op80 at frame 12 (rop4-vm-cpu.py events). The
  // tick count is asserted exactly: an off-by-one in either contract fails
  // here rather than passing on a lenient "eventually".
  const sc115 = scenario.byScene.get(115);
  const session = freshSession([sceneMap(sc115)]);
  session.loadMap(115);
  assert.equal(session.dispatchEvent(2, 8), true);
  assert.equal(session.wait, 'camera', 'F10 parks at the cover-out');
  let armedAt = -1;
  for (let i = 0; i < 12; i += 1) {
    session.tick();
    assert.equal(session.error, null, `tick ${i} errored`);
    if (session.pendingMapId !== null) { armedAt = i; break; }
  }
  assert.equal(armedAt, 11); // tick 12 = frame 12: 7 park frames + op16[5] counts down, then op80 fires
  assert.equal(session.pendingMapId, 116);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-evtspr-host.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-evtspr-host", async () => {
/** [P4-C29] The event sprites on the live page (startRoP4 on the DOM stub, B-S11): in the frames the event frame draws (an op64 cut-in)
 *  they are its PreRender's, over the cut-in picture (the app.js evtSprite sink after eventmgr.js drawCloseUp); in the other frames of the
 *  script (an op16 delay) the room surface's (boot.js). One native frame per hand-driven pump step (`surfaceTick(1)`; the page's own game
 *  pump is not started here).
 *
 *  The original under unicorn (B-S11 design §1.5): scene 163's free-roam room (camera view 18, 0, 324, 240), the chunk dispatched with
 *  CheckAndDoEvent(-1, 1) (op20 runs in the call). `20(29,0,1,4) 64(1,5)` draws sprite 29 action 0 frame k in fk at (180, 120) after the
 *  0x96 dim and df600_0 (f0's first leaf: df1520_0 child 1, 46 x 39 at (103, 31), anchor 0x12; 14 plain + 3 scaled leaves), then
 *  fill(360,0,40,240), fill(0,0,18,240), fill(342,0,20,240); the frame op18 runs draws nothing. `20(7,0,1,4) 16(3)` draws sprite 7
 *  frames 0, 1, 2 in f0, f1, f2 at (180, 120).
 *
 *  One app instance per file (module state): the scenarios run in order on the same live game.
 */

globalThis.ImageData ??= class {
  constructor(w, h) { this.width = w; this.height = h; this.data = new Uint8ClampedArray(w * h * 4); }
};
// one `surfaceTick(1)` = one native frame: the page's own game pump interval would add frames between the steps
const nativeSetInterval = globalThis.setInterval;
globalThis.setInterval = (fn, ms, ...rest) => (String(fn).includes('rop4SurfaceTick')
  ? { ref() { return this; }, unref() { return this; } }
  : nativeSetInterval(fn, ms, ...rest));
const { bootHost, waitFor, ROOT } = await import("../../helpers/rop4-host-stub.js");
const { idleSlotSeed } = await import("../../helpers/rop4-idle-seed.js");

const env = await bootHost({ seed: await idleSlotSeed() });
const { canvas } = env;
const boot = () => env.boot();
const host = () => env.host();
const S6 = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'scenario.json'), 'utf8')).scenes.find((s) => s.id === 6);
const evt = () => host().surfaces().evtSpr;
const pick = (e) => (e === null ? null : [e.layer, e.draws.map((d) => [d.slot, d.sprite, d.action, d.frame, d.x, d.y])]);

/** The bytes on the live room of scene 163 (its map record, this chunk, scene 6's strings): the entry chunk runs at once, op20 parks. */
function park(hex) {
  const s = boot().session;
  s.funcQueue.length = 0;
  if (s.wait !== null) s.wait = null;
  s.mapsById.set(163, {
    ...s.mapsById.get(163),
    functions: { count: 1, chunks: [{ id: 0, hex }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
    strings: S6.strings,
  });
  assert.equal(s.loadMap(163).wait, 'yield', 'the dispatch frame: op20');
}
/** The script runs out: the event frame is down and the room idle. */
async function ended() {
  await waitFor(() => { host().surfaceTick(1); return canvas.dataset.rop4Event === undefined && boot().session.wait === null; }, 'the script ended', 5000);
}

test('setup: Continue lands at room idle in scene 163 (the room the original was run on)', async () => {
  await env.enterGame({ mode: 'load', slot: 1 });
  await waitFor(() => {
    if (canvas.dataset.rop4Phase === 'game') host()?.surfaceTick(1);
    return canvas.dataset.rop4Phase === 'game' && boot()?.session?.wait === null;
  }, 'room idle', 20000);
  assert.equal(boot().session.mapId, 163);
  assert.equal(evt(), null);
});

test('a cut-in: sprite 29 is drawn by the event frame OVER the picture from the op64 frame on, a frame further each native frame', async () => {
  park('141d000104' + '400105' + '12' + '1002'); // 20(29,0,1,4) 64(1,5) 18 16(2)
  host().surfaceTick(1); // f0: op64 parks; the frame fetches the picture and the sprite's containers (the pump holds meanwhile)
  await waitFor(() => canvas.dataset.rop4Event === 'cutin:64', 'the cut-in frame mounted', 5000);
  const e0 = host().surfaces().event;
  const pic = e0.ops.findIndex((o) => o.rec === 'df600_0');
  const spr = e0.ops.findIndex((o) => o.rec === 'df1520_0');
  assert.ok(pic >= 0 && spr > pic, 'DrawScreenEffect @0x8abfc comes after DrawCloseUp @0x8aad8');
  assert.deepEqual(e0.ops[spr], { op: 'region', rec: 'df1520_0', x: 103, y: 31, w: 46, h: 39, anchor: 0x12, argb: null }, 'the original\'s first leaf');
  assert.equal(e0.ops.filter((o) => o.rec === 'df1520_0').length, 14, 'f0: 14 plain leaves (the seam lists no scaled ones)');
  assert.deepEqual(pick(evt()), ['event', [[0, 29, 0, 0, 180, 120]]]);
  for (let f = 1; f <= 4; f += 1) {
    host().surfaceTick(1);
    assert.deepEqual(pick(evt()), ['event', [[0, 29, 0, f, 180, 120]]], `f${f}`);
  }
  host().surfaceTick(1); // f5: the count ends; op18 frees the slots in the same frame and the frame closes
  await waitFor(() => canvas.dataset.rop4Event === undefined && evt() === null, 'the frame closed, nothing drawn', 5000);
  await ended();
});

test('a delay: sprite 7 is painted on the room surface (no event frame), a frame further each native frame; op18 ends it', async () => {
  park('1407000104' + '1003' + '12' + '1002'); // 20(7,0,1,4) 16(3) 18 16(2)
  for (let f = 0; f <= 2; f += 1) {
    host().surfaceTick(1);
    await waitFor(() => evt()?.draws?.[0]?.frame === f, `f${f} painted`, 5000);
    assert.equal(canvas.dataset.rop4Event, undefined, 'no event frame during a delay');
    assert.deepEqual(pick(evt()), ['room', [[0, 7, 0, f, 180, 120]]]);
    assert.deepEqual([evt().painted, evt().fills, evt().missing, evt().unpainted], [true, 3, [], []]);
  }
  host().surfaceTick(1); // f3: op18
  await waitFor(() => evt() === null, 'FreeAllSpr: nothing drawn from its frame', 5000);
  await ended();
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-fsrecord.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-fsrecord", async () => {
/** RoP4 FS-record byte layout (RoP4 job, own file only).
 *
 * Closes-or-bounds the pack's standing UNKNOWN "FS record bytes": the
 * FileSystem staging struct (FS+0xNN cite family) plus the FS-file
 * containers (option 0xD, cash 0x26, patch/ep-version 0x24), all
 * re-decoded from libroomofprey4.arm32 (capstone 5.0.7, file offset ==
 * VA) this round — never trusted txt, never the recon's labels (they
 * invert; four independent instances).
 *
 * Rules this file obeys: every claim carries an address; every offset
 * whose meaning could not be established says UNKNOWN at that offset
 * (fixture `unknowns` u1..u7); no checksum/length/magic is named without
 * establishing transport-vs-content first (the save checksum that never
 * existed is the governing precedent); src/ and shared lanes untouched.
 */

const here = path.dirname(fileURLToPath(__TESTS_URL));
const rec = JSON.parse(fs.readFileSync(path.join(here, 'fixtures/rop4-fsrecord/fsrecord.json'), 'utf8'));
const layout = JSON.parse(fs.readFileSync(path.join(here, 'fixtures/rop4-save/layout.json'), 'utf8'));

// ---------- FS staging struct: known bytes ----------

test('rop4 fsrecord: option row + flags occupy FS+0x12..0x1E with both directions cited', () => {
  const byOff = Object.fromEntries(rec.fsStruct.map((f) => [f.off, f]));
  assert.match(byOff['0x12'].cite, /@0x8e404/, 'option memcpy save side');
  assert.match(byOff['0x12'].cite, /@0x8e588/, 'option memcpy load side');
  assert.equal(byOff['0x12'].len, 11);
  assert.match(byOff['0x1D'].cite, /@0x8e418/, 'raw flag save');
  assert.match(byOff['0x1D'].cite, /@0x8e5a8/, 'raw flag load');
  assert.match(byOff['0x1E'].cite, /@0x8e41c/, 'normalized flag save');
  assert.match(byOff['0x1E'].cite, /@0x8e590/, 'normalized flag load');
});

test('rop4 fsrecord: FS+0x1C is one aliased cell (option byte 10 AND save-exists), relation UNKNOWN', () => {
  const cell = rec.fsStruct.find((f) => f.off === '0x1C');
  assert.match(cell.cite, /@0x8e46c/, 'option default writer touches the cell');
  assert.match(cell.cite, /@0x99998/, 'GS_MoveSceneCheck save-exists reader touches the cell');
  assert.match(cell.meaning, /ALIASED/, 'shared cell pinned');
  assert.match(cell.meaning, /UNKNOWN/, 'logical relation not invented');
});

test('rop4 fsrecord: patch/ep version windows are FS+0x10/0x22 and FS+0x34/0x46', () => {
  const byOff = Object.fromEntries(rec.fsStruct.map((f) => [f.off, f]));
  assert.match(byOff['0x22'].cite, /@0x8e080/, 'patch string B source');
  assert.match(byOff['0x34'].cite, /@0x8df84/, 'episode string A source');
  assert.match(byOff['0x46'].cite, /@0x8df90/, 'episode string B source');
});

// ---------- honest UNKNOWNs ----------

test('rop4 fsrecord: seven explicit UNKNOWNs, none invented', () => {
  assert.equal(rec.unknowns.length, 7);
  const text = rec.unknowns.join('\n');
  for (const tag of ['FS+0x00..0x0F', 'FS+0x10..0x11', 'FS+0x1F..0x21', 'FS+0xCC', 'buf+0', 'gd+0x1802', 'gd+0x1845']) {
    assert.ok(text.includes(tag), `unknown covers ${tag}`);
  }
  for (const f of rec.fsStruct.filter((f) => /UNKNOWN/.test(f.meaning))) {
    assert.match(f.cite, /@0x[0-9a-f]+/, `${f.off}: even an UNKNOWN carries an address`);
  }
});

// ---------- cash file: buf-relative layout, fully separate ----------

test('rop4 fsrecord: cash file is 0x26 fully accounted buf-relative (buy slots + 35 B bulk)', () => {
  const cash = rec.files.cash;
  assert.equal(cash.size, 0x26);
  const total = cash.fields.reduce((n, f) => n + f.len, 0);
  assert.equal(total, cash.size, 'no room for a checksum/length/magic word');
  const byOff = Object.fromEntries(cash.fields.map((f) => [f.off, f]));
  assert.equal(byOff[0].gd, '0x1845');
  assert.match(byOff[0].cite, /@0x8e770/, 'slot 0 restore');
  assert.equal(byOff[1].gd, '0x1846');
  assert.match(byOff[1].cite, /@0x8e780/, 'slot 1 restore');
  assert.equal(byOff[2].gd, '0x1802');
  assert.equal(byOff[2].len, 0x23);
  assert.equal(byOff[37].gd, '0x1847');
  assert.match(byOff[37].cite, /@0x8e7a4/, 'slot 2 restore');
});

test('rop4 fsrecord: cash bits live ONLY in the cash file — no run record carries them', () => {
  const runRecs = ['slotevent', 'dgame', 'common'];
  const gds = new Set();
  for (const name of runRecs) {
    for (const f of layout.records[name].fields) {
      if (f.gd !== null && f.gd !== undefined) gds.add(f.gd.toLowerCase());
    }
  }
  for (const gd of ['0x1845', '0x1846', '0x1847', '0x1802']) {
    assert.ok(!gds.has(gd), `buy/cash gd+${gd} is absent from every run record (fully separate file)`);
  }
  assert.ok(!gds.has('0x309'), 'select gd+0x309 stays run-only');
  assert.ok(!gds.has('0x1855'), 'contextByte gd+0x1855 has no record lane');
});

// ---------- DES shape: transport, not content ----------

test('rop4 fsrecord: every FS file length == its plaintext buffer length (no header/trailer)', () => {
  assert.equal(rec.files.option.size, 0x0d);
  assert.equal(rec.files.cash.size, 0x26);
  assert.equal(rec.files.patchver.size, 0x24);
  assert.equal(rec.files.epver.size, 0x24);
  assert.match(rec.transport.encrypt, /@0x3edb8/);
  assert.match(rec.transport.decrypt, /@0x3ed00/);
  assert.match(rec.transport.gate, /@0xd2abc/, 'only gate is the file read');
});

// ---------- port contract: right less ----------

test('rop4 fsrecord: port round-trips 28 lanes and drops exactly the 6 native-excluded ones', () => {
  // 20 pre-H1 + the four native-persisted lanes H1 closed: itemSlots (the
  // 16 x s16 Item record `FS_SaveItemData @0x8e7f0` called at `@0x8efdc` /
  // `FS_LoadItemData @0x8f6a0`), heroChar (DGame +0x02: save `@0x8ebb8/
  // `@0x8ebc4`, load `@0x8d9bc`), passCharBytes4 (DGame +0x58 len 3:
  // `@0x8ece8-ff`/`@0x8db08-1c`) and insTimerB4 (the DGame REMAINING-u64
  // +0x3d via `GetInsTimerLimit @0x915a0` `bl @0x8ec88` + event byte +0x45
  // `@0x8ecb8`, load re-arms @0x8d8ec/@0x8ddc0).
  // [p4-H10] V2-D1: +kgame4 (the KGame record gd+0x1890 play-time u64 +
  // gd+0x192E id-36 all-clear byte) — the save side the V2 audit called
  // UNKNOWN is `FS_SaveSGameData @0x8ef00` (misnamed; the per-slot 'SP'/'_a'
  // 9-byte record, inverse of `FS_LoadKGameData @0x8f820`).
  // [rop4-parity-saves] +timeSwitches4 (DGame gd+0x58..0x5c, the Timeline tab bytes; load `== 1` booleans @0x8dc68-0x8dcfc)
  // and +timelineSel4 (gd+0x187c / 0x187d, the SetTimeLineSelect latch): the Unicorn survival map of FS_LoadDGameData,
  // tests/rop4-parity-saves-lanes.test.js.
  // [rop4-parity-ui] +eventCostume4 (DGame gd+8..0x2b, the event costume bank): `FS_SaveDGameData @0x8eb30` stores it at record
  // +0x1559 and `FS_LoadDGameData @0x8d90c` restores it verbatim (Unicorn: tests/rop4-parity-notebook-costume-save.test.js,
  // fixtures/rop4-parity-notebook-c/gd-dgame-costume.json) - a native-persisted lane, so the count is 28, not 27.
  assert.equal(ROP4_SAVED_LANES.length, 28);
  assert.ok(ROP4_SAVED_LANES.includes('eventCostume4'), 'the event costume bank rides (record +0x1559 @0x8eb30)');
  for (const lane of ['itemSlots', 'heroChar', 'passCharBytes4', 'insTimerB4', 'kgame4']) {
    assert.ok(ROP4_SAVED_LANES.includes(lane), `H1/H10 lane ${lane} rides`);
  }
  assert.deepEqual([...ROP4_EXCLUDED_LANES].sort(),
    ['buyItems', 'contextByte', 'contextFlag', 'rop4PendingGoto', 'route', 'selectBytes4'].sort());
  for (const lane of ROP4_EXCLUDED_LANES) {
    assert.ok(!ROP4_SAVED_LANES.includes(lane), `dropped lane ${lane} is not round-tripped`);
  }
  assert.ok(ROP4_SAVED_LANES.includes('profileBytes4'), 'op117 bank rides (gd+0x2ce @0x8e308/@0x8d580)');
  assert.ok(ROP4_SAVED_LANES.includes('passChar4'), 'op40 block rides (gd+0x16B8 @0x8ee2c/@0x8dc64)');
});

test('rop4 fsrecord: option satellite rides its own file, never the run checkpoint', () => {
  assert.ok(!ROP4_SAVED_LANES.includes('options'), 'no option lane in the run checkpoint');
  assert.equal(rec.files.option.fields.reduce((n, f) => n + f.len, 0), 0x0d, 'own 0xD file, fully accounted');
});

// ---------- load-bearing verdict ----------

test('rop4 fsrecord: nothing here changes port behaviour (save4.js untouched, seam pinned at 16)', () => {
  // Mechanism understood that changes nothing: containers verified,
  // contents already handled (buy flags FS-side-cleared, opaque regions
  // carried verbatim, write-only version files unread). Any future edit
  // ships as an unapplied diff with red-by-design probes, never a src/ write.
  assert.equal(layout.records.cash.size, 0x26, 'sibling layout pin undisturbed');
  assert.equal(layout.records.option.size, 0x0d, 'sibling layout pin undisturbed');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-gallery-wired.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-gallery-wired", async () => {
/** RoP4 gallery WIRED: paint (src/render/rop4/gallery.js) + touch (src/ui/rop4/
 *  gallery.js) against the native ColEnd (frame 8) contract — per-cell state
 *  1/0/4 from `GetSwitchEnd @0x90458` exactly as `CE_PageComponentSet @0xd2eb0`,
 *  12 cells/page comps 0x11..0x1c at the scene-8 blob positions resolved on the
 *  LIVE halves (never baked), tabs 9..12 -> CE_TabInit modes with title
 *  strings 198..201 and tab-release SFX 1622,
 *  the "n/m" count at live W/2-0x50, H/2-0x2d (@0xd3a6c/@0xd3a74), the
 *  achievement bar through the gauges job's planAchievementBarForFrame('colend',
 *  ...), and the cell-tap seen-write `SetSwitchEnd(id,2) @0xd4c8c` through the
 *  model. Art fail-closed by name: the UI-auto namespace (uiart.md §5) stages
 *  none of the gallery sprites, so the plan names them and paints NOTHING —
 *  a blank bank scores 0 pixels and even a full page only adds the bar.
 *
 *  Synthetic gd+0x100 bank: ids 0=1, 5=2, 29=3 (+ clear id 6=1 for the
 *  re-filter). No image is opened anywhere; no browser run; no git.
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const CONTENT = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'content.json'), 'utf8'));
const IMG = path.join(ROOT, 'public', 'assets4', 'images');
const fillRgba = expandStagedChild(JSON.parse(fs.readFileSync(path.join(IMG, 'df2186_0.json'), 'utf8')).children[0]);
const tailRgba = expandStagedChild(JSON.parse(fs.readFileSync(path.join(IMG, 'df2187_0.json'), 'utf8')).children[0]);
// [rop4-parity-saves] segment 0 of the frame bars is the df2185_0 head cap (CE_DrawAchievement @0xd3738; Unicorn: tests/rop4-parity-saves-achievement.test.js)
const headRgba = expandStagedChild(JSON.parse(fs.readFileSync(path.join(IMG, 'df2185_0.json'), 'utf8')).children[0]);

function blankScreen(w = SCREEN_ROP4.w, h = SCREEN_ROP4.h) {
  return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) };
}

/** Synthetic live gd+0x100 bank through the model's own writer (@0x8fe70 arith). */
function syntheticBank() {
  const bank = new Array(ROP4_ENDING_BANK_BYTES).fill(0);
  setRoP4EndSwitch(bank, 0, 1); // unseen death -> art state 1
  setRoP4EndSwitch(bank, 5, 2); // seen death    -> art state 0
  setRoP4EndSwitch(bank, 29, 3); // value 3       -> art state 4
  setRoP4EndSwitch(bank, 6, 1); // clear (cat 1)  — hidden by the deaths32 filter
  return bank;
}

function emptyModel() {
  return buildRoP4CollectionModel({
    endings: CONTENT.endings,
    endingBank: new Array(ROP4_ENDING_BANK_BYTES).fill(0),
  });
}

/* ---------------- 1. the page, two display sizes, reader-decided states ---------------- */

test('page at 400x240: cells 0/5/29/6 list in row order with art states 1/0/4, no titles, count at live halves', () => {
  const bank = syntheticBank();
  const plan = buildRoP4GalleryPage({ model: emptyModel(), endingBank: bank, tab: 3, page: 0, display: { w: 400, h: 240 } });
  assert.deepEqual(plan.list, [0, 5, 6, 29], 'filtered-unlocked list in row order (CE_GetAttainmentCnt @0xd31bc loop)');
  assert.equal(plan.cells.length, 12, '12 cells/page (mov #0xc @0xd2ee8)');
  const byCell = Object.fromEntries(plan.cells.map((c) => [c.cell, c]));
  assert.equal(byCell[0].id, 0);
  assert.equal(byCell[0].display.state, 1, 'value 1 -> comp state 1 (cmp #1 @0xd2f9c)');
  assert.equal(byCell[1].id, 5);
  assert.equal(byCell[1].display.state, 0, 'value 2 -> state 0 (@0xd2f28 -> @0xd3038)');
  assert.equal(byCell[2].id, 6);
  assert.equal(byCell[2].display.state, 1);
  assert.equal(byCell[3].id, 29);
  assert.equal(byCell[3].display.state, 4, 'value 3 -> state 4 (@0xd2f40, r2=#4 @0xd2f34)');
  for (let k = 4; k < 12; k += 1) {
    assert.equal(byCell[k].id, null, 'page past the list: HIDDEN sprite, no placeholder (@0xd2e64)');
    assert.equal(byCell[k].hidden, true);
  }
  for (const c of plan.cells) {
    assert.equal(c.title, null, 'the native paints NO title on a cell — nothing invented');
    assert.ok(c.artFailClosed.includes('tag_GbmData_for_UI') || c.hidden, 'cell art fails closed by NAME (unstaged UI-auto namespace)');
  }
  assert.ok(!/title/.test(JSON.stringify(plan.cells.map((c) => c.display))), 'no title survives on any cell display');
  // Count "n/m" at the LIVE halves (device-derived, @0xd3a6c/@0xd3a74).
  assert.equal(plan.countText.text, '4/40', '[this,#0x88]/[this,#0x9a] of the all-tab');
  assert.equal(plan.countText.x, 400 / 2 - ROP4_GALLERY_COUNT_OFFSET.x);
  assert.equal(plan.countText.y, 240 / 2 - ROP4_GALLERY_COUNT_OFFSET.y);
  // Bar from the existing gauges-job plan, keyed to the live pair.
  assert.equal(plan.achievement.scalar, 4);
  assert.equal(plan.achievement.total, 40);
  assert.match(plan.achievement.drawOrder, /@0xd3be8/);
});

test('page at 480x270: every rect re-derives from the LIVE halves — nothing baked', () => {
  const bank = syntheticBank();
  const small = buildRoP4GalleryPage({ model: emptyModel(), endingBank: bank, tab: 3, display: { w: 400, h: 240 } });
  const big = buildRoP4GalleryPage({ model: emptyModel(), endingBank: bank, tab: 3, display: { w: 480, h: 270 } });
  assert.equal(small.cells[0].rect.x, 115, 'cell0 X = -85 + 0 + trunc(50*400/100)');
  assert.equal(small.cells[0].rect.y, 98, 'cell0 Y = -22 + 0 + trunc(50*240/100)');
  assert.equal(big.cells[0].rect.x, -85 + Math.trunc(50 * 480 / 100));
  assert.equal(big.cells[0].rect.y, -22 + Math.trunc(50 * 270 / 100));
  assert.notEqual(small.cells[0].rect.x, big.cells[0].rect.x, 'the same cell lands elsewhere at another size — live halves, not a baked pair');
  assert.equal(big.countText.x, 480 / 2 - 0x50);
  assert.equal(big.countText.y, 270 / 2 - 0x2d);
  assert.notEqual(small.countText.x, big.countText.x);
  assert.throws(() => buildRoP4GalleryPage({ model: emptyModel(), endingBank: bank, tab: 3 }),
    /DEVICE-DERIVED.*never baked/, 'no display halves -> fail closed (no default size)');
});

/* ---------------- 2. tabs re-filter; seen-write; CollectDetail STATE ---------------- */

test('tab tap re-filters: deaths32 keeps ids 0,5,29 only; count becomes 3/32; title strings 198..201, release SFX 1622', () => {
  const bank = syntheticBank();
  const ctl = createRoP4GalleryController({ model: emptyModel(), endingBank: bank, tab: 3 });
  const hit = ctl.tapTab(10); // CE_TabInit: button 10 -> tab 0
  assert.equal(hit.tab, 0);
  assert.equal(hit.sfx, 1622, 'every tab release plays SFX 1622 (ColEnd::onReleasedComponent @0xd44ec)');
  assert.equal(hit.stringId, 199, 'the title getString id stays 199');
  assert.match(hit.via, /CE_TabInit @0xd4228/);
  const plan = ctl.plan({ w: 400, h: 240 });
  assert.deepEqual(plan.list, [0, 5, 29], 'the clear id 6 is filtered out (cat==1 arm @0xd3458 keeps it for e02 only)');
  assert.equal(plan.cells[3].id, null);
  assert.equal(plan.countText.text, '3/32');
  assert.equal(plan.achievement.total, 32);
  for (const t of ROP4_CE_TAB_BUTTONS) {
    assert.equal(t.stringId, 198 + (t.button - 9), 'title getString ids 198..201 (@0xd4320/@0xd4308/@0xd42f0/@0xd4258)');
    assert.equal(t.sfx, 1622, 'tab-release SFX 1622, not the string id');
  }
  assert.deepEqual(
    TITLEFLOW_TABS.map((t) => [t.button, t.tab, t.sfx]),
    ROP4_CE_TAB_BUTTONS.map((t) => [t.button, t.tab, t.stringId]),
    'titleflow (getString ids) and the paint share ONE CE_TabInit contract',
  );
  // Move BACK means: restoring `sfx: 198..201` in the paint makes the two
  // sfx columns diverge from titleflow's string ids and the tabs go silent.
});

test('cell tap marks SEEN: value-1 cell writes 2 into the bank (@0xd48f4 gate -> @0xd4c8c); value-2/3 cells keep the bank', () => {
  const bank = syntheticBank();
  const ctl = createRoP4GalleryController({ model: emptyModel(), endingBank: bank, tab: 0 });
  const tap = ctl.tapCell(0); // list[0] = id 0, value 1
  assert.equal(tap.action, 'collect-detail');
  assert.equal(tap.id, 0);
  assert.equal(tap.markedSeen, true);
  assert.equal(tap.valueBefore, 1);
  assert.equal(tap.valueAfter, 2, 'SetSwitchEnd(id,2) through the model');
  assert.equal(getRoP4EndSwitch(bank, 0), 2, 'the live gd+0x100 record carries the seen bit');
  const again = ctl.tapCell(1); // id 5, value 2 -> gate @0xd48f4 fails, no write
  assert.equal(again.markedSeen, false);
  assert.equal(again.valueAfter, 2);
  const three = ctl.tapCell(2); // id 29, value 3 -> no write either
  assert.equal(three.markedSeen, false);
  assert.equal(getRoP4EndSwitch(bank, 29), 3);
  const re = ctl.plan({ w: 400, h: 240 });
  assert.equal(re.cells[0].display.state, 0, 'the repaint follows the READER: id 0 now paints state 0');
  // CollectDetail (2,6) is LIVE here (collectDetail-build.md): the tap
  // returns the detail route — ending id + the caller tab's ACTIVE list +
  // the live bank — for createRoP4CollectDetailController. Move BACK means:
  // restoring `paintFailClosed` re-swallows the tap (the gallery repaints,
  // the detail never opens — collectdetail.md §5).
  assert.deepEqual(tap.changeFrame, [2, 6]);
  assert.equal(tap.detail.screen, 'CollectDetail');
  assert.equal(tap.detail.caller, 8, 'Init arm 3 (caller frame 8 ColEnd) @0x54a30');
  assert.equal(tap.detail.endingId, 0);
  assert.deepEqual([...tap.detail.list], [...emptyModel().tabs[0].members], 'active tab list = tab members (detail prev/next clamp to it)');
  assert.equal(tap.detail.listIndex, 0, 'id 0 heads the e01 members');
  assert.equal(tap.detail.tab, 0);
  assert.equal(tap.detail.page, 0);
  assert.equal(tap.detail.bank, bank, 'the LIVE gd+0x100 record rides the route (shared ref)');
  assert.ok(!('paintFailClosed' in tap), 'the named fail-closed is replaced by the live route');
  assert.match(tap.detail.via, /PD_SetInfo @0x53558/);
  const opened = createRoP4CollectDetailController({
    bank: tap.detail.bank, endings: CONTENT.endings, chars: CONTENT.chars,
    list: tap.detail.list, endingId: tap.detail.endingId, caller: 8, tab: tap.detail.tab, page: tap.detail.page,
  });
  assert.equal(opened.snapshot().endingId, 0);
  assert.equal(opened.opened().markedSeen, false, 'the gallery tap already wrote 2 — the PD_SetInfo open (@0x5397c iff 1) sees 2');
});

test('nav comps answer with the named sibling frames; back pops to the title root; pages refuse out of range', () => {
  const bank = syntheticBank();
  const ctl = createRoP4GalleryController({ model: emptyModel(), endingBank: bank, tab: 3 });
  const pro = ctl.tapNav(4);
  assert.deepEqual([pro.verb, pro.frame, pro.screen], [5, 4, 'ProfileBase'], 'comp 4 -> ProfileBase (5,4) @0xd4588');
  assert.match(pro.via, /@0xd4588/);
  const key = ctl.tapNav(5);
  assert.deepEqual([key.verb, key.frame, key.screen], [5, 7, 'Keyword'], 'comp 5 -> Keyword (5,7) @0xd4598');
  const miss = ctl.tapNav(7);
  assert.deepEqual([miss.verb, miss.frame, miss.screen], [5, 9, 'Mission'], 'comp 7 -> Mission (5,9) @0xd45a8');
  assert.equal(ctl.tapNav(6).action, 'noop', 'comp 6 = self no-op');
  const back = ctl.tapBack();
  assert.equal(back.verb, 4, 'back comp 0x1d -> TopState(4,0) @0xd4548 — to the title');
  assert.match(back.via, /@0xd4544/);
  assert.equal(ctl.tapPage(0xd).action, 'page-refused', '1-page list: next refuses (no wrap, no clamp)');
  assert.equal(ctl.tapPage(0xe).action, 'page-refused', 'prev below page 0 refuses');
});

/* ---------------- 3. geometry provenance: re-walk the staged blob ---------------- */

test('scene-8 blob cells re-walked from record df1882_0 match the table the paint embeds', () => {
  const blob = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records', '0980-e7806031.bin'));
  assert.equal(crypto.createHash('sha256').update(blob).digest('hex'), UISCENE_BLOB_ROP4.recordSha256, 'record identity');
  let p = 0;
  const nlen = blob[p]; p += 1; p += nlen; p += 2;
  const sceneCount = blob[p]; p += 1;
  assert.equal(sceneCount, 27);
  const want = new Map();
  for (const [comp, cell] of Object.entries(GALLERY_SCENE8_BLOBS.cells)) want.set(Number(comp), cell);
  for (const c of GALLERY_SCENE8_BLOBS.cellComps) want.set(c.comp, c);
  const seen = new Map();
  for (let s = 0; s < sceneCount; s += 1) {
    const sl = blob[p]; p += 1; p += sl;
    p += 1;
    const compCount = blob[p]; p += 1;
    for (let c = 0; c < compCount; c += 1) {
      const at = p;
      const cl = blob[p]; p += 1;
      const label = blob.toString('latin1', p, p + cl).replace(/\x00+$/, ''); p += cl;
      const x = blob.readInt16LE(p); const y = blob.readInt16LE(p + 2);
      const wp = blob[p + 4]; const hp = blob[p + 5]; const art = blob[p + 6];
      p += 8;
      const nf = blob[p]; p += 1;
      const frames = [];
      for (let f = 0; f < nf; f += 1) {
        frames.push({ dx: blob.readInt16LE(p + f * 8), dy: blob.readInt16LE(p + 2 + f * 8), w: blob.readInt16LE(p + 4 + f * 8), h: blob.readInt16LE(p + 6 + f * 8) });
      }
      p += nf * 8;
      const subs = blob[p]; p += 1; p += subs * 0x56;
      if (s === 8 && want.has(c)) seen.set(c, { at, label, x, y, wp, hp, art, frames });
    }
  }
  assert.equal(p, blob.length, 'exact-EOF walk');
  assert.equal(seen.size, 12 + 15, 'all 27 cited comps found in scene 8');
  for (const [comp, cell] of want) {
    const got = seen.get(comp);
    assert.equal(got.at, cell.at, `comp ${comp.toString(16)} blob offset`);
    assert.equal(got.label, cell.label);
    assert.deepEqual({ x: got.x, y: got.y, wp: got.wp, hp: got.hp, art: got.art },
      { x: cell.x, y: cell.y, wp: cell.wp, hp: cell.hp, art: cell.art },
      `comp ${comp.toString(16)} cell values`);
    if (cell.frame) assert.deepEqual(got.frames[0], cell.frame, `comp ${comp.toString(16)} state cell`);
  }
});

/* ---------------- 4. pixels: only the bar paints; blank canvas scores 0 ---------------- */

test('blank bank: the page paints ZERO pixels and every surface fails closed by name', () => {
  const plan = buildRoP4GalleryPage({
    model: emptyModel(), endingBank: new Array(ROP4_ENDING_BANK_BYTES).fill(0), tab: 3, display: { ...SCREEN_ROP4 },
  });
  assert.equal(plan.list.length, 0);
  assert.equal(plan.countText.text, '0/40');
  assert.equal(plan.achievement.budget, 0);
  const target = blankScreen();
  const receipt = paintRoP4GalleryPage(plan, { target }); // no strips needed at budget 0
  assert.equal(receipt.paintedPixels, 0);
  assert.equal(countRop4PaintedPixels(target.data, target.width * target.height), 0, 'blank canvas scores 0');
});

test('full page: exactly the bar strips land — cells/tabs/nav/back/chrome add NO invented pixels', () => {
  const bank = syntheticBank();
  const plan = buildRoP4GalleryPage({ model: emptyModel(), endingBank: bank, tab: 3, display: { ...SCREEN_ROP4 } });
  const target = blankScreen();
  const receipt = paintRoP4GalleryPage(plan, { target, fillRgba, tailRgba, headRgba });
  assert.equal(plan.achievement.budget, receipt.bar.budget);
  assert.equal(countRop4PaintedPixels(target.data, target.width * target.height),
    plan.achievement.budget * 12, 'pixels == budget columns x 12 rows — nothing else painted');
  assert.throws(() => paintRoP4GalleryPage(plan, { target: blankScreen() }),
    /fill and tail pixel bytes/, 'a non-empty bar without the staged strips fails closed (no guessed pixels)');
  const names = JSON.stringify({
    fail: plan.chromeFailClosed,
    cells: plan.cells.map((c) => c.artFailClosed),
    tabs: plan.tabs.map((t) => t.artFailClosed),
    nav: plan.nav.map((n) => n.artFailClosed),
    back: plan.back.artFailClosed,
  });
  for (const art of ['04_c_endbg', '04_c_chain', '04_c_scrollbar', '04_c_end01', '04_c_tep_all', '04_c_m_pro', '00_c_close']) {
    assert.ok(names.includes(art), `${art} named in the fail-closed set`);
  }
});

/* ---------------- 5. hit test on the live plan ---------------- */

test('hit test: tab button, cell and back resolve from the LIVE rects (inclusive AABB @0x97e24)', () => {
  const bank = syntheticBank();
  const display = { w: 400, h: 240 };
  const plan = buildRoP4GalleryPage({ model: emptyModel(), endingBank: bank, tab: 3, display });
  const tab = plan.tabs.find((t) => t.button === 12);
  assert.deepEqual(hitRoP4Gallery(plan, tab.rect.x + 5, tab.rect.y + 5), { kind: 'tab', button: 12, comp: 12 });
  const cell = plan.cells[1];
  assert.deepEqual(hitRoP4Gallery(plan, cell.rect.x + 1, cell.rect.y + 1), { kind: 'cell', cell: 1, comp: cell.comp, id: cell.id });
  assert.equal(hitRoP4Gallery(plan, plan.back.rect.x + 2, plan.back.rect.y + 2).kind, 'back');
  const ctl = createRoP4GalleryController({ model: emptyModel(), endingBank: bank, tab: 3 });
  const res = ctl.tap(cell.rect.x + 1, cell.rect.y + 1, display);
  assert.equal(res.action, 'collect-detail', 'a tap routes through the plan to the model write');
  assert.equal(res.id, 5, 'cell 1 = id 5');
  assert.equal(res.markedSeen, false, 'value 2 stays 2 (gate @0xd48f4)');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-gauges-wired.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-gauges-wired", async () => {
/** RoP4 achievement gauges WIRED into the frame renderers — per-frame paint proof.
 *
 *  The renderer (src/render/rop4/achievement.js) used to have a single importer: its own
 *  unit. This file proves the three frame call sites at the native wrapper BL addresses:
 *  - Keyword `buildKeywordFrame` (src/render/rop4/notebook.js) plans the bar where the
 *    native `Keyword` wrapper @0xa6b24 BLs KW_DrawAchievement @0xa6b68 (draw state 1,
 *    after the frame chrome, before the 12 cells), fed by the frame's own
 *    `summary.known` / 200 sweep of the gd+0x10b 2-bit bank.
 *  - ColEnd `buildRoP4CollectionModel` (src/render/rop4/collection.js) plans the bar where
 *    the native `ColEnd` wrapper @0xd3bac BLs CE_DrawAchievement @0xd3be8 (draw state 2),
 *    fed by the tab pairs (unlocked / tab total) — the exact [frame,#0x88]/[frame,#0x9a]
 *    outputs of `CE_GetAttainmentCnt @0xd31bc` (40-row bound `cmp #0x28`).
 *  - Mission: NO port renderer exists for the 9_COLLEC_MISS frame and cell [frame,#0x92]
 *    has no port-side open-count model (the ctor @0x53288 only zeroes it @0x532d0), so the
 *    bar FAILS CLOSED BY NAME at resolveAchievementFrameState — pinned here, never guessed.
 *
 *  Per-frame paint proof on a 400x240 buffer from the staged df2186_0/df2187_0 strips:
 *  tiled columns equal calculateAchievementBudget(scalar,total) at (compX + 0xa, compY + 0x1f)
 *  with the df2187 tail cap at budget-1, and a blank/zero-count frame paints no fill
 *  (an empty canvas scores 0). The component-8 anchor is never baked: this file re-walks
 *  record df1882_0 (pinned sha256) and re-derives the position from the blob cells.
 *  No image is opened anywhere.
 */



const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const IMG = path.join(ROOT, 'public', 'assets4', 'images');
const CONTENT = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'content.json'), 'utf8'));

const fillRgba = expandStagedChild(JSON.parse(fs.readFileSync(path.join(IMG, 'df2186_0.json'), 'utf8')).children[0]);
const tailRgba = expandStagedChild(JSON.parse(fs.readFileSync(path.join(IMG, 'df2187_0.json'), 'utf8')).children[0]);
// [rop4-parity-saves] segment 0 of the frame bars is the df2185_0 head cap (Unicorn: tests/rop4-parity-saves-achievement.test.js)
const headRgba = expandStagedChild(JSON.parse(fs.readFileSync(path.join(IMG, 'df2185_0.json'), 'utf8')).children[0]);

function blankScreen() {
  return { width: SCREEN_ROP4.w, height: SCREEN_ROP4.h, data: new Uint8ClampedArray(SCREEN_ROP4.w * SCREEN_ROP4.h * 4) };
}

/** Every x with a fully-opaque pixel in the bar band rows [y, y+12). */
function paintedColumns(target, y0, y1) {
  const cols = [];
  for (let x = 0; x < target.width; x += 1) {
    for (let y = y0; y < y1; y += 1) {
      const i = (y * target.width + x) * 4;
      if (target.data[i + 3] > 127) { cols.push(x); break; }
    }
  }
  return cols;
}

function columnBytes(target, x, y0) {
  const out = [];
  for (let row = 0; row < ACHIEVEMENT_BAR_HEIGHT; row += 1) {
    const i = ((y0 + row) * target.width + x) * 4;
    out.push(...target.data.slice(i, i + 4));
  }
  return out;
}

function expectedColumnBytes(col) {
  const out = [];
  for (let row = 0; row < ACHIEVEMENT_BAR_HEIGHT; row += 1) {
    out.push(...col.subarray(row * 4, row * 4 + 4));
  }
  return out;
}

function paintScreenPlan(plan) {
  const target = blankScreen();
  const state = plan.frame === 'keyword'
    ? { known: plan.scalar, total: plan.total }
    : { unlocked: plan.scalar, total: plan.total };
  const receipt = renderAchievementBarForFrame(plan.frame, state,
    { anchorX: plan.x, anchorY: plan.y, target, fillRgba, tailRgba, headRgba });
  return { target, receipt };
}

/* ---------------- 0. wiring pins (the frame renderers call the renderer) ---------------- */

test('wired: notebook.js + collection.js call planAchievementBarForFrame (native BL sites)', () => {
  const nb = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop4', 'legacy-v1', 'render', 'notebook.js'), 'utf8');
  const co = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop4', 'legacy-v1', 'render', 'collection.js'), 'utf8');
  assert.match(nb, /planAchievementBarForFrame\('keyword', \{ known: knownCount \+ reserved2Count \+ reserved3Count/,
    'keyword frame plans the bar from its own open-count sweep (any non-zero field: GetCountAllOpenKeyword @0x90838; port site of wrapper BL @0xa6b68)');
  assert.match(co, /planAchievementBarForFrame\('colend', \{ unlocked, total: members\.length \}\)/,
    'colend frame plans the bar per tab, from the CE_GetAttainmentCnt pair (port site of wrapper BL @0xd3be8)');
  assert.match(co, /planAchievementBarForFrame\('colend', \{[\s\S]*?summary:/,
    'colend model carries the tep_all view too');
});

/* ---------------- 1. keyword frame: paint the model's plan ---------------- */

test('keyword frame paints its bar: known 100/200 -> budget 108 tiled at (compX+0xa, compY+0x1f) with the tail cap last', () => {
  const frame = buildKeywordFrame({ fieldOf: (id) => (id < 100 ? 1 : 0), keywords: CONTENT.keywords, page: 0 });
  const bar = frame.achievement;
  assert.equal(bar.frame, 'keyword');
  assert.equal(bar.scalar, 100, 'scalar = the frame summary.known (gd+0x10b sweep), the reader-decided state');
  assert.equal(bar.total, 200);
  assert.equal(bar.budget, calculateAchievementBudget(100, 200), 'budget = calculateAchievementBudget(scalar, total)');
  assert.equal(bar.budget, 108);
  assert.match(bar.drawOrder, /@0xa6b68/, 'drawOrder cites the native wrapper BL site');
  assert.equal(bar.startX, bar.x + ACHIEVEMENT_BAR_BASE_OFFSET_X, 'startX = compX + 0xa');
  assert.equal(bar.startY, bar.y + ACHIEVEMENT_BAR_BASE_OFFSET_Y, 'startY = compY + 0x1f');

  const { target, receipt } = paintScreenPlan(bar);
  assert.equal(receipt.budget, 108);
  assert.equal(receipt.placedAt.x, bar.startX);
  assert.equal(receipt.placedAt.y, bar.startY);
  const cols = paintedColumns(target, bar.startY, bar.startY + ACHIEVEMENT_BAR_HEIGHT);
  assert.equal(cols.length, 108, 'exactly budget tiled columns painted');
  assert.equal(cols[0], bar.startX, 'tiling starts at compX + 0xa');
  assert.equal(cols[cols.length - 1], bar.startX + 107, 'tiling ends at startX + budget - 1 (cap at budget-1)');
  assert.ok(!cols.includes(bar.startX - 1) && !cols.includes(bar.startX + 108), 'no spill outside the budget');
  assert.deepEqual(columnBytes(target, cols[0], bar.startY), expectedColumnBytes(headRgba), 'first column = df2185 head cap (native segment 0)');
  assert.deepEqual(columnBytes(target, cols[1], bar.startY), expectedColumnBytes(fillRgba), 'second column = df2186 fill');
  assert.deepEqual(columnBytes(target, cols[106], bar.startY), expectedColumnBytes(fillRgba), 'column budget-2 = df2186 fill');
  assert.deepEqual(columnBytes(target, cols[107], bar.startY), expectedColumnBytes(tailRgba), 'last column = df2187 tail cap');
  assert.equal(countRop4PaintedPixels(target.data, target.width * target.height), 108 * ACHIEVEMENT_BAR_HEIGHT,
    '1296 disciplined pixels');
});

test('keyword frame with a blank bank paints no fill (zero-count -> budget 0, empty canvas scores 0)', () => {
  const frame = buildKeywordFrame({ fieldOf: () => 0, keywords: CONTENT.keywords, page: 0 });
  assert.equal(frame.summary.known, 0);
  assert.equal(frame.achievement.budget, 0);
  assert.equal(frame.achievement.segments.length, 0);
  const { target, receipt } = paintScreenPlan(frame.achievement);
  assert.equal(receipt.segmentsPainted, 0, 'no fill, no tail cap at budget 0');
  assert.equal(countRop4PaintedPixels(target.data, target.width * target.height), 0, 'blank canvas scores 0');
});

/* ---------------- 2. gallery (ColEnd) frame: paint the tab plans ---------------- */

function bankOf(ids) {
  const bank = new Array(11).fill(0);
  for (const id of ids) bank[id >> 2] |= (1 << ((3 - (id & 3)) * 2)); // Set2BitSwitch value 1
  return bank;
}

test('colend frame paints per-tab bars: e02 2/4 -> 108 px; tep_all view 2/40 -> 10 px; full -> 216 px', () => {
  const model = buildRoP4CollectionModel({ endings: CONTENT.endings, endingBank: bankOf([6, 18]) });
  const e02 = model.tabs.find((t) => t.id === 'e02');
  assert.equal(e02.unlocked, 2);
  assert.equal(e02.total, 4, 'CE_GetAttainmentCnt tab total [frame,#0x9a] (32/4/4/40 per mode)');
  const bar = e02.achievement;
  assert.equal(bar.scalar, 2);
  assert.equal(bar.total, 4);
  assert.equal(bar.budget, calculateAchievementBudget(2, 4));
  assert.equal(bar.budget, 108);
  assert.match(bar.drawOrder, /@0xd3be8/, 'drawOrder cites the native wrapper BL site');
  assert.equal(bar.startX, bar.x + 10);
  assert.equal(bar.startY, bar.y + 31);

  let painted = paintScreenPlan(bar);
  let cols = paintedColumns(painted.target, bar.startY, bar.startY + ACHIEVEMENT_BAR_HEIGHT);
  assert.equal(cols.length, 108);
  assert.deepEqual(columnBytes(painted.target, cols[107], bar.startY), expectedColumnBytes(tailRgba), 'cap at budget-1');
  assert.equal(painted.receipt.paintedPixels, 108 * ACHIEVEMENT_BAR_HEIGHT);

  const all = model.achievement;
  assert.equal(all.scalar, 2, 'model-level bar = the tep_all (mode 3) reading');
  assert.equal(all.total, 40);
  assert.equal(all.budget, 10, 'floor(2*100/40)=5% -> floor(5*216/100)=10 px');
  painted = paintScreenPlan(all);
  cols = paintedColumns(painted.target, all.startY, all.startY + ACHIEVEMENT_BAR_HEIGHT);
  assert.equal(cols.length, 10);
  assert.equal(cols[9], all.startX + 9);
  assert.deepEqual(columnBytes(painted.target, cols[9], all.startY), expectedColumnBytes(tailRgba));

  const full = buildRoP4CollectionModel({ endings: CONTENT.endings, endingBank: bankOf([...Array(40).keys()]) });
  assert.equal(full.achievement.budget, calculateAchievementBudget(40, 40));
  assert.equal(full.achievement.budget, 216, 'all-40 unlocked -> full strip (head + 214 fill + tail cap)');
  assert.equal(full.achievement.headCount, 1, 'segment 0 is the df2185 head cap (Unicorn: tests/rop4-parity-saves-achievement.test.js)');
  assert.equal(full.achievement.fillCount, 214);
  assert.equal(full.achievement.tailCount, 1);
});

test('colend frame with an empty bank paints no fill on every tab (zero-count, empty canvas scores 0)', () => {
  const model = buildRoP4CollectionModel({ endings: CONTENT.endings, endingBank: new Array(11).fill(0) });
  assert.deepEqual(model.tabs.map((t) => t.achievement.budget), [0, 0, 0, 0]);
  assert.equal(model.achievement.budget, 0);
  for (const bar of [...model.tabs.map((t) => t.achievement), model.achievement]) {
    const { target, receipt } = paintScreenPlan(bar);
    assert.equal(receipt.segmentsPainted, 0);
    assert.equal(countRop4PaintedPixels(target.data, target.width * target.height), 0, 'blank canvas scores 0');
  }
});

// Pin MOVED FORWARD by the mission build job (gallery-mount.md §6 / cea1620
// hub-faithful precedent — the falsified-by-design shape): the 9_COLLEC_MISS
// renderer is now BUILT and models [frame,#0x92] from the gd+0x167a bank, but
// it composes the SEGMENT/PAINT helpers with the live comp-8 anchor and NEVER
// calls the throwing resolver — the fail-closed pins above stay true.
// Move BACK means: deleting src/render/rop4/mission.js (+ src/ui/rop4/
// mission.js, tests/rop4-mission-frame-wired.test.js) restores the
// renderer-absent state this pinned; the resolver throws are untouched.
test('mission frame: resolver stays CLOSED by name (pin moved: renderer built, models +0x92 without the resolver)', () => {
  const reason = /Mission frame state source \(cell \+0x92 @0x52660\) is unmodelled in the port \(fail closed\)/;
  assert.throws(() => resolveAchievementFrameState('mission', { opened: 12 }), reason);
  assert.throws(() => planAchievementBarForFrame('mission', { count: 12 }), reason,
    'planning the bar for the mission frame refuses (never a guessed percent)');
  assert.throws(() => renderAchievementBarForFrame('mission', {}, {}), reason);
  assert.throws(() => planAchievementBarForFrame('mission', 12), reason,
    'even a raw count is refused: mission must name its missing scalar, not consume a guess');

  // The frame renderer is THERE now (was [] at gauges time): the mission job's
  // buildRoP4MissionPage models the @0x51bc0 open-count from the bank itself.
  const renderers = fs.readdirSync(path.join(ROOT, 'src', 'packs', 'rop4', 'legacy-v1', 'render'));
  assert.deepEqual(renderers.filter((f) => /mission/i.test(f)), ['mission.js'],
    'mission-frame renderer built at src/render/rop4/mission.js (bar via the helper primitives, resolver untouched)');
  // And the bar never paints for it THROUGH THE RESOLVER: even the anchor is readable.
  const anchor = achievementBarAnchor('mission');
  assert.equal(anchor.scene, 9, 'the scene-9 comp-8 cell is known (CONSTANT-RAM)');
});

/* ---------------- 4. anchor provenance: blob cells, not a baked pair ---------------- */

test('component-8 anchors are re-walked from record df1882_0 and DERIVED, never baked', () => {
  const file = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records', '0980-e7806031.bin');
  const blob = fs.readFileSync(file);
  const sha = crypto.createHash('sha256').update(blob).digest('hex');
  assert.equal(sha, ACHIEVEMENT_BAR_ANCHOR_ROP4.recordSha256, 'record identity == the controls.js pin');
  assert.equal(blob.length, 19718, 'record size pinned');

  // UIData::load @0xcee3c walk (uiscene.md §2 framing).
  let p = 0;
  const nlen = blob[p]; p += 1; p += nlen; p += 2; // container name + u16 groupCount
  const sceneCount = blob[p]; p += 1;
  assert.equal(sceneCount, 27);
  const want = { 7: 'keyword', 8: 'colend', 9: 'mission' };
  let found = 0;
  for (let s = 0; s < sceneCount; s += 1) {
    const sl = blob[p]; p += 1; p += sl;
    p += 1; // scene flag
    const compCount = blob[p]; p += 1;
    assert.ok(Number.isInteger(compCount) && compCount >= 0, 'scene comp count byte');
    if (want[s]) assert.equal(compCount, 32, `${want[s]} scene ships 32 components`);
    for (let c = 0; c < compCount; c += 1) {
      const at = p;
      const cl = blob[p]; p += 1;
      const label = blob.toString('latin1', p, p + cl).replace(/\x00+$/, ''); p += cl;
      const x = blob.readInt16LE(p); const y = blob.readInt16LE(p + 2);
      const wp = blob[p + 4]; const hp = blob[p + 5]; const art = blob[p + 6];
      p += 8;
      const nf = blob[p]; p += 1; p += nf * 8;
      const subs = blob[p]; p += 1; p += subs * 0x56;
      if (want[s] && c === ACHIEVEMENT_BAR_ANCHOR_COMP) {
        found += 1;
        const cell = ACHIEVEMENT_BAR_ANCHOR_ROP4.frames[want[s]];
        assert.equal(label, ACHIEVEMENT_BAR_ANCHOR_ROP4.label, `${want[s]}: blob comp 8 is 04_c_box`);
        assert.deepEqual(
          { at, baseX: x, baseY: y, wPct: wp, hPct: hp },
          { at: cell.at, baseX: cell.baseX, baseY: cell.baseY, wPct: cell.wPct, hPct: cell.hPct },
          `${want[s]}: cited blob cell matches the table`,
        );
        assert.equal(art, 36, 'wire art 36: state-cell-less box host');
        assert.equal(nf, 0, 'no state cells — the achievement blit is its only painter (5.3 rule)');
        const anchor = achievementBarAnchor(want[s]);
        assert.equal(anchor.x, x + Math.trunc(wp * SCREEN_ROP4.w / 100), 'position DERIVED from the cells (UI_GetComponentPositionX r2!=0 arm @0xd0498)');
        assert.equal(anchor.y, y + Math.trunc(hp * SCREEN_ROP4.h / 100), 'UI_GetComponentPositionY r2!=0 arm @0xd052c');
        assert.equal(anchor.blobAt, cell.at, 'anchor cites its blob byte offset');
      }
    }
  }
  assert.equal(p, blob.length, 'exact-EOF walk (19718/19718)');
  assert.equal(found, 3, 'all three frames comp-8 visited');
});

test('plans are frozen pure data: budget/cap invariants hold across the wired domain', () => {
  for (const known of [0, 1, 33, 50, 99, 100, 137, 199, 200]) {
    const frame = buildKeywordFrame({ fieldOf: (id) => (id < known ? 1 : 0), keywords: CONTENT.keywords, page: 0 });
    const bar = frame.achievement;
    assert.equal(bar.budget, calculateAchievementBudget(known, 200));
    assert.equal(bar.segments.length, bar.budget);
    // [rop4-parity-saves] the frame bars: head cap + fill + tail (a one-segment bar is unreachable: the smallest budget is 2)
    assert.equal(bar.fillCount, Math.max(0, bar.budget - 2));
    assert.equal(bar.headCount, bar.budget > 0 ? 1 : 0);
    assert.equal(bar.tailCount, bar.budget > 0 ? 1 : 0);
    if (bar.budget > 0) {
      assert.equal(bar.segments[bar.budget - 1].asset, ACHIEVEMENT_BAR_TAIL_ASSET);
      assert.equal(bar.segments[0].asset, 'df2185_0');
    }
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
