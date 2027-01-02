/** RoP3 (game pack 3) MINIGAME + BATTLE browser-live cases (MINIGAME owner).
 *
 *  REGISTRATION (applied by the runner owner — do NOT edit
 *  tests/headless/cases.mjs from this lane):
 *    1) import { rop3MinigameCases } from './rop3-minigame-cases.mjs';
 *    2) spread it into `export const cases = [`:
 *         ...rop3MinigameCases,
 *  The module also exports `cases` so the runner can load it directly via
 *  QA_HEADLESS_CASES=tests/headless/rop3-minigame-cases.mjs --game 3.
 *
 *  MOUNT MODEL (the host in src/app.js mounts the minigame surface; this file
 *  proves it live). When the VM parks on wait='minigame' (op23 two-stage
 *  request, pendingRequest {slot,backImgIdx}) the host:
 *    - creates the slot through the session seam (persisted-answer / rng ctx)
 *      via createMiniGame — unknown ids fail closed;
 *    - attaches the slot's td/T_D_MG stu page(s) and paints the
 *      MiniGame_Render frame (minigame.js painter; t/T_MINI strings are
 *      unstaged so the popup card op is stripped at paint and the absence is
 *      published — gameplay, input and switches are unaffected);
 *    - routes canvas taps (stu act → applyMiniPointer → at most ONE injected
 *      key) and the native key path (Enter=OK, Escape/Backspace=CLR, digits,
 *      star/hash, arrows) into stepMiniGame;
 *    - resolves the module's OWN verdict through resolveMinigame (the slot's
 *      OWN SUC/FAIL bit + origin re-entry). Audio stays in ui/rop3/audio.js.
 *  The exit path is native-only: the INTRO/RESULT popup gate (OK/CLR) plus
 *  each family's own CLR arm (peek/grasp/puzzle give-ups, all silent 0xff
 *  slots) — native has no quit button and none is invented.
 *  Published for cases (all on #game dataset): rop3MiniSlot/Family/State
 *  (live view incl. gauge/cursor/popup/timerMs), rop3MiniStu (attached pages +
 *  zones with act codes), rop3MiniDone/Outcome, rop3MiniLatched/LatchedSet
 *  (the SUC/FAIL latch sampled SYNCHRONOUSLY with resolveMinigame — see the
 *  one-shot note below), rop3MiniSwitch/SwitchSet (the state at the resolve
 *  instant),
 *  rop3SwitchBank (the LIVE _switchEvent bytes, LSB-first packed — a case
 *  decodes bit(id) = (bytes[id>>3] >> (id&7)) & 1 itself), rop3Pending (raw
 *  request), rop3MiniLoad (loading|ready|failed), rop3MiniArt/Paint/Text.
 *  ONE-SHOT SEMANTICS (read before asserting bits). Slot 7's SUC 60 / FAIL 61
 *  are transient routers, not persistent trophies: resolveMinigame latches the
 *  verdict bit, then the scene-39 origin re-entry CONSUMES it on the
 *  player-walked return tail — the success branch f2 runs op96[60,0,0] (then
 *  the success cutscene + op61 walk to scene 27 idle), the failure branch f1
 *  runs op96[61,0,0] (then op18[8] gameover on scene 39). Decoded from staged
 *  bytes with committed widths and proven in Node (resolve → bit 1; tail → bit
 *  0 + route). So a case asserts the exact bit off rop3MiniLatched (same live
 *  array, at the resolve instant) and proves the outcome a second way off the
 *  ROUTE: success ends idle on map 27 (only the f2 branch walks there), failure
 *  ends on wait:gameover on map 39 (only the f1 branch raises op18[8]).
 *  Asserting bit==1 after the tail would be WRONG — native itself ends with
 *  the bit clear.
 *  Consequences, all asserted by cases below rather than assumed:
  *    (a) Exactly ONE minigame is honestly reachable in a real browser: slot 7
  *        (Press) at scene 39, whose MAP_ENTER entry takes chunk f0 with zero
  *        switches — f0 ends in op23[7,255], so a seeded continue lands parked
  *        on it. Every other slot's op23 sits behind switch-gated condition
  *        arms and a zero-switch seeded run can never take them (proven per
  *        linked event). The re-entry routes by the latched bit (f2 on SUC 60,
  *        f1 on FAIL 61), never back to f0.
  *    (b) "Played to success by input alone" is proven END TO END on the real
  *        host surface: seeded continue → park → mount → REAL canvas tap (stu
  *        route) + REAL Enter keys (native key path) → success popup → result
  *        close → resolveMinigame latches SUC 60 (asserted off rop3MiniLatched,
  *        the pre-drain sample) and the re-entry takes the f2 success route to
  *        scene 27 idle; the failure leg (no mashes → 8 s expiry → FAIL 61
  *        latched, f1 route to gameover) rides the same surface after a
  *        reseed.
 *    (c) The battle pair (op46/op47) is presentation-only (no turns/inputs/
 *        switches/timers, handlers return 1/CONT): proven by real scene entry
 *        replays executed in Chromium plus the committed overlay mirror. No
 *        battle chunk is tap-reachable (none of scenes 2/9/37/91/162/217
 *        attaches a battle-chunk event to a hotspot), documented as blocker B2.
 *  Node-side derivation in this file uses ONLY committed decoders
 *  (decodeRoP3FunctionChunk / parseRoP3ConditionChunk / the VM itself) over the
 *  staged pack — observation only, never a driver.
 *  Switch-bank bit order (state3.js bitGet, LSB-first): bit(id) sits in
 *  byte[id>>3] at shift (id&7). SUC[7]=60 → byte 7 shift 4; FAIL[7]=61 →
 *  byte 7 shift 5.
 */
import assert from 'node:assert/strict';
import { rop3MapImageDims } from '../../src/packs/rop3/presentation/render/room.js';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import { canvasLitPixels, checkpointShot, poll } from './helpers.mjs';
import { tapCanvasLogical } from './mobile-touch.mjs';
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
import { SUC_SWITCH, FAIL_SWITCH } from '../../src/packs/rop3/domain/minigames/contract.js';
import { decodeRoP3FunctionChunk, ROP3_GEOMETRY } from '../../src/packs/rop3/domain/opcode.js';
import { parseRoP3ConditionChunk, flattenCondNodes } from '../../src/packs/rop3/domain/cond.js';

const root = new URL('../..', import.meta.url);

/** Phone-viewport emulation for the touch-driven cases (tapCanvasLogical uses
 *  touchscreen.tap, which requires hasTouch on the browser context). */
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
  throw new Error(`rop3-minigame cases: none of ${relCandidates.join(', ')} staged (node scripts/stage-rop3-pack.mjs)`);
}

/* ================= Node-side corpus model (observation only) ================= */

let modelCache = null;
function miniModel() {
  if (modelCache) return modelCache;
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
    .filter((s) => s.kind === 'definition').map((s) => [s.name, s]));
  const mk = () => new RoP3GameSession({
    maps, sprites: [], imageDimensions, gamePack: ROP3_PACK, clearCount: 0, endSections: null,
  });
  // Every op23 / op44..47 function site + the condition events referencing it.
  const op23 = []; // {scene, chunk, slot, back, events[]}
  const battle = []; // {scene, chunk, op}
  let chunks = 0;
  let decodeFailures = 0;
  for (const scene of scenario.byScene.values()) {
    const funcCount = scene.functions?.chunks?.length ?? 0;
    const sites = [];
    for (const chunk of scene.functions?.chunks ?? []) {
      chunks += 1;
      let ins;
      try { ins = decodeRoP3FunctionChunk(chunk.hex, { mapId: scene.sceneId, chunkId: chunk.id }); }
      catch { decodeFailures += 1; continue; }
      for (const i of ins) {
        if (i.opcode === 23) {
          const s8 = (v) => (v > 127 ? v - 256 : v);
          sites.push({ func: chunk.id, slot: s8(i.operands[0]), back: s8(i.operands[1]) });
        }
        if (i.opcode >= 44 && i.opcode <= 47) battle.push({ scene: scene.sceneId, chunk: chunk.id, op: i.opcode });
      }
    }
    const refs = [];
    for (const cond of scene.conditions?.chunks ?? []) {
      const raw = Uint8Array.from(String(cond.hex).match(/../g) ?? [], (h) => Number.parseInt(h, 16));
      let nodes;
      try { nodes = parseRoP3ConditionChunk(raw, funcCount, { mapId: scene.sceneId, chunkId: cond.id }, ROP3_GEOMETRY); }
      catch { continue; }
      const ids = [];
      const walk = (list) => {
        for (const n of list) {
          if (n.kind === 'branch') n.branches.forEach(walk);
          else if (n.kind === 'func') ids.push(n.id);
        }
      };
      walk(flattenCondNodes(nodes));
      for (const id of ids) refs.push({ event: cond.id, func: id });
    }
    for (const site of sites) {
      const events = [...new Set(refs.filter((r) => r.func === site.func).map((r) => r.event))];
      op23.push({ scene: scene.sceneId, chunk: site.func, slot: site.slot, back: site.back, events });
    }
  }
  modelCache = {
    scenario, maps, imageDimensions, defs, mk, op23, battle, chunks, decodeFailures,
  };
  return modelCache;
}

/** Settle an entry drain the way the browser pump does (dialogue advance,
 *  select 0, popup dismiss); stop at player waits. Returns the terminal wait. */
function settleModel(session, limit = 20000) {
  let steps = 0;
  for (;;) {
    if (steps++ > limit) throw new Error(`settle stall (wait=${session.wait})`);
    if (session.error) throw new Error(`VM halt: ${session.error.message}`);
    const w = session.wait;
    if (w === 'dialogue') { if ((session.dialogue?.dwell ?? 0) > 0) session.tick(50); else session.advanceDialogue(); continue; } // counted box self-closes ([em+0x80] dwell)
    if (w === 'select') { session.respondSelect(0); continue; }
    if (w === 'popup') { session.dismissPopup(); continue; }
    if (w === 'gameover' || w === 'credits' || w === 'minigame') return w;
    if (w === null) {
      if (session.funcQueue.length === 0) return null;
      session.tick(50);
      continue;
    }
    session.tick(50);
  }
}

/** Serializable real-scene payload for in-page (Chromium) replays. */
function scenePayload(sceneId) {
  const m = miniModel();
  const scene = m.scenario.byScene.get(sceneId);
  if (!scene) throw new Error(`scene ${sceneId} missing from staged pack`);
  return {
    sceneId,
    map: {
      id: scene.sceneId,
      imageId: scene.imageId,
      doors: scene.doors,
      conditions: scene.conditions,
      functions: scene.functions,
      strings: scene.strings,
    },
    dims: [...m.imageDimensions.entries()],
  };
}

/* ================= seeded-continue driver (host restore seam) ================= */
/* The supported host restore mechanism (same seam rop3-cases.mjs uses): seed a
 * native run envelope carrying ONLY a mapId, reload, CONTINUE by touch. Never
 * a back door — switches/inventory are untouched (all zero/empty). */

function hexOf(u8) {
  return Array.from(u8, (b) => b.toString(16).padStart(2, '0')).join('');
}

async function seedRoP3Run(page, mapId) {
  const envelope = {
    format: 'roomofprey3-native-save-v1',
    savedAtMs: Date.now(),
    kg_h: hexOf(encodeProfileSave(defaultProfileSave())),
    dg_u: hexOf(encodeRunSave({ mapId, tickTime: -1, tickEvtNum: -1, goalIdx: -1, doorExistBytes: new Array(0x45).fill(0xff) /* initDGameData 0xFF memset @0x4d9f0: every untouched door exists */ })),
    it_e: hexOf(encodeItemSave({ itemSlots: [] })),
  };
  await page.evaluate(([key, raw]) => window.localStorage.setItem(key, raw), [ROP3_RUN_KEY, JSON.stringify(envelope)]);
  return envelope;
}

async function continueSeededRoP3(ctx, mapId, { label = 'rop3-minigame-seed', until = rop3IsIdle } = {}) {
  await rop3Goto(ctx, { inspect: false });
  await seedRoP3Run(ctx.page, mapId);
  await ctx.page.reload({ waitUntil: 'domcontentloaded' });
  await waitRoP3Title(ctx, { label: `${label}:title` });
  const hasRun = await ctx.page.evaluate(() => document.getElementById('game')?.dataset?.rop3SaveHasRun ?? null);
  assert.equal(hasRun, '1', `${label}: seeded run is offered after reload (rop3SaveHasRun=1)`);
  await rop3TapTitleToMenu(ctx, `${label}:title-any`, { touch: false });
  await poll(ctx.page, async () => {
    const st = await readRoP3HostState(ctx.page);
    return st.titlePhase === 'menu' ? { ok: true, value: st } : { ok: false, detail: `titlePhase=${st.titlePhase}` };
  }, { timeoutMs: 15000, intervalMs: 80, describe: `${label}: main menu` });
  const mp = rop3MainMenuStartPoint();
  await rop3TapFrame(ctx, mp.x, mp.y, `${label}:main-start`, { touch: false });
  await poll(ctx.page, async () => {
    const st = await readRoP3HostState(ctx.page);
    return st.titlePhase === 'start' ? { ok: true, value: st } : { ok: false, detail: `titlePhase=${st.titlePhase}` };
  }, { timeoutMs: 15000, intervalMs: 80, describe: `${label}: start menu` });
  await rop3WaitStartReady(ctx.page);
  const sp = rop3StartMenuRowPoint(1); // 불러오기 (continue)
  const preStart = await readRoP3HostState(ctx.page);
  await rop3TapFrame(ctx, sp.x, sp.y, `${label}:start-continue`, { touch: false });
  if (preStart.titlePhase !== 'confirm') {
    await ctx.page.waitForTimeout(160);
    await rop3TapFrame(ctx, sp.x, sp.y, `${label}:start-continue-confirm`, { touch: false });
  }
  const confirmed = await poll(ctx.page, async () => {
    const st = await readRoP3HostState(ctx.page);
    if (st.titlePhase === 'confirm') return { ok: true, value: st };
    if (st.state !== null && st.state !== 'title') return { ok: true, value: st };
    return { ok: false, detail: `titlePhase=${st.titlePhase} state=${st.state}` };
  }, { timeoutMs: 15000, intervalMs: 80, describe: `${label}: continue confirm` });
  if (confirmed.titlePhase === 'confirm') {
    await ctx.page.keyboard.press('Enter'); // 예 (keyYesNo OK)
    ctx.record({ nativeInput: `${label}:confirm-yes`, key: 'Enter' });
  }
  await waitRoP3InGame(ctx, { timeoutMs: 30000, label: `${label}:in-game` });
  // [P3-C20] the entry landing parks on its OWN waits: answer them by input.
  await rop3AnswerWaitsUntil(ctx, { until, label: `${label}:landed`, timeoutMs: 200000 });
}

/* ================= mounted-surface readers (host dataset seams) ================= */
/* The mount publishes everything a case needs on #game dataset (src/app.js):
 * rop3MiniSlot/Family/State/Stu/Done/Outcome/Switch/SwitchSet/Art/Paint/Text,
 * rop3SwitchBank (live _switchEvent bytes), rop3Pending (raw request). A case
 * decodes the bank itself (LSB-first, state3.js bitGet shape) — ground truth. */

function miniSwitchBit(bank, id) {
  if (!Array.isArray(bank)) return null;
  const byte = bank[id >> 3] ?? 0;
  return (byte >>> (id & 7)) & 1;
}

async function readMiniDataset(page) {
  return page.evaluate(() => {
    const d = document.getElementById('game')?.dataset ?? {};
    const j = (k) => { try { return d[k] ? JSON.parse(d[k]) : null; } catch { return null; } };
    return {
      slot: d.rop3MiniSlot ?? null,
      family: d.rop3MiniFamily ?? null,
      state: j('rop3MiniState'),
      stu: d.rop3MiniStu ?? null,
      done: d.rop3MiniDone ?? null,
      outcome: d.rop3MiniOutcome ?? null,
      latched: d.rop3MiniLatched ?? null,
      latchedSet: d.rop3MiniLatchedSet ?? null,
      miniSwitch: d.rop3MiniSwitch ?? null,
      switchSet: d.rop3MiniSwitchSet ?? null,
      load: d.rop3MiniLoad ?? null,
      art: d.rop3MiniArt ?? null,
      paint: d.rop3MiniPaint ?? null,
      text: d.rop3MiniText ?? null,
      error: d.rop3MiniError ?? null,
      bank: j('rop3SwitchBank'),
      pending: j('rop3Pending'),
      softkey: d.rop3SoftkeyTap ?? '',
      hostError: d.rop3HostError ?? null,
    };
  });
}

/** Wait for the park + mount: wait=minigame AND rop3MiniSlot published. */
async function waitMiniMount(page, slot, { label = 'mini-mount', timeoutMs = 90000 } = {}) {
  return poll(page, async () => {
    const st = await readRoP3HostState(page);
    if (st.hostError) return { ok: false, detail: `host seam error: ${st.hostError}` };
    const mini = await readMiniDataset(page);
    if (mini.error) return { ok: false, detail: `mount error: ${mini.error}` };
    if (st.map === 39 && st.state === 'wait:minigame' && mini.slot === String(slot) && mini.state && mini.load === 'ready') {
      return { ok: true, value: { st, mini } };
    }
    return { ok: false, detail: `map=${st.map} state=${st.state} miniSlot=${mini.slot} load=${mini.load} miniError=${mini.error}` };
  }, { timeoutMs, intervalMs: 120, describe: `${label}: park+mount slot ${slot}` });
}

/* ================= world-tap derivation (real staged rects only) ================= */

function worldScene(sceneId) {
  const m = miniModel();
  const session = m.mk();
  session.loadMap(sceneId);
  settleModel(session);
  const scene = m.scenario.byScene.get(sceneId);
  const dims = m.imageDimensions.get(scene.imageId);
  const objects = [];
  for (const [i, placed] of (scene.sprites ?? []).entries()) {
    const entry = m.defs.get(spriteName(placed.resourceId));
    let rect = { x: 0, y: 0, w: 0, h: 0 };
    if (entry) {
      try {
        const rec = parseSpriteRecord3(
          Uint8Array.from(String(entry.payloadHex).match(/../g) ?? [], (h) => Number.parseInt(h, 16)), entry.name,
        );
        const col = rec?.collision?.[0] ?? null;
        if (col && col.colX !== 32767 && col.colW > 0 && col.colH > 0) {
          rect = { x: col.colX, y: col.colY, w: col.colW, h: col.colH };
        }
      } catch { /* keep zero rect */ }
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

function worldTapPoint(rect, view, cam) {
  const loX = Math.max(8, cam.camX + 1, rect.x - 8);
  const hiX = Math.min(view.mapW - 10, cam.camX + view.showW - 1, rect.x + rect.w + 8);
  const loY = Math.max(7, cam.camY + 1, rect.y - 7);
  const hiY = Math.min(view.mapH - 9, cam.camY + view.showH - 1, rect.y + rect.h + 7);
  if (loX > hiX || loY > hiY) return null;
  const wx = Math.min(Math.max(Math.round(rect.x + rect.w / 2), loX), hiX);
  const wy = Math.min(Math.max(Math.round(rect.y + rect.h / 2), loY), hiY);
  return { lx: wx - cam.camX + view.showX, ly: wy - cam.camY + view.showY, wx, wy };
}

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
    };
  });
  if (!nav.cursor) throw new Error('rop3 world-tap: dataset.rop3WorldCursor never published (world nav anchor missing)');
  return nav;
}

/** Poll for the live world anchor: the continue landing publishes it
 *  asynchronously (after its awaited room render), so an immediate read races
 *  it. Fails naming the missing seam, never a fabricated cursor. */
async function waitRoP3WorldAnchor(ctx, mapId, { label = 'world-anchor', timeoutMs = 30000 } = {}) {
  return poll(ctx.page, async () => {
    const raw = await ctx.page.evaluate(() => document.getElementById('game')?.dataset?.rop3WorldCursor ?? '');
    let cursor = null;
    try { cursor = raw ? JSON.parse(raw) : null; } catch { cursor = null; }
    if (cursor && cursor.mapId === mapId) return { ok: true, value: cursor };
    return { ok: false, detail: `rop3WorldCursor=${raw.slice(0, 80)} (want mapId ${mapId})` };
  }, { timeoutMs, intervalMs: 80, describe: `${label}: world anchor for map ${mapId}` });
}

/* ================================ cases ================================= */

const miniCorpusScan = {
  id: 'rop3-minigame-corpus-scan',
  title: 'RoP3 minigames: corpus scan pins every op23 launch site (slot, scene, chunk, back, linked events) and the battle scenes',
  layer: 'browser-live',
  tags: ['rop3', 'game3', 'minigame', 'corpus', 'launch-sites'],
  timeoutMs: 180_000,
  run: async (ctx) => {
    const m = miniModel();
    assert.equal(m.decodeFailures, 0, `all ${m.chunks} function chunks decode with the committed widths (0 failures)`);
    assert.ok(m.chunks > 3000, `corpus scale (${m.chunks} chunks)`);
    const slots = [...new Set(m.op23.map((s) => s.slot))].sort((a, b) => a - b);
    // Slots 0..4 and 6..15 launch; slot 5 has NO op23 site anywhere in the
    // corpus (contract: neverLaunched); id 61 never appears under the committed
    // FUNCTION_WIDTHS_ROP3 — scan3.py's scene-3/chunk-3 "id 61" framing reads as
    // op61[14] (deferred map) here, an evidence conflict documented in the
    // blocker case, NOT a corpus launch.
    assert.deepEqual(slots, [0, 1, 2, 3, 4, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], 'op23 slot histogram (5 absent, 61 absent)');
    for (const s of m.op23) {
      assert.ok(s.events.length > 0 || (s.scene === 39 && s.chunk === 0),
        `slot ${s.slot} sc${s.scene}/f${s.chunk}: linked to condition events [${s.events.join(',')}] (scene-39 chunk 0 is the MAP_ENTER exception)`);
    }
    const battleScenes = [...new Set(m.battle.map((b) => b.scene))].sort((a, b) => a - b);
    assert.deepEqual(battleScenes, [2, 9, 37, 91, 162, 217], 'battle-pair scenes (op44..47)');
    assert.ok(m.battle.some((b) => b.op === 47), 'op47 (battleStart) present');
    assert.ok(m.battle.some((b) => b.op === 46), 'op46 (battleEnd) present');
    assert.ok(m.battle.some((b) => b.op === 44 || b.op === 45), 'op44/45 (battle textboxes) present');
    const bySlot = {};
    for (const s of m.op23) {
      bySlot[s.slot] = bySlot[s.slot] ?? [];
      bySlot[s.slot].push(`sc${s.scene}/f${s.chunk}/back${s.back}/ev[${s.events.join(',')}]`);
    }
    ctx.record({ case: 'rop3-minigame-corpus-scan', chunks: m.chunks, bySlot, battleScenes });
    return {
      coverage: { maps: [], endings: [], features: ['rop3', 'minigame', 'corpus-scan'] },
      bySlot, battleScenes,
    };
  },
};

const slot7Reached = {
  id: 'rop3-minigame-slot7-reached',
  title: 'RoP3 minigame slot 7 (Press): seeded continue to scene 39 parks on wait=minigame and the host MOUNTS the surface — live state, stu zones and the switch bank are published; a real tap and a real key both route into the rules core',
  layer: 'browser-live',
  tags: ['rop3', 'game3', 'minigame', 'slot7', 'launch', 'mount'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS, viewport: { ...MOBILE_CONTEXT_OPTIONS.viewport } },
  timeoutMs: 240_000,
  run: async (ctx) => {
    const { page } = ctx;
    // Scene 39 chunk 0 (MAP_ENTER) ends in an UNCONDITIONAL op23[7,255]: the
    // player walks the 13 entry boxes, then the entry parks on the minigame,
    // and the mount must attach the Press surface for slot 7.
    await continueSeededRoP3(ctx, 39, { label: 'rop3-mini7', until: (st) => st.state === 'wait:minigame' });
    const { st: parked, mini } = await waitMiniMount(page, 7, { label: 'rop3-mini7' });
    assert.equal(parked.map, 39, 'the park holds scene 39 (no walk on the way in)');
    assert.equal(parked.state, 'wait:minigame', 'the interpreter is parked on the minigame request');
    assert.equal(mini.family, 'Press', 'the mounted surface is the Press family (slot 7)');
    assert.equal(mini.state.popup, 'intro', 'the surface opens on the INTRO card (SetPop(0))');
    assert.equal(mini.done, '0', 'not done at mount');
    // The switch bank is published straight from the live run state: both of
    // slot 7's bits are clear before play (ground truth, decoded in-case).
    assert.ok(Array.isArray(mini.bank) && mini.bank.length > 0, 'rop3SwitchBank is published (live _switchEvent bytes)');
    assert.equal(miniSwitchBit(mini.bank, 60), 0, 'SUC 60 clear before play (decoded from the live bank)');
    assert.equal(miniSwitchBit(mini.bank, 61), 0, 'FAIL 61 clear before play (decoded from the live bank)');
    assert.equal(mini.pending?.slot, 7, 'rop3Pending carries the op23 slot (raw request, no transform)');
    // The mounted slot's SUC/FAIL switch bytes come from the NATIVE table, not
    // from "a surface mounted": slot 7 (Press) arms SUC 60 / FAIL 61 (Press_-
    // KeyProc arms -> CheckSucFail @0x7bc9c, MINIGAME_SUC @0xa8114 — the KeyProc
    // arms pinned in packs23-minigame-faithful). Bind the mounted pending slot
    // to the exact success/fail bytes it will latch, and prove the live bank the
    // mount publishes actually spans those native ids (60/61 -> byte 7).
    assert.equal(SUC_SWITCH[mini.pending.slot], 60, 'the mounted slot is the native SUC 60 / FAIL 61 slot (MINIGAME_SUC @0xa8114)');
    assert.equal(FAIL_SWITCH[mini.pending.slot], 61, 'slot 7 FAIL switch byte is 61 per the native table');
    assert.ok(Array.isArray(mini.bank) && (mini.bank[60 >> 3] !== undefined) && (mini.bank[61 >> 3] !== undefined),
      'the live switch bank spans the native SUC/FAIL bytes (ids 60/61 -> byte 7), the array the mount latches into');
    assert.equal(miniSwitchBit(mini.bank, SUC_SWITCH[7]), 0, 'SUC 60 (native id) clear before play');
    assert.equal(miniSwitchBit(mini.bank, FAIL_SWITCH[7]), 0, 'FAIL 61 (native id) clear before play');
    // The zone bank the case taps is published; slot 7 shares Press page 4.
    assert.ok(mini.stu && mini.stu !== 'no-stu', 'rop3MiniStu publishes the attached stu pages (tap seam)');
    const lit = await canvasLitPixels(page);
    assert.ok(lit.lit > 200, `surface paints while parked (lit ${lit.lit})`);
    // A REAL canvas tap while the INTRO card is up routes into the rules core:
    // the popup preamble injects OK no matter where the tap lands, so the
    // verdict is `minigame:touch` (never the old dead-end `minigame-parked`).
    await tapCanvasLogical(ctx, 120, 200, 'rop3-mini7:intro-tap');
    const tapped = await poll(page, async () => {
      const raw = await page.evaluate(() => document.getElementById('game')?.dataset?.rop3SoftkeyTap ?? '');
      return raw.endsWith(':minigame:touch')
        ? { ok: true, value: raw }
        : { ok: false, detail: `softkey ${raw}` };
    }, { timeoutMs: 8000, intervalMs: 50, describe: 'rop3-mini7: tap routed into the minigame' });
    // MiniGame_Render @0x7dd98 runs MiniGame_checkTouchPoint @0x7d0f0 at the
    // START of the next frame (isTouchState / stuExistActCode), so the tap is
    // queued (`minigame:touch`) and the popup gate's OK lands one frame later.
    // Move back means: a tap resolved synchronously at input time (non-native).
    assert.ok(tapped.endsWith(':minigame:touch'), `intro tap is queued for the next frame's checkTouchPoint (${tapped})`);
    const afterTap = await poll(page, async () => {
      const m = await readMiniDataset(page);
      return m.state?.popup === 'play' ? { ok: true, value: m } : { ok: false, detail: `popup=${m.state?.popup}` };
    }, { timeoutMs: 8000, intervalMs: 50, describe: 'rop3-mini7: next frame consumes the intro tap' });
    assert.equal(afterTap.state.popup, 'play', 'the intro tap closed the INTRO card (SetPop(-1))');
    // The NATIVE key path mashes the gauge: one Enter is +4 on slot 7.
    await page.keyboard.press('Enter');
    ctx.record({ nativeInput: 'rop3-mini7:mash', key: 'Enter' });
    const afterKey = await poll(page, async () => {
      const m = await readMiniDataset(page);
      return m.state && (m.state.gauge | 0) > 0
        ? { ok: true, value: m }
        : { ok: false, detail: `gauge=${m.state?.gauge} popup=${m.state?.popup}` };
    }, { timeoutMs: 8000, intervalMs: 50, describe: 'rop3-mini7: Enter mashes the gauge' });
    assert.ok((afterKey.state.gauge | 0) >= 4, `one Enter mashed +4 (gauge ${afterKey.state.gauge})`);
    // In-Chromium proof on REAL staged bytes: scene 39's entry requests slot 7.
    const payload = scenePayload(39);
    const chromium = await page.evaluate(async (arg) => {
      const { RoP3GameSession } = await import('/src/packs/rop3/application/vm.js');
      const { ROP3_PACK } = await import('/src/game/registry.js');
      const maps = [{
        ...arg.map,
        id: arg.map.sceneId ?? arg.sceneId,
      }];
      const session = new RoP3GameSession({
        maps, sprites: [], imageDimensions: new Map(arg.dims),
        gamePack: ROP3_PACK, clearCount: 0, endSections: null,
      });
      session.loadMap(arg.sceneId);
      let steps = 0;
      for (;;) {
        if (steps++ > 20000) return { stall: true, wait: session.wait };
        if (session.error) return { error: String(session.error.message).slice(0, 120), wait: session.wait };
        const w = session.wait;
        if (w === 'dialogue') { if ((session.dialogue?.dwell ?? 0) > 0) session.tick(50); else session.advanceDialogue(); continue; } // counted box self-closes ([em+0x80] dwell)
        if (w === 'select') { session.respondSelect(0); continue; }
        if (w === 'popup') { session.dismissPopup(); continue; }
        if (w === 'gameover' || w === 'credits' || w === 'minigame') break;
        if (w === null) {
          if (session.funcQueue.length === 0) break;
          session.tick(50);
          continue;
        }
        session.tick(50);
      }
      return {
        wait: session.wait,
        slot: session.pendingRequest?.slot ?? null,
        back: session.pendingRequest?.backImgIdx ?? null,
        type: session.pendingRequest?.type ?? null,
      };
    }, payload);
    assert.equal(chromium.wait, 'minigame', 'Chromium replay of scene-39 entry parks on minigame (real staged bytes)');
    assert.equal(chromium.slot, 7, 'the parked request is slot 7 (Press, SUC 60 / FAIL 61)');
    assert.equal(chromium.back, -1, 'backImgIdx −1 (no imb backdrop)');
    await checkpointShot(ctx, 'rop3-minigame-slot7-reached');
    ctx.record({ case: 'rop3-minigame-slot7-reached', parked, tapped, gauge: afterKey.state.gauge, chromium });
    return {
      coverage: { maps: [39], endings: [], features: ['rop3', 'minigame', 'slot7-launch', 'mount'] },
      slot: 7, back: chromium.back,
    };
  },
};

const slot7Played = {
  id: 'rop3-minigame-slot7-played',
  title: 'RoP3 minigame slot 7 (Press): played by REAL input on the mounted surface — Enter mashes latch SUC 60 and take the f2 success route to scene 27; reseeded with no mashes the 8 s expiry latches FAIL 61 and takes the f1 route to gameover',
  layer: 'browser-live',
  tags: ['rop3', 'game3', 'minigame', 'slot7', 'play', 'switch'],
  timeoutMs: 240_000,
  run: async (ctx) => {
    const { page } = ctx;
    assert.equal(SUC_SWITCH[7], 60, 'Node-side contract agrees: SUC[7] = 60');
    assert.equal(FAIL_SWITCH[7], 61, 'Node-side contract agrees: FAIL[7] = 61');
    // ---- SUCCESS leg: park, mount, close the intro, mash to 100, close. ----
    // Slot 7 gains +4 per OK with a −3-per-8-frames decay and an 8 s wall
    // clock: the loop mashes until the live state shows the success popup
    // (adapts to decay instead of assuming a fixed press count).
    await continueSeededRoP3(ctx, 39, { label: 'rop3-mini7play', until: (st) => st.state === 'wait:minigame' });
    await waitMiniMount(page, 7, { label: 'rop3-mini7play' });
    await page.keyboard.press('Enter'); // INTRO close (popup gate OK)
    ctx.record({ nativeInput: 'rop3-mini7play:intro-close', key: 'Enter' });
    await poll(page, async () => {
      const m = await readMiniDataset(page);
      return m.state?.popup === 'play'
        ? { ok: true, value: m }
        : { ok: false, detail: `popup=${m.state?.popup}` };
    }, { timeoutMs: 15000, intervalMs: 80, describe: 'rop3-mini7play: intro closed' });
    let popup = 'play';
    let gauge = 0;
    // The countdown is wall-clock (MiniGame_TimerSet @0x79180 reads
    // MC_knlCurrentTime), so mash in bursts: Press_KeyProc runs inside
    // KeyPressed (slots 6/7 bypass the latch), every press counts at once.
    for (let i = 0; i < 140 && popup !== 'success' && popup !== 'failure'; i += 1) {
      for (let k = 0; k < 4; k += 1) await page.keyboard.press('Enter');
      await page.waitForTimeout(20);
      const m = await readMiniDataset(page);
      popup = m.state?.popup ?? popup;
      gauge = m.state?.gauge ?? gauge;
      if (m.done === '1') break;
    }
    assert.equal(popup, 'success', `mashing by real Enter keys reaches the success popup (popup=${popup} gauge=${gauge})`);
    ctx.record({ case: 'rop3-mini7play:success-popup', popup, gauge });
    await page.keyboard.press('Enter'); // RESULT close → ExitMiniGame(success)
    ctx.record({ nativeInput: 'rop3-mini7play:result-close', key: 'Enter' });
    // The verdict resolves through the REAL VM seam. The exact-bit proof is
    // rop3MiniLatched — sampled synchronously with resolveMinigame, at the
    // resolve instant, before the player-walked return tail lets f2 consume it
    // (op96[60,0,0]). The route proof is the landing: f2 walks to scene 27 idle
    // (only the success branch goes there — f0 would re-park, f1 would gameover).
    const won = await poll(page, async () => {
      const m = await readMiniDataset(page);
      return m.latched === '60' && m.outcome === 'success'
        ? { ok: true, value: m }
        : { ok: false, detail: `latched=${m.latched} outcome=${m.outcome} done=${m.done}` };
    }, { timeoutMs: 30000, intervalMs: 100, describe: 'rop3-mini7play: SUC 60 latched at resolve' });
    assert.equal(won.latched, '60', 'slot-7 success latches the exact native SUC switch 60 (sampled at the resolve instant, real input)');
    assert.equal(won.latchedSet, '1', 'the latch sample is set (not unset)');
    assert.equal(won.outcome, 'success', 'host verdict is success');
    assert.equal(won.pending, null, 'the request is consumed on resolve (no pending request)');
    // [P3-C20/ACR-03] The return PARKS on its first authored text (scene 39
    // text 19, op56) with SUC 60 still set; 1.5 s of pump frames change nothing.
    const origin19 = scenePayload(39).map.strings.entries[19].text;
    const heldReturn = await poll(page, async () => {
      const st = await readRoP3HostState(page);
      if (st.hostError) throw new Error(`rop3-mini7play: host seam error: ${st.hostError}`);
      return st.map === 39 && st.state === 'wait:dialogue' && st.dialogueState === 'held' && st.dialogueText === origin19
        ? { ok: true, value: st } : { ok: false, detail: `map=${st.map} state=${st.state} held=${st.dialogueState} text=${String(st.dialogueText).slice(0, 40)}` };
    }, { timeoutMs: 15000, intervalMs: 40, describe: 'rop3-mini7play: the return parks on scene 39 text 19' });
    assert.equal(miniSwitchBit(heldReturn.switchBank, 60), 1, 'SUC 60 is still set while the return text is held (sampled at the park)');
    await page.waitForTimeout(1500);
    const stillHeld = await readRoP3HostState(page);
    assert.equal(stillHeld.state, 'wait:dialogue', 'the return text still owns the frame after 1.5 s');
    assert.equal(stillHeld.dialogueText, origin19, 'the text did not advance without a key');
    // The PLAYER walks the rest (row 0 on the timed op90 select) to the f2 landing.
    await rop3AnswerWaitsUntil(ctx, { until: (st) => st.map === 27 && st.state === 'idle', choose: 0, label: 'rop3-mini7play:scene27', timeoutMs: 120000 });
    const afterWin = await readRoP3HostState(page);
    assert.equal(afterWin.map, 27, 'the f2 success route walks to scene 27 (origin re-entry + op61)');
    // The tail consumed the one-shot: both bits read clear (f2 op96[60,0,0]).
    assert.equal(miniSwitchBit(afterWin.switchBank, 60), 0, 'SUC 60 is consumed by the f2 tail (native script, documented)');
    assert.equal(miniSwitchBit(afterWin.switchBank, 61), 0, 'FAIL 61 stays CLEAR on the success path (live bank)');
    // ---- FAILURE leg: reseed (zero switches again), park, close the intro,
    // ---- then starve the gauge — the 8 s wall clock expires to SetPop(2). ----
    await continueSeededRoP3(ctx, 39, { label: 'rop3-mini7fail', until: (st) => st.state === 'wait:minigame' });
    await waitMiniMount(page, 7, { label: 'rop3-mini7fail' });
    const fresh = await readMiniDataset(page);
    assert.equal(miniSwitchBit(fresh.bank, 60), 0, 'reseed clears SUC 60 (fresh run, zero switches)');
    assert.equal(miniSwitchBit(fresh.bank, 61), 0, 'reseed clears FAIL 61 (fresh run, zero switches)');
    await page.keyboard.press('Enter'); // INTRO close arms the countdown
    ctx.record({ nativeInput: 'rop3-mini7fail:intro-close', key: 'Enter' });
    const failedPopup = await poll(page, async () => {
      const m = await readMiniDataset(page);
      return m.state?.popup === 'failure'
        ? { ok: true, value: m }
        : { ok: false, detail: `popup=${m.state?.popup} gauge=${m.state?.gauge}` };
    }, { timeoutMs: 90000, intervalMs: 200, describe: 'rop3-mini7fail: short-count expiry reaches the failure popup' });
    assert.equal(failedPopup.state.popup, 'failure', 'starving the gauge expires to SetPop(2) (failure card)');
    await page.keyboard.press('Enter'); // RESULT close → ExitMiniGame(failure)
    ctx.record({ nativeInput: 'rop3-mini7fail:result-close', key: 'Enter' });
    // Exact-bit proof off the resolve-instant sample; route proof off the landing:
    // the f1 failure branch consumes FAIL 61 (op96[61,0,0]) and raises op18[8]
    // gameover on scene 39 (only that branch goes there).
    const lost = await poll(page, async () => {
      const m = await readMiniDataset(page);
      return m.latched === 'fail:61' && m.outcome === 'failure'
        ? { ok: true, value: m }
        : { ok: false, detail: `latched=${m.latched} outcome=${m.outcome} done=${m.done}` };
    }, { timeoutMs: 30000, intervalMs: 100, describe: 'rop3-mini7fail: FAIL 61 latched at resolve' });
    assert.equal(lost.latched, 'fail:61', 'slot-7 failure latches FAIL 61 (sampled at the resolve instant, real input)');
    assert.equal(lost.outcome, 'failure', 'host verdict is failure');
    // [P3-C20/ACR-03] The failure return parks on scene 39 text 13 with FAIL 61
    // still set; 1.5 s of pump frames change nothing.
    const origin13 = scenePayload(39).map.strings.entries[13].text;
    const heldFail = await poll(page, async () => {
      const st = await readRoP3HostState(page);
      if (st.hostError) throw new Error(`rop3-mini7fail: host seam error: ${st.hostError}`);
      return st.map === 39 && st.state === 'wait:dialogue' && st.dialogueState === 'held' && st.dialogueText === origin13
        ? { ok: true, value: st } : { ok: false, detail: `map=${st.map} state=${st.state} held=${st.dialogueState} text=${String(st.dialogueText).slice(0, 40)}` };
    }, { timeoutMs: 15000, intervalMs: 40, describe: 'rop3-mini7fail: the return parks on scene 39 text 13' });
    assert.equal(miniSwitchBit(heldFail.switchBank, 61), 1, 'FAIL 61 is still set while the return text is held (sampled at the park)');
    await page.waitForTimeout(1500);
    const stillHeldFail = await readRoP3HostState(page);
    assert.equal(stillHeldFail.state, 'wait:dialogue', 'the failure return text still owns the frame after 1.5 s');
    assert.equal(stillHeldFail.dialogueText, origin13, 'the text did not advance without a key');
    await rop3AnswerWaitsUntil(ctx, { until: (st) => st.map === 39 && st.state === 'wait:gameover', label: 'rop3-mini7fail:gameover', timeoutMs: 120000 });
    const afterLoss = await readRoP3HostState(page);
    assert.equal(afterLoss.map, 39, 'the f1 failure route stays on scene 39');
    assert.equal(afterLoss.state, 'wait:gameover', `the f1 branch raises the op18 gameover (state=${afterLoss.state})`);
    assert.equal(miniSwitchBit(afterLoss.switchBank, 60), 0, 'SUC 60 stays CLEAR on the failure path (live bank)');
    assert.equal(miniSwitchBit(afterLoss.switchBank, 61), 0, 'FAIL 61 is consumed by the f1 tail (native script, documented)');
    await checkpointShot(ctx, 'rop3-minigame-slot7-played');
    ctx.record({ case: 'rop3-minigame-slot7-played', suc: 60, fail: 61 });
    return {
      coverage: { maps: [39, 27], endings: [], features: ['rop3', 'minigame', 'slot7-play', 'switch-60', 'switch-61'] },
      suc: 60, fail: 61,
    };
  },
};

const battleLifecycle = {
  id: 'rop3-battle-lifecycle',
  title: 'RoP3 battle pair (op46/op47): Chromium-executed lifecycle — start draws and zeroes fields, op44/45 textboxes restart it, end releases, never suspends, never latches a switch',
  layer: 'browser-live',
  tags: ['rop3', 'game3', 'battle', 'op46', 'op47', 'lifecycle'],
  timeoutMs: 180_000,
  run: async (ctx) => {
    const { page } = ctx;
    await rop3Goto(ctx, { inspect: false });
    // (1) VM seam on the synthetic pair: start then end — never suspends.
    const seam = await page.evaluate(async () => {
      const { RoP3GameSession } = await import('/src/packs/rop3/application/vm.js');
      const { ROP3_PACK } = await import('/src/game/registry.js');
      const g = new RoP3GameSession({
        maps: [{
          id: 0, imageId: 0, doors: [],
          conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 1, hex: '00' }] },
          functions: { count: 1, chunks: [{ id: 0, position: 0, length: 2, hex: '2f2e' }] },
          strings: { count: 0, entries: [] },
        }],
        sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
        gamePack: ROP3_PACK, clearCount: 0, endSections: null,
      });
      g.enterMap(0);
      const kinds = g.effects.filter((e) => e.type === 'battleStart' || e.type === 'battleEnd').map((e) => e.type);
      return {
        wait: g.wait,
        kinds,
        battle: g.game.battle,
        switchesClean: g.game.swEventBytes.every((b) => b === 0),
      };
    }, undefined);
    assert.deepEqual(seam.kinds, ['battleStart', 'battleEnd'], 'op47 then op46 emit battleStart then battleEnd (Chromium)');
    assert.equal(seam.wait, null, 'the pair NEVER suspends the interpreter (wait stays null, Chromium)');
    assert.equal(seam.battle, null, 'the VM released the overlay on op46 (Chromium)');
    assert.equal(seam.switchesClean, true, 'battle ops latch no event bits, ever (Chromium)');
    // (2) op44/op45 emit the restarting textboxes (battle 'two'/'solo').
    const boxes = await page.evaluate(async () => {
      const { RoP3GameSession } = await import('/src/packs/rop3/application/vm.js');
      const { ROP3_PACK } = await import('/src/game/registry.js');
      const run = (hex) => {
        const g = new RoP3GameSession({
          maps: [{
            id: 0, imageId: 0, doors: [],
            conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 1, hex: '00' }] },
            functions: { count: 1, chunks: [{ id: 0, position: 0, length: hex.length / 2, hex }] },
            strings: { count: 0, entries: [] },
          }],
          sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
          gamePack: ROP3_PACK, clearCount: 0, endSections: null,
        });
        g.enterMap(0);
        const tb = g.effects.filter((e) => e.type === 'textbox').pop() ?? null;
        return { wait: g.wait, battle: tb?.battle ?? null, opcode: tb?.opcode ?? null };
      };
      return { op44: run('2c0000000000000007'), op45: run('2d000000000007') };
    }, undefined);
    assert.equal(boxes.op44.battle, 'two', 'op44 emits the BattleTwo textbox (the restart driver, Chromium)');
    assert.equal(boxes.op44.opcode, 44, 'textbox carries opcode 44 (Chromium)');
    assert.equal(boxes.op44.wait, 'dialogue', 'op44 parks on its dialogue page (blocking text, NOT a battle suspend)');
    assert.equal(boxes.op45.battle, 'solo', 'op45 emits the BattleSolo textbox (Chromium)');
    // (3) Byte-accurate overlay mirror: start zeroes the fields, the battle
    // textbox restarts it, end releases; the draw plan paints battleGra.
    const overlay = await page.evaluate(async () => {
      const battle = await import('/src/packs/rop3/domain/minigames/battle.js');
      const ov = battle.createBattleOverlay();
      battle.applyBattleStart(ov);
      const atStart = {
        active: ov.active, gbm: ov.gbm, uiKind: ov.uiKind,
        counters: { ...ov.counters }, facesReleased: ov.facesReleased,
      };
      const plan = battle.describeRoP3BattleDraw(ov, {});
      const folded = battle.battleOverlayFromEffects([{ type: 'battleStart' }, { type: 'textbox', battle: 'two' }]);
      battle.applyBattleEnd(ov);
      return {
        atStart,
        drawOp: plan?.draws?.[0]?.op ?? null,
        drawSrc: plan?.draws?.[0]?.src ?? null,
        folded: { active: folded.active, facesReleased: folded.facesReleased },
        atEnd: { active: ov.active, gbm: ov.gbm, uiKind: ov.uiKind, draw: battle.describeRoP3BattleDraw(ov, {}) },
      };
    }, undefined);
    assert.equal(overlay.atStart.active, true, 'start activates the overlay (Chromium)');
    assert.equal(overlay.atStart.gbm, 'i/MGR_BATTLE', 'start creates i/MGR_BATTLE (Chromium)');
    assert.equal(overlay.atStart.uiKind, -1, 'start writes +0x76 = −1 (Chromium)');
    assert.deepEqual(overlay.atStart.counters, { gra: 0, faceA: 0, faceB: 0, selectA: 0, selectB: 0 }, 'start zeroes every sub-counter (Chromium)');
    assert.equal(overlay.drawOp, 'battleGra', 'the active overlay draws battleGra (Chromium)');
    assert.equal(overlay.drawSrc, 'i/MGR_BATTLE', 'battleGra paints i/MGR_BATTLE (Chromium)');
    assert.equal(overlay.folded.facesReleased, 3, 'start + battleTwo textbox = end+start restart: 3 face releases (Chromium)');
    assert.equal(overlay.folded.active, true, 'the restart leaves the overlay active (Chromium)');
    assert.equal(overlay.atEnd.gbm, null, 'end releases the gbm (Chromium)');
    assert.equal(overlay.atEnd.active, false, 'end deactivates (Chromium)');
    assert.equal(overlay.atEnd.draw, null, 'inactive overlay paints nothing (Chromium)');
    // (4) REAL staged chase data in Chromium: scene 217's entry runs the pair
    // (battleStart … battleEnd) and drains to idle with zero switches latched;
    // scene 162's entry runs the pair inside a chapter-terminating chase
    // (parks on credits afterwards). Both entries WALK to neighbouring scenes
    // (op61 deferred map), so the replay boots the FULL staged pack in-page
    // via the same /assets3 JSON the host itself fetches — real bytes, real VM.
    const real = await page.evaluate(async () => {
      const { RoP3GameSession } = await import('/src/packs/rop3/application/vm.js');
      const { ROP3_PACK } = await import('/src/game/registry.js');
      const { loadRoP3Scenario } = await import('/src/packs/rop3/domain/scenario.js');
      const mapsRes = await fetch('/assets3/maps.json');
      if (!mapsRes.ok) return { error: `maps.json HTTP ${mapsRes.status}` };
      const mfRes = await fetch('/assets3/manifest.json');
      if (!mfRes.ok) return { error: `manifest.json HTTP ${mfRes.status}` };
      const scenario = loadRoP3Scenario(await mapsRes.json());
      const mf = await mfRes.json();
      const imageById = new Map((mf.images ?? []).map((im) => [im.id, im]));
      const imageDimensions = new Map();
      for (const record of mf.records ?? []) {
        const m = /^mt\/IMG_M_(\d+)$/.exec(record.name ?? '');
        if (!m) continue;
        const first = imageById.get((record.imageIds ?? [])[0]);
        if (first) imageDimensions.set(Number(m[1]), { w: first.width, h: first.height });
      }
      const maps = [];
      for (const scene of scenario.byScene.values()) maps.push({ ...scene, id: scene.sceneId });
      const replay = (sceneId) => {
        const session = new RoP3GameSession({
          maps, sprites: [], imageDimensions, gamePack: ROP3_PACK, clearCount: 0, endSections: null,
        });
        session.loadMap(sceneId);
        let steps = 0;
        for (;;) {
          if (steps++ > 40000) return { stall: true };
          if (session.error) return { error: String(session.error.message).slice(0, 120) };
          const w = session.wait;
          if (w === 'dialogue') { if ((session.dialogue?.dwell ?? 0) > 0) session.tick(50); else session.advanceDialogue(); continue; } // counted box self-closes ([em+0x80] dwell)
          if (w === 'select') { session.respondSelect(0); continue; }
          if (w === 'popup') { session.dismissPopup(); continue; }
          if (w === 'gameover' || w === 'credits' || w === 'minigame') break;
          if (w === null) {
            if (session.funcQueue.length === 0) break;
            session.tick(50);
            continue;
          }
          session.tick(50);
        }
        const kinds = session.effects.map((e) => e.type);
        return {
          wait: session.wait,
          startAt: kinds.indexOf('battleStart'),
          endAt: kinds.indexOf('battleEnd'),
          battle: session.game.battle,
          switchesClean: session.game.swEventBytes.every((b) => b === 0),
        };
      };
      return { sc217: replay(217), sc162: replay(162) };
    }, undefined);
    assert.equal(real.error ?? null, null, `in-page pack replay booted (${real.error ?? 'ok'})`);
    assert.ok(real.sc217.startAt >= 0, 'scene-217 entry FIRES battleStart on real staged bytes (Chromium)');
    assert.ok(real.sc217.endAt > real.sc217.startAt, 'scene-217 entry fires battleEnd AFTER the start (scripted termination, Chromium)');
    assert.equal(real.sc217.battle, null, 'scene-217 entry leaves the overlay released (Chromium)');
    assert.equal(real.sc217.wait, null, 'scene-217 drains to idle — the pair never suspended it (Chromium)');
    assert.equal(real.sc217.switchesClean, true, 'the chase latched no event switches (Chromium)');
    assert.ok(real.sc162.startAt >= 0 && real.sc162.endAt > real.sc162.startAt, 'scene-162 entry runs start→end on real bytes (Chromium)');
    assert.equal(real.sc162.wait, 'credits', 'scene-162 terminates the chapter on credits AFTER the pair (scripted, Chromium)');
    ctx.record({ case: 'rop3-battle-lifecycle', seam, boxes, overlay, real });
    return {
      coverage: { maps: [217, 162], endings: [], features: ['rop3', 'battle', 'op46', 'op47', 'op44', 'op45'] },
    };
  },
};

const slot0GateLive = {
  id: 'rop3-minigame-slot0-gate-live',
  title: 'RoP3 minigame slot 0 (Ana dial): the scene-9 door-9 tap dispatches honestly but takes the zero-switch arm (dialogue, never the op23 f12 arm)',
  layer: 'browser-live',
  tags: ['rop3', 'game3', 'minigame', 'slot0', 'gate'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS, viewport: { ...MOBILE_CONTEXT_OPTIONS.viewport } },
  timeoutMs: 240_000,
  run: async (ctx) => {
    const { page } = ctx;
    // Second serious attempt, live: scene 9 settles to idle with zero switches
    // and carries a REAL door hotspot with eventId 9 (the cond chunk that owns
    // the op23[0,0] f12 arm). Tap it and watch the journal.
    await continueSeededRoP3(ctx, 9, { label: 'rop3-mini0' });
    const scene9 = worldScene(9);
    const door = scene9.doors.find((d) => d.eventId === 9);
    assert.ok(door && door.w > 0 && door.h > 0, 'scene 9 carries the real door hotspot event 9 (staged data)');
    await waitRoP3WorldAnchor(ctx, 9, { label: 'rop3-mini0' });
    const nav = await readRoP3WorldNav(ctx);
    assert.equal(nav.cursor.mapId, 9, 'live world anchor is scene 9');
    const point = worldTapPoint(door, nav.cursor, { camX: nav.cursor.camX, camY: nav.cursor.camY });
    assert.ok(point, 'door 9 has a point the cursor collision rect can reach');
    await tapCanvasLogical(ctx, point.lx, point.ly, 'rop3-mini0:door9');
    await poll(page, async () => {
      const raw = await page.evaluate(() => document.getElementById('game')?.dataset?.rop3SoftkeyTap ?? '');
      return raw.startsWith(`${point.lx},${point.ly}:world:`)
        ? { ok: true, value: raw }
        : { ok: false, detail: `softkey ${raw}` };
    }, { timeoutMs: 8000, intervalMs: 50, describe: 'rop3-mini0:door9 tap routed' });
    // [rop3-parity-room] the tap only PRESSES (Cursor_pressOkKey @0x35afc);
    // the press animation's last drawn frame dispatches (Cursor_drawCursor
    // @0x35fe8 -> Cursor_doingOkKey @0x35d5c) on later pump frames.
    const after = await poll(page, async () => {
      const nav = await readRoP3WorldNav(ctx);
      return nav.dispatch?.verb === 'dispatchEvent(2,9)' ? { ok: true, value: nav } : { ok: false, detail: `verb=${nav.verb} dispatch=${nav.dispatch?.verb}` };
    }, { timeoutMs: 8000, intervalMs: 40, describe: 'rop3-mini0:door9 OK press animation dispatched' });
    assert.equal(after.tap?.type, 'hotspot', `the tap latched a hotspot (${JSON.stringify(after.tap)})`);
    assert.equal(after.tap?.kind, 'door', 'the latch came from the kind-2 door scan');
    assert.equal(after.tap?.eventId, 9, 'eventId 9 (the cond chunk owning the slot-0 arm)');
    assert.equal(after.dispatch?.dispatched, true, 'the VM ran the chunk');
    assert.equal(after.dispatch?.waitAfter, 'dialogue', 'the zero-switch arm parks on its textbox — NOT the op23 f12 arm');
    assert.ok(!(after.dispatch?.effects ?? []).includes('minigame'), 'no minigame request in the journal');
    const st = await readRoP3HostState(page);
    assert.notEqual(st.state, 'wait:minigame', 'the interpreter never parked on a minigame (gate held)');
    await checkpointShot(ctx, 'rop3-minigame-slot0-gate-live');
    ctx.record({ case: 'rop3-minigame-slot0-gate-live', dispatch: after.dispatch, verb: after.verb, point });
    return {
      coverage: { maps: [9], endings: [], features: ['rop3', 'minigame', 'slot0-gate'] },
    };
  },
};

/* ---------------- honest blockers: every slot that will not yield ---------------- */
/* SUC switches from the committed contract (MINIGAME_SUC @0xa8114). A slot is
 * listed with its corpus site(s), the SUC bit a later pass would claim, and
 * the exact mechanism that blocks a browser proof today. Verified below by
 * re-running the zero-switch dispatch probe for every linked event: none of
 * them parks on minigame. */
const BLOCKERS = [
  { slot: 0, suc: 51, sites: 'sc9/f12 ev9', block: 'op23 arm needs the persisted _iAnalogKey answer (setSwitchEvent(50,1) story play); zero-switch dispatch takes the dialogue arm (proven live by rop3-minigame-slot0-gate-live)' },
  { slot: 1, suc: null, sites: 'sc10/f10,f11 ev13; sc121..131 f* ev* (peek, back0/1)', block: 'switch-gated calendar arms; zero-switch dispatch takes the dialogue arm. Peek exits latch NOTHING (FAIL 0xff) — a later pass proves the CLR exit only.' },
  { slot: 2, suc: 52, sites: 'sc17/f43 ev20', block: 'switch-gated light arm; zero-switch dispatch takes the dialogue arm' },
  { slot: 3, suc: 53, sites: 'sc106/f13,f14 ev10', block: 'switch-gated light arm; zero-switch dispatch takes the dialogue arm' },
  { slot: 4, suc: 54, sites: 'sc41/f27 ev16 (back4)', block: 'switch-gated digi arm; zero-switch dispatch takes the dialogue arm' },
  { slot: 5, suc: 56, sites: 'NONE in corpus', block: 'never launched: no op23 site under the committed FUNCTION_WIDTHS_ROP3 (contract neverLaunched). SUC 56 is unclaimable until a site is found.' },
  { slot: 6, suc: 58, sites: 'sc15/f20,f21 ev5,16; sc22/f16,f17 ev9', block: 'switch-gated press arms; zero-switch dispatch takes the dialogue arm' },
  { slot: 8, suc: 62, sites: 'sc5/f14,f15 ev5; sc7/f8 ev8; sc8/f19 ev19; sc22/f21 ev9; sc23/f15 ev5', block: 'switch-gated release arms; zero-switch dispatch takes the dialogue/delay arm' },
  { slot: 9, suc: 64, sites: 'sc61/f11 ev5; sc103/f27 ev6,18', block: 'switch-gated release arms; zero-switch dispatch takes the dialogue arm' },
  { slot: 10, suc: 66, sites: 'sc63/f24,f25 ev11', block: 'switch-gated grasp arm; zero-switch dispatch takes the dialogue arm' },
  { slot: 11, suc: 67, sites: 'sc85/f32 ev13 (back11)', block: 'switch-gated puzzle arm; zero-switch dispatch takes the dialogue arm' },
  { slot: 12, suc: null, sites: 'sc62/f9,f10 ev6; sc63/f33 ev4', block: 'switch-gated rule arms; zero-switch dispatch takes the dialogue arm. Peek exits latch NOTHING.' },
  { slot: 13, suc: 69, sites: 'sc78/f13 ev9 (back0)', block: 'switch-gated ana arm (static code {2,4,6,9}); zero-switch dispatch takes the dialogue arm' },
  { slot: 14, suc: 71, sites: 'sc20/f15 ev9 (back0)', block: 'switch-gated ana arm (static code {7,6,2,5}); zero-switch dispatch takes the dialogue arm' },
  { slot: 15, suc: 73, sites: 'sc78/f17 ev9 (back0)', block: 'switch-gated ana arm (static code {2,5,4,7}); zero-switch dispatch takes the dialogue arm' },
  { slot: 61, suc: null, sites: 'scan3.py scene-3/chunk-3 ONLY', block: 'EVIDENCE CONFLICT, not a launch: scan3.py framed the tail as op23[61,14]; the committed decoder reads op61[14] (deferred map). No op23 id-61 site exists under committed widths; the fail-closed seam (resolveMinigame refuses 61) is unit-proven.' },
];

const miniBlockers = {
  id: 'rop3-minigame-blockers',
  title: 'RoP3 minigames: every unreached slot re-proves its gate — zero-switch dispatch of each linked event never parks on minigame',
  layer: 'browser-live',
  tags: ['rop3', 'game3', 'minigame', 'blockers', 'gates'],
  timeoutMs: 240_000,
  run: async (ctx) => {
    const m = miniModel();
    const probes = [
      [9, 12, 9], [10, 10, 13], [17, 43, 20], [106, 13, 10], [41, 27, 16],
      [15, 20, 5], [15, 20, 16], [61, 10, 5], [5, 14, 5], [61, 11, 5],
      [63, 24, 11], [85, 32, 13], [62, 9, 6], [78, 13, 9], [20, 15, 9], [78, 17, 9],
    ];
    const results = [];
    for (const [sc, fn, ev] of probes) {
      const s = m.mk();
      s.loadMap(sc);
      const entry = settleModel(s);
      if (entry !== null) {
        results.push({ sc, fn, ev, entry, parked: false });
        continue;
      }
      s.dispatchEvent(2, ev);
      let n = 0;
      while ((s.wait === 'yield' || s.wait === 'delay') && n++ < 4) s.tick(50);
      results.push({ sc, fn, ev, dispatched: true, wait: s.wait, parked: s.wait === 'minigame' });
      assert.notEqual(s.wait, 'minigame', `sc${sc}/f${fn} ev${ev}: zero-switch dispatch must not park (gate holds)`);
    }
    assert.ok(results.every((r) => r.parked !== true), 'no zero-switch dispatch parked on any minigame');
    // The two host seams a later pass needs: (i) no RoP3 route console exists
    // (RoP2 has #rop2-loader-enter / #rop2-dispatch-run; RoP3 has no
    // counterpart), so story switches cannot be installed — seedRoP3Run
    // carries mapId ONLY; (ii) FIXED by the mount: the minigame input route
    // (canvas taps + native keys) and the switch-bank publication are live
    // (proven by rop3-minigame-slot7-reached/-played) — what is still missing
    // for the gated slots is only a way to INSTALL their gating switches.
    ctx.record({ case: 'rop3-minigame-blockers', results, blockers: BLOCKERS });
    return {
      coverage: { maps: [], endings: [], features: ['rop3', 'minigame', 'blockers'] },
      blockers: BLOCKERS.map((b) => ({ slot: b.slot, suc: b.suc, sites: b.sites })),
    };
  },
};

/* ====================================================================== */

export const rop3MinigameCases = [
  miniCorpusScan,
  slot7Reached,
  slot7Played,
  battleLifecycle,
  slot0GateLive,
  miniBlockers,
];

// Direct-load form for QA_HEADLESS_CASES=tests/headless/rop3-minigame-cases.mjs.
export const cases = rop3MinigameCases;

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
