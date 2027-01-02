// @ts-check
/**
 * Pack-2 host world input (cursor2 pipeline).
 *
 * Owns the idle-room tap/keypad/OK paths, the world nav (cursor + camera),
 * the sprite/hotspot scan list, the room-timer poll after input, and the
 * shared post-dispatch journal. Extracted from `src/packs/rop2/index.js`
 * lines 952-2213; every ARM `@ 0x...` provenance comment and dataset key is
 * preserved verbatim.
 */

import { installRoP2DefaultFrameRate } from '../domain/cadence.js';
import {
  ROP2_DIR,
  ROP2_EDGE_NONE,
  ROP2_EVENT_NONE,
  ROP2_TRIGGER_ENTRY,
  ROP2_TRIGGER_OK,
  cursorHandoffRescanRoP2,
  cursorInitRoP2,
  cursorRefreshRoP2,
  cursorStepRoP2,
  hitTestRoP2,
  resolveWorldTapRoP2,
  rop2MapViewRect,
  worldInputEnabledRoP2,
} from '../domain/cursor.js';
import { applyRoP2Patch } from '../domain/patches/policy.js';
import { getEachMapSitu } from '../domain/state.js';
import { rop2SceneBackdropId } from './boot.js';
import { spriteResourceNames } from '../presentation/render/room.js';
import { parseSpriteRecord, resolvePlacedSpriteCollision } from '../presentation/render/sprite.js';
import {
  ROP2_GF_DEFERRED_KEYS,
  rop2CursorMoveStep,
  rop2GameFrameKeyGate,
  rop2GameFrameKeyPressed,
  rop2GameFrameKeyProcTail,
  rop2GameFrameKeyReleased,
  rop2MiniGameKeyReleased,
} from '../presentation/ui/key-latch.js';
import { ROP2_KEY, ROP2_NOKEY, rop2KeyIntent } from '../presentation/ui/keys.js';
import { readRop2WallMs } from './state.js';

const ROP2_FALLBACK_POLICY = Object.freeze({ isEnabled: () => false, patchFired: () => {} });

/**
 * @param {any} c
 * @param {string} id
 * @param {string} site
 * @param {any} [detail]
 * @returns {boolean}
 */
function applyRop2WorldPatchFlag(c, id, site, detail = null) {
  const policy = c.patchPolicy;
  if (!policy) return false;
  return applyRoP2Patch(policy, id, site, detail);
}

/**
 * @param {any} c
 * @param {number} rawMs
 * @param {string} site
 * @returns {number}
 */
function clampRop2WorldWallDelta(c, rawMs, site) {
  const floored = Math.floor(rawMs);
  return floored < 0 && applyRop2WorldPatchFlag(c, 'ROP2-B24', site, { rawDeltaMs: floored }) ? 0 : floored;
}

/**
 * @param {any} c
 * @returns {number}
 */
function readRop2WorldClockAnchor(c) {
  if (c.rop2.chapterClockSampleAt > 0) return c.rop2.chapterClockSampleAt;
  if (c.rop2.gameplayResumeAt > 0) return c.rop2.gameplayResumeAt;
  return c.rop2.lastClockSampleAt > 0 ? c.rop2.lastClockSampleAt : 0;
}

/**
 * Cursor_setShow: the world cursor is drawn only while the GameFrame owns the
 * frame — GameMenu_OnMsgOpen @ 0x4a004 / QuickMenu_OnMsgOpen @ 0x709d4 hide it
 * (boot also hides it while an event runs, @ 0x39bac).
 * S10-R4-02: GameMenu_Process @ 0x45988 is a bare `bx lr`; freeze EventMgr
 * textbox typing while in-game notebook is open.
 *
 * Map_getCameraState @ 0x5d1e4 = s8 [GOT+0x7d4], the byte Map_setCameraState
 * at 0x5c4b8 writes — the VM mirrors it as camFx.state (op49..62 ramps, op54
 * fade: 3..20). Any non-zero state closes GameFrame_KeyProc @ 0x44d64.
 * @param {any} c
 * @returns {number}
 */
function rop2WorldCameraState(c) {
  const s = c.rop2.session;
  const camState = (s.camFx?.state ?? 0) | 0;
  if (camState !== 0) return camState;
  return (s.wait === 'camera' || s.cameraEffOn === true || s.cameraPhase !== null) ? 1 : 0;
}

/**
 * @param {any} c
 * @returns {boolean}
 */
function rop2WorldNavStale(c) {
  const nav = c.state.world.nav;
  const session = c.rop2.session;
  return !nav || nav.mapId !== session.mapId || nav.block !== (session.camFx ?? null);
}

/**
 * The nav must be reseeded: the live camera/cursor are the VM's blocks; a
 * scripted move re-runs the Cursor_moveX/Y tail through these getters.
 * @param {any} c
 * @param {any} nav
 * @param {any} session
 * @returns {void}
 */
function rop2BindNavToVmBlocks(c, nav, session) {
  if (typeof session.getRoomCamera !== 'function' || typeof session.getRoomCursor !== 'function') return;
  let held = nav.cursor;
  Object.defineProperty(nav, 'camera', {
    enumerable: true,
    get: () => session.getRoomCamera(),
    set: (camera) => { session.setRoomCamera(camera.x, camera.y); },
  });
  Object.defineProperty(nav, 'cursor', {
    enumerable: true,
    get: () => {
      const live = session.getRoomCursor();
      // ORIGINAL-BUG P2-S05-R3-01: Cursor_moveCenter @ 0x311d0 tail-calls only Cursor_checkObject @ 0x306fc, preserving any prior cursor[+0x1e] edge across camera recentering.
      const recenteredObjectOnly = live.recentered === true;
      if (recenteredObjectOnly || live.x !== held.x || live.y !== held.y) {
        session.clearRoomCursorRecentered?.();
        if (recenteredObjectOnly) {
          const r = cursorHandoffRescanRoP2({ ...held, x: live.x, y: live.y }, rop2WorldData(c));
          held = r.cursor;
          nav.hover = r.hover;
          c.rop2.setRoomCursor?.({
            sceneId: nav.mapId, x: held.x, y: held.y, verb: 'refresh',
            refreshed: { edgeDir: r.edgeDir, hover: r.hover, objectOnly: true },
            doors: session.game.doors ?? [],
            keyLatch: c.state.input.keyLatch,
          });
        } else {
          const r = cursorRefreshRoP2({ ...held, x: live.x, y: live.y }, session.getRoomCamera(), nav.view, rop2WorldData(c));
          held = r.cursor;
          nav.hover = r.hover;
          c.rop2.setRoomCursor?.({
            sceneId: nav.mapId, x: held.x, y: held.y, verb: 'refresh',
            refreshed: { edgeDir: r.edgeDir, hover: r.hover }, doors: session.game.doors ?? [],
            keyLatch: c.state.input.keyLatch,
          });
        }
      }
      return held;
    },
    set: (cursor) => { held = cursor; session.clearRoomCursorRecentered?.(); session.setRoomCursor(cursor.x, cursor.y); },
  });
}

/**
 * Hand the cursor sprite its new position + the visual verb (the
 * checkMapEdge/checkObject tail of a move, Cursor_pressOkKey, or the
 * synchronous Cursor_doingOkKey) — boot owns the per-frame cells.
 * @param {any} c
 * @param {any} nav
 * @param {string} verb
 * @param {any} [extra]
 * @returns {any}
 */
function rop2PublishRoomCursor(c, nav, verb, extra = {}) {
  if (typeof c.rop2.setRoomCursor !== 'function' || !nav) return null;
  // cursor[+0x1b]: only a moveAndCheck step stamps the direction — the step
  // publish carries nav.cursor.lastDir (written by cursorStepRoP2 alone) and
  // the motion publish its own dir; tap/scripted/press verbs carry none, so
  // the foot→examine restore keeps the last step's
  // (pointer moves never write it: moveDirectY tails to moveY @ 0x315f0).
  const dir = verb === 'motion' ? extra.motion?.dir ?? null : verb === 'refresh' ? nav.cursor.lastDir ?? null : null;
  return c.rop2.setRoomCursor({
    sceneId: nav.mapId, x: nav.cursor.x, y: nav.cursor.y, verb,
    refreshed: extra.refreshed ?? null, doors: c.rop2.session.game.doors ?? [],
    motion: extra.motion ?? null, dir,
    // Cursor_changeFootCursor @ 0x30178/@ 0x30180 clears the held-move latch
    // together with the visual half-rate byte.
    keyLatch: c.state.input.keyLatch,
  });
}

/**
 * Hand the LIVE camera to the room painter (Map_drawMap @ 0x5f190-0x5f198
 * reads [camera+0x14]/[+0x16] every frame). Returns true when it changed.
 * @param {any} c
 * @param {any} nav
 * @returns {boolean}
 */
function rop2PublishRoomCamera(c, nav) {
  if (typeof c.rop2.setRoomCamera !== 'function' || !nav) return false;
  const prev = c.state.world.cameraPainted;
  c.rop2.setRoomCamera({ sceneId: nav.mapId, x: nav.camera.x, y: nav.camera.y });
  c.state.world.cameraPainted = { mapId: nav.mapId, x: nav.camera.x, y: nav.camera.y };
  return !prev || prev.mapId !== nav.mapId || prev.x !== nav.camera.x || prev.y !== nav.camera.y;
}

/**
 * @param {any} c
 * @param {any} nav
 * @returns {void}
 */
function rop2PublishNavCursor(c, nav) {
  // [tick-fix] the inspect anchor keeps the view words on every publish
  // (a cursor move used to drop them, so a harness reading showY after a
  // key/tap saw undefined).
  const view = nav.view ?? {};
  c.state.world.navPublished = `${nav.mapId}:${nav.cursor.x}:${nav.cursor.y}:${nav.camera.x}:${nav.camera.y}`;
  c.canvas.dataset.rop2WorldCursor = JSON.stringify({
    mapId: nav.mapId,
    cursorX: nav.cursor.x, cursorY: nav.cursor.y,
    camX: nav.camera.x, camY: nav.camera.y,
    showX: view.showX, showY: view.showY, showW: view.showW, showH: view.showH,
    mapW: view.mapW, mapH: view.mapH,
    edgeDir: nav.cursor.edgeDir ?? ROP2_EDGE_NONE,
  });
}

/**
 * Cursor_initValue @ 0x3126c + Map_initVar @ 0x5c34c on a map load/re-entry.
 * S11-05: an event dispatched from Cursor_doingOkKey @ 0x30dd4 runs INSIDE
 * GameFrame_Render @ 0x45850 (Cursor_drawCursor @ 0x31170). The renderer already
 * loaded into MainFrame_Render @ 0x5b81c is the GameFrame one, so the new
 * EventMgr layer (dialogue/popup/select) must wait for the next native render.
 *
 * GameFrame_Process first-draw flag [+0x4]: set by SetFirstDraw @ 0x4328c
 * (called from SetElementFunc @ 0x432f4 on every element-reinstall handoff),
 * cleared after the one checkObject rescan @ 0x4592c. The rescan re-runs
 * Cursor_checkObject at the stationary cursor once on the first idle
 * GameFrame — NOT every frame (S05-06).
 * @param {any} c
 * @returns {void}
 */
function rop2ResetWorldNav(c) {
  c.state.world.firstDrawPending = true;
  const session = c.rop2.session;
  // [p2-F5] F1 deferred-1: a map load re-arms the GameFrame element
  // (GameFrame_changeLoadRes @ 0x44c2c / Map_initVar @ 0x5c41c clears the
  // camera cells) — the quick bag never survives it.
  if (c.state.qm.active?.open) {
    c.state.qm.active.open = false;
    c.rop2QmPublish?.({ verdict: 'map-load' });
  }
  const scene = c.rop2.pack2.scenario.byScene.get(session.mapId);
  const dims = scene ? c.rop2.pack2.imageDimensions.get(rop2SceneBackdropId(scene)) : null; // [map+4] room id (@ 0x60fe8)
  if (!scene || !dims) {
    c.state.world.nav = null;
    c.canvas.dataset.rop2WorldCursor = '';
    return;
  }
  const view = rop2MapViewRect(dims.w, dims.h); // Map_initVar 0x5c34c
  const nav = {
    mapId: session.mapId,
    // The Map_initVar block this nav was seeded from: the VM replaces
    // session.camFx on EVERY map load (enterMap = Map_initVar
    // @ 0x5c41c-0x5c438), so a re-entry of the same map id re-seeds too.
    block: session.camFx ?? null,
    view,
    cursor: cursorInitRoP2(view, session.game.titleBannerStep ?? -1), // @ 0x3126c
    camera: { x: view.camX, y: view.camY }, // Map_initVar seed @ 0x5c3f0/@ 0x5c414
  };
  c.state.world.nav = nav;
  rop2BindNavToVmBlocks(c, nav, session);
  rop2PublishRoomCamera(c, nav);
  // Cursor_initValue @ 0x3126c: the cursor sprite restarts idle/examine (at the
  // VM cursor position; a move the entry script made re-derives edge/hover on
  // the next nav.cursor read, after this init).
  const seedPos = typeof session.getRoomCursor === 'function' ? session.getRoomCursor() : nav.cursor;
  c.rop2.setRoomCursor?.({ sceneId: nav.mapId, x: seedPos.x, y: seedPos.y, verb: 'init' });
  c.canvas.dataset.rop2WorldCursor = JSON.stringify({
    mapId: session.mapId,
    cursorX: nav.cursor.x, cursorY: nav.cursor.y,
    camX: nav.camera.x, camY: nav.camera.y,
    showX: view.showX, showY: view.showY, showW: view.showW, showH: view.showH,
    mapW: view.mapW, mapH: view.mapH,
  });
}

/**
 * Native hide rule (Cursor_checkObject ani phase @ 0x30950): kind-3 records
 * with entry[0x0a]==0 are skipped — hidden sprites are untappable. The VM
 * reduces op36 (Objects_setShow via EventMgr_setObjScript @ 0x3f01c/@ 0x3ae14:
 * kind u8 [0xe], index s8 [0xf], show==1 [0x10]) to objScript effects, so the
 * host folds them here — last write wins per kind-3 index (list position, same
 * convention as pack 3), default visible (loader default). The list cache
 * busts when the effect bank grows, so a mid-room hide/show applies to the
 * next tap instead of sticking stale.
 * @param {any} session
 * @returns {Map<string, boolean>}
 */
function buildRop2WorldShowMap(session) {
  const show = new Map();
  if (session.objShow instanceof Map) {
    for (const [k, v] of session.objShow.entries()) show.set(k, v === 1);
    return show;
  }
  try {
    const effects = session.effects ?? [];
    let startIdx = 0;
    for (let idx = effects.length - 1; idx >= 0; idx -= 1) {
      if (effects[idx]?.type === 'mapEnter') {
        startIdx = idx;
        break;
      }
    }
    for (let idx = startIdx; idx < effects.length; idx += 1) {
      const fx = effects[idx];
      if (fx?.type !== 'objScript' || fx?.opcode !== 36) continue;
      const ops = fx.operands ?? [];
      if (!Number.isInteger(ops[0]) || !Number.isInteger(ops[1]) || !Number.isInteger(ops[2])) continue;
      const kind = ops[0] & 0xff;
      const index = ops[1] >= 0x80 ? ops[1] - 0x100 : ops[1]; // ldrsb [0xf]
      show.set(`${kind}:${index}`, (ops[2] & 0xff) === 1);
    }
  } catch { /* expected: show fold is best-effort; unknown shapes stay visible */ }
  return show;
}

/**
 * @param {any} c
 * @param {any} colObj
 * @returns {{ x: number, y: number, w: number, h: number }}
 */
function resolveRop2WorldObjRect(c, colObj) {
  if (!colObj) return { x: 0, y: 0, w: 0, h: 0 };
  if (colObj.colX === -1 && (colObj.colY !== 0 || colObj.colW !== 0 || colObj.colH !== 0)) {
    const patched = c.patchPolicy && applyRoP2Patch(c.patchPolicy, 'ROP2-B17', 'Objects_getEvtObjCol:colx-sentinel', {
      colX: colObj.colX, colY: colObj.colY, colW: colObj.colW, colH: colObj.colH,
    });
    if (patched) return { x: 0, y: 0, w: 0, h: 0 };
  }
  return { x: colObj.colX, y: colObj.colY, w: colObj.colW, h: colObj.colH };
}

/**
 * @param {any} c
 * @param {any[]} raw
 * @param {string} definition
 * @returns {any}
 */
function readRop2SpriteDef(c, raw, definition) {
  const cache = c.state.art.spriteDefCache;
  let rec = cache.get(definition);
  if (rec !== undefined) return rec;
  const entry = raw.find((item) => item.name === definition && item.payloadHex);
  rec = entry
    ? parseSpriteRecord(Uint8Array.from(String(entry.payloadHex).match(/../g) ?? [], (h) => Number.parseInt(h, 16)), entry.name, { policy: c.patchPolicy ?? ROP2_FALLBACK_POLICY })
    : null;
  cache.set(definition, rec);
  return rec;
}

/**
 * @param {any} c
 * @param {any} scene
 * @param {any[]} raw
 * @param {Map<string, boolean>} showMap
 * @returns {any[]}
 */
function buildRop2WorldObjList(c, scene, raw, showMap) {
  const motions = c.rop2.session.game.spriteMotions ?? {};
  const list = [];
  for (const [i, placed] of (scene?.sprites ?? []).entries()) {
    // No 0x8000 flag: the record still loads with id -999 (@ 0x6e17c) and is
    // scan-tested in order (current-motion box + shown) — it shadows later
    // hotspots (@ 0x30a24) instead of being skipped.
    const eventId = Number.isInteger(placed.eventId) ? placed.eventId : ROP2_EVENT_NONE;
    const { definition } = spriteResourceNames(placed.resourceId);
    const rec = readRop2SpriteDef(c, raw, definition);
    const act = Number.isInteger(motions[i]) ? motions[i] : 0;
    const shownVal = showMap.get(`3:${i}`);
    const shown = shownVal !== undefined ? shownVal : true;
    const col = shown !== false
      ? resolvePlacedSpriteCollision(rec, act, eventId, c.patchPolicy ?? ROP2_FALLBACK_POLICY)
      : (rec?.collision?.[act] ?? null);
    list.push({
      x: placed.x, y: placed.y, eventId, enabled: shown !== false,
      // ORIGINAL-BUG P2-S19-11: a later sprite cell's colX=-1 keeps the earlier Y/W/H and still blocks.
      rect: resolveRop2WorldObjRect(c, col),
    });
  }
  return list;
}

/**
 * The ani (Cursor_checkObject 0x308e8 kind-3) scan list: EVERY placed sprite
 * in list order — a record WITHOUT the 0x8000 event flag still loads with id
 * -999 (Objects_loadObject @ 0x6e17c) and shadows later hotspots in the ordered
 * scan (@ 0x30a24) — each with `rect` resolved through
 * src/render/rop2/sprite.js record.collision[action] — SP_getColX/Y/W/H
 * 0x719e0 read the CURRENT motion: the VM's LIVE kind-3 action
 * (game.spriteMotions[i], written by op33/Objects_setMotion @ 0x6d2b4, loader
 * default 0 - Objects_loadObject 0x6e1cc). Every sprite pickup consumes its
 * hotspot this way (the post-pickup action's box is empty); pinning action 0
 * kept consumed hotspots live for re-taps. A record without a collision TABLE
 * (no table / out-of-range action) keeps a zero-size rect; the loaded tuple
 * itself is used VERBATIM, including colX -1 (native Objects_getEvtObjCol
 * kind3 @ 0x6d518 returns SP_getColX/Y/W/H @ 0x719e0-0x71a1c without a sentinel
 * test, and Cursor_checkObject @ 0x309d0 still tests that ghost box). (The room
 * planner still draws action 0 - renderer-owned; see the acquire-once DIFF.)
 * @param {any} c
 * @returns {any[]}
 */
function rop2WorldObjects(c) {
  const session = c.rop2.session;
  const mapId = session.mapId;
  const fxLen = Array.isArray(session.effects) ? session.effects.length : 0;
  const ani = c.state.world.ani;
  if (ani && ani.mapId === mapId && ani.fxLen === fxLen) return ani.list;
  const scene = c.rop2.pack2.scenario.byScene.get(mapId);
  const raw = c.rop2.pack2.sprites?.raw?.sprites ?? [];
  const showMap = buildRop2WorldShowMap(session);
  const list = buildRop2WorldObjList(c, scene, raw, showMap);
  c.state.world.ani = { mapId, fxLen, list };
  return list;
}

/**
 * @param {any} c
 * @returns {any}
 */
function rop2WorldData(c) {
  const g = c.rop2.session.game;
  return {
    doors: g.doors ?? [],
    objects: rop2WorldObjects(c),
    zones: (g.zones ?? []).map(/** @param {any} z @param {any} idx */ (z, idx) => {
      const show = c.rop2.session.objShow?.get(`4:${idx}`);
      return show !== undefined ? { ...z, enabled: show === 1 } : z;
    }),
    edgeMap: g.edgeMap ?? [],
    policy: c.patchPolicy ?? ROP2_FALLBACK_POLICY,
  };
}

/**
 * Publish the +0x370 banner/camera gate state for a refused tap.
 * @param {any} c
 * @param {string | null} reason
 * @param {{ accepted?: boolean }} [options]
 * @returns {void}
 */
function rop2PublishWorldGate(c, reason, { accepted = false } = {}) {
  const g = c.rop2.session.game;
  c.canvas.dataset.rop2WorldGate = JSON.stringify({
    accepted,
    reason: accepted ? null : reason,
    titleBannerStep: g.titleBannerStep ?? -1, // signed: -1 open, 0..25 banner
    cameraState: rop2WorldCameraState(c),
    wait: c.rop2.session.wait ?? null,
  });
}

/**
 * @param {any} c
 * @param {any} nav
 * @param {number} lx
 * @param {number} ly
 * @param {number} cameraState
 * @returns {any}
 */
function readRop2WorldTapVerdict(c, nav, lx, ly, cameraState) {
  const session = c.rop2.session;
  // The screen<->world conversion reads the LIVE camera (Map_getCameraY
  // @ 0x31684 / Map_getCameraX @ 0x3222c) and the renderer paints with the
  // same words (boot.roomOrigin, Map_drawMap @ 0x5f190-0x5f198): a tap near
  // the dead band scrolls the camera (Cursor_moveX/Y → Map_moveCameraX/Y
  // @ 0x31774/@ 0x31428) and the next tap converts through the moved one.
  return resolveWorldTapRoP2({
    g: session.game, logicalX: lx, logicalY: ly,
    cursor: nav.cursor, camera: nav.camera, view: nav.view,
    world: rop2WorldData(c), cameraState,
    keyLatched: c.state.input.keyLatch.code !== ROP2_NOKEY,
  });
}

/**
 * Every moved verdict (the partial Y-only one, the camera-gated one and the
 * dispatching ones) leaves the cursor AND the camera where
 * GameFrame_checkTouchPoint put them — the touch move is not gated.
 * @param {any} c
 * @param {any} nav
 * @param {any} verdict
 * @returns {boolean}
 */
function applyRop2WorldTapMove(c, nav, verdict) {
  if (!verdict.cursor) return false;
  // GameFrame_checkTouchPoint @ 0x42e5c runs Cursor_forTouchMoveY @ 0x42ef0
  // (full Y move + checkMapEdge + checkObject tail) BEFORE Cursor_forTouchMoveX
  // @ 0x42f5c (full X move + checkMapEdge + checkObject tail), so any
  // intermediate foot transition at (oldX,newY) resets half-rate/fast-motion.
  if (verdict.afterY) {
    nav.cursor = verdict.afterY.cursor;
    nav.camera = { x: verdict.afterY.camera.x, y: verdict.afterY.camera.y };
    nav.hover = verdict.afterY.hover ?? null;
    rop2PublishRoomCursor(c, nav, 'refresh', { refreshed: { edgeDir: verdict.afterY.edgeDir, hover: verdict.afterY.hover } });
  }
  nav.cursor = verdict.cursor;
  nav.camera = { x: verdict.camera.x, y: verdict.camera.y };
  nav.hover = verdict.hover ?? null;
  rop2PublishRoomCamera(c, nav);
  // the cursor sprite moved too (its foot/hover look follows the
  // checkMapEdge + checkObject tail): the frame owes a repaint.
  rop2PublishRoomCursor(c, nav, 'refresh', { refreshed: { edgeDir: verdict.edgeDir, hover: verdict.hover } });
  rop2PublishNavCursor(c, nav);
  return true;
}

/**
 * @param {any} c
 * @param {any} nav
 * @param {number} lx
 * @param {number} ly
 * @param {any} verdict
 * @param {boolean} cameraMoved
 * @returns {Promise<string>}
 */
async function publishRop2WorldGatedTap(c, nav, lx, ly, verdict, cameraMoved) {
  const d = c.canvas.dataset;
  rop2PublishWorldGate(c, verdict.reason);
  // Camera gate: the -5 stays latched (KeyProc @ 0x44d84 returns without the
  // -9999 store) — the pump presses it once the state is 0.
  if (verdict.okPending === true) c.state.world.okLatch = { mapId: nav.mapId };
  d.rop2WorldTap = JSON.stringify({
    x: lx, y: ly, type: verdict.type, reason: verdict.reason, mapId: c.rop2.session.mapId,
    okPending: verdict.okPending === true,
    ...(verdict.cursor ? { cursorX: nav.cursor.x, cursorY: nav.cursor.y, camX: nav.camera.x, camY: nav.camera.y } : {}),
  });
  d.rop2WorldVerb = verdict.okPending === true ? `latched:${verdict.reason}` : `refused:${verdict.reason}`;
  if (cameraMoved) await Promise.resolve(c.rop2RepaintAfterTap?.());
  return `world:consume-gated:${verdict.reason}`;
}

/**
 * @param {any} c
 * @param {any} nav
 * @param {number} lx
 * @param {number} ly
 * @param {any} verdict
 * @param {boolean} cameraMoved
 * @returns {Promise<string>}
 */
async function publishRop2WorldOutsideTap(c, nav, lx, ly, verdict, cameraMoved) {
  const d = c.canvas.dataset;
  // Cursor_forTouchMoveY @ 0x31618-@ 0x31634 clears a stale [+0x21] latch
  // BEFORE testing the Y band (@ 0x31638).
  if (!verdict.cursor) rop2PublishRoomCursor(c, nav, 'touchGate');
  d.rop2WorldTap = JSON.stringify({
    x: lx, y: ly, type: verdict.type, mapId: c.rop2.session.mapId,
    ...(verdict.partial ? { partial: verdict.partial, cursorX: nav.cursor.x, cursorY: nav.cursor.y, camX: nav.camera.x, camY: nav.camera.y } : {}),
  });
  d.rop2WorldVerb = 'none:outside-map';
  if (cameraMoved) await Promise.resolve(c.rop2RepaintAfterTap?.());
  return 'world:consume-outside-map';
}

/**
 * @param {any} nav
 * @param {number} lx
 * @param {number} ly
 * @param {any} verdict
 * @returns {any}
 */
function buildRop2WorldTapBase(nav, lx, ly, verdict) {
  return {
    x: lx, y: ly, type: verdict.type, kind: verdict.hover?.kind ?? null,
    eventId: verdict.eventId ?? null,
    mapId: nav.mapId,
    cursorX: nav.cursor.x, cursorY: nav.cursor.y,
    camX: nav.camera.x, camY: nav.camera.y,
    edgeDir: verdict.edgeDir ?? null,
    dir: verdict.dir ?? null, edge: verdict.edge ?? null,
  };
}

/**
 * @param {any} c
 * @param {any} nav
 * @param {any} verdict
 * @param {any} tapBase
 * @param {boolean} cameraMoved
 * @returns {Promise<string>}
 */
async function runRop2WorldTapPress(c, nav, verdict, tapBase, cameraMoved) {
  const d = c.canvas.dataset;
  const hoverKind = verdict.hover?.kind ?? null;
  if (verdict.latchBusy === true) {
    // GameFrame_KeyPressed @ 0x43468: the touch-posted -5 is refused while a
    // key stands in _iKeyCode — the Y-then-X move above stands (and its
    // hover), but no OK press runs, nothing dispatches, and the slot is
    // untouched (a camera-gated earlier touch keeps its pending press).
    d.rop2WorldTap = JSON.stringify({ ...tapBase, latchBusy: true });
    d.rop2WorldVerb = 'cursor-move:latch-busy';
    if (cameraMoved) await Promise.resolve(c.rop2RepaintAfterTap?.());
    return 'world:move:latch-busy';
  }
  // Gate open: this frame's KeyProc presses the ONE latched -5 (a
  // camera-gated earlier touch shares the same key slot — never twice).
  c.state.world.okLatch = null;
  // GameFrame_checkTouchPoint @ 0x42f68-@ 0x42f78 posts -5 via nBASE_KeyPressed:
  // updates _iBKeyCode = -5 and _lBeforClickTime, breaking double-click chain
  // (S05-05).
  rop2GameFrameKeyPressed(c.state.input.keyLatch, ROP2_KEY.OK, performance.now(), performance.now());
  // Cursor_pressOkKey @ 0x30c2c: the OK motion (action 1) starts and the
  // [+0x21] latch is set; the verb it latched runs when the motion ends
  // (Cursor_doingOkKey, the room frame's okDone) — with nothing latched
  // the motion just plays out back to idle (@ 0x30e5c).
  rop2PublishRoomCursor(c, nav, 'press');
  c.state.world.okSeq += 1;
  tapBase.okSeq = c.state.world.okSeq;
  rop2PublishWorldGate(c, null, { accepted: true });
  d.rop2WorldTap = JSON.stringify(tapBase);
  if (verdict.type === 'move') {
    c.state.world.okPending = null;
    d.rop2WorldVerb = 'cursor-move';
    if (cameraMoved) await Promise.resolve(c.rop2RepaintAfterTap?.());
    return 'world:move';
  }
  if (verdict.type !== 'edge' && verdict.type !== 'hotspot') {
    throw new Error(`rop2 world input MISSING: no VM verb for tap verdict type ${String(verdict.type)}`);
  }
  c.state.world.okPending = {
    okSeq: c.state.world.okSeq, mapId: nav.mapId, block: nav.block, type: verdict.type, kind: hoverKind,
    edge: verdict.edge ?? null, trigger: verdict.trigger ?? null, eventId: verdict.eventId ?? null,
    verbLabel: verdict.type === 'edge'
      ? `moveEdge(${verdict.edge}):${verdict.trigger}`
      : `dispatchEvent(${verdict.trigger},${verdict.eventId})`,
  };
  d.rop2WorldVerb = `ok-anim:${verdict.type}`;
  await Promise.resolve(c.rop2RepaintAfterTap?.());
  return `world:press:${verdict.type}:${hoverKind ?? '-'}:${verdict.eventId ?? '-'}`;
}

/**
 * One idle-world canvas tap through the cursor2 pipeline. Returns the verdict
 * label published into dataset.rop2SoftkeyTap.
 * @param {any} c
 * @param {number} lx
 * @param {number} ly
 * @returns {Promise<string>}
 */
async function handleRoP2WorldTap(c, lx, ly) {
  const session = c.rop2.session;
  const d = c.canvas.dataset;
  if (rop2WorldNavStale(c)) rop2ResetWorldNav(c);
  const nav = c.state.world.nav;
  if (!nav) {
    d.rop2WorldTap = JSON.stringify({ x: lx, y: ly, type: 'no-geometry', mapId: session.mapId });
    d.rop2WorldVerb = 'none:no-geometry';
    return 'world:no-geometry';
  }
  // Cursor_forTouchMoveY @ 0x31618-@ 0x3162c: while the OK motion plays
  // ([+0x21] set, motion 1) the touch returns 0 before anything moves —
  // no cursor/camera move and no -5 (GameFrame_checkTouchPoint @ 0x42ef4
  // → MainFrame_initTouchPoint).
  if (c.rop2.roomCursorOkBusy?.() === true) {
    d.rop2WorldTap = JSON.stringify({ x: lx, y: ly, type: 'consume-ok-anim', mapId: session.mapId, okSeq: c.state.world.okSeq });
    d.rop2WorldVerb = 'none:ok-anim';
    return 'world:consume-ok-anim';
  }
  const cameraState = rop2WorldCameraState(c);
  const verdict = readRop2WorldTapVerdict(c, nav, lx, ly, cameraState);
  const cameraMoved = applyRop2WorldTapMove(c, nav, verdict);
  if (verdict.type === 'consume-gated') return publishRop2WorldGatedTap(c, nav, lx, ly, verdict, cameraMoved);
  if (verdict.type === 'consume-outside-map') return publishRop2WorldOutsideTap(c, nav, lx, ly, verdict, cameraMoved);
  const tapBase = buildRop2WorldTapBase(nav, lx, ly, verdict);
  return runRop2WorldTapPress(c, nav, verdict, tapBase, cameraMoved);
}

/**
 * The GameFrame element owns the keypad: a started run at a room-idle frame
 * with no menu / quick menu / QuikSave modal / minigame element
 * (GameFrame_SetElementFunc @ 0x43368 installs GameFrame_KeyPressed +
 * GameFrame_KeyReleased; every other element replaces both).
 * @param {any} c
 * @param {any} snap
 * @returns {boolean}
 */
function rop2GameFrameOwnsKeys(c, snap) {
  if (!c.state.session.gameStarted || c.state.mini.active || c.state.menu.active?.isOpen?.() || c.state.qm.active?.open) return false;
  if (c.rop2.menuLoading) return false;
  if (c.state.save.worldSaveStep !== 0 || c.state.save.collSaveStep !== 0) return false;
  if (!snap || snap.error || snap.wait !== null || (snap.queue?.length ?? 0) > 0) return false;
  return (c.rop2.session.funcQueue?.length ?? 0) === 0;
}

/**
 * @param {any} c
 * @returns {boolean}
 */
function rop2WorldInputOpenAtIdle(c) {
  const g = c.rop2.session.game;
  return worldInputEnabledRoP2({
    titleBannerStep: g.titleBannerStep ?? -1,
    cameraState: rop2WorldCameraState(c),
    keyLatched: true,
  });
}

/**
 * One GameFrame_KeyProc direction arm = Cursor_moveAndCheck @ 0x31c94 in a
 * native dir code with the LATCH's step.
 * @param {any} c
 * @param {number} dirCode
 * @param {number} [nowMs]
 * @returns {string}
 */
function rop2IdleCursorStep(c, dirCode, nowMs = readRop2WallMs(c)) {
  if (rop2WorldNavStale(c)) rop2ResetWorldNav(c);
  const nav = c.state.world.nav;
  if (!nav) return 'world:no-geometry';
  // [+0x21] && motion 1 (the OK press still animating) swallows the move.
  const step = rop2CursorMoveStep(c.state.input.keyLatch, dirCode, nowMs, {
    okAnimating: c.rop2.roomCursorOkBusy?.() === true,
    // S18-13: Cursor_moveAndCheck samples currentTime AGAIN on the slow path
    // (@ 0x32068 and the other arms); a crossing 500 ms boundary around
    // 0x3208c returns without moving. Feed the independent read.
    secondNowMs: readRop2WallMs(c),
    policy: c.patchPolicy ?? ROP2_FALLBACK_POLICY,
  });
  if (step.blocked) return 'world:step-blocked:ok-anim'; // @ 0x31cc8: the OK press still animates
  if (step.motion && step.motion.act === 2) rop2PublishRoomCursor(c, nav, 'motion', { motion: step.motion });
  const stepped = cursorStepRoP2(dirCode, { ...nav.cursor, step: Math.abs(step.delta) }, nav.camera, nav.view, rop2WorldData(c));
  const cursor = { ...stepped.cursor };
  delete (/** @type {any} */ (cursor)).step;
  nav.cursor = cursor;
  nav.camera = stepped.camera;
  nav.hover = stepped.hover;
  rop2PublishNavCursor(c, nav);
  // Cursor_moveX/Y's dead band moved the LIVE camera (@ 0x31774/@ 0x31428): the
  // room painter scrolls with it, and Cursor_drawCursor moved with the step.
  rop2PublishRoomCamera(c, nav);
  rop2PublishRoomCursor(c, nav, 'refresh', { refreshed: { edgeDir: stepped.edgeDir, hover: stepped.hover } });
  if (step.motion && step.motion.act === 3) rop2PublishRoomCursor(c, nav, 'motion', { motion: step.motion });
  void Promise.resolve(c.rop2RepaintAfterTap?.()).catch((error) => {
    c.canvas.dataset.rop2HostError = String(error?.message ?? error);
  });
  const dirName = ['up', 'down', 'left', 'right'][dirCode] ?? String(dirCode);
  return `world:step:${dirName}:${Math.abs(step.delta)}:${stepped.edgeDir !== ROP2_EDGE_NONE ? 'edge' : (stepped.hover?.latched ? 'latch' : 'open')}`;
}

/**
 * S05-14: GameFrame_drawTimer @ 0x457b4..0x457b8 invokes GameFrame_KeyReleased(-5)
 * immediately after dispatching the warning event, clearing any held direction
 * latch and resetting held cursor motion to standby.
 * @param {any} c
 * @param {any} session
 * @param {{ min: number, evt: number }} snapAlarm
 * @param {boolean} isTail
 * @param {any} firedKind
 * @param {number} fxBefore
 * @returns {boolean}
 */
function captureRop2DeferredAlarmResult(c, session, snapAlarm, isTail, firedKind, fxBefore) {
  if (!isTail || firedKind === null || snapAlarm.min < 0 || snapAlarm.evt < 0 || session._lastTimerPollDispatched === true) {
    return false;
  }
  const fxArr = Array.isArray(session.effects) ? session.effects : null;
  const rejectedAlarm = firedKind === 'alarm' || firedKind === 'alarm+expiry'
    || (fxArr ? fxArr.slice(fxBefore).some(/** @param {any} e */ (e) => e?.type === 'timerAlarm') : false);
  if (!rejectedAlarm || !applyRop2WorldPatchFlag(c, 'ROP2-B17', 'GameFrame_drawTimer:defer-render-tail-alarm', { alarmMinutes: snapAlarm.min, eventId: snapAlarm.evt, fired: firedKind })) {
    return false;
  }
  const t2 = session.game?.timer2;
  if (t2) {
    t2.tickAlarmMinutes = snapAlarm.min;
    t2.tickAlarmEventId = snapAlarm.evt;
  }
  if (fxArr) {
    for (let i = fxArr.length - 1; i >= fxBefore; i -= 1) {
      if (fxArr[i]?.type === 'timerAlarm') fxArr.splice(i, 1);
    }
  }
  return firedKind === 'alarm';
}

/**
 * @param {any} c
 * @param {any} session
 * @returns {void}
 */
function applyRop2RenderTailTimerEffects(c, session) {
  c.state.world.renderOwnedEventPending = true;
  if (session.wait === null && (session.funcQueue?.length ?? 0) === 0 && (session.pendingMinigame ?? null) === null) {
    c.state.world.firstDrawPending = true;
    installRoP2DefaultFrameRate();
    try { c.state.session.host?.audio?.handle?.({ type: 'gameFrameSetElement' }); } catch { /* expected: reducer */ }
    try { c.rop2?.noteGameFrameSetElement?.(); } catch { /* expected: badge */ }
  }
  try { c.rop2?.primeFrameArt?.(); } catch { /* expected: art bookkeeping */ }
  try { c.rop2?.noteDialogueArt?.(session.snapshot?.()); } catch { /* expected: art bookkeeping */ }
}

/**
 * @param {any} c
 * @param {any} session
 * @param {any} pollCtx
 * @returns {{ result: boolean, nextAnchor: number }}
 */
function handleRop2RoomTimerPollResult(c, session, pollCtx) {
  const { expiryWallAt, isTail, fired, alarmDeferred } = pollCtx;
  const result = fired !== null && !alarmDeferred;
  if (result) {
    if (Number.isFinite(session._lastTimerPollRemainMs)) c.rop2.heldTimerRemainMs = session._lastTimerPollRemainMs;
    const timerDispatched = session._lastTimerPollDispatched === true
      || session.wait !== null
      || (session.funcQueue?.length ?? 0) > 0
      || (session.pendingMinigame ?? null) !== null;
    if (!isTail && timerDispatched) applyRop2RenderTailTimerEffects(c, session);
    else if (!isTail) c.rop2?.clearPreRenderDispatch?.();
  } else if (!isTail) {
    c.rop2?.clearPreRenderDispatch?.();
  }
  const postTimer2 = session.game?.timer2;
  const keepAnchor = Boolean(postTimer2 && postTimer2.loaded && postTimer2.limitMs > 0 && !postTimer2.paused);
  return { result, nextAnchor: keepAnchor ? expiryWallAt : 0 };
}

/**
 * @param {any} c
 * @param {any} s
 * @param {any} timer2
 * @param {number} wallAt
 * @param {number} renderDeltaMs
 * @param {boolean} isTail
 * @returns {{ result: boolean, nextAnchor: number }}
 */
function runRop2PolledRoomTimer(c, s, timer2, wallAt, renderDeltaMs, isTail) {
  const snapMin = timer2 && Number.isInteger(timer2.tickAlarmMinutes) ? timer2.tickAlarmMinutes : -1;
  const snapEvt = timer2 && Number.isInteger(timer2.tickAlarmEventId) ? timer2.tickAlarmEventId : -1;
  const fxBefore = Array.isArray(s.effects) ? s.effects.length : 0;
  let expiryWallAt = wallAt;
  const fired = s.pollRoomTimer(() => {
    const sample2 = readRop2WallMs(c);
    const rawExpiry = sample2 - wallAt;
    const clampedExpiry = clampRop2WorldWallDelta(c, rawExpiry, 'GameFrame_drawTimer:clamp-expiry-sample');
    expiryWallAt = clampedExpiry === 0 && rawExpiry < 0 ? wallAt : sample2;
    return clampedExpiry;
  }, renderDeltaMs, {
    renderTail: isTail,
    allowPaused: Boolean(timer2 && timer2.loaded && timer2.limitMs > 0),
  });
  const alarmDeferred = captureRop2DeferredAlarmResult(c, s, { min: snapMin, evt: snapEvt }, isTail, fired, fxBefore);
  return handleRop2RoomTimerPollResult(c, s, { expiryWallAt, isTail, fired, alarmDeferred });
}

/**
 * S18-06: the room Render's drawTimer poll. GameFrame_Process @ 0x458b4 runs
 * KeyProc at 0x458e4 BEFORE MainFrame_Render reaches GameFrame_Render @ 0x45850
 * and its drawTimer call @ 0x45880, so the latched menu/key decision of this
 * frame must be final before the deadline is polled.
 * @param {any} c
 * @param {any} snap
 * @returns {boolean}
 */
function rop2PollRoomTimerAfterInput(c, snap) {
  const s = c.rop2.session;
  const renderTailDispatch = c.state.world.renderOwnedEventPending === true;
  if (rop2RoomTimerPollBlocked(c, s, snap, renderTailDispatch)) return false;
  const wallInjected = typeof c?.nowMs === 'function';
  const prevWallFn = s._hostWallNowFn ?? null;
  if (wallInjected) s.setWallClockNow?.(() => readRop2WallMs(c));
  try {
    const wallAt = readRop2WallMs(c);
    const pollCtx = readRop2RoomTimerRenderDelta(c, s, wallAt);
    c.rop2?.capturePreRenderDispatch?.('timer');
    const outcome = runRop2PolledRoomTimer(c, s, pollCtx.timer2, wallAt, pollCtx.renderDeltaMs, renderTailDispatch);
    if (outcome.nextAnchor > 0) {
      if (pollCtx.pumpWallAnchored && pollCtx.hasSyncedChapAnchor) c.rop2.chapterClockSampleAt = outcome.nextAnchor;
    } else {
      c.rop2.chapterClockSampleAt = 0;
    }
    return outcome.result;
  } catch {
    if (!renderTailDispatch) c.rop2?.clearPreRenderDispatch?.();
    return false;
  } finally {
    if (wallInjected) s.setWallClockNow?.(prevWallFn);
  }
}

/**
 * @param {any} c
 * @param {any} s
 * @param {any} snap
 * @param {boolean} renderTailDispatch
 * @returns {boolean}
 */
function rop2RoomTimerPollBlocked(c, s, snap, renderTailDispatch) {
  if (!s || s.error || c.state.menu.active?.isOpen?.() || c.state.qm.active?.open
    || c.state.save.worldSaveStep !== 0 || c.state.mini.active) return true;
  if (c.rop2.menuLoading) return true;
  if (renderTailDispatch) return false;
  // ORIGINAL-BUG P2-S21-R3-V03: the old GameFrame render's timer tail consumes
  // a warning crossed by its own render-tail world dispatch; the busy EventMgr
  // token makes checkAndDoEvent reject it, so the warning is lost.
  if (!snap || snap.wait !== null || (snap.queue?.length ?? 0) > 0) return true;
  return (s.funcQueue?.length ?? 0) > 0;
}

/**
 * @param {any} c
 * @param {any} s
 * @param {number} wallAt
 * @returns {{ timer2: any, pumpWallAnchored: boolean, hasSyncedChapAnchor: boolean, renderDeltaMs: number }}
 */
function readRop2RoomTimerRenderDelta(c, s, wallAt) {
  const chapAnchor = readRop2WorldClockAnchor(c);
  const timer2 = s.game?.timer2;
  const timerLoadedPositive = (s.gamePack?.id ?? 2) === 2 && !!(timer2 && timer2.loaded && timer2.limitMs > 0);
  const timerRunning = timerLoadedPositive && !timer2.paused;
  const pumpWallAnchored = c.rop2.frameSampleAt > 0;
  const hasSyncedChapAnchor = chapAnchor > 0 && !(chapAnchor > 1e11 && wallAt < 1e9);
  // ORIGINAL-BUG P2-S02-R5-V01: GameFrame_drawTimer @ 0x4511c/@ 0x457f8..0x45834
  // compares signed second CLOCK_REALTIME sample against duration without
  // clamping negative deltas.
  const renderDeltaMs = pumpWallAnchored && timerRunning && hasSyncedChapAnchor
    ? clampRop2WorldWallDelta(c, wallAt - chapAnchor, 'GameFrame_drawTimer:clamp-render-delta') : 0;
  return { timer2, pumpWallAnchored, hasSyncedChapAnchor, renderDeltaMs };
}

/**
 * GameFrame_KeyProc @ 0x44d3c drives the room-idle keypad through the SAME
 * world-cursor verbs the tap pipeline uses: '2'/'4'/'6'/'8' ->
 * Cursor_moveAndCheck @ 0x31c94 (dir codes DOWN 0 / LEFT 2 / RIGHT 3 /
 * UP 1 — browser digits follow the host PC-numpad convention: 2 = DOWN,
 * 8 = UP), '5' -> Cursor_pressOkKey @ 0x30c2c (edge wins over a latched
 * hotspot, @ 0x30dd4), and every verb sits behind the _eventManager+0x370
 * banner + camera acceptance gate (@ 0x44d78 tst #0x80 / @ 0x44d64) exactly
 * like the tap. The port previously returned on any unmapped idle key.
 * @param {any} c
 * @param {number} code
 * @returns {string}
 */
function dispatchRop2GameFrameKey(c, code) {
  switch (code) {
    // table rows -1/'2' → moveAndCheck(0) … -4/'6' → moveAndCheck(3)
    case -1:
    case 0x32: return rop2IdleCursorStep(c, ROP2_DIR.UP);
    case -2:
    case 0x38: return rop2IdleCursorStep(c, ROP2_DIR.DOWN);
    case -3:
    case 0x34: return rop2IdleCursorStep(c, ROP2_DIR.LEFT);
    case -4:
    case 0x36: return rop2IdleCursorStep(c, ROP2_DIR.RIGHT);
    case -5:
    case 0x35:
      // Case 11 (-5 @ 0x44dc8, '5' @ 0x44eb0): Cursor_pressOkKey @ 0x45028 runs
      // at the CURRENT cursor; the shared tail below spends the key.
      void rop2IdlePressOk(c)
        .then((v) => { c.canvas.dataset.rop2SoftkeyTap = `key:OK:${v}`; })
        .catch((error) => { c.canvas.dataset.rop2HostError = String(error?.message ?? error); });
      return 'ok-pending';
    default: return 'spent';
  }
}

/**
 * GameFrame_KeyProc @ 0x44d3c on one idle GameFrame (the pump's room slice):
 * the camera/banner gate keeps the key latched (@ 0x44d84), a direction key
 * runs Cursor_moveAndCheck (table @ 0x44dc8-@ 0x44dd8 and the '2'/'4'/'6'/'8'
 * rows @ 0x44ea0-0x44eb4), and the tail (@ 0x44ef8) keeps a HELD direction
 * latched for the next frame.
 * @param {any} c
 * @param {any} snap
 * @returns {string | null}
 */
function rop2GameFrameKeyProcFrame(c, snap) {
  const latch = c.state.input.keyLatch;
  if (latch.code === ROP2_NOKEY || !rop2GameFrameOwnsKeys(c, snap)) return null;
  const g = c.rop2.session.game;
  if (!rop2GameFrameKeyGate(latch, { cameraState: rop2WorldCameraState(c), titleBannerStep: g.titleBannerStep ?? -1 })) {
    c.canvas.dataset.rop2GameFrameKey = 'gated';
    return 'gated';
  }
  const code = latch.code;
  let verdict = 'spent';
  try {
    if (ROP2_GF_DEFERRED_KEYS.has(code)) {
      // The element-changing arms spend the key first (@ 0x44ee8 / tail
      // @ 0x44f3c `str NOKEY`): the new element never sees it.
      const tail = rop2GameFrameKeyProcTail(latch);
      verdict = rop2GameFrameKeyArm(c, code);
      c.canvas.dataset.rop2GameFrameKey = `${verdict}:${tail}`;
      c.canvas.dataset.rop2SoftkeyTap = `key:${rop2KeyIntent(code)}:${verdict}`;
      return verdict;
    }
    verdict = dispatchRop2GameFrameKey(c, code);
  } catch (/** @type {any} */ error) {
    c.canvas.dataset.rop2HostError = String(error?.message ?? error);
  }
  const tail = rop2GameFrameKeyProcTail(latch);
  c.canvas.dataset.rop2GameFrameKey = `${verdict}:${tail}`;
  return verdict;
}

/**
 * @param {any} c
 * @returns {void}
 */
function pauseRop2QuickSavePlayClock(c) {
  const playRunning = !c.rop2.playtimePaused && !c.rop2.session?.playTimePaused && !c.rop2.session?.entrySettle;
  if (playRunning) {
    const playStart = readRop2WorldClockAnchor(c);
    const playFracMs = playStart > 0 ? clampRop2WorldWallDelta(c, readRop2WallMs(c) - playStart, 'GameFrame_PlaytimePause:clamp-negative-delta') : 0;
    if (playFracMs !== 0) {
      try { c.rop2VmFn('accruePlayTime').call(c.rop2.session, playFracMs); } catch { /* expected: best effort */ }
    }
  }
  try { c.rop2?.session?.pausePlayTime?.(true); } catch { /* expected: best effort */ }
  c.rop2.playtimePaused = true;
}

/**
 * @param {any} c
 * @param {boolean} isQuickSave
 * @returns {boolean}
 */
function prePauseRop2ArmClocks(c, isQuickSave) {
  const t2 = c.rop2.session?.game?.timer2;
  const chapterRunning = Boolean(t2 && t2.loaded && t2.limitMs > 0 && !t2.paused);
  if (chapterRunning) {
    const chapStart = readRop2WorldClockAnchor(c);
    const chapFracMs = chapStart > 0 ? clampRop2WorldWallDelta(c, readRop2WallMs(c) - chapStart, 'GameFrame_TimerPause:clamp-negative-chapter-delta') : 0;
    if (chapFracMs !== 0) {
      try { c.rop2VmFn('accrueChapterTime').call(c.rop2.session, chapFracMs); } catch { /* expected: best effort */ }
    }
    c.rop2.chapterClockSampleAt = 0;
  }
  try { c.rop2VmFn('pauseGameTimer').call(c.rop2.session, true); } catch { /* expected: session not ready */ }
  if (isQuickSave) pauseRop2QuickSavePlayClock(c);
  return chapterRunning;
}

/**
 * @param {any} c
 * @param {boolean} wasChapterRunning
 * @returns {string}
 */
function openRop2QuickMenuWithArm(c, wasChapterRunning) {
  const verdict = c.rop2OpenQuickMenu();
  if ((verdict === 'quickmenu:refused' || !c.state.qm.active?.open) && wasChapterRunning
    && applyRop2WorldPatchFlag(c, 'ROP2-B17', 'GameFrame_KeyProc:refused-3-timer-unpause', { verdict })) {
    try { c.rop2VmFn('pauseGameTimer').call(c.rop2.session, false); } catch { /* expected: session not ready */ }
    c.rop2.chapterClockSampleAt = readRop2WallMs(c);
  }
  return verdict;
}

/**
 * GameFrame_KeyProc's non-direction, non-OK arms on the frame that processes
 * the latched key (table @ 0x44d9c, index code+0x10):
 *    -16  @ 0x44ec4 TimerPause(1)+PlaytimePause(1) → GameMenu_OnMsgOpen(-1)
 *    '7'/'9' @ 0x44eb8/@ 0x44ec0 → same pause → GameMenu_OpenShortMenu
 *    '0'  @ 0x44e9c → QuikSave_OnMsgOpen(0) @ 0x44f7c
 *    '1'  @ 0x44f50 GameData_initUseChar + Cursor_changeCursor(0)
 *    '3'  @ 0x44fbc TimerPause(1) + QuickMenu_OnMsgOpen(1,1)
 *    '*'  @ 0x44f94 the situation event (situOn gate).
 * @param {any} c
 * @param {number} code
 * @returns {string}
 */
function rop2GameFrameKeyArm(c, code) {
  const fail = /** @param {any} error */ (error) => { c.canvas.dataset.rop2HostError = String(error?.message ?? error); };
  const later = /** @param {any} label @param {any} promise */ (label, promise) => {
    void promise.then(/** @param {any} v */ (v) => { c.canvas.dataset.rop2SoftkeyTap = `key:${label}:${v}`; }).catch(fail);
    return `${label === 'CLR' ? 'menu' : label}-pending`;
  };
  let wasChapterRunning = false;
  // ORIGINAL-BUG P2-S05-R2-04: a refused '3' leaves this frame paused (its alarm/expiry poll is skipped); repeated refusals keep postponing it.
  if (code === 0x33 || code === 0x30) wasChapterRunning = prePauseRop2ArmClocks(c, code === 0x30);
  switch (code) {
    case -16: {
      const p = typeof c.openRoP2NativeMenu === 'function' ? c.openRoP2NativeMenu() : Promise.resolve(false);
      return later('CLR', p.then(/** @param {any} v */ (v) => (v ? 'menu-notebook' : 'consume-menu-locked')));
    }
    case 0x37:
    case 0x39: {
      const key = code === 0x37 ? '7' : '9';
      return later(key, Promise.resolve(c.openRoP2ShortMenu?.(key) ?? 'shortmenu-missing'));
    }
    case 0x30:
      return typeof c.rop2WorldQuikSave === 'function' ? c.rop2WorldQuikSave() : 'world:quiksave-missing';
    case 0x31: return rop2IdleCursorReset(c);
    case 0x33: return openRop2QuickMenuWithArm(c, wasChapterRunning);
    case 0x2a: return later('*', rop2IdleSituEvent(c));
    default: return 'spent';
  }
}

/**
 * A phone key went up: nBASE_KeyReleased of the element that owns the frame —
 * MiniGame_KeyReleased @ 0x64104 / GameFrame_KeyReleased @ 0x45068; every other
 * element installs MainFrame_NullKey @ 0x5b888 (a key held across an
 * event/menu handoff stays latched).
 * @param {any} c
 * @returns {string}
 */
function rop2KeyReleaseRoute(c) {
  const d = c.canvas.dataset;
  const policy = c.patchPolicy ?? ROP2_FALLBACK_POLICY;
  if (c.state.mini.active) {
    // S13-R2-03 / S13-R3-02: LoadFrame_SetElementFunc @ 0x5b540..@ 0x5b578
    // installs MainFrame_NullKey until the loadWhat-6 timerCB (@ 0x68c80/
    // @ 0x68c84) installs MiniGame_SetElementFunc @ 0x67d40 and finishes its
    // first MiniGame_Render; once that visible intro render finishes,
    // MiniGame_KeyReleased @ 0x64104 owns releases.
    if (c.state.mini.active.slices === 0 && !c.state.mini.active.firstRenderDone) {
      d.rop2KeyRelease = 'minigame-load';
      return 'minigame-load';
    }
    rop2MiniGameKeyReleased(c.state.input.keyLatch, /** @type {any} */ ({ policy }));
    d.rop2KeyRelease = 'minigame';
    return 'minigame';
  }
  let snap = null;
  try { snap = c.rop2.session.snapshot(); } catch { snap = null; }
  if (c.state.session.gameStarted && (snap?.wait ?? c.rop2.session?.wait) === 'minigame') {
    if (c.rop2.miniMounting) {
      if (c.rop2.appHidden) return 'hidden';
      (c.rop2.miniLoadInputs ??= []).push({ kind: 'keyup' });
      d.rop2KeyRelease = 'defer-minigame-loading';
      return 'defer-minigame-loading';
    }
    d.rop2KeyRelease = 'minigame-load';
    return 'minigame-load';
  }
  if (!rop2GameFrameOwnsKeys(c, snap)) {
    d.rop2KeyRelease = 'null-key';
    return 'null-key';
  }
  rop2GameFrameKeyReleased(c.state.input.keyLatch, /** @type {any} */ ({ policy }));
  // Cursor_getCursorMot()==2 → setStandbyMot @ 0x450f0; getBCursorMot()
  // ==2 → defMotBefCursor @ 0x450d4.
  const vis = c.rop2.roomCursorVisual?.() ?? null;
  const nav = c.state.world.nav;
  if (vis && (vis.motion === 2 || vis.savedMotion === 2) && nav) {
    rop2PublishRoomCursor(c, nav, 'release');
    void Promise.resolve(c.rop2RepaintAfterTap?.()).catch((error) => { d.rop2HostError = String(error?.message ?? error); });
  }
  d.rop2KeyRelease = 'gameframe';
  return 'gameframe';
}

/**
 * GameFrame_KeyProc '1' @ 0x44f50: `bl GameData_initUseChar @ 0x40090` +
 * `Cursor_changeCursor(0) @ 0x30198` — FIRST the diverted item-use actor
 * re-homes on the hero (`strb hero,[_useData,#3]` @ 0x400ac), THEN the armed
 * item-use/give cursor drops back to inspect (mode 0) at the SAME world
 * position and re-latches the hotspot. The host owns the nav cursor's
 * mode/armed fields; the actor half lands on the session here and is
 * journalled like the QuickMenu actor sync.
 * @param {any} c
 * @returns {string}
 */
function rop2IdleCursorReset(c) {
  if (rop2WorldNavStale(c)) rop2ResetWorldNav(c);
  const nav = c.state.world.nav;
  if (!nav) return 'world:no-geometry';
  const g = c.rop2.session?.game;
  if (!g) return 'world:no-game';

  // GameData_initUseChar @ 0x40090 (called BEFORE Cursor_changeCursor @ 0x44f58):
  // re-home item-use actor on the hero unconditionally before cursor guards.
  if (Number.isInteger(g.heroChar) && g.useDataChar !== g.heroChar) {
    g.useDataChar = g.heroChar;
    c.rop2.session.effects.push({ type: 'cursorType', mapId: c.rop2.session.mapId, cursorType: g.cursorType, via: 'idleKey1', useDataChar: g.useDataChar });
  }

  // Cursor_changeCursor @ 0x30198: shown and foot (type 2) guards.
  const vis = c.rop2.roomCursorVisual?.() ?? null;
  if (vis && vis.type === 2) return 'world:cursor-reset:foot';

  // Reads retained equipped item (useData[0]): with an item the divisor is 2,
  // toggling 1 -> 0 -> 1 -> 0; with no item the divisor is 1, staying 0.
  const hasEquippedItem = Array.isArray(g.useData) && Number.isInteger(g.useData[0]) && g.useData[0] >= 0;
  const currentType = (g.cursorType === 1 || vis?.type === 1) ? 1 : 0;
  const divisor = hasEquippedItem ? 2 : 1;
  const nextType = (currentType - 1 + divisor) % divisor;

  g.cursorType = nextType;
  g.liveCursorType = nextType;
  nav.cursor = { ...nav.cursor, type: nextType };
  // Cursor_changeCursor @ 0x301f0-@ 0x301f4: with item index -1 the native
  // stores the (always 0) type and returns BEFORE Cursor_setCursorMot, so a
  // running examine animation keeps its motion and the [+0x21] OK latch and
  // its last drawn frame still runs Cursor_doingOkKey (@ 0x31124) →
  // EventMgr_OnEventMsgOkKey. Only a retained item reaches the motion reset
  // (@ 0x301f8-0x30208). The move-tail refresh is not part of
  // Cursor_changeCursor either: it would re-run checkMapEdge/checkObject and
  // could reset the same motion.
  // ORIGINAL-BUG P2-S05-R2-06: the stale +0x21 latch makes every following OK
  // key dead until the cursor moves or a touch arrives.
  if (hasEquippedItem) {
    // Cursor_changeCursor @ 0x30198 is NOT a Cursor_moveX/Y tail: it never
    // runs Cursor_checkMapEdge/Cursor_checkObject and never writes
    // cursor[+0x21]. The examine animation it cancels therefore keeps its OK
    // latch; only a later real movement/touch helper clears it
    // (Cursor_moveAndCheck @ 0x31cb8-@ 0x31cd4,
    // Cursor_forTouchMoveY @ 0x31618-@ 0x31634). A movement-style refresh here
    // would drop the latch at @ 0x31cd0 (port cursorVisualMoveRoP2).
    if (typeof c.rop2.toggleRoomCursorType === 'function') {
      c.rop2.toggleRoomCursorType(nextType);
    } else if (typeof c.rop2.setRoomCursorType === 'function') {
      c.rop2.setRoomCursorType(nextType, { toggle: true });
    }
  }
  const verdict = (nav.cursor.edgeDir ?? ROP2_EDGE_NONE) !== ROP2_EDGE_NONE
    ? 'edge' : (nav.hover?.latched ? 'latch' : 'open');
  rop2PublishNavCursor(c, nav);
  void Promise.resolve(c.rop2RepaintAfterTap?.()).catch(() => null);
  return `world:cursor-reset:${verdict}`;
}

/**
 * [p2-F1] p2c-situ-zone-never-armed: the native _isSituOn byte —
 * GameData_checkSituSwOn @ 0x41b70 = getEachSituSwitch(Map_getMapIndex()).
 * @param {any} c
 * @returns {boolean}
 */
function rop2SituOn(c) {
  const s = c.rop2.session;
  try { return getEachMapSitu(s.game, s.rop2RoomId ?? s.mapId) === 1; } catch { return false; }
}

/**
 * SP4: the '*' KeyProc arm @ 0x44f94 pauses the chapter BEFORE its gate check —
 * even a gated-off key folds one frame (the next idle tick's @ 0x45948 resume
 * edge lifts it).
 * S05-01: GameFrame_KeyProc @ 0x44f94..0x44f98 calls GameFrame_TimerPause(1)
 * at 0x430c0 before testing _isSituOn @ 0x44fa4; TimerPause samples
 * MC_knlCurrentTime @ 0x43104 and banks accumulated + now - anchor
 * at 0x4310c..@ 0x4311c.
 * @param {any} c
 * @returns {boolean}
 */
function foldRop2SituPause(c) {
  // SP4: the '*' KeyProc arm @ 0x44f94 pauses the chapter BEFORE its gate check.
  // S05-01: GameFrame_TimerPause @ 0x430c0 samples MC_knlCurrentTime and banks
  // accumulated + now - anchor @ 0x4310c..@ 0x4311c.
  const t2 = c.rop2.session?.game?.timer2;
  const chapterRunning = (c.rop2.session?.gamePack?.id ?? 2) === 2 && !!(t2 && t2.loaded && t2.limitMs > 0 && !t2.paused);
  let foldedPauseSample = false;
  if (chapterRunning) {
    const chapStart = readRop2WorldClockAnchor(c);
    if (chapStart > 0) {
      const chapFracMs = clampRop2WorldWallDelta(c, readRop2WallMs(c) - chapStart, 'GameFrame_TimerPause:clamp-negative-chapter-delta');
      if (chapFracMs !== 0) {
        try { c.rop2VmFn('accrueChapterTime').call(c.rop2.session, chapFracMs); } catch { /* expected: best effort */ }
      }
      c.rop2.chapterClockSampleAt = 0;
      foldedPauseSample = true;
    }
  }
  try {
    if (foldedPauseSample) c.rop2VmFn('pauseGameTimer').call(c.rop2.session, true, 0);
    else c.rop2VmFn('pauseGameTimer').call(c.rop2.session, true);
  } catch { /* expected: session not ready */ }
  return foldedPauseSample;
}

/**
 * GameFrame_KeyProc '*' @ 0x44f94 / checkTouchPoint @ 0x42f08: situOn-gated
 * `checkAndDoEvent(-1, 0xb)` @ 0x3f938 — printDir -1 (255), event 11.
 * @param {any} c
 * @returns {Promise<string>}
 */
async function rop2IdleSituEvent(c) {
  foldRop2SituPause(c);
  if (!rop2SituOn(c)) return 'consume-situ-off';
  const session = c.rop2.session;
  const mapBefore = session.mapId;
  const effectsBefore = session.effects.length;
  if (typeof session.dispatchEvent !== 'function') {
    throw new Error('rop2 world input MISSING: session.dispatchEvent (checkAndDoEvent 0x3f938 situ verb)');
  }
  const dispatched = session.dispatchEvent(ROP2_TRIGGER_ENTRY, 11);
  await rop2DrainWorldDispatch(c, {
    verbLabel: `dispatchEvent(${ROP2_TRIGGER_ENTRY},11):situ`, kind: 'situ',
    trigger: ROP2_TRIGGER_ENTRY, eventId: 11, mapBefore, effectsBefore, dispatched,
    destinationRender: true,
  });
  return `world:situ:${dispatched === true ? 'dispatched' : 'inert'}`;
}

/**
 * @param {any} c
 * @param {any} nav
 * @param {number} okSeq
 * @param {number} edgeDir
 * @param {any} world
 * @returns {string}
 */
function armRop2IdleOkEdge(c, nav, okSeq, edgeDir, world) {
  const d = c.canvas.dataset;
  const dir = edgeDir;
  const raw = world.edgeMap?.[dir];
  const eventId = Number.isInteger(raw) ? raw & 0xff : -1;
  const edge = dir + 1; // moveEdge is 1-keyed (UP=1..RIGHT=4)
  d.rop2WorldTap = JSON.stringify({ type: 'edge', dir, edge, eventId, mapId: nav.mapId, cursorX: nav.cursor.x, cursorY: nav.cursor.y, via: 'key-ok', okSeq });
  c.state.world.okPending = {
    okSeq, mapId: nav.mapId, block: nav.block, type: 'edge', kind: 'edge', edge,
    trigger: ROP2_TRIGGER_ENTRY, eventId, verbLabel: `moveEdge(${edge}):${eventId}`,
  };
  d.rop2WorldVerb = 'ok-anim:edge';
  return `world:press:edge:key-ok:${eventId}`;
}

/**
 * @param {any} c
 * @param {any} nav
 * @param {number} okSeq
 * @param {any} hover
 * @returns {string}
 */
function armRop2IdleOkHotspot(c, nav, okSeq, hover) {
  const d = c.canvas.dataset;
  const eventId = hover.eventId & 0xff;
  d.rop2WorldTap = JSON.stringify({ type: 'hotspot', kind: hover.kind, eventId, mapId: nav.mapId, cursorX: nav.cursor.x, cursorY: nav.cursor.y, via: 'key-ok', okSeq });
  c.state.world.okPending = {
    okSeq, mapId: nav.mapId, block: nav.block, type: 'hotspot', kind: hover.kind, edge: null,
    trigger: ROP2_TRIGGER_OK, eventId, verbLabel: `dispatchEvent(${ROP2_TRIGGER_OK},${eventId})`,
  };
  d.rop2WorldVerb = 'ok-anim:hotspot';
  return `world:press:hotspot:key-ok:${eventId}`;
}

/**
 * Cursor_pressOkKey @ 0x30c2c at the CURRENT cursor: an eligible edge wins over
 * a latched hotspot (Cursor_doingOkKey @ 0x30dd4).
 * @param {any} c
 * @returns {Promise<string>}
 */
async function rop2IdlePressOk(c) {
  c.state.world.okLatch = null; // this press IS the latched -5 (one key slot)
  if (rop2WorldNavStale(c)) rop2ResetWorldNav(c);
  const nav = c.state.world.nav;
  if (!nav) return 'world:no-geometry';
  // Cursor_pressOkKey @ 0x30c44-0x30c4c: ANY nonzero [+0x21] latch returns at
  // once before Cursor_checkObject (@ 0x30c50).
  if (c.rop2.roomCursorOkBusy?.() === true || (c.rop2.roomCursorVisual?.()?.okLatch ?? 0) !== 0) return 'world:ok-latched';
  const world = rop2WorldData(c);
  const d = c.canvas.dataset;
  // Cursor_pressOkKey @ 0x30c50 runs Cursor_checkObject @ 0x306fc at the CURRENT
  // cursor BEFORE setCursorMot(100,1,0) @ 0x30c60 and [+0x21] := 1 @ 0x30c6c.
  const edgeDir = nav.cursor.edgeDir ?? ROP2_EDGE_NONE;
  const hover = hitTestRoP2(nav.cursor, {
    doors: world.doors ?? [], objects: world.objects ?? [], zones: world.zones ?? [], edgeDir,
    policy: c.patchPolicy ?? ROP2_FALLBACK_POLICY,
  });
  if (edgeDir === ROP2_EDGE_NONE) nav.cursor = { ...nav.cursor, eventId: hover.eventId };
  nav.hover = hover;
  rop2PublishRoomCursor(c, nav, 'refresh', { refreshed: { edgeDir, hover, objectOnly: true } });
  rop2PublishRoomCursor(c, nav, 'press'); // Cursor_pressOkKey @ 0x30c60 setCursorMot(100,1,0) + [+0x21] := 1
  c.state.world.okSeq += 1;
  const okSeq = c.state.world.okSeq;
  rop2PublishWorldGate(c, null, { accepted: true });
  if (edgeDir !== ROP2_EDGE_NONE) return armRop2IdleOkEdge(c, nav, okSeq, edgeDir, world);
  if (hover?.latched) return armRop2IdleOkHotspot(c, nav, okSeq, hover);
  c.state.world.okPending = null;
  d.rop2WorldVerb = 'ok-idle';
  return 'world:ok-idle';
}

/**
 * @param {any} c
 * @param {any} session
 * @returns {void}
 */
function foldRop2OkDoneChapterClock(c, session) {
  // Cursor_doingOkKey @ 0x30dd4 calls TimerPause(1) at @ 0x30e10 (hotspot) and
  // @ 0x30e7c (edge) before the event dispatch; an already paused timer is a
  // no-op (@ 0x430dc-@ 0x430e4).
  const t2 = session?.game?.timer2;
  if (!(t2 && t2.loaded && t2.limitMs > 0 && !t2.paused)) return;
  const chapStart = readRop2WorldClockAnchor(c);
  // ORIGINAL-BUG P2-S17-R4-03: TimerPause banks the signed ftime delta elapsed
  // + now - anchor (@ 0x4310c-@ 0x4311c) with no clamp.
  const chapFracMs = chapStart > 0
    ? clampRop2WorldWallDelta(c, readRop2WallMs(c) - chapStart, 'Cursor_doingOkKey:clamp-negative-chapter-delta') : 0;
  if (chapFracMs !== 0) {
    try { c.rop2VmFn('accrueChapterTime').call(session, chapFracMs); } catch { /* expected: best effort */ }
  }
  c.rop2.chapterClockSampleAt = 0;
}

/**
 * @param {any} c
 * @param {any} session
 * @param {any} pending
 * @returns {Promise<void>}
 */
async function dispatchRop2WorldOkDone(c, session, pending) {
  const mapBefore = session.mapId;
  const effectsBefore = session.effects.length;
  foldRop2OkDoneChapterClock(c, session);
  let dispatched;
  if (pending.type === 'edge') {
    if (typeof session.moveEdge !== 'function') {
      throw new Error('rop2 world input MISSING: session.moveEdge (onMsgMoveEdge 0x3f9c0 dispatch verb)');
    }
    dispatched = session.moveEdge(pending.edge);
  } else {
    if (typeof session.dispatchEvent !== 'function') {
      throw new Error('rop2 world input MISSING: session.dispatchEvent (checkAndDoEvent 0x3f938 dispatch verb)');
    }
    dispatched = session.dispatchEvent(pending.trigger, pending.eventId);
    if (dispatched === true && typeof c.rop2.noteSpaceFlash === 'function') c.rop2.noteSpaceFlash();
  }
  await rop2DrainWorldDispatch(c, {
    verbLabel: pending.verbLabel, kind: pending.kind, trigger: pending.trigger, eventId: pending.eventId,
    mapBefore, effectsBefore, dispatched, okSeq: pending.okSeq,
  });
}

/**
 * Cursor_doingOkKey @ 0x30dd4 — the room frame whose Cursor_drawCursor drew the
 * OK motion's last cell (boot.takeRoomCursorOkDone): an eligible edge
 * ([+0x1e] != 100) → TimerPause(1) + Cursor_changeMapCursorDir →
 * EventMgr_onMsgMoveEdge (moveEdge); else a latched id ([+0x1c] != -999) →
 * TimerPause(1) + EventMgr_OnEventMsgOkKey (checkAndDoEvent(2, id)),
 * _iSpaceFrm := 4 when it ran (@ 0x30e28-0x30e34). The verb was taken at the
 * press. A map load in between re-inits the cursor ([+0x21] := 0 @ 0x31348) —
 * nothing runs.
 * @param {any} c
 * @returns {void}
 */
function rop2RunWorldOkDone(c) {
  const pending = c.state.world.okPending;
  if (!pending) { c.state.world.okDue = false; return; }
  if (c.rop2.menuLoading) { c.state.world.okDue = true; return; }
  if (c.state.input.softkeyTapBusy) { c.state.world.okDue = true; return; } // serialize with the in-flight tap
  c.state.world.okDue = false;
  c.state.world.okPending = null;
  const session = c.rop2.session;
  if (session.mapId !== pending.mapId || (session.camFx ?? null) !== pending.block) return;
  // S11-05: this dispatch runs in the render phase of the confirming GameFrame
  // frame (Cursor_drawCursor @ 0x31170 -> Cursor_doingOkKey @ 0x30dd4 ->
  // EventMgr_OnEventMsgOkKey @ 0x3f9e8). The EventMgr renderer installed by it
  // is painted on the NEXT MainFrame_Render, never in this GameFrame pass.
  c.state.world.renderOwnedEventPending = true;
  // S03-V01: Map_drawMap @ 0x5f0a8 walked the room background, objects, FGI,
  // flashlight and cursor sprite BEFORE Cursor_drawCursor @ 0x31124/@ 0x31170
  // entered Cursor_doingOkKey @ 0x30dd4. Snapshot the pre-cursor world state
  // so this slice's GameFrame repaint keeps the already-drawn room objects.
  c.rop2?.capturePreRenderDispatch?.('cursor');
  // S05-15: EventMgr_onConditions reads Cursor_getCursorType @ 0x303b0 (+0x12)
  // which is 2 for foot (open door / edge). Sync live cursor type to session.
  const liveCursor = c.rop2.roomCursorVisual?.() ?? null;
  if (liveCursor && Number.isInteger(liveCursor.type) && session.game) {
    session.game.liveCursorType = liveCursor.type;
  }
  c.state.input.softkeyTapBusy = true;
  void dispatchRop2WorldOkDone(c, session, pending)
    .then(() => { c.canvas.dataset.rop2WorldOkDone = String(pending.okSeq); })
    .catch((error) => { c.canvas.dataset.rop2HostError = String(error?.message ?? error); })
    .finally(() => { c.state.input.softkeyTapBusy = false; });
}

/**
 * Press a camera-gated touch OK once GameFrame_KeyProc's gate opens: only at an
 * idle GameFrame, only with camera state back at 0 (@ 0x44d64), and never over a
 * tap already in flight. The press is Cursor_pressOkKey @ 0x30c2c at the cursor
 * as it stands NOW.
 * @param {any} c
 * @param {any} snap
 * @returns {void}
 */
function rop2ReplayLatchedWorldOk(c, snap) {
  if (!c.state.world.okLatch || c.state.input.softkeyTapBusy) return;
  if (c.rop2.menuLoading) return;
  if (!snap || snap.error || snap.wait !== null || (snap.queue?.length ?? 0) > 0) return;
  if ((c.rop2.session.funcQueue?.length ?? 0) > 0) return;
  if (!rop2WorldInputOpenAtIdle(c)) return; // still gated: -5 stays latched
  c.state.world.okLatch = null;
  c.state.input.softkeyTapBusy = true;
  void rop2IdlePressOk(c)
    .then((v) => { c.canvas.dataset.rop2WorldOkReplay = v; })
    .catch((error) => { c.canvas.dataset.rop2HostError = String(error?.message ?? error); })
    .finally(() => { c.state.input.softkeyTapBusy = false; });
}

/**
 * @param {any} c
 * @returns {Promise<void>}
 */
async function deliverRop2DrainIdlePickup(c) {
  const session = c.rop2.session;
  if (session.wait !== null || session.error || (session.funcQueue?.length ?? 0) > 0) return;
  const bag = session.game;
  if (!(bag?.pendingBagPickups?.length > 0) || (bag.itemSlots?.length ?? 0) >= 12) return;
  if (session.deliverPendingPickup?.() && session.wait !== null) {
    c.rop2PublishWaitState?.(session.snapshot());
    await Promise.resolve(c.rop2RepaintAfterTap?.());
  }
}

/**
 * The shared post-dispatch tail (op46 yield pump + map-mirror + repaint), the
 * keyboard OK mirror of handleRoP2WorldTap's dispatch block.
 *
 * S21-06: EventMgr_checkAndDoEvent @ 0x3f938 runs ONE initial
 * EventMgr_tickEvent @ 0x3f96c and installs EventMgr @ 0x3f980; the old
 * GameFrame_Render @ 0x45858 returns from Map_drawMap into its own UI tail and
 * never re-dispatches MainFrame_Render (GameFrame_Render @ 0x45850 ->
 * drawTimer @ 0x45880), so a cursor-tail dispatch (Cursor_drawCursor @ 0x31124
 * -> Cursor_doingOkKey @ 0x30dd4 -> OnEventMsgOkKey @ 0x3f9e8) leaves the new
 * owner's first Render for the NEXT timer callback. The port must not tick the
 * VM here: a public tick() steps MainFrame (@ 0x5bfb4) and charges 50 ms of play
 * time that no native frame ran. `destinationRender` covers the one
 * Process-phase owner swap (the '*' KeyProc arm dispatches synchronously at
 * at 0x44f94): that callback's Render IS EventMgr_Render, which services the wait
 * once — the same seam vm.js uses after a loader Process.
 * @param {any} c
 * @param {{ verbLabel: string, kind: any, trigger: any, eventId: any, mapBefore: number, effectsBefore: number, dispatched: any, okSeq?: number | null, destinationRender?: boolean }} args
 * @returns {Promise<void>}
 */
async function rop2DrainWorldDispatch(c, args) {
  const { verbLabel, kind, trigger, eventId, mapBefore, effectsBefore, dispatched, okSeq = null, destinationRender = false } = args;
  const session = c.rop2.session;
  const d = c.canvas.dataset;
  if (destinationRender && dispatched === true) {
    // EventMgr_Render @ 0x3fb08 ticks the wait it inherited once in this
    // callback (EventMgr_tickEvent @ 0x3fa04); a rejected dispatch installs no
    // owner, so the old Render keeps the frame.
    try {
      if (session.skipping === true) c.rop2VmFn('tickSkipping').call(session);
      else c.rop2VmFn('tickNormal').call(session);
    } catch { /* expected: the render step never throws into the host */ }
  }
  // S21-13: a world dispatch that installs a dialogue/close-up arms the
  // synchronous-load gate before the host returns to input.
  try { c.rop2.noteDialogueArt?.(session.snapshot()); } catch { /* expected: art bookkeeping */ }
  try { c.rop2.primeFrameArt?.(); } catch { /* expected: art bookkeeping */ }
  const mapAfter = session.mapId;
  if (mapAfter !== mapBefore) {
    c.rop2.syncSceneFromVm();
    d.rop2Map = String(mapAfter);
  }
  d.rop2WorldVerb = verbLabel;
  d.rop2WorldDispatch = JSON.stringify({
    verb: verbLabel, kind, trigger, eventId,
    dispatched: dispatched === true,
    mapBefore, mapAfter,
    waitAfter: session.wait ?? null,
    effects: session.effects.slice(effectsBefore).map(/** @param {any} e */ (e) => e.type).slice(0, 24),
    okSeq,
  });
  c.state.world.pendingDispatch = (dispatched === true && mapAfter === mapBefore
    && (session.wait !== null || (session.funcQueue?.length ?? 0) > 0))
    ? { verbLabel, kind, trigger, eventId, mapBefore, effectsBefore, okSeq }
    : null;
  if (!destinationRender) c.rop2.okDispatchRepainted = true;
  await Promise.resolve(c.rop2RepaintAfterTap?.());
  if (mapAfter !== mapBefore) rop2ResetWorldNav(c);
  await deliverRop2DrainIdlePickup(c);
}

/**
 * The pump runs a parked tap-dispatch chunk to completion (the player resolved
 * its last wait): re-publish rop2WorldDispatch with the FULL op journal.
 * @param {any} c
 * @returns {void}
 */
function rop2FinishWorldDispatchJournal(c) {
  const pending = c.state.world.pendingDispatch;
  if (!pending) return;
  const session = c.rop2.session;
  if (session.error) { c.state.world.pendingDispatch = null; return; }
  if (session.mapId !== pending.mapBefore) {
    finishRop2WorldDispatchMapChange(c, pending, session);
    return;
  }
  if (session.wait !== null || (session.funcQueue?.length ?? 0) > 0) return;
  c.state.world.pendingDispatch = null;
  if (session.effects.length < pending.effectsBefore) return; // a load rebuilt the bank
  c.canvas.dataset.rop2WorldDispatch = JSON.stringify({
    verb: pending.verbLabel, kind: pending.kind, trigger: pending.trigger, eventId: pending.eventId,
    dispatched: true, mapBefore: pending.mapBefore, mapAfter: session.mapId,
    waitAfter: null, completed: true, okSeq: pending.okSeq ?? null,
    effects: session.effects.slice(pending.effectsBefore).map(/** @param {any} e */ (e) => e.type).slice(0, 48),
  });
}

/**
 * The parked chunk ended in op46 (e.g. a door whose transition waits out its
 * screen effect first): the dispatch DID change the room — close its journal
 * with the new map instead of dropping it.
 * @param {any} c
 * @param {any} pending
 * @param {any} session
 * @returns {void}
 */
function finishRop2WorldDispatchMapChange(c, pending, session) {
  c.state.world.pendingDispatch = null;
  const rebuilt = session.effects.length < pending.effectsBefore;
  c.canvas.dataset.rop2WorldDispatch = JSON.stringify({
    verb: pending.verbLabel, kind: pending.kind, trigger: pending.trigger, eventId: pending.eventId,
    dispatched: true, mapBefore: pending.mapBefore, mapAfter: session.mapId,
    waitAfter: null, completed: true, okSeq: pending.okSeq ?? null,
    effects: session.effects.slice(rebuilt ? 0 : pending.effectsBefore).map(/** @param {any} e */ (e) => e.type).slice(0, 48),
  });
  if (rop2WorldNavStale(c)) rop2ResetWorldNav(c);
}

/**
 * Install the world-input lane on the shared host context `c`.
 * @param {any} c
 * @returns {any}
 */
export function createRop2WorldInputHost(c) {
  const api = {
    rop2WorldCameraState: () => rop2WorldCameraState(c),
    rop2ResetWorldNav: () => rop2ResetWorldNav(c),
    rop2BindNavToVmBlocks: /** @param {any} nav @param {any} session */ (nav, session) => rop2BindNavToVmBlocks(c, nav, session),
    rop2WorldNavStale: () => rop2WorldNavStale(c),
    rop2PublishRoomCursor: /** @param {any} nav @param {any} verb @param {any} extra */ (nav, verb, extra) => rop2PublishRoomCursor(c, nav, verb, extra),
    rop2PublishRoomCamera: /** @param {any} nav */ (nav) => rop2PublishRoomCamera(c, nav),
    rop2WorldObjects: () => rop2WorldObjects(c),
    rop2WorldData: () => rop2WorldData(c),
    rop2PublishWorldGate: /** @param {any} reason @param {any} options */ (reason, options) => rop2PublishWorldGate(c, reason, options),
    handleRop2WorldTap: /** @param {any} lx @param {any} ly */ (lx, ly) => handleRoP2WorldTap(c, lx, ly),
    rop2WorldInputOpenAtIdle: () => rop2WorldInputOpenAtIdle(c),
    rop2PublishNavCursor: /** @param {any} nav */ (nav) => rop2PublishNavCursor(c, nav),
    rop2IdleCursorStep: /** @param {any} dirCode @param {any} nowMs */ (dirCode, nowMs) => rop2IdleCursorStep(c, dirCode, nowMs),
    rop2GameFrameOwnsKeys: /** @param {any} snap */ (snap) => rop2GameFrameOwnsKeys(c, snap),
    rop2PollRoomTimerAfterInput: /** @param {any} snap */ (snap) => rop2PollRoomTimerAfterInput(c, snap),
    rop2GameFrameKeyProcFrame: /** @param {any} snap */ (snap) => rop2GameFrameKeyProcFrame(c, snap),
    rop2GameFrameKeyArm: /** @param {any} code */ (code) => rop2GameFrameKeyArm(c, code),
    rop2KeyReleaseRoute: () => rop2KeyReleaseRoute(c),
    rop2IdleCursorReset: () => rop2IdleCursorReset(c),
    rop2SituOn: () => rop2SituOn(c),
    rop2IdleSituEvent: () => rop2IdleSituEvent(c),
    rop2IdlePressOk: () => rop2IdlePressOk(c),
    rop2RunWorldOkDone: () => rop2RunWorldOkDone(c),
    rop2ReplayLatchedWorldOk: /** @param {any} snap */ (snap) => rop2ReplayLatchedWorldOk(c, snap),
    rop2DrainWorldDispatch: /** @param {any} args */ (args) => rop2DrainWorldDispatch(c, args),
    rop2FinishWorldDispatchJournal: () => rop2FinishWorldDispatchJournal(c),
  };
  Object.assign(c, api);
  return api;
}
