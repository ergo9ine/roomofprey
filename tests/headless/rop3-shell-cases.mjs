/** RoP3 (game pack 3) SHELL-WIRING browser-live cases (integration lane).
 *
 *  REGISTRATION (one line, applied by the runner owner — do NOT edit
 *  tests/headless/cases.mjs from this lane):
 *    import { rop3ShellCases } from './rop3-shell-cases.mjs';
 *  then spread `...rop3ShellCases` into the exported `cases` array.
 *  The module also exports `cases` so the runner loads it directly via
 *  QA_HEADLESS_CASES=tests/headless/rop3-shell-cases.mjs.
 *
 *  Each of the seven integration gaps gets a real-input proof against a
 *  VM- or host-observable effect (published act codes, tab/paper state,
 *  switch bits, catalog strings, wait transitions, completed journals).
 *  "A box was drawn" proves nothing — no case asserts a paint.
 *
 *  Gap -> case:
 *    1. GameMenu + leaves unreachable (menuTap/menuKey seam + adapter)
 *       -> rop3-shell2-menu-tabs-paper, rop3-shell2-menu-leaves
 *    2. Mission/MiniMap HUD softkeys do nothing (hudKey opens leaves)
 *       -> rop3-shell2-hud-leaves
 *    3. Collection hub refuses (titleActivate('collection') + adapter mount)
 *       -> rop3-shell2-collection
 *    4. Credits never play (op30 parks on the real credits wait)
 *       -> rop3-shell2-credits
 *    5. Gameover draws nothing (host art i/IMG_GO_GRA + s/SPR_GOV)
 *       -> rop3-shell2-gameover-art
 *    6. Pump-time map change leaves renderer + world cursor on the old map
 *       -> rop3-shell2-pump-resync
 *    7. Tap loop ignores delay waits; journal dropped on map change
 *       -> rop3-shell2-pump-resync (same walk: delay journal + republish)
 */
import assert from 'node:assert/strict';
import { rop3MapImageDims } from '../../src/packs/rop3/presentation/render/room.js';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import { canvasLitPixels, checkpointShot, poll } from './helpers.mjs';
import {
  ROP3_RUN_KEY,
  readRoP3HostState, rop3AnswerWaitsUntil, rop3Goto, rop3IsIdle, rop3MainMenuStartPoint, rop3StartMenuRowPoint,
  rop3TapFrame, waitRoP3InGame, waitRoP3Title,
} from './rop3-host-play.mjs';
import { loadRoP3Scenario, spriteName } from '../../src/packs/rop3/domain/scenario.js';
import { RoP3GameSession } from '../../src/packs/rop3/application/vm.js';
import { rop3MapViewRect } from '../../src/packs/rop3/domain/cursor.js';
import { parseSpriteRecord3 } from '../../src/packs/rop3/presentation/render/sprite.js';
import {
  encodeProfileSave, encodeRunSave, encodeItemSave, defaultProfileSave,
} from '../../src/packs/rop3/domain/saves.js';
import { ROP3_PACK } from '../../src/game/registry.js';
import { loadTouchLayouts } from '../../src/packs/rop3/domain/data/touch-layout.js';
import { loadShellTexts } from '../../src/packs/rop3/domain/data/texts.js';
import { ROP3_MAINMENU_ROWS } from '../../src/packs/rop3/presentation/render/main-menu.js';
import { hudZoneMap, ROP3_HUD_ACT_TO_KEY } from '../../src/packs/rop3/presentation/render/hud.js';
import {
  loadRoP3Catalogs, getCharName, getKeywordSubect, getKeywordCategory, getMissionTitle,
  getTimeLineDsc, getEndTitle, getEndSection, getGoalPanel,
} from '../../src/packs/rop3/domain/data/catalogs.js';

const root = new URL('../..', import.meta.url);

function pickFile(relCandidates) {
  for (const rel of relCandidates) {
    const abs = fileURLToPath(new URL(rel, root));
    if (fs.existsSync(abs)) return abs;
  }
  throw new Error(`rop3 shell cases: none of ${relCandidates.join(', ')} staged (node scripts/stage-rop3-pack.mjs)`);
}

/* ------------------------- Node-side oracles (read-only) ------------------------- */

let shellCache = null;
function rop3ShellBank() {
  if (shellCache) return shellCache;
  const file = pickFile(['public/assets3/shell-records.json', '.analysis/rop3/assets/shell-records.json']);
  const json = JSON.parse(fs.readFileSync(file, 'utf8'));
  shellCache = { raw: json, layouts: loadTouchLayouts(json), texts: loadShellTexts(json) };
  return shellCache;
}

let catalogCache = null;
function rop3CatalogData() {
  if (catalogCache) return catalogCache;
  const file = pickFile(['public/assets3/catalogs.json', '.analysis/rop3/assets/catalogs.json']);
  catalogCache = loadRoP3Catalogs(JSON.parse(fs.readFileSync(file, 'utf8')));
  return catalogCache;
}

let worldModelCache = null;
function rop3WorldModel() {
  if (worldModelCache) return worldModelCache;
  const mapsFile = pickFile(['public/assets3/maps.json', '.analysis/rop3/assets/maps.json']);
  const manifestFile = pickFile(['public/assets3/manifest.json', '.analysis/rop3/assets/manifest.json']);
  const spritesFile = pickFile(['public/assets3/sprites.json', '.analysis/rop3/assets/sprites.json']);
  const scenario = loadRoP3Scenario(JSON.parse(fs.readFileSync(mapsFile, 'utf8')));
  const mf = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
  const imageById = new Map((mf.images ?? []).map((im) => [im.id, im]));
  const imageDimensions = new Map();
  for (const record of mf.records ?? []) {
    const m = /^mt\/IMG_M_(\d+)$/.exec(record.name ?? '');
    if (!m) continue;
    // Map_loadMapImage @0x76f78: the size the room really loads (mirror / double remap)
    const d = rop3MapImageDims(Number(m[1]), (name) => {
      const rec = (mf.records ?? []).find((r) => r.name === name);
      const im = rec ? imageById.get((rec.imageIds ?? [])[0]) : null;
      return im ? { w: im.width, h: im.height } : null;
    });
    if (d) imageDimensions.set(Number(m[1]), d);
  }
  const maps = [];
  for (const scene of scenario.byScene.values()) {
    maps.push({ ...scene, id: scene.sceneId, conditions: scene.conditions, functions: scene.functions, strings: scene.strings });
  }
  const defs = new Map((JSON.parse(fs.readFileSync(spritesFile, 'utf8')).sprites ?? [])
    .filter((s) => s.kind === 'definition')
    .map((s) => [s.name, s]));
  worldModelCache = { scenario, maps, imageDimensions, defs };
  return worldModelCache;
}

function settleModel(session, limit = 20000) {
  let steps = 0;
  for (;;) {
    if (steps++ > limit) throw new Error(`rop3 shell model: settle stall (wait=${session.wait})`);
    if (session.error) throw new Error(`rop3 shell model: VM halt: ${session.error.message}`);
    if (session.wait === 'dialogue') { if ((session.dialogue?.dwell ?? 0) > 0) session.tick(50); else session.advanceDialogue(); continue; } // counted box self-closes ([em+0x80] dwell)
    if (session.wait === 'select') { session.respondSelect(0); continue; }
    if (session.wait === 'popup') { session.dismissPopup(); continue; }
    if (session.wait === 'gameover' || session.wait === 'credits' || session.wait === 'minigame') break;
    if (session.wait === null) {
      if (session.funcQueue.length === 0) break;
      session.tick(50);
      continue;
    }
    session.tick(50);
  }
}

/** Blocking-wait oracle for one scene in RoP3's OWN VM (never drives a case). */
const terminalCache = new Map();
function rop3SceneTerminal(sceneId) {
  if (terminalCache.has(sceneId)) return terminalCache.get(sceneId);
  const m = rop3WorldModel();
  const session = new RoP3GameSession({
    maps: m.maps, sprites: [], imageDimensions: m.imageDimensions, gamePack: ROP3_PACK, clearCount: 0, endSections: null,
  });
  session.loadMap(sceneId);
  let steps = 0;
  const seen = new Set();
  for (;;) {
    if (steps++ > 20000) throw new Error(`rop3 shell oracle: scene ${sceneId} drain stall (wait=${session.wait})`);
    for (const e of session.effects) seen.add(e.type);
    if (session.wait === 'gameover' || session.wait === 'credits') break;
    if (session.wait === 'dialogue') { if ((session.dialogue?.dwell ?? 0) > 0) session.tick(50); else session.advanceDialogue(); continue; } // counted box self-closes ([em+0x80] dwell)
    if (session.wait === 'select') { session.respondSelect(0); continue; }
    if (session.wait === 'popup') { session.dismissPopup(); continue; }
    if (session.wait === null && session.funcQueue.length === 0) break;
    session.tick(50);
  }
  const out = {
    sceneId, wait: session.wait, map: session.mapId, steps,
    endingId: Number.isInteger(session.game.gameOverId) ? session.game.gameOverId : null,
    staffRoll: seen.has('staffRoll'), effects: [...seen],
  };
  terminalCache.set(sceneId, out);
  return out;
}

/** Runtime world table for a scene AFTER its entry drain (door rects for taps). */
function rop3WorldScene(sceneId) {
  const m = rop3WorldModel();
  const session = new RoP3GameSession({
    maps: m.maps, sprites: [], imageDimensions: m.imageDimensions, gamePack: ROP3_PACK, clearCount: 0, endSections: null,
  });
  session.loadMap(sceneId);
  settleModel(session);
  const scene = m.scenario.byScene.get(sceneId);
  const dims = m.imageDimensions.get(scene.imageId);
  return {
    sceneId,
    view: rop3MapViewRect(dims.w, dims.h),
    doors: session.game.doors.map((d, i) => ({ i, kind: 'door', x: d.x, y: d.y, w: d.w ?? 0, h: d.h ?? 0, eventId: d.eventId })),
    edgeMap: [...session.game.edgeMap],
  };
}

/** Logical point landing the cursor collision rect (x-8,y-7,18x16) on a hotspot. */
function rop3TapPoint(rect, view, cam) {
  const loX = Math.max(8, cam.camX + 1, rect.x - 8);
  const hiX = Math.min(view.mapW - 10, cam.camX + view.showW - 1, rect.x + rect.w + 8);
  const loY = Math.max(7, cam.camY + 1, rect.y - 7);
  const hiY = Math.min(view.mapH - 9, cam.camY + view.showH - 1, rect.y + rect.h + 7);
  if (loX > hiX || loY > hiY) return null;
  const wx = Math.min(Math.max(Math.round(rect.x + rect.w / 2), loX), hiX);
  const wy = Math.min(Math.max(Math.round(rect.y + rect.h / 2), loY), hiY);
  return { lx: wx - cam.camX + view.showX, ly: wy - cam.camY + view.showY, wx, wy };
}

/* ------------------------------- host readers ------------------------------- */

/** Shell + terminal + world dataset keys the wired host publishes (read-only). */
function readShell(page) {
  return page.evaluate(() => {
    const d = document.getElementById('game')?.dataset ?? {};
    const s = (k) => (typeof d[k] === 'string' && d[k] !== '' ? d[k] : null);
    const j = (k) => { try { return d[k] ? JSON.parse(d[k]) : null; } catch { return null; } };
    return {
      state: s('rop3State'), map: s('rop3Map'), idle: s('rop3VmIdle'),
      softkey: s('rop3SoftkeyTap'), hostError: s('rop3HostError'),
      dialogueState: s('rop3DialogueState'), dialogueText: s('rop3DialogueText'),
      mainMenuVia: s('rop3MainMenuVia'),
      titlePhase: s('rop3TitlePhase'), titleTarget: s('rop3TitleTarget'), titleError: s('rop3TitleError'),
      titleEvent: s('rop3TitleEvent'),
      hudKey: s('rop3HudKey'), hudVmKey: s('rop3HudVmKey'), hudError: s('rop3HudError'),
      menu: s('rop3Menu'), menuTab: s('rop3MenuTab'), menuUi: s('rop3MenuUi'),
      menuPaper: s('rop3MenuPaper'), menuKey: s('rop3MenuKey'), menuError: s('rop3MenuError'),
      leaf: s('rop3Leaf'), leafTitle: s('rop3LeafTitle'), leafExtra: s('rop3LeafExtra'), leafPaper: s('rop3LeafPaper'),
      collection: s('rop3Collection'), collectionView: s('rop3CollectionView'),
      collectionTitle: s('rop3CollectionTitle'), collectionRows: j('rop3CollectionRows'),
      collectionAct: s('rop3CollectionAct'), collectionSection: s('rop3CollectionSection'),
      gameOver: s('rop3GameOver'), gameOverId: s('rop3GameOverId'), gameOverPhase: s('rop3GameOverPhase'),
      gameOverFrame: s('rop3GameOverFrame'), gameOverWait: s('rop3GameOverWait'),
      gameOverError: s('rop3GameOverError'), gameOverPaint: s('rop3GameOverPaint'),
      gameOverModal: s('rop3GameOverModal'), gameOverModalMsg: s('rop3GameOverModalMsg'),
      gameOverModalWidth: s('rop3GameOverModalWidth'),
      credits: s('rop3Credits'), creditsFrame: s('rop3CreditsFrame'),
      creditsFinished: s('rop3CreditsFinished'), creditsError: s('rop3CreditsError'),
      worldCursor: j('rop3WorldCursor'), worldDispatch: j('rop3WorldDispatch'),
      front: s('rop3Front'), frontPaint: s('rop3FrontPaint'), frontError: s('rop3FrontError'),
      netState: s('rop3NetState'), netPage: s('rop3NetPage'),
      titleLeaf: s('rop3TitleLeaf'), titleLeafPaint: s('rop3TitleLeafPaint'),
    };
  });
}

const zoneCenter = (z) => ({ x: Math.round((z.x1 + z.x2) / 2), y: Math.round((z.y1 + z.y2) / 2) });
/** Bank-zone center from absolute rects (matches the host's x1/origin scan). */
function bankActCenter(layouts, bank, pageIdx, act) {
  const page = layouts[bank]?.pages?.[pageIdx] ?? null;
  assert.ok(page, `${bank} page ${pageIdx} decoded`);
  const z = page.zones.find((zn) => zn.act === act);
  assert.ok(z, `${bank} page ${pageIdx} carries act ${act}`);
  return { x: Math.round((z.absX1 + z.absX2) / 2), y: Math.round((z.absY1 + z.absY2) / 2) };
}

async function waitTitlePhase(ctx, phase, label) {
  return poll(ctx.page, async () => {
    const st = await readShell(ctx.page);
    return st.titlePhase === phase ? { ok: true, value: st } : { ok: false, detail: `titlePhase=${st.titlePhase} (want ${phase})` };
  }, { timeoutMs: 15000, intervalMs: 50, describe: `${label}: title phase ${phase}` });
}

/** Seed a native run envelope so title CONTINUE loads the requested scene.
 *  `keywordSw` (0..3) fills the kg_h keyword-switch bank (2-bit MSB-first, 212
 *  ids / 0x35 B) so a case can prove the EARNED-keyword footer; 0 keeps the
 *  fresh-profile (all-unearned) arm. */
async function seedRun(page, mapId, { keywordSw = 0, charSw = null } = {}) {
  const hex = (u8) => Array.from(u8, (b) => b.toString(16).padStart(2, '0')).join('');
  const profile = defaultProfileSave();
  if (keywordSw) {
    // 0xAA = all four 2-bit cells = 0b10 = value 2 (MSB-first, state3.js bits2Get).
    profile.keywordSwitchBytes = new Array(0x35).fill(keywordSw & 0xff);
  }
  const envelope = {
    format: 'roomofprey3-native-save-v1',
    savedAtMs: Date.now(),
    kg_h: hex(encodeProfileSave(profile)),
    dg_u: hex(encodeRunSave({ mapId, tickTime: -1, tickEvtNum: -1, goalIdx: -1, doorExistBytes: new Array(0x45).fill(0xff) /* initDGameData 0xFF memset @0x4d9f0: every untouched door exists */,
      ...(charSw ? { switchCharBytes: charSw } : {}) })),
    it_e: hex(encodeItemSave({ itemSlots: [] })),
  };
  await page.evaluate(([key, raw]) => window.localStorage.setItem(key, raw), [ROP3_RUN_KEY, JSON.stringify(envelope)]);
}

/** CLR until the leaf closes: the leaves' KeyPressed swallow every key while
 *  their paper sheet still moves (GameMenu_isMovingPaperMot gates). */
async function escapeUntil(ctx, want, describe) {
  return poll(ctx.page, async () => {
    const st = await readShell(ctx.page);
    if (want(st)) return { ok: true, value: st };
    // Native KeywordMenu/TimeLine KeyPressed latches CLR (-16) for KeyProc on
    // the next 50 ms frame while KeyReleased clears it immediately
    // (P3-S12-R2-09 / P3-S06-R2-10), so hold Escape across a frame boundary.
    await ctx.page.keyboard.down('Escape');
    try {
      await ctx.page.waitForTimeout(120);
    } finally {
      await ctx.page.keyboard.up('Escape');
    }
    return { ok: false, detail: `leaf=${st.leaf} menu=${st.menu}` };
  }, { timeoutMs: 10000, intervalMs: 250, describe });
}

/** The in-game `_enAbledKeywordIdx` order (app.js rop3BuildKeywordIds(cat,true)
 *  over the tier order [1,2,3]) when EVERY keyword is earned at `sw`: the
 *  category's ids in ascending order. Never id 0 by assumption — category 0
 *  starts at id 24 in the staged catalog. */
function inGameKeywordIds(cat, category) {
  const ids = [];
  for (let id = 0; id < 210; id += 1) {
    try { if (getKeywordCategory(cat, id) === category) ids.push(id); } catch { break; }
  }
  return ids;
}

/** Reload-title -> main START row -> start 불러오기 row -> confirm 예 -> in-game. */
async function continueSeeded(ctx, mapId, { label = 'rop3-shell2-continue', idle = true, keywordSw = 0, charSw = null } = {}) {
  const { page } = ctx;
  await rop3Goto(ctx, { inspect: false });
  await seedRun(page, mapId, { keywordSw, charSw });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await waitRoP3Title(ctx, { label: `${label}:title` });
  const hasRun = await page.evaluate(() => document.getElementById('game')?.dataset?.rop3SaveHasRun ?? null);
  assert.equal(hasRun, '1', `${label}: seeded run is offered after reload (rop3SaveHasRun=1)`);
  await rop3TapTitleToMenu(ctx, `${label}:title-any`, { touch: false });
  await waitTitlePhase(ctx, 'menu', `${label}:main`);
  const mp = rop3MainMenuStartPoint();
  await rop3TapFrame(ctx, mp.x, mp.y, `${label}:main-start`, { touch: false });
  await waitTitlePhase(ctx, 'start', `${label}:start`);
  await rop3WaitStartReady(ctx.page);
  const sp = rop3StartMenuRowPoint(1); // 불러오기 (continue)
  const preStart = await readRoP3HostState(page);
  await rop3TapFrame(ctx, sp.x, sp.y, `${label}:start-continue`, { touch: false });
  if (preStart.titlePhase !== 'confirm') {
    await page.waitForTimeout(160);
    await rop3TapFrame(ctx, sp.x, sp.y, `${label}:start-continue-confirm`, { touch: false });
  }
  const confirmed = await poll(page, async () => {
    const st = await readRoP3HostState(page);
    if (st.titlePhase === 'confirm') return { ok: true, value: st };
    if (st.state !== null && st.state !== 'title') return { ok: true, value: st };
    return { ok: false, detail: `titlePhase=${st.titlePhase} state=${st.state}` };
  }, { timeoutMs: 15000, intervalMs: 80, describe: `${label}: continue confirm` });
  if (confirmed.titlePhase === 'confirm') {
    await page.keyboard.press('Enter'); // 예
    ctx.record({ nativeInput: `${label}:confirm-yes`, key: 'Enter' });
  }
  await waitRoP3InGame(ctx, { timeoutMs: 30000, label: `${label}:in-game` });
  // [P3-C20] the entry landing parks on its OWN waits: answer them by input.
  const until = idle ? rop3IsIdle : (st) => st.state === 'wait:gameover';
  await rop3AnswerWaitsUntil(ctx, { until, label: `${label}:landed`, timeoutMs: 200000 });
}

/* ================= (1a) GameMenu: softkey open, tab strip, paper ================= */
const shell2MenuTabsPaper = {
  id: 'rop3-shell2-menu-tabs-paper',
  title: 'RoP3 shell wiring: right softkey opens the GameMenu (state 1->3), the 5-tab strip switches tabs via menuTap, same-tab opens the leaf with its paper settle',
  layer: 'browser-live',
  tags: ['rop3', 'game3', 'shell', 'gamemenu', 'tabs', 'paper'],
  timeoutMs: 240_000,
  run: async (ctx) => {
    const bank = rop3ShellBank();
    const tabs = bank.layouts['td/T_D_GM'].pages[0].zones;
    assert.equal(tabs.length, 5, 'td/T_D_GM page 0 is the five-tab strip (bank data)');
    assert.deepEqual(tabs.map((z) => z.act), [15000, 15001, 15002, 15003, 15004], 'tab-strip acts 15000..15004 in bank order');

    await continueSeeded(ctx, 1, { label: 'rop3-shell2-gamemenu' });
    // Real input: HUD right softkey (T_D_IG page-0 act 15005 -> key -16).
    const softkey = zoneCenter(hudZoneMap(bank.layouts['td/T_D_IG']).find((z) => z.act === 15005));
    await rop3TapFrame(ctx, softkey.x, softkey.y, 'rop3-shell2-gamemenu-open', { touch: false });
    const opened = await poll(ctx.page, async () => {
      const st = await readShell(ctx.page);
      if (st.hostError) throw new Error(`host error: ${st.hostError}`);
      return st.menu === 'open' && st.menuTab === '0' && (st.menuUi ?? '').includes('opened')
        ? { ok: true, value: st } : { ok: false, detail: `menu=${st.menu} tab=${st.menuTab} ui=${st.menuUi}` };
    }, { timeoutMs: 8000, intervalMs: 40, describe: 'GameMenu opens (state 1->3 opened)' });
    assert.equal(opened.hudVmKey, '-16', 'the open came through the native GameMenu key -16');
    assert.ok(opened.softkey.endsWith('hud:key:-16'), `softkey routed as HUD key (rop3SoftkeyTap=${opened.softkey})`);

    // Tap tab 2 (a NON-cursor tab): the cursor moves, state 4 runs its 3-frame
    // budget back to resting state 3 — all through session.menuTap.
    const tab2 = { x: Math.round((tabs[2].absX1 + tabs[2].absX2) / 2), y: Math.round((tabs[2].absY1 + tabs[2].absY2) / 2) };
    await rop3TapFrame(ctx, tab2.x, tab2.y, 'rop3-shell2-gamemenu-tab2', { touch: false });
    const moved = await poll(ctx.page, async () => {
      const st = await readShell(ctx.page);
      // state 4 runs its 3 native frames (one per 50 ms slice) back to rest
      return st.menuTab === '2' && (st.menuUi ?? '').startsWith('4->3') ? { ok: true, value: st } : { ok: false, detail: `menuTab=${st.menuTab} ui=${st.menuUi}` };
    }, { timeoutMs: 8000, intervalMs: 40, describe: 'tab strip cursor moves to tab 2' });
    assert.ok(moved.menuUi.startsWith('4->3'), `the cursor ran state 4 back to rest (rop3MenuUi=${moved.menuUi})`);
    assert.ok(moved.softkey.endsWith('shell:tab:2'), `the tab tap reached the menu seam (rop3SoftkeyTap=${moved.softkey})`);
    assert.equal(moved.menu, 'open', 'a non-cursor tab tap does not open a leaf');

    // Tap the CURSOR tab again: same-tab key -5 opens the TimeLine leaf and
    // restarts the paper (open mot 9 settles to 0xd through PAPER_CHAIN).
    await rop3TapFrame(ctx, tab2.x, tab2.y, 'rop3-shell2-gamemenu-tab2-open', { touch: false });
    const leaf = await poll(ctx.page, async () => {
      const st = await readShell(ctx.page);
      return st.leaf === 'timeline' ? { ok: true, value: st } : { ok: false, detail: `leaf=${st.leaf}` };
    }, { timeoutMs: 8000, intervalMs: 40, describe: 'same-tab -5 opens the TimeLine leaf' });
    assert.ok(typeof leaf.leafTitle === 'string' && leaf.leafTitle.length > 0, 'the leaf publishes real catalog content');
    const dscId = Number((leaf.leafExtra ?? '').match(/dsc:(\d+)/)?.[1]);
    assert.ok(Number.isInteger(dscId), `the leaf publishes the dsc id it used (${leaf.leafExtra})`);
    assert.equal(leaf.leafTitle, getTimeLineDsc(rop3CatalogData(), dscId),
      'the published title is the catalog dsc for that id (no placeholder)');
    assert.ok((leaf.leafPaper ?? '').startsWith('9>'), `paper opened on mot 9 (rop3LeafPaper=${leaf.leafPaper})`);
    assert.ok((leaf.leafPaper ?? '').includes('settle'), `paper ran its settle chain (rop3LeafPaper=${leaf.leafPaper})`);

    // CLR closes the leaf once its sheet settles (TimeLine_KeyProc -16 ->
    // DetailMenu_Close; the menu stays open), CLR again closes the menu.
    ctx.record({ nativeInput: 'rop3-shell2-leaf-close', key: 'Escape' });
    await escapeUntil(ctx, (st) => st.leaf === 'closed', 'CLR closes the leaf');
    await ctx.page.keyboard.press('Escape');
    const closed = await poll(ctx.page, async () => {
      const st = await readShell(ctx.page);
      return st.menu === 'closed' ? { ok: true, value: st } : { ok: false, detail: `menu=${st.menu}` };
    }, { timeoutMs: 8000, intervalMs: 40, describe: 'CLR closes the menu' });
    assert.equal(closed.state, 'idle', 'closing the menu returns the room to idle');
    await checkpointShot(ctx, 'rop3-shell2-menu-tabs-paper');
    ctx.record({ case: 'rop3-shell2-menu-tabs-paper', tab: moved.menuTab, leafPaper: leaf.leafPaper });
    return { coverage: { maps: [1], endings: [], features: ['rop3', 'shell', 'gamemenu', 'tabs', 'paper'] } };
  },
};

/* ================= (1b) GameMenu leaves: char + keyword cursor content ================= */
const shell2MenuLeaves = {
  id: 'rop3-shell2-menu-leaves',
  title: 'RoP3 shell wiring: Char and Keyword leaves open from their tabs and their row/cell cursors publish real catalog names',
  layer: 'browser-live',
  tags: ['rop3', 'game3', 'shell', 'leaves', 'char', 'keyword'],
  timeoutMs: 240_000,
  run: async (ctx) => {
    const bank = rop3ShellBank();
    const cat = rop3CatalogData();
    const expectChar0 = getCharName(cat, 0);
    const expectChar1 = getCharName(cat, 1);
    // The in-game keyword leaf lists `_enAbledKeywordIdx` (tier order 1,2,3);
    // with every keyword EARNED (sw=2) the list is category 0 ascending, whose
    // first id is 24 — NOT id 0. Seed the earned bank and expect the REAL
    // enabled ids, or the footer is faithfully null (D2 case defect).
    const kwIds = inGameKeywordIds(cat, 0);
    assert.ok(kwIds.length >= 2, 'catalog category 0 carries >= 2 keywords');
    const expectKw0 = getKeywordSubect(cat, kwIds[0]);
    const expectKw1 = getKeywordSubect(cat, kwIds[1]);
    assert.ok(expectChar0 && expectChar1 && expectKw0 && expectKw1, 'catalogs carry char/keyword content');

    // Chars 0 and 1 met (the 2-bit _switchChar bank: 0x50 = ids 0,1 in state 1):
    // CharMenu lists GameData_getCountEnableChar(1) only.
    await continueSeeded(ctx, 1, { label: 'rop3-shell2-leaves', keywordSw: 0xaa, charSw: [0x50, 0, 0, 0] });
    const softkey = zoneCenter(hudZoneMap(bank.layouts['td/T_D_IG']).find((z) => z.act === 15005));
    await rop3TapFrame(ctx, softkey.x, softkey.y, 'rop3-shell2-leaves-open', { touch: false });
    await poll(ctx.page, async () => {
      const st = await readShell(ctx.page);
      return st.menu === 'open' ? { ok: true, value: st } : { ok: false, detail: `menu=${st.menu}` };
    }, { timeoutMs: 8000, intervalMs: 40, describe: 'GameMenu opens' });

    // Tab 0 is already the cursor: one tap emits -5 and opens CharMenu.
    const tab0 = bankActCenterPoint(bank, 0);
    await rop3TapFrame(ctx, tab0.x, tab0.y, 'rop3-shell2-leaf-char', { touch: false });
    const char = await poll(ctx.page, async () => {
      const st = await readShell(ctx.page);
      return st.leaf === 'char' ? { ok: true, value: st } : { ok: false, detail: `leaf=${st.leaf}` };
    }, { timeoutMs: 8000, intervalMs: 40, describe: 'CharMenu leaf opens' });
    assert.equal(char.leafTitle, expectChar0, `char cursor 0 publishes the catalog name (${expectChar0})`);

    // Char row 1 (T_D_GM page 4 act 15006): cursor moves AND the name follows
    // (CharMenu_Render reaches checkTouchPoint on the settled sheet 6).
    await poll(ctx.page, async () => {
      const paper = await ctx.page.evaluate(() => document.getElementById('game')?.dataset?.rop3MenuFrame ?? '');
      return /"paper":6/.test(paper) ? { ok: true, value: paper } : { ok: false, detail: paper };
    }, { timeoutMs: 8000, intervalMs: 40, describe: 'the char sheet settles (paper 6)' });
    const row1 = bankActCenter(bank.layouts, 'td/T_D_GM', 4, 15006);
    await rop3TapFrame(ctx, row1.x, row1.y, 'rop3-shell2-leaf-char-row1', { touch: false });
    const char1 = await poll(ctx.page, async () => {
      const st = await readShell(ctx.page);
      return st.leafTitle === expectChar1 ? { ok: true, value: st } : { ok: false, detail: `leafTitle=${st.leafTitle}` };
    }, { timeoutMs: 8000, intervalMs: 40, describe: 'char cursor follows the row tap' });
    assert.ok((char1.leafExtra ?? '').includes('cursor:1'), `cursor published (${char1.leafExtra})`);

    // Back to the menu, tab 1 twice opens KeywordMenu with its subject.
    await escapeUntil(ctx, (st) => st.leaf === 'closed', 'char leaf closes');
    const tab1 = bankActCenterPoint(bank, 1);
    await rop3TapFrame(ctx, tab1.x, tab1.y, 'rop3-shell2-tab1-move', { touch: false });
    await poll(ctx.page, async () => {
      const st = await readShell(ctx.page);
      return st.menuTab === '1' ? { ok: true, value: st } : { ok: false, detail: `menuTab=${st.menuTab}` };
    }, { timeoutMs: 8000, intervalMs: 40, describe: 'tab cursor moves to 1' });
    await rop3TapFrame(ctx, tab1.x, tab1.y, 'rop3-shell2-leaf-keyword', { touch: false });
    const kw = await poll(ctx.page, async () => {
      const st = await readShell(ctx.page);
      return st.leaf === 'keyword' ? { ok: true, value: st } : { ok: false, detail: `leaf=${st.leaf}` };
    }, { timeoutMs: 8000, intervalMs: 40, describe: 'KeywordMenu leaf opens' });
    assert.equal(kw.leafTitle, expectKw0, `keyword cursor 0 publishes the catalog subject (${expectKw0})`);

    // Keyword cell 1 (T_D_GM page 9 act 15011): cursor moves AND subject follows.
    await poll(ctx.page, async () => {
      const paper = await ctx.page.evaluate(() => document.getElementById('game')?.dataset?.rop3MenuFrame ?? '');
      return /"paper":13/.test(paper) ? { ok: true, value: paper } : { ok: false, detail: paper };
    }, { timeoutMs: 8000, intervalMs: 40, describe: 'the keyword sheet settles (paper 0xd)' });
    const cell1 = bankActCenter(bank.layouts, 'td/T_D_GM', 9, 15011);
    await rop3TapFrame(ctx, cell1.x, cell1.y, 'rop3-shell2-leaf-kw-cell1', { touch: false });
    const kw1 = await poll(ctx.page, async () => {
      const st = await readShell(ctx.page);
      return st.leafTitle === expectKw1 ? { ok: true, value: st } : { ok: false, detail: `leafTitle=${st.leafTitle}` };
    }, { timeoutMs: 8000, intervalMs: 40, describe: 'keyword cursor follows the cell tap' });
    assert.ok((kw1.leafExtra ?? '').includes('cursor:1'), `cursor published (${kw1.leafExtra})`);
    assert.ok(/bit:[0-3]/.test(kw1.leafExtra ?? ''), `live switch bit published (${kw1.leafExtra})`);

    const done = await escapeUntil(ctx, (st) => st.menu === 'closed' && st.leaf === 'closed', 'menu closes');
    assert.equal(done.state, 'idle', 'the room is idle after the menu closes');
    await checkpointShot(ctx, 'rop3-shell2-menu-leaves');
    ctx.record({ case: 'rop3-shell2-menu-leaves', char0: expectChar0, char1: expectChar1, kw0: expectKw0, kw1: expectKw1 });
    return { coverage: { maps: [1], endings: [], features: ['rop3', 'shell', 'leaves', 'char', 'keyword'] } };
  },
};

/** Tab-strip point for tab i (T_D_GM page-0 act 15000+i center). */
function bankActCenterPoint(bank, tab) {
  const z = bank.layouts['td/T_D_GM'].pages[0].zones[tab];
  return { x: Math.round((z.absX1 + z.absX2) / 2), y: Math.round((z.absY1 + z.absY2) / 2) };
}

/* ================= (2) HUD Mission + MiniMap leaves ================= */
const shell2HudLeaves = {
  id: 'rop3-shell2-hud-leaves',
  title: 'RoP3 shell wiring: the Mission (0x37) and MiniMap (0x39) HUD softkeys open their leaves with real catalog content and live switch bits',
  layer: 'browser-live',
  tags: ['rop3', 'game3', 'shell', 'leaves', 'mission', 'minimap'],
  timeoutMs: 240_000,
  run: async (ctx) => {
    const bank = rop3ShellBank();
    const cat = rop3CatalogData();
    const expectMission0 = getMissionTitle(cat, 0);
    assert.ok(expectMission0, 'catalogs carry mission titles');
    // Errata §7 (home for the retired leaves-blocker cases' goal assert):
    // goal -1 is chrome + two 8x2 dashes, never a hidden panel.
    assert.deepEqual(getGoalPanel(cat, -1).dashes.map((d) => [d.x, d.y, d.w, d.h]),
      [[116, 301, 8, 2], [116, 321, 8, 2]],
      'goal panel -1 state is chrome + two 8x2 dashes at (116,301)/(116,321)');

    await continueSeeded(ctx, 1, { label: 'rop3-shell2-hud-leaves' });
    const zones = hudZoneMap(bank.layouts['td/T_D_IG']);
    const mission = zoneCenter(zones.find((z) => z.act === 15002));
    const minimap = zoneCenter(zones.find((z) => z.act === 15003));

    // Mission softkey: native key AND the leaf with its title + switch bit.
    await rop3TapFrame(ctx, mission.x, mission.y, 'rop3-shell2-leaf-mission', { touch: false });
    const mis = await poll(ctx.page, async () => {
      const st = await readShell(ctx.page);
      if (st.hudError) throw new Error(`HUD seam error: ${st.hudError}`);
      return st.hudVmKey === '55' && st.leaf === 'mission'
        ? { ok: true, value: st } : { ok: false, detail: `hudVmKey=${st.hudVmKey} leaf=${st.leaf}` };
    }, { timeoutMs: 8000, intervalMs: 40, describe: 'mission softkey opens the leaf' });
    assert.equal(mis.leafTitle, expectMission0, `mission cursor 0 publishes the catalog title (${expectMission0})`);
    assert.ok(/cursor:0:bit:[01]:open:\d+\/20/.test(mis.leafExtra ?? ''),
      `live mission switch bit + open count published (${mis.leafExtra})`);
    assert.ok((mis.leafPaper ?? '').startsWith('15>'), `mission paper opened on mot 0xf (rop3LeafPaper=${mis.leafPaper})`);

    // MissionMenu_Render @0x8784c draws (and reaches checkTouchPoint) only on
    // the settled sheet (paper 0xf -> 0x11): wait for the native frame.
    await poll(ctx.page, async () => {
      const paint = await ctx.page.evaluate(() => document.getElementById('game')?.dataset?.rop3LeafPaint ?? null);
      return /^mission:17:/.test(paint ?? '') ? { ok: true, value: paint } : { ok: false, detail: `rop3LeafPaint=${paint}` };
    }, { timeoutMs: 8000, intervalMs: 40, describe: 'the mission sheet settles (paper 0x11)' });
    await checkpointShot(ctx, 'rop3-shell2-mission-leaf');

    // Mission grid cell 1 (T_D_IG page 0xa act 15004): cursor + title follow.
    const expectMission1 = getMissionTitle(cat, 1);
    const cell1 = bankActCenter(bank.layouts, 'td/T_D_IG', 0xa, 15004);
    await rop3TapFrame(ctx, cell1.x, cell1.y, 'rop3-shell2-mission-cell1', { touch: false });
    await poll(ctx.page, async () => {
      const st = await readShell(ctx.page);
      return st.leafTitle === expectMission1 ? { ok: true, value: st } : { ok: false, detail: `leafTitle=${st.leafTitle}` };
    }, { timeoutMs: 8000, intervalMs: 40, describe: 'mission cursor follows the cell tap' });

    // Same softkey again toggles the leaf closed (the HUD band stays live).
    await rop3TapFrame(ctx, mission.x, mission.y, 'rop3-shell2-leaf-mission-close', { touch: false });
    await poll(ctx.page, async () => {
      const st = await readShell(ctx.page);
      return st.leaf === 'closed' ? { ok: true, value: st } : { ok: false, detail: `leaf=${st.leaf}` };
    }, { timeoutMs: 8000, intervalMs: 40, describe: 'mission leaf toggles closed' });

    // MiniMap softkey: native key AND the leaf with floor/mot/goal panel.
    await rop3TapFrame(ctx, minimap.x, minimap.y, 'rop3-shell2-leaf-minimap', { touch: false });
    const mini = await poll(ctx.page, async () => {
      const st = await readShell(ctx.page);
      return st.hudVmKey === '57' && st.leaf === 'minimap'
        ? { ok: true, value: st } : { ok: false, detail: `hudVmKey=${st.hudVmKey} leaf=${st.leaf}` };
    }, { timeoutMs: 8000, intervalMs: 40, describe: 'minimap softkey opens the leaf' });
    assert.ok(/miniIdx:-?\d+:floor:\d+:mot:-?\d+:goal:(dashes:\d+|.+)/.test(mini.leafExtra ?? ''),
      `floor/mot/goal panel published from live VM state (${mini.leafExtra})`);
    await poll(ctx.page, async () => {
      const paint = await ctx.page.evaluate(() => document.getElementById('game')?.dataset?.rop3LeafPaint ?? null);
      return /^minimap:/.test(paint ?? '') ? { ok: true, value: paint } : { ok: false, detail: `rop3LeafPaint=${paint}` };
    }, { timeoutMs: 8000, intervalMs: 40, describe: 'MiniMap_Render painted' });
    await checkpointShot(ctx, 'rop3-shell2-minimap-leaf');
    await rop3TapFrame(ctx, minimap.x, minimap.y, 'rop3-shell2-leaf-minimap-close', { touch: false });
    const closed = await poll(ctx.page, async () => {
      const st = await readShell(ctx.page);
      return st.leaf === 'closed' ? { ok: true, value: st } : { ok: false, detail: `leaf=${st.leaf}` };
    }, { timeoutMs: 8000, intervalMs: 40, describe: 'minimap leaf toggles closed' });
    assert.equal(closed.state, 'idle', 'the room is idle with no leaf open');
    await checkpointShot(ctx, 'rop3-shell2-hud-leaves');
    ctx.record({ case: 'rop3-shell2-hud-leaves', mission0: expectMission0, mission1: expectMission1, minimap: mini.leafExtra });
    return { coverage: { maps: [1], endings: [], features: ['rop3', 'shell', 'leaves', 'mission', 'minimap'] } };
  },
};

/* ================= (3) Collection hub + ending gallery ================= */
const shell2Collection = {
  id: 'rop3-shell2-collection',
  title: 'RoP3 shell wiring: start-menu collection row mounts the CollMain hub and the ending gallery opens with real end titles',
  layer: 'browser-live',
  tags: ['rop3', 'game3', 'shell', 'collection', 'ending-gallery'],
  timeoutMs: 240_000,
  run: async (ctx) => {
    const bank = rop3ShellBank();
    const cat = rop3CatalogData();
    const expectEnd0 = getEndTitle(cat, 0);
    const expectEnd1 = getEndTitle(cat, 1);
    assert.ok(expectEnd0 && expectEnd1, 'the ending catalog carries real titles');
    const collActs = bank.layouts['td/T_D_MM'].pages[9].zones.map((z) => z.act);
    assert.ok(collActs.includes(15001) && collActs.includes(15004), 'T_D_MM page 9 carries the CollMain rows');
    const endCells = bank.layouts['td/T_D_MM'].pages[0xd].zones.filter((z) => z.act >= 15003 && z.act <= 15023);
    assert.equal(endCells.length, 21, 'T_D_MM page 0xd carries the 21 ending-gallery cells');

    await rop3Goto(ctx, { inspect: false });
    await waitRoP3Title(ctx, { label: 'rop3-shell2-collection' });
    await rop3TapTitleToMenu(ctx, 'rop3-shell2-coll-any', { touch: false });
    await waitTitlePhase(ctx, 'menu', 'rop3-shell2-coll-any');
    const r0 = ROP3_MAINMENU_ROWS[0].rect;
    await rop3TapFrame(ctx, Math.round(r0.x + r0.w / 2), Math.round(r0.y + r0.h / 2), 'rop3-shell2-coll-start', { touch: false });
    await waitTitlePhase(ctx, 'start', 'rop3-shell2-coll-start');
    await rop3WaitStartReady(ctx.page);

    // Start-menu row 2 (컬렉션 리스트): move then resolve into the hub.
    const sp2 = rop3StartMenuRowPoint(2);
    await rop3TapFrame(ctx, sp2.x, sp2.y, 'rop3-shell2-coll-row2-move', { touch: false });
    await poll(ctx.page, async () => {
      const st = await readShell(ctx.page);
      return st.titleEvent === 'start-move:2'
        ? { ok: true, value: st } : { ok: false, detail: `titleEvent=${st.titleEvent}` };
    }, { timeoutMs: 10000, intervalMs: 40, describe: 'start cursor moves to row 2' });
    await rop3TapFrame(ctx, sp2.x, sp2.y, 'rop3-shell2-coll-row2-open', { touch: false });
    const hub = await poll(ctx.page, async () => {
      const st = await readShell(ctx.page);
      if (st.titleError) throw new Error(`collection seam refused: ${st.titleError}`);
      return st.titleTarget === 'collection' && st.collection === 'mounted' && st.collectionView === 'main'
        ? { ok: true, value: st } : { ok: false, detail: `target=${st.titleTarget} collection=${st.collection} view=${st.collectionView}` };
    }, { timeoutMs: 8000, intervalMs: 40, describe: 'collection hub mounts' });
    // CollMain_Render @0x8d52c paints every title slice over the start
    // menu's paper (the native call list, tests/rop3-parity-notebook.test.js).
    await poll(ctx.page, async () => {
      const p = await ctx.page.evaluate(() => ({ paint: document.getElementById('game').dataset.rop3CollectionPaint ?? '', err: document.getElementById('game').dataset.rop3CollectionError ?? '' }));
      if (p.err) throw new Error(`collection paint failed: ${p.err}`);
      return /^main:17:\d+$/.test(p.paint) ? { ok: true, value: p } : { ok: false, detail: `paint=${p.paint}` };
    }, { timeoutMs: 8000, intervalMs: 40, describe: 'CollMain_Render frames land (paper 0x11)' });
    assert.ok(Array.isArray(hub.collectionRows) && hub.collectionRows.length === 4,
      'the hub publishes its four CollMain row titles (t/T_MAINM 0xd..0x10)');
    assert.ok(hub.collectionRows.every((t) => typeof t === 'string' && t.length > 0),
      `row titles are real text-bank strings (${JSON.stringify(hub.collectionRows)})`);

    // CollMain row 2 (ending list, act 15003): move then activate -> gallery.
    const row2 = bankActCenter(bank.layouts, 'td/T_D_MM', 9, 15003);
    await rop3TapFrame(ctx, row2.x, row2.y, 'rop3-shell2-coll-row2', { touch: false });
    await poll(ctx.page, async () => {
      const st = await readShell(ctx.page);
      return st.collectionAct === 'move:15003' ? { ok: true, value: st } : { ok: false, detail: `collectionAct=${st.collectionAct}` };
    }, { timeoutMs: 8000, intervalMs: 40, describe: 'hub cursor moves to the ending row' });
    await rop3TapFrame(ctx, row2.x, row2.y, 'rop3-shell2-coll-ending-open', { touch: false });
    const gallery = await poll(ctx.page, async () => {
      const st = await readShell(ctx.page);
      return st.collectionView === 'ending' ? { ok: true, value: st } : { ok: false, detail: `view=${st.collectionView}` };
    }, { timeoutMs: 8000, intervalMs: 40, describe: 'ending gallery opens' });
    assert.equal(gallery.collectionTitle, expectEnd0, `gallery cursor 0 publishes the catalog title (${expectEnd0})`);
    const sectionLabel = bank.raw ? null : null;
    assert.ok(typeof gallery.collectionSection === 'string' && gallery.collectionSection.length > 0,
      `section label published (${gallery.collectionSection})`);

    // Gallery cell 1 (act 15004): cursor moves AND the title follows.
    const cell1 = bankActCenter(bank.layouts, 'td/T_D_MM', 0xd, 15004);
    await rop3TapFrame(ctx, cell1.x, cell1.y, 'rop3-shell2-gallery-cell1', { touch: false });
    await poll(ctx.page, async () => {
      const st = await readShell(ctx.page);
      return st.collectionTitle === expectEnd1 ? { ok: true, value: st } : { ok: false, detail: `title=${st.collectionTitle}` };
    }, { timeoutMs: 8000, intervalMs: 40, describe: 'gallery cursor follows the cell tap' });

    // Close act (15000) returns to the hub; Escape closes the hub.
    const close = bankActCenter(bank.layouts, 'td/T_D_MM', 0xd, 15000);
    await rop3TapFrame(ctx, close.x, close.y, 'rop3-shell2-gallery-back', { touch: false });
    await poll(ctx.page, async () => {
      const st = await readShell(ctx.page);
      return st.collectionView === 'main' ? { ok: true, value: st } : { ok: false, detail: `view=${st.collectionView}` };
    }, { timeoutMs: 8000, intervalMs: 40, describe: 'gallery closes back to the hub' });
    await ctx.page.keyboard.press('Escape');
    await poll(ctx.page, async () => {
      const st = await readShell(ctx.page);
      return st.collectionView === 'closed' ? { ok: true, value: st } : { ok: false, detail: `view=${st.collectionView}` };
    }, { timeoutMs: 8000, intervalMs: 40, describe: 'hub closes' });
    await checkpointShot(ctx, 'rop3-shell2-collection');
    ctx.record({ case: 'rop3-shell2-collection', end0: expectEnd0, end1: expectEnd1 });
    return { coverage: { maps: [], endings: [], features: ['rop3', 'shell', 'collection', 'ending-gallery'] } };
  },
};

/* RETIRED (RoP3 consolidation): rop3-shell2-credits lived here. It proved the
 * same credits park→advance→release→resume lifecycle that rop3-shell-credits-wait
 * (rop3-cases.mjs) proves with two stronger legs — the tap fast-forward
 * (credits:fast while parked) and the resume-to-idle on scene 131 — plus the
 * room-paints-again probe merged in from this case. No assertion homeless. */

/* ================= (5) Gameover art: the strip + sprite are supplied =================
 * Also the home for the retired shell-gameover-wait record, now a proof:
 * mount -> accept -> free, and NO second mount (the reload re-fire is gone). */
const shell2GameoverArt = {
  id: 'rop3-shell2-gameover-art',
  title: 'RoP3 shell wiring: the gameover surface paints from the supplied host art (i/IMG_GO_GRA strip + the s/SPR_GOV/i/MGR_GOV sprite blit) with no fail-closed error, and the accept tears the mount down without re-arming a second death (native freeGameOver resume)',
  layer: 'browser-live',
  tags: ['rop3', 'game3', 'shell', 'gameover', 'art'],
  timeoutMs: 300_000,
  run: async (ctx) => {
    const term = rop3SceneTerminal(112);
    assert.equal(term.wait, 'gameover', `scene 112 drains to the gameover wait (got ${term.wait})`);

    await continueSeeded(ctx, 112, { label: 'rop3-shell2-gameover', idle: false });
    const reached = await poll(ctx.page, async () => {
      const st = await readShell(ctx.page);
      if (st.hostError) throw new Error(`host error: ${st.hostError}`);
      const over = st.state === 'gameover' || st.state === 'wait:gameover';
      return st.gameOver === 'active' && over ? { ok: true, value: st } : { ok: false, detail: `state=${st.state} gameover=${st.gameOver}` };
    }, { timeoutMs: 30000, intervalMs: 60, describe: 'the gameover surface owns the frame' });
    assert.equal(reached.gameOverId, String(term.endingId), `ending id matches op18 (${term.endingId})`);

    // Inert-input proof (home for the retired gameover blockers' early-tap
    // leg): a tap during the drawn states must not release the wait.
    const early = await poll(ctx.page, async () => {
      const st = await readShell(ctx.page);
      return st.gameOverPhase && st.gameOverPhase !== 'save-wait'
        ? { ok: true, value: st } : { ok: false, detail: `phase=${st.gameOverPhase}` };
    }, { timeoutMs: 10000, intervalMs: 20, describe: 'an early drawn frame' });
    assert.notEqual(early.gameOverPhase, 'save-wait', 'the inert tap lands before the save-wait state');
    await rop3TapFrame(ctx, 120, 200, 'rop3-shell2-gameover-inert', { touch: false });
    const inert = await poll(ctx.page, async () => {
      const st = await readShell(ctx.page);
      return st.gameOverWait === 'inert' ? { ok: true, value: st } : { ok: false, detail: `wait=${st.gameOverWait}` };
    }, { timeoutMs: 8000, intervalMs: 30, describe: 'early tap is inert' });
    assert.ok(inert.state === 'gameover' || inert.state === 'wait:gameover',
      `inert tap does not leave the gameover wait (state=${inert.state})`);

    // Run the machine to the save-wait state, collecting phases + paint audits.
    const phases = new Set();
    let paintedStrip = false;
    let paintedSprite = false;
    let paintError = null;
    const t0 = Date.now();
    for (;;) {
      const st = await readShell(ctx.page);
      if (st.gameOverPhase) phases.add(st.gameOverPhase);
      if (st.gameOverError) paintError = st.gameOverError;
      if (typeof st.gameOverPaint === 'string' && st.gameOverPaint.includes('gm-strip')) paintedStrip = true;
      if (typeof st.gameOverPaint === 'string'
        && /"kind":"sprite","action":\d+,"cell":\d+,"parts":[1-9]/.test(st.gameOverPaint)) paintedSprite = true;
      if (st.gameOverPhase === 'save-wait') break;
      if (Date.now() - t0 > 45000) {
        throw new Error(`never reached save-wait (phases=${[...phases].join(',')}, error=${st.gameOverError})`);
      }
      await ctx.page.waitForTimeout(40);
    }
    assert.ok([...phases].some((p) => p === 'fade-in' || p === 'sprites' || p === 'fade-out'),
      `the machine ran its drawn states (phases=${[...phases].join(',')})`);
    assert.equal(paintError, null, `no fail-closed paint error (got ${paintError})`);
    assert.equal(paintedStrip, true, 'a paint audit with the gm-strip tile ops was published (supplied art drew)');
    assert.equal(paintedSprite, true, 'the GOV sprite blitted (SP_drawSprite @0x444a4)');

    // D1: state 3 mounts the collection QuikSave modal (QuickSave_OnMsgOpen(1)
    // @0x4452c). The busy notice is t/T_SYS id 18 at width 80; the step-2
    // saveType(3) write swaps to the done notice id 19 at width 240.
    const busy = await poll(ctx.page, async () => {
      const st = await readShell(ctx.page);
      return st.gameOverModalMsg === '18'
        ? { ok: true, value: st } : { ok: false, detail: `modal=${st.gameOverModal} msg=${st.gameOverModalMsg}` };
    }, { timeoutMs: 8000, intervalMs: 20, describe: 'the collection busy notice (id 18)' });
    assert.equal(busy.gameOverModalWidth, '80', 'busy notice width 80 (@0x531a4)');
    assert.ok(busy.gameOverModal && busy.gameOverModal.length > 0,
      `busy notice text comes from t/T_SYS (got ${busy.gameOverModal})`);
    // D3: a key while the modal is open (before step 1) is consumed, never the
    // dismissal. Move back means: the first tap accepts and the save modal is
    // skipped (the old black-screen state 3).
    await rop3TapFrame(ctx, 120, 200, 'rop3-shell2-gameover-modal-swallow', { touch: false });
    const swallowed = await poll(ctx.page, async () => {
      const st = await readShell(ctx.page);
      return st.gameOverWait === 'inert' ? { ok: true, value: st } : { ok: false, detail: `wait=${st.gameOverWait}` };
    }, { timeoutMs: 5000, intervalMs: 20, describe: 'the first tap is consumed by the save modal' });
    assert.equal(swallowed.gameOver, 'active',
      `the first tap does not dismiss (gameover=${swallowed.gameOver})`);
    const doneModal = await poll(ctx.page, async () => {
      const st = await readShell(ctx.page);
      return st.gameOverModalMsg === '19'
        ? { ok: true, value: st } : { ok: false, detail: `modal=${st.gameOverModal} msg=${st.gameOverModalMsg}` };
    }, { timeoutMs: 8000, intervalMs: 20, describe: 'the collection done notice (id 19)' });
    assert.equal(doneModal.gameOverModalWidth, '240', 'done notice width 240 (@0x53298)');
    assert.ok(doneModal.gameOverModal && doneModal.gameOverModal.length > 0,
      `done notice text comes from t/T_SYS (got ${doneModal.gameOverModal})`);

    // The accept releases slot 18 and the native path does NOT re-arm it:
    // freeGameOver @0x43548 is pure teardown (no loader) and the interpreter
    // continues the chunk after op18 @0x4b30c, so the same death is never
    // mounted twice. The port used to re-enter scene 112 and re-fire op18 (a
    // second live mount, 38 re-fires across the corpus, zero credits) - that
    // was the pin here. Move back means: a second 'active' mount with the same
    // gameOverId after the accept, i.e. the reload death-loop is back.
    const preTap = await readShell(ctx.page);
    const acceptFrame = Number(preTap.gameOverFrame);
    assert.ok(Number.isFinite(acceptFrame) && acceptFrame > 0,
      `the first mount painted frames before the accept (gameOverFrame=${preTap.gameOverFrame})`);
    await rop3TapFrame(ctx, 120, 200, 'rop3-shell2-gameover-accept', { touch: false });
    await poll(ctx.page, async () => {
      const st = await readShell(ctx.page);
      return st.gameOverWait === 'accepted' ? { ok: true, value: st } : { ok: false, detail: `wait=${st.gameOverWait}` };
    }, { timeoutMs: 8000, intervalMs: 20, describe: 'the step-1 acknowledgement is taken' });
    const released = await poll(ctx.page, async () => {
      const st = await readShell(ctx.page);
      return st.gameOver !== 'active' ? { ok: true, value: st } : { ok: false, detail: `gameover=${st.gameOver} frame=${st.gameOverFrame}` };
    }, { timeoutMs: 8000, intervalMs: 20, describe: 'the accept tore the mount down (freeGameOver teardown)' });
    // [P3-C20/EG-004] The free resumes the op18 tail IN PLACE: its own manual
    // op55 HINT (scene 112 text 14) PARKS for the player (tickMovie @0x49f4c,
    // dwell byte 1 -> [em+0x7c]=1). Derive the literal from the staged scenario
    // AND pin the exact string.
    const hintText = rop3WorldModel().scenario.byScene.get(112).strings.entries[14].text;
    assert.equal(hintText, '{HINT&;남은 총알과 하무열 선택지에 유의.;늦은 경우 재시작도 방법이다.',
      'scene 112 text 14 is the post-death HINT literal');
    const heldHint = await poll(ctx.page, async () => {
      const st = await readShell(ctx.page);
      if (st.hostError) throw new Error(`host error: ${st.hostError}`);
      return st.state === 'wait:dialogue' && st.dialogueText === hintText
        ? { ok: true, value: st } : { ok: false, detail: `state=${st.state} text=${String(st.dialogueText).slice(0, 40)}` };
    }, { timeoutMs: 10000, intervalMs: 40, describe: 'the post-death HINT parks for the player' });
    assert.equal(heldHint.mainMenuVia, null, 'no menu hand-off while the HINT is held');
    // No second mount: sample for three seconds after the teardown. A fresh
    // 'active' whose frame is below the accept-time frame would be the next
    // epoch (mount() starts at frame 0) - the re-fire this case now forbids.
    // [P3-C20] The same samples also prove the HINT still owns the frame.
    let rearm = null;
    const t2 = Date.now();
    while (Date.now() - t2 < 3000) {
      const st = await readShell(ctx.page);
      assert.equal(st.state, 'wait:dialogue', 'the HINT wait still owns the frame');
      assert.equal(st.dialogueText, hintText, 'the HINT text is unchanged without a key');
      assert.equal(st.mainMenuVia, null, 'no menu hand-off during the HINT hold');
      if (st.gameOver === 'active' && Number(st.gameOverFrame) < acceptFrame) { rearm = st; break; }
      await ctx.page.waitForTimeout(40);
    }
    assert.equal(rearm, null,
      `the accept must not re-arm a second mount (got gameover=${rearm?.gameOver} id=${rearm?.gameOverId} frame=${rearm?.gameOverFrame})`);
    // The player's OK closes the HINT and the op28 tail hands off to the menu.
    await rop3TapFrame(ctx, 120, 200, 'rop3-shell2-gameover-hint-ok', { touch: false });
    await poll(ctx.page, async () => {
      const st = await readShell(ctx.page);
      return st.mainMenuVia === 'lw5:op28' && st.state === 'title'
        ? { ok: true, value: st } : { ok: false, detail: `via=${st.mainMenuVia} state=${st.state}` };
    }, { timeoutMs: 15000, intervalMs: 60, describe: 'the HINT OK hands off to the main menu (lw5:op28)' });

    ctx.record({
      case: 'rop3-shell2-gameover-art', endingId: reached.gameOverId, phases: [...phases],
      paintedStrip, inertWait: inert.gameOverWait, acceptFrame,
      releasedState: released.gameOver, rearm: null,
    });
    return { coverage: { maps: [112], endings: [], features: ['rop3', 'shell', 'gameover', 'art'] } };
  },
};

/* ================= (6+7) Pump walk: re-sync + delay journal republish ================= */
const shell2PumpResync = {
  id: 'rop3-shell2-pump-resync',
  title: 'RoP3 shell wiring: a door transition walked by the pump re-syncs the renderer + world cursor and republishes the completed delay journal on the new map',
  layer: 'browser-live',
  tags: ['rop3', 'game3', 'world-input', 'door-transition', 'resync'],
  timeoutMs: 180_000,
  run: async (ctx) => {
    const { page } = ctx;
    await continueSeeded(ctx, 92, { label: 'rop3-shell2-resync' });
    const scene92 = rop3WorldScene(92);
    const door = scene92.doors.find((d) => d.eventId === 5);
    assert.ok(door && door.w > 0 && door.h > 0, 'scene 92 carries the real door hotspot event 5');

    // Derive the tap point from the live world-nav anchor (view + camera),
    // polled: the run-landing seam publishes it once the room is up.
    const nav = await poll(page, async () => {
      const cur = await page.evaluate(() => {
        const d = document.getElementById('game')?.dataset ?? {};
        const read = (k) => { try { return d[k] ? JSON.parse(d[k]) : null; } catch { return null; } };
        return {
          cursor: read('rop3WorldCursor'),
          softkeyError: d.rop3SoftkeyError ?? '', hostError: d.rop3HostError ?? '', worldInput: d.rop3WorldInput ?? '',
        };
      });
      if (cur.softkeyError || cur.hostError || cur.worldInput) {
        throw new Error(`lanes dirty (softkey=${cur.softkeyError} host=${cur.hostError} input=${cur.worldInput})`);
      }
      return cur.cursor && cur.cursor.mapId === 92
        ? { ok: true, value: cur } : { ok: false, detail: `anchor=${JSON.stringify(cur.cursor)}` };
    }, { timeoutMs: 15000, intervalMs: 100, describe: 'world anchor on scene 92' });
    const cam = { camX: nav.cursor.camX, camY: nav.cursor.camY };
    const point = rop3TapPoint(door, nav.cursor, cam);
    assert.ok(point, 'the door hotspot is tappable under the live camera');

    await rop3TapFrame(ctx, point.lx, point.ly, 'rop3-shell2-door', { touch: false });
    const tapped = await poll(page, async () => {
      const st = await readShell(page);
      const dd = st.worldDispatch;
      return dd && dd.verb === 'dispatchEvent(2,5)'
        ? { ok: true, value: dd } : { ok: false, detail: JSON.stringify(dd) };
    }, { timeoutMs: 8000, intervalMs: 50, describe: 'door chunk dispatched' });
    // Gap 7a: [p3-G3 lane] the transition chunk leads op92 sound then op70
    // COVER-OUT and HOLDS there: Map_SetEffCoverOut @0x74238 arms the ramp
    // cell (strb r6,[r7,#0x70] @0x742b8) + effOn (strb #1,[r7,#0x75] @0x742b0)
    // + state 5 (mov r0,#5; bl #0x71798 @0x742a0-68), and
    // EventMgr_tickMovie @0x49d7c routes the map-effect class to its busy
    // epilogue @0x49f70 (mvn r2,#0; strb r2,[em,#8]) — the port's 'screenFx'
    // park (pack-2 9a4ecef F4 shape; G1's screen-effect waits). Move back
    // means: falling through the cover op to the later op13 'delay' again.
    assert.equal(tapped.mapBefore, 92, 'dispatched from scene 92');
    assert.equal(tapped.waitAfter, 'screenFx', 'parked ON the cover-out ramp at the tap instant (@0x74238 +0x70/+0x75)');
    assert.ok(tapped.effects.includes('sound') && tapped.effects.includes('coverOut'),
      `leading ops in the tap journal (${JSON.stringify(tapped.effects)})`);

    // Gap 6: the pump walks to scene 93 AND re-syncs the renderer + cursor.
    const walked = await poll(page, async () => {
      const st = await readRoP3HostState(page);
      if (st.hostError) throw new Error(`host seam error: ${st.hostError}`);
      return st.map === 93 && (st.idle === '1' || st.state === 'idle')
        ? { ok: true, value: st } : { ok: false, detail: `map=${st.map} state=${st.state} idle=${st.idle}` };
    }, { timeoutMs: 20000, intervalMs: 80, describe: 'engine walked to map 93' });
    assert.equal(walked.map, 93, 'the door chunk entered the target scene inside the VM');
    const anchor = await poll(page, async () => {
      const cur = await page.evaluate(() => {
        try { return JSON.parse(document.getElementById('game')?.dataset?.rop3WorldCursor ?? 'null'); } catch { return null; }
      });
      return cur && cur.mapId === 93
        ? { ok: true, value: cur } : { ok: false, detail: `anchor=${JSON.stringify(cur)}` };
    }, { timeoutMs: 15000, intervalMs: 100, describe: 'world cursor re-anchored to map 93' });
    assert.equal(anchor.mapId, 93, 'the world cursor re-anchored to the new map');
    const lit = await canvasLitPixels(page);
    assert.ok(lit.lit > 200, `the re-synced room paints (lit ${lit.lit})`);

    // Gap 7b: the parked journal republishes completed on the NEW map with the
    // walk's own transition/mapLoad effects instead of being dropped.
    const done = await poll(page, async () => {
      const dd = await page.evaluate(() => {
        try { return JSON.parse(document.getElementById('game')?.dataset?.rop3WorldDispatch ?? 'null'); } catch { return null; }
      });
      return dd && dd.completed === true && dd.mapAfter === 93 && dd.verb === 'dispatchEvent(2,5)'
        ? { ok: true, value: dd } : { ok: false, detail: JSON.stringify(dd) };
    }, { timeoutMs: 8000, intervalMs: 60, describe: 'completed journal republished on map 93' });
    assert.ok(done.effects.includes('transition'), `walk transition in the journal (${JSON.stringify(done.effects)})`);
    assert.ok(done.effects.includes('mapLoad') || done.effects.includes('mapEnter'),
      `map handoff in the journal (${JSON.stringify(done.effects)})`);
    await checkpointShot(ctx, 'rop3-shell2-pump-resync');
    ctx.record({ case: 'rop3-shell2-pump-resync', tap: tapped.effects, done: done.effects });
    return { coverage: { maps: [92, 93], endings: [], features: ['rop3', 'shell', 'world-input', 'door-transition', 'resync'] } };
  },
};

/* ================= (SB-19) Front menus + NetMenu under the local service ================= */
const shell2FrontNet = {
  id: 'rop3-shell2-front-net',
  title: 'RoP3 shell wiring: main-menu row 4 opens the community hub, the ranking board answers locally, the survey softkey reaches the survey menu, and options row 4 enters the data-management state',
  layer: 'browser-live',
  tags: ['rop3', 'game3', 'shell', 'front', 'netmenu'],
  timeoutMs: 240_000,
  run: async (ctx) => {
    const { page } = ctx;
    await rop3Goto(ctx, { inspect: false });
    await waitRoP3Title(ctx, { label: 'rop3-shell2-front-net' });
    await rop3TapTitleToMenu(ctx, 'rop3-shell2-front-any', { touch: false });
    await waitTitlePhase(ctx, 'menu', 'rop3-shell2-front-any');
    const waitShell = (want, describe) => poll(page, async () => {
      const st = await readShell(page);
      return want(st) ? { ok: true, value: st } : { ok: false, detail: `front=${st.front} paint=${st.frontPaint} state=${st.netState} page=${st.netPage}` };
    }, { timeoutMs: 15000, intervalMs: 80, describe });
    // Row 4 (community): move, then activate (>= 150ms spacing avoids frame-retention drop).
    const r4 = ROP3_MAINMENU_ROWS[4].rect;
    const cx4 = Math.round(r4.x + r4.w / 2); const cy4 = Math.round(r4.y + r4.h / 2);
    await rop3TapFrame(ctx, cx4, cy4, 'rop3-shell2-front-comm-move', { touch: false });
    await page.waitForTimeout(160);
    await rop3TapFrame(ctx, cx4, cy4, 'rop3-shell2-front-comm', { touch: false });
    await waitShell((st) => st.front === 'comm' && st.frontPaint === 'comm:17', 'community hub paints on the settled sheet');
    await page.keyboard.press('Enter'); // ranking row
    await page.keyboard.press('Enter'); // board consent screen
    await page.keyboard.press('Enter'); // connect -> local board
    const board = await waitShell((st) => st.netState === '3' && /^net:17$/.test(st.frontPaint ?? ''), 'the local ranking board paints');
    assert.ok(!board.frontError, `front paint error: ${board.frontError}`);
    await checkpointShot(ctx, 'rop3-shell2-front-board');
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await waitTitlePhase(ctx, 'menu', 'rop3-shell2-front-back');
    // Bottom-right softkey: the survey entry.
    await rop3TapFrame(ctx, 206, 386, 'rop3-shell2-front-survey', { touch: false });
    await waitShell((st) => st.front === 'surveymain', 'survey consent opens');
    await page.keyboard.press('Enter');
    await waitShell((st) => st.netState === '5', 'the survey menu answers with the local date');
    await checkpointShot(ctx, 'rop3-shell2-front-survey');
    await page.keyboard.press('Escape');
    await waitTitlePhase(ctx, 'menu', 'rop3-shell2-front-survey-back');
    // Options row 4 (data management) enters the offline DSP state and backs out.
    const r2 = ROP3_MAINMENU_ROWS[2].rect;
    const cx2 = Math.round(r2.x + r2.w / 2); const cy2 = Math.round(r2.y + r2.h / 2);
    await rop3TapFrame(ctx, cx2, cy2, 'rop3-shell2-front-opt-move', { touch: false });
    await page.waitForTimeout(160);
    await rop3TapFrame(ctx, cx2, cy2, 'rop3-shell2-front-opt', { touch: false });
    await waitShell((st) => st.titleLeaf === 'opt' && st.titleLeafPaint === 'opt:17', 'options sheet settles');
    for (let i = 0; i < 4; i += 1) await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    const dsp = await waitShell((st) => st.netState === '30' && st.netPage === '45', 'data-management state 30 on page 45');
    assert.ok(!dsp.frontError, `front paint error: ${dsp.frontError}`);
    await page.keyboard.press('Escape');
    await waitShell((st) => st.titleLeaf === 'opt', 'back on the options sheet');
    await page.keyboard.press('Escape');
    await waitTitlePhase(ctx, 'menu', 'rop3-shell2-front-opt-back');
    ctx.record({ case: 'rop3-shell2-front-net', board: board.frontPaint, dsp: dsp.netState });
    return { coverage: { maps: [], endings: [], features: ['rop3', 'shell', 'front', 'netmenu'] } };
  },
};

/* --------------------------- registration export -------------------------- */

export const rop3ShellCases = [
  shell2MenuTabsPaper,
  shell2MenuLeaves,
  shell2HudLeaves,
  shell2Collection,
  shell2GameoverArt,
  shell2PumpResync,
  shell2FrontNet,
];

// Direct-load form for QA_HEADLESS_CASES=tests/headless/rop3-shell-cases.mjs.
export const cases = rop3ShellCases;

/** Title_KeyPressed @0x3ff44 is MOTION-driven, not key-driven: a tap during
 *  the motion-0 intro only skips to idle (changeSprMot(1)); a tap in idle
 *  starts the exit animation (changeSprMot(5)) whose overrun calls
 *  Title_goNextState. Tap until the main menu is up, re-checking the phase
 *  before every tap so no tap lands on a main-menu row. Taps during the
 *  native EA828/EA-logo boot splash (MainFrame_NullKey) are swallowed. */
async function rop3TapTitleToMenu(ctx, label, opts) {
  for (let i = 0; i < 24; i += 1) {
    const phase = await ctx.page.evaluate(() => document.getElementById('game')?.dataset?.rop3TitlePhase ?? null);
    if (phase === 'menu') return;
    await rop3TapFrame(ctx, 120, 200, i === 0 ? label : `${label}#${i}`, opts);
    await ctx.page.waitForTimeout(700);
  }
}

/** StartMenu_KeyPressed @0x8ee40 / Render gate @0x8ebd8: the start menu takes
 *  input only once its paper (motion 0xf) has settled at 0x11; the adapter
 *  publishes rop3StartReady=1 from that frame on. */
async function rop3WaitStartReady(page) {
  for (let i = 0; i < 100; i += 1) {
    const r = await page.evaluate(() => document.getElementById('game')?.dataset?.rop3StartReady ?? null);
    if (r === '1' || r === null) return;
    await page.waitForTimeout(50);
  }
}
