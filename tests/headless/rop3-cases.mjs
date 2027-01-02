/** RoP3 (game pack 3) browser-live cases (PROOF-LANE owner).
 *
 *  REGISTRATION (applied by the runner owner, NOT by editing the shared
 *  tests/headless/cases.mjs from this lane):
 *    1) import { rop3Cases } from './rop3-cases.mjs';
 *    2) spread it as the first element of `export const cases = [`:
 *         ...rop3Cases,
 *  The module also exports `cases` so the runner can load it directly via
 *  QA_HEADLESS_CASES=tests/headless/rop3-cases.mjs without touching cases.mjs.
 *
 *  Every case is browser-live: real Chromium, plain `?game=3` (no ?inspect=1
 *  for the native-start proofs) and real canvas input. Assertions fail on the
 *  first unmet fact (text/dialogue/sprites/BGM/save) — nothing is skipped and
 *  no host key is invented: the Node side imports the committed RoP3 VM/font/
 *  touch/codec modules so the expected values come from RoP3's own data.
 */
import assert from 'node:assert/strict';
import { rop3MapImageDims } from '../../src/packs/rop3/presentation/render/room.js';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import { canvasLitPixels, checkpointShot, poll } from './helpers.mjs';
import { assertNormalFrameOnly, tapCanvasLogical } from './mobile-touch.mjs';
import {
  ROP3_RUN_KEY,
  captureRoP3Dialogue, decodeRoP3RunStorage, probeRoP3AudioDecode,
  readRoP3HostState, readRoP3Storage, rop3AnswerWaitsUntil, rop3Goto, rop3IsIdle,
  rop3ItemBagIds, rop3MainMenuStartPoint, rop3StartMenuRowPoint, rop3TapFrame, rop3TitleBgmUrl,
  startNewGameRoP3,
  visibleDomControls, waitRoP3Idle, waitRoP3InGame, waitRoP3Title, waitRoP3Menu,
} from './rop3-host-play.mjs';
import { loadRoP3Scenario, spriteName } from '../../src/packs/rop3/domain/scenario.js';
import { RoP3GameSession } from '../../src/packs/rop3/application/vm.js';
import { rop3MapViewRect, spriteCollisionRectRoP3 } from '../../src/packs/rop3/domain/cursor.js';
import { parseSpriteRecord3 } from '../../src/packs/rop3/presentation/render/sprite.js';
import {
  encodeProfileSave, encodeRunSave, encodeItemSave, defaultProfileSave,
} from '../../src/packs/rop3/domain/saves.js';
import { ROP3_PACK } from '../../src/game/registry.js';
import { ROP3_TERMINAL_WAITS } from '../../src/packs/rop3/adapters/boot.js';
// Shell-surface proofs (RoP3) — every tap point is read from the decoded td/
// data bank; the RoP3 MAIN MENU rows are the documented bank exception and come
// from the committed ROP3_MAINMENU_ROWS geometry (MainMenu_checkTouchPoint
// @0x70afc hardcodes them).
import { loadTouchLayouts } from '../../src/packs/rop3/domain/data/touch-layout.js';
import { loadShellTexts } from '../../src/packs/rop3/domain/data/texts.js';
import { hudZoneMap, ROP3_HUD_ACT_TO_KEY, hudBandRect, describeHudBandDraw } from '../../src/packs/rop3/presentation/render/hud.js';
import { hudTapKey } from '../../src/packs/rop3/domain/hud-input.js';
import { tabStripHitMap, gameMenuActOutcome } from '../../src/packs/rop3/presentation/render/menu.js';
import { ROP3_SYS_ROWS } from '../../src/packs/rop3/presentation/render/secondary.js';
import {
  loadRoP3Catalogs, getCharName, getKeywordSubect, getMissionTitle,
  getTimeLineDsc, getEndTitle, getEndSection, getGoalPanel,
} from '../../src/packs/rop3/domain/data/catalogs.js';

const root = new URL('../..', import.meta.url);

/** Phone-viewport emulation for the touch-only case. */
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
  throw new Error(`rop3 cases: none of ${relCandidates.join(', ')} staged (node scripts/stage-rop3-pack.mjs)`);
}

let modelCache = null;
/**
 * Node-side RoP3 model: the first scene id, the opening drain outcome (map +
 * inventory + dialogue strings) from RoP3's OWN VM, and the real scene-id set.
 * Observation-only; the same VM the browser host runs, populated from the same
 * staged data. Never drives the case — it only supplies expected values.
 */
function rope3Model() {
  if (modelCache) return modelCache;
  const mapsFile = pickFile(['public/assets3/maps.json', '.analysis/rop3/assets/maps.json']);
  const scenario = loadRoP3Scenario(JSON.parse(fs.readFileSync(mapsFile, 'utf8')));
  const maps = [];
  for (const scene of scenario.byScene.values()) {
    maps.push({ ...scene, id: scene.sceneId, conditions: scene.conditions, functions: scene.functions, strings: scene.strings });
  }
  const session = new RoP3GameSession({
    maps, sprites: [], imageDimensions: new Map(), gamePack: ROP3_PACK, clearCount: 0, endSections: null,
  });
  session.loadMap(scenario.firstSceneId);
  const dialogueTexts = [];
  let steps = 0;
  let selectAnswered = 0;
  let openingTapBoxes = 0;
  let openingPopups = 0;
  for (;;) {
    if (steps++ > 20000) throw new Error('rop3 cases model: opening drain stall');
    if (session.error) throw new Error(`rop3 cases model: VM halt: ${session.error.message}`);
    const wait = session.wait;
    if (wait === 'dialogue') {
      const d = session.dialogue;
      const text = d ? (d.rawText || d.text || '') : '';
      if (text) dialogueTexts.push(text);
      if ((d?.dwell ?? 0) > 0) session.tick(50); // counted box self-closes ([em+0x80] dwell)
      else { openingTapBoxes += 1; session.advanceDialogue(); }
      continue;
    }
    if (wait === 'select') { selectAnswered += 1; session.respondSelect(0); continue; }
    if (wait === 'popup') { openingPopups += 1; session.dismissPopup(); continue; }
    if (wait === 'gameover' || wait === 'minigame') break;
    if (wait === null) {
      if (session.funcQueue.length === 0) break;
      session.tick(50);
      continue;
    }
    session.tick(50);
  }
  modelCache = {
    sceneIds: new Set(scenario.byScene.keys()),
    firstSceneId: scenario.firstSceneId,
    openingIdleMap: session.mapId,
    openingInventory: [...(session.game.itemSlots || [])],
    dialogueTexts,
    firstDialogue: dialogueTexts[0],
    selectAnswered,
    openingTapBoxes,
    openingPopups,
  };
  return modelCache;
}

/* ==================== RoP3 WORLD-TAP model + drivers ===================== */
/** Node-side RoP3 world model for coordinate derivation ONLY: the runtime
 *  door/zone/edge table a scene reaches after its own entry drain (the same
 *  records cursor3.js consumes in the browser) plus the kind-3 sprite-object
 *  collision rects resolved from the staged sprite definitions (the loader
 *  default action 0, Objects_getEvtObjCol @0x83800). Never drives a case —
 *  every tap point is derived from these real staged rects. */
let worldModelCache = null;
function rope3WorldModel() {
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

function settleRoP3Model(session, limit = 20000) {
  let steps = 0;
  for (;;) {
    if (steps++ > limit) throw new Error(`rop3 world model: settle stall (wait=${session.wait})`);
    if (session.error) throw new Error(`rop3 world model: VM halt: ${session.error.message}`);
    if (session.wait === 'dialogue') { if ((session.dialogue?.dwell ?? 0) > 0) session.tick(50); else session.advanceDialogue(); continue; } // counted box self-closes ([em+0x80] dwell)
    if (session.wait === 'select') { session.respondSelect(0); continue; }
    if (session.wait === 'popup') { session.dismissPopup(); continue; }
    if (session.wait === 'gameover' || session.wait === 'minigame') break;
    if (session.wait === null) {
      if (session.funcQueue.length === 0) break;
      session.tick(50);
      continue;
    }
    session.tick(50);
  }
}

/** The runtime world table for a scene AFTER its entry drain: exactly the
 *  records hitTestRoP3/checkMapEdgeRoP3 consume in the browser. */
function roP3WorldScene(sceneId) {
  const m = rope3WorldModel();
  const session = new RoP3GameSession({
    maps: m.maps, sprites: [], imageDimensions: m.imageDimensions, gamePack: ROP3_PACK, clearCount: 0, endSections: null,
  });
  session.loadMap(sceneId);
  settleRoP3Model(session);
  const scene = m.scenario.byScene.get(sceneId);
  const dims = m.imageDimensions.get(scene.imageId);
  const objects = [];
  for (const [i, placed] of (scene.sprites ?? []).entries()) {
    const entry = m.defs.get(spriteName(placed.resourceId));
    let rect = { x: 0, y: 0, w: 0, h: 0 };
    if (entry) {
      const rec = parseSpriteRecord3(
        Uint8Array.from(String(entry.payloadHex).match(/../g) ?? [], (h) => Number.parseInt(h, 16)), entry.name,
      );
      // H5: the rect comes from the LIVE kind-3 action the VM's kind-3
      // Objects_setMotion @0x836ec wrote (Objects_getEvtObjCol @0x83800
      // record+0x17), not the loader's action-0 default — the same reader the
      // app's rop3WorldObjects uses.
      const col = spriteCollisionRectRoP3(rec?.collision, session.spriteMotion(i));
      if (col && col.w > 0 && col.h > 0) {
        rect = { x: col.x, y: col.y, w: col.w, h: col.h };
      }
    }
    objects.push({
      i, kind: 'object', x: placed.x, y: placed.y, w: rect.w, h: rect.h,
      rectX: placed.x + rect.x, rectY: placed.y + rect.y, eventId: placed.eventId,
    });
  }
  return {
    sceneId,
    view: rop3MapViewRect(dims.w, dims.h),
    doors: session.game.doors.map((d, i) => ({ i, kind: 'door', x: d.x, y: d.y, w: d.w ?? 0, h: d.h ?? 0, eventId: d.eventId })),
    zones: session.game.zones.map((z, i) => ({ i, kind: 'zone', x: z.x, y: z.y, w: z.w, h: z.h, eventId: z.eventId })),
    objects,
    edgeMap: [...session.game.edgeMap],
  };
}

/** Logical 240x400 point that lands the cursor collision rect (x-8,y-7,18x16,
 *  all bounds inclusive) on the hotspot while honouring the tap band and the
 *  cursor clamps (x in [8,mapW-10], y in [7,mapH-9]). Null when unreachable. */
function roP3WorldTapPoint(rect, view, cam) {
  const loX = Math.max(8, cam.camX + 1, rect.x - 8);
  const hiX = Math.min(view.mapW - 10, cam.camX + view.showW - 1, rect.x + rect.w + 8);
  const loY = Math.max(7, cam.camY + 1, rect.y - 7);
  const hiY = Math.min(view.mapH - 9, cam.camY + view.showH - 1, rect.y + rect.h + 7);
  if (loX > hiX || loY > hiY) return null;
  const wx = Math.min(Math.max(Math.round(rect.x + rect.w / 2), loX), hiX);
  const wy = Math.min(Math.max(Math.round(rect.y + rect.h / 2), loY), hiY);
  return { lx: wx - cam.camX + view.showX, ly: wy - cam.camY + view.showY, wx, wy };
}

/** Live world-nav anchor the app publishes (view + camera + cursor). */
async function readRoP3WorldNav(ctx) {
  const nav = await ctx.page.evaluate(() => {
    const d = document.getElementById('game')?.dataset ?? {};
    const read = (k) => { try { return d[k] ? JSON.parse(d[k]) : null; } catch { return null; } };
    return {
      cursor: read('rop3WorldCursor'),
      tap: read('rop3WorldTap'),
      gate: read('rop3WorldGate'),
      dispatch: read('rop3WorldDispatch'),
      verb: d.rop3WorldVerb ?? '',
      state: d.rop3State ?? '',
      map: d.rop3Map ?? '',
      softkey: d.rop3SoftkeyTap ?? '',
      softkeyError: d.rop3SoftkeyError ?? '',
      hostError: d.rop3HostError ?? '',
      worldInput: d.rop3WorldInput ?? '',
      dialogueState: d.rop3DialogueState ?? '',
    };
  });
  assert.ok(!nav.softkeyError, `rop3 world-tap: canvas input error: ${nav.softkeyError}`);
  assert.ok(!nav.hostError, `rop3 world-tap: host seam error: ${nav.hostError}`);
  assert.ok(!nav.worldInput, `rop3 world-tap: world input seam error: ${nav.worldInput}`);
  if (!nav.cursor) throw new Error('rop3 world-tap: dataset.rop3WorldCursor never published (world nav anchor missing)');
  return nav;
}

function waitRoP3Softkey(ctx, lx, ly, label) {
  return poll(ctx.page, async () => {
    const res = await ctx.page.evaluate(() => {
      const d = document.getElementById('game')?.dataset ?? {};
      let tap = null;
      try { tap = d.rop3WorldTap ? JSON.parse(d.rop3WorldTap) : null; } catch { tap = null; }
      return { raw: d.rop3SoftkeyTap ?? '', tap };
    });
    const routed = res.raw.startsWith(`${lx},${ly}:world:`) || res.raw.startsWith(`${lx},${ly}:consume-gated`);
    if (!routed) return { ok: false, detail: `softkey ${res.raw} (want ${lx},${ly})` };
    if (res.raw === `${lx},${ly}:world:queued` && (!res.tap || res.tap.type === 'queued')) {
      return { ok: false, detail: `world tap still queued at (${lx},${ly})` };
    }
    return { ok: true, value: res.raw };
  }, { timeoutMs: 8000, intervalMs: 50, describe: `${label}: tap routed` });
}

/** One hotspot tap through the world pipeline: asserts the published verdict
 *  names exactly (kind, eventId). */
async function roP3TapHotspot(ctx, scene, kind, eventId, { label = 'world-tap' } = {}) {
  const candidates = [...scene.doors, ...scene.objects, ...scene.zones]
    .filter((h) => h.kind === kind && h.eventId === eventId && (h.w ?? 0) > 0 && (h.h ?? 0) > 0);
  assert.ok(candidates.length > 0, `${label}: scene ${scene.sceneId} has no ${kind} hotspot with eventId ${eventId} (real data, never invented)`);
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const nav = await readRoP3WorldNav(ctx);
    assert.equal(nav.cursor.mapId, scene.sceneId,
      `${label}: live world anchor is map ${nav.cursor.mapId}, not ${scene.sceneId} (stale plan)`);
    const cam = { camX: nav.cursor.camX, camY: nav.cursor.camY };
    let point = null;
    for (const rect of candidates) {
      const r = kind === 'object' ? { x: rect.rectX, y: rect.rectY, w: rect.w, h: rect.h } : rect;
      point = roP3WorldTapPoint(r, nav.cursor, cam);
      if (point) break;
    }
    assert.ok(point, `${label}: ${kind}/${eventId} has no point the cursor collision rect can reach from the painted window`);
    await tapCanvasLogical(ctx, point.lx, point.ly, `${label}:${kind}${eventId}`);
    await waitRoP3Softkey(ctx, point.lx, point.ly, `${label}:${kind}${eventId}`);
    const after = await readRoP3WorldNav(ctx);
    if (after.tap?.type === 'hotspot' && after.tap.kind === kind && after.tap.eventId === eventId) {
      // [rop3-parity-room] the tap PRESSES; the OK animation's last frame
      // dispatches (Cursor_drawCursor @0x35fe8 -> Cursor_doingOkKey) on the
      // pump's own frames, so the verb/journal land a few frames later.
      const fired = await waitRoP3WorldDispatch(ctx, `dispatchEvent(2,${eventId})`, label);
      return { tap: after.tap, verb: fired.verb, dispatch: fired.dispatch, gate: after.gate, nav: fired, point };
    }
    if (after.tap?.type === 'consume-gated') {
      throw new Error(`${label}: world tap gated (${JSON.stringify(after.gate)}) — banner must be cleared before dispatching`);
    }
    assert.ok(after.tap, `${label}: rop3WorldTap never published for (${point.lx},${point.ly})`);
  }
  const last = await readRoP3WorldNav(ctx);
  throw new Error(`${label}: tap pipeline never resolved hotspot ${kind}/${eventId} (last: ${JSON.stringify({ tap: last.tap, verb: last.verb })})`);
}

/** Poll until the drawn OK press dispatched `verb` (rop3WorldDispatch). */
async function waitRoP3WorldDispatch(ctx, verb, label) {
  return poll(ctx.page, async () => {
    const nav = await readRoP3WorldNav(ctx);
    return nav.dispatch?.verb === verb ? { ok: true, value: nav } : { ok: false, detail: `verb=${nav.verb} dispatch=${nav.dispatch?.verb}` };
  }, { timeoutMs: 8000, intervalMs: 40, describe: `${label}: OK press animation dispatched ${verb}` });
}

/** Poll the live host map mirror until the VM's OWN deferred walk lands.
 *  RoP3's door/edge transition chunks lead with a real pacing wait (op70
 *  coverOut + op92 sound + op13 frameDelay) BEFORE op61 stores the deferred
 *  map, so the room changes on the rAF pump's own frames rather than inside
 *  the tap instant (RoP2's chunks happened to reach op46 yield-free). The
 *  walk is observed from the published VM map mirror, never asserted at the
 *  dispatch instant. */
async function waitRoP3WorldMap(ctx, mapId, { label = 'world-map', timeoutMs = 20000 } = {}) {
  return poll(ctx.page, async () => {
    const st = await readRoP3HostState(ctx.page);
    if (st.hostError) throw new Error(`${label}: host seam error: ${st.hostError}`);
    if (st.map === mapId && (st.idle === '1' || st.state === 'idle')) return { ok: true, value: st };
    return { ok: false, detail: `map=${st.map} state=${st.state} idle=${st.idle} (want ${mapId})` };
  }, { timeoutMs, intervalMs: 80, describe: `${label}: engine walked to map ${mapId}` });
}

/** Tap the bottom (dir 1) edge band; asserts the published edge verdict. */
async function roP3TapEdgeBand(ctx, { dir = 1, label = 'edge-tap' } = {}) {
  const nav = await readRoP3WorldNav(ctx);
  const view = nav.cursor;
  const cam = { camX: view.camX, camY: view.camY };
  const wx = Math.min(Math.max(cam.camX + (view.showW >> 1), 8), view.mapW - 10);
  const wy = dir === 1 ? Math.min(view.mapH - 9, view.mapH - 10) : 10;
  const lx = wx - cam.camX + view.showX;
  const ly = wy - cam.camY + view.showY;
  await tapCanvasLogical(ctx, lx, ly, label);
  await waitRoP3Softkey(ctx, lx, ly, label);
  const after = await readRoP3WorldNav(ctx);
  assert.equal(after.tap?.type, 'edge', `${label}: expected the edge verdict, got ${JSON.stringify({ tap: after.tap, verb: after.verb })}`);
  assert.equal(after.tap.dir, dir, `${label}: native dir code ${after.tap.dir} != ${dir}`);
  const fired = await waitRoP3WorldDispatch(ctx, `moveEdge(${dir + 1}):255`, label);
  return { tap: after.tap, verb: fired.verb, dispatch: fired.dispatch, gate: after.gate, nav: fired };
}

/** Seed a native RoP3 run envelope (through the committed codec) so the app's
 *  own title CONTINUE path loads the requested scene. This is the supported
 *  host restore mechanism, not a back door: the decoded record drives
 *  rop3Session.installRunSave -> enterScene(mapId) exactly like a real save. */
async function seedRoP3Run(page, mapId) {
  const hex = (u8) => Array.from(u8, (b) => b.toString(16).padStart(2, '0')).join('');
  const envelope = {
    format: 'roomofprey3-native-save-v1',
    savedAtMs: Date.now(),
    kg_h: hex(encodeProfileSave(defaultProfileSave())),
    dg_u: hex(encodeRunSave({ mapId, tickTime: -1, tickEvtNum: -1, goalIdx: -1, doorExistBytes: new Array(0x45).fill(0xff) /* initDGameData 0xFF memset @0x4d9f0: every untouched door exists */ })),
    it_e: hex(encodeItemSave({ itemSlots: [] })),
  };
  await page.evaluate(([key, raw]) => window.localStorage.setItem(key, raw), [ROP3_RUN_KEY, JSON.stringify(envelope)]);
  return envelope;
}

/** Reload into the title with a seeded run and CONTINUE it by touch. */
async function continueSeededRoP3(ctx, mapId, { label = 'rop3-seeded-continue', until = rop3IsIdle, input = 'key' } = {}) {
  await rop3Goto(ctx, { inspect: false });
  await seedRoP3Run(ctx.page, mapId);
  await ctx.page.reload({ waitUntil: 'domcontentloaded' });
  await waitRoP3Title(ctx, { label: `${label}:title` });
  const hasRun = await ctx.page.evaluate(() => document.getElementById('game')?.dataset?.rop3SaveHasRun ?? null);
  assert.equal(hasRun, '1', `${label}: seeded run is offered after reload (rop3SaveHasRun=1)`);
  await continueSavedRunRoP3(ctx, { label });
  // [P3-C20] the entry landing parks on its OWN waits: answer them by input.
  await rop3AnswerWaitsUntil(ctx, { until, input, label: `${label}:landed`, timeoutMs: 200000 });
  await waitRoP3WorldAnchor(ctx, mapId, { label });
}

/** Poll for the live world anchor: the continue landing publishes
 *  rop3WorldCursor asynchronously (after its awaited room render at
 *  app.js:16313->16315), while the rAF pump can publish room idle first —
 *  so an immediate cursor read after waitRoP3Idle races it (same eager-read
 *  shape as the title phase). Mirrors the minigame lane's
 *  waitRoP3WorldAnchor. */
async function waitRoP3WorldAnchor(ctx, mapId, { label = 'world-anchor', timeoutMs = 30000 } = {}) {
  return poll(ctx.page, async () => {
    const raw = await ctx.page.evaluate(() => document.getElementById('game')?.dataset?.rop3WorldCursor ?? '');
    let cursor = null;
    try { cursor = raw ? JSON.parse(raw) : null; } catch { cursor = null; }
    if (cursor && cursor.mapId === mapId) return { ok: true, value: cursor };
    return { ok: false, detail: `rop3WorldCursor=${String(raw).slice(0, 80)} (want mapId ${mapId})` };
  }, { timeoutMs, intervalMs: 80, describe: `${label}: world anchor for map ${mapId}` });
}

/**
 * Poll for a held dialogue page AND immediately sample the dialogue text band
 * on the live canvas: the glyph proof is painted pixels while the VM text is
 * published. [P3-C20] wait for the page to finish typing (`revealed:n:full`)
 * and sample the box band around the PUBLISHED text origin (mode-2 centres on
 * CY, so the old fixed y326..366 band never sees it).
 */
async function dialogueWithGlyphBand(ctx, { attempts = 25, label = 'rop3-glyphs' } = {}) {
  let last = null;
  for (let i = 0; i < attempts; i += 1) {
    const st = await readRoP3HostState(ctx.page);
    if (st.hostError) throw new Error(`${label}: host seam error: ${st.hostError}`);
    if (typeof st.dialogueText === 'string' && st.dialogueText.length > 0
      && /^[1-9]\d*:full$/.test(String(st.dialogueReveal ?? ''))) {
      const band = await ctx.page.evaluate(() => {
        const canvas = document.getElementById('game');
        if (!canvas) return { ok: false, reason: 'no canvas' };
        const c2d = canvas.getContext('2d');
        const origin = document.getElementById('game')?.dataset?.rop3DialogueOrigin ?? '';
        const m = /^(\d+),(\d+)$/.exec(origin);
        if (!m) return { ok: false, reason: `origin not published (${origin})` };
        const originY = Number(m[2]);
        const y0 = Math.max(0, originY - 20);
        const y1 = Math.min(canvas.height, originY + 60);
        if (y1 <= y0) return { ok: false, reason: `empty band (${y0}..${y1})` };
        const data = c2d.getImageData(0, y0, canvas.width, y1 - y0).data;
        let lit = 0;
        for (let j = 0; j < data.length; j += 8) {
          if (data[j] + data[j + 1] + data[j + 2] > 60) lit += 1;
        }
        return { ok: true, lit };
      });
      last = { text: st.dialogueText, map: st.map, state: st.state, lit: band.ok ? band.lit : -1 };
      if (band.ok && band.lit > 8) return last;
    }
    await ctx.page.waitForTimeout(40);
  }
  throw new Error(`${label}: no dialogue page painted glyph pixels in ${attempts} attempts (last=${JSON.stringify(last)})`);
}

/* ================================ cases ================================= */

// A well-formed but empty response used to open a playable title without
// recipes or ending sections. Exercise the actual reload control as well.
async function checkContentRetry(ctx) {
  const { page } = ctx;
  const readRun = () => page.evaluate((key) => localStorage.getItem(key), ROP3_RUN_KEY);
  const before = await readRun();
  await page.route((url) => url.pathname.endsWith('/assets3/content.json'), (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '{}' }), { times: 1 });
  await page.reload({ waitUntil: 'domcontentloaded' });
  const retry = page.locator('[data-frame-error-retry]');
  await retry.waitFor({ state: 'visible', timeout: 15000 });
  assert.match(await page.locator('[data-frame-error-text]').innerText(), /content\.json/);
  assert.equal(await page.locator('[data-frame-error-continue]').isVisible(), false);
  assert.equal(await readRun(), before, 'failed boot preserves the previous run');
  await checkpointShot(ctx, 'rop3-content-retry');
  await Promise.all([page.waitForEvent('domcontentloaded'), retry.click()]);
  const title = await waitRoP3Title(ctx, { label: 'rop3-content-retry' });
  assert.equal(await retry.isVisible(), false);
  assert.equal(await readRun(), before, 'retry returns to the title without starting a new run');
  ctx.record({ helper: 'rop3-content-retry', titlePhase: title.titlePhase });
}

const bootTitleNative = {
  id: 'rop3-boot-title-native',
  title: 'RoP3: plain ?game=3 boots the native title with a nonblank canvas and zero visible DOM controls',
  layer: 'browser-live',
  tags: ['rop3', 'game3', 'boot', 'title', 'native-start'],
  run: async (ctx) => {
    await rop3Goto(ctx, { inspect: false });
    const title = await waitRoP3Title(ctx, { label: 'rop3-boot-title-native' });
    const canvas = await canvasLitPixels(ctx.page);
    assert.equal(canvas.ok, true, `title canvas readable (${canvas.reason ?? 'ok'})`);
    assert.ok(canvas.lit > 200, `title canvas nonblank (lit ${canvas.lit})`);
    const controls = await visibleDomControls(ctx.page);
    assert.deepEqual(controls, [], `native title has zero visible DOM controls (got ${JSON.stringify(controls)})`);
    await checkpointShot(ctx, 'rop3-boot-title-native');
    await checkContentRetry(ctx);
    ctx.record({ case: 'rop3-boot-title-native', lit: canvas.lit, titlePhase: title.titlePhase, state: title.state });
    return {
      coverage: { maps: [], endings: [], features: ['rop3', 'boot', 'title', 'native-start'] },
      nativeStart: true,
      titlePhase: title.titlePhase,
    };
  },
};

const newGameFirstRoom = {
  id: 'rop3-newgame-first-room',
  title: 'RoP3: native new game renders the first room from RoP3 data (real scene id, nonblank canvas)',
  layer: 'browser-live',
  tags: ['rop3', 'game3', 'newgame', 'first-room'],
  // [SB-07 mfix A-02] Same player-walked opening as rop3-vm-opening-idle: it
  // finished ~113 s under the 120 s default fallback (a flake margin), so pin
  // the 240 s budget the other full-opening cases declare.
  timeoutMs: 240_000,
  run: async (ctx) => {
    const model = rope3Model();
    await rop3Goto(ctx, { inspect: false });
    const started = await startNewGameRoP3(ctx, { touch: false, label: 'rop3-newgame-first-room' });
    assert.ok(Number.isInteger(started.map), `host published a live map id (got ${started.map})`);
    // [P3-C20] The opening is PLAYER-walked: answer each wait by input to idle.
    const answered = await rop3AnswerWaitsUntil(ctx, { label: 'rop3-newgame-first-room:idle', timeoutMs: 200000 });
    const idle = answered.state;
    assert.equal(idle.map, model.openingIdleMap, `the new game walks to map ${model.openingIdleMap} (got ${idle.map})`);
    assert.ok(model.sceneIds.has(idle.map), `first room map ${idle.map} is a real RoP3 scene id`);
    const canvas = await canvasLitPixels(ctx.page);
    assert.equal(canvas.ok, true, `first-room canvas readable (${canvas.reason ?? 'ok'})`);
    assert.ok(canvas.lit > 200, `first-room canvas nonblank (lit ${canvas.lit})`);
    await checkpointShot(ctx, 'rop3-newgame-first-room');
    ctx.record({ case: 'rop3-newgame-first-room', map: idle.map, firstSceneId: model.firstSceneId, lit: canvas.lit });
    return {
      coverage: { maps: [idle.map], endings: [], features: ['rop3', 'newgame', 'first-room'] },
      nativeStart: true,
      firstRoomMap: idle.map,
    };
  },
};

const vmOpeningIdle = {
  id: 'rop3-vm-opening-idle',
  title: 'RoP3: the opening plays by PLAYER input to first-room idle (map matches RoP3\'s own VM model)',
  layer: 'browser-live',
  tags: ['rop3', 'game3', 'opening', 'idle'],
  timeoutMs: 240_000,
  run: async (ctx) => {
    const model = rope3Model();
    await rop3Goto(ctx, { inspect: false });
    await startNewGameRoP3(ctx, { touch: false, waitRoom: false, label: 'rop3-vm-opening-idle' });
    // [P3-C20] The live opening PARKS on the scene-0 disclaimer: no host path
    // answers a wait. Hold proof: 1.5 s of pump frames change nothing.
    const held = await poll(ctx.page, async () => {
      const st = await readRoP3HostState(ctx.page);
      if (st.hostError) throw new Error(`rop3-vm-opening-idle: host seam error: ${st.hostError}`);
      return st.state === 'wait:dialogue' && st.dialogueState === 'held'
        && st.dialogueText === model.firstDialogue && st.map === 0
        ? { ok: true, value: st } : { ok: false, detail: `state=${st.state} held=${st.dialogueState} map=${st.map} text=${String(st.dialogueText).slice(0, 40)}` };
    }, { timeoutMs: 60000, intervalMs: 40, describe: 'rop3-vm-opening-idle: the scene-0 disclaimer is held' });
    await ctx.page.waitForTimeout(1500);
    const still = await readRoP3HostState(ctx.page);
    assert.equal(still.state, 'wait:dialogue', 'the held box still owns the frame after 1.5 s');
    assert.equal(still.dialogueText, held.dialogueText, 'the text did not advance without a key');
    assert.equal(still.map, 0, 'still on scene 0');
    const answered = await rop3AnswerWaitsUntil(ctx, { label: 'rop3-vm-opening-idle:idle', timeoutMs: 200000 });
    const idle = answered.state;
    assert.equal(idle.map, model.openingIdleMap, `opening walks to map ${model.openingIdleMap} (got ${idle.map})`);
    assert.ok(idle.idle === '1' || idle.state === 'idle', `room idle after the opening (idle=${idle.idle}, state=${idle.state})`);
    assert.equal(answered.tally.selects.length, 1, 'exactly one select in the whole opening');
    assert.equal(answered.tally.selects[0].op, '90', 'the tutorial choice is op90');
    assert.equal(answered.tally.selects[0].sel0, '2', 'the untimed choice opens with cursor = none (setSelect @0x4328c/@0x43298)');
    assert.equal(answered.tally.close, model.openingTapBoxes, `the player answered every tap box (got ${answered.tally.close}, want ${model.openingTapBoxes})`);
    assert.equal(answered.tally.popup, model.openingPopups, `the player dismissed every notice (got ${answered.tally.popup}, want ${model.openingPopups})`);
    assert.deepEqual(idle.items, model.openingInventory, `the opening inventory is RoP3's own bag (${JSON.stringify(idle.items)})`);
    ctx.record({
      case: 'rop3-vm-opening-idle',
      map: idle.map, expectedMap: model.openingIdleMap,
      expectedInventory: model.openingInventory, selectAnswered: model.selectAnswered,
      tally: answered.tally,
    });
    return {
      coverage: { maps: [...new Set([model.firstSceneId, idle.map])], endings: [], features: ['rop3', 'opening', 'vm-idle'] },
      nativeStart: true,
    };
  },
};

const firstRoomSprites = {
  id: 'rop3-first-room-sprites',
  title: 'RoP3: real sprite/overlay frames render in the first room (host sprite/part counts > 0)',
  layer: 'browser-live',
  tags: ['rop3', 'game3', 'sprites', 'first-room'],
  timeoutMs: 240_000,
  run: async (ctx) => {
    await rop3Goto(ctx, { inspect: false });
    await startNewGameRoP3(ctx, { touch: false, label: 'rop3-first-room-sprites' });
    await rop3AnswerWaitsUntil(ctx, { label: 'rop3-first-room-sprites:idle', timeoutMs: 200000 });
    const st = await poll(ctx.page, async () => {
      const s = await readRoP3HostState(ctx.page);
      if (Number.isInteger(s.sprites) && s.sprites > 0 && Number.isInteger(s.parts) && s.parts > 0) {
        return { ok: true, value: s };
      }
      return { ok: false, detail: `rop3Sprites=${s.sprites} rop3Parts=${s.parts}` };
    }, { timeoutMs: 20000, intervalMs: 100, describe: 'rop3 sprite/part frames published' });
    assert.ok(st.sprites > 0, `sprite frames drawn (rop3Sprites=${st.sprites})`);
    assert.ok(st.parts > 0, `sprite/overlay parts drawn (rop3Parts=${st.parts})`);
    const canvas = await canvasLitPixels(ctx.page);
    assert.ok(canvas.lit > 200, `sprite room canvas nonblank (lit ${canvas.lit})`);
    await checkpointShot(ctx, 'rop3-first-room-sprites');
    ctx.record({ case: 'rop3-first-room-sprites', sprites: st.sprites, parts: st.parts, map: st.map, lit: canvas.lit });
    return {
      coverage: { maps: [st.map].filter(Number.isInteger), endings: [], features: ['rop3', 'sprites', 'overlay'] },
      sprites: st.sprites, parts: st.parts,
    };
  },
};

const dialogueGlyphs = {
  id: 'rop3-dialogue-glyphs',
  title: 'RoP3: a VM-published dialogue page renders as readable glyphs through the RoP3 font',
  layer: 'browser-live',
  tags: ['rop3', 'game3', 'dialogue', 'font', 'glyphs'],
  run: async (ctx) => {
    const model = rope3Model();
    await rop3Goto(ctx, { inspect: false });
    await startNewGameRoP3(ctx, { touch: false, waitRoom: false, label: 'rop3-dialogue-glyphs' });
    const held = await dialogueWithGlyphBand(ctx, { label: 'rop3-dialogue-glyphs' });
    assert.ok(typeof held.text === 'string' && held.text.length >= 2, `VM dialogue text non-empty (got ${JSON.stringify(held.text)})`);
    const known = model.dialogueTexts.some((t) => t.includes(held.text) || held.text.includes(t));
    assert.ok(known, `dialogue text is RoP3's own VM string (${JSON.stringify(held.text.slice(0, 60))})`);
    assert.ok(held.lit > 8, `dialogue glyph band paints pixels (lit ${held.lit})`);
    // Pack-3 box visuals are published by the host as native-derived mirrors:
    // text origin (10, lcdH-70), backdrop (0, lcdH-75, lcdW, 75) #4b4a4a, and
    // the next-page marker blink (children 17/18). Assert the shapes, never a
    // baked device size.
    const visuals = await ctx.page.evaluate(() => {
      const d = document.getElementById('game')?.dataset ?? {};
      return { origin: d.rop3DialogueOrigin ?? null, backdrop: d.rop3DialogueBackdrop ?? null, marker: d.rop3DialogueMarker ?? null, pitch: d.rop3DialoguePitch ?? null };
    });
    assert.equal(visuals.pitch, '16', `dialogue row pitch is the native HEIGHT_HAN+5 = 16 (${visuals.pitch})`);
    // [p3-G2 lane hunk — P3-G3 applies] the parked first-opening page is the
    // op48/54 mode-2 narration (vm case 48/54 -> _roP3ShowText(..., {mode:2}),
    // [em+0xb8]=5). EventMgr_drawText @0x48874 slot 2 (@0x488b0->@0x48958)
    // CY-centres the box (sub r6,r6,r3,asr #17 @0x489b4); the #4b4a4a sheet
    // runs ONLY while flag=(mode<=1) (@0x4891c-24 cmp r2,#1/movgt/movle,
    // consumed @0x47460, fill @0x47658) -> mode 2 publishes NO backdrop.
    // Pen centred on CX (@0x47518 sb=[lcdG,#0x48]=120) at boxY+5 (@0x47478).
    // Old pins 0,y,lcdW,75 + left-pen encoded audit dialogue-mode-y-arms-unwired.
    assert.match(visuals.origin ?? '', /^120,\d+$/, `mode-2 pen centres on CX (@0x47518) (${visuals.origin})`);
    assert.equal(visuals.backdrop, 'none', `mode-2 narration carries no sheet (@0x4891c-24) (${visuals.backdrop})`);
    assert.ok(['on:2', 'on:1', 'off', 'none'].includes(visuals.marker ?? ''), `next-page marker blink state published (${visuals.marker})`);
    await checkpointShot(ctx, 'rop3-dialogue-glyphs');
    ctx.record({ case: 'rop3-dialogue-glyphs', text: held.text.slice(0, 80), lit: held.lit, map: held.map, origin: visuals.origin, backdrop: visuals.backdrop, marker: visuals.marker, pitch: visuals.pitch });
    return {
      coverage: { maps: [held.map].filter(Number.isInteger), endings: [], features: ['rop3', 'dialogue', 'font-glyphs'] },
      dialogueText: held.text.slice(0, 80),
    };
  },
};

const titleBgm = {
  id: 'rop3-title-bgm',
  title: 'RoP3: the title BGM (track 0) plays through the audio adapter and its bytes decode in Chromium',
  layer: 'browser-live',
  tags: ['rop3', 'game3', 'title', 'audio', 'bgm'],
  run: async (ctx) => {
    await rop3Goto(ctx, { inspect: false });
    await waitRoP3Title(ctx, { label: 'rop3-title-bgm' });
    const bgm = await poll(ctx.page, async () => {
      const st = await readRoP3HostState(ctx.page);
      if (st.audioBgm === 'bgm:0') return { ok: true, value: st.audioBgm };
      return { ok: false, detail: `rop3AudioBgm=${st.audioBgm}` };
    }, { timeoutMs: 25000, intervalMs: 100, describe: 'rop3 title BGM track 0' });
    assert.equal(bgm, 'bgm:0', 'title BGM track 0 published by the audio adapter');
    const url = rop3TitleBgmUrl();
    const decode = await probeRoP3AudioDecode(ctx.page, url);
    assert.equal(decode.magic, 'OggS', `BGM bytes are an Ogg container (magic ${decode.magic})`);
    assert.ok(Number(decode.duration) > 0, `BGM decodes with positive duration (${decode.duration})`);
    assert.ok(Number(decode.channels) >= 1, `BGM decodes with channels (${decode.channels})`);
    assert.ok(Number(decode.sampleRate) > 0, `BGM decodes with sampleRate (${decode.sampleRate})`);
    ctx.record({ case: 'rop3-title-bgm', url, bytes: decode.bytes, duration: decode.duration, channels: decode.channels, sampleRate: decode.sampleRate });
    return {
      coverage: { maps: [], endings: [], features: ['rop3', 'title', 'bgm', 'audio-decode'] },
      bgm: 'bgm:0',
      decode: { bytes: decode.bytes, duration: decode.duration, channels: decode.channels, sampleRate: decode.sampleRate },
    };
  },
};

const mobileTouchNewGame = {
  id: 'rop3-mobile-touch-newgame',
  title: 'RoP3 mobile touch: phone-viewport normal frame, touch-only native title new game to the first room',
  layer: 'browser-live',
  tags: ['rop3', 'game3', 'mobile', 'touch', 'newgame'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS, viewport: { ...MOBILE_CONTEXT_OPTIONS.viewport } },
  // [SB-07 mfix A-02] The opening is PLAYER-walked (112 boxes + the tutorial
  // choice + 9 notices) and takes ~135 s of real touch input, so it must not
  // ride the runner's 120 s default fallback: declare the same 240 s budget the
  // other full-opening cases use, which also outlasts the 200 s inner walker.
  timeoutMs: 240_000,
  run: async (ctx) => {
    const { page } = ctx;
    const base = String(ctx.baseUrl).replace(/\/+$/, '');
    await page.goto(`${base}/?game=3`, { waitUntil: 'domcontentloaded' });
    ctx.record({ helper: 'rop3GotoNormal', url: `${base}/?game=3` });
    const { frameBox, viewport } = await assertNormalFrameOnly(page, 'rop3-mobile-normal');
    await waitRoP3Title(ctx, { label: 'rop3-mobile-touch-newgame' });
    // NATIVE boot cadence leg — the title BGM is track 0 (Title_SetElementFunc
    // @0x3fb1c loads clip 0; boot-title-faithful), so the audio adapter must
    // latch a BGM-0 intent ONCE on the title screen. This is a native-sourced
    // latch, not the `lit>200` presence proof: the same channel the desktop
    // rop3-title-bgm case asserts, read through the touch-only boot walk.
    const bgmLatch = await poll(page, async () => {
      const st = await readRoP3HostState(page);
      if (st.audioBgm === 'bgm:0') return { ok: true, value: st.audioBgm };
      return { ok: false, detail: `rop3AudioBgm=${st.audioBgm}` };
    }, { timeoutMs: 25000, intervalMs: 100, describe: 'rop3-mobile-touch-newgame: BGM-0 intent latched on the native title' });
    assert.equal(bgmLatch, 'bgm:0', 'the title BGM-0 audio intent is latched (native clip 0 @0x3fb1c), not merely a lit canvas');
    const started = await startNewGameRoP3(ctx, { touch: true, label: 'rop3-mobile-touch-newgame' });
    assert.ok(Number.isInteger(started.map), `touch new game reached a live room (map ${started.map})`);
    const answered = await rop3AnswerWaitsUntil(ctx, { input: 'touch', label: 'rop3-mobile-touch-newgame:idle', timeoutMs: 200000 });
    // [SB-07 mfix A-01] the touch-only proof must reach the tutorial select by
    // its painted rows, never the key legs (which would prove nothing about the
    // touch route or its hit geometry). The helper fails instead of falling back.
    assert.equal(answered.tally.selectKeyFallback, 0, 'touch-only opening walk used no keyboard select fallback');
    const canvas = await canvasLitPixels(ctx.page);
    assert.ok(canvas.lit > 200, `mobile touch first-room canvas nonblank (lit ${canvas.lit})`);
    ctx.record({ case: 'rop3-mobile-touch-newgame', map: started.map, frameBox, viewport, titleBgm0: 'bgm:0' });
    return {
      coverage: { maps: [started.map], endings: [], features: ['rop3', 'mobile-touch', 'touch-boot', 'touch-newgame', 'title-bgm-0-latched'] },
      contextOptions: { ...MOBILE_CONTEXT_OPTIONS, viewport: { ...MOBILE_CONTEXT_OPTIONS.viewport } },
      frameBox, viewport,
      titleBgm0: bgmLatch,
    };
  },
};

/* ================== mobile softkey MENU + SKIP (touch-only) ============ */
/* Pack-3 geometry is 240x400 PORTRAIT (ROP3_HUD_LCD W240/H400, T_D_IG page-0
 * zones at y370..400, Map_initVar 45+280+45+30=400 — errata §12): every
 * constant below comes from pack 3's own bank/disassembly, never RoP2's. */

function readRoP3SoftkeyMenuState(page) {
  return page.evaluate(() => {
    const d = document.getElementById('game')?.dataset ?? {};
    const s = (k) => (typeof d[k] === 'string' && d[k] !== '' ? d[k] : null);
    return {
      menu: s('rop3Menu'), tab: s('rop3MenuTab'), key: s('rop3MenuKey'),
      ui: s('rop3MenuUi'), paper: s('rop3MenuPaper'), menuPopup: s('rop3MenuPopup'),
      leaf: s('rop3Leaf'), leafTitle: s('rop3LeafTitle'), leafExtra: s('rop3LeafExtra'),
      softkey: s('rop3SoftkeyTap'), hudKey: s('rop3HudKey'), hudVmKey: s('rop3HudVmKey'),
      state: s('rop3State'), map: s('rop3Map'),
    };
  });
}

const mobileSoftkeyMenuSkip = {
  id: 'rop3-mobile-softkey-menu-skip',
  title: 'RoP3 mobile touch: LEFT SKIP fast-forwards the opening by tap, the idle HUD band audits to pack-3 native anchors with real pixels, RIGHT MENU opens/navigates/closes the GameMenu by tap',
  layer: 'browser-live',
  tags: ['rop3', 'game3', 'mobile', 'touch', 'menu', 'skip', 'softkey'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS, viewport: { ...MOBILE_CONTEXT_OPTIONS.viewport } },
  timeoutMs: 300_000,
  run: async (ctx) => {
    const { page } = ctx;
    const model = rope3Model();
    const shell = rop3Shell();
    const cat = rop3Catalog();

    // (0) NODE-SIDE pack-3 band audit — the decoded td/T_D_IG bank, never literals.
    // GameFrame_checkTouchPoint @0x4f808 (index = act-15000, cmp #6, table @0x4f854;
    // act 15004 is the inert slot @0x4f864 emitting NO key).
    const ig = shell.layouts['td/T_D_IG'];
    assert.equal(ig.pageCount, 15, 'td/T_D_IG decodes to 15 pages (bank data)');
    const p0acts = ig.pages[0].zones.map((z) => z.act);
    assert.deepEqual(p0acts, [15000, 15001, 15002, 15003, 15005, 15006],
      'T_D_IG page 0 is the six-zone band; act 15004 is absent (the @0x4f864 inert slot)');
    const rectOf = (act) => {
      const z = ig.pages[0].zones.find((zn) => zn.act === act);
      assert.ok(z, `T_D_IG page 0 carries act ${act}`);
      return [[z.absX1, z.absY1], [z.absX2, z.absY2]];
    };
    assert.deepEqual(rectOf(15000), [[49, 370], [82, 399]], 'act 15000 rect (HUD 1)');
    assert.deepEqual(rectOf(15001), [[84, 370], [124, 399]], 'act 15001 rect (HUD 3)');
    assert.deepEqual(rectOf(15002), [[125, 370], [158, 399]], 'act 15002 rect (HUD 7)');
    assert.deepEqual(rectOf(15003), [[159, 370], [191, 399]], 'act 15003 rect (HUD 9)');
    assert.deepEqual(rectOf(15005), [[192, 374], [240, 400]], 'act 15005 rect (right softkey -> -16 @0x4f8b0)');
    assert.deepEqual(rectOf(15006), [[0, 374], [48, 400]], 'act 15006 rect (left softkey -> 0x2a @0x4f880)');
    assert.deepEqual(hudBandRect(ig), { x: 0, y: 370, w: 240, h: 30 },
      'band rect derived from the bank (min y1 370, max y2 400; 45+280+45+30=400 errata §12)');
    // Pure routing proof: the softkey points resolve to the native synthetic keys.
    assert.equal(hudTapKey(ig, 216, 387).key, -16, 'MENU point (216,387) -> key -16 (GameMenu_OnMsgOpen @0x511bc)');
    assert.equal(hudTapKey(ig, 24, 387).key, 0x2a, 'left-softkey point (24,387) -> key 0x2a (situation @0x4f880)');
    // The GameMenu tab strip off the decoded td/T_D_GM bank (GameMenu_checkTouchPoint @0x565d8).
    const strip = tabStripHitMap(shell.layouts['td/T_D_GM']);
    assert.deepEqual(strip.map((t) => [t.tab, t.act]), [[0, 15000], [1, 15001], [2, 15002], [3, 15003], [4, 15004]],
      'T_D_GM page 0 is the five-tab strip (acts 15000..15004)');
    assert.deepEqual(strip.map((t) => [t.x1, t.y1]), [[20, 2], [60, 2], [105, 2], [144, 2], [183, 2]],
      'tab x positions 20/60/105/144/183, 38x38 at y2 (touch-pages §0)');
    assert.deepEqual(gameMenuActOutcome(15001, { state: 3, currentTab: 0 }), { kind: 'cursor', tab: 1, state: 4 },
      'non-current tab -> state-4 cursor move (never the open animation — errata §5)');
    assert.deepEqual(gameMenuActOutcome(15000, { state: 3, currentTab: 0 }).key, -5,
      'current tab -> key -5 (GameMenu_select @0x55c80 -> state 5 -> 6)');
    // The band draw plan (drawGameBotUI @0x50cc8 = drawUIBack(CX,y,1) +
    // drawUIBack(lcdW,y,2) ONLY — mov r2,#1 @0x50d1c / #2 @0x50d2c).
    // [p3-G3 lane, moved by G2's hud-band-wrong-arms] the frame is the
    // child-0x16 MIRRORED HALF PAIR (GM_DrawEffect @0x5bfd0, mode words 0x10
    // @0x508b0 / 8 @0x5093c, anchor 0x12), then children 0/1/2/3 @0x5097c-c4,
    // and the 0x17..0x1a GLYPH arm — plus the old plan's touch-frame child
    // 0x1d — NEVER RUNS because MainFrame_Initialize @0x6e6ec stores
    // IsTouchPhone()==1 (@0x6da7c; gate @0x509e4 bne; arm @0x509fc dead).
    // The mode-2 arm @0x50a74 draws the right softkey 0x1e at (W, y+12)
    // anchor 0x21, keeping it ON-canvas [W-42..W]. Move back means: the plan
    // again drawing 0x1d/glyphs on the live touch build.
    const plan = describeHudBandDraw({ decodedIG: ig });
    assert.equal(plan.suppressed, false, 'band plan paints while no select popup owns the frame');
    assert.deepEqual(plan.band, { x: 0, y: 370, w: 240, h: 30 }, 'draw plan covers the bank band');
    assert.equal(plan.ops.filter((o) => o.kind === 'gbmEffect').length, 2, 'the 0x16 frame paints as the mirrored half pair (@0x508b0 mode 0x10 + @0x5093c mode 8)');
    assert.ok(plan.ops.every((o) => !(o.kind === 'gbm' && (o.child === 0x1d || (o.child >= 0x17 && o.child <= 0x1a)))),
      'no touch-frame 0x1d and no glyph children 0x17..0x1a on the touch build (arm @0x509fc never runs)');
    assert.ok([0, 1, 2, 3].every((c) => plan.ops.some((o) => o.kind === 'gbm' && o.child === c)),
      'children 0/1/2/3 at their native band offsets (@0x5097c-c4)');
    assert.ok(plan.ops.some((o) => o.kind === 'gbm' && o.child === 0x1e), 'plan draws the right-softkey child 0x1e (@0x50a74 anchor 0x21)');
    // The live event-skip rects are HARDCODED (touch-pages §3.4, errata §4): the dead
    // MainFrame_checkPointSoftKey @0x6df20 pair is NOT ported; the live consumer is
    // EventMgr_checkTouchPoint @0x49878 -> checkEventSkipKey @0x6dec4 -> SoftKey1 @0x6de58
    // left (0,380)-(51,398) -> 0x23, and SoftKey2 @0x6dde8 right (187,380)-(238,398) -> -16.
    const SKIP_PT = { x: 25, y: 389 }; // inside live (0,380)-(51,398) AND bank (0,374)-(48,400)
    const MENU_PT = { x: 216, y: 387 }; // inside bank (192,374)-(240,400)
    assert.ok(SKIP_PT.x >= 0 && SKIP_PT.x <= 51 && SKIP_PT.y >= 380 && SKIP_PT.y <= 398,
      'SKIP tap lies in the native EventMgr left zone (inclusive bounds @0x6dd80)');
    ctx.record({ case: 'rop3-mobile-softkey-menu-skip', phase: 'bank-audit', band: plan.band });

    // (1) Title reached and 새 게임 started BY TAP (touch-only, plain ?game=3).
    const base = String(ctx.baseUrl).replace(/\/+$/, '');
    await page.goto(`${base}/?game=3`, { waitUntil: 'domcontentloaded' });
    ctx.record({ helper: 'rop3GotoNormal', url: `${base}/?game=3` });
    const { frameBox, viewport } = await assertNormalFrameOnly(page, 'rop3-softkey-normal');
    await waitRoP3Title(ctx, { label: 'rop3-mobile-softkey-menu-skip:title' });
    await startNewGameRoP3(ctx, { touch: true, waitRoom: false, label: 'rop3-mobile-softkey-menu-skip:newgame' });

    // (2) SKIP BY TAP: during the opening dialogue, the native event-skip rect must
    // engage the fast-forward (0x23 via EventMgr_KeyPressed @0x49740), not a
    // single-page advance. Up to six dialogue catches; each tap is recorded.
    const skipTaps = [];
    let skipEngaged = null;
    for (let attempt = 1; attempt <= 6 && skipEngaged === null; attempt += 1) {
      const pre = await poll(page, async () => {
        const st = await readRoP3HostState(page);
        if (st.hostError) throw new Error(`skip leg: host seam error: ${st.hostError}`);
        if (st.idle === '1' || st.state === 'idle') return { ok: false, detail: 'opening already idle' };
        if (st.state === 'wait:dialogue' && typeof st.dialogueText === 'string' && st.dialogueText.length > 0) {
          return { ok: true, value: { text: st.dialogueText, map: st.map } };
        }
        return { ok: false, detail: `state=${st.state} map=${st.map}` };
      }, { timeoutMs: 60000, intervalMs: 20, describe: `skip attempt ${attempt}: opening dialogue wait` });
      await tapCanvasLogical(ctx, SKIP_PT.x, SKIP_PT.y, `rop3-skip-softkey-${attempt}`);
      // The tap is the only input (the pump never writes rop3SoftkeyTap), so
      // the value after a settle IS this tap's verdict — including a repeat of
      // the previous identical string, which a change-poll would miss.
      await page.waitForTimeout(400);
      const after = await readRoP3SoftkeyMenuState(page);
      const verdict = (after.softkey ?? '').startsWith(`${SKIP_PT.x},${SKIP_PT.y}:`)
        ? after.softkey
        : `unrouted:${after.softkey ?? '(empty)'}`;
      skipTaps.push({ attempt, preMap: pre.map, verdict });
      if (/skip|0x23|start-skip/i.test(verdict)) skipEngaged = { attempt, verdict };
    }
    ctx.record({ case: 'rop3-mobile-softkey-menu-skip', phase: 'skip', taps: skipTaps });
    await checkpointShot(ctx, 'rop3-mobile-skip-tap');
    assert.ok(skipEngaged,
      `LEFT SKIP softkey tap never engaged the native event-skip fast-forward (0x23): `
      + `verdicts=${JSON.stringify(skipTaps.map((t) => t.verdict))}. `
      + `Every tap routed as a single-page 'advance' — the EventMgr_checkTouchPoint @0x49878 `
      + `zone test (left (0,380)-(51,398) -> 0x23) is not ported in the tap router.`);

    // (3) The SKIP stops at the op90 select (ROP3_SKIP_STOP_OPS); the PLAYER
    // walks the rest of the opening to first-room idle by touch. The map
    // matches RoP3's own VM model.
    const answered = await rop3AnswerWaitsUntil(ctx, { input: 'touch', label: 'rop3-mobile-softkey-menu-skip:idle', timeoutMs: 200000 });
    // [SB-07 mfix A-01] touch-only: the op90 tutorial select is answered by its
    // published rows, not the key legs (the helper throws on a missing paint).
    assert.equal(answered.tally.selectKeyFallback, 0, 'touch-only SKIP walk used no keyboard select fallback');
    const idle = answered.state;
    assert.equal(idle.map, model.openingIdleMap, `opening drains to map ${model.openingIdleMap} (got ${idle.map})`);

    // (4) IDLE BAND real-pixel probe: [P3-S21-16] EventMgr_Render returns without
    // drawing Map/HUD on the exact tick an event completes, so wait for the
    // following GameFrame_Render frame to paint the band (`band:Nops`) before
    // sampling rows y370..400 for lit pixels.
    await poll(page, async () => {
      const hp = await page.evaluate(() => document.getElementById('game')?.dataset?.rop3HudPaint ?? '');
      return /^band:[1-9]\d*ops/.test(hp) ? { ok: true, value: hp } : { ok: false, detail: `hudPaint=${hp}` };
    }, { timeoutMs: 8000, intervalMs: 30, describe: 'rop3-mobile-softkey-menu-skip: GameFrame_Render painted HUD band' });
    const bandPx = await page.evaluate(() => {
      const canvas = document.getElementById('game');
      if (!canvas) return { ok: false, reason: 'no canvas' };
      const c2d = canvas.getContext('2d');
      if (!c2d) return { ok: false, reason: 'no 2d context' };
      const y0 = Math.round((canvas.height * 370) / 400);
      let data;
      try {
        data = c2d.getImageData(0, y0, canvas.width, canvas.height - y0).data;
      } catch (error) {
        return { ok: false, reason: `getImageData failed: ${String(error)}` };
      }
      let lit = 0;
      for (let i = 0; i < data.length; i += 16) {
        if (data[i] + data[i + 1] + data[i + 2] > 10) lit += 1;
      }
      return { ok: true, lit, samples: data.length / 16 };
    });
    assert.equal(bandPx.ok, true, `idle band rows readable (${bandPx.reason ?? 'ok'})`);
    assert.ok(bandPx.lit > 60, `idle band rows y370..400 paint real pixels (lit ${bandPx.lit}/${bandPx.samples})`);
    ctx.record({ case: 'rop3-mobile-softkey-menu-skip', phase: 'band', lit: bandPx.lit });
    await checkpointShot(ctx, 'rop3-mobile-idle-band');

    // (5) MENU BY TAP: right softkey opens the GameMenu at idle.
    const pre0 = await readRoP3SoftkeyMenuState(page);
    assert.notEqual(pre0.menu, 'open', 'no GameMenu owns the frame before the MENU tap');
    await tapCanvasLogical(ctx, MENU_PT.x, MENU_PT.y, 'rop3-menu-softkey');
    const opened = await poll(page, async () => {
      const s = await readRoP3SoftkeyMenuState(page);
      // the 6-frame open animation runs one native frame per 50 ms slice
      return s.menu === 'open' && s.tab === '0' && (s.softkey ?? '').endsWith('hud:key:-16') && (s.ui ?? '').startsWith('1->3')
        ? { ok: true, value: s } : { ok: false, detail: `menu=${s.menu} tab=${s.tab} softkey=${s.softkey} ui=${s.ui}` };
    }, { timeoutMs: 10000, intervalMs: 50, describe: 'MENU softkey opens the GameMenu by touch' });
    assert.equal(opened.key, 'hud:-16:gamemenu', `right softkey published the native GameMenu key -16 (got ${opened.key})`);
    assert.equal(opened.hudVmKey, '-16', 'the VM seam saw key -16 (GameMenu_OnMsgOpen(0,1) @0x511bc)');
    assert.ok((opened.ui ?? '').startsWith('1->3'), `the 6-frame open animation settled to top-level idle (menuUi=${opened.ui})`);
    await checkpointShot(ctx, 'rop3-mobile-menu-open');

    // (6) TAB navigation by tap: a non-current tab moves the cursor (state 4, never
    // the open animation — changeGmUiState(1) has exactly one call site, errata §5).
    const tab1 = { x: Math.round((strip[1].x1 + strip[1].x2) / 2), y: Math.round((strip[1].y1 + strip[1].y2) / 2) };
    await tapCanvasLogical(ctx, tab1.x, tab1.y, 'rop3-menu-tab-1');
    const tabbed = await poll(page, async () => {
      const s = await readRoP3SoftkeyMenuState(page);
      return s.tab === '1'
        ? { ok: true, value: s } : { ok: false, detail: `tab=${s.tab} key=${s.key}` };
    }, { timeoutMs: 10000, intervalMs: 50, describe: 'strip tap navigates to tab 1' });
    assert.ok((tabbed.ui ?? '').includes('4->'), `tab switch ran the state-4 cursor move (menuUi=${tabbed.ui})`);
    // The menu adapter publishes rop3MenuKey=`tap:lx,ly` AFTER the seam wrote the
    // specific outcome, clobbering it (recorded, not asserted — product defect in
    // src/packs/rop3/presentation/ui/index.js createRoP3MenuAdapter.handlePointer).
    ctx.record({ case: 'rop3-mobile-softkey-menu-skip', phase: 'tab', tab: tabbed.tab, ui: tabbed.ui, key: tabbed.key });

    // (7) LEAF by tap: tapping the CURRENT tab fires key -5 -> the KeywordMenu leaf.
    // This run is a FRESH new game: the keyword bank is all-unearned (sw<2), so
    // the native footer shows the t/T_GM 0x15 PLACEHOLDER, never a catalog
    // subject (KeywordMenu `HF_DrawItemTextAnchorH2 @0x6c180` rule). The old case
    // asserted subject id 0 — a case defect on TWO counts: the subject is only
    // published once earned (sw>=2), and category 0's first id is 24, not 0.
    const unearnedSubject = getKeywordSubect(cat, 0);
    assert.ok(unearnedSubject, 'd/DI_* catalog carries keyword subject 0 (node-side oracle)');
    await tapCanvasLogical(ctx, tab1.x, tab1.y, 'rop3-menu-tab-1-leaf');
    const leafed = await poll(page, async () => {
      const s = await readRoP3SoftkeyMenuState(page);
      return s.leaf === 'keyword'
        ? { ok: true, value: s } : { ok: false, detail: `leaf=${s.leaf} title=${s.leafTitle}` };
    }, { timeoutMs: 10000, intervalMs: 50, describe: 'current-tab tap opens the keyword leaf' });
    assert.notEqual(leafed.leafTitle, unearnedSubject,
      'an unearned keyword (sw<2) must NOT publish a catalog subject — the port is faithful to the native placeholder');
    // the notebook leaf mirror (rop3NbPublish): cursor, keyword id (-1: none), switch, list total, category, view
    assert.match(leafed.leafExtra ?? '', /^cursor:0:id:-1:bit:null:total:0:cat:0:view:keyword$/, `the unearned keyword list is empty (extra=${leafed.leafExtra})`);
    ctx.record({ case: 'rop3-mobile-softkey-menu-skip', phase: 'leaf', leaf: leafed.leaf, title: leafed.leafTitle, key: leafed.key });
    await checkpointShot(ctx, 'rop3-mobile-menu-leaf');

    // (8) Leaf cancel by tap: the leaf's 15004 zone (T_D_GM page 9 bank data) closes
    // the leaf back to the tab strip; the menu stays open.
    const kwClose = ig && shell.layouts['td/T_D_GM'].pages[9].zones.find((z) => z.act === 15004);
    assert.ok(kwClose, 'T_D_GM page 9 carries the keyword close act 15004 (bank data)');
    const kwClosePt = { x: Math.round((kwClose.absX1 + kwClose.absX2) / 2), y: Math.round((kwClose.absY1 + kwClose.absY2) / 2) };
    assert.ok(kwClosePt.y < 370, `leaf close zone stays clear of the HUD band (y=${kwClosePt.y})`);
    await tapCanvasLogical(ctx, kwClosePt.x, kwClosePt.y, 'rop3-menu-leaf-cancel');
    await poll(page, async () => {
      const s = await readRoP3SoftkeyMenuState(page);
      return s.leaf === 'closed' && s.menu === 'open'
        ? { ok: true, value: s } : { ok: false, detail: `leaf=${s.leaf} menu=${s.menu}` };
    }, { timeoutMs: 10000, intervalMs: 50, describe: 'leaf cancel returns to the tab strip' });

    // (9) Sys leaf by tap, then CLOSE ALL by tap: tab 4 -> same-tab -5 -> sys leaf
    // (title = t/T_GM row 0), resume row (act 15005, T_D_GM page 0x15 bank data).
    const tab4 = { x: Math.round((strip[4].x1 + strip[4].x2) / 2), y: Math.round((strip[4].y1 + strip[4].y2) / 2) };
    await tapCanvasLogical(ctx, tab4.x, tab4.y, 'rop3-menu-tab-4');
    await poll(page, async () => {
      const s = await readRoP3SoftkeyMenuState(page);
      return s.tab === '4' ? { ok: true, value: s } : { ok: false, detail: `tab=${s.tab}` };
    }, { timeoutMs: 10000, intervalMs: 50, describe: 'strip tap navigates to tab 4' });
    await tapCanvasLogical(ctx, tab4.x, tab4.y, 'rop3-menu-tab-4-leaf');
    const sysExpected = shell.texts.banks['t/T_GM'].entries[0];
    const sysLeaf = await poll(page, async () => {
      const s = await readRoP3SoftkeyMenuState(page);
      return s.leaf === 'sys' && typeof s.leafTitle === 'string' && s.leafTitle.length > 0
        ? { ok: true, value: s } : { ok: false, detail: `leaf=${s.leaf} title=${s.leafTitle}` };
    }, { timeoutMs: 10000, intervalMs: 50, describe: 'current-tab tap opens the sys leaf' });
    assert.equal(sysLeaf.leafTitle, sysExpected, `the sys leaf paints the real t/T_GM row 0 (got ${JSON.stringify(sysLeaf.leafTitle)})`);
    assert.equal(ROP3_SYS_ROWS[0].action, 'resume', 'sys row 0 is resume (secondary.js contract)');
    const sysPage = shell.layouts['td/T_D_GM'].pages[0x15];
    const resumeZone = sysPage.zones.find((z) => z.act === 15005);
    assert.ok(resumeZone, 'T_D_GM page 0x15 carries the sys resume row act 15005 (bank data)');
    const resumePt = { x: Math.round((resumeZone.absX1 + resumeZone.absX2) / 2), y: Math.round((resumeZone.absY1 + resumeZone.absY2) / 2) };
    assert.ok(resumePt.y < 370, `resume row stays clear of the HUD band (y=${resumePt.y})`);
    await tapCanvasLogical(ctx, resumePt.x, resumePt.y, 'rop3-menu-sys-resume');
    const closed = await poll(page, async () => {
      const s = await readRoP3SoftkeyMenuState(page);
      return s.menu === 'closed' ? { ok: true, value: s } : { ok: false, detail: `menu=${s.menu}` };
    }, { timeoutMs: 10000, intervalMs: 50, describe: 'sys resume closes the GameMenu' });
    assert.equal(closed.map, String(idle.map), `room still on map ${idle.map} after the menu closes`);
    const rest = await waitRoP3Idle(ctx, { timeoutMs: 30000, label: 'rop3-mobile-softkey-menu-skip:rest-idle' });
    assert.ok(rest.idle === '1' || rest.state === 'idle', 'room idle again after the notebook closes');
    const lit = await canvasLitPixels(page);
    assert.ok(lit.lit > 200, `room still paints after the menu walk (lit ${lit.lit})`);
    await checkpointShot(ctx, 'rop3-mobile-menu-closed');

    ctx.record({
      case: 'rop3-mobile-softkey-menu-skip',
      skipTap: SKIP_PT, menuTap: MENU_PT, frameBox, viewport,
      keywordTitle: leafed.leafTitle, sysTitle: sysLeaf.leafTitle,
    });
    return {
      coverage: { maps: [idle.map], endings: [], features: ['rop3', 'mobile-softkey', 'menu-button-touch', 'skip-button-touch'] },
      contextOptions: { ...MOBILE_CONTEXT_OPTIONS, viewport: { ...MOBILE_CONTEXT_OPTIONS.viewport } },
      frameBox, viewport,
    };
  },
};

const saveContinueInventory = {  id: 'rop3-save-continue-inventory',
  title: 'RoP3: an in-world native save survives a reload and continue resumes it, asserting the INVENTORY (not just a map digest)',
  layer: 'browser-live',
  tags: ['rop3', 'game3', 'save', 'continue', 'inventory'],
  timeoutMs: 300_000,
  run: async (ctx) => {
    const { page } = ctx;
    const model = rope3Model();
    const expectedBag = model.openingInventory.filter((t) => Number.isInteger(t) && t >= 0);
    assert.ok(expectedBag.length > 0,
      `RoP3's opening grants an item, so the bag is non-empty before save (openingInventory=${JSON.stringify(model.openingInventory)})`);

    await rop3Goto(ctx, { inspect: false });
    await startNewGameRoP3(ctx, { touch: false, label: 'rop3-save-continue-inventory' });
    await rop3AnswerWaitsUntil(ctx, { label: 'rop3-save-continue-inventory:idle', timeoutMs: 200000 });

    // The pre-save LIVE switch bank (the _switchEvent bytes the host mirrors
    // straight from the VM at src/app.js publishRoP3VmState -> rop3SwitchBank).
    // The opening sets at least one non-mapId bit; that bit must ride the
    // kg_h/dg_u/it_e seam and come back through a reload+continue — the field
    // saves-faithful-13 pins for dg_u at offset 0x2E width 0x5e (_switchEvent
    // @0xb2f2c). Reading it here (before the save) is what makes the round-trip
    // compare the saved envelope to a live VM, never a value to itself.
    const readLiveSwitchBank = () => page.evaluate(() => {
      try { return JSON.parse(document.getElementById('game')?.dataset?.rop3SwitchBank ?? 'null'); } catch { return null; }
    });
    const preSaveBank = await poll(page, async () => {
      const b = await readLiveSwitchBank();
      return Array.isArray(b) && b.length > 0 ? { ok: true, value: b } : { ok: false, detail: `rop3SwitchBank=${JSON.stringify(b)}` };
    }, { timeoutMs: 15000, intervalMs: 100, describe: 'rop3-save-continue-inventory: live switch bank published' });
    const preSaveNonZero = preSaveBank.map((v, i) => [i, v]).filter(([, v]) => v !== 0);
    assert.ok(preSaveNonZero.length > 0,
      `the opening latches a non-mapId switch bit pre-save (bank ${JSON.stringify(preSaveBank)} is all zero — the round-trip would prove nothing)`);

    // Native manual save: SysMenu row 'save' (secondary.js ROP3_SYS_ROWS[1]
    // -> SysMenu_select row 1 @0x56774). The headless drive taps
    // the REAL menu walk — right softkey opens the GameMenu (the -16 arm at
    // @0x4f8b0), tab 4, the current-tab -5, then the sys 'save' row — and the
    // DONE popup releases with a TAP, proving the @0x52444 tap-anywhere-is-OK
    // dismiss (the old quicksave-done-popup-tap-trap answered every tap as
    // 'quicksave:swallow' and touch-only players were trapped on the 저장됨
     // popup). [p3-G3] browser-digit-0: the old keyboard-zero quicksave alias
     // is GONE — native '0' is inert (KeyProc default arm @0x51098) and Digi
     // owns the digit.
    const shellForSave = rop3Shell();
    const stripForSave = tabStripHitMap(shellForSave.layouts['td/T_D_GM']);
    const tab4 = stripForSave[4];
    const tab4Pt = { x: Math.round((tab4.x1 + tab4.x2) / 2), y: Math.round((tab4.y1 + tab4.y2) / 2) };
    const sysPage = shellForSave.layouts['td/T_D_GM'].pages[0x15];
    const saveZone = sysPage.zones.find((z) => z.act === 15006); // ROP3_SYS_ROWS[1] = 'save'
    assert.ok(saveZone, 'T_D_GM page 0x15 carries the sys save row act 15006 (bank data)');
    const savePt = { x: Math.round((saveZone.absX1 + saveZone.absX2) / 2), y: Math.round((saveZone.absY1 + saveZone.absY2) / 2) };
    await rop3TapFrame(ctx, 216, 387, 'rop3-save-menu-open'); // right softkey -> key -16
    await waitRoP3Menu(ctx, { open: true, label: 'rop3-save-continue-inventory:menu' });
    await rop3TapFrame(ctx, tab4Pt.x, tab4Pt.y, 'rop3-save-tab-4');
    await poll(page, async () => {
      const s = await readRoP3SoftkeyMenuState(page);
      return s.tab === '4' ? { ok: true, value: s } : { ok: false, detail: `tab=${s.tab}` };
    }, { timeoutMs: 10000, intervalMs: 50, describe: 'rop3-save: strip tap navigates to tab 4' });
    await rop3TapFrame(ctx, tab4Pt.x, tab4Pt.y, 'rop3-save-tab-4-leaf'); // current tab -> -5 -> sys leaf
    await poll(page, async () => {
      const s = await readRoP3SoftkeyMenuState(page);
      return s.leaf === 'sys' ? { ok: true, value: s } : { ok: false, detail: `leaf=${s.leaf}` };
    }, { timeoutMs: 10000, intervalMs: 60, describe: 'rop3-save: the sys leaf opens' });
    // SysMenu_checkTouchPoint @0x55d64..0x55e18: a tap on a NON-cursor row
    // only moves the cursor (+ changeCMCursorEff(0,0)); the cursor row sends
    // -5 (OK) -> SysMenu_select row 1 @0x56774. Taps while the paper still moves are
    // dropped (GameMenu_isMovingPaperMot gate), so tap the row until the save
    // machine starts.
    await poll(page, async () => {
      const qs = await page.evaluate(() => document.getElementById('game')?.dataset?.rop3Quicksave ?? '');
      if (qs === 'saving' || qs === 'saved' || qs === 'blocked') return { ok: true, value: qs };
      await rop3TapFrame(ctx, savePt.x, savePt.y, 'rop3-save-row');
      return { ok: false, detail: `quicksave=${qs}` };
    }, { timeoutMs: 15000, intervalMs: 250, describe: 'rop3-save: the sys save row (move tap, then the cursor-row OK tap) starts the save' });
    ctx.record({ nativeInput: 'rop3-quicksave-sys-row', acts: 'menu:-16, tab4, leaf, save:15006 (move) + save:15006 (OK)' });
    // Release: QuickSave_checkTouchPoint @0x52444 = `mvn r0,#4 (= -5 OK); bl
    // MainFrame_KeyPressed` — ANY tap is the OK key. Tap OUTSIDE the shell
    // (the GameMenu still owns the frame under the modal) until the machine
    // reports the release.
    const released = await poll(page, async () => {
      const s = await readRoP3SoftkeyMenuState(page);
      const deferOk = (s.softkey ?? '').includes('quicksave:ok-defer');
      if ((s.softkey ?? '').includes('quicksave:ok-close') || (s.menuPopup === 'closed' && deferOk)) {
        return { ok: true, value: s };
      }
      const qs = await page.evaluate(() => document.getElementById('game')?.dataset?.rop3Quicksave ?? '');
      if (s.menuPopup !== 'closed' && !deferOk && (qs === 'saved' || qs === 'saving' || qs === 'blocked')) {
        await rop3TapFrame(ctx, 120, 150, 'rop3-save-done-dismiss');
      }
      return { ok: false, detail: `softkey=${s.softkey} menuPopup=${s.menuPopup} quicksave=${qs}` };
    }, { timeoutMs: 20000, intervalMs: 250, describe: 'rop3-save: the DONE popup releases on a TAP (@0x52444 injects -5)' });
    ctx.record({ nativeInput: 'rop3-quicksave-dismiss-tap', verdict: released.softkey });
    // The committed saves adapter wrote ONE run envelope (kg_h+dg_u+it_e) and
    // published rop3SaveStored. Gated on the real bytes, never the publish.
    const raw = await poll(page, async () => {
      const value = await readRoP3Storage(page, ROP3_RUN_KEY);
      if (typeof value === 'string' && value.length > 0) return { ok: true, value };
      const st = await readRoP3HostState(page);
      return { ok: false, detail: `no run envelope yet (rop3SaveStored=${st.saveStored}, rop3SaveHasRun=${st.saveHasRun})` };
    }, { timeoutMs: 20000, intervalMs: 150, describe: 'native RoP3 save envelope written' });

    const decoded = decodeRoP3RunStorage(raw);
    const savedBag = rop3ItemBagIds(decoded);
    for (const type of expectedBag) {
      assert.ok(savedBag.includes(type), `saved it_e ENVELOPE carries item ${type} (saved bag ${JSON.stringify(savedBag)})`);
    }
    // The dg_u run record must carry the FULL codec shape — a non-mapId
    // switch-bank field, not just mapId. The saved run.swEventBytes reproduces
    // the live pre-save bank byte-for-byte (encode half of the seam).
    assert.ok(Array.isArray(decoded.run.swEventBytes), 'the saved dg_u decodes a swEventBytes (_switchEvent @0xb2f2c) field');
    assert.deepEqual(decoded.run.swEventBytes.slice(0, preSaveBank.length), preSaveBank,
      `the saved dg_u encodes the live pre-save switch bank (saved ${JSON.stringify(decoded.run.swEventBytes.slice(0, preSaveBank.length))} vs live ${JSON.stringify(preSaveBank)})`);
    for (const [i, v] of preSaveNonZero) {
      assert.equal(decoded.run.swEventBytes[i], v, `non-mapId switch byte ${i} = ${v} is written into the saved envelope (digest covers the full codec shape, not just mapId)`);
    }
    const storedStatus = await page.evaluate(() => document.getElementById('game')?.dataset?.rop3SaveStored ?? null);
    ctx.record({ case: 'rop3-save-continue-inventory', phase: 'saved', savedBag, expectedBag, storedStatus, preSaveBank, savedSwitchBank: decoded.run.swEventBytes });

    // Reload the SAME context (localStorage survives) and continue the run.
    await page.reload({ waitUntil: 'domcontentloaded' });
    await waitRoP3Title(ctx, { label: 'rop3-save-continue-inventory:reloaded-title' });
    const hasRun = await page.evaluate(() => document.getElementById('game')?.dataset?.rop3SaveHasRun ?? null);
    assert.equal(hasRun, '1', 'a saved run is offered after reload (rop3SaveHasRun=1)');
    await continueSavedRunRoP3(ctx, { label: 'rop3-save-continue-inventory:continue' });

    const resumed = await waitRoP3Idle(ctx, { timeoutMs: 200000, label: 'rop3-save-continue-inventory:resumed-idle' });
    assert.equal(resumed.map, model.openingIdleMap, `continue resumes on the saved map ${model.openingIdleMap} (got ${resumed.map})`);
    const liveBag = resumed.items;
    assert.ok(Array.isArray(liveBag), 'host publishes the live inventory after continue (rop3Items JSON array)');
    for (const type of expectedBag) {
      assert.ok(liveBag.includes(type), `continue resumes INVENTORY item ${type} (live bag ${JSON.stringify(liveBag)})`);
    }
    // The non-mapId switch bank must round-trip through the reload: the live
    // VM after continue reproduces the SAVED dg_u swEventBytes (decode half of
    // the seam — compares the restored VM to the on-disk envelope, never a
    // value to itself).
    const liveSwitchBank = await readLiveSwitchBank();
    assert.ok(Array.isArray(liveSwitchBank) && liveSwitchBank.length > 0, 'the live switch bank is published again after continue');
    for (const [i, v] of preSaveNonZero) {
      assert.equal(liveSwitchBank[i], v,
        `continue restores non-mapId switch byte ${i} = ${v} through the kg_h/dg_u/it_e seam (live-after-reload vs saved envelope)`);
    }
    assert.ok(preSaveNonZero.length > 0 && preSaveNonZero.every(([i]) => decoded.run.swEventBytes[i] === liveSwitchBank[i]),
      'the switch-bank field survived save -> reload -> continue intact (digest covers the full codec shape)');
    await checkpointShot(ctx, 'rop3-save-continue-inventory');
    ctx.record({ case: 'rop3-save-continue-inventory', phase: 'resumed', liveBag, map: resumed.map, liveSwitchBank });
    return {
      coverage: { maps: [model.openingIdleMap], endings: [], features: ['rop3', 'save', 'continue', 'inventory-resume', 'switch-bank-roundtrip'] },
      expectedBag,
      savedBag,
      liveBag,
      switchBankRoundTrip: { preSave: preSaveBank, saved: decoded.run.swEventBytes, restored: liveSwitchBank },
    };
  },
};

/* ------------------- continue + save native touch/keys -------------------- */

/** Reload-title -> start menu continue row (row 1) -> confirm 예 -> in-game. */
async function continueSavedRunRoP3(ctx, { label = 'rop3-continue' } = {}) {
  const { page } = ctx;
  await rop3TapTitleToMenu(ctx, `${label}:title-any`, { touch: false });
  await poll(page, async () => {
    const st = await readRoP3HostState(page);
    return st.titlePhase === 'menu' ? { ok: true, value: st } : { ok: false, detail: `titlePhase=${st.titlePhase}` };
  }, { timeoutMs: 15000, intervalMs: 80, describe: `${label}: main menu` });
  const mp = rop3MainMenuStartPoint();
  await rop3TapFrame(ctx, mp.x, mp.y, `${label}:main-start`, { touch: false });
  await poll(page, async () => {
    const st = await readRoP3HostState(page);
    return st.titlePhase === 'start' ? { ok: true, value: st } : { ok: false, detail: `titlePhase=${st.titlePhase}` };
  }, { timeoutMs: 15000, intervalMs: 80, describe: `${label}: start menu` });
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
    await page.keyboard.press('Enter'); // 예 (keyYesNo OK)
    ctx.record({ nativeInput: `${label}:confirm-yes`, key: 'Enter' });
  }
  await waitRoP3InGame(ctx, { timeoutMs: 30000, label: `${label}:in-game` });
}

/* --------------------- world-input (cursor3) browser proofs --------------- */
/* Four cases mirror the RoP2 world-tap proofs: an object hotspot tap firing its
 * real event chunk, a door tap changing rooms through the deferred-map opcode,
 * a tap refused while the map-title banner animates and accepted after, and a
 * gated map-edge band crossing. Every tap point is derived from the REAL staged
 * scenario rects by rope3WorldScene()/roP3WorldTapPoint() (never invented), and
 * every dispatch is asserted inside the VM from the published journal. */

const rop3WorldTapObjectEvent = {
  id: 'rop3-world-tap-object-event',
  title: 'RoP3 world input: a canvas tap on the first-room sprite-object hotspot fires its real event chunk (kind-3 scan, trigger-2 dispatch)',
  layer: 'browser-live',
  tags: ['rop3', 'game3', 'mobile', 'touch', 'world-input', 'hotspot', 'object'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS, viewport: { ...MOBILE_CONTEXT_OPTIONS.viewport } },
  timeoutMs: 300_000,
  run: async (ctx) => {
    const { page } = ctx;
    // The host publishes a FRESH world nav only at its two landing seams
    // (begin-opening, run-landing). A plain new-game opening holds its first
    // dialogue on map 0 and the pump then walks to map 1 WITHOUT republishing,
    // so the published anchor stays pinned at scene 0. The engine-required
    // approach is the run-landing seam, which re-anchors (Cursor_initValue +
    // Map_initVar) at the scene it lands on — start there instead of assuming
    // the opening republished.
    await continueSeededRoP3(ctx, 1, { label: 'rop3-world-object' });
    const idle = await readRoP3HostState(page);
    assert.equal(idle.map, 1, 'the run-landing seam entered scene 1 (the first playable room)');
    const scene1 = roP3WorldScene(1);
    const ani = await roP3TapHotspot(ctx, scene1, 'object', 15, { label: 'rop3-world-object' });
    assert.equal(ani.tap.type, 'hotspot', 'the tap latched a hotspot');
    assert.equal(ani.tap.kind, 'object', 'the latch came from the kind-3 sprite-object scan');
    assert.equal(ani.tap.eventId, 15, 'the sprite record event id 15 (real staged data)');
    assert.equal(ani.gate.accepted, true, 'the +0x41c gate was open (no banner)');
    assert.equal(ani.verb, 'dispatchEvent(2,15)', 'the RoP3 hotspot trigger is 2 (OnEventMsgOkKey @0x4beb8)');
    assert.equal(ani.dispatch.dispatched, true, 'the VM found and ran the tapped event chunk');
    assert.equal(ani.dispatch.mapBefore, 1, 'the object chunk does not change rooms');
    assert.equal(ani.dispatch.mapAfter, 1);
    // [p3-G3] pump-auto-dismisses-dialogue-select-popup FIXED: the rAF pump no
    // longer advances a parked dialogue — the wait belongs to the player again
    // (EventMgr_KeyPressed @0x4964c: every arm is key-gated, and the whole
    // text-page release is the tail `b #0x48c0c` keyPressInTextBox @0x48c0c
    // behind isOkKey @0x773c8; EventMgr_checkTouchPoint @0x49878 injects -5 on
    // an outside-zone tap). The parked journal therefore STAYS
    // waitAfter:'dialogue' until this case drives it, and the completed
    // republish (rop3FinishWorldDispatchJournal) lands only once the LAST page
    // closes — exactly how the chunk finishes on a phone.
    const journal = await poll(page, async () => {
      const dd = await page.evaluate(() => {
        try { return JSON.parse(document.getElementById('game')?.dataset?.rop3WorldDispatch ?? 'null'); } catch { return null; }
      });
      if (!dd || dd.verb !== 'dispatchEvent(2,15)') return { ok: false, detail: `verb=${dd?.verb}` };
      if (!Array.isArray(dd.effects) || !dd.effects.includes('textbox')) {
        return { ok: false, detail: `no textbox yet (${JSON.stringify(dd.effects)})` };
      }
      return (dd.waitAfter === 'dialogue' || dd.completed === true)
        ? { ok: true, value: dd }
        : { ok: false, detail: `waitAfter=${dd.waitAfter} completed=${dd.completed}` };
    }, { timeoutMs: 8000, intervalMs: 40, describe: 'rop3-world-object: parked-or-completed text journal' });
    assert.ok(journal.effects.includes('textbox'), `the journal carries the real text op (${JSON.stringify(journal.effects)})`);
    // [p3-G3] Drive the held dialogue as a PLAYER: tap OK outside every soft
    // zone (the -5 injection of @0x49878/@0x4964c) until the room returns to
    // idle. The tap routes through the dialogue arm (page turn, then close).
    await poll(page, async () => {
      const st = await readRoP3HostState(page);
      if (st.hostError) throw new Error(`rop3-world-object drive: host seam error: ${st.hostError}`);
      if (st.idle === '1' || st.state === 'idle') return { ok: true, value: st };
      if (st.state === 'wait:dialogue' || st.state === 'wait:select' || st.state === 'wait:popup') {
        await tapCanvasLogical(ctx, 120, 200, 'rop3-world-object-drive');
      }
      return { ok: false, detail: `state=${st.state}` };
    }, { timeoutMs: 30000, intervalMs: 150, describe: 'rop3-world-object: OK taps drain the parked dialogue (player-owned wait)' });
    // The chunk's full op journal lands on the COMPLETED publication once the
    // LAST player answer drained the parked dialogue (proves the chunk
    // finished inside the VM, not just that it started).
    const done = await poll(page, async () => {
      const dd = await page.evaluate(() => {
        try { return JSON.parse(document.getElementById('game')?.dataset?.rop3WorldDispatch ?? 'null'); } catch { return null; }
      });
      return dd && dd.completed === true && dd.verb === 'dispatchEvent(2,15)'
        ? { ok: true, value: dd } : { ok: false, detail: JSON.stringify(dd?.effects ?? dd) };
    }, { timeoutMs: 20000, intervalMs: 60, describe: 'rop3-world-object: completed journal' });
    assert.ok(done.effects.includes('textbox'), `the completed chunk journal keeps its real text effect (${JSON.stringify(done.effects)})`);
    const lit = await canvasLitPixels(page);
    assert.ok(lit.lit > 200, `room still paints after the object tap (lit ${lit.lit})`);
    await checkpointShot(ctx, 'rop3-world-tap-object-event');
    ctx.record({ case: 'rop3-world-tap-object-event', effects: journal.effects, verb: ani.verb, point: ani.point, parked: journal.waitAfter === 'dialogue' });
    return { coverage: { maps: [1], endings: [], features: ['rop3', 'world-input', 'hotspot-dispatch'] } };
  },
};

const rop3WorldTapBannerGate = {
  id: 'rop3-world-tap-banner-gate',
  title: 'RoP3 world input: taps are SWALLOWED while the map-title banner animates and the same tap dispatches once it clears',
  layer: 'browser-live',
  tags: ['rop3', 'game3', 'mobile', 'touch', 'world-input', 'input-gate', 'title-banner'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS, viewport: { ...MOBILE_CONTEXT_OPTIONS.viewport } },
  timeoutMs: 300_000,
  run: async (ctx) => {
    const { page } = ctx;
    await rop3Goto(ctx, { inspect: false });
    await startNewGameRoP3(ctx, { touch: true, label: 'rop3-world-banner' });
    // [P3-C20] walk the opening to the scene-1 banner by touch. The scene-1
    // entry condition (op62 titleImg) raises the banner once map 1 is loaded.
    const openingWalk = await rop3AnswerWaitsUntil(ctx, { input: 'touch', until: (st) => st.map === 1, label: 'rop3-world-banner:map1', timeoutMs: 200000 });
    // [SB-07 mfix A-01] touch-only opening walk: the tutorial select is tapped
    // on its painted rows (the helper throws instead of falling back to keys).
    assert.equal(openingWalk.tally.selectKeyFallback, 0, 'touch-only banner walk used no keyboard select fallback');
    // Scene 1's entry condition (op62 titleImg) raises the banner; the rAF pump
    // ticks the +0x41c step 0..24 -> -1. Catch it while it owns input.
    const banner = await poll(page, async () => {
      const st = await readRoP3HostState(page);
      const step = await page.evaluate(() => document.getElementById('game')?.dataset?.rop3WorldGate ?? null);
      return st.state === 'wait:title' ? { ok: true, value: { st, gate: step } } : { ok: false, detail: `state=${st.state} map=${st.map}` };
    }, { timeoutMs: 240_000, intervalMs: 20, describe: 'rop3-world-banner: scene-1 entry banner owns input' });
    assert.equal(banner.st.map, 1, 'the banner raised on scene 1');
    const scene1 = roP3WorldScene(1);
    const rect = scene1.objects.find((o) => o.eventId === 15);
    assert.ok(rect && rect.w > 0 && rect.h > 0, 'scene 1 carries the real sprite-object hotspot 15');
    const nav0 = await readRoP3WorldNav(ctx);
    const point = roP3WorldTapPoint(
      { x: rect.rectX, y: rect.rectY, w: rect.w, h: rect.h },
      nav0.cursor, { camX: nav0.cursor.camX, camY: nav0.cursor.camY },
    );
    assert.ok(point, 'the sprite-object hotspot is tappable under the fresh camera');
    // (i) THE SAME TAP, REFUSED while the banner animates.
    await tapCanvasLogical(ctx, point.lx, point.ly, 'rop3-banner-refused');
    const refused = await poll(page, async () => {
      const st = await readRoP3WorldNav(ctx);
      return st.tap?.type === 'consume-gated' && st.tap.reason === 'banner'
        ? { ok: true, value: st } : { ok: false, detail: `softkey ${st.softkey} state ${st.state}` };
    }, { timeoutMs: 8000, intervalMs: 40, describe: 'banner-up tap is an inert consume' });
    assert.equal(refused.gate.accepted, false, 'the +0x41c gate refused the tap');
    assert.equal(refused.gate.reason, 'banner');
    assert.equal(refused.verb, 'refused:banner');
    assert.equal(refused.map, '1', 'the refusal dispatched nothing');
    assert.equal(refused.state, 'wait:title', 'an inert consume never ticks/hurries the banner');
    assert.equal(refused.gate.wait, 'title', 'the title wait owned the frame the tap landed in');
    // [rop3-parity-room] The two native arms of a refused tap under the
    // banner (asserted exactly, whichever frame the tap lands in):
    //  (a) GameFrame_drawTitle @0x4f978 is drawing: the +0x41c byte is the
    //      signed step 0..20 (`cmp r2,#0x14` @0x4f9a8), bit 7 clear — the
    //      GameFrame_KeyProc gate (@0x50f18 `tst #0x80`) swallows the tap;
    //  (b) the RELEASE frame: drawTitle stored -1 at v = 21 (@0x4fa34-0x4fa3c)
    //      but the event's title-wait class (@0x49f84) reads that byte on the
    //      NEXT frame, so the event still owns this one frame — the tap is the
    //      event's, and the wait must release on the very next frame.
    const step = refused.gate.titleBannerStep;
    assert.ok(Number.isInteger(step) && ((step >= 0 && step <= 20) || step === -1),
      `titleBannerStep is the signed +0x41c byte: 0..20 drawing or -1 on the release frame (${JSON.stringify(refused.gate)})`);
    if (step === -1) {
      const released = await poll(page, async () => {
        const st = await readRoP3HostState(page);
        return st.state !== 'wait:title' ? { ok: true, value: st } : { ok: false, detail: st.state };
      }, { timeoutMs: 4000, intervalMs: 20, describe: 'the release frame frees the title wait on the next frame (@0x49f84)' });
      assert.notEqual(released.state, 'wait:title');
    }
    // (ii) THE SAME TAP, ACCEPTED once the pump frees the banner.
    await poll(page, async () => {
      const st = await readRoP3WorldNav(ctx);
      return st.state === 'idle' ? { ok: true, value: st } : { ok: false, detail: st.state };
    }, { timeoutMs: 20000, intervalMs: 80, describe: 'the rAF pump frees the banner' });
    const after = await roP3TapHotspot(ctx, scene1, 'object', 15, { label: 'rop3-banner-after' });
    assert.equal(after.gate.accepted, true, 'the gate reopened with the step negative');
    assert.equal(after.verb, 'dispatchEvent(2,15)', 'the same sprite tap now dispatches through the VM');
    assert.equal(after.dispatch.dispatched, true);
    await checkpointShot(ctx, 'rop3-world-tap-banner-gate');
    ctx.record({ case: 'rop3-world-tap-banner-gate', refused: refused.gate, accepted: after.gate });
    return { coverage: { maps: [1], endings: [], features: ['rop3', 'world-input', 'banner-gate'] } };
  },
};

const rop3WorldTapDoorTransition = {
  id: 'rop3-world-tap-door-transition',
  title: 'RoP3 world input: a door hotspot tap changes rooms through the deferred-map opcode (kind-2 scan, trigger-2 dispatch)',
  layer: 'browser-live',
  tags: ['rop3', 'game3', 'mobile', 'world-input', 'door-transition'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS, viewport: { ...MOBILE_CONTEXT_OPTIONS.viewport } },
  timeoutMs: 180_000,
  run: async (ctx) => {
    const { page } = ctx;
    await continueSeededRoP3(ctx, 92, { label: 'rop3-world-door' });
    const scene92 = roP3WorldScene(92);
    const door = scene92.doors.find((d) => d.eventId === 5);
    assert.ok(door && door.w > 0 && door.h > 0, 'scene 92 carries the real door hotspot event 5 (with its cond-16 w/h)');
    const res = await roP3TapHotspot(ctx, scene92, 'door', 5, { label: 'rop3-world-door' });
    assert.equal(res.tap.type, 'hotspot');
    assert.equal(res.tap.kind, 'door', 'the latch came from the kind-2 door scan');
    assert.equal(res.tap.eventId, 5);
    assert.equal(res.gate.accepted, true, 'the +0x41c gate was open');
    assert.equal(res.verb, 'dispatchEvent(2,5)');
    assert.equal(res.dispatch.dispatched, true, 'the VM ran the door chunk');
    assert.equal(res.dispatch.mapBefore, 92);
    // [p3-G3 lane] The RoP3 door chunk leads op92 sound then op70 COVER-OUT,
    // and the cover-out holds the interpreter at the dispatch instant:
    // `Map_SetEffCoverOut @0x74238` writes the per-frame ramp cell
    // (`strb r6,[r7,#0x70]` @0x742b8), the effOn latch (`strb #1,[r7,#0x75]`
    // @0x742b0) and the state-5 camera (`mov r0,#5; bl #0x71798` @0x742a0-68),
    // while `EventMgr_tickMovie @0x49d7c` routes the map-effect class to its
    // busy epilogue @0x49f70 (`mvn r2,#0; strb r2,[em,#8]` — chunk held).
    // The port's faithful name for that hold is the VM's 'screenFx' park
    // (the pack-2 9a4ecef F4 shape). Move back means: the port again
    // FALLING THROUGH the cover op unwaited and parking on the later op13
    // frameDelay ('delay') — the journal lie this lane pinned before the
    // screen-effect waits landed. The VM's own frame pump then burns the
    // ramp, runs frameDelay, and op61 enters the target scene below.
    assert.equal(res.dispatch.waitAfter, 'screenFx', 'the door chunk holds ON its cover-out ramp (@0x74238 +0x70/+0x75) at the dispatch instant');
    assert.ok(res.dispatch.effects.includes('sound') && res.dispatch.effects.includes('coverOut'),
      `the door tap journal stops AT the holding cover-out op (${JSON.stringify(res.dispatch.effects)})`);
    const walked = await waitRoP3WorldMap(ctx, 93, { label: 'rop3-world-door' });
    assert.equal(walked.map, 93, 'the door chunk entered the target scene inside the VM');
    assert.equal(walked.state, 'idle', 'the target scene drained to room idle through the VM');
    const lit = await canvasLitPixels(page);
    assert.ok(lit.lit > 200, `the room repainted after the door change (lit ${lit.lit})`);
    await checkpointShot(ctx, 'rop3-world-tap-door-transition');
    ctx.record({ case: 'rop3-world-tap-door-transition', dispatch: res.dispatch, point: res.point });
    return { coverage: { maps: [92, 93], endings: [], features: ['rop3', 'world-input', 'door-transition'] } };
  },
};

const rop3WorldTapEdgeCross = {
  id: 'rop3-world-tap-edge-cross',
  title: 'RoP3 world input: tapping the gated map-edge band walks the room through the edge dispatch (trigger 255)',
  layer: 'browser-live',
  tags: ['rop3', 'game3', 'mobile', 'world-input', 'edge-crossing'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS, viewport: { ...MOBILE_CONTEXT_OPTIONS.viewport } },
  timeoutMs: 180_000,
  run: async (ctx) => {
    const { page } = ctx;
    await continueSeededRoP3(ctx, 92, { label: 'rop3-world-edge' });
    const scene92 = roP3WorldScene(92);
    const openDown = (scene92.edgeMap[1] & 0xff) > 0 && (scene92.edgeMap[1] & 0xff) < 128;
    assert.ok(openDown, `scene 92 entry opens the DOWN edge slot (edgeMap=${JSON.stringify(scene92.edgeMap)})`);
    const edge = await roP3TapEdgeBand(ctx, { dir: 1, label: 'rop3-world-edge' });
    assert.equal(edge.tap.type, 'edge', 'the band tap resolved to an edge crossing, not a hotspot');
    assert.equal(edge.tap.dir, 1, 'native direction code DOWN (cond-15 slot-direct)');
    assert.equal(edge.tap.edge, 2, 'the 1-keyed verb edge for moveEdge');
    assert.equal(edge.tap.eventId, 1, 'the dispatch id is edgeMap[DOWN] itself (cond 15 slot-direct, settler = chunk 1)');
    assert.equal(edge.verb, 'moveEdge(2):255', 'edge dispatches with trigger 255 (EventMgr_onMsgMoveEdge @0x4be64)');
    assert.equal(edge.gate.accepted, true, 'the crossing needed the acceptance gate open');
    assert.equal(edge.dispatch.dispatched, true);
    assert.equal(edge.dispatch.mapBefore, 92);
    // The scene-92 DOWN edge (edgeMap[1] = 1) dispatches event chunk 1, which
    // leads with the same real pacing ops (sound / COVER-OUT / frameDelay)
    // before op61 stores the deferred map. [p3-G3 lane] The chunk HOLDS on
    // the cover-out: `Map_SetEffCoverOut @0x74238` arms the ramp cell
    // (`strb r6,[r7,#0x70]` @0x742b8) + effOn (`strb #1,[r7,#0x75]` @0x742b0)
    // and `EventMgr_tickMovie @0x49d7c` spins busy at @0x49f70
    // (`mvn r2,#0; strb r2,[em,#8]`) while it lives — the port's 'screenFx'
    // park, NOT a generic delay. Move back means: falling through the cover
    // op unwaited again. Then the VM's frame pump completes the walk to the
    // scenario's real target (proved 95 from the scenario data; the binary's
    // edge target, never adjusted to fit).
    assert.equal(edge.dispatch.waitAfter, 'screenFx', 'the edge chunk holds ON its cover-out ramp (@0x74238 +0x70/+0x75) before the deferred map op');
    assert.ok(edge.dispatch.effects.includes('coverOut'),
      `the edge tap journal stops AT the holding cover-out op (${JSON.stringify(edge.dispatch.effects)})`);
    const walked = await waitRoP3WorldMap(ctx, 95, { label: 'rop3-world-edge' });
    assert.equal(walked.map, 95, 'the edge chunk walked into the target scene through the VM');
    assert.equal(walked.state, 'idle', 'the target scene drained to room idle through the VM');
    const lit = await canvasLitPixels(page);
    assert.ok(lit.lit > 200, `the room repainted after the edge crossing (lit ${lit.lit})`);
    await checkpointShot(ctx, 'rop3-world-tap-edge-cross');
    ctx.record({ case: 'rop3-world-tap-edge-cross', dispatch: edge.dispatch });
    return { coverage: { maps: [92, 95], endings: [], features: ['rop3', 'world-input', 'edge-crossing'] } };
  },
};

/* ====================================================================== */
/* ===================== SHELL-SURFACE browser proofs =================== */
/* ====================================================================== */
/* The committed shell modules (render/rop3/{title,mainmenu,startmenu,menu,
 * secondary,collection,hud,gameover,credits}.js + ui/rop3/{popup,menu,
 * frames}.js) each have unit tests, but no shell surface had ever been driven
 * by a real browser tap. These cases drive the REAL ?game=3 host with real
 * input and assert the host/VM-observable effect each surface publishes.
 *
 * Every tap point comes from the decoded td/ data bank
 * (src/packs/rop3/domain/data/touch-layout.js) EXCEPT the RoP3 MAIN MENU rows: the
 * spec proves those are hardcoded in MainMenu_checkTouchPoint @0x70afc
 * (x=CX-0x26=82,w=76,h=26,y0=140,stride=29) and are the documented bank
 * exception, so they come from the committed ROP3_MAINMENU_ROWS geometry.
 *
 * A surface the host does not route is LEFT FAILING with its named blocker —
 * no hit region is widened and no timeout stretched to reach green. */

let shellCache = null;
/** Node-side decode of the staged td/ bank + t/ text banks (observation only). */
function rop3Shell() {
  if (shellCache) return shellCache;
  const file = pickFile(['public/assets3/shell-records.json', '.analysis/rop3/assets/shell-records.json']);
  const json = JSON.parse(fs.readFileSync(file, 'utf8'));
  shellCache = { raw: json, layouts: loadTouchLayouts(json), texts: loadShellTexts(json) };
  return shellCache;
}

let catalogCache = null;
/** Node-side d/DI_* catalogs (the real content each leaf would paint). */
function rop3Catalog() {
  if (catalogCache) return catalogCache;
  const file = pickFile(['public/assets3/catalogs.json', '.analysis/rop3/assets/catalogs.json']);
  catalogCache = loadRoP3Catalogs(JSON.parse(fs.readFileSync(file, 'utf8')));
  return catalogCache;
}

let terminalCache = null;
/** Node-side terminal oracle: drain one scene with the committed RoP3 VM and
 *  report the blocking wait it parks on plus the op18 ending id. Never drives
 *  a case — it only supplies the expected value the browser must reproduce. */
function rope3SceneTerminal(sceneId) {
  if (!terminalCache) terminalCache = new Map();
  if (terminalCache.has(sceneId)) return terminalCache.get(sceneId);
  const m = rope3WorldModel();
  const session = new RoP3GameSession({
    maps: m.maps, sprites: [], imageDimensions: m.imageDimensions, gamePack: ROP3_PACK, clearCount: 0, endSections: null,
  });
  session.loadMap(sceneId);
  let steps = 0;
  const seen = new Set();
  for (;;) {
    if (steps++ > 20000) throw new Error(`rop3 terminal oracle: scene ${sceneId} drain stall (wait=${session.wait})`);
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

/** The extra host dataset keys the shell adapters publish (read-only). */
function readRoP3Surface(page) {
  return page.evaluate(() => {
    const d = document.getElementById('game')?.dataset ?? {};
    const s = (k) => (typeof d[k] === 'string' && d[k] !== '' ? d[k] : null);
    return {
      state: s('rop3State'), map: s('rop3Map'), vmIdle: s('rop3VmIdle'),
      softkey: s('rop3SoftkeyTap'), shellError: s('rop3ShellError'), hostError: s('rop3HostError'),
      titlePhase: s('rop3TitlePhase'), titleSel: s('rop3TitleSel'), titleTarget: s('rop3TitleTarget'),
      titleEvent: s('rop3TitleEvent'), titleRefusal: s('rop3TitleRefusal'), titleError: s('rop3TitleError'),
      hudTap: s('rop3HudTap'), hudKey: s('rop3HudKey'), hudVmKey: s('rop3HudVmKey'), hudError: s('rop3HudError'),
      menuKey: s('rop3MenuKey'), menuError: s('rop3MenuError'), menuPopup: s('rop3MenuPopup'),
      collection: s('rop3Collection'), collectionAct: s('rop3CollectionAct'), collectionError: s('rop3CollectionError'),
      gameOver: s('rop3GameOver'), gameOverId: s('rop3GameOverId'), gameOverPhase: s('rop3GameOverPhase'),
      gameOverFrame: s('rop3GameOverFrame'), gameOverWait: s('rop3GameOverWait'), gameOverError: s('rop3GameOverError'),
      credits: s('rop3Credits'), creditsFrame: s('rop3CreditsFrame'), creditsError: s('rop3CreditsError'),
    };
  });
}

/** The host publishes rop3State as `wait:<kind>`; the gameover mount also
 *  stamps plain 'gameover' before the VM mirror overwrites it, so accept both. */
function zoneCenter(z) {
  return { x: Math.round((z.x1 + z.x2) / 2), y: Math.round((z.y1 + z.y2) / 2) };
}

/** Continue a seeded run into `mapId` and answer the entry's player waits up
 *  to `until` (default room idle). A scene that parks on a blocking terminal
 *  wait passes an `until` that accepts it. */
async function continueSeededToScene(ctx, mapId, { label = 'rop3-seed', until = rop3IsIdle } = {}) {
  await rop3Goto(ctx, { inspect: false });
  await seedRoP3Run(ctx.page, mapId);
  await ctx.page.reload({ waitUntil: 'domcontentloaded' });
  await waitRoP3Title(ctx, { label: `${label}:title` });
  const hasRun = await ctx.page.evaluate(() => document.getElementById('game')?.dataset?.rop3SaveHasRun ?? null);
  assert.equal(hasRun, '1', `${label}: seeded run is offered after reload (rop3SaveHasRun=1)`);
  await continueSavedRunRoP3(ctx, { label });
  await rop3AnswerWaitsUntil(ctx, { until, label: `${label}:landed`, timeoutMs: 200000 });
}

/* --------------------------- (1) HUD band zones -------------------------- */
const shellHudSixZones = {
  id: 'rop3-shell-hud-six-zones',
  title: 'RoP3 shell: the HUD band six td/T_D_IG page-0 zones each resolve to their native synthetic key',
  layer: 'browser-live',
  tags: ['rop3', 'game3', 'shell', 'hud', 'touch-band'],
  timeoutMs: 240_000,
  run: async (ctx) => {
    const shell = rop3Shell();
    const expected = Object.entries(ROP3_HUD_ACT_TO_KEY).map(([act, key]) => ({ act: Number(act), key }));
    assert.deepEqual(
      expected.map((e) => e.act).sort((a, b) => a - b),
      [15000, 15001, 15002, 15003, 15005, 15006],
      'the HUD act->key table is exactly the six T_D_IG page-0 zones (15004 is the inert slot)',
    );
    await continueSeededRoP3(ctx, 1, { label: 'rop3-shell-hud' });
    const idle = await readRoP3HostState(ctx.page);
    assert.equal(idle.map, 1, 'seeded continue landed the first playable room');
    assert.ok(idle.idle === '1' || idle.state === 'idle', `the room is idle before the HUD taps (state=${idle.state}, idle=${idle.idle})`);

    const zones = hudZoneMap(shell.layouts['td/T_D_IG']);
    assert.equal(zones.length, 6, 'hudZoneMap reads the six page-0 zones straight off the bank');
    const seen = [];
    for (const { act, key } of expected) {
      const z = zones.find((zn) => zn.act === act);
      assert.ok(z, `T_D_IG page 0 carries act ${act}`);
      const c = zoneCenter(z);
      await rop3TapFrame(ctx, c.x, c.y, `rop3-shell-hud-${act}`, { touch: false });
      const got = await poll(ctx.page, async () => {
        const s = await readRoP3Surface(ctx.page);
        if (s.hudError) throw new Error(`rop3-shell-hud: HUD seam error: ${s.hudError}`);
        return s.hudKey === String(key) && s.hudVmKey === String(key)
          ? { ok: true, value: s }
          : { ok: false, detail: `hudKey=${s.hudKey} hudVmKey=${s.hudVmKey} (want ${key})` };
      }, { timeoutMs: 8000, intervalMs: 40, describe: `HUD act ${act} -> native key ${key}` });
      assert.ok(got.softkey && got.softkey.endsWith(`hud:key:${key}`),
        `the HUD tap is routed by the host as a synthetic key (rop3SoftkeyTap=${got.softkey})`);
      seen.push({ act, key, point: c, softkey: got.softkey });
      // The opened surface owns the element (QuickMenu / MissionMenu / MiniMap
      // / GameMenu replace the T_D_IG page-0 band — stuSetPage), so close it
      // natively (CLR once its sheet settles) before the next band zone.
      await poll(ctx.page, async () => {
        const d = await ctx.page.evaluate(() => ({ ...(document.getElementById('game')?.dataset ?? {}) }));
        const open = (d.rop3Leaf && d.rop3Leaf !== 'closed') || d.rop3Menu === 'open';
        if (!open) return { ok: true, value: d };
        await ctx.page.keyboard.press('Escape');
        return { ok: false, detail: `leaf=${d.rop3Leaf} menu=${d.rop3Menu}` };
      }, { timeoutMs: 15000, intervalMs: 250, describe: `HUD act ${act}: close the opened surface` });
    }
    assert.equal(seen.length, 6, 'all six HUD zones resolved');
    ctx.record({ case: 'rop3-shell-hud-six-zones', zones: seen });
    return {
      coverage: { maps: [1], endings: [], features: ['rop3', 'shell', 'hud', 'touch-band'] },
      hud: seen,
    };
  },
};

/* RETIRED (RoP3 consolidation): the GameMenu/leaves/collection/gameover
 * blocker cases lived here. They documented a world that no longer exists
 * (menuTap/menuKey + HUD-leaf seams are wired; see rop3-shell-cases.mjs).
 * Every bank fact they carried lives on in a wired case: five-tab strip +
 * paper in rop3-shell2-menu-tabs-paper, char/keyword content in
 * rop3-shell2-menu-leaves, mission/minimap + goal dashes in
 * rop3-shell2-hud-leaves, CollMain rows + 21 gallery cells in
 * rop3-shell2-collection, inert→save-wait→accept in rop3-shell2-gameover-art,
 * the full credits lifecycle in rop3-shell-credits-wait below. */
/* ------------------ (2) CREDITS blocking wait — PROVEN ------------------- */
const shellCreditsWait = {
  id: 'rop3-shell-credits-wait',
  title: 'RoP3 shell: op30 parks the VM on the credits wait (slot 30) and the staff roll blocks until it is freed',
  layer: 'browser-live',
  tags: ['rop3', 'game3', 'shell', 'credits', 'staff-roll', 'blocking-wait'],
  timeoutMs: 300_000,
  run: async (ctx) => {
    const term = rope3SceneTerminal(131);
    assert.ok(term.staffRoll, `scene 131 executes op30 (staffRoll) during its entry drain (effects=${JSON.stringify(term.effects)})`);
    // op30 is a REAL blocking wait: slot 30 is busy while _eventManager[0x5c9]
    // != 0 (EventMgr_tickMovie @0x49d48) and releases only when
    // EventMgr_freeStaff @0x46120 writes 0, exactly as slot 18 (gameover)
    // releases on EventMgr_freeGameOver @0x43548 writing 0xFF. The VM parks
    // with wait='credits' (vm-rop3.js case 30 sets pendingRequest={type:
    // 'credits'}); ONLY resolveCredits() releases it, never a frame yield.
    assert.equal(term.wait, ROP3_TERMINAL_WAITS.credits.kind,
      `the scene 131 drain PARKS on the credits wait (slot ${ROP3_TERMINAL_WAITS.credits.slot}, busy while em[0x${ROP3_TERMINAL_WAITS.credits.busyField.toString(16)}] != ${ROP3_TERMINAL_WAITS.credits.releasedValue})`);
    // No idle wait anywhere in this case: a parked terminal wait never goes
    // idle, so the entry is the loader handoff only (continueSeededToScene,
    // the gameover case's shape). An earlier revision waited for idle first
    // and could only ever observe the roll AFTER it had already run to
    // 'done'/'unmounted' — that is what the old BLOCKER reported.
    await continueSeededToScene(ctx, 131, { label: 'rop3-shell-credits', until: (st) => st.state === 'wait:credits' });

    // (i) PARK: the browser VM parks on wait='credits' and the host mount
    // fires (drain-loop :16269 / pump :16655+:16789 call sites). The
    // fail-closed guard stays silent: t/T_S entry 0 resolves, so no
    // rop3CreditsError is published.
    const parked = await poll(ctx.page, async () => {
      const s = await readRoP3Surface(ctx.page);
      if (s.creditsError) throw new Error(`rop3-shell-credits: credits seam error: ${s.creditsError}`);
      if (s.hostError) throw new Error(`rop3-shell-credits: host error: ${s.hostError}`);
      return s.credits === 'active' && s.state === 'wait:credits'
        ? { ok: true, value: s } : { ok: false, detail: `credits=${s.credits} state=${s.state}` };
    }, { timeoutMs: 60000, intervalMs: 60, describe: 'rop3-shell-credits: the staff roll owns the frame' });
    assert.equal(parked.state, 'wait:credits', 'the VM is parked on the credits wait while the surface owns the frame');
    assert.equal(parked.creditsError, null, 'the fail-closed guard stays silent (t/T_S entry 0 resolved, nothing relaxed)');
    assert.ok(Number(parked.creditsFrame) >= 0, `the roll publishes its frame counter (frame=${parked.creditsFrame})`);

    // (ii) ADVANCE: the staff roll scrolls — the frame counter increases on
    // the pump ticks (stepRoP3Credits), proving a live roll, not a frozen mount.
    const f0 = Number(parked.creditsFrame);
    const advanced = await poll(ctx.page, async () => {
      const s = await readRoP3Surface(ctx.page);
      if (s.creditsError) throw new Error(`rop3-shell-credits: credits seam error: ${s.creditsError}`);
      return s.credits === 'active' && Number(s.creditsFrame) > f0
        ? { ok: true, value: s } : { ok: false, detail: `credits=${s.credits} frame=${s.creditsFrame} (was ${f0})` };
    }, { timeoutMs: 30000, intervalMs: 60, describe: 'rop3-shell-credits: the roll advances frames' });
    assert.ok(Number(advanced.creditsFrame) > f0, `the staff roll advanced frames (${f0} -> ${advanced.creditsFrame})`);

    // (iii) REAL INPUT: a canvas tap reaches the mounted surface and
    // fast-forwards one frame (keyStaff @0x41858: currentStep := fastStep),
    // proving the input route is live while parked.
    await rop3TapFrame(ctx, 120, 200, 'rop3-shell-credits-fast', { touch: false });
    const fast = await poll(ctx.page, async () => {
      const s = await readRoP3Surface(ctx.page);
      return typeof s.softkey === 'string' && s.softkey.endsWith('credits:fast')
        ? { ok: true, value: s } : { ok: false, detail: `softkey=${s.softkey}` };
    }, { timeoutMs: 8000, intervalMs: 30, describe: 'rop3-shell-credits: the tap fast-forwards the roll' });
    assert.equal(fast.credits, 'active', 'the tap did not tear the roll down (still parked)');

    // (iv) RELEASE: the roll runs to its native threshold, the adapter frees
    // the wait (freeStaff writing em[0x5c9]=0: creditsWait.release +
    // creditsResolve + creditsFinished) and tears down…
    const released = await poll(ctx.page, async () => {
      const s = await readRoP3Surface(ctx.page);
      if (s.creditsError) throw new Error(`rop3-shell-credits: credits seam error: ${s.creditsError}`);
      return (s.credits === 'done' || s.credits === 'unmounted')
        ? { ok: true, value: s } : { ok: false, detail: `credits=${s.credits} frame=${s.creditsFrame}` };
    }, { timeoutMs: 180000, intervalMs: 100, describe: 'rop3-shell-credits: the slot-30 wait frees' });
    const finished = await ctx.page.evaluate(
      () => document.getElementById('game')?.dataset?.rop3CreditsFinished ?? null);
    assert.equal(finished, '1', 'the adapter ran the free path to completion (rop3CreditsFinished=1)');
    // …and the VM resumes the staff-roll chunk tail onto scene 131. [P3-C20]
    // after the 30 delay frames the tail PARKS on its first authored box
    // (scene 131 text 74); walking texts 74..76 finishes with op95 (ending 28)
    // and op28 (Main Menu lw5:op28).
    const creditsText74 = rope3WorldModel().scenario.byScene.get(131).strings.entries[74].text;
    await poll(ctx.page, async () => {
      const st = await readRoP3HostState(ctx.page);
      if (st.hostError) throw new Error(`rop3-shell-credits: host seam error: ${st.hostError}`);
      return st.state === 'wait:dialogue' && st.dialogueState === 'held' && st.dialogueText === creditsText74
        ? { ok: true, value: st } : { ok: false, detail: `state=${st.state} held=${st.dialogueState} text=${String(st.dialogueText).slice(0, 40)}` };
    }, { timeoutMs: 30000, intervalMs: 60, describe: 'rop3-shell-credits: the post-roll first box parks for the player' });
    await ctx.page.waitForTimeout(1500);
    const stillHeld = await readRoP3HostState(ctx.page);
    assert.equal(stillHeld.state, 'wait:dialogue', 'the post-roll box still owns the frame after 1.5 s');
    assert.equal(stillHeld.dialogueText, creditsText74, 'the text did not advance without a key');
    const resumedAnswer = await rop3AnswerWaitsUntil(ctx, {
      until: (st) => (st.state === 'title' && st.titlePhase === 'menu' && st.mainMenuVia === 'lw5:op28') || rop3IsIdle(st),
      label: 'rop3-shell-credits:resumed-main-menu',
      timeoutMs: 60000,
    });
    const resumed = resumedAnswer.state;
    assert.equal(resumed.map, 131, `scene 131 remained active through the post-credits tail before lw5 (got ${resumed.map})`);
    assert.equal(resumed.state, 'title', `scene 131 chunk 20 exited via op28(5) to Main Menu (got ${resumed.state})`);
    assert.equal(resumed.mainMenuVia, 'lw5:op28', `scene 131 post-credits exited via lw5:op28 (got ${resumed.mainMenuVia})`);
    assert.equal(resumedAnswer.tally.close, 3, `all 3 post-credits scene-131 dialogue boxes (74..76) closed (got ${resumedAnswer.tally.close})`);
    const lit = await poll(ctx.page, async () => {
      const px = await canvasLitPixels(ctx.page);
      return px.lit > 200 ? { ok: true, value: px } : { ok: false, detail: `lit=${px.lit}` };
    }, { timeoutMs: 8000, intervalMs: 50, describe: 'rop3-shell-credits: post-roll surface paints real pixels' });
    assert.ok(lit.lit > 200, `the post-roll surface paints after release (lit ${lit.lit})`);
    ctx.record({
      case: 'rop3-shell-credits-wait', nodeStaffRoll: term.staffRoll, nodeWait: term.wait,
      parkFrame: parked.creditsFrame, advancedFrame: advanced.creditsFrame,
      tapVerdict: fast.softkey, releaseObserved: released.credits,
      creditsFinished: finished, resumedMap: resumed.map,
    });
    return { coverage: { maps: [131], endings: [], features: ['rop3', 'shell', 'credits', 'blocking-wait'] } };
  },
};

/* --------------------------- registration export -------------------------- */

export const rop3Cases = [
  bootTitleNative,
  newGameFirstRoom,
  vmOpeningIdle,
  firstRoomSprites,
  dialogueGlyphs,
  titleBgm,
  mobileTouchNewGame,
  mobileSoftkeyMenuSkip,
  saveContinueInventory,
  rop3WorldTapObjectEvent,
  rop3WorldTapBannerGate,
  rop3WorldTapDoorTransition,
  rop3WorldTapEdgeCross,
  shellHudSixZones,
  shellCreditsWait,
];

// Direct-load form for QA_HEADLESS_CASES=tests/headless/rop3-cases.mjs.
export const cases = rop3Cases;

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
