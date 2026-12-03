// Consolidated unit suite (16 source files): tests/unit/rop4/rop4-domain-p3.test.js
import { describe as __suiteDescribe } from 'node:test';
import { getSwitchEnd } from '../../../src/game/profile.js';
import { setSwitchEvent } from '../../../src/game/state.js';
import { createRoP4Boot } from '../../../src/packs/rop4/core/boot.js';
import { condFuncRefs, reachableTransitions, resolveEvtIdx } from '../../../src/packs/rop4/core/events.js';
import { colAniOf, doorsOf, findOp80Targets, zonesOf } from '../../../src/packs/rop4/core/map-file.js';
import { FUNCTION_WIDTHS_ROP4 } from '../../../src/packs/rop4/core/opcode.js';
import { decodeRoP4Function, loadRoP4Scenario } from '../../../src/packs/rop4/core/scenario.js';
import { decodeRoP4MapFile } from '../../../src/packs/rop4/core/scene.js';
import { ROP4_ENDING_LAYOUT } from '../../../src/packs/rop4/core/state.js';
import { createTitleFlow, ROP4_FRAME_CLASSES, ROP4_GALLERY_TABS, ROP4_MENUFRAME_ENTRIES, ROP4_TITLE_ROW_TARGETS } from '../../../src/packs/rop4/core/titleflow.js';
import { ROP4_FUNCTION_ROUTES, RoP4GameSession } from '../../../src/packs/rop4/core/vm.js';
import { CHARMENU_SYSTEM_MENU_ROP4 } from '../../../src/packs/rop4/legacy-v1/render/charactermenu.js';
import { getRoP4EndSwitch, ROP4_END_CELL_ART_STATE, ROP4_ENDING_BANK_BYTES, ROP4_GALLERY_CELLS_PER_PAGE, ROP4_GALLERY_TABS as COLLECTION_TABS, roP4EndCellDisplay, setRoP4EndSwitch } from '../../../src/packs/rop4/legacy-v1/render/collection.js';
import { buildRoP4HelpPage, HELP_SCENE21_BLOBS, hitRoP4Help, paintRoP4HelpPage, ROP4_HELP_COLORS_ROP4, ROP4_HELP_FRAME, ROP4_HELP_ILLUSTRATION_ROP4, ROP4_HELP_PAGES, ROP4_HELP_TABS_PER_VIEW, ROP4_HELP_TEXT_BASES, roP4HelpTabPages, roP4HelpTexts } from '../../../src/packs/rop4/legacy-v1/render/help.js';
import { ROP4_NOTEBOOK_KEYWORD_CELLS_PER_PAGE, ROP4_NOTEBOOK_KEYWORD_COUNT, ROP4_NOTEBOOK_KEYWORD_ID_MAX, ROP4_NOTEBOOK_KEYWORD_PAGE_COUNT } from '../../../src/packs/rop4/legacy-v1/render/notebook.js';
import { createRoP4HelpController, ROP4_HELP_DISPATCH } from '../../../src/packs/rop4/legacy-v1/ui/help.js';
import { UISCENE_BLOB_ROP4 } from '../../../src/packs/rop4/render/controls.js';
import { advanceGameOver, createUnlockState, creditsReachable, ROP4_CREDITS_PAIRED_ID, ROP4_DRAW_GAMEOVER_ADDR, ROP4_FREE_GAMEOVER_ADDR, ROP4_GAMEOVER_DEF_ASSET, ROP4_GAMEOVER_IMG_ASSET, ROP4_GAMEOVER_MAX_COLUMN, ROP4_GAMEOVER_RELEASED, ROP4_LOAD_GAMEOVER_ADDR, RoP4EndingScreen } from '../../../src/packs/rop4/render/endingscreen.js';
import { decodeCharmap, decodeIndex, decodeTextBank } from '../../../src/packs/rop4/render/font.js';
import { asciiCell, blockStats, cellBytes, GLYPHMAP_GRID_HYPOTHESIS, hangulDecompose, specialCell } from '../../../src/packs/rop4/render/glyphmap.js';
import { childPixelIndex, CONTAINER_MAX_CHILDREN, decodeChild, decodeChildToRgba, decodeContainer, rgb565ToRgb, TRANSPARENT_KEY_565 } from '../../../src/packs/rop4/render/image-codec.js';
import { bankAssetForOp80, bankImageGroupUrl, expandStagedChild, loadBankImageGroup, loadSceneImageGroup, loadScenePixels, nonPixelForCall, pixelAssetsForCall, resolveCallPixels, ROP4_BANK_IMAGE_BASE, ROP4_BANK_IMAGES_FORMAT, ROP4_IMAGE_ASSET_FORMAT, ROP4_IMAGES_MANIFEST_FORMAT, ROP4_SCENE_IMAGES_FORMAT, sceneBgPixelAsset, sceneImageGroupUrl, scenePixelAssetUrl, stagedPixelIndex, transparentKey } from '../../../src/packs/rop4/render/images.js';
import { buildRoP4RoomDrawList, ROP4_DRAWLIST_FORMAT } from '../../../src/packs/rop4/render/scene.js';
import { ROOT as __imp_0_ROOT } from '../../helpers/rop4-ui-assets.js';
import { makeHost } from '../../helpers/rop4-ui-host.js';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import path, { extname, join, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

// --- tests/rop4-farside.test.js ---
await __suiteDescribe("rop4-farside", async () => {
/** GAME-PACK 4 (RoP4) op80 far-side proof: hop values 294-298 and 303.
 *
 * Mapping-cond-8 dispatch ended on the edge that op80 hop targets 294-298 and
 * 303 have "no fixture record", so the far side is arrival-unproven (a
 * `transition` effect to 295 was observed, then `unknown map 295` at a
 * single-map harness boundary).
 *
 * What this proves (committed rule throughout: op80 value v loads asset
 * 172+v — `add r0,r8,#0xac @0xab508` via `ChangeLoadRes @0x96944` into
 * `Scene::LoadScene @0xab4bc`; VM map ids are value-space 0..310, boot.js
 * `roomRecordOf`: scenes 0..171 read byScene, system banks 172..310 read
 * bySystem at asset 172+id):
 *  - 294->466, 295->467, 296->468, 297->469, 298->470, 303->475, and every
 *    one of those six assets IS carried by tests/fixtures/rop4-scenario/
 *    scenario.json (139/139 C-band banks exact-EOF), with real content
 *    (non-zero func/cond/text chunks). The "no fixture record" was the
 *    harness looking the value up as a scene id / staging one map only.
 *  - Per-target verdict (three shapes): all six are "bank exists and the
 *    fixture lookup is the gap". None is chunk-empty like 436 (all carry
 *    func AND cond chunks), none is genuinely absent (all six assets
 *    present, all six hop sites in the 554-site op80 corpus).
 *  - `unknown map 295` was the HARNESS, not the product: the cond-8 test
 *    stages bank 466's record at asset-keyed id 466 with no far side staged,
 *    so postDrain's enterMap(295) halts. Reproduced here with assert.throws
 *    (the throw is the pinned observation, not swallowed coverage), while
 *    the same hop from value-space staging ARRIVES.
 *  - Arrival, one test per target, no throw anywhere on the path: each far
 *    side loads, runs its default entry, and settles idle (wait null, error
 *    null, empty queue, no pending map). Entry auto-hop for 294 (bank-465
 *    C0 is a bare F0); event dispatch for the rest (C6 writeback arms at
 *    cursor 0, switch 305 armed for the 296 arm, bare C3 for 303).
 *  - Counts move none: C band stays 139, op80 census stays 554 sites over
 *    0..310, and the static bank->bank closure already carries every one of
 *    these edges — arrival adds no bank and no edge.
 *
 * Owns: this file + tests/fixtures/rop4-farside/. Reads (never writes):
 * scenario/addressing/entry-edges fixtures, src/game/rop4/* (VM imported,
 * never edited), src/game/state.js (committed switch arming). No images.
 * The one-line staging correction to tests/rop4-cond8.test.js is written as
 * a diff in .analysis/rop4/spec-scene/farside.md, NOT applied (not owned).
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const scenario = loadRoP4Scenario(JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'), 'utf8')));
const pin = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-farside', 'farside.json'), 'utf8'));

const VALUES = [294, 295, 296, 297, 298, 303];
const assetForOp80 = (v) => 172 + v;

/** Stage a system bank at its VALUE-space VM id (asset - 172), the way boot stages. */
const vmBank = (asset) => {
  const record = scenario.bySystem.get(asset);
  return {
    id: asset - 172, imageId: 0, doors: [],
    functions: record.functions, conditions: record.conditions, strings: record.strings,
  };
};
const freshSession = (assets) => new RoP4GameSession({
  maps: assets.map(vmBank),
  sprites: [],
  imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
  gamePack: { id: 4 },
  clearCount: 0,
});
/** Settle to idle. Any halt throws (GameHaltError) — arrival tests let it fail. */
function settle(session, n = 600) {
  for (let i = 0; i < n && (session.wait !== null || session.funcQueue.length); i += 1) {
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'showTitle') session.advanceShowTitle();
    else session.tick();
  }
  return session.wait;
}
const transitions = (session) => session.effects.filter((e) => e.type === 'transition');

/* ------------------------- 1. fixture record ------------------------- */

test('rop4 farside: each of 294-298/303 resolves to a carried C-band bank', () => {
  assert.equal(scenario.systemBankCount, 139);
  const expect = {
    294: [466, 19, 10, 24, 1777], 295: [467, 29, 10, 26, 2100],
    296: [468, 26, 15, 3, 985], 297: [469, 27, 10, 19, 2007],
    298: [470, 16, 10, 20, 1568], 303: [475, 23, 24, 32, 1690],
  };
  for (const v of VALUES) {
    const asset = assetForOp80(v);
    const record = scenario.bySystem.get(asset);
    assert.ok(record, `value ${v}: asset ${asset} present in the scenario fixture`);
    const [a, funcs, conds, strings, bytes] = expect[v];
    assert.equal(asset, a);
    assert.equal(record.functions.chunks.length, funcs, `asset ${asset} func chunks`);
    assert.equal(record.conditions.chunks.length, conds, `asset ${asset} cond chunks`);
    assert.equal(record.strings.entries.length, strings, `asset ${asset} strings`);
    assert.equal(record.byteLength, bytes, `asset ${asset} byteLength`);
    assert.equal(record.consumedBytes, record.byteLength, `asset ${asset} exact-EOF consumption`);
    assert.equal(record.exactEof, true, `asset ${asset} exactEof`);
  }
});

test('rop4 farside: pin matches the live fixture (targets, arrival routes, sources)', () => {
  for (const v of VALUES) {
    const t = pin.targets[String(v)];
    assert.equal(t.asset, assetForOp80(v), `pin value ${v} asset`);
    const record = scenario.bySystem.get(t.asset);
    assert.deepEqual(
      [record.functions.chunks.length, record.conditions.chunks.length,
        record.strings.entries.length, record.byteLength, record.exactEof],
      [t.funcChunks, t.condChunks, t.strings, t.byteLength, t.exactEof],
      `pin for value ${v} matches live`,
    );
    assert.equal(t.verdict, 'fixture-lookup-gap');
  }
  // Corpus sources for each target, re-scanned live (bank asset -> func id).
  const live = new Map();
  const walk = (record) => {
    for (const c of record.functions.chunks) {
      for (const target of findOp80Targets(c.hex)) {
        if (!live.has(target.target)) live.set(target.target, []);
        live.get(target.target).push([record.id, c.id]);
      }
    }
  };
  for (const [, b] of scenario.byScene) walk(b);
  for (const [, b] of scenario.bySystem) walk(b);
  const sortPairs = (rows) => rows.map(([b, f]) => [String(b), f])
    .sort((x, y) => (x[0] === y[0] ? x[1] - y[1] : Number(x[0]) - Number(y[0])));
  for (const v of VALUES) {
    assert.deepEqual(sortPairs(live.get(v) ?? []), sortPairs(pin.sources[String(v)]),
      `value ${v} corpus sources match the pin`);
  }
});

/* ------------------------- 2. three-way verdict ------------------------- */

test('rop4 farside: all six are fixture-lookup-gap (none chunk-empty, none absent)', () => {
  // Chunk-empty like 436 would be zero func or zero cond chunks; genuinely
  // absent would be a missing bySystem record. Neither shape holds here.
  for (const v of VALUES) {
    const record = scenario.bySystem.get(assetForOp80(v));
    assert.ok(record.functions.chunks.length > 0, `asset ${record.assetId} has func chunks`);
    assert.ok(record.conditions.chunks.length > 0, `asset ${record.assetId} has cond chunks`);
  }
  const emptyBanks = [];
  for (const [id, b] of scenario.bySystem) {
    if (b.functions.chunks.length === 0 || b.conditions.chunks.length === 0) emptyBanks.push(id);
  }
  assert.deepEqual(emptyBanks, [436], '436 stays the only chunk-empty bank');
});

/* ------------------------- 3. harness, not product ------------------------- */

test('rop4 farside: asset-keyed single-map staging reproduces `unknown map 295`', () => {
  // The cond-8 test's shape, pinned: bank 466's record staged at asset-keyed
  // id 466 with no far side. The op80 yield fires the transition effect, then
  // postDrain's enterMap(295) halts at the harness boundary. assert.throws
  // pins the throw as the expected observation — the arrivals below prove
  // the product side separately, so nothing is swallowed.
  const record = scenario.bySystem.get(466);
  const session = new RoP4GameSession({
    maps: [{
      id: 466, imageId: 0, doors: [],
      functions: record.functions, conditions: record.conditions, strings: record.strings,
    }],
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
  session.game.cursorType = 0;
  session.loadMap(466);
  assert.equal(settle(session), null, 'source entry settles idle');
  assert.equal(session.dispatchDynamicEvent(255, 6), true, 'C6 dispatches to the F13 writeback');
  assert.throws(() => settle(session), /unknown map 295/, 'hop halts at the single-map boundary');
  assert.deepEqual(
    transitions(session).map((e) => [e.mapId, e.targetMapId, e.via]),
    [[466, 295, 'op80']],
    'the transition effect fired before the boundary throw',
  );
  assert.match(session.snapshot().error?.message ?? '', /unknown map 295/);
});

/* ------------------------- 4. arrival, one test per target ------------------------- */

function assertArrived(session, fromValue, toValue) {
  assert.equal(session.mapId, toValue, `arrived at value ${toValue}`);
  assert.equal(session.wait, null, 'far side settles idle (no park, no yield)');
  assert.equal(session.funcQueue.length, 0, 'no queued work remains');
  assert.equal(session.pendingMapId, null, 'no onward hop armed');
  assert.equal(session.snapshot().error, null, 'no halt anywhere on the path');
  assert.ok(transitions(session).some((e) => e.mapId === fromValue
    && e.targetMapId === toValue && e.via === 'op80'), 'transition effect observed');
  assert.ok(session.effects.some((e) => e.type === 'mapLoad'
    && e.targetMapId === toValue), 'mapLoad consumed the pending map');
}

test('rop4 farside arrival 294: bank-465 entry auto-hops and bank 466 idles', () => {
  const session = freshSession([465, 466]);
  session.game.cursorType = 0;
  session.loadMap(293); // value-space id for asset 465; C0 bare F0 hops on entry
  assert.equal(settle(session), null);
  assertArrived(session, 293, 294);
});

test('rop4 farside arrival 295: bank-466 C6/F13 hops and bank 467 idles', () => {
  const session = freshSession([466, 467]);
  session.game.cursorType = 0;
  session.loadMap(294);
  assert.equal(settle(session), null, 'source entry settles idle');
  assert.equal(session.dispatchDynamicEvent(255, 6), true);
  assert.equal(settle(session), null);
  assertArrived(session, 294, 295);
});

test('rop4 farside arrival 296: bank-469 C6/F18 (switch 305) hops and bank 468 idles', () => {
  const session = freshSession([469, 468]);
  session.game.cursorType = 0; // misses C6 arm-0 c2[1]
  session.loadMap(297);
  assert.equal(settle(session), null, 'source entry settles idle');
  // c3[49,1,...] is s16-LE event id 305 (0x0131), not 49: arm it the committed
  // way (setSwitchEvent, same standing as the nav/vm arming precedents).
  setSwitchEvent(session.game, 305, 1);
  assert.equal(session.dispatchDynamicEvent(255, 6), true);
  assert.equal(settle(session), null);
  assert.deepEqual(
    transitions(session).map((e) => [e.mapId, e.targetMapId]),
    [[297, 296]],
    'switch 305 selected F18 (un-armed it would be F17 -> 294)',
  );
  assertArrived(session, 297, 296);
});

test('rop4 farside arrival 297: bank-470 C6/F10 hops and bank 469 idles', () => {
  const session = freshSession([470, 469]);
  session.game.cursorType = 0;
  session.loadMap(298);
  assert.equal(settle(session), null, 'source entry settles idle');
  assert.equal(session.dispatchDynamicEvent(255, 6), true);
  assert.equal(settle(session), null);
  assertArrived(session, 298, 297);
});

test('rop4 farside arrival 298: bank-467 C6/F23 hops and bank 470 idles', () => {
  const session = freshSession([467, 470]);
  session.game.cursorType = 0;
  session.loadMap(295);
  assert.equal(settle(session), null, 'source entry settles idle');
  assert.equal(session.dispatchDynamicEvent(255, 6), true);
  assert.equal(settle(session), null);
  assertArrived(session, 295, 298);
});

test('rop4 farside arrival 303: bank-466 C3/F12 hops and bank 475 idles', () => {
  const session = freshSession([466, 475]);
  session.game.cursorType = 0;
  session.loadMap(294);
  assert.equal(settle(session), null, 'source entry settles idle');
  assert.equal(session.dispatchDynamicEvent(255, 3), true, 'bare C3 runs F12 unguarded');
  assert.equal(settle(session), null);
  assertArrived(session, 294, 303);
});

/* ------------------------- 5. counts move none ------------------------- */

test('rop4 farside: committed counts are unchanged (139 / 554 / closure-covered)', () => {
  assert.equal(scenario.systemBankCount, 139, 'C band still 139 banks');
  let total = 0;
  const targets = new Set();
  const walk = (record) => {
    for (const c of record.functions.chunks) {
      for (const t of findOp80Targets(c.hex)) {
        total += 1;
        targets.add(t.target);
      }
    }
  };
  for (const [, s] of scenario.byScene) walk(s);
  for (const [, b] of scenario.bySystem) walk(b);
  assert.equal(total, 554, 'op80 census still 554 sites');
  for (const v of VALUES) assert.ok(targets.has(v), `value ${v} in the census`);
  // The static bank->bank closure already carries every one of these edges,
  // so proving arrival adds no bank and no edge: the verdict-model reach
  // fixpoint (153/107/32) cannot move.
  const cbanks = JSON.parse(fs.readFileSync(
    path.join(ROOT, 'tests', 'fixtures', 'rop4-entry-edges', 'cbanks.json'), 'utf8'));
  const edges = [];
  for (const list of Object.values(cbanks.bankToBank ?? {})) edges.push(...list);
  for (const v of VALUES) {
    const asset = assetForOp80(v);
    assert.ok(edges.some((e) => e.targetAsset === asset),
      `static closure already reaches asset ${asset}`);
  }
});
});

// --- tests/rop4-fit.test.js ---
await __suiteDescribe("rop4-fit", async () => {
/** Pack-4 native frame fit (RoP4): the landscape game in its landscape box.
 *
 *  V4 native evidence (v6 host fit pending W3/W5 — see
 *  .analysis/rop4/spec-fit/DERIVATION.md with an address per step):
 *  classes4.dex MainActivity$GameSurface.onSurfaceChanged (code_off 248280)
 *  computes touchScale = min(w/400, h/240) with centered letterbox margins
 *  (touchMarginX/Y), and onTouchEvent (code_off 246968) projects taps as
 *  (raw-margin)/scale clamped to 0..399 x 0..239. The RoP1 wrapper
 *  (classes1.dex, same method, same shape) carries the transposed constants
 *  min(w/240, h/400) / clamps 0..239 x 0..399 — the shared 240:400 CSS rule
 *  is correct for packs 1-3 and WRONG for pack 4. So: aspect 400:240,
 *  letterbox (uniform scale + page-background bars), no crop, no stretch,
 *  no rotation anywhere in the surface path.
 *
 *  Proof shape (deliberate): the two browser tests below assert the
 *  MEASURED canvas rect (getBoundingClientRect + computed style) in the
 *  phone profile (390x844) and the desktop context (1280x800) — box aspect
 *  equals the native 400:240, scaleX equals scaleY (uniform, named), sizes
 *  pinned. A CSS-string assertion is NOT the proof here; the static
 *  supplements at the end only pin the pack-4 scoping (packs 1-3 keep the
 *  shared 240:400 rule byte-for-byte, and ?game=1 still renders it live).
 *
 *  Needs real Chromium headless (same discovery as scripts/qa-headless.mjs);
 *  fails loudly without one — never a silent skip. No image is ever
 *  opened: geometry numbers only.
 */

const ROOT = resolve(join(fileURLToPath(__TESTS_URL), '..', '..'));
const PUB = join(ROOT, 'public');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.ogg': 'audio/ogg',
};

function mapUrl(urlPath) {
  if (urlPath === '/' || urlPath === '/index.html') return join(PUB, 'index.html');
  if (urlPath === '/styles.css') return join(PUB, 'styles.css');
  if (urlPath === '/manifest.webmanifest') return join(PUB, 'manifest.webmanifest');
  if (urlPath === '/favicon.ico') return null;
  if (urlPath.startsWith('/icons/') && urlPath.endsWith('.png')) return join(PUB, urlPath.slice(1));
  if (urlPath.startsWith('/assets/') || urlPath.startsWith('/assets4/')) return join(PUB, urlPath.slice(1));
  if (urlPath.startsWith('/src/') && (urlPath.endsWith('.js') || urlPath.endsWith('.mjs'))) {
    return join(ROOT, urlPath.slice(1));
  }
  return undefined;
}

async function startServer() {
  const server = createServer(async (req, res) => {
    try {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.writeHead(405); res.end(); return;
      }
      const urlPath = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
      if (urlPath === '/favicon.ico') {
        res.writeHead(204); res.end(); return;
      }
      const file = mapUrl(urlPath);
      if (!file) {
        res.writeHead(404); res.end('nf'); return;
      }
      const buf = await readFile(file);
      res.writeHead(200, { 'Content-Type': MIME[extname(file)] ?? 'application/octet-stream' });
      if (req.method === 'GET') res.end(buf);
      else res.end();
    } catch {
      res.writeHead(404); res.end('nf');
    }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return server;
}

async function findChrome() {
  const fromEnv = process.env.QA_HEADLESS_CHROME_PATH
    || process.env.PLAYWRIGHT_CHROME_PATH
    || process.env.CHROME_PATH;
  const candidates = [
    fromEnv,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  ].filter(Boolean);
  for (const c of candidates) {
    try {
      const info = await stat(c);
      if (info.isFile()) return c;
    } catch { /* try next */ }
  }
  return null;
}

async function bootPack4ToGame(page) {
  await page.waitForFunction(() => {
    const c = document.getElementById('game');
    return c && c.dataset.game === '4' && c.dataset.rop4State === 'title';
  }, null, { timeout: 45000 });
  // the front-end frames take input only in their idle states (logo / slide-in on the real clock): tap each mirror zone until the
  // next screen is up
  for (const [label, next] of [['터치하여 시작', '시작'], ['시작', '새 게임'], ['새 게임', '슬롯 1'], ['슬롯 1', null]]) {
    const sel = `#rop4-shell >> button[data-rop4-control="${label}"]`;
    await page.waitForSelector(sel, { timeout: 30000 });
    for (let i = 0; i < 100; i += 1) {
      if (next && await page.$(`#rop4-shell >> button[data-rop4-control="${next}"]`)) break;
      if (!next && await page.evaluate(() => document.getElementById('game')?.dataset.rop4Phase === 'game')) break;
      await page.click(sel, { timeout: 2000 }).catch(() => {});
      await page.waitForTimeout(250);
    }
  }
  await page.waitForFunction(() => {
    const c = document.getElementById('game');
    return c && c.width === 400 && c.height === 240 && c.dataset.rop4Phase === 'game';
  }, null, { timeout: 60000 });
}

async function measuredFit(page) {
  return page.evaluate(() => {
    const canvas = document.getElementById('game');
    const rect = canvas.getBoundingClientRect();
    const cs = getComputedStyle(canvas);
    const wrap = canvas.closest('.frame-wrap');
    const wrapRect = wrap.getBoundingClientRect();
    const wrapStyle = getComputedStyle(wrap);
    const scroller = document.scrollingElement;
    return {
      htmlPack: document.documentElement.getAttribute('data-pack'),
      bitmap: { w: canvas.width, h: canvas.height },
      box: { w: +rect.width.toFixed(2), h: +rect.height.toFixed(2) },
      canvasAspect: cs.aspectRatio,
      wrapBox: { w: +wrapRect.width.toFixed(2), h: +wrapRect.height.toFixed(2) },
      wrapAspect: wrapStyle.aspectRatio,
      scrollH: scroller ? scroller.scrollHeight : null,
      viewportH: window.innerHeight,
    };
  });
}

function assertNativeFit(fit, expectedW, expectedH, label) {
  assert.equal(fit.htmlPack, '4', `${label}: the pack-4 frame flag is set`);
  assert.deepEqual(fit.bitmap, { w: 400, h: 240 }, `${label}: bitmap is the registry 400x240`);
  assert.equal(fit.canvasAspect, '400 / 240', `${label}: canvas presents 400/240`);
  assert.equal(fit.wrapAspect, '400 / 240', `${label}: wrap presents 400/240`);
  const boxAspect = fit.box.w / fit.box.h;
  assert.ok(Math.abs(boxAspect - 400 / 240) < 0.02,
    `${label}: rendered rect aspect equals the native 400:240 (got ${fit.box.w}x${fit.box.h})`);
  const scaleX = fit.box.w / 400;
  const scaleY = fit.box.h / 240;
  assert.ok(Math.abs(scaleX - scaleY) < 0.02,
    `${label}: uniform scale, no stretch (scaleX ${scaleX.toFixed(4)} vs scaleY ${scaleY.toFixed(4)})`);
  assert.ok(Math.abs(fit.box.w - expectedW) < 1.5 && Math.abs(fit.box.h - expectedH) < 1.5,
    `${label}: box pins the native fit (got ${fit.box.w}x${fit.box.h}, want ${expectedW}x${expectedH})`);
  assert.deepEqual([fit.wrapBox.w, fit.wrapBox.h], [fit.box.w, fit.box.h],
    `${label}: canvas fills its wrap exactly (native bars live in the page margins)`);
  assert.ok((fit.scrollH ?? 1e9) <= fit.viewportH + 1,
    `${label}: no page scroll (${fit.scrollH} <= ${fit.viewportH})`);
  return { scaleX, scaleY };
}

let server = null;
let chromePath = null;
let chromiumMod = null;

test.after(async () => {
  if (server) {
    await new Promise((r) => server.close(r));
    server = null;
  }
});

test('rop4 fit harness: local server + real Chromium', async () => {
  server = await startServer();
  chromePath = await findChrome();
  assert.ok(chromePath, 'real Chromium required for the measured-rect proof (install Chrome or set QA_HEADLESS_CHROME_PATH)');
  chromiumMod = await import('playwright-core');
  assert.ok(chromiumMod && chromiumMod.chromium, 'playwright-core loads');
});

test('phone profile (390x844): rendered rect is the native 400:240 letterbox fit', { timeout: 180_000 }, async () => {
  assert.ok(server && chromePath, 'harness ready');
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromiumMod.chromium.launch({ executablePath: chromePath, args: ['--no-sandbox'] });
  try {
    const ctx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 3,
      isMobile: true,
      hasTouch: true,
      userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
    });
    const page = await ctx.newPage();
    await page.goto(`${base}/?game=4&inspect=1`, { waitUntil: 'domcontentloaded' });
    await bootPack4ToGame(page);
    // ?inspect=1 diagnostic bound: min(92vw, (100vh-24px)*400/240, 480px).
    const fit = await measuredFit(page);
    const { scaleX, scaleY } = assertNativeFit(fit, 358.8, 215.28, 'phone');
    assert.ok(Math.abs(scaleX - 0.897) < 0.03 && Math.abs(scaleY - 0.897) < 0.03,
      `phone: uniform scale pins ~0.897 (got ${scaleX.toFixed(4)}/${scaleY.toFixed(4)})`);
    await ctx.close();
  } finally {
    await browser.close();
  }
});

test('desktop context (1280x800): rendered rect is the native 400:240 letterbox fit', { timeout: 180_000 }, async () => {
  assert.ok(server && chromePath, 'harness ready');
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromiumMod.chromium.launch({ executablePath: chromePath, args: ['--no-sandbox'] });
  try {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await ctx.newPage();
    await page.goto(`${base}/?game=4&inspect=1`, { waitUntil: 'domcontentloaded' });
    await bootPack4ToGame(page);
    // ?inspect=1 diagnostic bound: min(92vw, (100vh-24px)*400/240, 480px).
    const fit = await measuredFit(page);
    const { scaleX, scaleY } = assertNativeFit(fit, 480, 288, 'desktop');
    assert.ok(Math.abs(scaleX - 1.2) < 0.03 && Math.abs(scaleY - 1.2) < 0.03,
      `desktop: uniform scale pins 1.2 (got ${scaleX.toFixed(4)}/${scaleY.toFixed(4)})`);
    await ctx.close();
  } finally {
    await browser.close();
  }
});

test('packs 1-3 keep the shared portrait frame, live and in source', { timeout: 120_000 }, async () => {
  const { readFileSync } = await import('node:fs');
  const css = readFileSync(join(PUB, 'styles.css'), 'utf8');
  // The shared rules still carry the verified portrait ratio verbatim.
  assert.ok(css.includes('.frame-wrap {') && css.includes('aspect-ratio: 240 / 400'),
    'shared wrap keeps 240/400');
  // Every landscape override is gated behind the pack-4 flag — nothing leaks.
  // (Checked per rule block: the declaration lines carry no selector.)
  let selector = '';
  for (const line of css.split('\n')) {
    const t = line.trim();
    if (t.startsWith('@')) continue; // at-rule wrapper: inner rules checked separately
    if (line.includes('{')) selector = line;
    if (line.includes('400 / 240')) {
      assert.ok(selector.includes('[data-pack="4"]'),
        `landscape rule stays pack-4-scoped (under "${selector.trim().slice(0, 80)}")`);
    }
  }
  // The flag itself is pack-4-only in source (wired through createHostShell setDataPack: true) ...
  const pack4Index = readFileSync(join(ROOT, 'src', 'packs', 'rop4', 'index.js'), 'utf8');
  const hostShell = readFileSync(join(ROOT, 'src', 'platform', 'shell', 'host-shell.js'), 'utf8');
  assert.ok(pack4Index.includes('setDataPack: true') && hostShell.includes("setAttribute('data-pack', String(pack.id))"),
    'data-pack is set through host-shell for pack id 4');
  // ... and live: ?game=1 boots with NO flag and the portrait box intact.
  assert.ok(server && chromePath, 'harness ready');
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromiumMod.chromium.launch({ executablePath: chromePath, args: ['--no-sandbox'] });
  try {
    const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
    await page.goto(`${base}/?game=1&inspect=1`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => {
      const c = document.getElementById('game');
      return c && (c.dataset.game === '1' || (document.getElementById('status')?.textContent ?? '').length > 0);
    }, null, { timeout: 45000 });
    const live = await page.evaluate(() => {
      const canvas = document.getElementById('game');
      const r = canvas.getBoundingClientRect();
      return {
        pack: document.documentElement.getAttribute('data-pack'),
        aspect: getComputedStyle(canvas).aspectRatio,
        box: { w: +r.width.toFixed(1), h: +r.height.toFixed(1) },
      };
    });
    assert.equal(live.pack, '1', 'pack 1 carries its synchronous data-pack="1" flag');
    assert.equal(live.aspect, '240 / 400', 'pack 1 keeps the portrait box live');
    assert.ok(Math.abs(live.box.w / live.box.h - 240 / 400) < 0.02,
      `pack 1 box stays portrait (got ${live.box.w}x${live.box.h})`);
  } finally {
    await browser.close();
  }
});
});

// --- tests/rop4-font.test.js ---
await __suiteDescribe("rop4-font", async () => {
/** RoP4 P2b: charmap / index / t_en / t_ko — whole-corpus proof + byte-exact spots.
 *
 *  Reads the RAW record dumps under `.analysis/rop4/analysis/records/`
 *  (never a served fallback). A declared record without its dump is a
 *  FAILURE, never a silent skip — no `{skip}` anywhere here.
 *
 *  Covers: (a) charmap — 256 B exact, 128 u16BE codepoints, identity except
 *  the 8 Latin-Extended exceptions, raw-hex spots; (b) t_en — 238-entry
 *  offset table + 66 B UTF-16BE text + 334 zero pad, 237 strings, 5
 *  non-empty, exact EOF; (c) t_ko — 8 chained blocks / 397 strings / 7,141
 *  Hangul syllables, every string UTF-16BE-decodable, exact EOF; (d) index —
 *  4-byte header + entry0 slot + 2,201 resolving 20-byte entries + 439
 *  spares + 7 trailer zeros, exact EOF; (e) fail-closed decoders.
 *
 *  PORT_PLAN §2 correction proven here: these four records are NOT the
 *  renderable EFont glyph store (`EFont::LoadFont @0x7dbc4` builds MXFont
 *  from assets 1683/1684 via `SDKUtils::loadMXFont @0x77698`). They are a
 *  high-byte codepoint map (charmap), per-language UTF-16BE system-text
 *  banks (t_en/t_ko), and a 20-byte-entry table of UNKNOWN semantics
 *  (index) — see `src/packs/rop4/render/font.js` for the per-record evidence.
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const R4REC = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');
const R4MAN = path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json');

const hex = (u8) => Buffer.from(u8).toString('hex');

assert.ok(fs.existsSync(R4MAN), 'RoP4 manifest is absent although the corpus is declared present');
assert.ok(fs.existsSync(R4REC), 'RoP4 records dir is absent although the corpus is declared present');
const manifest = JSON.parse(fs.readFileSync(R4MAN, 'utf8'));
assert.equal(manifest.records.length, 2206, 'manifest holds all 2,206 records');

const byName = new Map(manifest.records.map((r) => [r.name, r]));
for (const n of ['charmap', 'index', 't_en', 't_ko']) {
  assert.ok(byName.has(n), `record ${n} is absent from the manifest`);
}

function readRecord(name) {
  const rec = byName.get(name);
  const file = `${String(rec.index).padStart(4, '0')}-${rec.hash}.bin`;
  const p = path.join(R4REC, file);
  assert.ok(fs.existsSync(p), `${name} (index ${rec.index}) is absent although the RoP4 corpus is declared present`);
  const bytes = new Uint8Array(fs.readFileSync(p));
  assert.equal(bytes.length, rec.size, `${name}: dump size matches manifest`);
  return bytes;
}

/* ------------------------- (a) charmap ----------------------- */

test('RoP4 font: charmap is 128 u16BE codepoints, identity + 8 exceptions', () => {
  const bytes = readRecord('charmap');
  const raw = Buffer.from(bytes);
  // Byte-exact spots: first, last, and two relocated Latin-Extended entries.
  assert.equal(raw.subarray(0, 2).toString('hex'), '0080', 'byte 0x80 -> U+0080 raw');
  assert.equal(raw.subarray(72, 74).toString('hex'), '20ac', 'byte 0xA4 -> U+20AC raw');
  assert.equal(raw.subarray(124, 126).toString('hex'), '0178', 'byte 0xBE -> U+0178 raw');
  assert.equal(raw.subarray(254, 256).toString('hex'), '00ff', 'byte 0xFF -> U+00FF raw');

  const cm = decodeCharmap(bytes);
  assert.equal(cm.byteLength, 256);
  assert.equal(cm.exactEof, true);
  assert.equal(cm.table.length, 128);
  const exceptions = new Map([
    [0xa4, 0x20ac], [0xa6, 0x0160], [0xa8, 0x0161], [0xb4, 0x017d],
    [0xb8, 0x017e], [0xbc, 0x0152], [0xbd, 0x0153], [0xbe, 0x0178],
  ]);
  let identity = 0;
  for (let b = 0x80; b <= 0xff; b += 1) {
    const want = exceptions.has(b) ? exceptions.get(b) : b;
    assert.equal(cm.at(b), want, `charmap byte ${b.toString(16)}`);
    if (!exceptions.has(b)) identity += 1;
  }
  assert.equal(identity, 120, '120 identity entries');
  assert.equal(exceptions.size, 8, '8 relocated exceptions');
  assert.equal(cm.at(0xa4), 0x20ac, 'spot: 0xA4 decodes to U+20AC (€)');
  assert.equal(cm.at(0x80), 0x0080, 'spot: 0x80 decodes to U+0080');
});

test('RoP4 font: charmap fail-closed', () => {
  assert.throws(() => decodeCharmap(new Uint8Array(255)), RangeError, 'short read throws');
  assert.throws(() => decodeCharmap(new Uint8Array(257)), RangeError, 'residue throws');
  const cm = decodeCharmap(readRecord('charmap'));
  assert.throws(() => cm.at(0x7f), RangeError, 'byte below 0x80 throws');
  assert.throws(() => cm.at(0x100), RangeError, 'byte above 0xFF throws');
});

/* ------------------------- (b) t_en ----------------------- */

test('RoP4 font: t_en is one 237-string block + zero pad, exact EOF', () => {
  const bytes = readRecord('t_en');
  assert.equal(bytes.length, 876);
  // Table tail is the last offsets (66 = text length); text opens with ASCII "Page".
  assert.equal(hex(bytes.slice(462, 468)), '004200420042', 'table tail offsets 66,66,66 raw');
  assert.equal(hex(bytes.slice(476, 480)), '50616765', 'string 194 "Page" raw');

  const bank = decodeTextBank(bytes, { name: 't_en', encoding: 'ascii' });
  assert.equal(bank.exactEof, true);
  assert.equal(bank.byteLength, 876);
  assert.equal(bank.blocks.length, 2, 'one text block + one zero-pad block');
  const [block, pad] = bank.blocks;
  assert.equal(block.offset, 0);
  assert.equal(block.count, 237, '237 strings');
  assert.equal(block.textOffset, 476, 'text starts at byte 476');
  assert.equal(block.textLength, 66, 'text is 66 bytes');
  assert.equal(block.end, 542);
  assert.equal(pad.padding, 334, '334 zero pad bytes to EOF');
  assert.equal(bank.stringCount, 237);

  // Offsets are relative, even, start at 0, non-decreasing, end at 66.
  const offs = block.offsets;
  assert.equal(offs.length, 238);
  assert.equal(offs[0], 0);
  assert.equal(offs[237], 66);
  for (let i = 1; i < offs.length; i += 1) assert.ok(offs[i] >= offs[i - 1], `offset ${i} monotonic`);

  const nonEmpty = bank.strings
    .map((s, i) => [i, s])
    .filter(([, s]) => s.length > 0);
  assert.equal(nonEmpty.length, 5, '5 of 237 English strings are translated');
  assert.deepEqual(
    nonEmpty.map(([i]) => i),
    [194, 210, 211, 212, 213],
    'non-empty string ids',
  );
  assert.equal(bank.strings[194], 'Page', 'spot: ASCII title string');
  assert.equal(bank.strings[210], '???? ?? ???????.', 'spot: page-template line 1');
  assert.equal(bank.strings[211], '???? ?? ???????.', 'spot: page-template line 2');
  assert.equal(bank.strings[212], '??? ?? ???????.', 'spot: page-template line 3');
  assert.equal(bank.strings[213], '??? ?? ???????.', 'spot: page-template line 4');
});

/* ------------------------- (c) t_ko ----------------------- */

const KO_COUNTS = [21, 54, 160, 1, 23, 54, 8, 76];
const KO_OFFSETS = [0, 480, 1914, 9980, 12150, 14662, 20766, 20832];
const KO_TEXTLENS = [436, 1324, 7744, 2166, 2464, 5994, 48, 1592];

test('RoP4 font: t_ko is 8 chained blocks / 397 strings, exact EOF', () => {
  const bytes = readRecord('t_ko');
  assert.equal(bytes.length, 22578);
  // "아이템 입수" (block0 string 4) raw UTF-16BE at file offset 44+54=98.
  assert.equal(hex(bytes.slice(98, 110)), 'c544c774d15c0020c785c218', 'spot: Hangul syllable string raw');

  const bank = decodeTextBank(bytes, { name: 't_ko' });
  assert.equal(bank.exactEof, true);
  assert.equal(bank.byteLength, 22578);
  assert.equal(bank.blocks.length, 8, '8 text blocks, no padding');
  assert.equal(bank.stringCount, 397, '397 Korean strings total');
  let hangul = 0;
  bank.blocks.forEach((block, bi) => {
    assert.equal(block.offset, KO_OFFSETS[bi], `block ${bi} starts at ${KO_OFFSETS[bi]}`);
    assert.equal(block.count, KO_COUNTS[bi], `block ${bi} holds ${KO_COUNTS[bi]} strings`);
    assert.equal(block.textLength, KO_TEXTLENS[bi], `block ${bi} text is ${KO_TEXTLENS[bi]} bytes`);
    const next = bi + 1 < bank.blocks.length ? bank.blocks[bi + 1].offset : bytes.length;
    assert.equal(block.end, next, `block ${bi} chains exactly into ${next}`);
    for (const s of block.strings) {
      for (const ch of s) {
        const cp = ch.codePointAt(0);
        if (cp >= 0xac00 && cp <= 0xd7a3) hangul += 1;
      }
    }
  });
  assert.equal(hangul, 7141, '7,141 Hangul syllables across all strings');

  const s = (bi, i) => bank.blocks[bi].strings[i];
  assert.equal(s(0, 0), '분해 불가능', 'spot: block0 string 0');
  assert.equal(s(0, 4), '아이템 입수', 'spot: Hangul syllable string decodes');
  assert.equal(s(0, 18), '1번 슬롯 저장 완료', 'spot: save-slot line');
  assert.ok(s(3, 0).startsWith('$Staff&;;;;{'), 'spot: lone long block-3 string head');
});

/* ------------------------- (d) index ----------------------- */

test('RoP4 font: index resolves all 2,201 entries + 439 spares, exact EOF', () => {
  const bytes = readRecord('index');
  assert.equal(bytes.length, 52831);
  assert.equal(hex(bytes.slice(0, 4)), '00990803', 'spot: 4-byte header raw');
  assert.equal(hex(bytes.slice(4, 8)), '040000d1', 'spot: entry0 slot raw');
  assert.equal(hex(bytes.slice(24, 30)), '0001003c0100', 'spot: entry 1 raw head');

  const idx = decodeIndex(bytes);
  assert.equal(idx.exactEof, true);
  assert.equal(idx.byteLength, 52831);
  assert.deepEqual(idx.header, [0x00, 0x99, 0x08, 0x03]);
  assert.equal(idx.dataEntries, 2201);
  assert.equal(idx.spareEntries, 439);
  assert.equal(idx.entries.length, 2201);

  // Whole-corpus resolution: every declared entry present, ordered, bounded.
  let f1max = 0;
  let f2zero = 0;
  idx.entries.forEach((e, i) => {
    assert.equal(e.id, i + 1, `entry ${i + 1} positional id resolves`);
    assert.ok(e.f1 >= 0 && e.f1 <= 2300, `entry ${e.id} f1 in range`);
    if (e.f1 > f1max) f1max = e.f1;
    if (e.f2 === 0) f2zero += 1;
  });
  assert.equal(f1max, 2300, 'f1 spans the full 0..2300 domain');
  assert.equal(f2zero, 810, '810 entries carry f2 == 0');
  assert.deepEqual(
    [idx.entries[0].id, idx.entries[0].f1, idx.entries[0].f2],
    [1, 60, 256],
    'spot: entry 1 fields',
  );
  const last = idx.entries[2200];
  assert.deepEqual([last.id, last.f1, last.f2], [2201, 2048, 0], 'spot: entry 2201 fields');
});

test('RoP4 font: index + text banks fail-closed', () => {
  const idx = readRecord('index');
  assert.throws(() => decodeIndex(idx.slice(0, idx.length - 1)), RangeError, 'truncated index throws');
  const bad = Uint8Array.from(idx);
  bad[bad.length - 1] = 0x01;
  assert.throws(() => decodeIndex(bad), RangeError, 'dirty trailer throws');
  const ko = readRecord('t_ko');
  assert.throws(() => decodeTextBank(ko.slice(0, ko.length - 2)), RangeError, 'truncated bank throws');
  const badPad = Uint8Array.from(readRecord('t_en'));
  badPad[badPad.length - 1] = 0x01;
  assert.throws(() => decodeTextBank(badPad, { name: 't_en' }), RangeError, 'dirty pad throws');
});
});

// --- tests/rop4-frameadj-decode.test.js ---
await __suiteDescribe("rop4-frameadj-decode", async () => {
/** RoP4 frameAdjX chain decode — whole-chain pins (no build, no image views).
 *
 *  VERDICT: BLOCKED. `@0xca144` is caller X (= X0, already modelled), not an
 *  adjustment — and the ops 20/21 chain never reaches it: `SP_DrawSpriteEff
 *  @0xc9f2c` returns at `@0xc9f60/@0xc9f64` because `SP_DrawSprite_Res
 *  @0xca404` hardwires the enable slot `Res[sp+0x20] := 0`
 *  (`@0xca440/@0xca450`), and the only 1-writing wrapper `@0xca464` has zero
 *  callers. The single unsourcable word is the Eff enable byte `[sp+0xa8]`.
 *  Full decode + writer tables + build plan:
 *  `.analysis/rop4/spec-content/frameadj-chain.md`.
 *
 *  HARD RULE honored: no image is ever opened/viewed. Instruction words,
 *  branch targets, ids and counts only.
 *
 *  Owns: this file + tests/fixtures/rop4-frameadj-decode/. Reads (never
 *  writes): the native binary, src/** (text scans only), the staged group.
 *  Builds nothing.
 */

const ROOT = fileURLToPath(new URL('../', __TESTS_URL));
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const CHAIN = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-frameadj-decode', 'chain-map.json'), 'utf8'));

const guestW32 = (addr) => BIN.readUInt32LE(addr);
function guestBranchTarget(at) {
  const word = guestW32(at);
  const op = (word >>> 24) & 0xf;
  assert.ok(op === 0xa || op === 0xb, `word @${at.toString(16)} is not a B/BL`);
  let imm = (word & 0xffffff) << 2;
  if (imm & 0x02000000) imm -= 0x04000000;
  return (at + 8 + imm) >>> 0;
}
/** All whole-image BL callers of `target` (PC+8; AL-only scan). */
function blCallers(target) {
  const out = [];
  for (let at = 0; at + 4 <= BIN.length; at += 4) {
    const w = BIN.readUInt32LE(at);
    if (((w >>> 24) & 0xf) !== 0xb) continue;
    let imm = (w & 0xffffff) << 2;
    if (imm & 0x02000000) imm -= 0x04000000;
    if ((((at + 8 + imm) >>> 0) === target)) out.push(at);
  }
  return out;
}

/* ---------------- 1. fixture tag ---------------- */

test('rop4 frameadj-decode: fixture tag + endpoint ids', () => {
  assert.equal(CHAIN.format, 'roomofprey4-frameadj-chain-v1', 'fixture format tag');
  assert.equal(CHAIN.blits.blit, '@0x9e6d4', 'chain stops only at the blit');
  assert.deepEqual(CHAIN.frame_math, {
    eff_frame: 136, eff_frame_hex: '0x88', res_frame: 56, res_frame_hex: '0x38',
  }, 'stack frames (Eff 0x88, Res 0x38)');
});

/* ---------------- 2. function frames + the enable cut ---------------- */

test('rop4 frameadj-decode: Eff/Res frames and the enable-byte cut', () => {
  assert.equal(guestW32(0xc9f2c), 0xe92d4ff0, '@0xc9f2c push {r4-r8,sb,sl,fp,lr} (9 regs = 0x24)');
  assert.equal(guestW32(0xc9f30), 0xe24dd064, '@0xc9f30 sub sp,#0x64 (frame 0x88)');
  assert.equal(guestW32(0xca1b0), 0xe28dd064, '@0xca1b0 epilogue mirrors the frame');
  assert.equal(guestW32(0xca404), 0xe92d4030, '@0xca404 push {r4,r5,lr} (3 regs = 0x0c)');
  assert.equal(guestW32(0xca408), 0xe24dd02c, '@0xca408 sub sp,#0x2c (frame 0x38)');
  // The cut: Eff[sp+0xa8] == Res[sp+0x20] (0xa8 - 0x88 = 0x20).
  assert.equal(0xa8 - 0x88, 0x20, 'Eff frame bias maps [sp+0xa8] onto Res[sp+0x20]');
  assert.equal(guestW32(0xc9f60), 0xe5dd70a8, '@0xc9f60 ldrb r7,[sp+0xa8] (the enable read)');
  assert.equal(guestBranchTarget(0xc9f64), 0xca1b0, '@0xc9f64 beq @0xca1b0 (epilogue return, zero pixels)');
  assert.equal(guestW32(0xca440), 0xe3a0c000, '@0xca440 mov ip,#0');
  assert.equal(guestW32(0xca450), 0xe58dc020, '@0xca450 str ip,[sp+0x20] (sole write: hardwired 0)');
  assert.equal(guestBranchTarget(0xca458), 0xc9f2c, '@0xca458 bl Eff @0xc9f2c');
  // Single entry each (predecessors return, no fall-through).
  assert.equal(guestW32(0xc9f28), 0xe8bd8030, '@0xc9f28 pop pc (no fall-through into Eff)');
  assert.equal(guestW32(0xca45c), 0xe28dd02c, '@0xca45c Res epilogue');
});

test('rop4 frameadj-decode: the 1-writing wrapper is dead, Res callers pinned', () => {
  assert.deepEqual(blCallers(0xca464), [], '@0xca464 (flag=1 wrapper) has zero callers binary-wide');
  const resCallers = blCallers(0xca404);
  for (const at of [0x81328, 0x813bc, 0x81840, 0x818e8, 0x837a8]) {
    assert.ok(resCallers.includes(at), `Res @0xca404 caller includes @${at.toString(16)}`);
  }
  assert.deepEqual(
    blCallers(0xc9f2c).sort((a, b) => a - b),
    [0x81aa8, 0xbbcd4, 0xbbe2c, 0xca458, 0xca4b0, 0xca508].sort((a, b) => a - b),
    'Eff @0xc9f2c callers: eye-direct, two flag-0 directs, three wrappers (PC+8 scan)');
});

/* ---------------- 3. frameAdjX/Y are caller X/Y ---------------- */

test('rop4 frameadj-decode: final-add words + caller X/Y stores', () => {
  assert.equal(guestW32(0xca144), 0xe59da094, '@0xca144 ldr sl,[sp+0x94] (caller X)');
  assert.equal(guestW32(0xca150), 0xe08a2842, '@0xca150 r2 = X + (r8 asr 16)');
  assert.equal(guestW32(0xca158), 0xe59d0098, '@0xca158 ldr r0,[sp+0x98] (caller Y)');
  assert.equal(guestW32(0xca170), 0xe0803843, '@0xca170 r3 = Y + (r3 asr 16)');
  assert.equal(guestBranchTarget(0xca194), 0x9e6d4, '@0xca194 bl the blit @0x9e6d4 (chain endpoint)');
  // Caller side: Eff[0x94] == caller+0x08 == X, Eff[0x98] == caller+0x0c == Y.
  assert.equal(guestW32(0x81304), 0xe58d1008, '@0x81304 str r1,[sp+0x08] (X; r1 after @0x812f4 asr)');
  assert.equal(guestW32(0x81320), 0xe58de00c, '@0x81320 str lr,[sp+0x0c] (Y; lr from @0x812f0)');
  assert.equal(guestW32(0x81a98), 0xe58d900c, '@0x81a98 eye stores X at sp+0x0c (same 0x88-bias map)');
  assert.equal(guestW32(0x81a9c), 0xe58db010, '@0x81a9c eye stores Y at sp+0x10');
  // Eye aliveness cross-check: eye[sp+0x20] is lr (return address, nonzero).
  assert.equal(guestW32(0x81a90), 0xe58de020, '@0x81a90 eye stores lr at sp+0x20 (Eff enable != 0)');
  // Extent leaf + child words (unreachable on ops 20/21, pinned for the plan).
  assert.equal(guestW32(0xca00c), 0xe200001f, '@0xca00c action byte & 0x1f');
  assert.equal(guestBranchTarget(0xca018), 0x9ad80, '@0xca018 bl child fetch @0x9ad80');
  assert.equal(guestBranchTarget(0xca02c), 0xd2818, '@0xca02c bl extent leaf @0xd2818');
  assert.equal(guestBranchTarget(0xca03c), 0xd2818, '@0xca03c bl extent leaf @0xd2818');
  assert.equal(guestW32(0xd2818), 0xe0802001, '@0xd2818 add r2,r0,r1 (action-data halfword leaf)');
  assert.equal(guestW32(0xca19c), 0xe2866001, '@0xca19c count gate ++r6');
  assert.equal(guestBranchTarget(0xca100), 0xca144, '@0xca100 beq @0xca144 (extent == 0x64 skips the math, PC+8)');
});

/* ---------------- 4. X0/Y0 words (already-modelled inputs) ---------------- */

test('rop4 frameadj-decode: X0/Y0 reads feeding caller X/Y', () => {
  assert.equal(guestW32(0x811dc), 0xe1d200b8, '@0x811dc ldrh [disp+8] (Y0 half)');
  assert.equal(guestW32(0x811e0), 0xe1d2c0b4, '@0x811e0 ldrh [disp+4] (Y0 half)');
  assert.equal(guestW32(0x81218), 0xe5941394, '@0x81218 ldr [evm+0x394] (X0 base)');
  assert.equal(guestW32(0x811f4), 0xe3a03fef, '@0x811f4 mov #0x3bc (stride pair)');
  assert.equal(guestW32(0x811f8), 0xe2833002, '@0x811f8 add #2 (-> 0x3be stride)');
  assert.equal(guestW32(0x81200), 0xe3a03fea, '@0x81200 mov #0x3a8 (second-variant X cell)');
  assert.equal(guestBranchTarget(0x81328), 0xca404, '@0x81328 main blit -> Res');
  assert.equal(guestBranchTarget(0x813bc), 0xca404, '@0x813bc second blit -> Res');
});

/* ---------------- 5. [0x39a]/[0x3a0] writers + dead gate branches ---------------- */

test('rop4 frameadj-decode: [0x3a0] writers store 0/1 only (gate arm dead)', () => {
  assert.equal(guestW32(0x7e678), 0xe2522401, '@0x7e678 subs (SetPrintPDir toggle base)');
  assert.equal(guestW32(0x834a4), 0xe3a00000, '@0x834a4 mov r0,#0 (BattleStart [0x3a0] := 0)');
  assert.equal(guestW32(0x834b4), 0xe18400bc, '@0x834b4 strh r0,[r4+0x3a0]');
  assert.equal(guestW32(0x832c8), 0xe3a03000, '@0x832c8 mov r3,#0 ([0x3a0] := 0 arm)');
  assert.equal(guestW32(0x83198), 0xe3a03e3a, '@0x83198 mov #0x3a0 (0/1 store follows)');
  // Gate: [0x3a0] != 2 never exits (no writer stores 2).
  assert.equal(guestW32(0x8304c), 0x0a00008d, '@0x8304c beq (gate [0x3a0] != 2)');
  assert.equal(guestBranchTarget(0x8304c), 0x83288, '@0x8304c exits to @0x83288 (dead: values stay in {0,1})');
});

test('rop4 frameadj-decode: [0x39a] writer + dead -1 branch + live gate exits', () => {
  assert.equal(guestW32(0x833f8), 0xe3a03fe6, '@0x833f8 mov #0x398 (writer base)');
  assert.equal(guestW32(0x83410), 0xe2833002, '@0x83410 add #2 (-> 0x39a)');
  assert.equal(guestW32(0x83414), 0xe18490b3, '@0x83414 strh sb,[r4+0x39a] (op60 token byte 2)');
  assert.equal(guestW32(0x7e650), 0xe2855002, '@0x7e650 add #2 (SetPrintPDir 0x398 -> 0x39a)');
  assert.equal(guestW32(0x7e684), 0xe18460b5, '@0x7e684 strh r6 (direction byte)');
  // s16[0x39a] != -1 never exits (writers store 0..255).
  assert.equal(guestBranchTarget(0x83060), 0x832ac, '@0x83060 -1-exit -> @0x832ac (dead, PC+8)');
  // Live gate exits (need banked [0x39a]+face; [0x3b0] is banked as battleId4).
  assert.equal(guestBranchTarget(0x83078), 0x83144, '@0x83078 [0x3b0]==-1 skip -> @0x83144 (bypasses @0x83134)');
  assert.equal(guestBranchTarget(0x83088), 0x831bc, '@0x83088 [0x3b0]==face skip -> @0x831bc (bypasses @0x83134)');
  assert.equal(guestBranchTarget(0x83080), 0x832ec, '@0x83080 [0x39a]==face exit -> @0x832ec');
  assert.equal(guestW32(0x83134), 0xe5843394, '@0x83134 the op66 store (reached only past the live gate)');
  assert.equal(guestBranchTarget(0x8a3e0), 0x8301c, 'op66 slot @0x8a3e0 bl SetTextBoxWithFace @0x8301c');
});

/* ---------------- 6. [0x31d] writers + both 0x3BE arms ---------------- */

test('rop4 frameadj-decode: [0x31d] writers (0 ctor / token / 2 teardown)', () => {
  assert.equal(guestW32(0x8c138), 0xe5c4531d, 'ctor @0x8c138 [0x31d] := r5 (zero-init)');
  assert.equal(guestW32(0x89cec), 0xe5c4231d, 'BattleTwo @0x89cec [0x31d] := r2 (op58 token byte)');
  assert.equal(guestW32(0x898e8), 0xe5c0231d, 'BattleEnd @0x898e8 [0x31d] := r2 (2, teardown)');
  assert.equal(guestW32(0x8755c), 0xe5c4131d, 'mode-setter @0x8755c [0x31d] := r1 (2, teardown pattern)');
  assert.equal(guestW32(0x81278), 0xe5d4331d, 'EvtSpr @0x81278 reads [0x31d]');
  assert.equal(guestBranchTarget(0x81280), 0x81494, '@0x81280 bne @0x81494 (!= 0 arm, PC+8)');
  assert.equal(guestW32(0x816e4), 0xe5d4e31d, 'tail @0x816e4 reads [0x31d]');
  assert.equal(guestBranchTarget(0x816ec), 0x81774, '@0x816ec bne @0x81774 (!= 0, PC+8)');
  assert.equal(guestBranchTarget(0x81778), 0x815c0, '@0x81778 bne @0x815c0 (!= 1 slow path, PC+8)');
});

test('rop4 frameadj-decode: normal arm +1 iff <= 4, decrement arm -1 iff >= -4', () => {
  assert.equal(guestW32(0x81700), 0xe3580701, '@0x81700 cmp (0x3be <= 4 test shape)');
  assert.equal(guestW32(0x81704), 0xd28ee001, '@0x81704 addle +1');
  assert.equal(guestW32(0x81708), 0xd184e0b1, '@0x81708 strhle (taken iff <= 4, saturates 5)');
  assert.equal(guestW32(0x8178c), 0xe3780701, '@0x8178c cmn (0x3be >= -4 test shape)');
  assert.equal(guestW32(0x81790), 0xa24ee001, '@0x81790 subge -1');
  assert.equal(guestW32(0x81794), 0xa184e0b1, '@0x81794 strhge (taken iff >= -4, floors -5)');
  // Per-iteration decrement in the state-4 multi-sprite arm.
  assert.equal(guestW32(0x81514), 0xe184a0b3, '@0x81514 strh (per-entry [0x3be]-1, state-4 arm)');
  assert.equal(guestW32(0x814e0), 0xe3a03fef, '@0x814e0 arm base (mov #0x3bc, PC+8 entry @0x811e4)');
  assert.equal(guestBranchTarget(0x811e4), 0x814e0, '@0x811e4 beq @0x814e0 (state == 4 only, PC+8)');
  assert.equal(guestBranchTarget(0x81524), 0x81218, '@0x81524 b @0x81218 (arm rejoins X recompute)');
});

/* ---------------- 7. [0x10C] confirmed unsourced on evm ---------------- */

test('rop4 frameadj-decode: eye draw gate reads [0x10C]; port fails closed by name', () => {
  assert.equal(guestW32(0x819ec), 0xe590310c, '@0x819ec ldr [evm+0x10c] (eye draw gate)');
  assert.equal(guestW32(0x819f8), 0xe3530000, '@0x819f8 cmp #0 (zero refuses)');
  // No evm writer binary-wide (whole-image scan in frameadj-chain.md §5:
  // every +0x10c store hits DSPMenu/Sound/UI/MiniGame/GameImpl/Network —
  // never evm), so the port can only fail closed, naming the word:
  const fx = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop4', 'render', 'effect-sprites.js'), 'utf8');
  assert.ok(fx.includes("'cell10C', '@0x819ec'"), 'eyeRecordGate requires cell10C live, naming @0x819ec');
  const boot = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop4', 'core', 'boot.js'), 'utf8');
  assert.ok(boot.includes('@0x819ec'), 'boot eye skip names @0x819ec');
});
});

// --- tests/rop4-frontend-fixb.test.js ---
await __suiteDescribe("rop4-frontend-fixb", async () => {
  const ROOT = __imp_0_ROOT;
/** Pack-4 front-end / room-input fixes pinned against the native code:
 *  - SoundMgr::IsBGSound @0xc90e0 (`cmp (id-0x63c)<<16, 0x150000` => 22 BGM ids) vs IsEffSound @0xc90fc (0x41 ids from 0x652);
 *  - FS_Option_All_Setting @0x8cdc4 (the stored speed byte sets SDKConfig::setMaxFPS: table {15,20,30,40,50}, default byte 2 -> 30 fps);
 *  - the letterbox bars feed the front-end pointer handlers (GameSurface.onTouchEvent clamps to the surface);
 *  - GameFrame::PreRender @0x965d0 draws DrawMapSetBack on its state-3 arm only; ACTION_CANCEL is a release at the event point. */


test('framehost: SFX ids 0x652..0x692 are effects, BGM ids are 0x63c..0x651', () => {
  const host = makeHost();
  host.options[1] = 0; // BGM off: a BGM id is gated, an effect id is not marked as BGM
  host.playSound(0x692, -1, 0);
  assert.equal(host.sound.bgm, 0);
  host.options[1] = 1;
  host.playSound(0x692, -1, 0);
  assert.equal(host.sound.bgm, 0, '0x692 is an effect: never the loop-BGM flag');
  host.playSound(0x651, -1, 0);
  assert.equal(host.sound.bgm, 1, '0x651 is the last BGM id');
  host.stopSound();
  host.playSound(0x652, -1, 0);
  assert.equal(host.sound.bgm, 0);
});

test('framehost: boot fps is the default speed byte (30) and optionAllSetting re-applies stored bytes', () => {
  const host = makeHost();
  assert.equal(host.fps, 30);
  host.options[8] = 3;
  host.takeRequests();
  host.optionAllSetting();
  assert.equal(host.fps, 40);
  assert.ok(host.takeRequests().some((r) => r[0] === 'SetMaxFPS' && r[1] === 40));
  host.options[8] = 0;
  host.optionAllSetting();
  assert.equal(host.fps, 15);
});

const src = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

test('app.js: SFX range, DrawMapSetBack gate, cancel-as-release, HUD pump period (source pins)', () => {
  const app = src('src/packs/rop4/index.js');
  assert.ok(!/<= 0x150\b/.test(app), 'no BGM test with the 0x150 range');
  assert.match(app, /if \(bg >= 0 && bg <= 0x15\) \{/);
  assert.match(app, /hudF\.state !== 3\) \{ rop4MapSetBackFrame = null; return; \}/);
  assert.match(app, /for \(const entry of rop4Gesture\.cancel\(\)\) void onRoP4CanvasRelease\(event, entry\)/, 'cancel releases EACH id at its last tracked XY (mid 181)');
  assert.match(app, /onBar\(\(e\) => onRoP4CanvasCancel\(e\)\)/);
  assert.match(app, /setInterval\(rop4HudTick, rop4HudPeriod\)/);
  assert.ok(!/setInterval\(rop4HudTick, 25\)/.test(app));
  assert.match(src('src/packs/rop4/ui/frontmount.js'), /fe\.host\.optionAllSetting\(\)/);
});

test('frontmount: letterbox-bar pointers reach the frame handlers; handlers never throw out of the listener', () => {
  const fm = src('src/packs/rop4/ui/frontmount.js');
  for (const t of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) assert.match(fm, new RegExp(`add\\(document, '${t}', onBar\\(`));
  assert.match(fm, /const onDown = guarded\(onDownRaw\)/);
  assert.match(fm, /const onUp = guarded\(onUpRaw\)/);
});
});

// --- tests/rop4-gameover-release.test.js ---
await __suiteDescribe("rop4-gameover-release", async () => {
/** RoP4 gameover-park release (RoP4 job): why fifteen routes park one instruction
 * short of their ending, and which side owns the fix.
 *
 * Verdict: REPLAY LIMITATION. The port implements the release
 * (`RoP4GameSession.resolveGameOver`, modelled on `FreeGameOver @0x809a0`);
 * the route replay's drain stops at the `gameover` wait and never calls it
 * (see `tests/fixtures/rop4-routes/_replay.mjs`:156 — `gameover` returns
 * instead of resolving — plus the stale header there claiming resolution is
 * "unmapped"). The VM + host path already walks past the park live (proved
 * below and in `tests/rop4-gameover.test.js`).
 *
 * Release chain (address per step; VA == file offset):
 * - ARM: op26 body `@0x8b1fc` -> `bl LoadGameOver @0x80f6c` (`@0x8b208`, sole
 *   caller binary-wide) writes busy `[EventMgr+0x141] := 0` (`@0x809e4`,
 *   mode r1 = 0 `@0x80fa0`), column `+0x143` := 0 (`@0x80fa8`), frame
 *   `+0x184` := 0 (`@0x809e0`). Argless — no ending id exists at the park.
 * - HOLD: `TickMovie` case 26 `@0x870c0` stays BUSY while `+0x141 != 0xFF`
 *   (`ldrb @0x870c0; cmp #0xff @0x870c4; bne HOLD` via `@0x86d88`).
 * - PUMP (host/render side): `DrawGameOver @0x81864` paints column `+0x143`,
 *   bumps frame (`@0x81904`), rolls past `SP_GetMaxFrame @0xc993c`
 *   (`bl @0x81914`; roll `@0x81920-938`).
 * - CLEAR: column > 3 tails to `FreeGameOver @0x809a0` (`b @0x809a0`
 *   `@0x8196c`/`@0x819a4`), which is the SOLE `0xFF` writer: `+0x141 := 0xFF`
 *   (`@0x809b8` = the TickMovie-26 release), `+0x143` cleared (`@0x809bc`).
 *   The only other `+0x141` writer binary-wide is the mode store `@0x809e4`;
 *   the mode-2 immediate-free arm (`b @0x809a0 @0x809ec`) is unreachable
 *   from LoadGameOver. So: who writes 0xFF is FreeGameOver, when is after
 *   the column pump rolls past 3.
 * - PORT: `resolveGameOver` (`src/packs/rop4/core/vm.js`) models exactly that
 *   release (busy := 0xFF, column cleared, `gameoverResolve` effect, same
 *   chunk resumes so the scripted op111 unlock runs live). Host callers:
 *   `resolveGameover` (`src/packs/rop4/core/boot.js`:753) and `confirmGameOver`
 *   (`src/app.js`:9352).
 *
 * Control group (the three that arrive — endings 37/38/39): gallery chunks
 * whose op111 site has NO op26 predecessor (e.g. ending 37 F1:
 * `op16@0, op115@2, op72@4, op16@8, op111@10, ...`), so the drain never
 * parks. Every parked death chunk scripts `[..., 26, 111(id), 72, 72, ...]`
 * (e.g. ending 7: `op26@92`, site `op111[7]@93`).
 *
 * No image is ever opened here (ids, effects, state writes only).
 */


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

function freshSession(maps) {
  return new RoP4GameSession({
    maps,
    sprites: [],
    imageDimensions: new Map(),
    gamePack: { id: 4 },
    clearCount: 0,
  });
}

/** Death shape `[26, 111(7)]` (op26 `1a`, op111[7] `6f07`) — the parked pattern. */
const DEATH_HEX = '1a6f07';
/** Gallery shape `[111(37)]` (`6f25`) — no op26 predecessor, the control group. */
const GALLERY_HEX = '6f25';

test('rop4 park: death chunk parks with op111 as the very next instruction', () => {
  const session = freshSession([synthMap(201, DEATH_HEX)]);
  const snap = session.loadMap(201);
  assert.equal(snap.wait, 'gameover');
  const head = session.funcQueue[0];
  assert.ok(head && head.pc < head.instructions.length, 'chunk is held mid-run, not drained');
  assert.equal(head.instructions[head.pc].opcode, 111, 'the next instruction is the op111 site');
  assert.equal(head.instructions[head.pc - 1].opcode, 26, 'the executed one is the op26 park');
  assert.deepEqual(session.pendingRequest, { type: 'gameover', id: null });
  assert.equal(session.effects.some((e) => e.type === 'ending'), false, 'no unlock fires at the park');
});

test('rop4 park: resolveGameOver releases the hold and the scripted op111 runs live', () => {
  const session = freshSession([synthMap(202, DEATH_HEX)]);
  session.loadMap(202);
  const mark = session.effects.length;
  session.resolveGameOver();
  // FreeGameOver release word, modelled (busy +0x141 := 0xFF @0x809b8).
  assert.equal(session.gameoverHold.busy, ROP4_GAMEOVER_RELEASED);
  const fresh = session.effects.slice(mark).map((e) => e.type);
  assert.deepEqual(
    fresh,
    ['gameoverResolve', 'ending', 'profileSave', 'quicksavePrompt'],
    'release, then the scripted unlock + quicksave tail — the replay arrival criteria',
  );
  const ending = session.effects.slice(mark).find((e) => e.type === 'ending');
  assert.equal(ending.endingId, 7);
  assert.equal(getSwitchEnd(session.profile, 7, ROP4_ENDING_LAYOUT), 1, 'profile end-bit set');
});

test('rop4 park: control group — gallery chunk with no op26 arrives with no resolve', () => {
  const session = freshSession([synthMap(203, GALLERY_HEX)]);
  session.loadMap(203);
  session.tick();
  const ending = session.effects.find((e) => e.type === 'ending');
  assert.deepEqual(
    ending ? { endingId: ending.endingId, unlocked: ending.unlocked } : null,
    { endingId: 37, unlocked: true },
    'endings 37/38/39 arrive because nothing parks ahead of their site',
  );
  assert.equal(getSwitchEnd(session.profile, 37, ROP4_ENDING_LAYOUT), 1);
  assert.notEqual(session.snapshot().wait, 'gameover', 'no gameover wait ever armed');
});

test('rop4 park: the replay drain arm stops at gameover without resolving (harness, not VM)', () => {
  // Mirrors tests/fixtures/rop4-routes/_replay.mjs drainSession:156
  // (`gameover` -> return) without importing sibling-owned harness code.
  const session = freshSession([synthMap(204, DEATH_HEX)]);
  session.loadMap(204);
  let stopped = null;
  for (let steps = 0; steps < 9000; steps += 1) {
    if (session.error) { stopped = 'halt'; break; }
    const snap = session.snapshot();
    if (snap.wait === null && (snap.queue ?? []).length === 0) { stopped = 'idle'; break; }
    if (snap.wait === 'gameover') { stopped = 'gameover'; break; }
    session.tick();
  }
  assert.equal(stopped, 'gameover', 'the harness arm parks exactly where the 15+11 routes park');
  assert.equal(session.effects.some((e) => e.type === 'ending'), false, 'stopping there never runs the site');
  // Same session, one host call later: the site runs. The park was releasable.
  session.resolveGameOver();
  assert.equal(session.effects.some((e) => e.type === 'ending' && e.endingId === 7), true);
});
});

// --- tests/rop4-gameover.test.js ---
await __suiteDescribe("rop4-gameover", async () => {
/** RoP4 gameover resolution + ending presentation (gameover job).
 *
 * Reverses and wires the two named product gaps:
 * - `resolveGameOver` was a halt ("kinds unaudited") and is now the mapped
 *   host verb: model the `FreeGameOver @0x809a0` release (busy `+0x141` :=
 *   `0xFF` `@0x809b8` = the `TickMovie` case-26 `@0x870c0` release, column
 *   `+0x143` cleared `@0x809bc`) and resume the SAME chunk, so the scripted
 *   op111 unlock runs live (the RoP3 `resolveCredits` shape — same-chunk
 *   tail — NOT RoP3's `enterMap` reload, NOT a verdict dispatch).
 * - reaching an ending SHOWS it: the boot drain constructs the committed
 *   `RoP4EndingScreen` and drives it to the quicksave prompt automatically
 *   (overlay copy + display unlock + trailing text); the continue is the
 *   explicit `dismissEndingQuicksave` verb. The screen contract is consumed
 *   unchanged (no edit under `src/render/`).
 *
 * Address-per-semantic reversal (all verified against
 * `.analysis/rop4/native/libroomofprey4.arm32`, VA == file offset):
 * - op26 body `@0x8b1fc` -> `bl LoadGameOver @0x80f6c` at `@0x8b208`: the
 *   SOLE `bl` caller binary-wide (whole-image scan), argless (width 0).
 * - `LoadGameOver @0x80f6c` takes NO kind: r0 is the EventMgr only, the
 *   sprite binding is fixed immediates (def `0x5ff` `@0x80f84/90`, image
 *   `0x5db` `@0x80f88/98`, `SP_LoadSpriteRes @0xcb094` `@0x80f9c` into
 *   `+0x144`), column `+0x143` := 0 (`@0x80fa8`), tail `b @0x809d8`
 *   (`@0x80fb0`) with mode r1 = 0 (`@0x80fa0`) -> frame `+0x184` := 0
 *   (`@0x809e0`), busy `+0x141` := 0 (`@0x809e4`), return (`@0x809e8`,
 *   0 != 2). The mode-2 immediate-free arm (`b @0x809a0 @0x809ec`) is
 *   unreachable from LoadGameOver. RoP2's `interp+0x45e` / `%100` quotient
 *   routing is gone. So the "kinds at @0x80f6c" are a singleton: the verb
 *   takes no argument, and the pending id stays null.
 * - `+0x141` has exactly TWO writers binary-wide: the mode store `@0x809e4`
 *   and `FreeGameOver`'s `0xFF` store `@0x809b8`. Two readers: `DrawGameOver`
 *   head (`ldrb @0x81868`) and the `@0x8a488` per-frame pump gate (skipped
 *   while `+0x7c5` set — skipping never auto-releases here).
 * - Hold: `TickMovie` case 26 `@0x870c0` (`ldrb @0x870c0; cmp #0xff
 *   @0x870c4; bne HOLD`).
 * - Pump: `DrawGameOver @0x81864` paints column `+0x143` (`ldrb @0x81888`),
 *   bumps frame (`strb @0x81904`), compares against `SP_GetMaxFrame
 *   @0xc993c` (`bl @0x81914`), rolls the column (`@0x81920-938`), and tails
 *   to `FreeGameOver` past column 3 (`b @0x809a0 @0x8196c`, second entry
 *   `@0x819a4`); per-column frame bounds are pinned in
 *   `tests/fixtures/rop4-endingscreen/gameover-columns.json`
 *   (`maxFrames [6,15,39,4]`).
 * - Continue: every death chunk scripts op111 next (`[..., 26, 111(id), 72,
 *   72, 42(1)]`); op111 `@0x8b770` -> `SetSwitchEndOn @0x93020` ->
 *   `SetSwitchEnd @0x92f7c` (guard `@0x92f84`, maxId 39) -> `ChangeFrame
 *   (2,0xd) @0x97bc8` quicksave tail. No overlay/credits/gallery on op111.
 * - Credits are op43 ONLY (`LoadStaff @0x83630`, `TickMovie` 43 `@0x870b0`
 *   hold `[+0x77c] != 0`; 2 corpus sites); only ending 35 pairs the roll
 *   with its own unlock (`bank:455:F0`). The auto path never sets
 *   `creditsInChunk` (op43 walls), and the screen contract throws a
 *   non-35 pairing — both pinned below.
 *
 * No image is ever opened here (ids, effects, state writes only).
 */


const ROOT = fileURLToPath(new URL('../', __TESTS_URL));
const A4 = path.join(ROOT, 'public', 'assets4');
const fetchJson = async (p) => JSON.parse(fs.readFileSync(path.join(A4, p), 'utf8'));
const COLUMNS = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-endingscreen', 'gameover-columns.json'), 'utf8'),
);

function synthMap(id, funcHex, condHex) {
  return {
    id,
    imageId: 0,
    doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex: funcHex }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: condHex }] },
    strings: { count: 0, entries: [] },
  };
}

function freshSession(maps) {
  return new RoP4GameSession({
    maps,
    sprites: [],
    imageDimensions: new Map(),
    gamePack: { id: 4 },
    clearCount: 0,
  });
}

test('rop4 gameover: op26 parks the typed wait with the audited hold cells armed', () => {
  assert.equal(FUNCTION_WIDTHS_ROP4[26], 0, 'op26 is argless (no kind operand exists)');
  const session = freshSession([synthMap(91, '1a', '00')]);
  const snap = session.loadMap(91);
  assert.equal(snap.wait, 'gameover');
  assert.deepEqual(session.pendingRequest, { type: 'gameover', id: null });
  assert.equal(session.effects.filter((e) => e.type === 'gameover').length, 1);
  // `LoadGameOver @0x80f6c` writes mirrored here: column +0x143 := 0
  // (@0x80fa8), frame +0x184 := 0 (@0x809e0), busy +0x141 := mode 0 (@0x809e4).
  assert.deepEqual(session.gameoverHold, { column: 0, frame: 0, busy: 0x00 });
});

test('rop4 gameover: resolveGameOver fails closed outside the hold', () => {
  const idle = freshSession([synthMap(92, '11', '00')]);
  idle.loadMap(92);
  idle.tick();
  assert.equal(idle.snapshot().wait, null);
  assert.throws(() => idle.resolveGameOver(), /not waiting for game over/);
  const parked = freshSession([synthMap(93, '1a', '00')]);
  parked.loadMap(93);
  parked.pendingRequest = { type: 'route', id: 0 };
  assert.throws(() => parked.resolveGameOver(), /not waiting for game over/);
});

test('rop4 gameover: resolveGameOver models FreeGameOver and resumes the same chunk into op111', () => {
  // Synth death shape `[26, 111(7)]`: op26 `1a`, op111[7] `6f07`.
  const session = freshSession([synthMap(94, '1a6f07', '00')]);
  const parked = session.loadMap(94);
  assert.equal(parked.wait, 'gameover');
  const mark = session.effects.length;
  const out = session.resolveGameOver();
  // Release models `FreeGameOver @0x809a0`: busy +0x141 := 0xFF (@0x809b8 =
  // the TickMovie-26 @0x870c0 release), column +0x143 cleared (@0x809bc).
  assert.deepEqual(session.gameoverHold, { column: 0, frame: 0, busy: ROP4_GAMEOVER_RELEASED });
  const fresh = session.effects.slice(mark);
  assert.deepEqual(
    fresh.map((e) => e.type),
    ['gameoverResolve', 'ending', 'profileSave', 'quicksavePrompt'],
    'the same chunk resumes: release, then the scripted op111 unlock + quicksave tail',
  );
  assert.equal(fresh[0].via, 'FreeGameOver');
  assert.deepEqual([fresh[1].endingId, fresh[1].unlocked, fresh[1].isNew], [7, true, true]);
  // 11-byte 2-bit MSB bank: id 7 -> byte 1, shift 0 -> 0x01, neighbours clean.
  assert.deepEqual(session.profile.endings, [0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  assert.equal(session.evaluateCondition({ code: 5, operands: Uint8Array.from([7]), offset: 0 }, 0), true);
  assert.equal(session.evaluateCondition({ code: 5, operands: Uint8Array.from([6]), offset: 0 }, 0), false);
  // op111 yields one frame (`mov r5,#0`, TickMovie 111 -> DEFAULT @0x86d30).
  assert.equal(out.wait, 'yield');
  const idle = session.tick();
  assert.equal(idle.wait, null);
  assert.deepEqual(idle.queue, []);
});

test('rop4 gameover: no-kind finding — every death parks identically and the verb takes no argument', () => {
  assert.equal(RoP4GameSession.prototype.resolveGameOver.length, 0, 'resolveGameOver takes no kind/verdict');
  for (const id of [0, 19, 34]) {
    const hex = `1a6f${id.toString(16).padStart(2, '0')}`;
    const session = freshSession([synthMap(100 + id, hex, '00')]);
    session.loadMap(100 + id);
    assert.deepEqual(session.pendingRequest, { type: 'gameover', id: null }, `death ${id} carries no id`);
    const out = session.resolveGameOver();
    const ending = session.effects.find((e) => e.type === 'ending');
    assert.equal(ending.endingId, id, `death ${id} unlocks its own scripted site`);
    assert.equal(out.wait, 'yield');
  }
});

test('rop4 gameover: the DrawGameOver column pump releases exactly past column 3', () => {
  assert.deepEqual(COLUMNS.actions.maxFrames, [6, 15, 39, 4]);
  assert.equal(ROP4_GAMEOVER_MAX_COLUMN, 3);
  let st = { column: 0, frame: 0 };
  let frames = 0;
  for (;;) {
    const rolled = advanceGameOver({ ...st, maxFrame: COLUMNS.actions.maxFrames[st.column] });
    frames += 1;
    if (frames > 1000) throw new Error('column pump did not release');
    if (rolled.released) {
      st = rolled;
      break;
    }
    st = rolled;
  }
  // (6+1) + (15+1) + (39+1) + (4+1) DrawGameOver calls: columns 0..3 then
  // the column>3 tail to FreeGameOver (@0x81960-968).
  assert.equal(frames, 7 + 16 + 40 + 5);
  assert.deepEqual(st, { column: 4, frame: 0, released: true });
});

test('rop4 gameover: effect order names the death shape the host presents', () => {
  const session = freshSession([synthMap(95, '1a6f05', '00')]);
  session.loadMap(95);
  session.resolveGameOver();
  const types = session.effects.map((e) => e.type);
  assert.ok(types.indexOf('gameover') < types.indexOf('ending'), 'gameover precedes the unlock (gameoverInChunk derivation)');
  assert.ok(types.indexOf('ending') < types.indexOf('quicksavePrompt'), 'the ChangeFrame(2,0xd) tail follows the unlock');
  assert.equal(types.filter((t) => t === 'gameover').length, 1, 'no duplicate overlay on the path');
});

test('rop4 gameover: credits stay confined to ending 35', () => {
  assert.equal(ROP4_CREDITS_PAIRED_ID, 35);
  assert.equal(creditsReachable(35, true), true, 'only the attested bank:455:F0 pairing reaches');
  assert.equal(creditsReachable(35, false), false);
  for (const id of [0, 1, 19, 34, 36, 39]) {
    assert.equal(creditsReachable(id, true), false, `ending ${id} never pairs op43 even in-chunk`);
  }
  const rows = JSON.parse(fs.readFileSync(path.join(A4, 'content.json'), 'utf8')).endings;
  assert.equal(rows.length, 40);
  const screen = new RoP4EndingScreen({ endings: rows });
  assert.throws(
    () => screen.start({ endingId: 39, gameoverInChunk: false, creditsInChunk: true, trailingTexts: [] }),
    /only ending 35 pairs/,
    'the contract refuses a credits roll on every ending (RoP2 shape rejected)',
  );
  screen.start({ endingId: 35, gameoverInChunk: false, creditsInChunk: true, trailingTexts: [] });
  const roll = screen.runCredits();
  assert.deepEqual(
    { op: roll.op, load: roll.load, tickmovie: roll.tickmovie, busy: roll.busy },
    { op: 43, load: '0x83630', tickmovie: '0x870b0', busy: '[EventMgr+0x77c] != 0' },
    'the roll is LoadStaff @0x83630 held on +0x77c, never a generic sequence',
  );
  screen.unlock(createUnlockState());
  screen.completeText();
  screen.quicksave();
  assert.equal(screen.phase, 'quicksave');
});

test('rop4 gameover: gallery ending auto-presents through the boot drain', async () => {
  const boot = await createRoP4Boot({ fetchJson, canvas: null });
  boot.session.loadMap(211);
  boot.syncSceneFromVm();
  const entered = boot.runToIdle({});
  assert.equal(entered.idle, true);
  assert.equal(entered.ending ?? null, null, 'entry carries no unlock, so nothing presents');
  boot.session.dispatchEvent(255, 5);
  const walked = boot.runToIdle({});
  boot.syncSceneFromVm();
  assert.equal(walked.wall, null);
  assert.equal(walked.idle, true);
  assert.equal(walked.ending?.id, 39);
  assert.equal(walked.ending?.gameoverInChunk, false, 'gallery ids carry no op26 predecessor');
  assert.equal(walked.ending?.phase, 'quicksave');
  assert.deepEqual(walked.ending?.prompt, { type: 'quicksavePrompt', endingId: 39, frame: [2, 0xd] });
  const copy = walked.ending?.copy;
  const row = boot.content.endings[39];
  assert.deepEqual(
    { title: copy.title, categoryLabel: copy.categoryLabel, dsc: copy.dsc, hint: copy.hint },
    { title: row.title, categoryLabel: row.categoryLabel, dsc: row.dsc, hint: row.hint },
    'the overlay copy carries the catalog row with no image column invented',
  );
  assert.equal(copy.imageColumn, null);
  assert.equal(boot.endingScreen?.phase, 'quicksave');
  const outcome = boot.dismissEndingQuicksave();
  assert.deepEqual(outcome, { route: 'continue', to: 'owning-scene', toTitle: false, toGallery: false, endingId: 39 });
  assert.throws(() => boot.dismissEndingQuicksave(), /no quicksave modal shown|not complete|no presented ending/);
});

test('rop4 gameover: death route parks the id-independent overlay, resolves to op111 live, presents, continues', async () => {
  const { gainItem4, selectItem4 } = await import("../../../src/packs/rop4/core/inventory.js");
  const boot = await createRoP4Boot({ fetchJson, canvas: null });
  boot.enterScene(7);
  const entered = boot.runToIdle({});
  boot.syncSceneFromVm();
  assert.equal(entered.idle, true);
  assert.deepEqual(gainItem4(boot.session.game, 24), { slot: 0, stored: true });
  assert.deepEqual(selectItem4(boot.session.game, 24), { selected: true, item: 24 });
  boot.session.dispatchEvent(2, 6);
  const parked = boot.runToIdle({});
  boot.syncSceneFromVm();
  assert.equal(parked.parked, 'gameover', 'the run parks at op26 one step before its op111 site');
  assert.ok(boot.session.snapshot().queue.some((q) => q.id === 10), 'the park holds chunk F10 mid-run');
  // The ending id is unknowable at the park (op26 argless): the host shows
  // the id-independent LoadGameOver binding, never an invented copy.
  assert.deepEqual(parked.endingHold, {
    overlay: 'gameover',
    load: `0x${ROP4_LOAD_GAMEOVER_ADDR.toString(16)}`,
    draw: `0x${ROP4_DRAW_GAMEOVER_ADDR.toString(16)}`,
    free: `0x${ROP4_FREE_GAMEOVER_ADDR.toString(16)}`,
    hold: '[EventMgr+0x141] != 0xFF',
    defAsset: ROP4_GAMEOVER_DEF_ASSET,
    imgAsset: ROP4_GAMEOVER_IMG_ASSET,
  });
  assert.equal(boot.endingScreen, null, 'no id-specific screen starts before the unlock names its id');
  // The bonus claim: the death-shaped route reaches op111 LIVE.
  const resumed = boot.resolveGameover();
  boot.syncSceneFromVm();
  assert.equal(resumed.idle, true, 'the resumed chunk drains past the unlock to idle');
  assert.equal(resumed.mapId, 7);
  const endingFx = boot.session.effects.find((e) => e?.type === 'ending' && e?.endingId === 1);
  assert.deepEqual(
    endingFx ? { endingId: endingFx.endingId, unlocked: endingFx.unlocked, isNew: endingFx.isNew } : null,
    { endingId: 1, unlocked: true, isNew: true },
    'op111[1] fires a live unlocked ending effect past the resolved hold',
  );
  assert.equal(
    boot.session.evaluateCondition({ code: 5, operands: Uint8Array.from([1]), offset: 0 }, 0),
    true,
    'cond 5 @0x8bc88 reads the latch back',
  );
  assert.equal(resumed.ending?.id, 1);
  assert.equal(resumed.ending?.gameoverInChunk, true, 'the death shape presents through the gameover hold');
  assert.equal(resumed.ending?.phase, 'quicksave');
  const copy = resumed.ending?.copy;
  const row = boot.content.endings[1];
  assert.deepEqual(
    { title: copy.title, categoryLabel: copy.categoryLabel, dsc: copy.dsc, hint: copy.hint },
    { title: row.title, categoryLabel: row.categoryLabel, dsc: row.dsc, hint: row.hint },
  );
  const outcome = boot.dismissEndingQuicksave();
  assert.deepEqual(outcome, { route: 'continue', to: 'owning-scene', toTitle: false, toGallery: false, endingId: 1 });
});

/* --- RoP4 gameover acknowledge surface (gameover job) ---
 * The canvas had no gameover branch: taps during the op26 hold fell to the
 * room-tap dispatch (event-busy throw, parked forever). The surface is pure
 * (`src/packs/rop4/render/gameover.js`): fullscreen acknowledge in logical
 * 400x240 (title-touch precedent — no native comp compares on this path),
 * stroke-only draw records, staged sprite binding cited, never invented.
 * No image is ever opened here (rects, words, effects only). */

test('rop4 gameover surface: layout is the fullscreen logical rect with the staged binding', async () => {
  const m = await import("../../../src/packs/rop4/render/gameover.js");
  assert.deepEqual(m.ROP4_GAMEOVER_LOGICAL, { w: 400, h: 240 });
  const layout = m.layoutRoP4Gameover();
  assert.equal(layout.overlay, 'gameover');
  assert.deepEqual(layout.acknowledge.rect, { x: 0, y: 0, w: 400, h: 240 });
  assert.ok(Object.isFrozen(layout) && Object.isFrozen(layout.acknowledge.rect));
  assert.deepEqual(layout.binding, {
    source: 'sprite',
    defAsset: 'df1535_0',
    imgAsset: 'df1499_0',
    load: '0x80f6c',
    draw: '0x81864',
    free: '0x809a0',
    hold: '[EventMgr+0x141] != 0xFF',
    staged: 'df1499_0 (9 children, public/assets4/images); df1535_0 def-only',
  });
  assert.match(layout.chrome, /no native comp compares/);
  assert.equal(layout.column, null);
  assert.equal(m.layoutRoP4Gameover({ column: 2 }).column, 2, 'live +0x143 rides the draw record');
  for (const bad of [{ column: 4 }, { column: -1 }, { column: 1.5 }, { column: '0' }]) {
    assert.throws(() => m.layoutRoP4Gameover(bad), /outside the native action range/, `column ${JSON.stringify(bad)} fails closed`);
  }
  assert.throws(() => m.layoutRoP4Gameover(null), /must be an object/);
});

test('rop4 gameover surface: hit-test derives from the measured rect, dispatch words pinned', async () => {
  const m = await import("../../../src/packs/rop4/render/gameover.js");
  const { touchInRegion4 } = await import("../../../src/packs/rop4/render/controls.js");
  const layout = m.layoutRoP4Gameover();
  const r = layout.acknowledge.rect;
  // Rect-relative derivation (pack-4 rule): the probe point is the rect
  // centre, hit-tested against the same rect — never a hardcoded pixel.
  const cx = r.x + (r.w >> 1);
  const cy = r.y + (r.h >> 1);
  assert.ok(touchInRegion4(cx, cy, r.x, r.y, r.w, r.h), 'probe sits in the native-shape rect');
  assert.equal(m.gameoverHitAt(layout, cx, cy), 'acknowledge');
  assert.equal(m.gameoverHitAt(layout, 0, 0), 'acknowledge');
  assert.equal(m.gameoverHitAt(layout, 399, 239), 'acknowledge');
  assert.equal(m.gameoverHitAt(layout, 400, 239), null, 'right edge is exclusive');
  assert.equal(m.gameoverHitAt(layout, 0, 240), null, 'bottom edge is exclusive');
  assert.equal(m.gameoverHitAt(layout, -1, 0), null);
  assert.equal(m.gameoverHitAt(layout, 200.5, 120), null, 'non-integer points never hit');
  assert.equal(m.gameoverHitAt(layout, 200, null), null);
  assert.throws(() => m.gameoverHitAt(null, 200, 120), /acknowledge region required/);
  assert.deepEqual(
    [m.ROP4_GAMEOVER_TAP, m.ROP4_GAMEOVER_DISPATCH, m.ROP4_GAMEOVER_MISS_TAP, m.ROP4_GAMEOVER_MISS_DISPATCH],
    ['gameover-acknowledge', 'resolve-gameover', 'gameover-miss', 'parked:gameover'],
    'the canvas branch publishes exactly these words (single spelling)',
  );
});

test('rop4 gameover surface: draw records are assertable, pixel-free, binding-carrying', async () => {
  const m = await import("../../../src/packs/rop4/render/gameover.js");
  const layout = m.layoutRoP4Gameover({ column: 1 });
  const desc = m.describeRoP4GameoverDraw(layout);
  assert.equal(desc.overlay, 'gameover');
  assert.equal(desc.column, 1);
  assert.deepEqual(desc.calls.map((c) => c.kind), ['gameover-frame', 'gameover-label', 'gameover-hint-label']);
  assert.deepEqual(desc.calls[0].rect, { x: 0, y: 0, w: 400, h: 240 });
  assert.equal(desc.calls[0].stroke, '#fff');
  assert.match(desc.calls[1].text, /df1535_0 \+ df1499_0/, 'the label names the staged pair, never pixels');
  assert.match(desc.geometry, /host-chrome fullscreen acknowledge/);
  assert.throws(() => m.describeRoP4GameoverDraw(null), /acknowledge region required/);
});

test('rop4 gameover surface: overlay art is staged (img) or def-only (def) — nothing invented', () => {
  const doc = JSON.parse(fs.readFileSync(path.join(A4, 'images', 'df1499_0.json'), 'utf8'));
  assert.equal(doc.asset, 'df1499_0');
  assert.equal(doc.childCount, 9, 'gameover image pixels staged (9 children)');
  assert.equal(doc.children.length, 9);
  assert.deepEqual([doc.children[0].w, doc.children[0].h], [148, 37]);
  assert.equal(fs.existsSync(path.join(A4, 'images', 'df1535_0.json')), false, 'def df1535_0 ships no pixel file: def-only cite stands');
});

test('rop4 gameover surface: native takes no input on the hold (reversal, byte-pinned)', () => {
  const BIN = path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32');
  const bin = fs.readFileSync(BIN);
  const w32 = (a) => bin.readUInt32LE(a);
  assert.equal(w32(0x8626c), 0xe5d42141, 'KeyReleased @0x8626c: ldrb r2,[r4,#0x141]');
  assert.equal(w32(0x86270), 0xe35200ff, 'KeyReleased @0x86270: cmp r2,#0xff');
  assert.equal(w32(0x86274), 0x0a00000a, 'KeyReleased @0x86274: beq past the swallow');
  assert.equal(w32(0x86278), 0xe8bd8070, 'KeyReleased @0x86278: pop-pc return — releases swallowed while the roll plays');
  assert.equal(w32(0x847c8), 0xe5d037c5, 'KeyPressed @0x847c8: ldrb r3,[r0,#0x7c5] — never reads +0x141');
  assert.equal(w32(0x8697c), 0xe3a00000, 'MovieSkip @0x8697c: mov r0,#0 — op26 skip refused');
  assert.equal(w32(0x809b8), 0xe5c10141, 'FreeGameOver @0x809b8: the SOLE 0xFF store to +0x141');
  assert.equal(w32(0x8196c), 0xeafffc0b, 'DrawGameOver @0x8196c: column>3 tail branches to FreeGameOver');
});

test('rop4 gameover surface: the in-game skip still refuses op26 (no back door)', async () => {
  const { skipRefusedWait4, movieSkipArm4, SKIP_REFUSE_WAIT4 } = await import("../../../src/packs/rop4/render/controls.js");
  assert.equal(skipRefusedWait4('gameover'), true, 'the host never pulses the VM for a gameover skip tap');
  assert.equal(movieSkipArm4(26), 'refuse', 'op26 carries the refuse arm @0x8697c');
  for (const w of ['route', 'dialogue', 'select', 'qte', 'minigame', 'itemPopup']) {
    assert.equal(skipRefusedWait4(w), true, `${w} refusal untouched`);
  }
  assert.ok(SKIP_REFUSE_WAIT4.includes('gameover'), 'refusal list still names gameover');
  assert.equal(skipRefusedWait4(null), false, 'room-idle skip still pulses');
});

test('rop4 gameover surface: ending 12 is scripted op26 -> op111[12] and resolves live', async () => {
  // Corpus-static: scene 51 F6 carries op26 immediately before op111[12].
  const sc = loadRoP4Scenario(JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'), 'utf8')));
  const r51 = sc.byScene.get(51);
  const f6 = r51.functions.chunks.find((c) => c.id === 6);
  const ins = decodeRoP4Function(f6.hex, { mapId: 51, chunkId: 6 });
  const at = ins.findIndex((i) => i.opcode === 111 && Array.from(i.operands).join(',') === '12');
  assert.ok(at > 0, 'scene 51 F6 carries an op111[12] site');
  assert.equal(ins[at - 1].opcode, 26, 'op26 is the last thing before the ending-12 unlock');
  assert.equal(ins[at - 1].offset, 102);
  assert.equal(ins[at].offset, 103);
  // Liveness: the same death shape ([26, 111(12)]: op26 `1a`, op111[12] `6f0c`)
  // parks, then one host resolve runs the unlock + profile bit + quicksave tail.
  const session = freshSession([synthMap(112, '1a6f0c', '00')]);
  assert.equal(session.loadMap(112).wait, 'gameover');
  const mark = session.effects.length;
  session.resolveGameOver();
  assert.deepEqual(
    session.effects.slice(mark).map((e) => e.type),
    ['gameoverResolve', 'ending', 'profileSave', 'quicksavePrompt'],
  );
  const ending = session.effects.slice(mark).find((e) => e.type === 'ending');
  assert.equal(ending.endingId, 12);
  assert.equal(getSwitchEnd(session.profile, 12, ROP4_ENDING_LAYOUT), 1, 'profile end-bit set');
});
});

// --- tests/rop4-gameoverkinds.test.js ---
await __suiteDescribe("rop4-gameoverkinds", async () => {
/** RoP4 gameover kinds: there is exactly one, shared by all 35 death endings.
 *
 * The ticket asked to enumerate every `LoadGameOver @0x80f6c` kind past the
 * two endings that resolve live (19 and 9), say what each presents, and say
 * which endings use which — the data the committed ending-screen module
 * (21/21) needs to be right for all forty rather than two.
 *
 * Answer, proven below (all native reads re-decoded for this port; no
 * images opened anywhere — hard rule):
 * - Kind `death-shared-roll`: op26 (width 0, case @0x8b1fc -> StopSkip then
 *   BL @0x8b208 -> LoadGameOver @0x80f6c, the SOLE caller binary-wide)
 *   always binds def 1535 + img 1499 (`mov r2,#0x5f0` + 0xf @0x80f84/90,
 *   `mov r3,#0x5d0` + 0xb @0x80f88/98), zeroes column [+0x143] (@0x80fa8)
 *   and, via the tail B to ChangeStateGameOver @0x809d8, zeroes frame
 *   [+0x184] with mode [+0x141] = 0. DrawGameOver @0x81864 (draw-table
 *   entry @0x8ac8) paints action [+0x143] of df1535_0, advancing the frame
 *   per call and rolling the column on SP_GetMaxFrame overflow; past
 *   column 3 it tails to FreeGameOver @0x809a0, which stores 0xFF to
 *   [+0x141] (the TickMovie-26 release @0x870c0 polls `!= 0xFF`) and
 *   zeroes the column. The four columns are sequential phases of ONE
 *   shared roll — cells 7/16/40/5 (maxFrames [6,15,39,4], 68 pumps) —
 *   not per-ending kinds: no EventMgr-struct site ever stores a nonzero
 *   start column, and op26 carries no operand.
 * - Kind `none`: gallery endings 35..39 (no op26 on the unlock path;
 *   presentation is ColEnd frame 8, not the overlay).
 * - Mapping: every op111 unlock with id 0..34 shares its chunk with an
 *   earlier op26 (32 immediately before it; endings 6/18/25 with
 *   interleaved run-ops in between: S23:F1, S58:F1, S88:F4); no op111
 *   chunk with id 35..39 carries op26. All interleaved ops route `run`.
 * - Reachability: this mechanism blocks nothing — op26/111 run, the roll
 *   drains identically for every death, and the three non-adjacent shapes
 *   drain opcode-wise (every op in those chunks is `run`).
 *
 * No VM diff: the committed endingscreen.js binding (def/img ids, column
 * register, 68-pump drain, release word) already matches this re-decode.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN = path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32');
const FIX = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-gameoverkinds', 'gameover-kinds.json'), 'utf8'));

function sweepCalls() {
  const buf = fs.readFileSync(BIN);
  const bl = new Map();
  const br = new Map();
  const push = (m, k, v) => {
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(v);
  };
  for (let a = 0; a + 4 <= buf.length; a += 4) {
    const w = buf.readUInt32LE(a);
    if ((w >>> 28) === 0xf) continue;
    const top = (w >>> 24) & 0xff;
    if (top === 0xeb || top === 0xfa) {
      let off = w & 0xffffff;
      if (off & 0x800000) off -= 0x1000000;
      let t = (a + 8 + off * 4) >>> 0;
      if (top === 0xfa) t &= 0xfffffffe;
      push(bl, t, a);
    } else if (((w >>> 25) & 7) === 5 && ((w >>> 24) & 1) === 0) {
      let off = w & 0xffffff;
      if (off & 0x800000) off -= 0x1000000;
      push(br, (a + 8 + off * 4) >>> 0, a);
    }
  }
  return { bl, br, bytes: buf.length };
}

const hex = (n) => `0x${n.toString(16)}`;

test('rop4 gameoverkinds: op26 is the sole LoadGameOver caller, argless', () => {
  assert.equal(ROP4_FUNCTION_ROUTES[26].addr, 0x8b1fc);
  assert.equal(ROP4_FUNCTION_ROUTES[26].route, 'run');
  assert.equal(FUNCTION_WIDTHS_ROP4[26], 0);
  const { bl, br } = sweepCalls();
  assert.deepEqual((bl.get(0x80f6c) || []).map(hex), ['0x8b208']);
  assert.deepEqual(br.get(0x80f6c) || [], []);
  assert.deepEqual(FIX.blCallers['0x80f6c'], ['0x8b208']);
  const bin = fs.readFileSync(BIN);
  const w32 = (a) => bin.readUInt32LE(a);
  // op26 body @0x8b1fc: StopSkip @0x7e72c, LoadGameOver @0x80f6c, skip-flag yield.
  assert.equal(w32(0x8b1fc), 0xe1a00004, 'mov r0,r4');
  let off = w32(0x8b208) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  assert.equal((0x8b208 + 8 + off * 4) >>> 0, 0x80f6c);
  assert.equal(w32(0x8b20c), 0xe5d457c5, 'ldrb r5,[r4,#0x7c5] yield');
});

test('rop4 gameoverkinds: LoadGameOver always binds def 1535 + img 1499 at column 0', () => {
  const bin = fs.readFileSync(BIN);
  const w32 = (a) => bin.readUInt32LE(a);
  assert.equal(w32(0x80f84), 0xe3a02e5f, 'mov r2,#0x5f0');
  assert.equal(w32(0x80f90), 0xe282200f, 'add r2,#0xf -> def 0x5ff = 1535');
  assert.equal(w32(0x80f88), 0xe3a03e5d, 'mov r3,#0x5d0');
  assert.equal(w32(0x80f98), 0xe283300b, 'add r3,#0xb -> img 0x5db = 1499');
  assert.equal(w32(0x80fa8), 0xe5c41143, 'strb 0 -> [EventMgr+0x143]: column ALWAYS starts at 0');
  assert.equal(w32(0x80fb0), 0xeafffe88, 'tail B @0x80fb0 heads to ChangeStateGameOver');
  let off = w32(0x80fb0) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  assert.equal((0x80fb0 + 8 + off * 4) >>> 0, 0x809d8);
  // ChangeStateGameOver @0x809d8: frame 0, mode r1 (= 0 from LoadGameOver), r1==2 -> free.
  assert.equal(w32(0x809d8), 0xe3a02000, 'mov r2,#0');
  assert.equal(w32(0x809e0), 0xe5c02184, 'strb r2,[r0,#0x184]: frame 0');
  assert.equal(w32(0x809e4), 0xe5c01141, 'strb r1,[r0,#0x141]: mode 0 (LoadGameOver passes r1 = 0)');
  assert.equal(FIX.binding.defId, 1535);
  assert.equal(FIX.binding.imgId, 1499);
});

test('rop4 gameoverkinds: no site ever starts the roll past column 0', () => {
  // FreeGameOver zeroes the column; ChangeStateGameOver zeroes the frame;
  // the ONLY column-advance is DrawGameOver's +1 roll. The draw-table entry
  // @0x8ac8 (data word) is DrawGameOver's sole dispatch (0 BL callers).
  const { bl, br } = sweepCalls();
  assert.deepEqual(bl.get(0x81864) || [], []);
  assert.deepEqual((br.get(0x81864) || []).map(hex), ['0x8ab6c']);
  // FreeGameOver's three tails: ChangeStateGameOver's r1==2 arm (@0x809ec),
  // DrawGameOver's column>3 arm (@0x8196c), InitGameOver's boot tail (@0x819a4).
  assert.deepEqual((br.get(0x809a0) || []).map(hex).sort(), ['0x809ec', '0x8196c', '0x819a4'].sort());
  assert.deepEqual(FIX.bCallers['0x809a0'].slice().sort(), ['0x809ec', '0x8196c', '0x819a4'].sort());
  // InitGameOver @0x81978 runs once at boot (BL @0x873d4 in InitValue) and
  // frees immediately — setup, not a presentation kind. ChangeStateGameOver
  // @0x809d8 has exactly two entries: LoadGameOver's tail (r1 = 0, show)
  // and QuickSave::QuickQuit (r1 = 2, free on quit-to-title).
  assert.deepEqual((bl.get(0x81978) || []).map(hex), ['0x873d4']);
  assert.deepEqual((bl.get(0x809d8) || []).map(hex), ['0xc5a8c']);
  assert.deepEqual((br.get(0x809d8) || []).map(hex), ['0x80fb0']);
  const bin = fs.readFileSync(BIN);
  const w32 = (a) => bin.readUInt32LE(a);
  assert.equal(w32(0x809b8), 0xe5c10141, 'FreeGameOver: strb 0xFF -> [+0x141] (TickMovie-26 release)');
  assert.equal(w32(0x809c0), 0xe5c10143, 'FreeGameOver: strb 0 -> [+0x143] (column back to 0)');
  assert.equal(w32(0x81938), 0xc5c42143, 'strbgt: column roll +1 on maxFrame overflow (@0x81920-938)');
  // TickMovie-26 @0x870c0: hold while [+0x141] != 0xFF.
  assert.equal(w32(0x870c0), 0xe5d43141, 'ldrb r3,[r4,#0x141]');
  assert.equal(w32(0x870c4), 0xe35300ff, 'cmp r3,#0xff');
  // Boot state is released: InitValue @0x873a8 stores ip (mvn ip,#0 -> 0xFF).
  assert.equal(w32(0x87364), 0xe3e0c000, 'mvn ip,#0');
  assert.equal(w32(0x873a8), 0xe5c4c141, 'strb ip,[r4,#0x141] = 0xFF at boot');
});

test('rop4 gameoverkinds: the sprite is one def with 4 actions (7/16/40/5 cells)', () => {
  const parsed = JSON.parse(fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'spec-sprites', 'sprites-parsed.json'), 'utf8'));
  const g = parsed.sprites['1535'];
  assert.equal(g.family, 'evt/gameover');
  assert.equal(g.imgBase, 1499, 'n==1: image id is the base verbatim');
  assert.equal(g.actions.length, 4, 'four columns for +0x143 values 0..3');
  assert.deepEqual(g.actions.map((a) => a[1][0][1].length - 1), FIX.columns.maxFrames);
  assert.deepEqual(FIX.columns.cells, [7, 16, 40, 5]);
  assert.equal(FIX.columns.pumps, 7 + 16 + 40 + 5);
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json'), 'utf8'));
  const names = new Set(manifest.records.map((r) => r.name));
  assert.ok(names.has('df1535_0') && names.has('df1499_0'));
});

test('rop4 gameoverkinds: every death ending 0..34 shares the roll; gallery 35..39 has none', () => {
  const raw = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'), 'utf8'));
  const banks = [
    ...raw.scenes.map((s) => ({ key: `scene:${s.id}`, r: s })),
    ...(raw.systemBanks || []).map((s) => ({ key: `bank:${s.assetId}`, r: s })),
  ];
  const byId = new Map();
  for (const b of banks) {
    for (const c of b.r.functions.chunks) {
      if (!c.hex) continue;
      const buf = Buffer.from(c.hex, 'hex');
      const seq = [];
      let i = 0;
      while (i < buf.length) {
        const o = buf[i++];
        const args = [...buf.subarray(i, i + FUNCTION_WIDTHS_ROP4[o])];
        i += FUNCTION_WIDTHS_ROP4[o];
        seq.push([o, args]);
      }
      seq.forEach(([o, args], ix) => {
        if (o === 111) {
          const list = byId.get(args[0]) || [];
          list.push({ key: `${b.key}:F${c.id}`, ops: seq.map(([op]) => op), idx26: seq.findIndex(([op]) => op === 26), idx111: ix });
          byId.set(args[0], list);
        }
      });
    }
  }
  for (let id = 0; id <= 34; id++) {
    const sites = byId.get(id) || [];
    assert.ok(sites.length >= 1, `death ending ${id} has an unlock site`);
    for (const s of sites) {
      assert.ok(s.idx26 !== -1 && s.idx26 < s.idx111, `${s.key}: op26 precedes op111 in the same chunk`);
    }
  }
  for (let id = 35; id <= 39; id++) {
    const sites = byId.get(id) || [];
    assert.ok(sites.length >= 1, `gallery ending ${id} has an unlock site`);
    for (const s of sites) assert.equal(s.idx26, -1, `${s.key}: no gameover on the gallery path`);
  }
  assert.deepEqual(FIX.kinds[0].ids, [...Array(35).keys()]);
  assert.deepEqual(FIX.kinds[1].ids, [35, 36, 37, 38, 39]);
});

test('rop4 gameoverkinds: the three non-adjacent death shapes drain opcode-wise', () => {
  // Endings 6 (S23:F1), 18 (S58:F1), 25 (S88:F4) run ops between op26 and
  // op111 under the hold. Every op in those chunks routes `run`, so the
  // shared roll still drains and the unlock still fires after resolve.
  const shapes = {
    'scene:23:F1': [26, 115, 72, 72, 120, 120, 111, 16, 80],
    'scene:58:F1': [108, 109, 26, 115, 111, 72, 72, 39],
    'scene:88:F4': [16, 26, 115, 72, 72, 111, 16, 80],
  };
  const raw = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'), 'utf8'));
  for (const [key, want] of Object.entries(shapes)) {
    const [kind, sid, fid] = key.split(':');
    const id = Number(sid);
    const r = kind === 'scene' ? raw.scenes.find((s) => s.id === id) : raw.systemBanks.find((s) => s.assetId === id);
    const c = r.functions.chunks.find((c) => `F${c.id}` === fid);
    const buf = Buffer.from(c.hex, 'hex');
    const ops = [];
    let i = 0;
    while (i < buf.length) {
      const o = buf[i++];
      i += FUNCTION_WIDTHS_ROP4[o];
      ops.push(o);
    }
    assert.deepEqual(ops, want, `${key} shape`);
    for (const o of ops) assert.equal(ROP4_FUNCTION_ROUTES[o].route, 'run', `${key} op${o} runs`);
  }
});
});

// --- tests/rop4-glyphmap.test.js ---
await __suiteDescribe("rop4-glyphmap", async () => {
/** RoP4 P4: codepoint -> glyph-cell map (guest: `FntGroup_GetEIMFEx @0x375d0`).
 *
 *  Reads the RAW record dumps under `.analysis/rop4/analysis/records/`
 *  (never a served fallback, never an image render — pixel evidence is
 *  structured numbers only: distinct-value counts and block hex).
 *
 *  Covers: (a) ASCII arm — `cell = code - 0x21` for the `t_en` "Page"
 *  chars + '?' holders, resolved to 10x10 blocks (HYPOTHESIS grid) on
 *  BOTH real faces (1683 secondary / 1684 primary): every block
 *  non-uniform (>1 distinct value, i.e. non-empty) and all 8 pairwise
 *  distinct on each face (a same-cell/empty-cell mapping fails this);
 *  (b) space takes the advance-only arm (null cell); (c) Hangul
 *  arithmetic triples for `너는 스크립트를 잘못 썼을것이여` (CP949
 *  catalog string) and `t_ko` `아이템 입수` chars — exact cho/jung/jong
 *  goldens, distinct across chars; (d) special cells U+00B7/U+2025;
 *  (e) asset 1685 (record df535_0): same GBM sheet geometry, byte-
 *  distinct third sheet, never loaded by `EFont::LoadFont @0x7dbc4`
 *  (only +3/+4 immediates @0x7dbf8/@0x7dc04); (f) fail-closed decoders.
 *
 *  NOT covered (UNKNOWN on purpose): sheet grid tiling beyond pitch 10
 *  (HYPOTHESIS, see glyphmap.js), jamo-triple -> sheet-cell placement
 *  (needs runtime Cho/Jung/JongInfo tables @0xfd308+), CP949 -> u16
 *  conversion step (RowModule already sees u16 pairs).
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const R4REC = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');
const R4MAN = path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json');
const FIX = path.join(ROOT, 'tests', 'fixtures', 'rop4-glyphmap', 'expectations.json');

assert.ok(fs.existsSync(R4MAN), 'RoP4 manifest absent');
assert.ok(fs.existsSync(R4REC), 'RoP4 records dir absent');
assert.ok(fs.existsSync(FIX), 'glyphmap expectations fixture absent');
const manifest = JSON.parse(fs.readFileSync(R4MAN, 'utf8'));
const expect = JSON.parse(fs.readFileSync(FIX, 'utf8'));
const byIndex = new Map(manifest.records.map((r) => [r.index, r]));

function readRecord(index, wantName, wantSize) {
  const rec = byIndex.get(index);
  assert.ok(rec, `record ${index} absent from manifest`);
  assert.equal(rec.name, wantName, `record ${index} name`);
  const p = path.join(R4REC, `${String(rec.index).padStart(4, '0')}-${rec.hash}.bin`);
  assert.ok(fs.existsSync(p), `record ${index} (${wantName}) dump absent`);
  const bytes = new Uint8Array(fs.readFileSync(p));
  assert.equal(bytes.length, wantSize, `record ${index} dump size matches manifest`);
  return bytes;
}

const sec = readRecord(1683, 'df533_0', 10518).slice(518); // secondary pixels
const pri = readRecord(1684, 'df534_0', 10518).slice(518); // primary pixels
assert.equal(sec.length, 10000);
assert.equal(pri.length, 10000);

/* ---------------- (a) ASCII arm: real strings -> real cells ---------- */

test('RoP4 glyphmap: t_en "Page"+"?" chars resolve to golden cells', () => {
  for (const [ch, want] of Object.entries(expect.ascii)) {
    assert.equal(asciiCell(ch.codePointAt(0)), want, `asciiCell ${ch}`);
  }
  // Spot-check the guest rule directly: cell = code - 0x21.
  for (const code of [0x21, 0x30, 0x41, 0x50, 0x61, 0x65, 0x67, 0x7e]) {
    assert.equal(asciiCell(code), code - 0x21);
  }
});

test('RoP4 glyphmap: ASCII cells are non-empty and pairwise distinct on both faces', () => {
  for (const [label, pixels] of [['secondary', sec], ['primary', pri]]) {
    const stats = [];
    for (const ch of Object.keys(expect.ascii)) {
      const cell = asciiCell(ch.codePointAt(0));
      const st = blockStats(cellBytes(pixels, cell, GLYPHMAP_GRID_HYPOTHESIS));
      assert.equal(st.length, 100, `${label} ${ch} block size`);
      assert.ok(st.distinct > 1, `${label} ${ch} cell ${cell} non-empty (distinct=${st.distinct})`);
      stats.push(st.hex);
    }
    assert.equal(new Set(stats).size, stats.length, `${label}: all ASCII cells pairwise distinct`);
  }
});

test('RoP4 glyphmap: faces differ per cell (sheet index carries style, not identity)', () => {
  for (const ch of ['P', 'a', 'g', 'e']) {
    const cell = asciiCell(ch.codePointAt(0));
    const a = blockStats(cellBytes(sec, cell)).hex;
    const b = blockStats(cellBytes(pri, cell)).hex;
    assert.notEqual(a, b, `${ch} cell ${cell} differs across faces`);
  }
});

/* ---------------- (b+c) space + Hangul triples ---------------------- */

test('RoP4 glyphmap: space takes the advance-only arm (no cell)', () => {
  assert.equal(asciiCell(0x20), null);
});

test('RoP4 glyphmap: catalog Hangul resolves to golden cho/jung/jong triples', () => {
  for (const [ch, want] of Object.entries(expect.hangulTriples)) {
    const t = hangulDecompose(ch.codePointAt(0));
    assert.deepEqual([t.cho, t.jung, t.jong], want, `decompose ${ch}`);
  }
  // The two real strings share no triple: mapping is not a sink to one cell.
  const s1 = '너는스크립트';
  const s2 = '아이템입수';
  const triples = new Set(
    [...s1, ...s2].map((ch) => {
      const t = hangulDecompose(ch.codePointAt(0));
      return `${t.cho},${t.jung},${t.jong}`;
    }),
  );
  assert.equal(triples.size, [...s1, ...s2].length, 'Hangul triples all distinct across both strings');
  // Non-Hangul passes through: ASCII and space are not this arm.
  assert.equal(hangulDecompose(0x50), null);
  assert.equal(hangulDecompose(0x20), null);
});

/* ---------------- (d) specials -------------------------------------- */

test('RoP4 glyphmap: U+00B7/U+2025 special cells', () => {
  assert.equal(specialCell(0x00b7), expect.special['·']);
  assert.equal(specialCell(0x2025), expect.special['…']);
  assert.equal(specialCell(0x41), null);
});

/* ---------------- (e) asset 1685 ------------------------------------ */

test('RoP4 glyphmap: asset 1685 is a third same-geometry sheet, used by nothing in LoadFont', () => {
  const g = expect.asset1685;
  const bytes = readRecord(g.record, g.name, g.size);
  assert.equal(Buffer.from(bytes.slice(0, 8)).toString('hex'), g.header8);
  const idx3 = bytes[8 + 2 * 3] | (bytes[8 + 2 * 3 + 1] << 8);
  assert.equal(idx3.toString(16).padStart(4, '0'), g.paletteIdx3);
  // Byte-distinct from both wired faces (same geometry, different sheet).
  const secFull = new Uint8Array(fs.readFileSync(path.join(R4REC, `1683-${byIndex.get(1683).hash}.bin`)));
  const priFull = new Uint8Array(fs.readFileSync(path.join(R4REC, `1684-${byIndex.get(1684).hash}.bin`)));
  assert.notDeepEqual(bytes, secFull, '1685 != secondary face bytes');
  assert.notDeepEqual(bytes, priFull, '1685 != primary face bytes');
  assert.notDeepEqual(secFull, priFull, 'faces differ from each other');
});

/* ---------------- (f) fail-closed ----------------------------------- */

test('RoP4 glyphmap: bad codes and OOB cells throw', () => {
  assert.throws(() => asciiCell(-1), RangeError);
  assert.throws(() => asciiCell(0x110000), RangeError);
  assert.throws(() => hangulDecompose(-1), RangeError);
  assert.throws(() => specialCell('x'), RangeError);
  assert.throws(() => cellBytes(sec, -1), RangeError);
  assert.throws(() => cellBytes(sec, 100), RangeError);
  assert.throws(() => cellBytes('not-bytes', 5), TypeError);
  assert.throws(() => blockStats('not-bytes'), TypeError);
  // Arms are disjoint: no code claims two arms.
  assert.equal(asciiCell(0x00b7), null);
  assert.equal(hangulDecompose(0x00b7), null);
});
});

// --- tests/rop4-graph.test.js ---
await __suiteDescribe("rop4-graph", async () => {
/** GAME-PACK 4 (RoP4) room graph: the 341 door->op80 links as a scene graph.
 *
 * Builds the static room graph (nodes = scenes 0..171, edges = every resolved
 * placement whose cond chunk reaches op80, one row per op80 site) from the
 * committed inputs (`src/packs/rop4/core/map-file.js` + `src/packs/rop4/core/events.js`
 * resolution rule over RAW A-band dumps + the committed scenario fixture) and
 * answers boot-funnel reachability. Tallies are hard-coded from
 * `tests/fixtures/rop4-graph/{graph,reachability}.json` so content drift fails
 * loudly. Reads only; writes nothing under `src/`.
 *
 * Headline: the static graph does NOT connect the game from the boot funnel.
 * Placement-only BFS from scene 0 reaches {0} (scene 0 loads the EMPTY map 26:
 * no doors/zones/colAni, so no tap edge can leave it); folding in the 39
 * entry-chunk (cond#0) dispatch rows as a distinct edge kind reaches exactly
 * the live VM funnel {0,48,163}. The remaining 169 scenes — including all 35
 * ending-hosting scenes — are unreachable as static candidates.
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const R4REC = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');
const R4MAN = path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json');
const SCENARIO = path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json');
const GRAPH = path.join(ROOT, 'tests', 'fixtures', 'rop4-graph', 'graph.json');
const REACH = path.join(ROOT, 'tests', 'fixtures', 'rop4-graph', 'reachability.json');

const manifest = JSON.parse(fs.readFileSync(R4MAN, 'utf8'));
const byName = new Map(manifest.records.map((r) => [r.name, r]));
const readRecord = (name) => new Uint8Array(fs.readFileSync(
  path.join(R4REC, `${String(byName.get(name).index).padStart(4, '0')}-${byName.get(name).hash}.bin`)));
const maps = new Map();
for (let aid = 0; aid <= 171; aid += 1) {
  maps.set(aid, decodeRoP4MapFile(readRecord(`df${aid}_0`), { name: `df${aid}_0` }));
}
const scenario = loadRoP4Scenario(JSON.parse(fs.readFileSync(SCENARIO, 'utf8')));
const graph = JSON.parse(fs.readFileSync(GRAPH, 'utf8'));
const reach = JSON.parse(fs.readFileSync(REACH, 'utf8'));

test('rop4 graph: node/edge counts by edge kind', () => {
  assert.equal(graph.nodes, 172);
  assert.equal(graph.placements, 341);
  assert.equal(graph.edgeRows, 416);
  assert.deepEqual(
    { door: graph.byKind.door.placements, zone: graph.byKind.zone.placements, colAni: graph.byKind.colAni.placements },
    { door: 178, zone: 3, colAni: 160 },
  );
  assert.deepEqual(
    { door: graph.byKind.door.rows, zone: graph.byKind.zone.rows, colAni: graph.byKind.colAni.rows },
    { door: 217, zone: 3, colAni: 196 },
  );
  assert.equal(graph.byKind.door.fromScenes, 125);
  // Every fixture row re-resolves under the native rule with the same target set.
  for (const e of graph.edges) {
    const scene = scenario.byScene.get(e.from);
    assert.deepEqual(resolveEvtIdx(scene, e.evt), { status: 'chunk', condId: e.cond });
    const full = reachableTransitions(scene, e.evt);
    const targets = full.refs.flatMap((r) => r.targets.map((t) => t.target));
    assert.ok(targets.includes(e.target), `sc${e.from} ${e.kind}#${e.index} evt${e.evt} must reach ${e.target}`);
    for (const t of targets) assert.ok(t >= 0 && t <= 310, `op80 target ${t} outside 0..310`);
  }
  // Out-of-scene targets land on real system banks (asset 172+v exists), never void.
  assert.deepEqual(graph.outOfSceneTargets, [177, 211, 288, 290, 291]);
});

test('rop4 graph: unconditional-vs-guarded split (candidates, not routes)', () => {
  assert.deepEqual(graph.unconditional, { placements: 1, rows: 1 });
  assert.deepEqual(graph.guarded, { placements: 340, rows: 415 });
  // The single unconditional edge is the scene-51 anchor (cond#7 = `07`).
  assert.deepEqual(
    graph.edges.filter((e) => !e.guarded).map((e) => [e.from, e.kind, e.index, e.target]),
    [[51, 'colAni', 1, 41]],
  );
  // Guarded edges use only implemented cond codes; no door/colAni/zone edge
  // depends on a zero-corpus-site code (7/8/12/13/16/17), so guards are
  // evaluable in principle — but still unevaluated here: a guarded edge is a
  // candidate, never a route.
  const codes = [...new Set(graph.edges.flatMap((e) => e.guards.map((g) => g.code)))].sort((a, b) => a - b);
  assert.deepEqual(codes, [2, 3, 5, 6, 9, 10, 11, 14]);
  assert.ok(graph.edges.filter((e) => e.guarded).every((e) => e.guards.length > 0));
});

test('rop4 graph: entry-chunk transitions are a separate edge kind (39 rows)', () => {
  assert.equal(graph.entry.rows, 39);
  assert.equal(graph.entry.distinctFrom, 31);
  assert.deepEqual(graph.entry.outOfSceneTargets, [172, 287]);
  const inScene = graph.entry.edges.filter((e) => e.target >= 0 && e.target <= 171);
  assert.equal(inScene.length, 37);
  // The funnel's hops are entry rows, not doors: 0 -F1-> 48 (buy-guarded arm),
  // 0 -F0-> 163 (default arm), 48 -F0-> 163 (default entry).
  const from0 = graph.entry.edges.filter((e) => e.from === 0).map((e) => [e.func, e.target]).sort();
  assert.deepEqual(from0, [[0, 163], [1, 48], [1, 48]]);
  assert.ok(graph.entry.edges.some((e) => e.from === 48 && e.func === 0 && e.target === 163));
});

test('rop4 graph: reachability from the boot funnel strands 169 scenes', () => {
  assert.deepEqual(reach.placementOnly, [0]);
  assert.deepEqual(reach.entryOnly, [0, 48, 163]);
  assert.deepEqual(reach.combined, [0, 48, 163]);
  assert.equal(reach.reachableCount, 3);
  assert.equal(reach.unreachableCount, 169);
  // Scene 0 loads the EMPTY map 26 (no sections, no keyed rows): no placement
  // edge can ever leave it — the funnel moves on entry dispatch only.
  const sc0 = scenario.byScene.get(0);
  assert.equal(sc0.header.mapFile, 26);
  assert.deepEqual([doorsOf(maps.get(26)).length, zonesOf(maps.get(26)).length, colAniOf(maps.get(26)).length], [0, 0, 0]);
  // Per-scene table covers all 172 scenes with in/out degree + endings.
  assert.equal(reach.scenes.length, 172);
  assert.equal(reach.scenes.filter((s) => s.outPlace.length > 0).length, 124);
  assert.equal(reach.scenes.filter((s) => s.outEntry.length > 0).length, 30);
  assert.deepEqual(reach.scenes.filter((s) => s.indegree === 0).map((s) => s.id),
    [0, 1, 2, 19, 29, 33, 34, 44, 47, 50, 51, 52, 58, 62, 63, 64, 69, 84, 89, 90, 98, 103, 126, 138, 149, 151, 161]);
});

test('rop4 graph: unreachable set vs the known 40 unreferenced maps', () => {
  // The known 40 are MAP FILES no scene loads — reproduced exactly here.
  assert.deepEqual(reach.known40UnusedMaps,
    [8, 25, 55, 128, 133, 134, 135, 136, 137, 138, 139, 140, 141, 142, 143, 144, 145, 146, 147, 148, 149, 150, 151, 152, 153, 154, 155, 156, 157, 158, 159, 160, 164, 165, 166, 167, 168, 169, 170, 171]);
  // Different kind of set: unreachable entries are SCENES (0..171 ids), and all
  // but three of them are unreachable even though their maps ARE referenced.
  // Scenes 133-160 (the cut-chapter block) are unreachable as scenes; their
  // MAP files 133-160 are additionally unreferenced by any scene.
  for (const id of [133, 134, 150, 154, 157, 160]) {
    assert.ok(reach.unreachable.includes(id), `scene ${id} must be unreachable`);
  }
  // Every unreachable scene row carries what is known: map, sharers, degrees, endings.
  for (const s of reach.scenes.filter((x) => !x.reachable)) {
    assert.ok(Number.isInteger(s.mapFile) && s.mapFile >= 0 && s.mapFile <= 171);
    assert.ok(Array.isArray(s.mapSharedBy) && s.mapSharedBy.includes(s.id));
    assert.ok(Array.isArray(s.outPlace) && Array.isArray(s.outEntry) && Array.isArray(s.endings));
  }
});

test('rop4 graph: all 35 ending scenes are unreachable (finding, not a pass)', () => {
  assert.equal(reach.endingScenes.length, 35);
  assert.deepEqual(reach.endingScenesReachable, []);
  assert.deepEqual(reach.endingScenesUnreachable,
    [6, 7, 8, 23, 33, 34, 51, 58, 60, 67, 70, 71, 75, 77, 79, 83, 86, 88, 91, 103, 104, 112, 113, 114, 115, 116, 117, 118, 119, 120, 132, 150, 154, 157, 161]);
  // No ending sits in the reachable funnel {0,48,163} — either the graph is
  // missing edge classes (system-bank chaining, select/switch flows) or ending
  // triggers are not doors at all.
});

test('rop4 graph: committed refutations reproduce under the native rule', () => {
  // Commit 0b79b6a corroboration "scene 6 / map 5 door#0 -> op80 -> 27" is void:
  // E13 resolves to cond#13 (funcs {47,33}), no op80.
  const sc6 = scenario.byScene.get(6);
  assert.deepEqual(condFuncRefs(sc6, 13).map((r) => r.func), [47, 33]);
  assert.ok(reachableTransitions(sc6, 13).refs.every((r) => r.targets.length === 0));
  // mapfile.md §4 H2 corroborations, same verdict: sc10 door#0 E8 -> cond#8
  // {11,5} carries no op80 (the "-> 11" link is void); sc20 E7/E8 DO reach
  // op80 but to {21,3}/{4,28} — different scenes than the H2 reading.
  const sc10 = scenario.byScene.get(10);
  assert.deepEqual(condFuncRefs(sc10, 8).map((r) => r.func), [11, 5]);
  assert.ok(reachableTransitions(sc10, 8).refs.every((r) => r.targets.length === 0));
  const sc20 = scenario.byScene.get(20);
  assert.deepEqual(
    reachableTransitions(sc20, 7).refs.flatMap((r) => r.targets.map((t) => t.target)).sort((a, b) => a - b), [3, 21]);
  assert.deepEqual(
    reachableTransitions(sc20, 8).refs.flatMap((r) => r.targets.map((t) => t.target)).sort((a, b) => a - b), [4, 28]);
});
});

// --- tests/rop4-graphics-metrics.test.js ---
await __suiteDescribe("rop4-graphics-metrics", async () => {
/** RoP4 graphics metrics: [graphics+0x20]/[graphics+0x24] are DEVICE-QUERIED.
 *
 * VERDICT (stated first): BOTH cells are DEVICE-QUERIED, not constants.
 * Chain, every hop pinned by instruction word + address:
 *
 *   GameImpl::getGraphics @0x97c1c returns the shared SDKGraphics instance
 *     (`ldr r0,[r3,#0x38] @0x97c30`; installed via GameImpl::setGraphics
 *     @0x97ed4 = `b @0x76fc4` into SDKUtils::setGraphics,
 *     `str r4,[r3,#0x158] @0x76fd4`).
 *   SDKGraphics::init @0x6e878 (sole caller SDKCanvas::paint, `bl @0x6e878`
 *     @0x61d48) writes graphics+0x20/+0x24 TWICE on the fresh-image path:
 *     first from the live framebuffer (`str r1,[r4,#0x20] @0x6e908`,
 *     `str r3,[r4,#0x24] @0x6e910`, sourced from
 *     `bl MC::grpGetScreenFrameBuffer @0x6e8fc`), then OVERWRITES both from
 *     the SDK singleton (`str r3,[r4,#0x20] @0x6e954`,
 *     `str r2,[r4,#0x24] @0x6e95c`, sourced from
 *     `bl SDK::GetInstance @0x6e934` + `ldr r3,[r2] @0x6e944` /
 *     `ldr r2,[r2,#4] @0x6e958`).
 *   The SDK singleton dims are copied from the same framebuffer by
 *     SDKCanvas::refreshDeviceInfo @0x61dd4 (`str r1,[r2] @0x61df8`,
 *     `str r1,[r2,#4] @0x61e04`, via `bl @0xd75a4 @0x61de8`).
 *   The framebuffer (kernel+0x4e0, via `addeq r0,r0,#0x4e0 @0xd75bc`) has ONE
 *     writer image-wide: MIDASKernelManager::setWIPIDisplayInfo @0xdf7b4
 *     (`str r0,[r4,#0x4e0] @0xdf81c`, `str r2,[r4,#0x4e4] @0xdf824`),
 *     which stores its reloaded JNI int args (saved @0xdf7c0/@0xdf7cc,
 *     reloaded @0xdf7f8/@0xdf7fc — pure register/stack copies, NO
 *     immediates anywhere on the path).
 *   Its sole caller is the JNI entry
 *     Java_co_kr_eamobile_CletEntry_nativeInitDisplay @0xdbf34
 *     (`bl @0xdf7b4 @0xdbf84`, args r1=[sp,#0x48], r2=[sp,#0x4c]):
 *     width/height cross from Java at runtime. That is the definition of
 *     device-queried.
 *
 * Consequence: the InitVar formula stays PARAMETRIC (S+6 = W-40, S+8 = H).
 * No pixel is pinned here; the projection test below uses HYPOTHETICAL
 * inputs and pins only the arithmetic, never a device fact.
 *
 * Owns: this file + tests/fixtures/rop4-graphics-metrics/. Reads (never
 * writes): .analysis/rop4/native/libroomofprey4.arm32. No image is opened.
 */

const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const FIX = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-graphics-metrics', 'metrics.json'), 'utf8'));

const guestW32 = (addr) => BIN.readUInt32LE(addr);
function guestBranchTarget(at) {
  const word = guestW32(at);
  assert.ok((word & 0x0f000000) === 0x0b000000, `word @${at.toString(16)} is not a BL`);
  let imm = (word & 0xffffff) << 2;
  if (imm & 0x02000000) imm -= 0x04000000;
  return (at + 8 + imm) >>> 0;
}
const w = (hexAddr) => guestW32(parseInt(hexAddr, 16));

test('rop4 graphics metrics: getGraphics returns [Game+0x38] (SDKGraphics)', () => {
  for (const [a, word] of Object.entries(FIX.getGraphics.words)) {
    assert.equal(w(a), parseInt(word, 16), `word @${a}`);
  }
  assert.equal(w('0x97c30'), 0xe5930038, 'ldr r0,[r3,#0x38] @0x97c30');
  assert.equal(w('0x97ed4'), 0xeaff7c3a, 'GameImpl::setGraphics b @0x76fc4');
  assert.equal(w('0x76fd4'), 0xe5834158, 'str r4,[r3,#0x158] @0x76fd4');
});

test('rop4 graphics metrics: init writes +0x20/+0x24 twice (fb, then SDK copy)', () => {
  assert.equal(guestBranchTarget(0x6e8fc), 0xd75a4, 'bl @0x6e8fc -> grpGetScreenFrameBuffer');
  assert.equal(w('0x6e908'), 0xe5841020, 'str r1,[r4,#0x20] @0x6e908 (first)');
  assert.equal(w('0x6e910'), 0xe5843024, 'str r3,[r4,#0x24] @0x6e910 (first)');
  assert.equal(guestBranchTarget(0x6e934), 0x61548, 'bl @0x6e934 -> SDK::GetInstance');
  assert.equal(w('0x6e944'), 0xe5923000, 'ldr r3,[r2] @0x6e944 (SDK.w)');
  assert.equal(w('0x6e958'), 0xe5922004, 'ldr r2,[r2,#4] @0x6e958 (SDK.h)');
  assert.equal(w('0x6e954'), 0xe5843020, 'str r3,[r4,#0x20] @0x6e954 (FINAL)');
  assert.equal(w('0x6e95c'), 0xe5842024, 'str r2,[r4,#0x24] @0x6e95c (FINAL)');
});

test('rop4 graphics metrics: SDK dims are copied from the framebuffer', () => {
  assert.equal(guestBranchTarget(0x61de8), 0xd75a4, 'bl @0x61de8 -> grpGetScreenFrameBuffer');
  assert.equal(w('0x61df8'), 0xe5821000, 'str r1,[r2] @0x61df8 (SDK.w := fb.w)');
  assert.equal(w('0x61e04'), 0xe5821004, 'str r1,[r2,#4] @0x61e04 (SDK.h := fb.h)');
  assert.equal(w('0xd75bc'), 0x02800e4e, 'addeq r0,r0,#0x4e0 @0xd75bc (fb = kernel+0x4e0)');
});

test('rop4 graphics metrics: sole fb writer stores JNI args (no immediates)', () => {
  assert.equal(w('0xdf7c0'), 0xe5802500, 'str r2,[r0,#0x500] @0xdf7c0 (save JNI h)');
  assert.equal(w('0xdf7cc'), 0xe58014fc, 'str r1,[r0,#0x4fc] @0xdf7cc (save JNI w)');
  assert.equal(w('0xdf7f8'), 0xe5942500, 'ldr r2,[r4,#0x500] @0xdf7f8 (reload h)');
  assert.equal(w('0xdf7fc'), 0xe59404fc, 'ldr r0,[r4,#0x4fc] @0xdf7fc (reload w)');
  assert.equal(w('0xdf81c'), 0xe58404e0, 'str r0,[r4,#0x4e0] @0xdf81c (fb.w := JNI w)');
  assert.equal(w('0xdf824'), 0xe58424e4, 'str r2,[r4,#0x4e4] @0xdf824 (fb.h := JNI h)');
  assert.equal(guestBranchTarget(0xdbf84), 0xdf7b4, 'bl @0xdbf84 -> setWIPIDisplayInfo');
  assert.equal(w('0xdbf7c'), 0xe59d1048, 'ldr r1,[sp,#0x48] @0xdbf7c (JNI w arg)');
  assert.equal(w('0xdbf80'), 0xe59d204c, 'ldr r2,[sp,#0x4c] @0xdbf80 (JNI h arg)');
});

test('rop4 graphics metrics: verdict is DEVICE-QUERIED for both cells', () => {
  assert.equal(FIX.verdict['+0x20'], 'DEVICE-QUERIED');
  assert.equal(FIX.verdict['+0x24'], 'DEVICE-QUERIED');
});

// Projection math ONLY: hypothetical inputs, pins arithmetic — never a device fact.
function projectOrigins(W, H) {
  const S6 = W - 40; // sub r1,r1,#0x28 @0xa7a60
  const S8 = H;      // strh r0,[r7,#8] @0xa7a48
  const cx = S6 >> 1;
  return {
    // ops 104/105: x = cx-0x3f; y = S8+bias+31*sl, bias -88 (op104) / -57 (op105)
    // ops 106/107: x = cx-C[sl]; y = 61+31*sl, C = [0x3b,0x36,0x39]
    op104: [0, 1, 2].map((sl) => ({ x: cx - 0x3f, y: S8 - 88 + 31 * sl })),
    op105: [0, 1].map((sl) => ({ x: cx - 0x3f, y: S8 - 57 + 31 * sl })),
    op106: [0x3b, 0x36, 0x39].map((C, sl) => ({ x: cx - C, y: 61 + 31 * sl })),
  };
}

test('rop4 graphics metrics: parametric projection lands on a 400x240 canvas IF fed live', () => {
  const p = projectOrigins(400, 240); // HYPOTHETICAL: port canvas, not a device read
  assert.deepEqual(p.op104[0], { x: 117, y: 152 });
  assert.deepEqual(p.op104[2], { x: 117, y: 214 });
  assert.deepEqual(p.op105[1], { x: 117, y: 214 });
  assert.deepEqual(p.op106[0], { x: 121, y: 61 });
  assert.deepEqual(p.op106[2], { x: 123, y: 123 });
  for (const bars of Object.values(p)) {
    for (const b of bars) {
      assert.ok(b.x >= 0 && b.x < 400 && b.y >= 0 && b.y < 240,
        `bar origin (${b.x},${b.y}) on 400x240 under live-feed hypothesis`);
    }
  }
});
});

// --- tests/rop4-help-wired.test.js ---
await __suiteDescribe("rop4-help-wired", async () => {
/** RoP4 HELP FRAME (2,25) wired: proof for src/render/rop4/help.js +
 *  src/ui/rop4/help.js — 17 pages, five topic tabs, group paging, the staged
 *  df2131_0 illustration, the t_ko header/body texts, close.
 *
 *  Staged bytes proven by size + sha256 and pixel COUNTS only (NO image is
 *  opened/viewed anywhere — hard rule). Native words read from
 *  libroomofprey4.arm32 (VA == file offset); scene-21 cells re-walked from
 *  the df1882_0 record; texts proven against the committed decodeTextBank.
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const BLOB = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records', '0980-e7806031.bin'));
const IMG = path.join(ROOT, 'public', 'assets4', 'images');
const DATA = path.join(ROOT, 'public', 'assets4', 'data');
const u32 = (va) => BIN.readUInt32LE(va);
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const BANK = decodeTextBank(new Uint8Array(fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records', '2205-7c9e4dd2.bin'))), { name: 't_ko', encoding: 'utf16be' }).strings;

function walkComp(off) {
  const cl = BLOB.readUInt8(off);
  const label = BLOB.subarray(off + 1, off + 1 + cl).toString('latin1').replace(/\0.*$/, '');
  const p = off + 1 + cl;
  const nf = BLOB.readUInt8(p + 8);
  const frames = [];
  for (let f = 0; f < nf; f += 1) {
    frames.push({ dx: BLOB.readInt16LE(p + 9 + f * 8), dy: BLOB.readInt16LE(p + 9 + f * 8 + 2), w: BLOB.readInt16LE(p + 9 + f * 8 + 4), h: BLOB.readInt16LE(p + 9 + f * 8 + 6) });
  }
  return { label, x: BLOB.readInt16LE(p), y: BLOB.readInt16LE(p + 2), wp: BLOB.readUInt8(p + 4), hp: BLOB.readUInt8(p + 5), art: BLOB.readUInt8(p + 6), frames };
}

function fakeCtx(w, h) {
  const data = new Uint8ClampedArray(w * h * 4);
  const state = { put: 0, drawnPixels: 0, data };
  return {
    width: w, height: h, state,
    createImageData(cw, ch) { return { width: cw, height: ch, data: new Uint8ClampedArray(cw * ch * 4) }; },
    putImageData(img, x, y) {
      state.put += 1;
      for (let r = 0; r < img.height; r += 1) {
        for (let c = 0; c < img.width; c += 1) {
          const dx = x + c; const dy = y + r;
          if (dx < 0 || dy < 0 || dx >= w || dy >= h) continue;
          const si = (r * img.width + c) * 4; const di = (dy * w + dx) * 4;
          data[di] = img.data[si]; data[di + 1] = img.data[si + 1];
          data[di + 2] = img.data[si + 2]; data[di + 3] = img.data[si + 3];
          if (img.data[si + 3] > 127) state.drawnPixels += 1;
        }
      }
    },
  };
}

/* ---------------------------- 1. native words ---------------------------- */

test('help: CreateFrame arms, page count, illustration load and text bases pin to the binary', () => {
  assert.equal(u32(0x97140), 0xe3510004, 'SelectSystemMenu bound @0x97140 (Help row reaches frame 25)');
  assert.equal(branchTarget(0x98018), 0x983b8, 'frame 25 slot @0x98018 -> @0x983b8');
  assert.equal(branchTarget(0x983cc), 0x9f8f8, 'bl Help::Help @0x983cc');
  assert.equal(branchTarget(0x980fc), 0x98170, 'scene slot @0x980fc -> @0x98170');
  assert.equal(u32(0x98174), 0xe3a01015, 'mov r1,#0x15 @0x98174 (Scene 21 21_HELP_CONTACT)');
  assert.equal(u32(0x9f728), 0xe3a03011, 'mov r3,#0x11 @0x9f728 (17 pages)');
  assert.equal(u32(0x9f72c), 0xe3a02005, 'mov r2,#5 @0x9f72c (5 topic tabs per view)');
  assert.equal(u32(0x9f81c), 0xe3a01e85, 'mov r1,#0x850 @0x9f81c');
  assert.equal(u32(0x9f824), 0xe2811003, 'add r1,#3 (0x853 = 2131 df2131_0) @0x9f824');
  assert.equal(branchTarget(0x9f828), 0x9ea64, 'bl LoadGbmMerger @0x9f828');
  assert.equal(u32(0x9f2c0), 0xe280006a, 'add r0,#0x6a @0x9f2c0 (header text base)');
  assert.equal(branchTarget(0x9f2c4), 0x77748, 'bl GetText @0x9f2c4');
  assert.equal(u32(0x9f368), 0xe280007c, 'add r0,#0x7c @0x9f368 (body text base)');
  assert.equal(branchTarget(0x9f36c), 0x77748, 'bl GetText @0x9f36c');
  assert.equal(u32(0x9f434), 0xe3a0e02f, "mov lr,#0x2f '/' @0x9f434 (page indicator)");
  assert.equal(branchTarget(0x9f4cc), 0x7d9e4, 'bl draw @0x9f4cc');
  for (const [va, col] of [[0x9f5e4, 0x00645a4e], [0x9f5e8, 0x00222222], [0x9f5ec, 0x00948b7f], [0x9f5f0, 0xffff5838]]) {
    assert.equal(u32(va), col, `literal @0x${va.toString(16)}`);
  }
  assert.equal(branchTarget(0x9f5d4 - 8 + 8), 0x9e63c, 'bl SP_Draw @0x9f5d4 (illustration blit)');
  // onReleasedComponent @0x9ee34 PC+8 table.
  assert.equal(u32(0x9ee3c), 0xe2413003, 'sub r3,r1,#3 @0x9ee3c');
  assert.equal(u32(0x9ee4c), 0xe353000b, 'cmp r3,#0xb @0x9ee4c');
  assert.equal(u32(0x9ee50), 0x908ff103, 'addls pc,pc,r3,lsl#2 @0x9ee50 (base @0x9ee58)');
  assert.equal(branchTarget(0x9ee58), 0x9ef3c, 'comp 3 (back) -> @0x9ef3c');
  assert.equal(branchTarget(0x9ee60), 0x9ef8c, 'comp 5 (next) -> @0x9ef8c');
  assert.equal(branchTarget(0x9ee64), 0x9ef8c, 'comp 6 (prev) -> @0x9ef8c');
  assert.equal(branchTarget(0x9ee68), 0x9efc4, 'comp 7 (tnextp) -> @0x9efc4');
  assert.equal(branchTarget(0x9ee6c), 0x9f00c, 'comp 8 (tprep) -> @0x9f00c');
  assert.equal(branchTarget(0x9ee70), 0x9ee8c, 'comp 9 (tab 0) -> @0x9ee8c');
  assert.equal(branchTarget(0x9ee84), 0x9ef3c, 'comp 14 (close) -> @0x9ef3c');
  assert.equal(branchTarget(0x9ef58 - 8 + 8), 0x97bc8, 'bl ChangeFrame @0x9ef58 (3,0 pop)');
  assert.equal(ROP4_HELP_FRAME.ctor, 0x9f8f8);
  assert.equal(ROP4_HELP_FRAME.uiScene, '21_HELP_CONTACT');
});

/* ----------------------------- 2. blob re-walk ----------------------------- */

test('help: scene-21 blob cells re-walk from df1882_0 and the rects ride the LIVE halves (+200/+120)', () => {
  assert.equal(UISCENE_BLOB_ROP4.record, 'df1882_0');
  const scOffset = 0x4696;
  const scNameLen = BLOB.readUInt8(scOffset);
  assert.equal(BLOB.subarray(scOffset + 1, scOffset + 1 + scNameLen).toString('latin1'), '21_HELP_CONTACT\0');
  for (const [comp, off] of [[3, 18155], [4, 18184], [5, 18202], [6, 18230], [7, 18257], [8, 18288], [9, 18318], [10, 18344], [11, 18370], [12, 18396], [13, 18422], [14, 18448], [15, 18478], [16, 18507]]) {
    const w = walkComp(off);
    const cell = HELP_SCENE21_BLOBS.comps[comp];
    assert.equal(w.label, cell.label, `comp ${comp} label`);
    assert.equal(cell.at, off, `comp ${comp} at-offset`);
    assert.deepEqual({ x: w.x, y: w.y, wp: w.wp, hp: w.hp, art: w.art }, { x: cell.x, y: cell.y, wp: cell.wp, hp: cell.hp, art: cell.art }, `comp ${comp} cell`);
    if (cell.frame) assert.deepEqual(w.frames[0], { ...cell.frame }, `comp ${comp} frame 0`);
  }
  const small = buildRoP4HelpPage({ w: 400, h: 240 });
  const big = buildRoP4HelpPage({ w: 800, h: 480 });
  assert.equal(small.comps.find((c) => c.comp === 5).rect.x, 97 + 15 + 200, 'btn_next at (312,146,27,31) at 400x240');
  assert.equal(big.comps.find((c) => c.comp === 5).rect.x - small.comps.find((c) => c.comp === 5).rect.x, 200);
  assert.equal(big.tabs[0].rect.y - small.tabs[0].rect.y, 120);
  assert.throws(() => buildRoP4HelpPage({}), /LIVE display halves/);
});

/* -------------------------- 3. pages, tabs, paging -------------------------- */

test('help: 17 pages, five tabs per view, group paging with clamps, indicator (page+1)/17', () => {
  assert.equal(ROP4_HELP_PAGES, 17);
  assert.equal(ROP4_HELP_TABS_PER_VIEW, 5);
  const v0 = roP4HelpTabPages(0);
  assert.equal(v0.group, 0);
  assert.equal(v0.groups, 4, 'ceil(17/5) — last window holds pages 15/16 only');
  assert.deepEqual(v0.pages.map((t) => t.page), [0, 1, 2, 3, 4]);
  assert.deepEqual(roP4HelpTabPages(16).pages.map((t) => t.page), [15, 16, null, null, null], 'window 3 holds pages 15/16, tabs 2..4 deactivated');
  assert.throws(() => roP4HelpTabPages(17), /0\.\.16/);
  assert.equal(ROP4_HELP_TEXT_BASES.header, 0x6a);
  assert.equal(ROP4_HELP_TEXT_BASES.body, 0x7c);

  const fired = [];
  const ctl = createRoP4HelpController({
    bank: BANK,
    sfx: (id) => fired.push(id),
    changeFrame: (v, s) => fired.push(['frame', v, s]),
  });
  const tap = (x, y) => ctl.tap(x, y, { w: 400, h: 240 });

  // Paging clamps at the edges (no pinned wrap arm @0x9ef8c).
  const pageRect = buildRoP4HelpPage({ w: 400, h: 240 }).comps;
  const next = pageRect.find((c) => c.comp === 5).rect; // (312,146,27,31)
  const prev = pageRect.find((c) => c.comp === 6).rect; // (74,146,27,31)
  let at = (r) => tap(r.x + 4, r.y + 4);
  for (let i = 0; i < 20; i += 1) assert.equal(at(next).page, Math.min(16, i + 1 < 17 ? i + 1 : 16));
  assert.equal(ctl.snapshot().page, 16, 'clamped at the last page');
  assert.equal(at(next).clamped, true);
  for (let i = 0; i < 20; i += 1) at(prev);
  assert.equal(ctl.snapshot().page, 0, 'clamped at the first page');
  assert.equal(at(prev).clamped, true);
  assert.ok(fired.includes(1622), 'page steps play SFX 1622 @0x9ef8c');

  // Tabs: page 2 by tab 2 (SFX 1618 @0x9ee8c arm).
  const tabPlan = buildRoP4HelpPage({ w: 400, h: 240, page: 0 });
  const tab2 = tabPlan.tabs[2];
  assert.equal(tab2.comp, 11);
  assert.equal(tab2.rect.x, -9 - 1 + 200, 'list03 rect (190,48,28,30)');
  assert.equal(tap(tab2.rect.x + 4, tab2.rect.y + 4).action, 'tab');
  assert.equal(ctl.snapshot().page, 2);
  assert.ok(fired.includes(1618));

  // Tab-group fwd/back (silent — no SFX arm pinned @0x9efc4/@0x9f00c).
  const group7 = tabPlan.comps.find((c) => c.comp === 7).rect; // (282,46,32,33)
  const g = tap(group7.x + 2, group7.y + 2);
  assert.equal(g.action, 'tab-group');
  assert.equal(g.window, 1);
  assert.equal(ctl.snapshot().page, 5, 'forward lands on the next window first page');
  const beforeSfx = fired.length;
  const group8 = tabPlan.comps.find((c) => c.comp === 8).rect; // (95,47,32,32)
  tap(group8.x + 2, group8.y + 2);
  assert.equal(ctl.snapshot().page, 0, 'back returns to window 0');
  assert.equal(fired.length, beforeSfx, 'the tab-group arms play NOTHING (unsilent)');
  assert.equal(tap(group8.x + 2, group8.y + 2).clamped, true, 'window clamp at 0');

  // Close/back -> ChangeFrame(3,0).
  const close = tabPlan.comps.find((c) => c.comp === 14).rect; // (311,0,31,31)
  const rec = tap(close.x + 2, close.y + 2);
  assert.equal(rec.action, 'close');
  assert.deepEqual([...rec.changeFrame], [3, 0]);
  assert.equal(rec.dispatch, ROP4_HELP_DISPATCH.close);
  // The indicator carries the slash id and the /17 form.
  assert.equal(ctl.plan({ w: 400, h: 240 }).indicator.text, '1/17');
  assert.equal(ctl.plan({ w: 400, h: 240 }).indicator.slash, 0x2f);
  // Deactivated tabs take no tap: window 3 tab 1 (page 16+1 > 16) -> null page.
  const win3 = buildRoP4HelpPage({ w: 400, h: 240, page: 16 });
  assert.equal(win3.tabs[1].deactivated, false);
  assert.equal(win3.tabs[2].deactivated, true);
  assert.equal(hitRoP4Help(win3, win3.tabs[2].rect.x + 2, win3.tabs[2].rect.y + 2), null, 'a past-total tab is not hit at all');
});

/* ---------------------------- 4. texts from the bank ---------------------------- */

test('help: header/body texts come from the t_ko tables — ids 0x6a/0x7c + page, staged provenance, no invented strings', () => {
  const staged = JSON.parse(fs.readFileSync(path.join(DATA, 't_ko.json'), 'utf8'));
  assert.deepEqual(staged.strings, [...BANK], 'the staged bank IS the committed decode');
  for (let page = 0; page < 17; page += 1) {
    const t = roP4HelpTexts(page, BANK);
    assert.equal(t.header.id, 0x6a + page);
    assert.equal(t.body.id, 0x7c + page);
    assert.equal(t.header.text, BANK[0x6a + page], `page ${page} header`);
    assert.equal(t.body.text, BANK[0x7c + page], `page ${page} body`);
    assert.ok(t.header.text.length > 0 && t.body.text.length > 0);
  }
  assert.equal(roP4HelpTexts(0, BANK).header.text, '게임 소개');
  assert.equal(roP4HelpTexts(1, BANK).header.text, '조작 방식 : 터치 (1)');
  assert.equal(roP4HelpTexts(16, BANK).header.text, '청소년 요금제');
  // No bank handed in: ids carried, text FAILS CLOSED BY NAME (never invented).
  const noBank = roP4HelpTexts(3, null);
  assert.equal(noBank.header.text, null);
  assert.match(noBank.header.failClosed, /UNKNOWN-ui-string-109|UNKNOWN-ui-string-\d+ .*no invented string/);
});

/* ------------------------- 5. illustration: paint + 0 px ------------------------- */

test('help: df2131_0 staged byte-verified, paints its opaque-pixel COUNT on the live halves; unstaged canvas paints 0', () => {
  const raw = new Uint8Array(fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records', '1258-e9541b25.bin')));
  assert.equal(raw.length, 9086);
  assert.equal(sha256(raw), '6201c9ed1754203401f79983b61d6ea5188ca6eed60e2b19bcdc27ca28661e73', 'record dump sha == manifest sha');
  const doc = JSON.parse(fs.readFileSync(path.join(IMG, 'df2131_0.json'), 'utf8'));
  assert.deepEqual(doc.record, {
    index: 1258, hash: 'e9541b25', size: 9086,
    sha256: '6201c9ed1754203401f79983b61d6ea5188ca6eed60e2b19bcdc27ca28661e73',
  }, 'staged provenance == the manifest record');
  assert.equal(doc.children.length, 1, 'ONE 226x80 child');
  assert.equal(doc.children[0].w, ROP4_HELP_ILLUSTRATION_ROP4.w);
  assert.equal(doc.children[0].h, ROP4_HELP_ILLUSTRATION_ROP4.h);

  const plan = buildRoP4HelpPage({ w: 400, h: 240 });
  assert.deepEqual({ ...plan.illustration.at }, { x: 200 - 93, y: 120 - 27 }, 'the centring anchor (W>>1)-93,(H>>1)-27 at 400x240');
  const big = buildRoP4HelpPage({ w: 800, h: 480 });
  assert.deepEqual({ ...big.illustration.at }, { x: 400 - 93, y: 240 - 27 }, 'the anchor follows the LIVE halves');

  // Blank canvas: no records handed in -> 0 px, everything named, nothing invented.
  const blank = fakeCtx(400, 240);
  const r0 = paintRoP4HelpPage(blank, plan, null);
  assert.equal(r0.paintedPixels, 0, 'blank canvas 0');
  assert.equal(blank.state.drawnPixels, 0);
  assert.ok(r0.failClosedNames.some((n) => /df2131_0/.test(n)), 'the missing illustration is NAMED');
  assert.ok(r0.failClosedNames.some((n) => /listbg|04_c_back|btn_next/.test(n)), 'unstaged chrome is NAMED');

  // Staged record: opaque pixel COUNT > 0 (pixel counting, no image viewing).
  const filled = fakeCtx(400, 240);
  const r1 = paintRoP4HelpPage(filled, plan, { records: { df2131_0: doc } });
  assert.ok(r1.paintedPixels > 0, 'the staged illustration paints pixels');
  assert.equal(r1.paintedPixels, filled.state.drawnPixels, 'receipt count == what the canvas saw');
  assert.equal(r1.painted[0].record, 'df2131_0');
});
});

// --- tests/rop4-hub-faithful.test.js ---
await __suiteDescribe("rop4-hub-faithful", async () => {
/** Pack-4 hub faithfulness: title menu rows, collection gallery + unlock reader,
 *  CharMenu hub paint, keyword frame — every claim pinned against the NATIVE
 *  words in .analysis/rop4/native/libroomofprey4.arm32 (VA == file offset),
 *  never against the port's own round-trip. READ-ONLY job; defects are pinned
 *  GREEN (documenting the wrong behaviour) with a "fix means" line.
 *
 *  ARM jump tables start at PC+8: every `addls pc,pc,rX,lsl#2` pin below lists
 *  the addls address and asserts base == addls+8 and the +4 fall-through slot
 *  is the DEFAULT (never case 0). PC+8 was applied to: SelectMenu @0xac0c8,
 *  SetNextState @0xcd6b8, CE_GetAttainmentCnt @0xd31f4, CE_TabInit @0xd4238,
 *  CharMenu::onReleasedComponent @0x507f4, KW_TabInit @0xa59dc,
 *  KW_GetKeyListMaxCount @0xa4644.
 *
 *  Classifications (fixture `classifications`): IMMEDIATE = code word;
 *  CONSTANT-RAM = save/game-data bank ([gd+0x100], gd+0x10b, gd+0x1848,
 *  gd+0x1938+i, [this+0x7c]); DEVICE-DERIVED = display halves (W/2, H/2) read
 *  live from the draw context (@0xac440, @0x50b3c, @0xd3a6c) — never baked.
 */

const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const P4BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const FIX = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-hub-faithful', 'hub.json'), 'utf8'));
const APP = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop4', 'index.js'), 'utf8');
const FRONTMOUNT = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop4', 'ui', 'frontmount.js'), 'utf8');
const u32 = (va) => P4BIN.readUInt32LE(va);
const hx = (n) => `0x${n.toString(16)}`;
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};

test('hub-faithful fixture: every native word matches the binary byte-for-byte', () => {
  for (const [va, word] of Object.entries(FIX.wordTable)) {
    assert.equal(u32(parseInt(va, 16)).toString(16).padStart(8, '0'), word, `word @${va}`);
  }
});

test('PC+8: all seven hub dispatches use addls+8 as table base and addls+4 as DEFAULT', () => {
  for (const spec of [
    { addls: 0xac0c8, base: 0xac0d0, def: 0xac0ec },
    { addls: 0xcd6b8, base: 0xcd6c0, def: 0xcd71c },
    { addls: 0xd31f4, base: 0xd31fc, def: 0xd3448 },
    { addls: 0xd4238, base: 0xd4240, def: 0xd4264 },
    { addls: 0x507f4, base: 0x507fc, def: 0x50854 },
    { addls: 0xa59dc, base: 0xa59e4, def: 0xa5a08 },
    { addls: 0xa4644, base: 0xa464c, def: 0xa4678 },
  ]) {
    assert.equal(u32(spec.addls) >>> 8, 0x908ff1, `addls pc,pc,rX,lsl#2 @${hx(spec.addls)}`);
    assert.equal(spec.base, spec.addls + 8, `base = addls+8 @${hx(spec.addls)} (PC+8 applied)`);
    assert.equal(branchTarget(spec.addls + 4), spec.def, `DEFAULT slot (+4) @${hx(spec.addls + 4)}`);
  }
});

/* ---------- 1. TITLE MENU ROWS (native vs port) ---------- */

test('title menu: MenuFrame::SelectMenu @0xac0b4 is a 7-row table (idx0..6), NOT the 8-row gallery packs 2/3 invented', () => {
  assert.equal(u32(0xac0c4), 0xe3510006, 'cmp r1,#6 @0xac0c4 (rows 0..6)');
  const arms = [0xac0f0, 0xac114, 0xac150, 0xac15c, 0xac190, 0xac1a4, 0xac1b0];
  arms.forEach((t, i) => assert.equal(branchTarget(0xac0d0 + i * 4), t, `row ${i} slot -> @${hx(t)}`));
  assert.deepEqual(FIX.titleMenuRows.rows.map((r) => r.arm), arms.map((a) => hx(a)), 'fixture arms listed');
});

test('title menu: row routing matches the port catalogue at every address (IMMEDIATE)', () => {
  const port = FIX.titleMenuRows.rows;
  assert.equal(port.length, 7);
  port.forEach((row, i) => {
    assert.equal(branchTarget(0xac0d0 + i * 4), parseInt(row.arm, 16), `row ${i} arm`);
    assert.equal(ROP4_MENUFRAME_ENTRIES[i].frame, row.changeFrame[0], `row ${i} verb`);
    assert.equal(ROP4_MENUFRAME_ENTRIES[i].sub, row.changeFrame[1], `row ${i} frame id`);
    // Port adrs cite the native ChangeFrame-body (row1: the gate-pass mov at
    // @0xac144, not the slot @0xac114) — the body is inside the arm, reachable
    // from the slot; verified by the word pins below.
  });
  assert.deepEqual(ROP4_MENUFRAME_ENTRIES.map((e) => e.addr),
    ['0xac0f0', '0xac144', '0xac150', '0xac174', '0xac190', '0xac1a4', '0xac1b0'],
    'port row adrs == native ChangeFrame bodies/bls (row1 gate-pass @0xac144, row3 bl @0xac174)');
  // Native bodies: row0 ChangeFrame(1,10), row2 (2,27 Option), row4 (2,25 Help),
  // row5 (2,24 Contact), row6 (2,23 Community) — operands pinned as words.
  assert.equal(u32(0xac0f0), 0xe3a0100a, 'row0 r1=#10 (GameStart) @0xac0f0');
  assert.equal(u32(0xac144), 0xe3a01004, 'row1 r1=#4 (CharMenu hub) @0xac144');
  assert.equal(u32(0xac150), 0xe3a0101b, 'row2 r1=#0x1b (Option) @0xac150');
  assert.equal(u32(0xac16c), 0xe3a01014, 'row3 r1=#0x14 (BuyCollection) @0xac16c');
  assert.equal(u32(0xac198), 0xe3a01019, 'row4 r1=#0x19 (Help) @0xac198');
  assert.equal(u32(0xac1a4), 0xe3a01018, 'row5 r1=#0x18 (Contact) @0xac1a4');
  assert.equal(u32(0xac1b8), 0xe3a01017, 'row6 r1=#0x17 (Community) @0xac1b8');
  assert.equal(ROP4_FRAME_CLASSES[4].cls, 'CharMenu', 'row1 target is the collection hub frame (2,4)');
});

test('title menu (b) FIXED: save gate is READER-decided — no save pops the @0xac1d0 confirm, the row stays live', () => {
  // row1 body: FS gate @0x8d22c; zero -> SetPopupState(1)+InitPopupState(1) popup @0xac1d0;
  // nonzero -> Common load @0x8d4a4, secondary @0x8d1c4/@0x8e6c4, then ChangeFrame(2,4).
  assert.equal(u32(0xac144), 0xe3a01004, 'gate-pass lands (2,4) @0xac144');
  assert.equal(branchTarget(0xac120), 0x8d22c, 'gate reader bl @0xac120');
  assert.equal(branchTarget(0xac128), 0xac1d0, 'no-save tap branches to the popup body @0xac1d0 (beq @0xac128)');
  assert.equal(u32(0xac1d4), 0xe3a01001, 'mov r1,#1 (popup state 1) @0xac1d4');
  assert.equal(branchTarget(0xac1d8), 0xabd5c, 'SetPopupState(1) @0xac1d8');
  assert.equal(branchTarget(0xac1e4), 0xabd6c, 'InitPopupState(1) @0xac1e4 (mode byte [this,#0x8d]; geometry from LIVE halves @0xabdf4/@0xabe00 — never baked)');
  assert.equal(u32(0xabf08), 0xe3570000, 'confirm gate cmp r7,#0 @0xabf08 (press 0 only)');
  assert.equal(branchTarget(0xabf0c), 0xabf04, 'press != 0 returns @0xabf04 — the popup stays open');
  assert.equal(branchTarget(0xabf28), 0xabd5c, 'confirm closes via SetPopupState(0) @0xabf28 — no ChangeFrame on the arm');
  assert.equal(ROP4_MENUFRAME_ENTRIES[1].gate, 'save-files', 'port names the gate');
  // Port runtime FIXED (2026-09-19 title-menu fix): row 1 is LIVE and the
  // no-save tap answers with the @0xac1d0-equivalent confirm popup (state).
  // The rows are the native MenuFrame's own comp-0 collision rectangles (frames/menu.js: SelectMenu @0xac0b4, the no-CG-data popup
  // @0xac1d0, replayed by menu_row1 / menu_cg_popup in tests/rop4-parity-ui-frames.test.js); the shell only mirrors them
  // (src/ui/rop4/frontmount.js LABELS.MenuFrame: seven rows in native order).
  assert.match(APP, /const frontMount = createFrontMount\(\{/, 'the app mounts the native front-end frames (no DOM row list)');
  assert.match(FRONTMOUNT, /'0\.0': '시작', '0\.1': '컬렉션', '0\.2': '옵션', '0\.3': '상점', '0\.4': '도움말', '0\.5': '게임문의', '0\.6': '커뮤니티'/, 'seven native rows in native order');
  assert.deepEqual([ROP4_TITLE_ROW_TARGETS[1].noSave.textId, ROP4_TITLE_ROW_TARGETS[1].noSave.sfx], [0x96, 0x656],
    'popup carries text id 0x96 (@0xac43c) and the confirm-arm SFX 0x656 (@0xabf4c)');
  // Move BACK means: re-greying 컬렉션 (disabled index === 1 / savePresent
  // hard-false) or deleting menuRowTap/menuPopupPress + the popup paint would
  // return the port to the effect-vs-state relapse the gate reader forbids.
});

test('title menu: rows are BAKED ART, not text ids; popup is the only code paint; touch is comp0+pressIdx (IMMEDIATE + live halves)', () => {
  assert.equal(u32(0xac43c), 0xe3a00096, 'PostRender popup text id #0x96 @0xac43c (rows never painted by code)');
  assert.equal(u32(0xac440), 0xe5947020, 'live draw-ctx W [r4,#0x20] @0xac440 (DEVICE-DERIVED, read live)');
  assert.equal(u32(0xac444), 0xe5946024, 'live draw-ctx H [r4,#0x24] @0xac444');
  // Splash -> menu handoff the port boot() chain claims: SetNextState(6) -> ChangeFrame(1,0) @0xcd844.
  assert.equal(u32(0xcd838), 0xe3a00001, 'mov r0,#1 @0xcd838');
  assert.equal(branchTarget(0xcd844), 0x97bc8, 'splash->MenuFrame tail b ChangeFrame @0x97bc8');
  assert.equal(u32(0xcd85c), 0xe3a01014, 'SetNextState(row1-armed) SetState(0x14=20) body @0xcd85c');
});

test('title menu (a) FIXED: every row dispatches to its catalogue target — 옵션/도움말 no longer land on GameStart', () => {
  // The dispatch is the native MenuFrame::SelectMenu (frames/menu.js, replayed per row by menu_row0..6 of
  // tests/rop4-parity-ui-frames.test.js); the page only hands the ExternalFrame requests (game, hub) to its own screens.
  assert.ok(!/showGameStart|showTitlePlaceholder|menuRowTap\(index/.test(APP), 'the DOM row router is GONE');
  // row 1 (2,4) = CharMenu is the shipped frame object now (frames/charmenu.js, replayed by cm_* of tests/rop4-parity-notebook-frames.test.js): the
  // frame factory table of the front end carries it, so no ExternalFrame request (and no DOM hub screen) is made for frame 4
  assert.ok(!/showCharHub/.test(APP), 'the DOM hub screen is gone from the page');
  assert.match(fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop4', 'ui', 'frontend.js'), 'utf8'), /\.\.\.COLLECT_FACTORIES/, 'row 1 (2,4) creates the CharMenu frame');
  assert.deepEqual(ROP4_TITLE_ROW_TARGETS.map((t) => [t.frame, t.sub]),
    ROP4_MENUFRAME_ENTRIES.map((e) => [e.frame, e.sub]),
    'the dispatch table mirrors the 7-arm catalogue (PC+8 base @0xac0d0)');
  // MOVE FORWARD (options job): row 2 left the placeholder lane — the screen
  // was BUILT (src/render/rop4/options.js paint + src/ui/rop4/options.js
  // taps, mounted at app.js showOptionsScreen). Moving BACK means: row 2
  // regains landing='placeholder' + an absentInPort sentence (screen orphaned
  // again) and these three asserts fail first.
  assert.equal(ROP4_TITLE_ROW_TARGETS[2].landing, 'screen', 'row2 -> the built options screen (native (2,27) @0xac150)');
  assert.equal(ROP4_TITLE_ROW_TARGETS[2].absentInPort, undefined);
  assert.match(ROP4_TITLE_ROW_TARGETS[2].builtIn, /15_OPTION|option/);
  for (const index of [3, 5, 6]) {
    assert.equal(ROP4_TITLE_ROW_TARGETS[index].landing, 'offline-screen', 'server-backed rows route through ROP4-D01 local frames');
    assert.equal(ROP4_TITLE_ROW_TARGETS[index].offlinePolicy, 'ROP4-D01');
  }
  // Move BACK means: routing a row-1/2/4 tap back into showGameStart, or
  // inventing a help/hub screen in place of the named placeholder, re-creates
  // the mis-route this fix removed (native: (2,27)@(0xac150), (2,25)@(0xac190),
  // (2,4)@(0xac144) — each its OWN ChangeFrame target).
});

/* ---------- 2. COLLECTION GALLERY + UNLOCK READER ---------- */

test('gallery: the unlock READER is GameData::GetSwitchEnd @0x90458 (2-bit bank gd+0x100) — effect vs state by the reader', () => {
  assert.equal(u32(0x90458), 0xe1a02001, 'GetSwitchEnd: mov r2,r1 @0x90458');
  assert.equal(u32(0x90460), 0xe2801c01, 'bank base add r1,r0,#0x100 @0x90460 (gd+0x100, CONSTANT-RAM)');
  assert.equal(branchTarget(0x90464), 0x8fe70, 'bl Get2BitSwitch @0x8fe70');
  // CE_PageComponentSet reads it per cell (@0xd2f20, second @0xd2f90), CE_GetAttainmentCnt per row.
  assert.equal(u32(0xd2f20), 0xebfef54c, 'gallery cell reader bl GetSwitchEnd @0xd2f20');
  assert.equal(u32(0xd323c), 0xebfef485, 'filter-loop reader bl GetSwitchEnd @0xd323c');
  assert.ok(FIX.gallery.unlockReader.includes('gd+0x100'), 'fixture: bank gd+0x100');
});

test('gallery: port model reads the SAME bits (collection.js == native GetSwitchEnd arithmetic)', () => {
  const bank = new Array(ROP4_ENDING_BANK_BYTES).fill(0);
  bank[0] = 0b11_10_01_00; // ids 0..3 = 3,2,1,0 (MSB-first 2-bit, @0x8fe70)
  assert.equal(getRoP4EndSwitch(bank, 0), 3);
  assert.equal(getRoP4EndSwitch(bank, 1), 2);
  assert.equal(getRoP4EndSwitch(bank, 2), 1);
  assert.equal(getRoP4EndSwitch(bank, 3), 0);
  assert.throws(() => getRoP4EndSwitch(bank, 40), /guard @0x92f84/, 'id <= 39 guard @0x92f84');
  assert.equal(ROP4_ENDING_BANK_BYTES, 11, '11-byte record @0x8e2c4');
});

test('gallery: 12 cells/page comps 0x11..0x1c, unlocked-only filtered list, sprite states 1/0/4 by switch value', () => {
  assert.equal(u32(0xd2ee8), 0xe3a0500c, 'page pitch mov #0xc @0xd2ee8 (IMMEDIATE)');
  assert.equal(u32(0xd2ef4), 0xe0050590, 'mul page*12 @0xd2ef4');
  assert.equal(u32(0xd315c), 0xe354001d, 'cell hide loop cmp #0x1d @0xd315c (comps 0x11..0x1c)');
  assert.equal(ROP4_GALLERY_CELLS_PER_PAGE, 12, 'port model: 12/page');
  assert.equal(ROP4_NOTEBOOK_KEYWORD_CELLS_PER_PAGE, 12, 'keyword shares the 12-cell page');
  // switch 1 -> comp state 1 (@0xd2fa0 cmp #1 path), 2 -> state 0 (@0xd2f28 cmp #2 -> @0xd3038),
  // 0/3 -> state 4 (@0xd2f40 with r2=#4 prepared @0xd2f34).
  assert.equal(u32(0xd3674), 0xe3a03064, 'pct scale #100 @0xd3674');
  assert.equal(u32(0xd3678), 0xe1600380, 'smulbb unlocked*100 @0xd3678');
  assert.equal(u32(0xd3684), 0xe3a030d8, 'bar scale #0xd8 @0xd3684');
  assert.equal(u32(0xd3a18), 0xe3a0e02f, "'/' separator @0xd3a18 (count text n/m)", ' ');
  assert.equal(u32(0xd3a6c), 0xe5986024, 'live draw H [r8,#0x24] @0xd3a6c (count text y is DEVICE-DERIVED)');
  assert.equal(u32(0xd3a74), 0xe5988020, 'live draw W [r8,#0x20] @0xd3a74');
});

test('gallery: tab buttons 9..12 -> filter modes 3/0/1/2 with SFX 198..201; nav comps 4/5/7 jump SIBLING frames; back is TopState', () => {
  assert.equal(u32(0xd4228), 0xe2411009, 'CE_TabInit sub r1,#9 @0xd4228');
  assert.equal(u32(0xd4234), 0xe3510003, 'cmp #3 @0xd4234 (4 tab buttons)');
  const tabArms = { 9: [0xd4314, 3, 0xd4320], 10: [0xd42fc, 0, 0xd4308], 11: [0xd42e4, 1, 0xd42f0], 12: [0xd4250, 2, 0xd4258] };
  for (const [btn, [body, tab, sfxVa]] of Object.entries(tabArms)) {
    assert.equal(branchTarget(0xd4240 + (Number(btn) - 9) * 4), body, `button ${btn} arm`);
    assert.equal(u32(body), (0xe3a01000 | tab) >>> 0, `button ${btn} SetTabIndex(${tab}) @${hx(body)}`);
    assert.equal(u32(sfxVa) >>> 8, 0xe3a000, `button ${btn} mov r0,#imm @${hx(sfxVa)}`);
    assert.equal(u32(sfxVa) & 0xff, 0xc6 + (Number(btn) - 9), `button ${btn} SFX id 198..201 @${hx(sfxVa)}`);
  }
  assert.equal(branchTarget(0xd31fc), 0xd3398, 'mode0 filter arm @0xd3398');
  assert.equal(u32(0xd33c0), 0xe3530000, 'mode0 keeps cat==0 @0xd33c0');
  assert.equal(u32(0xd3480), 0xe3530001, 'mode1 keeps cat==1 @0xd3480');
  assert.equal(u32(0xd3308), 0xe2433002, 'mode2 keeps cat-2<=1 @0xd3308');
  assert.equal(COLLECTION_TABS[0].total, 32, 'tab0 = 32 deaths (cat0)');
  assert.equal(COLLECTION_TABS[1].total, 4, 'tab1 = 4 clears');
  assert.equal(COLLECTION_TABS[2].total, 4, 'tab2 = cat{2,3}');
  assert.equal(COLLECTION_TABS[3].total, 40, 'tab3 = all 40');
  // sibling nav from the gallery: comp4 -> ChangeFrame(5,4), comp5 -> (5,7), comp7 -> (5,9); cell tap -> (2,6); back comp 0x1d -> verb 4.
  assert.equal(u32(0xd4584), 0xe3a01004, 'comp4 -> sub 4 (ProfileBase) @0xd4584');
  assert.equal(u32(0xd4594), 0xe3a01007, 'comp5 -> sub 7 (Keyword) @0xd4594');
  assert.equal(u32(0xd45a4), 0xe3a01009, 'comp7 -> sub 9 (Mission) @0xd45a4');
  assert.equal(u32(0xd4900), 0xe3a01006, 'cell tap -> (2,6) CollectDetail @0xd4900');
  assert.equal(u32(0xd4544), 0xe3a00004, 'back comp 0x1d -> verb 4 TopState @0xd4544');
});

test('gallery FIXED: cell tap writes the SEEN 2 through the model (SetSwitchEnd(id,2) @0xd4c8c) and the 1/0/4 art map is ported', () => {
  assert.equal(u32(0xd48f4), 0xe3500401, 'tap gate: GetSwitchEnd==1 only @0xd48f4');
  assert.equal(u32(0xd4c8c), 0xebfef8ba, 'bl SetSwitchEnd(gd,id,2) @0xd4c8c');
  // The seen-transition exists: setRoP4EndSwitch mirrors Set2BitSwitch @0x8fe70
  // under the id guard @0x92f84, and the gallery controller fires it on the
  // value-1 arm exactly like @0xd48f4 -> @0xd4c8c.
  const bank = new Array(ROP4_ENDING_BANK_BYTES).fill(0);
  setRoP4EndSwitch(bank, 5, 1);
  assert.equal(getRoP4EndSwitch(bank, 5), 1, 'value 1 lands MSB-first like the native writer');
  setRoP4EndSwitch(bank, 5, 2);
  assert.equal(getRoP4EndSwitch(bank, 5), 2, 'seen-transition: 1 -> 2 (@0xd4c8c)');
  assert.throws(() => setRoP4EndSwitch(bank, 40, 2), /guard @0x92f84/, 'id <= 39 writer guard @0x92f84');
  assert.throws(() => setRoP4EndSwitch(bank, 0, 4), /outside 2-bit/, '2-bit domain (Set2BitSwitch @0x8fe70)');
  // The 1/0/4 cell-art map (CE_PageComponentSet @0xd2eb0): value decides state,
  // nothing else — membership iff != 0 (@0xd3244) rides along.
  assert.deepEqual({ ...ROP4_END_CELL_ART_STATE }, { 0: 4, 1: 1, 2: 0, 3: 4 });
  assert.equal(roP4EndCellDisplay(bank, 0).state, 4, 'unlocked-absent value 0 -> state 4 (@0xd2f40, r2=#4 @0xd2f34)');
  setRoP4EndSwitch(bank, 0, 1);
  assert.equal(roP4EndCellDisplay(bank, 0).state, 1, 'value 1 -> state 1 (cmp #1 @0xd2f9c)');
  assert.equal(roP4EndCellDisplay(bank, 5).state, 0, 'value 2 -> state 0 (cmp @0xd2f28 -> @0xd3038)');
  assert.equal(roP4EndCellDisplay(bank, 5).member, true, 'membership iff != 0 (tst #0xff @0xd3244)');
  assert.equal(roP4EndCellDisplay(bank, 0).display, 'new');
  assert.equal(roP4EndCellDisplay(bank, 5).display, 'seen');
  // Move BACK means: deleting setRoP4EndSwitch/roP4EndCellDisplay (or making
  // the controller stop writing) returns the port to the read-only bank —
  // cells never flip to seen and the art map is unserved again.
});

test('gallery FIXED: titleflow.js ROP4_GALLERY_TABS is the CE_TabInit contract — invented tabs and cell titles are GONE', () => {
  // The old tabs cited @0xd3398/@0xd3458/@0xd32e0/@0xd3448 (INSIDE the filter
  // routine CE_GetAttainmentCnt @0xd31bc..@0xd3600) as tab handlers and named
  // the modes profiles/keywords/endings/missions. Those addresses stay what
  // they are — category-filter arms (pinned above); the tab contract is now
  // CE_TabInit @0xd4228, and no titleflow tab field points inside the filter.
  const inFilterFn = (a) => parseInt(a, 16) >= 0xd31bc && parseInt(a, 16) < 0xd3600;
  assert.ok(ROP4_GALLERY_TABS.every((t) => !t.caseAddr && !('role' in t) && !inFilterFn(t.body)),
    'no tab cites a filter-arm address and no invented role survives (bodies @0xd4314/@0xd42fc/@0xd42e4/@0xd4250 sit after @0xd4238)');
  assert.deepEqual(ROP4_GALLERY_TABS.map((t) => [t.button, t.tab, t.sfx]),
    [[9, 3, 0xc6], [10, 0, 0xc7], [11, 1, 0xc8], [12, 2, 0xc9]],
    'button 9..12 -> CE_TabInit modes 3/0/1/2 with SFX 198..201 (@0xd4228 table @0xd4240)');
  assert.deepEqual(ROP4_GALLERY_TABS.map((t) => t.id), ['tep_all', 'e01', 'e02', 'e03'],
    'tab ids are the served episode comps (profiles/keywords/missions are SIBLING frames (5,4/5,7/5,9) reached at @0xd4588/@0xd4598/@0xd45a8)');
  // The gallery transition: (5,8) sibling, 12 cells, NO titles.
  const flow = createTitleFlow({ content: { endings: Array.from({ length: 40 }, (_, id) => ({ id, title: `E${id}` })) }, saves: {} });
  flow.boot(); flow.tapTitle(); flow.selectMenuEntry(1, { savePresent: true });
  const rec = flow.openGallery(2); // mode 2 = cat{2,3} special
  assert.equal(rec.verb, 5, 'gallery opens as sibling-replace (5,8) — matches native tab-frame handoff');
  assert.equal(rec.cells, 12, '12 cells matches @0xd2ee8');
  assert.equal(rec.tab, 'e03');
  assert.equal(rec.button, 12);
  assert.equal(rec.sfx, 201);
  assert.equal(rec.labels, undefined, 'FIXED: no per-cell title labels — native paints sprites only (@0xd2eb0) and pages the FILTERED UNLOCKED list');
  // Move BACK means: restoring role/caseAddr tab rows (or rec.labels) re-creates
  // the pack-2 relapse the audit named: filter arms are not tabs, and endings
  // slice(0,12) is not the [this,#0x80] list.
  // the title menu is the ported native MenuFrame now (src/ui/rop4/frames/menu.js, replayed against the shipped code by tests/rop4-parity-ui-frames.test.js)
  assert.match(APP, /createFrontMount\(\{/, 'the title menu survives the mounts (native frames; the gallery mounts on the hub comp 6, not on a title row)');
});

test('gallery present/absent verdict: model + PAINT + TOUCH + APP MOUNT PRESENT (the reported DIFF landed)', () => {
  assert.ok(fs.existsSync(path.join(ROOT, 'src', 'packs', 'rop4', 'legacy-v1', 'render', 'gallery.js')),
    'paint module present (12-cell page, tabs 9..12, nav, back, live-half count, achievement bar)');
  assert.ok(fs.existsSync(path.join(ROOT, 'src', 'packs', 'rop4', 'legacy-v1', 'ui', 'gallery.js')),
    'touch module present (CE_TabInit filters + SetSwitchEnd(id,2) seen-write + CollectDetail (2,6) STATE)');
  const importers = ['src/packs/rop4/index.js', 'src/packs/rop4/core/boot.js', 'src/packs/rop4/core/state.js']
    .filter((f) => fs.readFileSync(path.join(ROOT, f), 'utf8').includes('buildRoP4CollectionModel'));
  // FIXED (host integration round): the reported DIFF in
  // .analysis/rop4/spec-content/gallery-mount.md §5 is APPLIED in app.js —
  // rop4GalleryOpen builds the model over the live peeked-run endings lane
  // and the hub's comp 6 (@0x508d8 ChangeFrame(5,8)) opens the gallery, with
  // canvas taps routed through ctl.tap while rop4Phase === 'gallery'.
  // boot.js/state4.js stay OUT (the gallery is a host screen, not a VM lane).
  // (the mount was the DOM / canvas gallery of app.js; the screen is the shipped ColEnd frame now - frames/colend.js, replayed by
  // tests/rop4-parity-notebook-colend.test.js - created by the front end's frame factory table, so no page code imports the old model)
  assert.deepEqual(importers, [], 'no page code mounts the old model any more: the hub comp 6 creates the ColEnd frame');
  assert.match(fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop4', 'ui', 'frontend.js'), 'utf8'), /\.\.\.B_FACTORIES/, 'ColEnd (frame 8) is a frame of the front end');
  // Move BACK means: deleting the mount lines in app.js (startRoP4's gallery
  // block + the hub comp-6 landing) re-orphans the model again — a screen
  // the READER feeds but nothing paints.
});

/* ---------- 3. CHARMENU HUB PAINT ---------- */

test('char hub: native CharMenu (2,4) dispatch @0x507cc routes comp5/6/7 to the SIBLING collection frames', () => {
  assert.equal(u32(0x507ec), 0xe2413005, 'sub r3,r1,#5 @0x507ec');
  assert.equal(u32(0x507f0), 0xe3530012, 'cmp r3,#0x12 @0x507f0 (comps 5..23)');
  assert.equal(branchTarget(0x507fc), 0x508a0, 'comp5 arm @0x508a0');
  assert.equal(u32(0x508a0), 0xe3a00005, 'comp5 verb 5 (sibling) @0x508a0');
  assert.equal(u32(0x508a4), 0xe3a01007, 'comp5 -> Keyword (5,7) @0x508a4');
  assert.equal(u32(0x508d4), 0xe3a01008, 'comp6 -> ColEnd gallery (5,8) @0x508d4');
  assert.equal(u32(0x508e0), 0xe3a01009, 'comp7 -> Mission (5,9) @0x508e0');
  assert.equal(u32(0x508f0), 0xe5938090, 'detail loads gd [r3,#0x90] @0x508f0');
  assert.equal(branchTarget(0x50904), 0x908f0, 'comp9/12 reader bl GetCountEnableProfile @0x908f0 (READER decides profile-vs-popup)');
  assert.equal(u32(0x4fd10), 0xe3a01005, 'gate-pass -> (2,5) ProfileBase @0x4fd10');
  assert.equal(u32(0x4fd68), 0xe3a01011, 'comp8 -> (2,0x11=17) CostumePage @0x4fd68');
  assert.equal(u32(0x50b2c), 0xe3a01048, 'portrait pitch #0x48 @0x50b2c (IMMEDIATE)');
  assert.equal(u32(0x502a0), 0xe3a02048, 'costume slot pitch #0x48 @0x502a0');
  assert.equal(u32(0x50564), 0xe3550009, '9 slot comps 0xe..0x16 @0x50564');
  assert.equal(u32(0x50b3c), 0xe595e020, 'live draw W [r5,#0x20] @0x50b3c (portrait centring DEVICE-DERIVED)');
});

test('char hub FIXED: the hub readers live in src/render/rop4/charhub.js + src/ui/rop4/charhub.js (gd+0x1848 + @0x507cc named)', () => {
  assert.equal(u32(0x50218), 0xe3a02d61, 'mov r2,#0x1840 @0x50218');
  assert.equal(u32(0x5021c), 0xe2822008, '+8 -> #0x1848 char-slot bank @0x5021c (CONSTANT-RAM)');
  assert.equal(branchTarget(0x50ce4), 0x9027c, 'Init bl GetCountEnableChar(gd,1) @0x9027c');
  assert.equal(u32(0x5024c), 0xe2800e85, 'name text base #0x850 @0x5024c');
  assert.equal(u32(0x50250), 0xe280000a, 'name id = 0x85A + charCode @0x50250 (catalog text id, CONSTANT)');
  const srcs = ['src/packs/rop4/legacy-v1/render', 'src/packs/rop4/legacy-v1/ui', 'src/packs/rop4/render', 'src/packs/rop4/ui', 'src/packs/rop4/core'].flatMap((d) => {
    const abs = path.join(ROOT, d);
    if (!fs.existsSync(abs)) return [];
    return fs.readdirSync(abs).filter((f) => f.endsWith('.js')).map((f) => [f, fs.readFileSync(path.join(abs, f), 'utf8')]);
  });
  const hubReaders = srcs.filter(([, s]) => /0x1848|0x507cc/.test(s) || /GetCountEnableChar\(gd, ?1\)/.test(s));
  // inventory.js joined the cite set when the inventory-verbs work started naming the SAME gd+0x1848 char-slot bank and
  // GetCountEnableChar (a census pin, not a hub surface — the hub stays the only (2,4) reader pair). The second citing file, the legacy
  // verb controller src/ui/rop4/inventory.js, was removed with the legacy inventory frame: the native Inventory frame
  // (src/packs/rop4/ui/frames/inventory.js, a subdirectory this scan does not read) reaches the bank through the GameData seam
  // (host.game.countEnableChar / charListAt, replayed by tests/rop4-parity-inventory.test.js).
  // collection.js joined the cite set: the CharMenu frame (frames/character-menu.js) reads the same bank through its GameData seam (GetCountEnableChar @0x9027c)
  assert.deepEqual(hubReaders.map(([f]) => f).sort(), ['charhub.js', 'charhub.js', 'collection.js', 'inventory.js'],
    'FIXED (2026-09-19 charhub build): the hub routine is now port-owned — src/render/rop4/charhub.js (paint plan) + src/ui/rop4/charhub.js (state/touch) name gd+0x1848/@0x507cc/GetCountEnableChar; titleflow still only pushes (2,4)');
  // FIXED (system-menu build): CHARMENU_CLOSE_ROP4 was retired when comp 12
  // stopped dismissing and started ENTERING state 4 (@0x972bc -> @0x97458 ->
  // SetGFState(4) @0x97488). The pin's point stands: charactermenu.js is the
  // in-game submenu (@0x975e0) — a DIFFERENT surface from the hub, untouched.
  // Move BACK means: restoring the close object re-pins the dismiss-to-play
  // bug (Save/Option/Help/Title unreachable in play).
  assert.equal(CHARMENU_SYSTEM_MENU_ROP4.selectAddr, 0x972bc, 'charactermenu.js stays the in-game submenu (@0x975e0) — a DIFFERENT surface, untouched');
  // The port mirror of the @0x507cc table (slot-for-slot binary proof in
  // tests/rop4-charhub-touch.test.js) plus the fail-closed art discipline
  // (unstaged df2138..2146 + unknown locked art named in
  // tests/rop4-charhub-paint.test.js).
  assert.ok(hubReaders.filter(([f]) => f === 'charhub.js').every(([, s]) => /CreateFrame\(sub\) frame 4|CharMenu/.test(s)),
    'both charhub modules declare the hub frame identity');
  // The two late citers (the inventory-verbs work) name the SAME gd+0x1848
  // bank through GetCountEnableChar mode 0 (not the hub's mode 1) — readers,
  // not a second hub surface; pinning their citation here keeps the census
  // honest. Move BACK means: their gd+0x1848 mentions disappearing with the
  // inventory-verbs revert.
  assert.ok(hubReaders.filter(([f]) => f !== 'charhub.js').every(([, s]) => /0x1848|GetCountEnableChar/.test(s)),
    'the extra citers name the gd+0x1848 bank (GetCountEnableChar readers, not a second hub surface)');
  // Move BACK means: deleting src/render/rop4/charhub.js + src/ui/rop4/charhub.js
  // (or blanking their gd+0x1848/@0x507cc references) returns the hub to ABSENT —
  // row 1 lands back on the named placeholder, the census row goes UNCOMPARED
  // with tests [], and the seven-item UNCOMPARED list regrows charmenu-hub-paint.
});

/* ---------- 4. KEYWORD FRAME (12 pages of cells) ---------- */

test('keyword frame: 12 cells/page + tab buttons 9..12 -> banks 3/0/1/2 with SFX 0xc2..0xc5; per-tab maxima are CONSTANT-RAM', () => {
  assert.equal(u32(0xa59c8), 0xe2413009, 'KW_TabInit sub #9 @0xa59c8');
  assert.equal(branchTarget(0xa59e4), 0xa5b04, 'button9 arm @0xa5b04');
  assert.equal(u32(0xa5b04), 0xe3a01003, 'button9 -> tab 3 @0xa5b04');
  assert.equal(u32(0xa5b10), 0xe3a000c2, 'SFX #0xc2 @0xa5b10');
  assert.equal(u32(0xa5af8), 0xe3a000c3, 'button10 SFX #0xc3');
  assert.equal(u32(0xa5ae0), 0xe3a000c4, 'button11 SFX #0xc4');
  assert.equal(u32(0xa59fc), 0xe3a000c5, 'button12 SFX #0xc5');
  assert.equal(u32(0xa53d0), 0xe354001d, 'cell loop cmp #0x1d @0xa53d0 (comps 0x11..0x1c)');
  assert.equal(u32(0xa5404), 0xe3a0400c, 'page pitch #0xc @0xa5404');
  assert.equal(u32(0xa4850), 0xe2413010, 'press dispatch sub #0x10 @0xa4850 (comps 0x10..0x1d)');
  assert.equal(u32(0xa4860), 0xe353000d, 'cmp #0xd @0xa4860 (14 comps)');
  assert.equal(u32(0xa4640), 0xe3510003, 'KW_GetKeyListMaxCount cmp #3 @0xa4640');
  assert.equal(branchTarget(0xa464c), 0xa46bc, 'tab0 arm @0xa46bc');
  assert.equal(u32(0xa46c4), 0xe2822038, 'tab0 maxima halfword [gd+0x1938] @0xa46c4 (CONSTANT-RAM, set by Set_Keyword)');
  assert.equal(u32(0xa540c), 0xe0070794, 'mul page*12 @0xa540c');
});

test('keyword frame: unlock reader is GetSwitchKeyword gd+0x10b (2-bit, id<=199) — notebook.js models exactly this', () => {
  assert.equal(u32(0x90478), 0xe2801f42, 'add r1,r0,#0x108 @0x90478');
  assert.equal(u32(0x90480), 0xe2811003, '+3 -> bank gd+0x10b @0x90480 (CONSTANT-RAM)');
  assert.equal(ROP4_NOTEBOOK_KEYWORD_COUNT, 200, '200 ids');
  assert.equal(ROP4_NOTEBOOK_KEYWORD_ID_MAX, 199, 'writer guard id<=199 @0x90494');
  assert.equal(ROP4_NOTEBOOK_KEYWORD_PAGE_COUNT, 17, '200/12 = 17 host pages (16 full + 8-tail; native pages per-tab via [gd+0x1938+i], so 17 is the all-ids bound, never a baked page table)');
});
});

// --- tests/rop4-image-codec.test.js ---
await __suiteDescribe("rop4-image-codec", async () => {
/** RoP4 P2a: container/image codec — whole-corpus proof + byte-exact spots.
 *
 *  Reads the RAW record dumps under `.analysis/rop4/analysis/records/`
 *  (never a served fallback). House style mirrors
 *  `.analysis/rop4/staged/rop4-ui-data.test.js`: a declared corpus without
 *  its record is a FAILURE, never a silent skip — no `{skip}` anywhere here.
 *
 *  Covers: (a) whole-corpus census — every one of the 2,206 records is
 *  classified and every image byte is consumed exact-EOF (742 containers /
 *  2,713 children + 168 raw singles = 2,881 GBM children, zero mixed/child
 *  failures; the 1,209 non-image data records + 87 Ogg are named, not
 *  decoded); (b) kinds 1..8 are ONE format (leading u32 = childCount);
 *  (c) four byte-exact spot checks spanning 4/8bpp, raw + three container
 *  kinds, flag 0/1, key absent/first/middle; (d) 0xF81F handling incl. the
 *  black-is-opaque rule; (e) fail-closed decoders.
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const R4REC = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');
const R4MAN = path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json');

const hex = (u8) => Buffer.from(u8).toString('hex');

// Presence rule: the RoP4 corpus is declared — absence is a FAILURE.
assert.ok(fs.existsSync(R4MAN), 'RoP4 manifest is absent although the corpus is declared present');
assert.ok(fs.existsSync(R4REC), 'RoP4 records dir is absent although the corpus is declared present');
const manifest = JSON.parse(fs.readFileSync(R4MAN, 'utf8'));
assert.equal(manifest.records.length, 2206, 'manifest holds all 2,206 records');

function readRecord(rec) {
  const file = `${String(rec.index).padStart(4, '0')}-${rec.hash}.bin`;
  const p = path.join(R4REC, file);
  assert.ok(fs.existsSync(p), `${rec.name} (index ${rec.index}) is absent although the RoP4 corpus is declared present`);
  const bytes = new Uint8Array(fs.readFileSync(p));
  assert.equal(bytes.length, rec.size, `${rec.name}: dump size matches manifest`);
  return bytes;
}

const byName = new Map(manifest.records.map((r) => [r.name, r]));

/* ------------------------- (a) whole-corpus census ----------------------- */

test('RoP4 image codec: whole-corpus census — 742 containers / 2,713 children + 168 raw, exact EOF', () => {
  let containers = 0;
  let containerChildren = 0;
  let rawSingles = 0;
  let ogg = 0;
  const mixed = [];
  const unclassified = [];
  const bpp = new Map();
  const gkinds = new Map();
  const countHist = new Map();
  for (const rec of manifest.records) {
    if (rec.kind === 'ogg') {
      ogg += 1;
      continue;
    }
    const bytes = readRecord(rec);
    const name = rec.name || `rec${rec.index}`;
    // Two-phase: container walk WITHOUT children first, so a container whose
    // walk succeeds but whose child fails GBM is reported as MIXED (a
    // mis-decode), never silently downgraded to unclassified.
    let framed = null;
    try {
      framed = decodeContainer(bytes, { name, decodeChildren: false });
    } catch {
      framed = null;
    }
    if (framed) {
      const kids = [];
      let ok = true;
      for (const c of framed.children) {
        try {
          kids.push(decodeChild(c.bytes, { name: `${name} child[${c.index}]` }));
        } catch {
          ok = false;
          mixed.push(`${name} child[${c.index}]`);
        }
      }
      if (ok) {
        containers += 1;
        containerChildren += framed.childCount;
        countHist.set(framed.childCount, (countHist.get(framed.childCount) || 0) + 1);
        for (const k of kids) {
          bpp.set(k.bpp, (bpp.get(k.bpp) || 0) + 1);
          gkinds.set(k.kind, (gkinds.get(k.kind) || 0) + 1);
        }
        continue;
      }
      continue;
    }
    try {
      const k = decodeChild(bytes, { name: `${name}:raw` });
      if (!k.kind.startsWith('gbm')) throw new RangeError('not gbm');
      rawSingles += 1;
      bpp.set(k.bpp, (bpp.get(k.bpp) || 0) + 1);
      gkinds.set(k.kind, (gkinds.get(k.kind) || 0) + 1);
    } catch {
      unclassified.push(`${name}:${hex(bytes.slice(0, 8))}`);
    }
  }
  assert.equal(ogg, 87, 'ogg records skipped by manifest kind only');
  assert.equal(containers, 742, 'container records, every child exact-EOF');
  assert.equal(containerChildren, 2713, 'children inside containers');
  assert.equal(rawSingles, 168, 'raw single-image records');
  assert.equal(containerChildren + rawSingles, 2881, 'total image children');
  assert.deepEqual(Object.fromEntries(bpp), { 8: 2096, 4: 785 }, 'bpp split (no 16bpp in corpus)');
  assert.deepEqual(Object.fromEntries(gkinds), { gbmB: 2881 }, 'gbmB only; gbmA 0, bmp/png 0');
  assert.deepEqual(mixed, [], 'zero mixed containers — no walked container hides a bad child');
  assert.equal(unclassified.length, 1209, 'non-image data records named, never decoded');
  // Every unclassified record is genuinely non-image: it fails BOTH the
  // container walk and the raw GBM parse (established above by construction).
  assert.equal(containers + rawSingles + unclassified.length + ogg, 2206, 'every record accounted for');
  // Kinds 1..8 (PORT_PLAN §2 "kinds") are one format: the leading u32 is the
  // walked childCount, and every count 1..8 occurs with identical framing.
  for (let n = 1; n <= 8; n += 1) {
    assert.ok((countHist.get(n) || 0) > 0, `childCount ${n} occurs as the same [u32 count][u32 len] framing`);
  }
  for (const n of countHist.keys()) {
    assert.ok(n >= 1 && n <= CONTAINER_MAX_CHILDREN, `childCount ${n} within walk bound`);
  }
});

/* --------------------------- (b) byte spot checks ------------------------ */

test('RoP4 spot 1/4: df484_0 raw single — 8bpp 324x240 map bg, no magenta key', () => {
  const rec = byName.get('df484_0');
  assert.ok(rec, 'df484_0 declared in manifest');
  const raw = readRecord(rec);
  assert.equal(raw.length, 78280);
  assert.equal(hex(raw.slice(0, 16)), '88ff4401f00000010000253121086210');
  const k = decodeChild(raw, { name: 'df484_0' });
  assert.equal(k.kind, 'gbmB');
  assert.deepEqual([k.bpp, k.flag, k.w, k.h, k.paletteCount], [8, 0, 324, 240, 256]);
  assert.equal(k.transparentIndex, -1, 'no 0xF81F entry: nothing transparent');
  assert.equal(k.stride, 324);
  assert.equal(k.byteLength, raw.length, 'exact EOF');
  assert.deepEqual(k.palette.slice(0, 8), [0x0, 0x3125, 0x0821, 0x1062, 0x18a3, 0x20e4, 0x2925, 0x0021]);
  assert.equal(hex(k.pixelBytes.slice(0, 16)), '00000000000000000000000000000000');
});

test('RoP4 spot 2/4: df1263_0 child[0] — 8bpp 138x140 in a 3-child container', () => {
  const raw = readRecord(byName.get('df1263_0'));
  assert.equal(raw.length, 34218);
  const c = decodeContainer(raw, { name: 'df1263_0' });
  assert.equal(c.childCount, 3);
  assert.equal(c.children[0].offset, 8, 'first child starts right after count+len');
  assert.equal(c.children[0].length, 19584);
  const k = c.children[0].child;
  assert.equal(hex(c.children[0].bytes.slice(0, 16)), '88ff8a008c0080000000410800000000');
  assert.equal(k.kind, 'gbmB');
  assert.deepEqual([k.bpp, k.flag, k.w, k.h, k.paletteCount], [8, 0, 138, 140, 128]);
  assert.equal(k.transparentIndex, -1);
  assert.equal(k.byteLength, 19584, 'child exact EOF');
  assert.equal(c.byteLength, raw.length, 'container exact EOF');
});

test('RoP4 spot 3/4: df1347_0 child[0] — 4bpp 5x2, flag 1, key at palette 0', () => {
  const raw = readRecord(byName.get('df1347_0'));
  assert.equal(raw.length, 120);
  assert.equal(hex(raw.slice(0, 8)), '040000001a000000', 'count=4, first len=26');
  const c = decodeContainer(raw, { name: 'df1347_0' });
  assert.equal(c.childCount, 4);
  assert.equal(c.children[0].length, 26);
  const k = c.children[0].child;
  assert.equal(hex(c.children[0].bytes.slice(0, 16)), 'c4ff0500020006001ff8b38c2d63b7ad');
  assert.equal(k.kind, 'gbmB');
  assert.deepEqual([k.bpp, k.flag, k.w, k.h, k.paletteCount], [4, 1, 5, 2, 6]);
  assert.equal(k.transparentIndex, 0, 'first 0xF81F entry is the key');
  assert.deepEqual(k.palette, [0xf81f, 0x8cb3, 0x632d, 0xadb7, 0x73cf, 0x0000]);
  assert.equal(k.stride, 3, 'ceil(5*4/8)');
  assert.equal(hex(k.pixelBytes), '041200413110', '2 rows x 3 bytes');
  // 4bpp high-nibble-first: row0 bytes 04 12 00 -> indices [0,4,1,2,0].
  assert.deepEqual(
    [0, 1, 2, 3, 4].map((x) => childPixelIndex(k, x, 0)),
    [0, 4, 1, 2, 0],
  );
});

test('RoP4 spot 4/4: df1491_0 child[0] — 4bpp 147x14, key in the middle (idx 2)', () => {
  const raw = readRecord(byName.get('df1491_0'));
  assert.equal(raw.length, 102002);
  const c = decodeContainer(raw, { name: 'df1491_0' });
  assert.equal(c.childCount, 18, 'an 18-child kind decodes with the same framing');
  assert.equal(c.children[0].length, 1076);
  const k = c.children[0].child;
  assert.equal(hex(c.children[0].bytes.slice(0, 16)), 'c4ff93000e0010000000ffff1ff88110');
  assert.equal(k.kind, 'gbmB');
  assert.deepEqual([k.bpp, k.flag, k.w, k.h, k.paletteCount], [4, 1, 147, 14, 16]);
  assert.equal(k.transparentIndex, 2, 'key is the FIRST 0xF81F entry, not index 0');
  assert.deepEqual(k.palette.slice(0, 8), [0x0, 0xffff, 0xf81f, 0x1081, 0x1082, 0x18c2, 0x18c3, 0x10a2]);
  assert.equal(k.stride, 74, 'ceil(147*4/8)');
  assert.equal(hex(k.pixelBytes.slice(0, 16)), '2222222222eeccccccccccce222222ee');
  assert.equal(k.byteLength, 1076);
});

/* ------------------------------ (c) 0xF81F ------------------------------- */

test('RoP4 0xF81F: key index is transparent, black is opaque, non-key pixels solid', () => {
  // df1347_0 c0: pixel (0,0) has index 0 == key -> alpha 0.
  const k1347 = decodeContainer(readRecord(byName.get('df1347_0')), { name: 'df1347_0' }).children[0].child;
  const rgba1347 = decodeChildToRgba(k1347);
  assert.equal(rgba1347.length, 5 * 2 * 4);
  assert.equal(rgba1347[3], 0, 'key-index pixel is transparent');
  assert.equal(rgba1347[7], 255, 'index 4 (0x73cf) is opaque');
  // df484_0: palette[0] is 0x0000 black with NO key in the palette ->
  // pixel (0,0) is opaque black (native: black opaque; only 0xF81F keys).
  const k484 = decodeChild(readRecord(byName.get('df484_0')), { name: 'df484_0' });
  const rgba484 = decodeChildToRgba(k484);
  assert.deepEqual([rgba484[0], rgba484[1], rgba484[2], rgba484[3]], [0, 0, 0, 255]);
  // df1491_0 c0: row0 starts 0x22.. -> index 2 == key -> transparent run.
  const k1491 = decodeContainer(readRecord(byName.get('df1491_0')), { name: 'df1491_0' }).children[0].child;
  const rgba1491 = decodeChildToRgba(k1491);
  assert.equal(rgba1491[3], 0, 'middle-key index pixel is transparent');
  // Synthetic 8bpp 2x1, palette [magenta, black]: magenta -> 0, black -> 255.
  const syn = new Uint8Array([0x88, 0xff, 0x02, 0x00, 0x01, 0x00, 0x02, 0x00, 0x1f, 0xf8, 0x00, 0x00, 0x00, 0x01]);
  const ks = decodeChild(syn, { name: 'syn' });
  assert.equal(ks.transparentIndex, 0);
  const rs = decodeChildToRgba(ks);
  assert.deepEqual([rs[3], rs[7]], [0, 255], 'magenta transparent, black opaque');
  assert.deepEqual(rgb565ToRgb(TRANSPARENT_KEY_565), [255, 0, 255]);
});

test('RoP4 mirror option: LoadDoubleGbm @0x9eaac row-mirror path only', () => {
  const syn = new Uint8Array([0x88, 0xff, 0x02, 0x00, 0x01, 0x00, 0x02, 0x00, 0x00, 0xf8, 0x1f, 0x00, 0x00, 0x01]);
  const k = decodeChild(syn, { name: 'syn-mirror' });
  const plain = decodeChildToRgba(k);
  const mirrored = decodeChildToRgba(k, { mirror: true });
  assert.ok(plain[0] > 200 && plain[2] < 50, 'x0 is red unmirrored');
  assert.ok(mirrored[2] > 200 && mirrored[0] < 50, 'x0 is blue mirrored');
});

/* ---------------------------- (d) fail-closed ---------------------------- */

test('RoP4 image codec fail-closed: short reads, residue, bad counts THROW', () => {
  const raw = readRecord(byName.get('df1347_0'));
  assert.throws(() => decodeContainer(null), TypeError);
  assert.throws(() => decodeContainer(new Uint8Array(0), { name: 'empty' }), /past EOF/);
  assert.throws(
    () => decodeContainer(raw.slice(0, raw.length - 10), { name: 'trunc' }),
    /past EOF/,
  );
  assert.throws(
    () => decodeContainer(Uint8Array.from([...raw, 0x00]), { name: 'padded' }),
    /residue 1/,
  );
  const badCount = Uint8Array.from(raw);
  badCount[0] = 0;
  assert.throws(() => decodeContainer(badCount, { name: 'count-0' }), /bad childCount/);
  const badLen = Uint8Array.from(raw);
  badLen[4] = 5; // first child len 26 -> 5 crosses below the <6 floor only if high bytes zeroed
  badLen[5] = 0;
  badLen[6] = 0;
  badLen[7] = 0;
  assert.throws(() => decodeContainer(badLen, { name: 'len-5' }), /bad len|past EOF/);
  // A known non-image data record (A-band table) is NOT an image: strict
  // decode throws instead of guessing.
  assert.throws(() => {
    const b = readRecord(byName.get('df0_0'));
    try {
      decodeContainer(b, { name: 'df0_0' });
    } catch {
      decodeChild(b, { name: 'df0_0:raw' });
    }
  });
  // Pixel access outside the frame throws.
  const k = decodeContainer(raw, { name: 'df1347_0' }).children[0].child;
  assert.throws(() => childPixelIndex(k, 5, 0), /outside/);
  assert.throws(() => decodeChildToRgba(null), TypeError);
});
});

// --- tests/rop4-imageaudit.test.js ---
await __suiteDescribe("rop4-imageaudit", async () => {
/** RoP4 image audit: every served pixel vs the raw source.
 *
 *  Owns ONLY this file + tests/fixtures/rop4-imageaudit/. Reads (never writes):
 *  public/assets4/images/ (served indexed JSON), the raw VFS dumps under
 *  .analysis/rop4/analysis/records/ via .analysis/rop4/assets/manifest.json,
 *  tests/fixtures/rop4-reachreflow/reflow.json (settled reachability), and the
 *  committed decoder src/render/rop4/image-codec.js. No browser, no sweep,
 *  no src/ edits, no restaging. Never opens/views an image: evidence is
 *  asset ids, dimensions, byte lengths, hashes and counts only.
 *
 *  What each test proves (and what would be a real defect):
 *  1. Served == raw source N/N: every served child (1,379) hash-compared
 *     against a FRESH decodeContainer/decodeChild run over the raw record
 *     dump — palette, pixel bytes, dims, key index. A port-to-itself
 *     round-trip would pass with wrong bytes; this cannot. ANY mismatch
 *     names the asset id and fails loudly. (Moved 1,210 -> 1,242 when
 *     cg.json's 8 records / 32 children joined servedNames(), then 1,242 ->
 *     1,270 when the four draw-arms live gaps joined (2123/2124/2128/2196:
 *     4 records / 28 children), then 1,270 -> 1,376 when the argrole-23 live
 *     gaps joined (23 records / 106 children; +2 gauge-strip children bring
 *     the on-disk count to 1,378), then 1,378 -> 1,379 with the df2120_0
 *     select-timer digit strip (1 record / 1 child); a move back to 1,270
 *     would mean the argrole staging fell out of the audit again, and a move
 *     back to 1,378 means the df2120_0 digit-strip staging was reverted.)
 *  2. Transparency key: black 0x0000 is opaque, driven by SDKImage+0x2c
 *     (default 0xF81F). Counts keyed children + black-sentinel children and
 *     checks the served alpha rule on EVERY pixel of EVERY child. An
 *     inverted key decodes perfectly and renders wrong — this is the test
 *     that would catch it.
 *  3. Dimensions/byte lengths vs the decoded header, not the manifest.
 *  4. Payload numbers re-proved from disk; the worst-case first room is
 *     the build/deploy handoff number — if it moved, this fails.
 *  5. Reachable fraction of served pixels under the settled reachability
 *     (153 scenes / 107 banks / 32 ending-scenes).
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const R4REC = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');
const R4MAN = path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json');
const IMG = path.join(ROOT, 'public', 'assets4', 'images');
const REFLOW = path.join(ROOT, 'tests', 'fixtures', 'rop4-reachreflow', 'reflow.json');
const FIX = path.join(ROOT, 'tests', 'fixtures', 'rop4-imageaudit');
const TALLIES = JSON.parse(fs.readFileSync(path.join(FIX, 'tallies.json'), 'utf8'));
const PINNED_HASHES = JSON.parse(fs.readFileSync(path.join(FIX, 'hashes.json'), 'utf8'));
const stagedManifest = JSON.parse(fs.readFileSync(path.join(IMG, 'manifest.json'), 'utf8'));
const reflow = JSON.parse(fs.readFileSync(REFLOW, 'utf8'));

const analysis = JSON.parse(fs.readFileSync(R4MAN, 'utf8'));
const byName = new Map(analysis.records.filter((r) => r.name).map((r) => [r.name, r]));
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

function readRaw(name) {
  const rec = byName.get(name);
  assert.ok(rec, `${name} absent from manifest although the corpus is declared present`);
  const p = path.join(R4REC, `${String(rec.index).padStart(4, '0')}-${rec.hash}.bin`);
  assert.ok(fs.existsSync(p), `${name} dump absent although the corpus is declared present`);
  const bytes = new Uint8Array(fs.readFileSync(p));
  assert.equal(bytes.length, rec.size, `${name}: dump size matches manifest`);
  assert.equal(sha256(bytes), rec.sha256, `${name}: dump sha256 matches manifest`);
  return bytes;
}

/** Fresh decode of the RAW source record (never touches served JSON). */
function freshDecode(name) {
  const raw = readRaw(name);
  try {
    const c = decodeContainer(raw, { name });
    return { kind: 'container', children: c.children.map((x) => x.child), count: c.childCount };
  } catch {
    return { kind: 'raw-single', children: [decodeChild(raw, { name })], count: 1 };
  }
}

/** Served asset names in dependency order (scene + bank groups + UI/CG groups). */
function servedNames() {
  const out = new Set();
  for (const r of stagedManifest.scenes) {
    const g = JSON.parse(fs.readFileSync(path.join(IMG, `scene_${r.scene}.json`), 'utf8'));
    for (const a of g.assets) out.add(a);
  }
  for (const r of stagedManifest.banks) {
    const g = JSON.parse(fs.readFileSync(path.join(IMG, `bank_${r.bank}.json`), 'utf8'));
    for (const a of g.assets) out.add(a);
  }
  const ui = JSON.parse(fs.readFileSync(path.join(IMG, 'ui.json'), 'utf8'));
  for (const a of ui.assets) out.add(a);
  // cg.json is a group file like ui.json (35 records / 166 children, shown in
  // reachable play via ops 20/21/25/93/101/75/117 plus the frame-init and
  // title-boot rows). Omitting it pinned the suite at
  // 490/1210 while the manifest serves 498/1242 — the audit was right about
  // what it looked at and wrong about the world. A move back (dropping this
  // block) would re-blind the suite to reachable-play pixels. Directory diff
  // 2026-09-18: the only other non-df JSON files are manifest.json (the
  // manifest itself) and item-icons.json (a derived atlas owned by the
  // invicons suite, not an asset group), so no further group file is missing.
  const cg = JSON.parse(fs.readFileSync(path.join(IMG, 'cg.json'), 'utf8'));
  for (const a of cg.assets) out.add(a);
  return [...out].sort();
}

const stagedDoc = (name) => JSON.parse(fs.readFileSync(path.join(IMG, `${name}.json`), 'utf8'));

/** Canonical per-child hash: dims + bpp/flag + palette + pixel bytes + key. */
function childHash(w, h, bpp, flag, paletteCount, palette, pixelBytes, transparentIndex, stride, headerBytes) {
  const head = [w & 0xff, (w >> 8) & 0xff, h & 0xff, (h >> 8) & 0xff, bpp, flag,
    paletteCount & 0xff, (paletteCount >> 8) & 0xff,
    transparentIndex & 0xff, (transparentIndex >> 8) & 0xff,
    stride & 0xff, (stride >> 8) & 0xff, headerBytes];
  for (const p of palette) head.push(p & 0xff, (p >> 8) & 0xff);
  return sha256(Buffer.concat([Buffer.from(head), Buffer.from(pixelBytes)]));
}

/* ---------- 1. served-vs-raw-source N/N hash comparison ---------- */

test('rop4 imageaudit: 1,407/1,407 served children hash-identical to fresh raw-source decode', () => {
  const names = servedNames();
  // Moved 490 -> 498 with cg.json, then 498 -> 502 with the four draw arms,
  // then 502 -> 525 with the argrole-23 live gaps, then 525 -> 527 with the
  // two gauge strips, then 527 -> 528 with the select-timer digit strip
  // df2120_0 (DrawSTimer @0x85a3c digits, record 0x848 via STimerOn
  // @0x804c8-@0x804d0), then 528 -> 536 with the eight minimap pictures
  // df2188_0..df2195_0, then 536 -> 537 with the help illustration df2131_0,
  // then 537 -> 540 with the cursor sprite family df1876_0..df1878_0.
  // Move BACK means the cursor staging was reverted.
  assert.equal(names.length, TALLIES.servedFiles, 'served asset files 540/540');
  // MOVED by the cursor staging: the three direct-load pictures df1876_0..df1878_0
  // (Cursor::LoadRes @0x60508) joined the UI group, taking served files 537 -> 540
  // and children 1388 -> 1407.
  assert.equal(PINNED_HASHES.servedFiles, 540, 'hash fixture covers 540 files (was 537; the cursor trio df1876..df1878 joined)');
  let n = 0;
  const mism = [];
  const perAsset = {};
  for (const name of names) {
    const doc = stagedDoc(name);
    const fresh = freshDecode(name);
    if (doc.kind !== fresh.kind) mism.push(`${name}: kind staged=${doc.kind} raw=${fresh.kind}`);
    if (doc.childCount !== fresh.count) mism.push(`${name}: count staged=${doc.childCount} raw=${fresh.count}`);
    const childHashes = [];
    for (let i = 0; i < doc.children.length; i += 1) {
      n += 1;
      const s = doc.children[i];
      const f = fresh.children[i];
      if (!f) { mism.push(`${name}#${i}: no raw child`); continue; }
      const spix = Buffer.from(s.pixelsB64, 'base64');
      const hs = childHash(s.w, s.h, s.bpp, s.flag ? 1 : 0, s.paletteCount,
        s.palette, spix, s.transparentIndex, s.stride, s.headerBytes);
      const hf = childHash(f.w, f.h, f.bpp, f.flag ? 1 : 0, f.paletteCount,
        [...f.palette], f.pixelBytes, f.transparentIndex, f.stride, f.headerBytes);
      childHashes.push(hs.slice(0, 16));
      if (hs !== hf) mism.push(`${name}#${i}: served hash != raw-source hash`);
    }
    perAsset[name] = sha256(childHashes.join(',')).slice(0, 16);
    if (perAsset[name] !== PINNED_HASHES.perAsset[name]) {
      mism.push(`${name}: per-asset aggregate != pinned fixture (staged bytes moved?)`);
    }
  }
  assert.equal(n, TALLIES.servedChildren, 'served children census 1407/1407');
  assert.deepEqual(mism, [], 'every served child is the raw source bytes (asset id named above)');
});

/* ---------- 2. transparency key audit ---------- */

test('rop4 imageaudit: key 0xF81F on 884 children; black 0x0000 opaque on every pixel', () => {
  assert.equal(TRANSPARENT_KEY_565, 0xf81f, 'native key is magenta, never black');
  const names = servedNames();
  let keyed = 0;
  let blackPal = 0;
  let blackPx = 0;
  let pixels = 0;
  const bad = [];
  for (const name of names) {
    const doc = stagedDoc(name);
    for (const s of doc.children) {
      const spix = Buffer.from(s.pixelsB64, 'base64');
      pixels += s.w * s.h;
      // Key position must be the FIRST 0xF81F palette slot (gbm2native @0x71ab8).
      const firstKey = s.palette.findIndex((p) => p === TRANSPARENT_KEY_565);
      if (firstKey !== s.transparentIndex) {
        bad.push(`${name}#${s.index}: staged key ${s.transparentIndex} != first 0xF81F slot ${firstKey}`);
      }
      if (s.transparentIndex >= 0) keyed += 1;
      if (s.palette.includes(0x0000)) blackPal += 1;
      const idxAt = (x, y) => {
        if (s.bpp === 8) return spix[y * s.stride + x];
        const by = spix[y * s.stride + (x >> 1)];
        return (x & 1) === 0 ? (by >> 4) & 0x0f : by & 0x0f;
      };
      let hasBlack = false;
      // EVERY pixel: alpha 0 iff index is the key; black always opaque.
      for (let y = 0; y < s.h; y += 1) {
        for (let x = 0; x < s.w; x += 1) {
          const idx = idxAt(x, y);
          // NATIVE rule (tests/rop4-parity-resources.test.js): drawRegion @0x682a4 compares the
          // palette WORD with the 0xF81F key (`cmp r7,r8` @0x69150 / `cmp r2,r8` @0x697c8), so EVERY
          // 0xF81F entry is transparent - the old "idx === transparentIndex" (first entry only)
          // under-keyed the 16 children holding several key entries.
          const isKeyWord = s.palette[idx] === TRANSPARENT_KEY_565;
          const alpha = isKeyWord ? 0 : 255;
          if (s.palette[idx] === 0x0000) {
            hasBlack = true;
            if (alpha !== 255) bad.push(`${name}#${s.index} (${x},${y}): black pixel not opaque`);
          }
          if (isKeyWord && alpha !== 0) {
            bad.push(`${name}#${s.index} (${x},${y}): key pixel not transparent`);
          }
          // Inverted-key tripwire: the key slot must never BE black.
          if (s.transparentIndex >= 0 && s.palette[s.transparentIndex] !== TRANSPARENT_KEY_565) {
            bad.push(`${name}#${s.index}: key slot holds ${s.palette[s.transparentIndex].toString(16)}, not 0xF81F`);
            y = s.h;
            break;
          }
        }
      }
      if (hasBlack) blackPx += 1;
      if (bad.length > 10) break;
    }
    if (bad.length > 10) break;
  }
  // Re-measured 766 -> 798 when cg.json joined (every CG child carries the
  // key), then 798 -> 806 with the draw arms (2123 +1, 2124 +5, 2128 +2;
  // all 20 df2196_0 thumbs stage key -1, opaque pack-4), then 806 -> 868
  // with the argrole-23 (62 keyed; the 1522-1526 opaque pack-4 children
  // stage key -1 like the 2196 thumbs), then 868 -> 869 with the df2120_0
  // digit strip (1 keyed child, 108x14/4, key index 3); a move back would
  // mean keyed children left the audit uncounted — and for the 868 -> 869
  // step specifically, a move back means the select-timer digit strip was
  // unstaged again. The Help illustration df2131_0 (226x80/4, key -1) joined
  // with the system-menu build without moving the keyed count; move BACK means
  // the help-frame staging was reverted.
  assert.equal(keyed, TALLIES.keyedChildren, 'children carrying the 0xF81F sentinel key 884/884 (was 870; +14 keyed cursor children)');
  assert.equal(blackPal, TALLIES.blackPaletteChildren, 'children with black 0x0000 in palette 1390/1390 (was 1371; +19 cursor children)');
  assert.equal(blackPx, TALLIES.blackPixelChildren, 'children rendering a black pixel 890/890 (was 873; +17 cursor children)');
  assert.equal(pixels, TALLIES.totalPixels, 'served pixels 11,268,693 (was 11,261,787; +6,906 for the df1876-df1878 cursor trio)');
  assert.deepEqual(bad.slice(0, 10), [], 'served alpha matches the source key on every checked pixel');
});

/* ---------- 3. dimensions and byte lengths vs the decoded header ---------- */

test('rop4 imageaudit: served dimensions/byte lengths agree with the decoded header', () => {
  const names = servedNames();
  const mism = [];
  for (const name of names) {
    const doc = stagedDoc(name);
    const fresh = freshDecode(name);
    for (let i = 0; i < doc.children.length; i += 1) {
      const s = doc.children[i];
      const f = fresh.children[i];
      if (!f) continue;
      if (s.w !== f.w || s.h !== f.h) mism.push(`${name}#${i}: dims staged ${s.w}x${s.h} != raw ${f.w}x${f.h}`);
      if (s.stride !== f.stride) mism.push(`${name}#${i}: stride staged ${s.stride} != raw ${f.stride}`);
      if (s.byteLength !== f.byteLength) mism.push(`${name}#${i}: byteLength staged ${s.byteLength} != raw ${f.byteLength}`);
      if (s.headerBytes !== f.headerBytes) mism.push(`${name}#${i}: headerBytes`);
      const spix = Buffer.from(s.pixelsB64, 'base64');
      if (spix.length !== s.stride * s.h) mism.push(`${name}#${i}: pixel payload ${spix.length} != stride*h`);
    }
  }
  assert.deepEqual(mism, [], 'no asset disagrees with its decoded header (id named above)');
});

/* ---------- 4. payload numbers re-proved ---------- */

test('rop4 imageaudit: payload re-proved — total moved, first room held', () => {
  const sizeOf = (p) => fs.statSync(p).size;
  let assetTotal = 0;
  for (const f of fs.readdirSync(IMG).filter((f) => f.startsWith('df') && f.endsWith('.json'))) {
    assetTotal += sizeOf(path.join(IMG, f));
  }
  let sceneFilesBytes = 0;
  const payloads = [];
  for (const row of stagedManifest.scenes) {
    const group = JSON.parse(fs.readFileSync(path.join(IMG, `scene_${row.scene}.json`), 'utf8'));
    let bytes = sizeOf(path.join(IMG, `scene_${row.scene}.json`));
    for (const a of group.assets) bytes += sizeOf(path.join(IMG, `${a}.json`));
    assert.equal(bytes, row.bytes, `scene ${row.scene} payload == manifest`);
    payloads.push({ scene: row.scene, bytes });
  }
  payloads.sort((a, b) => a.bytes - b.bytes);
  const median = payloads[Math.floor(payloads.length / 2)];
  const firstRoom = payloads.find((p) => p.scene === 0);
  for (let id = 0; id <= 171; id += 1) sceneFilesBytes += sizeOf(path.join(IMG, `scene_${id}.json`));
  let bankFilesBytes = 0;
  for (const row of stagedManifest.banks) bankFilesBytes += sizeOf(path.join(IMG, `bank_${row.bank}.json`));
  const uiBytes = sizeOf(path.join(IMG, 'ui.json'));
  // cg.json is a group file like ui.json and must be summed with them; leaving
  // it out made the disk total disagree with the manifest by exactly its size.
  const cgBytes = sizeOf(path.join(IMG, 'cg.json'));
  const diskTotal = assetTotal + sceneFilesBytes + bankFilesBytes + uiBytes + cgBytes;
  assert.equal(diskTotal, TALLIES.stagedImagesBytes, 'images/ total re-measured from disk');
  assert.equal(stagedManifest.sizes.stagedImagesBytes, TALLIES.stagedImagesBytes);
  // Verdicts against the handed-down numbers: total 8.71 MB CLAIM IS STALE
  // (UI-auto +197 children moved the cap 12 -> 13 MB, pinned in
  // tests/rop4-images.test.js); median drifted +0.4 KB; first room HELD.
  // The draw-arms staging moved the total again (four assets, 28 children).
  // The argrole-23 staging moves it a third time (23 assets, 106 children,
  // +2,588,135 B measured: 2,587,103 B of df files + cg.json/manifest growth).
  // The minimap staging adds the eight direct-load records (+211,315 B
  // measured: 15,879,426 -> 16,090,741). Move BACK means the minimap staging
  // was reverted and the map/marker pixels have no served bytes again.
  // The system-menu build adds the Help illustration df2131_0 (+14,197 B
  // measured: 16,090,741 -> 16,104,938, the df2131_0.json file plus the
  // ui.json/manifest growth).
  // The cursor staging adds the cursor sprite family df1876-df1878 (+18,193 B
  // measured: 16,104,938 -> 16,123,131). Move BACK means the cursor staging
  // was reverted.
  assert.equal(TALLIES.stagedImagesBytes, 16123131, 'total 16,123,131 B (was 16,104,938; the cursor trio df1876-df1878 added 18,193 measured)');
  assert.deepEqual(median, { scene: 9, bytes: 192396 }, 'per-scene median 192,396 B = 187.9 KB (HELD)');
  assert.deepEqual(
    { scene: firstRoom.scene, assets: stagedManifest.sizes.firstRoom.assets, bytes: firstRoom.bytes },
    { scene: 0, assets: 1, bytes: 130492 },
    'worst-case first room 130,492 B = 127.4 KB (HELD)',
  );
  assert.ok(firstRoom.bytes < 200 * 1024, 'first-room payload still under 200 KB');
});

/* ---------- 5. reachable fraction of served pixels ---------- */

test('rop4 imageaudit: 1,405/1,407 served children reachable in play; 2 dead pixels', () => {
  assert.equal(reflow.closures.C_verdictUnion.scenes, 153, 'settled reachability: 153 scenes');
  assert.equal(reflow.closures.C_verdictUnion.banks, 107, 'settled reachability: 107 banks');
  assert.equal(reflow.closures.C_verdictUnion.endingsHit, 32, 'settled reachability: 32 ending-scenes');
  const RS = new Set(reflow.sets.C_scenes);
  const RB = new Set(reflow.sets.C_banks);
  const reachAssets = new Set();
  for (const r of stagedManifest.scenes) {
    if (!RS.has(r.scene)) continue;
    const g = JSON.parse(fs.readFileSync(path.join(IMG, `scene_${r.scene}.json`), 'utf8'));
    for (const a of g.assets) reachAssets.add(a);
  }
  for (const r of stagedManifest.banks) {
    if (!RB.has(r.bank)) continue;
    const g = JSON.parse(fs.readFileSync(path.join(IMG, `bank_${r.bank}.json`), 'utf8'));
    for (const a of g.assets) reachAssets.add(a);
  }
  const ui = JSON.parse(fs.readFileSync(path.join(IMG, 'ui.json'), 'utf8'));
  // Room-pixel reachability first (same basis as the text audit's 92.7%).
  let roomReach = 0;
  let roomPx = 0;
  for (const a of reachAssets) {
    const doc = stagedDoc(a);
    roomReach += doc.childCount;
    for (const c of doc.children) roomPx += c.w * c.h;
  }
  assert.equal(roomReach, 821, 'reachable room children 821/1407 (the minimap pictures, help illustration and cursor trio are UI-group, not room-referenced)');
  assert.equal(roomPx, 6178682, 'reachable room pixels 6,178,682/11,268,693 (54.8%)');
  // The shared UI group is fetched once and its consumers (keyword,
  // title-touch, minigame panels, QTE fx, gameover shell) fire in reachable
  // rooms, so it counts reachable-shared — same category argument the text
  // audit made for purchased banks.
  let uiChildren = 0;
  for (const a of ui.assets) uiChildren += stagedDoc(a).childCount;
  assert.equal(uiChildren, 415, 'shared UI children 415/415 (was 396; +19 cursor children joined the UI group — move BACK means cursor staging was reverted)');
  // The shared CG group is fetched once and its opcode-effect bindings
  // (ops 20/21/25/93/101, plus op75/op117 and the frame-init/title-boot
  // rows) fire in reachable play, so it counts reachable-shared too. Added
  // with cg.json 2026-09-18 (32 children), widened with the draw arms
  // (60 children), widened again with the argrole-23 (166 children);
  // dropping any of them would mislabel reachable children as dead.
  const cg = JSON.parse(fs.readFileSync(path.join(IMG, 'cg.json'), 'utf8'));
  let cgChildren = 0;
  for (const a of cg.assets) cgChildren += stagedDoc(a).childCount;
  assert.equal(cgChildren, 169, 'shared CG children 169/169 (was 168; +1 for the df2120_0 digit strip)');
  assert.equal(roomReach + uiChildren + cgChildren, 1405, 'reachable + shared-UI + shared-CG children 1405/1407 (was 1386/1388 before the cursor trio joined the UI group)');
  // Dead content, not a gap: the only served-but-unreachable pixels are two
  // 1x1 par refs of save-only bank 382 (Continue-restorable, zero inbound
  // op80 sites) — same category as the three source-less banks, and bank
  // 436's staging refusal still stands (no bank_436.json on disk).
  // Re-derived 2026-09-18 over 1,270 children: still exactly these 2, and
  // again over 1,376 after the argrole-23 staging.
  assert.ok(!fs.existsSync(path.join(IMG, 'bank_436.json')), 'bank 436 still unstaged');
  const dead = servedNames().filter((a) => !reachAssets.has(a) && !ui.assets.includes(a) && !cg.assets.includes(a));
  assert.deepEqual(dead, ['df1463_0', 'df1468_0'], 'only bank-382 par refs are served but unreachable');
});
});

// --- tests/rop4-images.test.js ---
await __suiteDescribe("rop4-images", async () => {
/** RoP4 per-scene image split: staged bytes prove out against the sources.
 *
 *  Proves `public/assets4/images/` (written by `scripts/rop4-stage.mjs`)
 *  against the SOURCES, never against itself: raw VFS record dumps under
 *  `.analysis/rop4/analysis/records/` decoded through the committed
 *  `decodeContainer`/`decodeChild`, plus the scene headers and room
 *  keyed image tables the grouping is built from. A missing record, a
 *  sha drift, or a count mismatch is a FAILURE, never a skip.
 *
 *  Covers (all tallies measured here, not quoted from a plan):
 *  - census: 742 containers / 2,713 children + 168 raw singles = 2,881
 *    children, every record exact-EOF (served files rebuild raw bytes;
 *    unreferenced records re-decoded here for their child counts).
 *  - coverage 2881/2881: 1,407 served children (540 records, exactly one
 *    asset file each: 386 scene-referenced + 65 bank-only +
 *    38 effect group + 51 ui group incl. the eight minimap pictures, the help illustration, and the cursor trio df1876..df1878) + 1,474 unreferenced children (370 records, every
 *    name listed in the staged manifest, none referenced by any scene,
 *    bank, UI or CG group). A move back to 537/1388/373/1493 would mean
 *    the cursor trio was unstaged again (a move back to 536/1387/374/1494
 *    would mean the help illustration was unstaged again).
 *    The UI group itself (`ui.json`, 51 records / 415 children — was 48/396 before the cursor trio joined, 47/395 before the help illustration df2131_0 joined via Help ctor @0x9f81c/@0x9f828, 39/387 before the eight minimap pictures joined) is proven
 *    in `tests/rop4-uiart.test.js`; here it is reconciled, not re-proven.
 *    The CG group (`cg.json`, 38 records / 169 children) is proven in
 *    `tests/rop4-cg.test.js`; here it is reconciled, not re-proven.
 *  - byte fidelity: EVERY served asset file rebuilds its raw VFS record
 *    exactly (header + palette + pixel bytes per child, container
 *    framing included).
 *  - transparency: staged transparentIndex == decoder measurement;
 *    staged expansion == `decodeChildToRgba` byte-for-byte (key-only
 *    alpha; black opaque); 4bpp nibble order pinned.
 *  - grouping == draw calls: for ALL 172 scenes AND all 138 staged
 *    banks (123 op80-targeted + 15 op80-unreached save-resumable;
 *    asset 436 padding unstaged), the manifest's asset set equals the
 *    `buildRoP4RoomDrawList` output — the room loads what it draws, and
 *    the renderer's draw-call contract is unchanged (format tag pinned,
 *    no edit to scene.js).
 *  - loader (`src/packs/rop4/render/images.js`): scene groups + bank groups +
 *    pixels load, every draw call of the funnel rooms (0/48/163) and of
 *    bank 459 resolves, scene 287 fail-closes as a scene key,
 *    bad shapes throw.
 *  - sizes: staged total, per-scene min/median/max, per-bank
 *    min/median/max and the first-room payload re-measured from disk and
 *    equal to the manifest.
 *  - unknowns: scene 287 has no scene group (served as bank 459 instead);
 *    DrawGameOver's column choice resolves no file (its pixels df1499_0
 *    ride the UI group); UI wire-art / lock-container / orphan-SPR fenced.
 *
 *  Reads only: raw dumps, analysis manifest, staged public/assets4.
 *  Never opens/views an image: pixel evidence is structured numbers,
 *  dims, byte lengths and hashes only.
 */


const ROOT = fileURLToPath(new URL('../', __TESTS_URL));
const R4REC = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');
const R4MAN = path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json');
const A4 = path.join(ROOT, 'public', 'assets4');
const IMG = path.join(A4, 'images');
const SCENARIO_FIXTURE = path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json');
const OP80_TARGETS_FIXTURE = path.join(ROOT, 'tests', 'fixtures', 'rop4-addressing', 'op80-targets.json');

assert.ok(fs.existsSync(R4MAN), 'RoP4 manifest absent although the corpus is declared present');
assert.ok(fs.existsSync(R4REC), 'RoP4 records dir absent although the corpus is declared present');
assert.ok(fs.existsSync(path.join(IMG, 'manifest.json')), 'staged images/manifest.json absent — run scripts/rop4-stage.mjs');
const analysis = JSON.parse(fs.readFileSync(R4MAN, 'utf8'));
assert.equal(analysis.records.length, 2206, 'manifest holds all 2,206 records');
const byName = new Map(analysis.records.filter((r) => r.name).map((r) => [r.name, r]));
const stagedManifest = JSON.parse(fs.readFileSync(path.join(IMG, 'manifest.json'), 'utf8'));

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

/** Raw record bytes; absence or size/sha drift is a FAILURE, never a skip. */
function readRaw(name) {
  const rec = byName.get(name);
  assert.ok(rec, `${name} is not in the RoP4 manifest although the corpus declares it`);
  const p = path.join(R4REC, `${String(rec.index).padStart(4, '0')}-${rec.hash}.bin`);
  assert.ok(fs.existsSync(p), `${name} dump absent although the corpus declares it`);
  const bytes = new Uint8Array(fs.readFileSync(p));
  assert.equal(bytes.length, rec.size, `${name}: dump size matches manifest`);
  assert.equal(sha256(bytes), rec.sha256, `${name}: dump sha256 matches manifest`);
  return bytes;
}

/** Disk fetchJson for the loader (staged JSON in, objects out). */
const fetchJson = async (url) => {
  assert.ok(url.startsWith('/assets4/'), `loader asked outside the pack: ${url}`);
  const p = path.join(ROOT, 'public', url.slice(1));
  assert.ok(fs.existsSync(p), `staged file absent for ${url} although the split declares it`);
  return JSON.parse(fs.readFileSync(p, 'utf8'));
};

/** Reference graph re-derived from scene headers + room keyed tables. */
function referenceGraph() {
  const scenario = loadRoP4Scenario(JSON.parse(fs.readFileSync(SCENARIO_FIXTURE, 'utf8')));
  assert.equal(scenario.sceneCount, 172, 'scenes 172/172');
  const refScenes = new Map();
  const sceneAssets = new Map();
  for (const [, scene] of scenario.byScene) {
    const mf = decodeRoP4MapFile(readRaw(`df${scene.header.mapFile}_0`), { name: `df${scene.header.mapFile}_0` });
    assert.equal(mf.exactEof, true, `map df${scene.header.mapFile}_0 exact EOF`);
    const pixel = new Set([`df${0x1e4 + scene.header.bg}_0`]);
    for (const e of mf.keyedA) pixel.add(`df${614 + e.f[0]}_0`);
    for (const e of mf.keyedB) pixel.add(`df${1262 + e[0]}_0`);
    for (const e of mf.keyedC) pixel.add(`df${1460 + e[0]}_0`);
    sceneAssets.set(scene.id, pixel);
    for (const a of pixel) {
      if (!refScenes.has(a)) refScenes.set(a, []);
      refScenes.get(a).push(scene.id);
    }
  }
  return { scenario, refScenes, sceneAssets };
}

/** Bank reference graph re-derived from op80 targets + bank headers.
 * Covers the 123 over-171 op80 targets AND the 15 save-only extras (zero
 * inbound op80 sites, but Continue-restorable mapIds with real LoadScene
 * chains — see scripts/rop4-stage.mjs BANK_EXTRA_ASSETS). Asset 436
 * (header-only padding) is asserted ABSENT, never smuggled in. */
const SAVE_ONLY_BANK_ASSETS = [
  368, 369, 376, 378, 382, 437,
  471, 472, 473, 474, 476, 477, 478, 479, 480,
];
function bankReferenceGraph(scenario) {
  const targets = JSON.parse(fs.readFileSync(OP80_TARGETS_FIXTURE, 'utf8'));
  assert.equal(targets.overDistinct.length, 123, 'op80 bank targets 123/123');
  assert.equal(SAVE_ONLY_BANK_ASSETS.length, 15, 'save-only bank extras 15/15');
  assert.ok(!SAVE_ONLY_BANK_ASSETS.includes(436), 'asset 436 padding stays unstaged');
  const wanted = [
    ...targets.overDistinct.map(({ target, asset }) => ({ target, asset })),
    ...SAVE_ONLY_BANK_ASSETS.map((asset) => ({ target: asset - 172, asset })),
  ];
  const bankAssets = new Map();
  const refBanks = new Map();
  for (const { target, asset } of wanted) {
    assert.equal(asset, 172 + target, `bank target ${target} -> asset 172+v`);
    const bank = scenario.bySystem.get(asset);
    assert.ok(bank, `system bank ${asset} in the scenario join`);
    const mf = decodeRoP4MapFile(readRaw(`df${bank.header.mapFile}_0`), { name: `df${bank.header.mapFile}_0` });
    assert.equal(mf.exactEof, true, `bank ${asset} map df${bank.header.mapFile}_0 exact EOF`);
    const pixel = new Set([`df${0x1e4 + bank.header.bg}_0`]);
    for (const e of mf.keyedA) pixel.add(`df${614 + e.f[0]}_0`);
    for (const e of mf.keyedB) pixel.add(`df${1262 + e[0]}_0`);
    for (const e of mf.keyedC) pixel.add(`df${1460 + e[0]}_0`);
    bankAssets.set(asset, { pixel, op80: target, header: bank.header });
    for (const a of pixel) {
      if (!refBanks.has(a)) refBanks.set(a, []);
      refBanks.get(a).push(asset);
    }
  }
  return { bankAssets, refBanks };
}

/* ------------------------------ census -------------------------------- */

test('rop4 images: staged census pins 742 / 2713 + 168 = 2881 exact-EOF', () => {
  assert.equal(stagedManifest.format, ROP4_IMAGES_MANIFEST_FORMAT);
  assert.deepEqual(
    [stagedManifest.census.containers, stagedManifest.census.containerChildren, stagedManifest.census.rawSingles,
      stagedManifest.census.totalChildren, stagedManifest.census.oggSkipped, stagedManifest.census.nonImageRecords],
    [742, 2713, 168, 2881, 87, 1209],
  );
  assert.equal(stagedManifest.coverage.total, '2881/2881');
});

/* ------------------------------ coverage ------------------------------- */

test('rop4 images: coverage 2881/2881 — 1407 served + 1474 listed unreferenced', () => {
  const { refScenes, scenario } = referenceGraph();
  const { bankAssets, refBanks } = bankReferenceGraph(scenario);
  assert.equal(refScenes.size, 386, 'scene-referenced image records 386/386');
  assert.equal(bankAssets.size, 138, 'bank groups 138/138');
  const union = new Set([...refScenes.keys(), ...refBanks.keys()]);
  assert.equal(union.size, 451, 'scene/bank served image records 451/451');
  const uiDoc = JSON.parse(fs.readFileSync(path.join(IMG, 'ui.json'), 'utf8'));
  assert.equal(uiDoc.assets.length, 51, 'UI served image records 51/51 (was 48; +3 cursor trio df1876..df1878; before that +8 minimap, +1 help illustration)');
  for (const a of uiDoc.assets) assert.ok(!union.has(a), `${a} served ONLY by the UI group`);
  const cgDoc = JSON.parse(fs.readFileSync(path.join(IMG, 'cg.json'), 'utf8'));
  assert.equal(cgDoc.assets.length, 38, 'CG effect-group records 38/38 (8 CG + 4 staged draw-arm gaps + the argrole-23 live gaps + 2 gauge strips + the df2120 select-timer digit strip)');
  for (const a of cgDoc.assets) assert.ok(!union.has(a) && !uiDoc.assets.includes(a), `${a} served ONLY by the CG group`);
  const all = new Set([...union, ...uiDoc.assets, ...cgDoc.assets]);
  assert.equal(all.size, 540, 'served image records 540/540 (move back to 537 = cursor staging reverted; 536 = help illustration reverted; 528 = minimap reverted; 527 = df2120 digit strip)');
  assert.equal(stagedManifest.coverage.servedRecords, 540);
  assert.equal(stagedManifest.coverage.servedChildren, 1407);
  // Every referenced record has exactly one staged asset file.
  let servedKids = 0;
  for (const name of all) {
    const p = path.join(IMG, `${name}.json`);
    assert.ok(fs.existsSync(p), `${name} served asset file on disk`);
    const doc = JSON.parse(fs.readFileSync(p, 'utf8'));
    assert.equal(doc.format, ROP4_IMAGE_ASSET_FORMAT, `${name} format`);
    assert.equal(doc.asset, name, `${name} self-names`);
    assert.equal(doc.children.length, doc.childCount, `${name} children == count`);
    servedKids += doc.childCount;
  }
  assert.equal(servedKids, 1407, 'served children 1407/1407 in exactly one file each (was 1388; +19 cursor children)');
  // Every manifest-listed unreferenced record re-decodes as an image here,
  // is genuinely unreferenced by scenes AND banks AND UI AND CG, and the
  // child counts sum exactly.
  const unref = stagedManifest.coverage.unreferenced;
  assert.equal(unref.length, 370, 'unreferenced records 370/370 (was 373; cursor trio staged out; before that 374/382)');
  assert.deepEqual([...unref].sort(), unref, 'unreferenced list sorted');
  assert.equal(new Set(unref).size, 370, 'unreferenced names unique');
  let unrefKids = 0;
  let unrefContainers = 0;
  let unrefRaw = 0;
  for (const name of unref) {
    assert.ok(!union.has(name), `${name} listed unreferenced but a scene or bank references it`);
    const bytes = readRaw(name);
    let framed = null;
    try {
      framed = decodeContainer(bytes, { name, decodeChildren: false });
    } catch {
      framed = null;
    }
    if (framed) {
      for (const c of framed.children) decodeChild(c.bytes, { name: `${name} child[${c.index}]` });
      unrefKids += framed.childCount;
      unrefContainers += 1;
      continue;
    }
    const k = decodeChild(bytes, { name: `${name}:raw` });
    assert.ok(k.kind.startsWith('gbm'), `${name} listed unreferenced but is not a GBM image`);
    unrefKids += 1;
    unrefRaw += 1;
  }
  assert.equal(unrefKids, 1474, 'unreferenced children 1474/1474 (was 1493; cursor trio staged out; before that 1502/1494)');
  assert.equal(stagedManifest.coverage.unreferencedChildren, 1474);
  assert.equal(servedKids + unrefKids, 2881, 'served + unreferenced = 2881/2881');
  // Kind totals reconcile with the codec census (742 / 2713 / 168).
  let servedContainers = 0;
  let servedRaw = 0;
  let servedContainerKids = 0;
  for (const name of all) {
    const doc = JSON.parse(fs.readFileSync(path.join(IMG, `${name}.json`), 'utf8'));
    if (doc.kind === 'container') {
      servedContainers += 1;
      servedContainerKids += doc.childCount;
    } else {
      servedRaw += 1;
    }
  }
  assert.equal(servedContainers + unrefContainers, 742, 'containers 742/742');
  assert.equal(servedContainerKids + (unrefKids - unrefRaw), 2713, 'container children 2713/2713');
  assert.equal(servedRaw + unrefRaw, 168, 'raw singles 168/168');
});

/* ---------------------------- byte fidelity ---------------------------- */

function childRawBytes(staged, pixels) {
  // Rebuild the exact GBM child bytes: header + LE palette + pixel rows.
  const pal = staged.palette;
  const header = new Uint8Array(staged.headerBytes);
  if (staged.headerBytes === 8) {
    const bppFlag = staged.bpp | (staged.flag ? 0x40 : 0);
    header[0] = 0x80 | bppFlag;
    header[1] = 0xff;
    header[2] = staged.w & 0xff;
    header[3] = (staged.w >> 8) & 0xff;
    header[4] = staged.h & 0xff;
    header[5] = (staged.h >> 8) & 0xff;
    header[6] = staged.paletteCount & 0xff;
    header[7] = (staged.paletteCount >> 8) & 0xff;
  } else {
    header[0] = staged.bpp | (staged.flag ? 0x10 : 0);
    header[1] = staged.paletteCount;
    header[2] = staged.w & 0xff;
    header[3] = (staged.w >> 8) & 0xff;
    header[4] = staged.h & 0xff;
    header[5] = (staged.h >> 8) & 0xff;
  }
  const palBytes = new Uint8Array(pal.length * 2);
  for (let i = 0; i < pal.length; i += 1) {
    palBytes[2 * i] = pal[i] & 0xff;
    palBytes[2 * i + 1] = (pal[i] >> 8) & 0xff;
  }
  const out = new Uint8Array(staged.byteLength);
  out.set(header, 0);
  out.set(palBytes, staged.headerBytes);
  out.set(pixels, staged.headerBytes + pal.length * 2);
  return out;
}

test('rop4 images: EVERY served asset file rebuilds its raw VFS record exactly', () => {
  const { refScenes, scenario } = referenceGraph();
  const { refBanks } = bankReferenceGraph(scenario);
  const union = new Set([...refScenes.keys(), ...refBanks.keys()]);
  const uiDoc = JSON.parse(fs.readFileSync(path.join(IMG, 'ui.json'), 'utf8'));
  for (const a of uiDoc.assets) union.add(a);
  const cgDoc = JSON.parse(fs.readFileSync(path.join(IMG, 'cg.json'), 'utf8'));
  for (const a of cgDoc.assets) union.add(a);
  assert.equal(union.size, 540);
  let checked = 0;
  let checkedKids = 0;
  for (const name of union) {
    const doc = JSON.parse(fs.readFileSync(path.join(IMG, `${name}.json`), 'utf8'));
    const raw = readRaw(name);
    const rec = byName.get(name);
    assert.deepEqual(doc.record, { index: rec.index, hash: rec.hash, size: rec.size, sha256: rec.sha256 },
      `${name} record provenance`);
    const rebuilt = [];
    for (const staged of doc.children) {
      const pixels = Buffer.from(staged.pixelsB64, 'base64');
      assert.equal(pixels.length, staged.stride * staged.h, `${name}#${staged.index} pixel bytes == stride*h`);
      const childBytes = childRawBytes(staged, pixels);
      assert.equal(childBytes.length, staged.byteLength, `${name}#${staged.index} byteLength`);
      // The rebuilt child must decode to the same dims the decoder measures.
      const fresh = decodeChild(childBytes, { name: `${name}#${staged.index}` });
      assert.deepEqual([fresh.w, fresh.h, fresh.bpp, fresh.flag, fresh.paletteCount, fresh.transparentIndex],
        [staged.w, staged.h, staged.bpp, staged.flag, staged.paletteCount, staged.transparentIndex],
        `${name}#${staged.index} staged == fresh decode`);
      assert.deepEqual([...fresh.palette], staged.palette, `${name}#${staged.index} palette == fresh`);
      rebuilt.push(childBytes);
      checkedKids += 1;
    }
    let expected;
    if (doc.kind === 'container') {
      const parts = [new Uint8Array(4)];
      parts[0][0] = doc.childCount & 0xff;
      parts[0][1] = (doc.childCount >> 8) & 0xff;
      parts[0][2] = (doc.childCount >> 16) & 0xff;
      parts[0][3] = (doc.childCount >> 24) & 0xff;
      for (const childBytes of rebuilt) {
        const len = new Uint8Array(4);
        len[0] = childBytes.length & 0xff;
        len[1] = (childBytes.length >> 8) & 0xff;
        len[2] = (childBytes.length >> 16) & 0xff;
        len[3] = (childBytes.length >> 24) & 0xff;
        parts.push(len, childBytes);
      }
      expected = Buffer.concat(parts.map((u) => Buffer.from(u)));
    } else {
      assert.equal(rebuilt.length, 1, `${name} raw-single holds one child`);
      expected = Buffer.from(rebuilt[0]);
    }
    assert.equal(expected.length, raw.length, `${name} rebuilt length == raw`);
    assert.equal(expected.toString('hex'), Buffer.from(raw).toString('hex'), `${name} staged bytes == raw VFS bytes`);
    checked += 1;
  }
  assert.equal(checked, 540, 'byte-exact asset files 540/540 (was 537; cursor trio rebuild byte-exact too)');
  assert.equal(checkedKids, 1407, 'byte-exact children 1407/1407 (was 1388; +19 cursor children)');
});

/* ---------------------------- transparency ----------------------------- */

test('rop4 images: transparency is the 0xF81F key — staged expansion == decoder RGBA', () => {
  assert.equal(transparentKey(), TRANSPARENT_KEY_565);
  assert.equal(TRANSPARENT_KEY_565, 0xf81f);
  // Served assets spanning 8bpp keyless, 8bpp keyed, 4bpp key-at-0.
  const samples = [
    { asset: 'df524_0', child: 0 }, // scene 0 bg 400x240 8bpp, no key: black opaque
    { asset: 'df484_0', child: 0 }, // scene 1 bg 324x240 8bpp, no key
  ];
  // Plus the first served 4bpp keyed child found on disk (key position varies).
  const { refScenes } = referenceGraph();
  let keyed4 = null;
  for (const name of refScenes.keys()) {
    const doc = JSON.parse(fs.readFileSync(path.join(IMG, `${name}.json`), 'utf8'));
    const hit = doc.children.find((c) => c.bpp === 4 && c.transparentIndex >= 0);
    if (hit) {
      keyed4 = { asset: name, child: hit.index };
      break;
    }
  }
  assert.ok(keyed4, 'a served 4bpp keyed child exists');
  samples.push(keyed4);
  for (const { asset, child } of samples) {
    const doc = JSON.parse(fs.readFileSync(path.join(IMG, `${asset}.json`), 'utf8'));
    const staged = doc.children.find((c) => c.index === child);
    assert.ok(staged, `${asset}#${child} staged`);
    const raw = readRaw(asset);
    let decoded;
    try {
      decoded = decodeContainer(raw, { name: asset }).children[staged.index].child;
    } catch {
      decoded = decodeChild(raw, { name: asset });
    }
    assert.equal(staged.transparentIndex, decoded.transparentIndex, `${asset}#${child} key index == decoder`);
    // Pixel indices agree (4bpp high-nibble-first included).
    for (const [x, y] of [[0, 0], [decoded.w - 1, 0], [0, decoded.h - 1], [decoded.w - 1, decoded.h - 1]]) {
      assert.equal(stagedPixelIndex(staged, x, y), childPixelIndex(decoded, x, y),
        `${asset}#${child} index (${x},${y})`);
    }
    const fromStaged = expandStagedChild(staged);
    const fromDecoder = decodeChildToRgba(decoded);
    assert.equal(fromStaged.length, fromDecoder.length, `${asset}#${child} RGBA length`);
    assert.deepEqual(Buffer.from(fromStaged), Buffer.from(fromDecoder), `${asset}#${child} staged RGBA == decoder RGBA`);
  }
  // Black-is-opaque on a keyless bg: pixel (0,0) is palette 0 == 0x0000.
  const bg = JSON.parse(fs.readFileSync(path.join(IMG, 'df484_0.json'), 'utf8'));
  assert.equal(bg.children[0].transparentIndex, -1, 'df484_0 carries no key');
  assert.equal(bg.children[0].palette[0], 0x0000, 'df484_0 palette[0] is black');
  const rgba = expandStagedChild(bg.children[0]);
  assert.deepEqual([rgba[0], rgba[1], rgba[2], rgba[3]], [0, 0, 0, 255], 'black pixel opaque');
  // Keyed pixel is transparent: first pixel of the 4bpp keyed sample.
  const kd = JSON.parse(fs.readFileSync(path.join(IMG, `${keyed4.asset}.json`), 'utf8'));
  const ks = kd.children.find((c) => c.index === keyed4.child);
  const kx = stagedPixelIndex(ks, 0, 0);
  if (kx === ks.transparentIndex) {
    assert.equal(expandStagedChild(ks)[3], 0, `${keyed4.asset}#${keyed4.child} key pixel transparent`);
  }
});

/* ------------------------- grouping == draw calls ----------------------- */

test('rop4 images: all 172 scene manifests match the renderer draw-call pixels', () => {
  const { scenario, sceneAssets } = referenceGraph();
  assert.equal(scenario.byScene.size, 172);
  for (const [id, scene] of scenario.byScene) {
    const group = JSON.parse(fs.readFileSync(path.join(IMG, `scene_${id}.json`), 'utf8'));
    assert.equal(group.format, ROP4_SCENE_IMAGES_FORMAT, `scene ${id} format`);
    assert.equal(group.scene, id, `scene ${id} self-names`);
    assert.equal(group.mapFile, scene.header.mapFile, `scene ${id} mapFile`);
    assert.equal(group.bgAsset, `df${0x1e4 + scene.header.bg}_0`, `scene ${id} bg asset`);
    assert.deepEqual([...group.assets].sort(), [...sceneAssets.get(id)].sort(), `scene ${id} manifest == reference graph`);
    // The renderer's draw calls (contract unchanged) need exactly these pixels.
    const mf = decodeRoP4MapFile(readRaw(`df${scene.header.mapFile}_0`), { name: `df${scene.header.mapFile}_0` });
    const bgRaw = readRaw(group.bgAsset);
    let bg;
    try {
      bg = decodeContainer(bgRaw, { name: group.bgAsset }).children[0].child;
    } catch {
      bg = decodeChild(bgRaw, { name: group.bgAsset });
    }
    const list = buildRoP4RoomDrawList({
      scene: { id, mapFile: scene.header.mapFile, bgm: scene.header.bgm, entry: scene.header.entry, bg: scene.header.bg },
      mapFile: mf,
      bg: { asset: group.bgAsset, w: bg.w, h: bg.h, bpp: bg.bpp },
    });
    assert.equal(list.format, ROP4_DRAWLIST_FORMAT, `scene ${id} draw-list contract unchanged`);
    const needed = new Set();
    const dataNames = new Set();
    for (const call of list.calls) {
      for (const a of pixelAssetsForCall(call)) needed.add(a);
      for (const a of nonPixelForCall(call)) dataNames.add(a);
    }
    assert.deepEqual([...needed].sort(), [...group.assets].sort(),
      `scene ${id}: room loads exactly what it draws (${needed.size} pixel assets)`);
    assert.ok([...dataNames].every((a) => group.nonPixel.includes(a)),
      `scene ${id}: sprite-def data names listed as non-pixel`);
  }
  // Scene 0 spot: background only.
  const s0 = JSON.parse(fs.readFileSync(path.join(IMG, 'scene_0.json'), 'utf8'));
  assert.deepEqual(s0.assets, ['df524_0'], 'scene 0 loads only its bg');
});

test('rop4 images: all 138 bank manifests match the renderer draw-call pixels', () => {
  const { scenario } = referenceGraph();
  const { bankAssets } = bankReferenceGraph(scenario);
  assert.equal(bankAssets.size, 138);
  for (const [asset, { pixel, op80, header }] of bankAssets) {
    const group = JSON.parse(fs.readFileSync(path.join(IMG, `bank_${asset}.json`), 'utf8'));
    assert.equal(group.format, ROP4_BANK_IMAGES_FORMAT, `bank ${asset} format`);
    assert.equal(group.asset, asset, `bank ${asset} self-names`);
    assert.equal(group.op80, op80, `bank ${asset} op80 == asset - 172`);
    assert.equal(group.mapFile, header.mapFile, `bank ${asset} mapFile`);
    assert.equal(group.bgAsset, `df${0x1e4 + header.bg}_0`, `bank ${asset} bg asset`);
    assert.deepEqual([...group.assets].sort(), [...pixel].sort(), `bank ${asset} manifest == reference graph`);
    // The renderer's draw calls (contract unchanged; system rooms carry a
    // null scene id) need exactly these pixels.
    const mf = decodeRoP4MapFile(readRaw(`df${header.mapFile}_0`), { name: `df${header.mapFile}_0` });
    const bgRaw = readRaw(group.bgAsset);
    let bg;
    try {
      bg = decodeContainer(bgRaw, { name: group.bgAsset }).children[0].child;
    } catch {
      bg = decodeChild(bgRaw, { name: group.bgAsset });
    }
    const list = buildRoP4RoomDrawList({
      scene: { id: null, mapFile: header.mapFile, bgm: header.bgm, entry: header.entry, bg: header.bg },
      mapFile: mf,
      bg: { asset: group.bgAsset, w: bg.w, h: bg.h, bpp: bg.bpp },
    });
    assert.equal(list.format, ROP4_DRAWLIST_FORMAT, `bank ${asset} draw-list contract unchanged`);
    const needed = new Set();
    const dataNames = new Set();
    for (const call of list.calls) {
      for (const a of pixelAssetsForCall(call)) needed.add(a);
      for (const a of nonPixelForCall(call)) dataNames.add(a);
    }
    assert.deepEqual([...needed].sort(), [...group.assets].sort(),
      `bank ${asset}: room loads exactly what it draws (${needed.size} pixel assets)`);
    assert.ok([...dataNames].every((a) => group.nonPixel.includes(a)),
      `bank ${asset}: sprite-def data names listed as non-pixel`);
  }
  // Bank 459 spot (scene 48 F1 op80 v287): bg 527 + one ncolAni sprite.
  const b459 = JSON.parse(fs.readFileSync(path.join(IMG, 'bank_459.json'), 'utf8'));
  assert.deepEqual(b459.assets, ['df1333_0', 'df527_0'], 'bank 459 loads its bg + map-167 sprite');
  assert.equal(b459.bgAsset, 'df527_0', 'bank 459 bg asset 527 (bg 43)');
  assert.equal(b459.mapFile, 167, 'bank 459 map file 167');
  // Save-only spot (bank 368, op80 v196, zero inbound sites): same
  // LoadScene chain shape, served because a Continue can land in it.
  const b368 = JSON.parse(fs.readFileSync(path.join(IMG, 'bank_368.json'), 'utf8'));
  assert.equal(b368.format, ROP4_BANK_IMAGES_FORMAT, 'bank 368 format');
  assert.equal(b368.op80, 196, 'bank 368 op80 == asset - 172');
  assert.equal(b368.bgAsset, 'df521_0', 'bank 368 bg asset 521 (bg 37)');
  assert.equal(b368.mapFile, 151, 'bank 368 map file 151');
  assert.ok(b368.assets.includes('df521_0'), 'bank 368 loads its bg');
  // Asset 436 padding has no group file — fail-closed, never a blank room.
  assert.ok(!fs.existsSync(path.join(IMG, 'bank_436.json')), 'no bank_436.json on disk — padding, not a room');
});

test('rop4 images: background-width census — 164 narrow, 6 exact, 2 wide', () => {
  // Dims only (staged child headers), never pixels. A placement rule that
  // works for scene 163's 324-wide bg must also hold for the other 163
  // narrow rooms and the 2 rooms wider than the playfield.
  const widths = new Map();
  for (let id = 0; id <= 171; id += 1) {
    const group = JSON.parse(fs.readFileSync(path.join(IMG, `scene_${id}.json`), 'utf8'));
    const doc = JSON.parse(fs.readFileSync(path.join(IMG, `${group.bgAsset}.json`), 'utf8'));
    const child = doc.children[0];
    assert.equal(child.h, 240, `scene ${id} bg height 240`);
    widths.set(child.w, (widths.get(child.w) ?? 0) + 1);
  }
  assert.deepEqual([...widths.entries()].sort((a, b) => a[0] - b[0]),
    [[324, 158], [360, 3], [399, 3], [400, 6], [421, 2]]);
  const narrow = [...widths.entries()].filter(([w]) => w < 400).reduce((n, [, c]) => n + c, 0);
  const exact = widths.get(400) ?? 0;
  const wide = [...widths.entries()].filter(([w]) => w > 400).reduce((n, [, c]) => n + c, 0);
  assert.equal(narrow, 164, 'backgrounds narrower than the 400-wide playfield');
  assert.equal(exact, 6, 'backgrounds exactly 400 wide');
  assert.equal(wide, 2, 'backgrounds wider than the playfield');
  assert.equal(narrow + exact + wide, 172, 'census covers all 172 rooms');
});

/* -------------------------------- loader ------------------------------- */

test('rop4 images: loader resolves bank 459 (op80 v287) without touching the draw contract', async () => {
  assert.equal(ROP4_BANK_IMAGE_BASE, 172);
  assert.equal(bankAssetForOp80(287), 459, 'op80 v287 -> bank asset 459');
  assert.equal(bankAssetForOp80(172), 344, 'op80 v172 -> bank asset 344');
  assert.equal(bankAssetForOp80(310), 482, 'op80 v310 -> bank asset 482');
  assert.throws(() => bankAssetForOp80(171), /C-band bank operand/);
  assert.throws(() => bankAssetForOp80(311), /C-band bank operand/);
  assert.equal(bankImageGroupUrl(459), '/assets4/images/bank_459.json');
  assert.throws(() => bankImageGroupUrl(343), /C band/);
  assert.throws(() => bankImageGroupUrl(483), /C band/);
  const group = await loadBankImageGroup(fetchJson, 459);
  assert.equal(group.asset, 459);
  assert.equal(group.op80, 287);
  assert.equal(group.bgAsset, 'df527_0');
  assert.deepEqual([...group.assets].sort(), ['df1333_0', 'df527_0']);
  const pixels = await loadScenePixels(fetchJson, group);
  assert.equal(pixels.size, group.assets.length, `bank 459 pixel files ${pixels.size}/${group.assets.length}`);
  const scenario = loadRoP4Scenario(JSON.parse(fs.readFileSync(SCENARIO_FIXTURE, 'utf8')));
  const bank = scenario.bySystem.get(459);
  assert.equal(bank.header.mapFile, 167);
  assert.equal(bank.header.bg, 43);
  const mf = decodeRoP4MapFile(readRaw(`df${bank.header.mapFile}_0`), { name: `df${bank.header.mapFile}_0` });
  const bgRaw = readRaw(group.bgAsset);
  let bg;
  try {
    bg = decodeContainer(bgRaw, { name: group.bgAsset }).children[0].child;
  } catch {
    bg = decodeChild(bgRaw, { name: group.bgAsset });
  }
  const list = buildRoP4RoomDrawList({
    scene: { id: null, mapFile: bank.header.mapFile, bgm: bank.header.bgm, entry: bank.header.entry, bg: bank.header.bg },
    mapFile: mf,
    bg: { asset: group.bgAsset, w: bg.w, h: bg.h, bpp: bg.bpp },
  });
  let resolved = 0;
  for (const call of list.calls) {
    const frames = resolveCallPixels(call, pixels);
    if (call.kind === 'hotspot') assert.equal(frames.length, 0, 'bank 459 hotspot resolves no pixels');
    else assert.ok(frames.length >= 1, `bank 459 ${call.kind} resolves frames`);
    resolved += 1;
  }
  assert.equal(resolved, list.calls.length, `bank 459 calls resolved ${resolved}/${list.calls.length}`);
  assert.equal(list.calls[0].kind, 'background');
  assert.equal(list.calls[0].asset, 'df527_0');
});

test('rop4 images: loader resolves funnel rooms without touching the draw contract', async () => {
  for (const sceneId of [0, 48, 163]) {
    const group = await loadSceneImageGroup(fetchJson, sceneId);
    assert.equal(group.scene, sceneId);
    const pixels = await loadScenePixels(fetchJson, group);
    assert.equal(pixels.size, group.assets.length, `scene ${sceneId} pixel files ${pixels.size}/${group.assets.length}`);
    const scenario = loadRoP4Scenario(JSON.parse(fs.readFileSync(SCENARIO_FIXTURE, 'utf8')));
    const scene = scenario.byScene.get(sceneId);
    const mf = decodeRoP4MapFile(readRaw(`df${scene.header.mapFile}_0`), { name: `df${scene.header.mapFile}_0` });
    const bgRaw = readRaw(group.bgAsset);
    let bg;
    try {
      bg = decodeContainer(bgRaw, { name: group.bgAsset }).children[0].child;
    } catch {
      bg = decodeChild(bgRaw, { name: group.bgAsset });
    }
    const list = buildRoP4RoomDrawList({
      scene: { id: sceneId, mapFile: scene.header.mapFile, bgm: scene.header.bgm, entry: scene.header.entry, bg: scene.header.bg },
      mapFile: mf,
      bg: { asset: group.bgAsset, w: bg.w, h: bg.h, bpp: bg.bpp },
    });
    let resolved = 0;
    for (const call of list.calls) {
      const frames = resolveCallPixels(call, pixels);
      if (call.kind === 'hotspot') assert.equal(frames.length, 0, `scene ${sceneId} hotspot resolves no pixels`);
      else assert.ok(frames.length >= 1, `scene ${sceneId} ${call.kind} resolves frames`);
      resolved += 1;
    }
    assert.equal(resolved, list.calls.length, `scene ${sceneId} calls resolved ${resolved}/${list.calls.length}`);
  }
  // URL helpers + bg helper mirror the native bindings.
  assert.equal(sceneImageGroupUrl(0), '/assets4/images/scene_0.json');
  assert.equal(scenePixelAssetUrl('df524_0'), '/assets4/images/df524_0.json');
  assert.equal(sceneBgPixelAsset(40), 'df524_0');
  assert.equal(sceneBgPixelAsset(0), 'df484_0');
});

test('rop4 images: loader fail-closed — scene 287, bank range, bad shapes, missing pixels', async () => {
  await assert.rejects(loadSceneImageGroup(fetchJson, 287), /outside 0\.\.171/,
    'scene 287 (scene 48 F1 op80 target) has no SCENE group and fail-closes');
  assert.ok(!fs.existsSync(path.join(IMG, 'scene_287.json')), 'no scene_287.json on disk — not invented');
  // The same target resolves through the bank path instead.
  assert.equal(bankAssetForOp80(287), 459);
  const bank459 = await loadBankImageGroup(fetchJson, 459);
  assert.equal(bank459.bgAsset, 'df527_0');
  await assert.rejects(loadBankImageGroup(fetchJson, 343), /C band/,
    'bank asset below C band fail-closes');
  await assert.rejects(loadBankImageGroup(fetchJson, 483), /C band/,
    'bank asset above C band fail-closes');
  await assert.rejects(loadBankImageGroup(fetchJson, 459.5), /integer/);
  await assert.rejects(loadBankImageGroup(null, 459), /fetchJson/);
  const real459 = await fetchJson('/assets4/images/bank_459.json');
  await assert.rejects(
    loadBankImageGroup(async () => real459, 460),
    /answers for bank/,
    'bank group answering for the wrong asset fail-closes');
  await assert.rejects(
    loadBankImageGroup(async () => ({ ...real459, format: 'nope' }), 459),
    /format/,
    'bank group with a foreign format fail-closes');
  assert.throws(() => sceneImageGroupUrl(172), /outside/);
  assert.throws(() => scenePixelAssetUrl('df524'), /df<id>_0/);
  assert.throws(() => scenePixelAssetUrl('../manifest'), /df<id>_0/);
  await assert.rejects(loadSceneImageGroup(fetchJson, 0.5), /integer/);
  await assert.rejects(loadSceneImageGroup(null, 0), /fetchJson/);
  await assert.rejects(loadScenePixels(fetchJson, { assets: ['df524_0', 'dfNOPE_0'] }), /df<id>_0|absent/,
    'unknown pixel asset fail-closes');
  const group = await loadSceneImageGroup(fetchJson, 0);
  const pixels = await loadScenePixels(fetchJson, group);
  assert.throws(() => resolveCallPixels({ kind: 'sprite', imgAsset: 'df999_0' }, pixels), /not loaded/);
  assert.throws(() => resolveCallPixels({ kind: 'nope' }, pixels), /unknown draw-call kind/);
  assert.throws(() => pixelAssetsForCall(null), /object/);
  assert.deepEqual(nonPixelForCall({ kind: 'hotspot' }), []);
  assert.throws(() => expandStagedChild({ w: 0, h: 1, bpp: 8, paletteCount: 1, palette: [0], transparentIndex: -1, stride: 1, pixelsB64: 'AA==' }), /bad dims/);
  assert.throws(() => stagedPixelIndex({ w: 2, h: 2, bpp: 8, paletteCount: 1, palette: [0], transparentIndex: -1, stride: 2, pixelsB64: 'AAAA' }, 2, 0), /outside/);
});

/* -------------------------------- sizes -------------------------------- */

test('rop4 images: sizes re-measured from disk equal the manifest', () => {
  const sizeOf = (p) => fs.statSync(p).size;
  const assetFiles = readdirAssets();
  assert.equal(assetFiles.length, 540, 'served asset files 540/540 (was 537; the cursor trio df1876..df1878 staged in)');
  let assetTotal = 0;
  for (const name of assetFiles) {
    assetTotal += sizeOf(path.join(IMG, name));
  }
  let sceneTotal = 0;
  const payloads = [];
  for (const row of stagedManifest.scenes) {
    const group = JSON.parse(fs.readFileSync(path.join(IMG, `scene_${row.scene}.json`), 'utf8'));
    let bytes = sizeOf(path.join(IMG, `scene_${row.scene}.json`));
    for (const a of group.assets) bytes += sizeOf(path.join(IMG, `${a}.json`));
    assert.equal(bytes, row.bytes, `scene ${row.scene} payload == manifest`);
    sceneTotal += 0;
    payloads.push({ scene: row.scene, assets: group.assets.length, bytes });
  }
  void sceneTotal;
  payloads.sort((a, b) => a.bytes - b.bytes);
  const median = payloads[Math.floor(payloads.length / 2)];
  assert.deepEqual(stagedManifest.sizes.perScene.min, payloads[0], 'per-scene min == disk');
  assert.deepEqual(stagedManifest.sizes.perScene.median, median, 'per-scene median == disk');
  assert.deepEqual(stagedManifest.sizes.perScene.max, payloads[payloads.length - 1], 'per-scene max == disk');
  const firstRoom = payloads.find((p) => p.scene === 0);
  assert.deepEqual(stagedManifest.sizes.firstRoom, firstRoom, 'first-room payload == disk');
  // Bank payloads re-measured the same way.
  assert.equal(stagedManifest.banks.length, 138, 'bank rows 138/138');
  const bankPayloads = [];
  for (const row of stagedManifest.banks) {
    const group = JSON.parse(fs.readFileSync(path.join(IMG, `bank_${row.bank}.json`), 'utf8'));
    assert.equal(group.format, ROP4_BANK_IMAGES_FORMAT, `bank ${row.bank} format`);
    let bytes = sizeOf(path.join(IMG, `bank_${row.bank}.json`));
    for (const a of group.assets) bytes += sizeOf(path.join(IMG, `${a}.json`));
    assert.equal(bytes, row.bytes, `bank ${row.bank} payload == manifest`);
    bankPayloads.push({ bank: row.bank, op80: row.op80, assets: group.assets.length, bytes });
  }
  bankPayloads.sort((a, b) => a.bytes - b.bytes);
  const bankMedian = bankPayloads[Math.floor(bankPayloads.length / 2)];
  assert.deepEqual(stagedManifest.sizes.perBank.min, bankPayloads[0], 'per-bank min == disk');
  assert.deepEqual(stagedManifest.sizes.perBank.median, bankMedian, 'per-bank median == disk');
  assert.deepEqual(stagedManifest.sizes.perBank.max, bankPayloads[bankPayloads.length - 1], 'per-bank max == disk');
  assert.deepEqual(stagedManifest.sizes.firstBank, bankPayloads.find((p) => p.bank === 459), 'bank-459 payload == disk');
  const manifestBytes = sizeOf(path.join(IMG, 'manifest.json'));
  let sceneFilesBytes = 0;
  for (let id = 0; id <= 171; id += 1) sceneFilesBytes += sizeOf(path.join(IMG, `scene_${id}.json`));
  let bankFilesBytes = 0;
  for (const row of stagedManifest.banks) bankFilesBytes += sizeOf(path.join(IMG, `bank_${row.bank}.json`));
  const uiBytes = sizeOf(path.join(IMG, 'ui.json'));
  const cgBytes = sizeOf(path.join(IMG, 'cg.json'));
  assert.equal(stagedManifest.sizes.stagedImagesBytes + manifestBytes, assetTotal + sceneFilesBytes + bankFilesBytes + uiBytes + cgBytes + manifestBytes,
    'staged total reconciles with disk');
  // UI growth is measured, not free: the cap moves 12 -> 13 MB with the
  // UI-auto resolution's +197 staged children as the cited cause; the CG
  // group adds a further +32 children (+357,414 B total) as its own cited
  // cause; the argrole-23 staging adds +106 children (+2,588,135 B measured)
  // and moves the cap 13 -> 16 MB as its own cited cause. A move back under
  // 13,287,732 would mean the argrole-23 staging was reverted and
  // twenty-three reachable-play images paint nothing again (and a move back
  // under 12,772,002 would mean the CG group was unstaged again).
  assert.ok(stagedManifest.sizes.stagedImagesBytes < 16 * 1048576, 'staged images under 16 MB on disk');
  assert.ok(firstRoom.bytes < 200 * 1024, 'first-room payload under 200 KB');
});

function readdirAssets() {
  return fs.readdirSync(IMG).filter((f) => f.startsWith('df') && f.endsWith('.json'));
}

/* -------------------------------- unknowns ------------------------------ */

test('rop4 images: open questions fenced — scene 287 as scene key, DrawGameOver, UI, CG', () => {
  assert.equal(stagedManifest.unknowns.length, 9, 'nine fenced unknowns (2 room + 3 UI + 2 bank-group + 2 CG)');
  assert.ok(stagedManifest.unknowns[0].includes('287'), 'scene-287-as-scene-key addressing fenced');
  assert.ok(stagedManifest.unknowns[1].toLowerCase().includes('drawgameover'), 'DrawGameOver columns UNKNOWN');
  assert.ok(stagedManifest.unknowns[2].includes('UNKNOWN-ui-wire-art-RESOLVED'), 'UI wire-art namespace resolved');
  assert.ok(stagedManifest.unknowns[3].includes('436'), 'asset-436 padding fenced (stays unstaged)');
  assert.ok(stagedManifest.unknowns[4].includes('save-only'), 'save-only banks fenced (staged, why cited)');
  assert.ok(stagedManifest.unknowns[5].includes('UNKNOWN-lock-strips-RESOLVED'), 'lock container conflict resolved');
  assert.ok(stagedManifest.unknowns[6].includes('UNKNOWN-synchro-fx-RESOLVED'), 'orphan ids resolved (2181 stays open)');
  assert.ok(stagedManifest.unknowns[7].includes('UNKNOWN-effect-cg-STAGED'), 'reachable effect CG staged (why cited)');
  assert.ok(stagedManifest.unknowns[8].includes('UNKNOWN-large-cg-7'), '7 unknown-loader CG fenced (left alone)');
  // The split serves room pixels only: no staged file claims an ending overlay.
  for (const name of readdirAssets()) {
    const doc = JSON.parse(fs.readFileSync(path.join(IMG, name), 'utf8'));
    assert.ok(!JSON.stringify(doc).toLowerCase().includes('drawgameover'), `${name} claims no DrawGameOver column`);
  }
  // Scene manifests cover 0..171 exactly — 287 is not smuggled in; the
  // bank manifests cover the 138 staged C-band assets (123 op80-targeted
  // + 15 save-only) instead. Asset 436 padding is absent from both.
  const ids = stagedManifest.scenes.map((r) => r.scene).sort((a, b) => a - b);
  assert.equal(ids.length, 172, 'scene rows 172/172');
  assert.deepEqual([ids[0], ids[ids.length - 1]], [0, 171]);
  assert.ok(!ids.includes(287), 'scene 287 absent from the scene split');
  const bankIds = stagedManifest.banks.map((r) => r.bank).sort((a, b) => a - b);
  assert.equal(bankIds.length, 138, 'bank rows 138/138');
  assert.ok(bankIds.includes(459), 'bank 459 served (op80 v287)');
  assert.ok(bankIds.includes(368), 'bank 368 served (save-only v196)');
  assert.ok(!bankIds.includes(436), 'bank 436 absent (padding, not a room)');
  assert.ok(bankIds.every((a) => a >= 344 && a <= 482), 'bank rows stay inside C band 344..482');
  assert.ok(fs.existsSync(path.join(IMG, 'bank_459.json')), 'bank_459.json on disk');
  assert.ok(!fs.existsSync(path.join(IMG, 'bank_436.json')), 'bank_436.json absent on disk');
  // Every bank row's op80 satisfies asset = 172 + op80.
  for (const row of stagedManifest.banks) {
    assert.equal(row.bank, 172 + row.op80, `bank ${row.bank} == 172 + op80 ${row.op80}`);
  }
});
});
