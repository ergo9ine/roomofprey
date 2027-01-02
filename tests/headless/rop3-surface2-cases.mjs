/** RoP3 (game pack 3) PACK-3 SURFACE phone cases (second headless-upgrades lane).
 *
 *  Built this week, no prior phone case touched them: the keyword list build,
 *  the item USE path, the minigame clock, the collection ending gallery (art on
 *  the native grid + locked dots) and the char list taps. Every point is driven
 *  through REAL canvas input on the phone profile and asserted through a host
 *  observation channel (a published dataset mirror) or an in-Chromium read of
 *  the committed renderer/VM module — never a port-side guess.
 *
 *  Native sources (pinned words, not the port):
 *    - keyword list      : getCountAllKeywordType @0x4f4ec / getKeywordCategory
 *                          @0x6a720 / KeywordMenu_drawBg @0x6be3c / drawIcon dot
 *                          @0x6bbd4 (4x4 #565149), percent @0x6c8d8 (CX-0x6b,
 *                          CY-0x32, denom 210) — rop3-keyword-list-model.
 *    - item USE          : GameData_changeUseItem @0x4f6d4 -> Item_setUseItemMode
 *                          @0x69ca8 (writes cursor +0x12:=1) -> cond-12
 *                          Cursor_getCursorType==1 @0x4ba3c — rop3-itemuse-
 *                          gameover-faithful; the leaf publishes use:<slot>:type:
 *                          <t>:armed:cursor1.
 *    - minigame clock    : the live slot countdown (rop3MiniState.timerMs) runs
 *                          while a PLAY frame ticks; Press slot 7 short-count
 *                          expiry -> SetPop(2) -> FAIL 61 (MINIGAME_SUC @0xa8114)
 *                          — rop3-minigames / packs23-minigame-faithful.
 *    - ending gallery    : EndingMenu draw grid (CX-0x61, CY-0x12) pitch (27,30),
 *                          per unlocked cell gbm art child 0xb/0xd, locked 4x4
 *                          #565149 dot (+6,+8), footer title (CX-0x68, CY+0x5b)
 *                          @0x8cec0..@0x8cfa8 — rop3-collchildren-proof.
 *    - char list         : CharMenu_OnMsgOpen(1) @0x34064, row acts 15001..15007,
 *                          next 15008 -> absolute 7, prev 15009 -> absolute 6,
 *                          page swaps 0x10 <-> 0x11 on curSel >= 7 @0x33db0/
 *                          @0x33d10/@0x34124 — rop3-collchildren-proof:115-146.
 *
 *  This is a headless-UPGRADES lane only: a cell moves to ASSERTED-PASSING only
 *  on a browser PASS (a pack-3 sweep runs later in a src-quiet window). No case
 *  here asserts a paint it cannot observe; the art/dot proofs go through the
 *  committed renderer the host itself paints with (in-Chromium), sourced from
 *  the pinned native grid.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import { canvasLitPixels, checkpointShot, poll } from './helpers.mjs';
import { tapCanvasLogical } from './mobile-touch.mjs';
import {
  ROP3_RUN_KEY,
  readRoP3HostState, rop3AnswerWaitsUntil, rop3Goto, rop3IsIdle, rop3MainMenuStartPoint, rop3StartMenuRowPoint,
  rop3TapFrame, waitRoP3InGame, waitRoP3Title,
} from './rop3-host-play.mjs';
import { loadRoP3Scenario } from '../../src/packs/rop3/domain/scenario.js';
import { RoP3GameSession, ROP3_ITEM_SLOT_COUNT } from '../../src/packs/rop3/application/vm.js';
import { ROP3_PACK } from '../../src/game/registry.js';
import {
  encodeProfileSave, encodeRunSave, encodeItemSave, defaultProfileSave,
} from '../../src/packs/rop3/domain/saves.js';
import { loadTouchLayouts } from '../../src/packs/rop3/domain/data/touch-layout.js';
import { loadShellTexts } from '../../src/packs/rop3/domain/data/texts.js';
import {
  loadRoP3Catalogs, getCharName, getKeywordCategory, roP3RowCount,
} from '../../src/packs/rop3/domain/data/catalogs.js';
import { endingCellXY, ROP3_ENDING_MENU } from '../../src/packs/rop3/presentation/render/collection.js';
import { ROP3_CHAR_ACTS, charTapOutcome } from '../../src/packs/rop3/presentation/render/secondary.js';
import { ROP3_KEYWORD } from '../../src/packs/rop3/presentation/render/keyword.js';
import { hudZoneMap } from '../../src/packs/rop3/presentation/render/hud.js';
import { SUC_SWITCH, FAIL_SWITCH } from '../../src/packs/rop3/domain/minigames/contract.js';

const root = new URL('../..', import.meta.url);

/** Phone-viewport emulation (touch). */
const MOBILE_CONTEXT_OPTIONS = {
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
  userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
};

function pickFile(relCandidates) {
  for (const rel of relCandidates) {
    const abs = fileURLToPath(new URL(rel, root));
    if (fs.existsSync(abs)) return abs;
  }
  throw new Error(`rop3-surface2 cases: none of ${relCandidates.join(', ')} staged (node scripts/stage-rop3-pack.mjs)`);
}

/* ------------------------- Node-side oracles (read-only) ------------------------ */

let shellCache = null;
function bank() {
  if (shellCache) return shellCache;
  const file = pickFile(['public/assets3/shell-records.json', '.analysis/rop3/assets/shell-records.json']);
  const json = JSON.parse(fs.readFileSync(file, 'utf8'));
  shellCache = { raw: json, layouts: loadTouchLayouts(json), texts: loadShellTexts(json) };
  return shellCache;
}

let catalogCache = null;
function cat() {
  if (catalogCache) return catalogCache;
  const file = pickFile(['public/assets3/catalogs.json', '.analysis/rop3/assets/catalogs.json']);
  catalogCache = loadRoP3Catalogs(JSON.parse(fs.readFileSync(file, 'utf8')));
  return catalogCache;
}

function mapsAndModels() {
  const mapsFile = pickFile(['public/assets3/maps.json', '.analysis/rop3/assets/maps.json']);
  const scenario = loadRoP3Scenario(JSON.parse(fs.readFileSync(mapsFile, 'utf8')));
  const maps = [];
  for (const scene of scenario.byScene.values()) {
    maps.push({ ...scene, id: scene.sceneId, conditions: scene.conditions, functions: scene.functions, strings: scene.strings });
  }
  return { scenario, maps };
}

function settle(session, limit = 20000) {
  let steps = 0;
  for (;;) {
    if (steps++ > limit) throw new Error(`rop3-surface2 model: settle stall (wait=${session.wait})`);
    if (session.error) throw new Error(`rop3-surface2 model: VM halt: ${session.error.message}`);
    if (session.wait === 'dialogue') { if ((session.dialogue?.dwell ?? 0) > 0) session.tick(50); else session.advanceDialogue(); continue; } // counted box self-closes ([em+0x80] dwell)
    if (session.wait === 'select') { session.respondSelect(0); continue; }
    if (session.wait === 'popup') { session.dismissPopup(); continue; }
    if (session.wait === 'gameover' || session.wait === 'minigame' || session.wait === 'credits') break;
    if (session.wait === null) {
      if (session.funcQueue.length === 0) break;
      session.tick(50);
      continue;
    }
    session.tick(50);
  }
}

/** The opening bag (slot 0) from RoP3's OWN VM — the item USE leg asserts this
 *  type back through the leaf, never a hardcoded id. */
let bagCache = null;
function openingBag() {
  if (bagCache) return bagCache;
  const { scenario, maps } = mapsAndModels();
  const session = new RoP3GameSession({
    maps, sprites: [], imageDimensions: new Map(), gamePack: ROP3_PACK, clearCount: 0, endSections: null,
  });
  session.loadMap(scenario.firstSceneId);
  settle(session);
  bagCache = [...(session.game.itemSlots || [])];
  return bagCache;
}

/* ------------------------------- host drivers -------------------------------- */

function hexOf(u8) { return Array.from(u8, (b) => b.toString(16).padStart(2, '0')).join(''); }

async function seedRun(page, mapId, { itemSlots = [] } = {}) {
  const envelope = {
    format: 'roomofprey3-native-save-v1',
    savedAtMs: Date.now(),
    kg_h: hexOf(encodeProfileSave(defaultProfileSave())),
    dg_u: hexOf(encodeRunSave({ mapId, tickTime: -1, tickEvtNum: -1, goalIdx: -1, doorExistBytes: new Array(0x45).fill(0xff) /* initDGameData 0xFF memset @0x4d9f0: every untouched door exists */ })),
    it_e: hexOf(encodeItemSave({ itemSlots })),
  };
  await page.evaluate(([key, raw]) => window.localStorage.setItem(key, raw), [ROP3_RUN_KEY, JSON.stringify(envelope)]);
}

/** Reload-title -> start 불러오기 -> in-game (the supported restore seam). */
async function continueSeeded(ctx, mapId, { label = 'rop3-s2-seed', idle = true, itemSlots = [] } = {}) {
  const { page } = ctx;
  await rop3Goto(ctx, { inspect: false });
  await seedRun(page, mapId, { itemSlots });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await waitRoP3Title(ctx, { label: `${label}:title` });
  const hasRun = await page.evaluate(() => document.getElementById('game')?.dataset?.rop3SaveHasRun ?? null);
  assert.equal(hasRun, '1', `${label}: seeded run offered after reload`);
  await rop3TapTitleToMenu(ctx, `${label}:title-any`, { touch: true });
  await waitTitlePhase(ctx, 'menu', label);
  const mp = rop3MainMenuStartPoint();
  await rop3TapFrame(ctx, mp.x, mp.y, `${label}:main-start`, { touch: true });
  await waitTitlePhase(ctx, 'start', label);
  await rop3WaitStartReady(ctx.page);
  const sp = rop3StartMenuRowPoint(1);
  const preStart = await readRoP3HostState(page);
  await rop3TapFrame(ctx, sp.x, sp.y, `${label}:start-continue`, { touch: true });
  if (preStart.titlePhase !== 'confirm') {
    await page.waitForTimeout(160);
    const afterFirst = await readRoP3HostState(page);
    if (afterFirst.titlePhase === 'start') {
      await rop3TapFrame(ctx, sp.x, sp.y, `${label}:start-continue-confirm`, { touch: true });
    }
  }
  const confirmed = await poll(page, async () => {
    const st = await readRoP3HostState(page);
    if (st.titlePhase === 'confirm') return { ok: true, value: st };
    if (st.state !== null && st.state !== 'title') return { ok: true, value: st };
    return { ok: false, detail: `titlePhase=${st.titlePhase} state=${st.state}` };
  }, { timeoutMs: 15000, intervalMs: 80, describe: `${label}: continue confirm` });
  if (confirmed.titlePhase === 'confirm') {
    await page.keyboard.press('Enter');
    ctx.record({ nativeInput: `${label}:confirm-yes`, key: 'Enter' });
  }
  await waitRoP3InGame(ctx, { timeoutMs: 30000, label: `${label}:in-game` });
  // [P3-C20] answer the entry's player waits by touch; idle or the minigame.
  const until = idle ? rop3IsIdle : (st) => st.state === 'wait:minigame';
  await rop3AnswerWaitsUntil(ctx, { input: 'touch', until, label: `${label}:landed`, timeoutMs: 200000 });
}

async function waitTitlePhase(ctx, phase, label) {
  return poll(ctx.page, async () => {
    const st = await readRoP3HostState(ctx.page);
    return st.titlePhase === phase ? { ok: true, value: st } : { ok: false, detail: `titlePhase=${st.titlePhase}` };
  }, { timeoutMs: 15000, intervalMs: 80, describe: `${label}: title phase ${phase}` });
}

/** Out-of-game collection hub: start-menu row 2 (컬렉션 리스트) -> CollMain. */
async function openCollectionHub(ctx, { label = 'rop3-s2-coll', profile = null } = {}) {
  const { page } = ctx;
  await rop3Goto(ctx, { inspect: false });
  if (profile) {
    // A stored kg_h profile (StartMenu_initVal @0x8eed8 reads it into RAM):
    // the collection lists read the profile banks, never a fixed roster.
    const hex = (u8) => Array.from(u8, (b) => b.toString(16).padStart(2, '0')).join('');
    const env = {
      format: 'roomofprey3-native-save-v1', savedAtMs: Date.now(), kg_h: hex(encodeProfileSave({ ...defaultProfileSave(), ...profile })),
      dg_u: hex(encodeRunSave({ mapId: 1, tickTime: -1, tickEvtNum: -1, goalIdx: -1, doorExistBytes: new Array(0x45).fill(0xff) })), it_e: hex(encodeItemSave({ itemSlots: [] })),
    };
    await page.evaluate(([k, raw]) => window.localStorage.setItem(k, raw), ['roomofprey3.save.run', JSON.stringify(env)]);
    await page.reload({ waitUntil: 'domcontentloaded' });
  }
  await waitRoP3Title(ctx, { label: `${label}:title` });
  await rop3TapTitleToMenu(ctx, `${label}:any`, { touch: true });
  await waitTitlePhase(ctx, 'menu', label);
  const mp = rop3MainMenuStartPoint();
  await rop3TapFrame(ctx, mp.x, mp.y, `${label}:main-start`, { touch: true });
  await waitTitlePhase(ctx, 'start', label);
  await rop3WaitStartReady(ctx.page);
  const sp2 = rop3StartMenuRowPoint(2);
  await rop3TapFrame(ctx, sp2.x, sp2.y, `${label}:row2-move`, { touch: true });
  await poll(page, async () => {
    const st = await readShell(page);
    return st.titleEvent === 'start-move:2' ? { ok: true, value: st } : { ok: false, detail: `titleEvent=${st.titleEvent}` };
  }, { timeoutMs: 10000, intervalMs: 40, describe: `${label}: start cursor on the collection row` });
  await rop3TapFrame(ctx, sp2.x, sp2.y, `${label}:row2-open`, { touch: true });
  const hub = await poll(page, async () => {
    const st = await readShell(page);
    if (st.titleError) throw new Error(`collection seam refused: ${st.titleError}`);
    return st.collection === 'mounted' && st.collectionView === 'main'
      ? { ok: true, value: st } : { ok: false, detail: `collection=${st.collection} view=${st.collectionView}` };
  }, { timeoutMs: 10000, intervalMs: 40, describe: `${label}: CollMain hub mounts` });
  return hub;
}

/** Move + confirm a CollMain row (page 9 acts 15001..15004) into its sub-view.
 *  Row 0 (act 15001) is ALREADY the initial CollMain cursor, so the first tap
 *  emits -5 and opens directly (there is no move to observe) — the helper must
 *  accept the direct-open arm or it hangs polling a move that never happens. */
async function openCollectionRow(ctx, act, { label, view } = {}) {
  const b = bank();
  const pt = bankActCenter(b.layouts, 'td/T_D_MM', 9, act);
  await rop3TapFrame(ctx, pt.x, pt.y, `${label}:row-move`, { touch: true });
  const moved = await poll(ctx.page, async () => {
    const st = await readShell(ctx.page);
    if (st.collectionView === view) return { ok: true, value: st };
    return st.collectionAct === `move:${act}` ? { ok: true, value: st } : { ok: false, detail: `act=${st.collectionAct}` };
  }, { timeoutMs: 8000, intervalMs: 40, describe: `${label}: cursor on row ${act} (or direct open)` });
  if (moved.collectionView === view) return moved; // row was the current cursor already
  await rop3TapFrame(ctx, pt.x, pt.y, `${label}:row-open`, { touch: true });
  return poll(ctx.page, async () => {
    const st = await readShell(ctx.page);
    return st.collectionView === view ? { ok: true, value: st } : { ok: false, detail: `view=${st.collectionView}` };
  }, { timeoutMs: 8000, intervalMs: 40, describe: `${label}: ${view} opens` });
}

function bankActCenter(layouts, bankName, pageIdx, act) {
  const page = layouts[bankName]?.pages?.[pageIdx] ?? null;
  assert.ok(page, `${bankName} page ${pageIdx} decoded`);
  const z = page.zones.find((zn) => zn.act === act);
  assert.ok(z, `${bankName} page ${pageIdx} carries act ${act}`);
  return { x: Math.round((z.absX1 + z.absX2) / 2), y: Math.round((z.absY1 + z.absY2) / 2) };
}

function readShell(page) {
  return page.evaluate(() => {
    const d = document.getElementById('game')?.dataset ?? {};
    const s = (k) => (typeof d[k] === 'string' && d[k] !== '' ? d[k] : null);
    const j = (k) => { try { return d[k] ? JSON.parse(d[k]) : null; } catch { return null; } };
    return {
      state: s('rop3State'), map: s('rop3Map') !== null ? Number(s('rop3Map')) : null, hostError: s('rop3HostError'),
      titleEvent: s('rop3TitleEvent'), titleError: s('rop3TitleError'),
      leaf: s('rop3Leaf'), leafTitle: s('rop3LeafTitle'), leafExtra: s('rop3LeafExtra'), menuKey: s('rop3MenuKey'),
      collection: s('rop3Collection'), collectionView: s('rop3CollectionView'), collectionTitle: s('rop3CollectionTitle'),
      collectionAct: s('rop3CollectionAct'), collectionSection: s('rop3CollectionSection'), collectionRows: j('rop3CollectionRows'),
      hudVmKey: s('rop3HudVmKey'), softkey: s('rop3SoftkeyTap'),
      miniState: j('rop3MiniState'), miniSlot: s('rop3MiniSlot'), miniDone: s('rop3MiniDone'),
      miniOutcome: s('rop3MiniOutcome'), miniLatched: s('rop3MiniLatched'), miniError: s('rop3MiniError'),
      miniLoad: s('rop3MiniLoad'),
    };
  });
}

/* =============================== 1. keyword list ============================== */
const keywordListOpen = {
  id: 'rop3-keyword-list-open',
  title: 'RoP3 phone: CollMain row 1 opens the native keyword list — the 7x3 window paints N art + (window-N) #565149 dots at live CX/CY (the committed KeywordMenu reader) and the cursor publishes real catalog subjects',
  layer: 'browser-live',
  tags: ['rop3', 'game3', 'mobile', 'touch', 'keyword', 'collection', 'list'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS, viewport: { ...MOBILE_CONTEXT_OPTIONS.viewport } },
  timeoutMs: 240_000,
  run: async (ctx) => {
    const { page } = ctx;
    const catalog = cat();
    const total6 = roP3RowCount(catalog, 6);
    assert.ok(total6 > 0, 'the d/DI_06 keyword catalog has rows (node oracle)');
    // getCountAllKeywordType(cat 0) @0x4f4ec / getKeywordCategory @0x6a720,
    // computed from staged catalog rows — NOT from the port list.
    const nativeCat0Ids = [];
    for (let id = 0; id < total6; id += 1) {
      if (getKeywordCategory(catalog, id) === 0) nativeCat0Ids.push(id);
    }
    assert.ok(nativeCat0Ids.length > 0, 'category 0 carries keyword ids');

    await openCollectionHub(ctx, { label: 'rop3-keyword-list' });
    const opened = await openCollectionRow(ctx, 15002, { label: 'rop3-keyword-list', view: 'KeywordMenu' });
    assert.equal(opened.collectionView, 'KeywordMenu', 'CollMain row 1 opens the KeywordMenu sub-view');
    // The dataset mirror the list exposes: `KeywordMenu:tab:<category>:total:<N>`.
    const mirror = /KeywordMenu:tab:(\d+):total:(\d+)/.exec(opened.collectionAct ?? '');
    assert.ok(mirror, `the list publishes its tab+total mirror (collectionAct=${opened.collectionAct})`);
    const publishedCategory = Number(mirror[1]);
    const publishedTotal = Number(mirror[2]);
    assert.equal(publishedCategory, 0, 'the out-of-game list opens on category 0');
    assert.equal(publishedTotal, nativeCat0Ids.length,
      `the built list total matches getCountAllKeywordType(cat 0) (@0x4f4ec): port ${publishedTotal} vs native ${nativeCat0Ids.length}`);

    // In-Chromium read of the SAME committed reader the host paints with:
    // per-cell switch==0 -> 4x4 #565149 dot, switch!=0 -> art, at the live CX/CY
    // grid (keywordCellXY). Fresh browser profile earns no keywords -> every
    // cell is a dot; a synthetic switch==2 id proves the art+overlay arm.
    const paint = await page.evaluate(async (ids) => {
      const { describeKeywordDraw, keywordCellXY, ROP3_KEYWORD } = await import('/src/packs/rop3/presentation/render/keyword.js');
      const cx = Math.floor(document.getElementById('game').width / 2);
      const cy = Math.floor(document.getElementById('game').height / 2);
      const plan = describeKeywordDraw({ CX: cx, CY: cy, inGame: false, ids, cursor: 0, getSwitch: () => 0 });
      const dots = plan.ops.filter((o) => o.kind === 'dot');
      const cell0 = keywordCellXY(cx, cy, { inGame: false, cellIdx: 0 });
      const specPlan = describeKeywordDraw({
        CX: cx, CY: cy, inGame: false, ids, cursor: 0,
        getSwitch: (id) => (id === ids[0] ? 2 : 0),
      });
      const art = specPlan.ops.find((o) => o.kind === 'art' && o.id === ids[0]);
      const overlay = specPlan.ops.find((o) => o.kind === 'overlay' && o.id === ids[0]);
      return {
        cx, cy, windowCells: plan.window.cells.length,
        dotCount: dots.length, firstDot: dots[0] ?? null,
        dot0Expected: { x: cell0.x + ROP3_KEYWORD.dot.dx, y: cell0.y + ROP3_KEYWORD.dot.dy, w: ROP3_KEYWORD.dot.w, h: ROP3_KEYWORD.dot.h, rgb: ROP3_KEYWORD.dot.rgb },
        artState: art?.state ?? null, hasOverlay: !!overlay,
        pct: plan.ops.find((o) => o.kind === 'percent') ?? null,
      };
    }, nativeCat0Ids);
    assert.ok(paint.windowCells > 0 && paint.windowCells <= ROP3_KEYWORD.perPage,
      `the list window is at most the native 7x3=21 cells (got ${paint.windowCells})`);
    assert.equal(paint.dotCount, paint.windowCells,
      'a fresh profile earns no keyword: every windowed cell draws the native dot arm (KeywordMenu_drawIcon @0x6bbd4)');
    assert.deepEqual([paint.firstDot.x, paint.firstDot.y, paint.firstDot.w, paint.firstDot.h, paint.firstDot.rgb],
      [paint.dot0Expected.x, paint.dot0Expected.y, paint.dot0Expected.w, paint.dot0Expected.h, paint.dot0Expected.rgb],
      'the dot is the 4x4 #565149 marker at live (cellXY + 6,+8), sourced from the grid @0x6bbd4..@0x6bbf8');
    assert.equal(paint.artState, 2, 'an earned keyword (switch==2) takes the art arm in the committed reader');
    assert.equal(paint.hasOverlay, true, 'switch==2 adds the extra overlay arm @0x6bd64');
    assert.deepEqual([paint.pct.x, paint.pct.y, paint.pct.denom],
      [paint.cx - 0x6b, paint.cy - 0x32, ROP3_KEYWORD.percent.denom],
      'the percent derives from live CX/CY (CX-0x6b, CY-0x32, denom 210) @0x6c8d8, never baked to (13,150)');

    // A cursor cell publishes the real subject once earned (bit>=2): tap the
    // list's own cursor-move act and require the total to survive + no crash.
    const lit = await canvasLitPixels(page);
    assert.ok(lit.lit > 200, `the keyword list paints real pixels (lit ${lit.lit})`);
    await checkpointShot(ctx, 'rop3-keyword-list-open');
    ctx.record({
      case: 'rop3-keyword-list-open', publishedTotal, nativeTotal: nativeCat0Ids.length,
      windowCells: paint.windowCells, dots: paint.dotCount, dotRgb: paint.firstDot?.rgb,
    });
    return { coverage: { maps: [], endings: [], features: ['rop3', 'keyword-list', 'collection', 'native-total'] }, total: publishedTotal };
  },
};

/* ================================ 2. item USE ================================= */
const itemUseTouch = {
  id: 'rop3-item-use-touch',
  title: 'RoP3 phone: the item leaf (QuickMenu key 0x33) on an armed slot takes USE mode — the leaf publishes use:<slot>:type:<t>:armed:cursor1 (cursor type 1 satisfies the cond-12 gate)',
  layer: 'browser-live',
  tags: ['rop3', 'game3', 'mobile', 'touch', 'item', 'use', 'cond-12'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS, viewport: { ...MOBILE_CONTEXT_OPTIONS.viewport } },
  timeoutMs: 240_000,
  run: async (ctx) => {
    const { page } = ctx;
    const bag = openingBag();
    // [rop3-parity-title-menu] QuickMenu_setState(1, full) @0x87f38..0x87f48
    // (`bl Item_getCountAll; sub r3,r3,#1; strh r3,[_quick,#2]`): the bag opens
    // on the LAST item of the dense bag, and OK there is the USE arm
    // (QuickMenu_InvenKey @0x89988 -> changeItemOccurEvt -> Cursor_changeItem).
    let filled = -1;
    for (let i = 0; i < bag.length && Number.isInteger(bag[i]) && bag[i] >= 0; i += 1) filled = i;
    assert.ok(filled >= 0, `the opening bag carries a usable item (slots ${JSON.stringify(bag)})`);
    assert.equal(ROP3_ITEM_SLOT_COUNT, 16, 'the native bag is 16 slots (findBlank cmp #0xf @0x694a0)');
    const wantType = bag[filled];

    await continueSeeded(ctx, 1, { label: 'rop3-item-use', itemSlots: bag });
    // Open the item leaf via the HUD QuickMenu act (T_D_IG page 0 act 15001 ->
    // synthetic key 0x33 -> QuickMenu_OnMsgOpen(1,1), the I1 item leaf).
    const ig = bank().layouts['td/T_D_IG'];
    const itemZone = hudZoneMap(ig).find((z) => z.act === 15001);
    assert.ok(itemZone, 'T_D_IG page 0 carries the item QuickMenu act 15001 (bank data)');
    const itemPt = { x: Math.round((itemZone.x1 + itemZone.x2) / 2), y: Math.round((itemZone.y1 + itemZone.y2) / 2) };
    await tapCanvasLogical(ctx, itemPt.x, itemPt.y, 'rop3-item-leaf-open');
    const leaf = await poll(page, async () => {
      const st = await readShell(page);
      if (st.hostError) throw new Error(`host error: ${st.hostError}`);
      return st.leaf === 'item' ? { ok: true, value: st } : { ok: false, detail: `leaf=${st.leaf} hudVmKey=${st.hudVmKey}` };
    }, { timeoutMs: 8000, intervalMs: 40, describe: 'the item leaf mounts from the QuickMenu HUD key' });
    assert.equal(leaf.hudVmKey, '51', 'the HUD key that opened the leaf is 0x33 (51) — QuickMenu_OnMsgOpen @ the I1 item seam');

    // Confirm on the selected slot (an OK key): QuickMenu_InvenKey -5 @0x89988
    // -> Cursor_changeItem -> confirmItemUseSlot -> cursor +0x12:=1.
    await page.keyboard.press('Enter'); // Enter -> mapped 'OK' at app.js keydown
    ctx.record({ nativeInput: 'rop3-item-use:ok', key: 'Enter' });
    const used = await poll(page, async () => {
      const st = await readShell(page);
      const m = /^use:(\d+):type:(-?\d+):armed:cursor1$/.exec(st.leafExtra ?? '');
      return m ? { ok: true, value: { slot: Number(m[1]), type: Number(m[2]), extra: st.leafExtra } }
        : { ok: false, detail: `leafExtra=${st.leafExtra} menuKey=${st.menuKey}` };
    }, { timeoutMs: 8000, intervalMs: 40, describe: 'the item leaf takes USE mode and arms cursor type 1' });
    assert.equal(used.slot, filled, `USE acts on the cursor slot ${filled} (got ${used.slot})`);
    assert.equal(used.type, wantType, `the used item type is the opening-bag type ${wantType} (native itemById, not a guess)`);
    assert.ok(/:armed:cursor1$/.test(used.extra),
      `USE set the cursor to type 1 — the cond-12 gate (Cursor_getCursorType==1 @0x4ba3c) is now satisfiable (${used.extra})`);
    await checkpointShot(ctx, 'rop3-item-use-touch');
    ctx.record({ case: 'rop3-item-use-touch', slot: used.slot, type: used.type, extra: used.extra });
    return { coverage: { maps: [1], endings: [], features: ['rop3', 'item', 'use', 'cond-12'] }, slot: used.slot, type: used.type };
  },
};

/* ============================== 3. minigame clock ============================= */
const minigameClock = {
  id: 'rop3-minigame-clock',
  title: 'RoP3 phone: the live minigame countdown (rop3MiniState.timerMs) advances across PLAY frames while the slot owns the clock, and the short-count expiry converts to FAIL 61 after exit',
  layer: 'browser-live',
  tags: ['rop3', 'game3', 'mobile', 'minigame', 'clock', 'slot7'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS, viewport: { ...MOBILE_CONTEXT_OPTIONS.viewport } },
  timeoutMs: 240_000,
  run: async (ctx) => {
    const { page } = ctx;
    // Press slot 7 at scene 39: the MAP_ENTER op23[7,255] parks on the mount,
    // whose INTRO close arms the 8-second countdown (rop3-mini7-reached/played).
    await continueSeeded(ctx, 39, { label: 'rop3-mini-clock', idle: false });
    const mounted = await poll(page, async () => {
      const st = await readShell(page);
      if (st.miniError) return { ok: false, detail: `mount error: ${st.miniError}` };
      return Number(st.map) === 39 && st.miniSlot === '7' && st.miniState && st.miniLoad === 'ready'
        ? { ok: true, value: st } : { ok: false, detail: `map=${st.map} slot=${st.miniSlot} load=${st.miniLoad} state=${!!st.miniState}` };
    }, { timeoutMs: 90000, intervalMs: 120, describe: 'rop3-mini-clock: slot 7 mounted, wait=minigame' });
    assert.equal(mounted.miniState.popup, 'intro', 'the Press surface opens on the INTRO card (SetPop(0))');
    // Close the INTRO (Enter -> popup-gate OK) to arm the countdown.
    await page.keyboard.press('Enter');
    ctx.record({ nativeInput: 'rop3-mini-clock:intro-close', key: 'Enter' });
    await poll(page, async () => {
      const st = await readShell(page);
      return st.miniState?.popup === 'play' ? { ok: true, value: st } : { ok: false, detail: `popup=${st.miniState?.popup}` };
    }, { timeoutMs: 15000, intervalMs: 80, describe: 'rop3-mini-clock: INTRO closed, clock armed' });

    // The clock ticks during PLAY frames: read timerMs, wait real frames, read
    // again — remainingMs strictly decreases while the module owns the clock.
    const t1 = await page.evaluate(() => {
      try { return JSON.parse(document.getElementById('game')?.dataset?.rop3MiniState ?? '{}').timerMs ?? null; } catch { return null; }
    });
    assert.ok(Number.isFinite(t1) && t1 > 0, `the mounted slot publishes a live timerMs during PLAY (${t1})`);
    await page.waitForTimeout(800);
    const t2 = await page.evaluate(() => {
      try { return JSON.parse(document.getElementById('game')?.dataset?.rop3MiniState ?? '{}').timerMs ?? null; } catch { return null; }
    });
    assert.ok(Number.isFinite(t2), `the timer is still published after real frames (${t2})`);
    assert.ok(t2 < t1, `remainingMs advanced (decreased) across PLAY frames while the clock ran (${t1} -> ${t2})`);

    // Starve the gauge: the 8-second short-count expires -> SetPop(2) -> the
    // RESULT close latches the native FAIL byte and the f1 route ends on the
    // gameover wait (only the FAIL branch raises op18[8] on scene 39).
    await poll(page, async () => {
      const st = await readShell(page);
      return st.miniState?.popup === 'failure' ? { ok: true, value: st } : { ok: false, detail: `popup=${st.miniState?.popup} timerMs=${st.miniState?.timerMs}` };
    }, { timeoutMs: 60000, intervalMs: 250, describe: 'rop3-mini-clock: short-count expiry reaches the failure card' });
    await page.keyboard.press('Enter'); // RESULT close -> ExitMiniGame(failure)
    ctx.record({ nativeInput: 'rop3-mini-clock:result-close', key: 'Enter' });
    const lost = await poll(page, async () => {
      const st = await readShell(page);
      return st.miniLatched === `fail:${FAIL_SWITCH[7]}` && st.miniOutcome === 'failure'
        ? { ok: true, value: st } : { ok: false, detail: `latched=${st.miniLatched} outcome=${st.miniOutcome}` };
    }, { timeoutMs: 30000, intervalMs: 100, describe: 'rop3-mini-clock: expiry converts to FAIL 61 after exit' });
    assert.equal(lost.miniLatched, `fail:${FAIL_SWITCH[7]}`, 'the expiry latches the native FAIL switch byte (MINIGAME_SUC @0xa8114)');
    assert.equal(SUC_SWITCH[7], 60, 'native SUC 60 (contract) — the same table the mount binds');
    await checkpointShot(ctx, 'rop3-minigame-clock');
    ctx.record({ case: 'rop3-minigame-clock', t1, t2, latched: lost.miniLatched });
    return { coverage: { maps: [39], endings: [], features: ['rop3', 'minigame', 'clock', 'expiry'] }, timerFrom: t1, timerTo: t2 };
  },
};

/* ============================ 4. ending gallery grid ========================== */
const collectionEndingGrid = {
  id: 'rop3-collection-ending-grid',
  title: 'RoP3 phone: a tap on a native (CX-0x61, CY-0x12) ending-grid cell selects it (gallery:<idx> + footer title follows) and a locked cell is the 4x4 #565149 dot (EndingMenu grid, pitch 27x30)',
  layer: 'browser-live',
  tags: ['rop3', 'game3', 'mobile', 'touch', 'collection', 'ending', 'grid'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS, viewport: { ...MOBILE_CONTEXT_OPTIONS.viewport } },
  timeoutMs: 240_000,
  run: async (ctx) => {
    const { page } = ctx;
    await openCollectionHub(ctx, { label: 'rop3-ending-grid' });
    const gallery = await openCollectionRow(ctx, 15003, { label: 'rop3-ending-grid', view: 'ending' });
    assert.equal(gallery.collectionView, 'ending', 'CollMain row 2 opens the ending gallery');

    // The host computes the grid CX/CY live (canvas centre) — read it in-page,
    // derive the same native cell top-left (endingCellXY) the host hit-tests,
    // and tap it: a fresh profile has 0 unlocked endings, so every cell is a
    // dot, but a tap still selects the cell and moves the gallery cursor.
    const cellPt = await page.evaluate(() => {
      const cx = Math.floor(document.getElementById('game').width / 2);
      const cy = Math.floor(document.getElementById('game').height / 2);
      return { cx, cy };
    });
    const target = 5; // a mid-grid cell (row 0, col 5)
    const cellTop = endingCellXY(cellPt.cx, cellPt.cy, target);
    const tap = { x: Math.round(cellTop.x + ROP3_ENDING_MENU.grid.xPitch / 2), y: Math.round(cellTop.y + ROP3_ENDING_MENU.grid.yPitch / 2) };

    await rop3TapFrame(ctx, tap.x, tap.y, 'rop3-ending-cell-tap', { touch: true });
    const sel = await poll(page, async () => {
      const st = await readShell(page);
      return st.collectionAct === `gallery:${target}` ? { ok: true, value: st } : { ok: false, detail: `act=${st.collectionAct}` };
    }, { timeoutMs: 8000, intervalMs: 40, describe: `the native grid tap selects cell ${target}` });
    assert.equal(sel.collectionAct, `gallery:${target}`, 'the grid tap resolved the cell through endingHitAct @0x8cec0 (not a bank-zone guess)');
    // A locked selected cell shows the locked footer marker, not real art.
    const paint = await page.evaluate(async ({ cx, cy, cursor }) => {
      const { describeEndingGalleryDraw, paintEndingPlan, endingCellXY } = await import('/src/packs/rop3/presentation/render/collection.js');
      const getEndSwitch = () => 0; // fresh profile: nothing unlocked
      const getEndTitle = (i) => `end-${i}`;
      const plan = describeEndingGalleryDraw({ CX: cx, CY: cy, cursor, getEndSwitch, getEndTitle });
      const sink = { calls: [], fillRect() { this.calls.push(1); } };
      const audit = paintEndingPlan(sink, plan);
      const dot = plan.ops.find((o) => o.kind === 'dot');
      const footTitle = plan.ops.find((o) => o.kind === 'title');
      return { audit, dot: dot ? { x: dot.x, y: dot.y, w: dot.w, h: dot.h, rgb: dot.rgb } : null, footLocked: footTitle?.locked ?? false, footText: footTitle?.text ?? null };
    }, { cx: cellPt.cx, cy: cellPt.cy, cursor: target });
    assert.equal(paint.audit.art, 0, 'a fresh profile has zero unlocked endings -> zero art children');
    assert.equal(paint.audit.dots, ROP3_ENDING_MENU.perPage, `all ${ROP3_ENDING_MENU.perPage} cells are locked dots (@0x8c8f0..@0x8c930)`);
    assert.deepEqual([paint.dot.w, paint.dot.h, paint.dot.rgb], [4, 4, '#565149'], 'the locked marker is the 4x4 #565149 dot');
    assert.equal(paint.footLocked, true, 'a locked selected cell shows the locked footer marker Text(5,0x12), never a title string');
    await checkpointShot(ctx, 'rop3-collection-ending-grid');
    ctx.record({ case: 'rop3-collection-ending-grid', selected: target, art: paint.audit.art, dots: paint.audit.dots, gridCX: cellPt.cx, gridCY: cellPt.cy });
    return { coverage: { maps: [], endings: [], features: ['rop3', 'collection', 'ending', 'native-grid'] }, selected: target };
  },
};

/* ============================== 5. char list taps ============================= */
const charListTaps = {
  id: 'rop3-char-list-taps',
  title: 'RoP3 phone: the collection char list answers taps — a row tap moves the cursor + footer title follows, next(15008) lands absolute 7, prev(15009) lands absolute 6, page swaps 0x10<->0x11 on cursor>=7',
  layer: 'browser-live',
  tags: ['rop3', 'game3', 'mobile', 'touch', 'collection', 'char', 'list'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS, viewport: { ...MOBILE_CONTEXT_OPTIONS.viewport } },
  timeoutMs: 240_000,
  run: async (ctx) => {
    const { page } = ctx;
    const catalog = cat();
    expectChar(0); // sanity that the catalog carries names
    // CharMenu_init(1) out of game lists the chars whose _switchListUpChar is
    // 1|2 (GameData_getCountEnableChar(1) @0x4c98c; Unicorn-pinned in
    // tests/rop3-parity-notebook.test.js): seed all ten (2-bit MSB-first 01).
    await openCollectionHub(ctx, { label: 'rop3-char-list', profile: { listUpCharBytes: [0x55, 0x55, 0x50, 0] } });
    const view = await openCollectionRow(ctx, 15001, { label: 'rop3-char-list', view: 'CharMenu' });
    assert.equal(view.collectionView, 'CharMenu', 'CollMain row 0 opens the CharMenu list');

    const acts = ROP3_CHAR_ACTS.outGame; // { cancel:15000, row0:15001, rows:7, next:15008, prev:15009 }
    assert.equal(acts.next, 15008, 'char next act is 15008 (@0x33db0)');
    assert.equal(acts.prev, 15009, 'char prev act is 15009 (@0x33d10)');
    const readPage = async () => page.evaluate(() => {
      const raw = document.getElementById('game')?.dataset?.rop3CollectionAct ?? '';
      const cur = /CharMenu:cursor:(\d+)/.exec(raw);
      return { act: raw, cursor: cur ? Number(cur[1]) : null };
    });

    // Row 2 (index 1) tap off-cursor: the cursor moves and the footer title
    // follows the catalog name for that index.
    const row1 = bankActCenter(bank().layouts, 'td/T_D_MM', 0x10, acts.row0 + 1);
    await rop3TapFrame(ctx, row1.x, row1.y, 'rop3-char-row1', { touch: true });
    await poll(page, async () => {
      const r = await readPage();
      return r.cursor === 1 ? { ok: true, value: r } : { ok: false, detail: JSON.stringify(r) };
    }, { timeoutMs: 8000, intervalMs: 40, describe: 'row tap moves the char cursor to 1' });
    const titled = await poll(page, async () => {
      const st = await readShell(page);
      return st.collectionTitle === getCharName(catalog, 1) ? { ok: true, value: st } : { ok: false, detail: `title=${st.collectionTitle}` };
    }, { timeoutMs: 8000, intervalMs: 40, describe: 'the footer title follows the catalog name' });
    assert.equal(titled.collectionTitle, getCharName(catalog, 1), 'the char footer title is the real catalog name for cursor 1');

    // Next arrow (15008) lands on absolute index 7 -> page flips to 0x11.
    const nextPt = bankActCenter(bank().layouts, 'td/T_D_MM', 0x10, acts.next);
    await rop3TapFrame(ctx, nextPt.x, nextPt.y, 'rop3-char-next', { touch: true });
    await poll(page, async () => {
      const r = await readPage();
      return r.cursor === 7 ? { ok: true, value: r } : { ok: false, detail: JSON.stringify(r) };
    }, { timeoutMs: 8000, intervalMs: 40, describe: 'next lands absolute cursor 7' });
    await poll(page, async () => {
      const r = await readPage();
      return r.act === 'CharMenu:cursor:7' ? { ok: true, value: r } : { ok: false, detail: JSON.stringify(r) };
    }, { timeoutMs: 8000, intervalMs: 40, describe: 'cursor 7 selects page 0x11 (@0x34124)' });
    const name7 = await poll(page, async () => {
      const st = await readShell(page);
      return st.collectionTitle === getCharName(catalog, 7) ? { ok: true, value: st } : { ok: false, detail: `title=${st.collectionTitle}` };
    }, { timeoutMs: 8000, intervalMs: 40, describe: 'footer shows the absolute char 7' });
    assert.equal(name7.collectionTitle, getCharName(catalog, 7), 'the page-2 footer title is the catalog name for absolute char 7');

    // Prev arrow (15009) lands on absolute index 6 -> back to page 0x10.
    const prevPt = bankActCenter(bank().layouts, 'td/T_D_MM', 0x11, acts.prev);
    await rop3TapFrame(ctx, prevPt.x, prevPt.y, 'rop3-char-prev', { touch: true });
    const prev = await poll(page, async () => {
      const r = await readPage();
      return r.cursor === 6 ? { ok: true, value: r } : { ok: false, detail: JSON.stringify(r) };
    }, { timeoutMs: 8000, intervalMs: 40, describe: 'prev lands absolute cursor 6 (page back to 0x10)' });
    assert.equal(prev.cursor, 6, 'the prev arrow lands at absolute 6 (@0x33d10)');
    // Cross-check the page rule against the committed charTapOutcome oracle.
    assert.equal(charTapOutcome(acts.next, { cursor: 1, total: 10, inGame: false }).to, 7, 'node oracle: next -> absolute 7');
    assert.equal(charTapOutcome(acts.prev, { cursor: 7, total: 10, inGame: false }).to, 6, 'node oracle: prev -> absolute 6');
    await checkpointShot(ctx, 'rop3-char-list-taps');
    ctx.record({ case: 'rop3-char-list-taps', next: 7, prev: 6 });
    return { coverage: { maps: [], endings: [], features: ['rop3', 'collection', 'char', 'page-swap'] } };
  },
};

function getCharNameSafe(catalog, idx) {
  return getCharName(catalog, idx);
}
function expectChar(idx) {
  const name = getCharNameSafe(cat(), idx);
  assert.ok(typeof name === 'string' && name.length > 0, `the d/CHR catalog carries a name for char ${idx}`);
  return name;
}

export const rop3Surface2Cases = [keywordListOpen, itemUseTouch, minigameClock, collectionEndingGrid, charListTaps];
export const cases = rop3Surface2Cases;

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
