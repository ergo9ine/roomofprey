/** RoP2 WORLD-TAP browser drivers (APP WIRING job, canvas input only).

 *  Drives the cursor2 world-input pipeline mounted in src/app.js with REAL
 *  touchscreen taps on the 390x844 profile (no ?inspect=1, no harness
 *  buttons, no keyboard): every hotspot coordinate is DERIVED here from the
 *  staged scenario data (`public/assets2/maps.json` + manifest image dims,
 *  the same sources `src/game/rop2/cursor2.js`/boot consume) through the
 *  frozen pure functions — never invented. The node-side mirror session
 *  (loadMap + drain) only decodes the runtime hotspot table (cond-14 door
 *  w/h, cond-15 zones, cond-13 edgeMap) so the tap picks match what the
 *  browser VM holds after the same opening drain; no browser state is
 *  mutated and no facade dispatch ever reaches the game session.
 *
 *  Published dataset keys consumed (the app's `rop2*` convention):
 *   rop2WorldCursor (nav anchor: view+camera), rop2WorldTap (resolved hit:
 *   type/kind/eventId/logical+cursor coords/camera/edge), rop2WorldVerb
 *   (dispatched verb), rop2WorldDispatch (trigger/event/dispatched/
 *   mapBefore/mapAfter/waitAfter/effects), rop2WorldGate (acceptance +
 *   refusal reason with the signed titleBannerStep), plus the existing
 *   rop2State, rop2Map, rop2Softkey, rop2Menu and rop2Select dataset keys.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import { loadRoP2Scenario } from '../../src/packs/rop2/domain/scenario.js';
import { Rop2GameSession } from '../../src/packs/rop2/application/vm.js';
import { ROP2_PACK } from '../../src/game/registry.js';
import { parseSpriteRecord } from '../../src/packs/rop2/presentation/render/sprite.js';
import { spriteResourceNames } from '../../src/packs/rop2/presentation/render/room.js';
import { rop2MapViewRect } from '../../src/packs/rop2/domain/cursor.js';
import { rop2SelectGeometry } from '../../src/packs/rop2/presentation/render/select.js';
import { popupRowAt, slotAt, stripTabAt } from '../../src/packs/rop2/presentation/ui/menu.js';
import { poll } from './helpers.mjs';
import { tapCanvasLogical } from './mobile-touch.mjs';
import { assertNoRoP2HostErrors } from './rop2-host-play.mjs';
import { deriveRowZones, parseSelectPaint } from './rop2-select-touch.mjs';

const root = new URL('../..', import.meta.url);
const mapsFile = ['public/assets2/maps.json', '.analysis/rop2/assets/maps.json']
  .map((p) => fileURLToPath(new URL(p, root)))
  .find((p) => fs.existsSync(p));
const manifestFile = ['public/assets2/manifest.json', '.analysis/rop2/assets/manifest.json']
  .map((p) => fileURLToPath(new URL(p, root)))
  .find((p) => fs.existsSync(p));
const spritesFile = ['public/assets2/sprites.json', '.analysis/rop2/assets/sprites.json']
  .map((p) => fileURLToPath(new URL(p, root)))
  .find((p) => fs.existsSync(p));
if (!mapsFile || !manifestFile) {
  throw new Error('rop2 world-tap driver: RoP2 corpus (maps.json/manifest.json) not staged');
}

/* ---- node-side scenario model (coordinate derivation ONLY) ---- */

let modelCache = null;
function model() {
  if (modelCache) return modelCache;
  const scenario = loadRoP2Scenario(JSON.parse(fs.readFileSync(mapsFile, 'utf8')));
  const mf = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
  const imageById = new Map(mf.images.map((im) => [im.id, im]));
  const imageDimensions = new Map();
  for (const record of mf.records) {
    const m = /^mt\/IMG_M_(\d+)$/.exec(record.name || '');
    if (!m) continue;
    const first = imageById.get((record.imageIds || [])[0]);
    if (first) imageDimensions.set(Number(m[1]), { w: first.width, h: first.height });
  }
  const maps = [];
  for (const scene of scenario.byScene.values()) {
    maps.push({ ...scene, id: scene.sceneId, conditions: scene.conditions, functions: scene.functions, strings: scene.strings });
  }
  const rawSprites = spritesFile
    ? (JSON.parse(fs.readFileSync(spritesFile, 'utf8')).sprites ?? []).filter((s) => s.kind === 'definition' && s.payloadHex)
    : [];
  modelCache = { scenario, maps, imageDimensions, rawSprites };
  return modelCache;
}

function modelSettle(session, limit = 6000) {
  let n = 0;
  for (;;) {
    if (n++ > limit) throw new Error(`rop2 world-tap model: settle stall (wait=${session.wait})`);
    if (session.error) throw new Error(`rop2 world-tap model: VM halt: ${session.error.message}`);
    if (session.wait === 'dialogue') { session.advanceDialogue(); continue; }
    if (session.wait === 'popup') { session.dismissPopup(); continue; }
    if (session.wait === 'select') { session.respondSelect(0); continue; }
    if (session.wait === 'title') { session.tick(); continue; }
    if (session.wait === 'gameover' || session.wait === 'minigame') return;
    if (session.wait === null && session.funcQueue.length === 0) return;
    session.tick();
  }
}

/** The runtime world table for a scene AFTER its entry drain: exactly the
 *  records `hitTestRoP2`/`checkMapEdgeRoP2` consume in the browser. */
export function roP2WorldScene(sceneId) {
  const m = model();
  const session = new Rop2GameSession({
    maps: m.maps, sprites: [], imageDimensions: m.imageDimensions, gamePack: ROP2_PACK, clearCount: 0,
  });
  session.loadMap(sceneId);
  modelSettle(session);
  const scene = m.scenario.byScene.get(sceneId);
  const dims = m.imageDimensions.get(scene.imageId);
  const objects = [];
  for (const placed of scene.sprites || []) {
    if (!Number.isInteger(placed.eventId)) continue;
    const { definition } = spriteResourceNames(placed.resourceId);
    const entry = m.rawSprites.find((s) => s.name === definition);
    let rect = { x: 0, y: 0, w: 0, h: 0 };
    const probes = [];
    if (entry) {
      const rec = parseSpriteRecord(Uint8Array.from(String(entry.payloadHex).match(/../g) ?? [], (h) => Number.parseInt(h, 16)), entry.name);
      // The live hit test uses the CURRENT motion's collision box. The entry
      // drain leaves an animated sprite on an arbitrary action, so publish
      // every nonzero collision action as a probe (sorted largest first).
      for (let action = 0; action < (rec?.collision?.length ?? 0); action += 1) {
        const c = rec.collision[action];
        if (!c || c.colX === -1 || !((c.colW ?? 0) > 0 && (c.colH ?? 0) > 0)) continue;
        probes.push({
          action,
          x: placed.x + c.colX, y: placed.y + c.colY,
          w: c.colW, h: c.colH,
          probe: `action-${action}`,
        });
      }
      probes.sort((a, b) => (b.w * b.h) - (a.w * a.h));
      const col = rec?.collision?.[0] ?? null; // action 0 (Objects_loadObject 0x6e1cc loader default)
      if (col && col.colX !== -1) rect = { x: col.colX, y: col.colY, w: col.colW, h: col.colH };
    }
    objects.push({ x: placed.x + rect.x, y: placed.y + rect.y, w: rect.w, h: rect.h, eventId: placed.eventId, kind: 'ani', probes });
  }
  return {
    sceneId,
    view: rop2MapViewRect(dims.w, dims.h),
    doors: session.game.doors.map((d, i) => ({ i, kind: 'door', x: d.x, y: d.y, w: d.w ?? 0, h: d.h ?? 0, eventId: d.eventId })),
    zones: session.game.zones.map((z, i) => ({ i, kind: 'zone', x: z.x, y: z.y, w: z.w, h: z.h, eventId: z.eventId })),
    objects,
    edgeMap: [...session.game.edgeMap],
  };
}

/** Live nav anchor the app publishes (view + camera; camera later overridden
 *  from each rop2WorldTap publish as the player walks the cursor). */
export async function readRoP2WorldNav(ctx) {
  const nav = await ctx.page.evaluate(() => {
    const d = document.getElementById('game')?.dataset ?? {};
    const read = (k) => { try { return d[k] ? JSON.parse(d[k]) : null; } catch { return null; } };
    return {
      cursor: read('rop2WorldCursor'),
      tap: read('rop2WorldTap'),
      gate: read('rop2WorldGate'),
      dispatch: read('rop2WorldDispatch'),
      verb: d.rop2WorldVerb ?? '',
      state: d.rop2State ?? '',
      map: d.rop2Map ?? '',
      softkey: d.rop2SoftkeyTap ?? '',
      softkeyError: d.rop2SoftkeyError ?? '',
      hostError: d.rop2HostError ?? '',
      menu: d.rop2Menu ?? '',
      menuTab: d.rop2MenuTab ?? '',
      menuPaint: read('rop2MenuPaint'),
      menuError: d.rop2MenuError ?? '',
      dialogueState: d.rop2DialogueState ?? '',
      dialogueText: d.rop2DialogueText ?? '',
      selectOp: d.rop2SelectOp ?? '',
    };
  });
  assert.ok(!nav.softkeyError, `rop2 world-tap: canvas input error: ${nav.softkeyError}`);
  assert.ok(!nav.hostError, `rop2 world-tap: host seam routing error: ${nav.hostError}`);
  assert.ok(!nav.menuError, `rop2 world-tap: menu facade error: ${nav.menuError}`);
  if (!nav.cursor) throw new Error('rop2 world-tap: dataset.rop2WorldCursor never published (world nav anchor missing)');
  return nav;
}

function effectiveCamera(nav) {
  // The host pins the screen<->world window to the Map_initVar camera the
  // renderer paints with (the cursor's ±9/8 collision rect does the reach),
  // so the anchor camera is the ONLY camera: taps stay consistent with the
  // painted pixels, before and after any dispatch (also across a map change,
  // when the anchor re-publishes the new view).
  const c = nav.cursor;
  return { camX: c.camX, camY: c.camY };
}
export { effectiveCamera as roP2WorldCamera };

/** Logical 240x400 point that lands the cursor rect (x-9,y-8,17x16 inclusive)
 *  on the hotspot while honouring the tap band and the cursor clamps
 *  (x in [9,mapW-8], y in [8,mapH-8]). Returns null when the hotspot cannot
 *  be reached from the painted window at all. */
export function roP2WorldTapPoint(rect, view, cam) {
  const loX = Math.max(9, cam.camX + 1, rect.x - 8);
  const hiX = Math.min(view.mapW - 8, cam.camX + view.showW - 1, rect.x + rect.w + 9);
  const loY = Math.max(8, cam.camY + 1, rect.y - 8);
  const hiY = Math.min(view.mapH - 8, cam.camY + view.showH - 1, rect.y + rect.h + 9);
  if (loX > hiX || loY > hiY) return null;
  const wx = Math.min(Math.max(Math.round(rect.x + rect.w / 2), loX), hiX);
  const wy = Math.min(Math.max(Math.round(rect.y + rect.h / 2), loY), hiY);
  return { lx: wx - cam.camX + view.showX, ly: wy - cam.camY + view.showY, wx, wy };
}

function waitForSoftkey(ctx, lx, ly, label) {
  return poll(ctx.page, async () => {
    const raw = await ctx.page.evaluate(() => document.getElementById('game')?.dataset?.rop2SoftkeyTap ?? '');
    return raw === `${lx},${ly}:${label}` || raw.startsWith(`${lx},${ly}:world:`) || raw.startsWith(`${lx},${ly}:consume-gated`)
      ? { ok: true, value: raw }
      : { ok: false, detail: `softkey ${raw}` };
  }, { timeoutMs: 8000, intervalMs: 60, describe: `${label}: tap routed` });
}

/** Native OK timing (Cursor_drawCursor → Cursor_doingOkKey @0x30dd4): the
 *  press arms the cursor's OK motion and the latched verb dispatches only
 *  when the motion ends, 4 (examine) to 11 (foot cursor) room frames later.
 *  Wait for the dispatch journal that carries the press's okSeq. An accepted
 *  edge journal can publish before the dataset state, so a still-idle
 *  same-map snapshot is stale: keep polling until state/map/completion
 *  catches up (that alone, never a fade or dialogue wait, clears it). */
export async function roP2WaitOkDispatch(ctx, tap, label = 'world-ok') {
  assert.ok(Number.isInteger(tap?.okSeq), `${label}: the press published no okSeq (${JSON.stringify(tap)})`);
  return poll(ctx.page, async () => {
    const n = await readRoP2WorldNav(ctx);
    if (n.dispatch && n.dispatch.okSeq === tap.okSeq) {
      const d = n.dispatch;
      const staleEdgeIdle = tap.type === 'edge'
        && d.dispatched === true
        && d.completed !== true
        && d.mapBefore === d.mapAfter
        && d.waitAfter === 'screenFx'
        && n.state === 'idle'
        && String(n.map) === String(d.mapAfter);
      if (!staleEdgeIdle) return { ok: true, value: n };
      return { ok: false, detail: JSON.stringify({ okSeq: tap.okSeq, dispatchSeq: d.okSeq, verb: n.verb, state: n.state, map: n.map, waitAfter: d.waitAfter, completed: d.completed ?? null, stale: 'edge-idle' }) };
    }
    return { ok: false, detail: JSON.stringify({ okSeq: tap.okSeq, dispatchSeq: n.dispatch?.okSeq ?? null, verb: n.verb }) };
  }, { timeoutMs: 6000, intervalMs: 40, describe: `${label}: the OK motion ended and the latched verb dispatched` });
}

/** The newest press sequence the host published (tap or dispatch). */
export function roP2LastOkSeq(nav) {
  return Math.max(nav?.tap?.okSeq ?? 0, nav?.dispatch?.okSeq ?? 0);
}

/** The tap verdict of THIS press (a repeated tap at the same point leaves the
 *  same softkey label, so the press sequence tells a fresh verdict from the
 *  previous one); a non-press verdict (gated / outside) falls back to the
 *  plain read after a short wait. */
export async function roP2FreshTap(ctx, beforeSeq, label = 'world-ok') {
  return poll(ctx.page, async () => {
    const n = await readRoP2WorldNav(ctx);
    return (n.tap?.okSeq ?? 0) > beforeSeq ? { ok: true, value: n } : { ok: false, detail: JSON.stringify(n.tap) };
  }, { timeoutMs: 1500, intervalMs: 40, describe: `${label}: fresh press verdict` }).catch(() => readRoP2WorldNav(ctx));
}

/** While the OK motion plays ([+0x21] latched, motion 1) a touch is swallowed
 *  (Cursor_forTouchMoveY @0x3162c): wait for the idle cursor before tapping. */
export async function roP2WaitOkIdle(ctx, label = 'world-ok') {
  return poll(ctx.page, async () => {
    const busy = await ctx.page.evaluate(() => document.getElementById('game')?.dataset?.rop2WorldOkBusy ?? '0');
    return busy !== '1' ? { ok: true, value: busy } : { ok: false, detail: 'ok motion playing' };
  }, { timeoutMs: 4000, intervalMs: 40, describe: `${label}: the previous OK motion finished` });
}

/** Wait for the published cursor anchor to catch up to the visible room
 *  after a map change: `rop2Map`/`rop2State` can publish the new idle room
 *  one async read before `rop2WorldCursor.mapId` (the host resets that stale
 *  nav synchronously on the next tap, but a snapshot taken before the tap
 *  still sees it). Polls the cursor map only — sends no input. The visible
 *  map/state stay strict, so an unexpected room fails instead of polling. */
export async function roP2WaitWorldCursorMap(ctx, expectedMap, label = 'world-cursor-map') {
  const expected = String(expectedMap);
  assert.ok(expected && Number.isFinite(Number(expectedMap)), `${label}: expected map must be a nonempty numeric map (got ${JSON.stringify(expectedMap)})`);
  return poll(ctx.page, async () => {
    const nav = await readRoP2WorldNav(ctx);
    assert.equal(nav.state, 'idle', `${label}: expected idle on map ${expected} (got state ${nav.state}, map ${nav.map})`);
    assert.equal(nav.map, expected, `${label}: expected map ${expected} (got map ${nav.map})`);
    return nav.cursor.mapId === Number(expected)
      ? { ok: true, value: nav }
      : { ok: false, detail: `expected cursor map ${expected}, got ${nav.cursor.mapId} (map ${nav.map}/${nav.state})` };
  }, { timeoutMs: 2000, intervalMs: 40, describe: `${label}: cursor caught up to map ${expected}` });
}

/** One hotspot tap through the world pipeline: walks the camera with edge
 *  taps when needed, then asserts the published verdict names exactly
 *  (kind, eventId) and waits for the deferred dispatch (the OK motion).
 *  Returns {tap, verb, dispatch}. */
export async function roP2TapHotspot(ctx, scene, kind, eventId, { label = 'world-tap' } = {}) {
  const candidates = [...scene.doors, ...scene.objects, ...scene.zones]
    .filter((h) => h.kind === kind && h.eventId === eventId && (h.w ?? 0) > 0 && (h.h ?? 0) > 0);
  assert.ok(candidates.length > 0, `${label}: scenario scene ${scene.sceneId} has no ${kind} hotspot with eventId ${eventId} (real data, never invented)`);
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const nav = await readRoP2WorldNav(ctx);
    assert.equal(nav.cursor.mapId, scene.sceneId,
      `${label}: the live world anchor is map ${nav.cursor.mapId}, not ${scene.sceneId} (stale plan)`);
    const cam = effectiveCamera(nav);
    let point = null;
    for (const rect of candidates) {
      point = roP2WorldTapPoint(rect, nav.cursor, cam);
      if (point) break;
    }
    assert.ok(point, `${label}: ${kind}/${eventId} has no point the cursor's collision rect can reach from the painted window`);
    await roP2WaitOkIdle(ctx, `${label}:${kind}${eventId}`);
    const beforeSeq = roP2LastOkSeq(await readRoP2WorldNav(ctx));
    await tapCanvasLogical(ctx, point.lx, point.ly, `${label}:${kind}${eventId}`);
    await waitForSoftkey(ctx, point.lx, point.ly, `${label}:${kind}${eventId}`);
    const after = await roP2FreshTap(ctx, beforeSeq, `${label}:${kind}${eventId}`);
    if (after.tap?.type === 'hotspot' && after.tap.kind === kind && after.tap.eventId === eventId) {
      const fired = await roP2WaitOkDispatch(ctx, after.tap, `${label}:${kind}${eventId}`);
      return { tap: after.tap, verb: fired.verb, dispatch: fired.dispatch, gate: fired.gate, nav: fired };
    }
    if (after.tap?.type === 'consume-gated') {
      throw new Error(`${label}: world tap gated (${JSON.stringify(after.gate)}) — banner must be drained before dispatching`);
    }
    assert.ok(after.tap, `${label}: rop2WorldTap never published for (${point.lx},${point.ly})`);
    // moved elsewhere (a prior drain left the cursor between hotspots): the
    // next attempt re-derives the same deterministic point; the cursor
    // collision rect is camera-static, so a repeat converges.
  }
  const last = await readRoP2WorldNav(ctx);
  throw new Error(`${label}: tap pipeline never resolved hotspot ${kind}/${eventId} (last: ${JSON.stringify({ tap: last.tap, verb: last.verb })})`);
}

async function readStateValue(page) {
  return page.evaluate(() => document.getElementById('game')?.dataset?.rop2State ?? '');
}

/** Wait for the pump to re-publish the COMPLETED dispatch journal of the
 *  last tap-dispatched chunk (`rop2WorldDispatch.completed === true`, the
 *  full op array). A chunk that parks on a player-owned wait carries only its
 *  pre-wait effects in the synchronous dispatch; its post-wait writes (the
 *  gumball's itemScript + eventBit latch) appear HERE, after the drain. */
export async function roP2CompletedDispatch(ctx, verb, { mapBefore = 0, label = 'world-dispatch', timeoutMs = 6000 } = {}) {
  return poll(ctx.page, async () => {
    const dd = await ctx.page.evaluate(() => {
      try { return JSON.parse(document.getElementById('game')?.dataset?.rop2WorldDispatch ?? 'null'); } catch { return null; }
    });
    if (dd && dd.completed === true && dd.verb === verb && dd.mapBefore === mapBefore) return { ok: true, value: dd };
    return { ok: false, detail: JSON.stringify(dd?.effects ?? dd) };
  }, { timeoutMs, intervalMs: 60, describe: `${label}: completed ${verb} dispatch journal` });
}

/** Identity of the current wait: state + the dialogue page text + the
 *  acquisition popup type/paint. Two CHAINED waits of the same kind (a chunk
 *  that pops the coin item popup and then an op74 profile popup) share the
 *  state string but differ here — the drain advances them one tap each
 *  instead of (wrongly) demanding the state itself change. The live page
 *  turn/page is part of the key too: one OK tap turns exactly ONE page
 *  (EventMgr_keyPressedInTextBox closes only at the whole string), so a
 *  multi-page dialogue (ev1's tutorial 140/141 run 3 pages) changes key per
 *  tap and the drain walks pages instead of timing out on the frozen text. */
async function readWaitSignature(page) {
  const sig = await page.evaluate(() => {
    const d = document.getElementById('game')?.dataset ?? {};
    return {
      state: d.rop2State ?? '',
      // [p2-F5] the last softkey verdict: an OK swallowed by the typing
      // reveal is NOT a no-op — it completes the string (@0x3d270 cursor
      // jump) — and the drain must tell it from an ignored tap.
      softkey: d.rop2SoftkeyTap ?? '',
      key: [
        d.rop2State ?? '',
        d.rop2DialogueText ?? '',
        d.rop2DialoguePage ?? '',
        d.rop2DialogueTurn ?? '',
        d.rop2Acq ?? '',
        d.rop2AcqType ?? '',
        String(d.rop2AcqPaint ?? '').slice(0, 400),
      ].join('|'),
    };
  });
  return sig;
}

/** Row-0 zone of the live select box (two-tap rule: row 0 is the default
 *  cursor, so ONE tap confirms; the close fade then needs ~16 event frames
 *  — never re-tap while `wait:select` is still draining or a confirmed
 *  select throws 'already confirmed'). Reads live rendered row 0 from
 *  `dataset.rop2SelectPaint` (handling live `showY` and any multi-line
 *  wrap), falling back to `rop2SelectGeometry` with live `showY` when no
 *  paint is published. */
async function tapSelectRow0(ctx, nav, label) {
  let row = null;
  const live = await poll(ctx.page, async () => {
    const st = await ctx.page.evaluate(() => {
      const d = document.getElementById('game')?.dataset ?? {};
      return {
        state: d.rop2State ?? '',
        select: d.rop2Select ?? '',
        selectPaint: d.rop2SelectPaint ?? '',
      };
    });
    if (st.state && st.state !== 'wait:select') return { ok: true, value: { closed: true, parsed: null } };
    if (st.select && st.select !== 'open') return { ok: false, detail: `select ${st.select}` };
    const p = parseSelectPaint(st.selectPaint);
    return (p && p.frames.length === 1)
      ? { ok: true, value: { closed: false, parsed: p } }
      : { ok: false, detail: 'select paint not published yet' };
  }, { timeoutMs: 2000, intervalMs: 60, describe: `${label}: select paint` }).catch(() => null);
  if (live?.closed) return;
  if (live?.parsed) {
    const { zones } = deriveRowZones(live.parsed);
    if (zones.length > 0) row = zones[0];
  }
  if (!row) {
    const rowCount = nav.selectOp === '64' ? 3 : 2;
    const showY = Number.isInteger(nav.cursor?.showY) ? nav.cursor.showY : 0;
    row = rop2SelectGeometry({ lineCounts: Array(rowCount).fill(1), showY }).rows[0];
  }
  await tapCanvasLogical(ctx, row.x + (row.w >> 1), row.y + (row.h >> 1), label);
}

/** Drain player-owned waits with taps until the room is idle again:
 *  dialogue -> one advance tap then WAIT for the wait to end, select ->
 *  one row-0 confirm tap then wait, popup -> one dismiss tap then wait,
 *  title banner -> NO tap (taps are swallowed; the rAF pump ticks it). */
export async function roP2DrainToWorldIdle(ctx, { label = 'world-drain', maxSteps = 40 } = {}) {
  const trace = [];
  // poll() invokes predicates with NO arguments (helpers.mjs:80): the page
  // must be closed over, never declared as a parameter (the old
  // `async (page) =>` signature received undefined and crashed on
  // page.evaluate the moment any wait needed advancing).
  const page = ctx.page;
  const notState = (want) => async () => {
    const st = await readStateValue(page);
    return st !== want ? { ok: true, value: st } : { ok: false, detail: st };
  };
  for (let i = 0; i < maxSteps; i += 1) {
    let nav = await readRoP2WorldNav(ctx);
    if (nav.state === 'idle') {
      // The dataset mirror publishes waits on the next pump slice: never
      // settle on a stale 'idle' read right after a dispatch parked a wait.
      await ctx.page.waitForTimeout(180);
      nav = await readRoP2WorldNav(ctx);
      if (nav.state === 'idle') return { trace, nav };
    }
    const state = nav.state;
    trace.push(state);
    if (state === 'wait:title' || state.startsWith('wait:delay') || state.startsWith('wait:fade')
      || state === 'wait:yield' || state === 'wait:image' || state === 'wait:animation'
      || state === 'wait:effect' || state === 'wait:camera' || state === 'wait:cursor'
      || state === 'wait:shake' || state === 'wait:mapEffect' || state === 'wait:focus'
      || state === 'wait:screenFx') { // screen fades are pump-owned too (rop2-opening-play header)
      await ctx.page.waitForTimeout(160); // pump-owned: no tap can hurry it
      continue;
    }
    if (state === 'wait:select') {
      await tapSelectRow0(ctx, nav, `${label}:select-${i}`);
      await poll(ctx.page, notState('wait:select'), { timeoutMs: 6000, intervalMs: 80, describe: `${label}: select resolved` });
      continue;
    }
    if (state === 'wait:dialogue' || state === 'wait:popup') {
      // ONE tap advances ONE instance: the poll passes when the wait changed
      // STATE or merely moved to the next chained instance (chunk tails that
      // pop a second dialogue page / a second acquisition popup keep the
      // same wait string; demanding the string change stalled the drain).
      const before = await readWaitSignature(page);
      await tapCanvasLogical(ctx, 120, 200, `${label}:${state}-${i}`);
      // [p2-F5] OK-to-complete the typing: EventMgr_keyPressedInTextBox
      // @0x3d270 swallows the FIRST OK while the cursor is mid-reveal
      // (+0x88 < +0x8c) — it jumps the cursor and turns/closes nothing.
      // A drain that taps once per instance must then tap AGAIN (what a
      // human does), or the poll below starves on an unmoved signature.
      // A string with several pause chars (0x60, HF_DrawTextAnchorH2 @0x554a4)
      // takes one OK per stop, and a dwell box (op37/41/42, +0x78 > 0
      // @0x3d214) swallows OKs until it closes itself: keep tapping while
      // the verdict stays a swallowed one, bounded.
      for (let extra = 0; extra < 4; extra += 1) {
        await ctx.page.waitForTimeout(240);
        const after = await readWaitSignature(page);
        if (!(after.state === state && after.key === before.key && /:advance-reveal$/.test(after.softkey))) break;
        await tapCanvasLogical(ctx, 120, 200, `${label}:${state}-${i}-reveal${extra + 2}`);
      }
      await poll(page, async () => {
        const sig = await readWaitSignature(page);
        if (sig.state !== state) return { ok: true, value: sig.state };
        if (sig.key !== before.key) return { ok: true, value: `chained:${sig.key.slice(0, 60)}` };
        return { ok: false, detail: state };
      }, { timeoutMs: 6000, intervalMs: 80, describe: `${label}: ${state} advanced` });
      continue;
    }
    throw new Error(`${label}: unexpected state ${state} during the world drain (map ${nav.map})`);
  }
  const last = await readRoP2WorldNav(ctx);
  throw new Error(`${label}: room never returned to idle (state ${last.state}, map ${last.map}, trace ${JSON.stringify(trace)})`);
}

/** The hub-key prologue chain to the scene-0/scene-1 door, ALL by canvas
 *  touch: coin quiz (ev1) -> small key (ev2) -> ARM THE COIN as the use item
 *  through the native item menu (ItemPop row 0 = use -> selectUseSlot ->
 *  Cursor_setItemCursor, cursorType 1) -> gumball eats the coin (ev13, the
 *  cond-13 `useItemEq(0)` arm -> func19: op30 consumes item 0 and op71 latches
 *  event bits 0+1) -> owner select (ev14: event bit 1 opens cond-14's
 *  `defaultSwTriple` arm -> func21's op65 select -> switches 6/7) whose tail
 *  op21[17] parks and hands off, `postDrain` dispatching condition chunk 17
 *  IN-ENGINE (func29/func30 open with op31[2] — the box) -> native-menu
 *  combine (recipe 1+2 -> 3) -> arm the copper key (ItemPop use) -> door event 4 twice
 *  (F6 turns the key, F7 op46[1] walks into scene 1). Throws naming the last
 *  verb/journal when the tap-driven chain stops short of the transition. */
export async function roP2WalkToScene1(ctx, { label = 'rop2-hub-walk', holdBanner = false } = {}) {
  const scene0 = roP2WorldScene(0);
  const steps = [];
  const expectDispatch = (res, where) => {
    assert.ok(res.dispatch, `${where}: rop2WorldDispatch never published (no VM verb ran)`);
    assert.equal(res.dispatch.dispatched, true, `${where}: the tapped chunk did not dispatch (${JSON.stringify(res.dispatch)})`);
  };
  // 1) coin (waiter quiz + select + acquisition popup)
  steps.push({ step: 'ev1', res: await roP2TapHotspot(ctx, scene0, 'ani', 1, { label: `${label}:ev1` }) });
  expectDispatch(steps[steps.length - 1].res, `${label}:ev1`);
  steps.push(await roP2DrainToWorldIdle(ctx, { label: `${label}:ev1-drain` }));
  // 2) small key
  steps.push({ step: 'ev2', res: await roP2TapHotspot(ctx, scene0, 'ani', 2, { label: `${label}:ev2` }) });
  expectDispatch(steps[steps.length - 1].res, `${label}:ev2`);
  steps.push(await roP2DrainToWorldIdle(ctx, { label: `${label}:ev2-drain` }));
  // 2b) arm the coin (slot 0) as the use item by REAL touch: the gumball's
  //      cond-13 `useItemEq(0)` arm requires cursorType===1 and useData[0]===0
  //      (Cursor_setItemCursor), which ONLY the native menu's ItemPop "use"
  //      writes. Without it the gumball takes the passive haveItem arm (func18)
  //      and never latches event bit 1, so cond-14 never queues the owner
  //      select. This is a real menu gesture, not a fabricated hotspot.
  await armUseItemViaNativeMenu(ctx, 0, `${label}:arm-coin`);
  // 3) gumball (coin armed): consumes the coin and latches event bits 0+1
  //      (op30 itemScript + op71 eventBit effects — the direct proof the tapped
  //      chunk ran inside the VM). The chunk PARKS on its text op, so those
  //      writes appear on the COMPLETED dispatch journal the pump re-publishes
  //      (completed:true) after the drain.
  steps.push({ step: 'ev13', res: await roP2TapHotspot(ctx, scene0, 'zone', 13, { label: `${label}:ev13` }) });
  expectDispatch(steps[steps.length - 1].res, `${label}:ev13`);
  steps.push(await roP2DrainToWorldIdle(ctx, { label: `${label}:ev13-drain` }));
  const ev13done = await roP2CompletedDispatch(ctx, 'dispatchEvent(2,13)', { label: `${label}:ev13` });
  assert.ok(ev13done.effects.includes('itemScript'),
    `${label}:ev13: the gumball must consume the coin (op30 itemScript): ${JSON.stringify(ev13done.effects)}`);
  assert.ok(ev13done.effects.includes('eventBit'),
    `${label}:ev13: the gumball chunk must latch its event bits (proves the tapped chunk ran): ${JSON.stringify(ev13done.effects)}`);
  // 4) owner select (switches 6/7). func21's tail op21[17] parks and hands off;
  //      postDrain dispatches condition chunk 17 IN-ENGINE (func29/func30 open
  //      with op31[2] — the box). Assert BOTH halves on the completed journal:
  //      the op21 hand-off ('eventDispatch') and the box insert ('acquire').
  steps.push({ step: 'ev14', res: await roP2TapHotspot(ctx, scene0, 'zone', 14, { label: `${label}:ev14` }) });
  expectDispatch(steps[steps.length - 1].res, `${label}:ev14`);
  steps.push(await roP2DrainToWorldIdle(ctx, { label: `${label}:ev14-drain` }));
  const ev14done = await roP2CompletedDispatch(ctx, 'dispatchEvent(2,14)', { label: `${label}:ev14` });
  assert.ok(ev14done.effects.includes('eventDispatch'),
    `${label}:ev14: op21 must park and hand off condition chunk 17 inside the VM: ${JSON.stringify(ev14done.effects)}`);
  assert.ok(ev14done.effects.includes('acquire'),
    `${label}:ev14: chunk 17 must insert the box (op31 item 2) in-engine, no tap needed: ${JSON.stringify(ev14done.effects)}`);
  // 5) native menu combine: slot 0 + slot 1 -> recipe 0 (small key + box =
  //      copper key). The GAME-MENU merge (ItemPop_processItemMerge mode 0)
  //      does NOT arm the world cursor — only the '3' QuickMenu merge tails
  //      QuickMenu_MergeDisasmSuc (@0x580b8 `cmp r5,#0; beq` skips it in
  //      mode 0), and ItemPop_select already cleared the arm
  //      (GameData_initUseData @0x588e8). So, as a player must, 5b) arm the
  //      copper key (slot 0 after the merge: both inputs removed, the result
  //      inserted into the first hole) through ItemPop row 0 = use.
  await combineViaNativeMenu(ctx, label);
  await armUseItemViaNativeMenu(ctx, 0, `${label}:arm-copper-key`);
  // 6) door event 4: pass 1 turns the copper key (F6: bit 3 latched), pass 2
  //      takes the bit-3 arm -> func7 op46[1] -> THE in-engine transition.
  for (let pass = 1; pass <= 2; pass += 1) {
    const res = await roP2TapHotspot(ctx, roP2WorldScene(0), 'door', 4, { label: `${label}:door${pass}` });
    steps.push({ step: `door-pass${pass}`, res });
    expectDispatch(res, `${label}:door${pass}`);
    // The transition pass parks on its screen effect (op46 runs after the
    // fade: waitAfter 'screenFx', mapAfter still 0) — let the effect run out
    // before reading which map the door landed on.
    let landed = await readRoP2WorldNav(ctx);
    if (res.dispatch?.waitAfter === 'screenFx' || res.dispatch?.mapAfter === 1) {
      landed = await poll(ctx.page, async () => {
        const n = await readRoP2WorldNav(ctx);
        // Settled = the map loaded, or the chunk handed input back (idle /
        // an input-owned wait the drain below advances); pump-owned waits
        // (the fade itself) keep polling.
        const sameOk = n.dispatch?.okSeq === res.dispatch?.okSeq;
        const liveMapAfter = sameOk ? n.dispatch?.mapAfter : null;
        const settled = (liveMapAfter === 1 || res.dispatch?.mapAfter === 1)
          ? n.map === '1'
          : (n.map === '1'
            || (n.state === 'idle' && sameOk && n.dispatch?.completed === true)
            || n.state === 'wait:dialogue'
            || n.state === 'wait:popup'
            || n.state === 'wait:select');
        return settled ? { ok: true, value: n } : { ok: false, detail: `${n.state} map ${n.map}` };
      }, { timeoutMs: 15000, intervalMs: 60, describe: `${label}:door${pass}: the door's screen effect finished (map load or idle)` });
    }
    if (landed.map === '1') {
      if (holdBanner) {
        // The scene-1 entry condition (cond 0 -> func0) now shows its text at
        // the text opcodes, which PARK on wait:dialogue, BEFORE op71 latches
        // bit 20 and op48 raises the map-title banner. Advance those entry
        // dialogue pages by taps until the banner owns input; then the rAF
        // pump ticks the banner (taps are swallowed while it animates).
        const banner = await advanceEntryToBanner(ctx, `${label}:scene1-banner`, { timeoutMs: 8000 });
        // Precompute the scene-1 door point NOW: the banner clock (26 pump
        // frames) keeps running while node works.
        const scene1 = roP2WorldScene(1);
        const door = scene1.doors.find((d) => d.eventId === 2);
        const doorPoint = door
          ? roP2WorldTapPoint(door, banner.cursor, { camX: banner.cursor.camX, camY: banner.cursor.camY })
          : null;
        return { steps, entry: 'scene 1', banner, scene1, doorPoint };
      }
      await waitForIdleAndBanner(ctx, `${label}:scene1-entry`);
      return { steps, entry: 'scene 1' };
    }
    steps.push(await roP2DrainToWorldIdle(ctx, { label: `${label}:door${pass}-drain` }));
  }
  const nav = await readRoP2WorldNav(ctx);
  throw new Error(
    `rop2 world input walk stalled: the touch-only hub-key chain never reached scene 1 (mapId=${nav.map}, `
    + `last verb=${nav.verb}, last dispatch=${JSON.stringify(nav.dispatch)}). The coin-arm, the ev14 op21 hand-off `
    + 'and the combine are asserted above; this names the remaining gap rather than faking a transition.',
  );
}

/** Advance the scene-1 ENTRY waits (the cond-0 -> func0 chunk shows its text
 *  at the text opcodes, which park on wait:dialogue) until the op48 map-title
 *  banner owns input (`wait:title`) or the room goes idle. Taps outside the
 *  softkey zones are the native OK advance; a swallowed/gated tap can never
 *  hurry the banner. Returns the nav snapshot at that instant. */
async function advanceEntryToBanner(ctx, label, { timeoutMs = 8000 } = {}) {
  const page = ctx.page;
  const started = Date.now();
  for (;;) {
    const nav = await readRoP2WorldNav(ctx);
    if (nav.state === 'wait:title' || nav.state === 'idle') return nav;
    if (nav.state === 'wait:dialogue' || nav.state === 'wait:popup') {
      const before = await readWaitSignature(page);
      await tapCanvasLogical(ctx, 120, 200, `${label}:entry-advance`);
      // [p2-F5] same OK-to-complete re-tap rule as roP2DrainToWorldIdle:
      // the first entry-dialogue OK is swallowed by the typing reveal
      // (@0x3d270 cursor jump, verdict 'advance-reveal') — tap AGAIN or the
      // poll below starves on an unmoved signature.
      // Same bounded re-tap as roP2DrainToWorldIdle: one OK per pause stop
      // (0x60) of the entry text, and a dwell box swallows OKs until it closes.
      for (let extra = 0; extra < 4; extra += 1) {
        await ctx.page.waitForTimeout(240);
        const afterReveal = await readWaitSignature(page);
        if (!(afterReveal.state === nav.state && afterReveal.key === before.key && /:advance-reveal$/.test(afterReveal.softkey))) break;
        await tapCanvasLogical(ctx, 120, 200, `${label}:entry-advance-reveal${extra + 2}`);
      }
      await poll(page, async () => {
        const sig = await readWaitSignature(page);
        if (sig.state !== nav.state) return { ok: true, value: sig.state };
        if (sig.key !== before.key) return { ok: true, value: `chained:${sig.key.slice(0, 40)}` };
        return { ok: false, detail: `${nav.state} ${sig.softkey}` };
      }, { timeoutMs: 6000, intervalMs: 60, describe: `${label}: ${nav.state} advanced` });
      continue;
    }
    if (Date.now() - started > timeoutMs) {
      throw new Error(`${label}: scene-1 entry never raised the title banner (state ${nav.state}, map ${nav.map})`);
    }
    await page.waitForTimeout(120);
  }
}

/** Drain the scene-entry waits (dialogue first, corrected engine) and then
 *  wait out the scene-entry title banner: the rAF pump ticks the +0x370
 *  counter to -1 on its own; taps in between must be REFUSED, never tick. */
async function waitForIdleAndBanner(ctx, label) {
  await advanceEntryToBanner(ctx, label, { timeoutMs: 20_000 });
  await poll(ctx.page, async () => {
    const st = await ctx.page.evaluate(() => {
      const d = document.getElementById('game')?.dataset ?? {};
      return { state: d.rop2State ?? '', map: d.rop2Map ?? '' };
    });
    if (st.map !== '1') throw new Error(`${label}: left scene 1 (map ${st.map})`);
    return st.state === 'idle' ? { ok: true, value: st } : { ok: false, detail: `${st.state}` };
  }, { timeoutMs: 15_000, intervalMs: 100, describe: `${label}: banner drains to idle` });
}

/** One logical point inside the frozen menu's slot cell / ItemPop row,
 *  probed through the exported native hit tests (never guessed). */
function slotPoint(idx) {
  for (let y = 100; y <= 199; y += 1) {
    for (let x = 30; x <= 209; x += 1) {
      if (slotAt(x, y) === idx) return { x, y };
    }
  }
  throw new Error(`rop2 world-tap: item grid slot ${idx} has no reachable point`);
}
function popupRowPoint(row) {
  for (let y = 200; y <= 340; y += 1) {
    for (let x = 60; x <= 179; x += 1) {
      if (popupRowAt(x, y) === row) return { x, y };
    }
  }
  throw new Error(`rop2 world-tap: ItemPop row ${row} has no reachable point`);
}

/** Open the native raster menu on its item leaf: MENU softkey -> strip
 *  ZONE 1. cf12436 renumbered the six leaves to [item,char,keyword,map,
 *  opt,sys] with the overview outside: zone i selects elem i-1
 *  (GameMenu_checkTouchPoint 0x4723c `sub r3,r5,#1` 0x472b4) and elem 0 is
 *  ItemMenu_OnMsgOpen 0x58b4c (0x47438 tail 0x47488), so the old
 *  "tap (104,200) -> menuTab 1 = item" pair is one leaf LEFT of the native
 *  (zone 2 -> elem 1 -> char). The point is derived from the committed
 *  stripTabAt hit test and the leaf is confirmed by the paint's tabKey.
 *  page.touchscreen.tap resolves when the input is DISPATCHED, not when the
 *  async product handler finishes: the first open pays for ensureRoP2MenuArt
 *  (manifest records, bank images, glyph font), so the open state is POLLED. */
async function openNativeItemMenu(ctx, label) {
  await tapCanvasLogical(ctx, 216, 390, `${label}:menu-open`);
  await poll(ctx.page, async () => {
    const st = await readRoP2WorldNav(ctx);
    return st.menu === 'open' ? { ok: true, value: st } : { ok: false, detail: `menu ${st.menu}` };
  }, { timeoutMs: 15_000, intervalMs: 80, describe: `${label}: MENU softkey opened the native menu` });
  let point = null;
  for (let y = 189; y <= 209 && !point; y += 1) {
    for (let x = 0; x <= 239; x += 1) {
      if (stripTabAt(x, y) === 0) { point = { x, y }; break; }
    }
  }
  assert.ok(point, `${label}: no committed stripTabAt point selects elem 0 (zone i -> i-1, 0x472b4)`);
  await tapCanvasLogical(ctx, point.x, point.y, `${label}:menu-tab-item`);
  await poll(ctx.page, async () => {
    const st = await readRoP2WorldNav(ctx);
    return st.menuTab === '0' && st.menuPaint?.tabKey === 'item'
      ? { ok: true, value: st } : { ok: false, detail: `tab ${st.menuTab} key ${st.menuPaint?.tabKey}` };
  }, { timeoutMs: 10_000, intervalMs: 60, describe: `${label}: item leaf` });
}

const PENDING_MENU_SOFTKEY_SUFFIXES = [
  ':touch-pending',
  ':defer-menu-first-frame',
  ':defer-menu-loading',
];

function isPendingMenuSoftkey(softkey) {
  return PENDING_MENU_SOFTKEY_SUFFIXES.some((suffix) => softkey.endsWith(suffix));
}

async function readMenuTapDataset(page) {
  return page.evaluate(() => {
    const d = document.getElementById('game')?.dataset ?? {};
    return {
      seq: Number(d.rop2TapSeq || 0),
      softkey: d.rop2SoftkeyTap ?? '',
      menu: d.rop2Menu ?? '',
      popup: d.rop2MenuPopup ?? '',
    };
  });
}

/** Wait for any latched/deferred menu touch to finish, then tap `(lx, ly)`
 *  and wait until the host consumes that tap (or closes the menu), retrying
 *  up to 3 attempts if the tap was dropped on a busy touch latch. */
async function tapMenuWaitConsumed(ctx, lx, ly, label) {
  await poll(ctx.page, async () => {
    const st = await readMenuTapDataset(ctx.page);
    return !isPendingMenuSoftkey(st.softkey)
      ? { ok: true, value: st }
      : { ok: false, detail: `pending softkey ${st.softkey}` };
  }, { timeoutMs: 4000, intervalMs: 30, describe: `${label}: menu touch latch clear` });

  for (let attempt = 1; attempt <= 3; attempt += 1) {
    const { seq: seqBefore } = await readMenuTapDataset(ctx.page);
    await tapCanvasLogical(ctx, lx, ly, label);
    const landed = await poll(ctx.page, async () => {
      const st = await readMenuTapDataset(ctx.page);
      const consumed = st.seq > seqBefore && !isPendingMenuSoftkey(st.softkey);
      return (consumed || st.menu === 'closed')
        ? { ok: true, value: st }
        : { ok: false, detail: `seq=${st.seq} (before=${seqBefore}) softkey=${st.softkey} menu=${st.menu}` };
    }, { timeoutMs: 6000, intervalMs: 30, describe: `${label}: menu tap consumed` });
    if (landed.menu === 'closed' || !landed.softkey.endsWith(':touch-dropped')) return landed;
    if (attempt < 3) {
      await ctx.page.waitForTimeout(60);
      continue;
    }
    throw new Error(`${label}: menu tap at (${lx},${ly}) dropped after 3 attempts (${landed.softkey})`);
  }
}

/** Wait for ItemPop to reach dataset.rop2MenuPopup === 'open'. */
async function waitItemPopOpen(ctx, label) {
  await poll(ctx.page, async () => {
    const popup = await ctx.page.evaluate(() => document.getElementById('game')?.dataset?.rop2MenuPopup ?? '');
    return popup === 'open' ? { ok: true, value: popup } : { ok: false, detail: popup };
  }, { timeoutMs: 8000, intervalMs: 60, describe: `${label}: ItemPop open by the second slot tap` });
}

/** Open `ItemPop` on `slotIndex` using the native two-tap rule (1 tap if the
 *  cursor is already on `slotIndex`, 2 taps if moving from another slot). */
async function openItemSlotPopup(ctx, slotIndex, label) {
  const initial = await readMenuTapDataset(ctx.page);
  if (initial.popup === 'open') return;
  const slot = slotPoint(slotIndex);
  await tapMenuWaitConsumed(ctx, slot.x, slot.y, `${label}:slot-${slotIndex}-a`);
  const afterFirst = await readMenuTapDataset(ctx.page);
  if (afterFirst.popup !== 'open') {
    await tapMenuWaitConsumed(ctx, slot.x, slot.y, `${label}:slot-${slotIndex}-b`);
  }
  await waitItemPopOpen(ctx, label);
}

/** Ack the result notice, then cancel leaf -> overview -> close (touch only). */
async function closeNativeMenuTouch(ctx, label) {
  await tapMenuWaitConsumed(ctx, 120, 200, `${label}:notice-ack`);
  await tapMenuWaitConsumed(ctx, 120, 395, `${label}:menu-cancel-1`);
  await tapMenuWaitConsumed(ctx, 120, 395, `${label}:menu-cancel-2`);
  await poll(ctx.page, async () => {
    const st = await readRoP2WorldNav(ctx);
    return st.menu === 'closed' ? { ok: true, value: st } : { ok: false, detail: `menu ${st.menu}` };
  }, { timeoutMs: 8000, intervalMs: 80, describe: `${label}: native menu closed after the touch sequence` });
  await roP2DrainToWorldIdle(ctx, { label: `${label}:menu-close-drain` });
}

/** ARM inventory slot `slotIndex` as the use item, touch only: MENU -> item
 *  leaf -> slot `slotIndex` (1 tap when already selected, 2 when moving;
 *  ItemPop opens at row 0) -> row 0 (use: ItemPop_select case 0 @0x5896c ->
 *  selectUseSlot -> Cursor_setItemCursor, cursorType 1) -> ItemPop tails
 *  GameMenu_Close so the menu closes itself. The world cursor is then armed —
 *  exactly what cond-13 `useItemEq(0)` reads when the coin is used on the
 *  gumball. Nothing is fabricated. */
async function armUseItemViaNativeMenu(ctx, slotIndex, label) {
  await openNativeItemMenu(ctx, label);
  await openItemSlotPopup(ctx, slotIndex, label);
  const use = popupRowPoint(0); // ItemPop row 0 = use (4-row table 0x589f8)
  // The popup opens with popupSel 0, so ONE tap on row 0 confirms (the default
  // cursor already satisfies the native two-tap rule); the menu then closes.
  await tapMenuWaitConsumed(ctx, use.x, use.y, `${label}:pop-use`);
  const nav = await poll(ctx.page, async () => {
    const st = await readRoP2WorldNav(ctx);
    return st.menu === 'closed' ? { ok: true, value: st } : { ok: false, detail: `menu ${st.menu}` };
  }, { timeoutMs: 8000, intervalMs: 80, describe: `${label}: menu closed after the use tap (cursor armed)` });
  assert.ok(!nav.menuError, `${label}: the menu use gesture errored: ${nav.menuError}`);
  await roP2DrainToWorldIdle(ctx, { label: `${label}:menu-close-drain` });
}

/** Open the native raster menu and run the REAL combine gesture, touch only:
 *  MENU softkey -> strip tab 0 (item leaf) -> open slot 0 ItemPop -> row 1
 *  (조합) twice (arm held=slot0) -> slot 1 twice (combine intent -> the item
 *  leaf's own merge; the result is NOT armed — mode 0) -> notice ack ->
 *  cancel/leaf and cancel/overview close it. A failed combine is a native
 *  no-op and the door below stays locked — the walk then names the gap. */
async function combineViaNativeMenu(ctx, label) {
  await openNativeItemMenu(ctx, label);
  const partner = slotPoint(1);
  const row1 = popupRowPoint(1); // ItemPop row 1 = combine (0x589f8 4-row table)
  await openItemSlotPopup(ctx, 0, `${label}:slot0`);
  await tapMenuWaitConsumed(ctx, row1.x, row1.y, `${label}:pop-combine-a`);
  await tapMenuWaitConsumed(ctx, row1.x, row1.y, `${label}:pop-combine-b`); // arm held=0
  await tapMenuWaitConsumed(ctx, partner.x, partner.y, `${label}:slot-1a`);
  await tapMenuWaitConsumed(ctx, partner.x, partner.y, `${label}:slot-1b`); // partner -> combine intent
  const nav = await readRoP2WorldNav(ctx);
  assert.ok(!nav.menuError, `${label}: the menu combine gesture errored: ${nav.menuError}`);
  await closeNativeMenuTouch(ctx, label);
}

/** Read the current map idle state + banner gate without dispatching. */
export async function readRoP2WorldState(page) {
  const st = await page.evaluate(() => {
    const d = document.getElementById('game')?.dataset ?? {};
    const read = (k) => { try { return d[k] ? JSON.parse(d[k]) : null; } catch { return null; } };
    return {
      state: d.rop2State ?? '', map: d.rop2Map ?? '',
      tap: read('rop2WorldTap'), verb: d.rop2WorldVerb ?? '', gate: read('rop2WorldGate'),
      dispatch: read('rop2WorldDispatch'), cursorAnchor: read('rop2WorldCursor'),
      softkey: d.rop2SoftkeyTap ?? '', softkeyError: d.rop2SoftkeyError ?? '', hostError: d.rop2HostError ?? '',
    };
  });
  assertNoRoP2HostErrors({ tapError: st.softkeyError, hostError: st.hostError }, 'rop2-world');
  return st;
}

/** Assert the world tap verdict names the requested edge and dispatch moved
 *  the room (used by the map-edge case). */
export async function roP2TapEdgeBand(ctx, { dir = 1, label = 'edge-tap' } = {}) {
  const nav = await readRoP2WorldNav(ctx);
  const cam = effectiveCamera(nav);
  const view = nav.cursor;
  // DOWN band: cursor y in [mapH-15, mapH-8]; pick x centre of the window.
  const wx = Math.min(Math.max(cam.camX + (view.showW >> 1), 9), view.mapW - 8);
  const wy = dir === 1 ? Math.min(view.mapH - 8, view.mapH - 10) : 10;
  const lx = wx - cam.camX + view.showX;
  const ly = wy - cam.camY + view.showY;
  await roP2WaitOkIdle(ctx, label);
  const beforeSeq = roP2LastOkSeq(await readRoP2WorldNav(ctx));
  await tapCanvasLogical(ctx, lx, ly, label);
  await waitForSoftkey(ctx, lx, ly, label);
  const after = await roP2FreshTap(ctx, beforeSeq, label);
  assert.equal(after.tap?.type, 'edge', `${label}: expected the edge verdict, got ${JSON.stringify({ tap: after.tap, verb: after.verb })}`);
  assert.equal(after.tap.dir, dir, `${label}: native dir code ${after.tap.dir} != ${dir}`);
  const fired = await roP2WaitOkDispatch(ctx, after.tap, label);
  let dispatch = fired.dispatch;
  if (dispatch && dispatch.completed !== true && dispatch.waitAfter && dispatch.mapAfter === dispatch.mapBefore) {
    // The crossing chunk parked on a pump-owned wait (its screen fade) before
    // op46 — the host closes the journal (completed:true) once the room
    // changes; read that one.
    dispatch = await poll(ctx.page, async () => {
      const dd = await ctx.page.evaluate(() => {
        try { return JSON.parse(document.getElementById('game')?.dataset?.rop2WorldDispatch ?? 'null'); } catch { return null; }
      });
      return dd && dd.completed === true && dd.okSeq === after.tap.okSeq ? { ok: true, value: dd } : { ok: false, detail: JSON.stringify(dd) };
    }, { timeoutMs: 15000, intervalMs: 60, describe: `${label}: the parked crossing completed` });
  }
  return { tap: after.tap, verb: fired.verb, dispatch, gate: fired.gate };
}
